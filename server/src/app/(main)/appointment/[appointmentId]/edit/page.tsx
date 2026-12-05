
'use client';

import { useState, useEffect, useMemo } from 'react';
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
import { useFirestore, useCollection, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection, doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Loader2, CalendarCheck } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { SalesCompany, Appointment, AppointmentStatus, UserProfile } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import AppointmentMembers from '@/components/appointments/appointment-members';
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
    return profile.role === 'admin' || profile.role === 'manager' || profile.role === 'office-staff';
  }, [profile]);
  
  const canEditDetails = useMemo(() => {
    if (isManagerOrAdmin) return true;
    if (!currentUserApptRole) return false;
    return currentUserApptRole === 'owner' || currentUserApptRole === 'editor';
  }, [currentUserApptRole, isManagerOrAdmin]);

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

  const clientProjects = useMemo(() => {
    if (!selectedClientId || isProjectsLoading) return [];
    return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId, isProjectsLoading]);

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
    
    updateDocumentNonBlocking(appointmentDocRef, updatedAppointmentData);
    
    toast({
      title: 'Appointment Updated',
      description: `The appointment details have been updated.`,
    });
    router.push('/appointment');
  }

  const isLoading = isCompaniesLoading || isAppointmentLoading || isAuthLoading || isProjectsLoading;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (!appointment) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Appointment Not Found"
          subtitle="The requested appointment could not be located."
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
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-12 text-center">
          <p className="text-xs text-gray-500">Appointment not found.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
            title={appointment.title || 'Edit Appointment'}
            subtitle="Update details, schedule, and status for this engagement."
            badge={appointment.status}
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
                        <CardTitle className="text-base font-bold text-gray-900">Edit Appointment Details</CardTitle>
                        <CardDescription className="text-xs text-gray-500">Update details for this engagement.</CardDescription>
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
                                    <FormControl>
                                        <Input placeholder="e.g. Project Kick-off Meeting" {...field} disabled={!canEditDetails} />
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
                                                        disabled={!canEditDetails}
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
                                                                        form.setValue("clientId", company.id === field.value ? "" : company.id, { shouldDirty: true })
                                                                        setOpenClientPopover(false)
                                                                    }}
                                                                >
                                                                    <Check className={cn("mr-2 h-4 w-4", company.id === field.value ? "opacity-100" : "opacity-0")} />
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
                            <FormField
                                control={form.control}
                                name="date"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" {...field} disabled={!canEditDetails} />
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
                                        <Input type="time" {...field} disabled={!canEditDetails} />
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
                                                <Button variant="outline" className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")} disabled={!canEditDetails}>
                                                    {field.value ? appointmentStatusOptions.find(o => o.value === field.value)?.label : "Select a status"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {appointmentStatusOptions.map(option => (
                                                            <CommandItem
                                                                key={option.value}
                                                                onSelect={() => {
                                                                    form.setValue("status", option.value as any, { shouldDirty: true })
                                                                    setOpenStatusPopover(false)
                                                                }}
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", option.value === field.value ? "opacity-100" : "opacity-0")} />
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
                                <div className="grid grid-cols-2 gap-4 col-span-1">
                                    <FormField
                                        control={form.control}
                                        name="rescheduledDate"
                                        render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Rescheduled Date</FormLabel>
                                            <FormControl>
                                                <Input type="date" {...field} value={field.value ?? ''} disabled={!canEditDetails} />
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
                                                <Input type="time" {...field} value={field.value ?? ''} disabled={!canEditDetails} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                        )}
                                    />
                                </div>
                            )}
                        </div>
                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Notes (Optional)</FormLabel>
                                <FormControl>
                                    <Textarea placeholder="Details for the session..." {...field} value={field.value ?? ''} rows={6} disabled={!canEditDetails} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        {canEditDetails && (
                            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                                <Button type="button" variant="outline" size="sm" onClick={() => router.back()} className="h-9 rounded-lg text-xs font-semibold border-gray-200">
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={form.formState.isSubmitting} className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs">
                                    {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                                    Save Changes
                                </Button>
                            </div>
                        )}
                    </form>
                </Form>
            </CardContent>
        </Card>

        {isManagerOrAdmin && <AppointmentMembers appointment={appointment} />}
        <AddSalesCompanyDialog 
            open={showAddCompanyDialog} 
            onOpenChange={setShowAddCompanyDialog} 
        />
    </div>
  );
}
