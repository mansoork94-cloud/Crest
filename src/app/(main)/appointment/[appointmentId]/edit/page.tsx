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
import { useProjects } from '@/context/projects-context';
import { collection, doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { SalesCompany, Appointment, AppointmentStatus } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import AppointmentMembers from '@/components/appointments/appointment-members';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import AddSalesCompanyDialog from '@/components/sales-companies/add-sales-company-dialog';

const appointmentSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().optional(),
  projectId: z.string().optional(),
  date: z.string().min(1, { message: 'Please select a date.' }),
  time: z.string().min(1, { message: 'Please select a time.' }),
  notes: z.string().optional(),
  status: z.enum(['attended', 'unattended', 'postponed']),
  rescheduledDate: z.string().optional(),
  rescheduledTime: z.string().optional(),
}).refine(data => {
    if (data.status === 'postponed') {
        return !!data.rescheduledDate && !!data.rescheduledTime;
    }
    return true;
}, {
    message: 'Rescheduled date and time are required when status is Postponed.',
    path: ['rescheduledDate'],
});

const appointmentStatuses: AppointmentStatus[] = ['attended', 'unattended', 'postponed'];

export default function EditAppointmentPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ appointmentId: string }>();
  const appointmentId = params.appointmentId;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [showAddCompanyDialog, setShowAddCompanyDialog] = useState(false);

  const appointmentRef = useMemoFirebase(() => {
    if (!firestore || !appointmentId) return null;
    return doc(firestore, 'appointments', appointmentId);
  }, [firestore, appointmentId]);
  const { data: appointment, isLoading: isAppointmentLoading } = useDoc<Appointment>(appointmentRef);

  const companiesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'salesCompanies');
  }, [firestore]);
  const { data: salesCompanies, isLoading: isCompaniesLoading } = useCollection<SalesCompany>(companiesCollection);
  const { projects, isLoading: isProjectsLoading } = useProjects();

  const currentUserApptRole = useMemo(() => {
    if (!appointment || !profile) return null;
    return appointment.members.find(m => m.uid === profile.uid)?.role;
  }, [appointment, profile]);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  const canEditDetails = useMemo(() => {
    if (isManagerOrAdmin) return true;
    if (!currentUserApptRole) return false;
    return currentUserApptRole === 'owner' || currentUserApptRole === 'editor';
  }, [currentUserApptRole, isManagerOrAdmin]);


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
      projectId: '',
      date: '',
      time: '',
      notes: '',
      status: 'unattended',
      rescheduledDate: '',
      rescheduledTime: '',
    },
  });
  
  useLeavePrompt(form.formState.isDirty);

  const status = form.watch('status');
  const selectedClientId = form.watch('clientId');

  useEffect(() => {
    if (status !== 'postponed') {
      form.setValue('rescheduledDate', '');
      form.setValue('rescheduledTime', '');
    }
  }, [status, form]);

  const clientProjects = useMemo(() => {
    if (!selectedClientId || isProjectsLoading) return [];
    return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId, isProjectsLoading]);

  const appointmentStatusOptions = appointmentStatuses.map(status => ({
    value: status,
    label: status.charAt(0).toUpperCase() + status.slice(1)
  }));

  useEffect(() => {
    if (appointment) {
      form.reset({
        title: appointment.title,
        clientId: appointment.clientId,
        projectId: appointment.projectId,
        date: appointment.date,
        time: appointment.time,
        notes: appointment.notes || '',
        status: appointment.status || 'unattended',
        rescheduledDate: appointment.rescheduledDate || '',
        rescheduledTime: appointment.rescheduledTime || '',
      });
    }
  }, [appointment, form]);
  
   useEffect(() => {
    if (clientProjects.length > 0) {
      const currentProject = clientProjects.find(p => p.id === form.getValues('projectId'));
      if (!currentProject) {
        form.setValue('projectId', '');
      }
    } else {
      form.setValue('projectId', '');
    }
  }, [selectedClientId, clientProjects, form]);


  async function onSubmit(values: z.infer<typeof appointmentSchema>) {
    if (!firestore || !appointment || !canEditDetails) return;

    const selectedCompany = values.clientId ? salesCompanies?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;

    const appointmentDocRef = doc(firestore, 'appointments', appointment.id);
    
    const updatedAppointmentData = {
        title: values.title,
        clientId: values.clientId || '',
        clientName: selectedCompany?.name || '',
        projectId: values.projectId || '',
        projectName: selectedProject?.name || '',
        date: values.date,
        time: values.time,
        notes: values.notes,
        status: values.status,
        rescheduledDate: values.status === 'postponed' ? values.rescheduledDate : '',
        rescheduledTime: values.status === 'postponed' ? values.rescheduledTime : '',
    };
    
    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));
    updateDocumentNonBlocking(appointmentDocRef, updatedAppointmentData);
    
    toast({
      title: 'Appointment Updated',
      description: `The appointment details have been updated.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/appointment');
  }

  const isLoading = isCompaniesLoading || isAppointmentLoading || isAuthLoading || isProjectsLoading;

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
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="font-headline text-2xl">Edit Appointment Details</CardTitle>
                    <CardDescription>
                        Update details for the appointment.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
                                        <FormLabel>Sales Company (Optional)</FormLabel>
                                        <div className="flex items-center gap-2">
                                            <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button
                                                            variant="outline"
                                                            role="combobox"
                                                            className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                                                        >
                                                            {field.value
                                                                ? salesCompanies?.find(c => c.id === field.value)?.name
                                                                : "Select a company"}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                    <Command>
                                                        <CommandInput placeholder="Search companies..." />
                                                        <CommandList>
                                                            <CommandEmpty>No company found.</CommandEmpty>
                                                            <CommandGroup>
                                                                {salesCompanies?.map(company => (
                                                                    <CommandItem
                                                                        value={company.name}
                                                                        key={company.id}
                                                                        onSelect={() => {
                                                                            form.setValue("clientId", company.id === field.value ? "" : company.id)
                                                                            setOpenClientPopover(false)
                                                                        }}
                                                                    >
                                                                        <Check
                                                                            className={cn(
                                                                                "mr-2 h-4 w-4",
                                                                                company.id === field.value
                                                                                    ? "opacity-100"
                                                                                    : "opacity-0"
                                                                            )}
                                                                        />
                                                                        {company.name}
                                                                    </CommandItem>
                                                                ))}
                                                            </CommandGroup>
                                                        </CommandList>
                                                    </Command>
                                                </PopoverContent>
                                            </Popover>
                                            {isManagerOrAdmin && (
                                                <Button variant="outline" size="icon" onClick={() => setShowAddCompanyDialog(true)} type="button" className="h-10 w-10 flex-shrink-0">
                                                    <PlusCircle className="h-4 w-4" />
                                                </Button>
                                            )}
                                        </div>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                {clientProjects.length > 0 && (
                                    <FormField
                                        control={form.control}
                                        name="projectId"
                                        render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel>Project (Optional)</FormLabel>
                                            <Popover open={openProjectPopover} onOpenChange={setOpenProjectPopover}>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button
                                                            variant="outline"
                                                            role="combobox"
                                                            className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                                                        >
                                                            {field.value
                                                                ? clientProjects.find(project => project.id === field.value)?.name
                                                                : "Select a project"}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                    <Command>
                                                        <CommandInput placeholder="Search projects..." />
                                                        <CommandList>
                                                            <CommandEmpty>No projects found for this client.</CommandEmpty>
                                                            <CommandGroup>
                                                                {clientProjects.map(project => (
                                                                    <CommandItem
                                                                        value={project.name}
                                                                        key={project.id}
                                                                        onSelect={() => {
                                                                            form.setValue("projectId", project.id === field.value ? "" : project.id)
                                                                            setOpenProjectPopover(false)
                                                                        }}
                                                                    >
                                                                        <Check
                                                                            className={cn(
                                                                                "mr-2 h-4 w-4",
                                                                                project.id === field.value
                                                                                    ? "opacity-100"
                                                                                    : "opacity-0"
                                                                            )}
                                                                        />
                                                                        {project.name}
                                                                    </CommandItem>
                                                                ))}
                                                            </CommandGroup>
                                                        </CommandList>
                                                    </Command>
                                                </PopoverContent>
                                            </Popover>
                                            <FormMessage />
                                        </FormItem>
                                        )}
                                    />
                                )}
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
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Status</FormLabel>
                                        <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button
                                                        variant="outline"
                                                        role="combobox"
                                                        className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                                                    >
                                                        {field.value
                                                            ? appointmentStatusOptions.find(option => option.value === field.value)?.label
                                                            : "Select a status"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command>
                                                    <CommandList>
                                                        <CommandEmpty>No status found.</CommandEmpty>
                                                        <CommandGroup>
                                                            {appointmentStatusOptions.map(option => (
                                                                <CommandItem
                                                                    value={option.label}
                                                                    key={option.value}
                                                                    onSelect={() => {
                                                                        form.setValue("status", option.value as any)
                                                                        setOpenStatusPopover(false)
                                                                    }}
                                                                >
                                                                    <Check
                                                                        className={cn(
                                                                            "mr-2 h-4 w-4",
                                                                            option.value === field.value
                                                                                ? "opacity-100"
                                                                                : "opacity-0"
                                                                        )}
                                                                    />
                                                                    {option.label}
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                {status === 'postponed' && (
                                    <>
                                        <FormField
                                                control={form.control}
                                                name="rescheduledDate"
                                                render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Rescheduled Date</FormLabel>
                                                    <FormControl>
                                                        <Input type="date" {...field} value={field.value ?? ''} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                                )}
                                            />
                                            <FormField
                                                control={form.control}
                                                name="rescheduledTime"
                                                render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Rescheduled Time</FormLabel>
                                                    <FormControl>
                                                        <Input type="time" {...field} value={field.value ?? ''} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                                )}
                                            />
                                    </>
                                )}
                            </div>
                            <FormField
                                control={form.control}
                                name="notes"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Notes (Optional)</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Enter any notes for the appointment..." {...field} value={field.value ?? ''} rows={6} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <div className="flex justify-end pt-4">
                                <Button type="submit" disabled={form.formState.isSubmitting}>
                                    {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
                                </Button>
                            </div>
                        </form>
                    </Form>
                </CardContent>
            </Card>

            {isManagerOrAdmin && <AppointmentMembers appointment={appointment} />}
        </div>
        <AddSalesCompanyDialog 
            open={showAddCompanyDialog} 
            onOpenChange={setShowAddCompanyDialog} 
        />
    </>
  );
}
