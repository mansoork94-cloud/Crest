'use client';

import { useState, useMemo, useEffect } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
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
import { useFirestore, useCollection, useMemoFirebase, addDocumentNonBlocking, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Loader2, CalendarCheck } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { SalesCompany, AppointmentStatus, UserProfile, AppointmentMember } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import AddSalesCompanyDialog from '@/components/sales-companies/add-sales-company-dialog';
import { Label } from '@/components/ui/label';

const appointmentSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().optional(),
  projectId: z.string().optional(),
  date: z.string().min(1, { message: 'Please select a date.' }),
  time: z.string().min(1, { message: 'Please select a time.' }),
  notes: z.string().optional(),
  status: z.enum(['attended', 'unattended', 'postponed']),
  memberUids: z.array(z.string()).min(1, 'Please assign at least one user.'),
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

const appointmentStatusOptions = [
  { value: 'attended', label: 'Attended' },
  { value: 'unattended', label: 'Unattended' },
  { value: 'postponed', label: 'Postponed' },
];

export default function NewAppointmentPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [showAddCompanyDialog, setShowAddCompanyDialog] = useState(false);

  const canCreate = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'staff', 'sales'].includes(profile.role);
  }, [profile]);
  
  useEffect(() => {
    if (!isAuthLoading && !canCreate) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create appointments.',
      });
      router.push('/appointment');
    }
  }, [profile, isAuthLoading, canCreate, router, toast]);

  const companiesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'salesCompanies') : null), [firestore]);
  const { data: salesCompanies, isLoading: isCompaniesLoading } = useCollection<SalesCompany>(companiesCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const form = useForm<z.infer<typeof appointmentSchema>>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      title: '',
      clientId: '',
      projectId: '',
      date: new Date().toISOString().split('T')[0],
      time: '09:00',
      notes: '',
      status: 'unattended',
      memberUids: profile ? [profile.uid] : [],
      rescheduledDate: '',
      rescheduledTime: '',
    },
  });
  
  useLeavePrompt(form.formState.isDirty);

  const status = form.watch('status');
  const selectedClientId = form.watch('clientId');

  const userOptions: OptionType[] = useMemo(() => {
    return (allUsers || [])
        .filter(user => user.status === 'active' && user.role !== 'client')
        .map(user => ({
            value: user.uid,
            label: user.displayName || user.email,
        }));
  }, [allUsers]);

  async function onSubmit(values: z.infer<typeof appointmentSchema>) {
    if (!firestore || !allUsers || !profile) return;

    const selectedCompany = values.clientId ? salesCompanies?.find(c => c.id === values.clientId) : null;
    
    const members: AppointmentMember[] = allUsers
        .filter(user => values.memberUids.includes(user.uid))
        .map(user => ({
            uid: user.uid,
            displayName: user.displayName || user.email,
            role: user.uid === profile.uid ? 'owner' : 'viewer',
        }));
    
    const newAppointmentData = {
      ...values,
      clientName: selectedCompany?.name || '',
      createdAt: new Date().toISOString(),
      members,
      rescheduledDate: values.status === 'postponed' ? values.rescheduledDate : '',
      rescheduledTime: values.status === 'postponed' ? values.rescheduledTime : '',
    };
    
    addDocumentNonBlocking(collection(firestore, 'appointments'), newAppointmentData);
    
    toast({ title: 'Appointment Created' });
    router.push('/appointment');
  }

  const isLoading = isCompaniesLoading || isAuthLoading || isUsersLoading || isProjectsLoading;

  if (isLoading || !canCreate) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
            title="Create New Appointment"
            subtitle="Register a new sales or service engagement and assign team members."
            badge="New Appointment"
            icon={<CalendarCheck className="h-5 w-5" />}
            actions={
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.back()}
                    className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                >
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                    Back
                </Button>
            }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
                <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                        <CalendarCheck className="h-4 w-4" />
                    </div>
                    <div>
                        <CardTitle className="text-base font-bold text-gray-900">Appointment Details</CardTitle>
                        <CardDescription className="text-xs text-gray-500">Register a new sales or service engagement.</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-5 sm:p-6">
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Title</FormLabel>
                                    <FormControl><Input placeholder="Summary" {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="clientId"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Sales Company</FormLabel>
                                    <div className="flex items-center gap-2">
                                        <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button variant="outline" className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}>
                                                        {field.value ? salesCompanies?.find(c => c.id === field.value)?.name : "Select company"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command>
                                                    <CommandInput placeholder="Search..." />
                                                    <CommandList>
                                                        <CommandEmpty>No company found.</CommandEmpty>
                                                        <CommandGroup>
                                                            {salesCompanies?.map(c => (
                                                                <CommandItem key={c.id} onSelect={() => { form.setValue("clientId", c.id); setOpenClientPopover(false); }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", field.value === c.id ? "opacity-100" : "opacity-0")} />
                                                                    {c.name}
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                        <Button variant="outline" size="icon" type="button" onClick={() => setShowAddCompanyDialog(true)}><PlusCircle className="h-4 w-4" /></Button>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField control={form.control} name="date" render={({ field }) => (<FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="time" render={({ field }) => (<FormItem><FormLabel>Time</FormLabel><FormControl><Input type="time" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField
                                control={form.control}
                                name="status"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Status</FormLabel>
                                    <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}>
                                                    {field.value ? appointmentStatusOptions.find(o => o.value === field.value)?.label : "Select status"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {appointmentStatusOptions.map(o => (
                                                            <CommandItem key={o.value} onSelect={() => { form.setValue("status", o.value as any); setOpenStatusPopover(false); }}>
                                                                <Check className={cn("mr-2 h-4 w-4", field.value === o.value ? "opacity-100" : "opacity-0")} />
                                                                {o.label}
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
                                <div className="grid grid-cols-2 gap-4 col-span-1">
                                    <FormField control={form.control} name="rescheduledDate" render={({ field }) => (<FormItem><FormLabel>Rescheduled Date</FormLabel><FormControl><Input type="date" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name="rescheduledTime" render={({ field }) => (<FormItem><FormLabel>Rescheduled Time</FormLabel><FormControl><Input type="time" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                </div>
                            )}
                            <div className="md:col-span-2">
                                <FormField control={form.control} name="memberUids" render={({ field }) => (
                                    <FormItem><FormLabel>Assign Members</FormLabel><FormControl><MultiSelect options={userOptions} selected={field.value} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>
                                )} />
                            </div>
                        </div>
                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Notes</FormLabel>
                                <FormControl><Textarea placeholder="Details..." {...field} rows={6} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                            <Button type="button" variant="outline" size="sm" onClick={() => router.back()} className="h-9 rounded-lg text-xs font-semibold border-gray-200">
                                Cancel
                            </Button>
                            <Button type="submit" disabled={form.formState.isSubmitting} className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs">
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                                Create Appointment
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
        <AddSalesCompanyDialog open={showAddCompanyDialog} onOpenChange={setShowAddCompanyDialog} />
    </div>
  );
}
