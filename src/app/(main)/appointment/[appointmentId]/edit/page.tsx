'use client';

import { useState, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, useCollection, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, UserProfile, Appointment, AppointmentStatus, AppointmentMember, AppointmentRole } from '@/lib/types';
import AddClientDialog from '@/components/clients/add-client-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';

const appointmentSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().min(1, { message: 'Please select a client.' }),
  date: z.string().min(1, { message: 'Please select a date.' }),
  time: z.string().min(1, { message: 'Please select a time.' }),
  notes: z.string().optional(),
  status: z.enum(['attended', 'unattended']),
  memberUids: z.array(z.string()).min(1, 'Please assign at least one user.'),
});

const appointmentStatuses: AppointmentStatus[] = ['attended', 'unattended'];

export default function EditAppointmentPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ appointmentId: string }>();
  const appointmentId = params.appointmentId;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const [openClientPopover, setOpenClientPopover] = useState(false);

  const appointmentRef = useMemoFirebase(() => {
    if (!firestore || !appointmentId) return null;
    return doc(firestore, 'appointments', appointmentId);
  }, [firestore, appointmentId]);
  const { data: appointment, isLoading: isAppointmentLoading } = useDoc<Appointment>(appointmentRef);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const currentUserApptRole = useMemo(() => {
    if (!appointment || !profile) return null;
    return appointment.members.find(m => m.uid === profile.uid)?.role;
  }, [appointment, profile]);

  const canEditDetails = useMemo(() => {
    if (!currentUserApptRole) return false;
    return currentUserApptRole === 'owner' || currentUserApptRole === 'editor';
  }, [currentUserApptRole]);

  const canManageMembers = useMemo(() => {
    if (!currentUserApptRole) return false;
    return currentUserApptRole === 'owner';
  }, [currentUserApptRole]);

  useEffect(() => {
    if (!isAppointmentLoading && !isAuthLoading && appointment && !canEditDetails) {
        toast({
            variant: 'destructive',
            title: 'Permission Denied',
            description: 'You do not have permission to edit this appointment.',
        });
        router.push('/appointment');
    }
  }, [isAppointmentLoading, isAuthLoading, canEditDetails, router, toast, appointment]);

  const form = useForm<z.infer<typeof appointmentSchema>>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      title: '',
      clientId: '',
      date: '',
      time: '',
      notes: '',
      status: 'unattended',
      memberUids: [],
    },
  });

  useEffect(() => {
    if (appointment) {
      form.reset({
        title: appointment.title,
        clientId: appointment.clientId,
        date: appointment.date,
        time: appointment.time,
        notes: appointment.notes || '',
        status: appointment.status || 'unattended',
        memberUids: appointment.memberUids || [],
      });
    }
  }, [appointment, form]);

  const userOptions: OptionType[] = useMemo(() => {
    return (allUsers || [])
        .filter(user => user.status === 'active')
        .map(user => ({
            value: user.uid,
            label: user.displayName || user.email,
        }));
  }, [allUsers]);

  function onSubmit(values: z.infer<typeof appointmentSchema>) {
    if (!firestore || !appointment || !canEditDetails || !allUsers) return;

    const selectedClient = clients?.find(c => c.id === values.clientId);

    if (!selectedClient) {
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Invalid client selected.',
        });
        return;
    }

    const appointmentDocRef = doc(firestore, 'appointments', appointment.id);

    const members: AppointmentMember[] = allUsers
      .filter(user => values.memberUids.includes(user.uid))
      .map(user => {
          const existingMember = appointment.members.find(m => m.uid === user.uid);
          return {
              uid: user.uid,
              displayName: user.displayName || user.email,
              role: existingMember ? existingMember.role : 'viewer',
          };
      });
    
    if (!canManageMembers) {
      const owners = appointment.members.filter(m => m.role === 'owner');
      owners.forEach(owner => {
        if (!members.some(m => m.uid === owner.uid)) {
          members.push(owner);
        }
      });
    }

    const finalMemberUids = [...new Set(members.map(m => m.uid))];
    
    const updatedAppointmentData = {
        title: values.title,
        clientId: values.clientId,
        date: values.date,
        time: values.time,
        notes: values.notes,
        clientName: selectedClient.name,
        status: values.status,
        members,
        memberUids: finalMemberUids,
    };
    
    updateDocumentNonBlocking(appointmentDocRef, updatedAppointmentData);
    
    toast({
      title: 'Appointment Updated',
      description: `The appointment for ${selectedClient.name} has been updated.`,
    });
    router.push('/appointment');
  }

  const isLoading = isClientsLoading || isAppointmentLoading || isAuthLoading || isUsersLoading;

  if (isLoading || !canEditDetails) {
    return (
      <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/appointment">
                <ArrowLeft />
                Back to Appointments
            </Link>
        </Button>
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!appointment) {
    return <div>Appointment not found.</div>;
  }

  return (
    <>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/appointment">
                <ArrowLeft />
                Back to Appointments
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Edit Appointment</CardTitle>
                <CardDescription>
                    Update details for the appointment with {appointment.clientName}.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                        <FormField
                            control={form.control}
                            name="title"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Title</FormLabel>
                                <FormControl>
                                    <Input placeholder="e.g. Project Kick-off Meeting" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="clientId"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Client</FormLabel>
                                <div className="flex items-center gap-2">
                                    <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value
                                                        ? clients?.find(client => client.id === field.value)?.name
                                                        : "Select a client"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search clients..." />
                                                <CommandList>
                                                    <CommandEmpty>No client found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {clients?.map(client => (
                                                            <CommandItem
                                                                value={client.id}
                                                                key={client.id}
                                                                onSelect={(currentValue) => {
                                                                    form.setValue("clientId", currentValue === field.value ? "" : currentValue)
                                                                    setOpenClientPopover(false)
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        client.id === field.value
                                                                            ? "opacity-100"
                                                                            : "opacity-0"
                                                                    )}
                                                                />
                                                                {client.name}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                    <Button variant="outline" size="icon" type="button" onClick={() => setShowAddClientDialog(true)}>
                                        <PlusCircle className="h-4 w-4" />
                                        <span className="sr-only">Add new client</span>
                                    </Button>
                                </div>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="memberUids"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Assign Members</FormLabel>
                                <FormControl>
                                    <MultiSelect
                                        options={userOptions}
                                        selected={field.value}
                                        onChange={field.onChange}
                                        placeholder="Select users..."
                                        className="w-full"
                                        disabled={isUsersLoading || !canManageMembers}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                           <FormField
                                control={form.control}
                                name="date"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name="time"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Time</FormLabel>
                                    <FormControl>
                                        <Input type="time" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="status"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Status</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select a status" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {appointmentStatuses.map(status => (
                                                <SelectItem key={status} value={status} className="capitalize">{status}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Notes (Optional)</FormLabel>
                                <FormControl>
                                    <Textarea placeholder="Enter any notes for the appointment..." {...field} value={field.value ?? ''} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="flex justify-end pt-4">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
        <AddClientDialog 
          open={showAddClientDialog} 
          onOpenChange={setShowAddClientDialog}
        />
    </>
  );
}
