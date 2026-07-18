
'use client';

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
import { useFirestore, updateDocumentNonBlocking, useAuth, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Loader2, Car, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import type { UserProfile, Vehicle } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMemo, useState, useEffect } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';

const vehicleSchema = z.object({
  plateNumber: z.string().min(3, { message: 'Plate number is required.' }),
  brand: z.string().min(2, { message: 'Brand is required.' }),
  model: z.string().min(1, { message: 'Model is required.' }),
  year: z.coerce.number().optional(),
  status: z.enum(['available', 'maintenance', 'assigned']),
  assignedToUid: z.string().optional(),
  mulkiaExpiry: z.string().optional(),
  insuranceExpiry: z.string().optional(),
  lastServiceDate: z.string().optional(),
  nextServiceDate: z.string().optional(),
  notes: z.string().optional(),
});

export default function EditVehiclePage() {
  const params = useParams<{ vehicleId: string }>();
  const { vehicleId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile } = useAuth();
  const [openAssigneePopover, setOpenAssigneePopover] = useState(false);

  const vehicleRef = useMemoFirebase(() => (firestore ? doc(firestore, 'vehicles', vehicleId) : null), [firestore, vehicleId]);
  const { data: vehicle, isLoading: isVehicleLoading } = useDoc<Vehicle>(vehicleRef);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(u => ['manager', 'staff', 'sales', 'office-staff'].includes(u.role) && u.status === 'active');
  }, [allUsers]);

  const form = useForm<z.infer<typeof vehicleSchema>>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: {
      plateNumber: '',
      brand: '',
      model: '',
      status: 'available',
      assignedToUid: '',
    },
  });

  useEffect(() => {
    if (vehicle) {
      form.reset({
        plateNumber: vehicle.plateNumber,
        brand: vehicle.brand,
        model: vehicle.model,
        year: vehicle.year || undefined,
        status: vehicle.status,
        assignedToUid: vehicle.assignedToUid || '',
        mulkiaExpiry: vehicle.mulkiaExpiry || '',
        insuranceExpiry: vehicle.insuranceExpiry || '',
        lastServiceDate: vehicle.lastServiceDate || '',
        nextServiceDate: vehicle.nextServiceDate || '',
        notes: vehicle.notes || '',
      });
    }
  }, [vehicle, form]);

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof vehicleSchema>) {
    if (!firestore || !vehicleRef || !profile) return;

    const assignedUser = staffUsers.find(u => u.uid === values.assignedToUid);
    
    const updatedVehicle = {
      ...values,
      assignedToName: assignedUser ? (assignedUser.displayName || assignedUser.email) : null,
      updatedAt: new Date().toISOString(),
    };

    try {
        updateDocumentNonBlocking(vehicleRef, updatedVehicle);
        toast({ title: 'Vehicle Updated' });
        router.push('/vehicles');
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  }

  const isLoading = isVehicleLoading || isUsersLoading;

  if (isLoading) {
    return <div className="p-8"><Skeleton className="h-96 w-full" /></div>;
  }

  if (!vehicle) return <div className="p-12 text-center text-muted-foreground">Record not found.</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
        <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>

        <Card>
            <CardHeader>
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center text-primary">
                        <Car className="h-6 w-6" />
                    </div>
                    <div>
                        <CardTitle className="font-headline text-2xl font-black uppercase tracking-tight">Edit Vehicle</CardTitle>
                        <CardDescription>Update details for {vehicle.plateNumber}.</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <FormField control={form.control} name="plateNumber" render={({ field }) => (
                                <FormItem><FormLabel>Plate Number</FormLabel><FormControl><Input placeholder="A 12345" {...field} className="uppercase font-black" /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="brand" render={({ field }) => (
                                <FormItem><FormLabel>Brand / Make</FormLabel><FormControl><Input placeholder="Toyota" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="model" render={({ field }) => (
                                <FormItem><FormLabel>Model</FormLabel><FormControl><Input placeholder="Hilux" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <FormField control={form.control} name="year" render={({ field }) => (
                                <FormItem><FormLabel>Year</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="status" render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Status</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value}>
                                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                                        <SelectContent>
                                            <SelectItem value="available">Available</SelectItem>
                                            <SelectItem value="assigned">Assigned</SelectItem>
                                            <SelectItem value="maintenance">Maintenance</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )} />
                            <FormField control={form.control} name="assignedToUid" render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Assignee</FormLabel>
                                    <Popover open={openAssigneePopover} onOpenChange={setOpenAssigneePopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}>
                                                    {field.value ? staffUsers.find(u => u.uid === field.value)?.displayName : "Unassigned"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search staff..." />
                                                <CommandList>
                                                    <CommandEmpty>No records.</CommandEmpty>
                                                    <CommandGroup>
                                                        <CommandItem onSelect={() => { form.setValue("assignedToUid", ""); setOpenAssigneePopover(false); }}>
                                                            <Check className={cn("mr-2 h-4 w-4", !field.value ? "opacity-100" : "opacity-0")} /> None
                                                        </CommandItem>
                                                        {staffUsers.map((user) => (
                                                            <CommandItem key={user.uid} onSelect={() => { form.setValue("assignedToUid", user.uid); setOpenAssigneePopover(false); }}>
                                                                <Check className={cn("mr-2 h-4 w-4", field.value === user.uid ? "opacity-100" : "opacity-0")} />
                                                                {user.displayName || user.email}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                    <FormMessage />
                                </FormItem>
                            )} />
                        </div>

                        <Separator />

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                            <FormField control={form.control} name="mulkiaExpiry" render={({ field }) => (
                                <FormItem><FormLabel>Mulkia Expiry</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="insuranceExpiry" render={({ field }) => (
                                <FormItem><FormLabel>Insurance Expiry</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="lastServiceDate" render={({ field }) => (
                                <FormItem><FormLabel>Last Service</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="nextServiceDate" render={({ field }) => (
                                <FormItem><FormLabel>Next Service Due</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                        </div>

                        <FormField control={form.control} name="notes" render={({ field }) => (
                            <FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea {...field} rows={4} /></FormControl><FormMessage /></FormItem>
                        )} />

                        <div className="flex justify-end gap-4">
                            <Button variant="outline" type="button" asChild><Link href="/vehicles">Cancel</Link></Button>
                            <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Save Changes
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </div>
  );
}
