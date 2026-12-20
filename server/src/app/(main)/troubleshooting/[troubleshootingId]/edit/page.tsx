
'use client';

import { useState, useEffect, useMemo, ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { useFirestore, useDoc, useMemoFirebase, useCollection, updateDocumentNonBlocking, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { doc, collection } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  ArrowLeft, 
  PlusCircle, 
  Check, 
  ChevronsUpDown, 
  Clock, 
  Calendar, 
  FileText, 
  Loader2, 
  FileImage, 
  Trash2, 
  Wrench, 
  Building2, 
  ShieldCheck 
} from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, Troubleshooting, TroubleshootingStatus, UserProfile, TroubleshootingSupportType } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import TroubleshootingMembers from '@/components/troubleshooting/troubleshooting-members';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { differenceInMinutes, format, isAfter, startOfDay } from 'date-fns';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';
import { Badge } from '@/components/ui/badge';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const troubleshootingSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().optional(),
  concernPerson: z.string().optional(),
  contactNumber: z.string().optional(),
  projectId: z.string().optional(),
  sessionDate: z.string().min(1, { message: 'Please select a session date.' }),
  date: z.string().min(1, { message: 'Please select a due date.' }),
  timeIn: z.string().optional(),
  timeOut: z.string().optional(),
  assistanceUids: z.array(z.string()).optional(),
  supportType: z.enum(['Online', 'Onsite'], { 
    required_error: 'Please select a support type.',
    invalid_type_error: 'Please select a support type.' 
  }),
  issueNotes: z.string().optional(),
  resolvedSummary: z.string().optional(),
  status: z.enum(['Pending', 'In Progress', 'Resolved', 'Cancelled']),
  clientRepresentativeName: z.string().optional(),
  clientSignature: z.string().optional(),
}).refine(data => {
    if (data.status === 'In Progress' || data.status === 'Resolved') {
        return !!data.timeIn && data.timeIn.length > 0;
    }
    return true;
}, {
    message: 'Time In is required when session is in progress or resolved.',
    path: ['timeIn'],
}).refine(data => {
    if (data.status === 'Resolved') {
        return !!data.timeOut && data.timeOut.length > 0;
    }
    return true;
}, {
    message: 'Time Out is required when session is resolved.',
    path: ['timeOut'],
});

const troubleshootingStatuses: TroubleshootingStatus[] = ['Pending', 'In Progress', 'Resolved', 'Cancelled'];
const supportTypeOptions: {value: TroubleshootingSupportType, label: string}[] = [{value: 'Online', label: 'Online'}, {value: 'Onsite', label: 'Onsite'}];

const statusStyles: Record<string, string> = {
  'Pending': 'bg-amber-50 text-amber-700 border-amber-200/60',
  'In Progress': 'bg-blue-50 text-blue-700 border-blue-200/60',
  'Resolved': 'bg-emerald-50 text-[#2e5b3e] border-emerald-200/60 font-semibold',
  'Cancelled': 'bg-gray-100 text-gray-600 border-gray-200',
};

const troubleshootingStatusOptions = troubleshootingStatuses.map(status => ({
  value: status,
  label: status.charAt(0).toUpperCase() + status.slice(1)
}));

export default function EditTroubleshootingPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ troubleshootingId: string }>();
  const troubleshootingId = params.troubleshootingId;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [openSupportTypePopover, setOpenSupportTypePopover] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const troubleshootingRef = useMemoFirebase(() => {
    if (!firestore || !troubleshootingId) return null;
    return doc(firestore, 'troubleshooting', troubleshootingId);
  }, [firestore, troubleshootingId]);
  const { data: troubleshooting, isLoading: isTroubleshootingLoading } = useDoc<Troubleshooting>(troubleshootingRef);

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);
  const { projects, isLoading: isProjectsLoading } = useProjects();

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => user.role === 'project staff' && user.status === 'active');
  }, [allUsers]);

  const staffOptions: OptionType[] = useMemo(() => {
    return staffUsers.map(user => ({
        value: user.uid,
        label: user.displayName || user.email,
    }));
  }, [staffUsers]);

  const currentUserTroubleshootingRole = useMemo(() => {
    if (!troubleshooting || !profile || !troubleshooting.members) return null;
    return troubleshooting.members.find(m => m.uid === profile.uid)?.role;
  }, [troubleshooting, profile]);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager' || profile.role === 'office-staff';
  }, [profile]);
  
  const isAssignedAssistant = useMemo(() => {
      if (!troubleshooting || !profile) return false;
      return troubleshooting.assistanceUids?.includes(profile.uid);
  }, [troubleshooting, profile]);
  
  const canEditDetails = useMemo(() => {
    if (isManagerOrAdmin) return true;
    if (!currentUserTroubleshootingRole) return false;
    return currentUserTroubleshootingRole === 'owner' || currentUserTroubleshootingRole === 'editor';
  }, [currentUserTroubleshootingRole, isManagerOrAdmin]);

  const canAccessSession = useMemo(() => {
    return canEditDetails || isAssignedAssistant;
  }, [canEditDetails, isAssignedAssistant]);

  const isReadOnly = useMemo(() => {
    return isAssignedAssistant && !canEditDetails;
  }, [isAssignedAssistant, canEditDetails]);

  const isOverdue = useMemo(() => {
    if (!troubleshooting?.date) return false;
    const today = startOfDay(new Date());
    const dueDate = startOfDay(new Date(troubleshooting.date));
    return isAfter(today, dueDate);
  }, [troubleshooting?.date]);

  const form = useForm<z.infer<typeof troubleshootingSchema>>({
    resolver: zodResolver(troubleshootingSchema),
    defaultValues: {
      title: '',
      clientId: '',
      concernPerson: '',
      contactNumber: '',
      projectId: '',
      sessionDate: '',
      date: '',
      timeIn: '',
      timeOut: '',
      issueNotes: '',
      resolvedSummary: '',
      assistanceUids: [],
      supportType: undefined,
      status: 'Pending',
      clientRepresentativeName: '',
      clientSignature: '',
    },
  });
  
  useLeavePrompt(form.formState.isDirty && !isReadOnly);
  
  const selectedClientId = form.watch('clientId');
  const status = form.watch('status');
  const timeInValue = form.watch('timeIn');
  const timeOutValue = form.watch('timeOut');
  const clientSignature = form.watch('clientSignature');

  const duration = useMemo(() => {
    if (!timeInValue || !timeOutValue) return null;
    try {
        const start = new Date(timeInValue);
        const end = new Date(timeOutValue);
        const diff = differenceInMinutes(end, start);
        if (diff < 0) return 'Invalid range';
        return `${Math.floor(diff / 60)}h ${diff % 60}m`;
    } catch (e) { return null; }
  }, [timeInValue, timeOutValue]);

  const clientProjects = useMemo(() => {
    if (!selectedClientId || isProjectsLoading) return [];
    return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId, isProjectsLoading]);

  useEffect(() => {
    if (troubleshooting && !form.formState.isDirty) {
      form.reset({
        title: troubleshooting.title,
        clientId: troubleshooting.clientId || '',
        concernPerson: troubleshooting.concernPerson || '',
        contactNumber: troubleshooting.contactNumber || '',
        projectId: troubleshooting.projectId || '',
        sessionDate: troubleshooting.sessionDate || troubleshooting.date || '',
        date: troubleshooting.date || '',
        timeIn: troubleshooting.timeIn || '',
        timeOut: troubleshooting.timeOut || '',
        issueNotes: troubleshooting.issueNotes || '',
        resolvedSummary: troubleshooting.resolvedSummary || '',
        assistanceUids: troubleshooting.assistanceUids || [],
        supportType: troubleshooting.supportType,
        status: troubleshooting.status === 'Deleted' ? 'Pending' : (troubleshooting.status || 'Pending'),
        clientRepresentativeName: troubleshooting.clientRepresentativeName || '',
        clientSignature: troubleshooting.clientSignature || '',
      });
    }
  }, [troubleshooting, form]);
  
   useEffect(() => {
    if (selectedClientId && clientProjects.length > 0) {
      const currentProject = clientProjects.find(p => p.id === form.getValues('projectId'));
      if (!currentProject) {
        form.setValue('projectId', '');
      }
    } else {
      form.setValue('projectId', '');
    }
  }, [selectedClientId, clientProjects, form]);

  const handleSignatureUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 150 * 1024) {
        toast({ variant: 'destructive', title: 'Image too large', description: 'Please upload an image smaller than 150KB.' });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          form.setValue('clientSignature', reader.result, { shouldDirty: true });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  async function onSubmit(values: z.infer<typeof troubleshootingSchema>) {
    if (!firestore || !troubleshooting || !canEditDetails || !profile) return;
    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = projects.find(p => p.id === values.projectId);

    setIsSaving(true);

    const { ...dataToSave } = values;

    await updateDocumentNonBlocking(doc(firestore, 'troubleshooting', troubleshooting.id), {
        ...dataToSave,
        clientId: values.clientId || '',
        clientName: selectedClient?.name || '',
        projectId: values.projectId || '',
        projectName: selectedProject?.name || '',
        updatedAt: new Date().toISOString(),
        updatedByUid: profile.uid,
        updatedByName: profile.displayName || profile.email,
    });
    
    toast({ title: 'Session Updated' });
    form.reset(values);
    setIsSaving(false);
    router.push('/troubleshooting');
  }

  const isLoading = isClientsLoading || isTroubleshootingLoading || isAuthLoading || isProjectsLoading || isUsersLoading;

  if (isLoading || !canAccessSession) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4 px-5 sm:px-6">
            <Skeleton className="h-7 w-48 rounded-md" />
            <Skeleton className="h-4 w-64 mt-1.5 rounded-md" />
          </CardHeader>
          <CardContent className="space-y-5 pt-6 p-5 sm:p-6">
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </CardContent>
        </Card>
      </div>
    );
  }

  const isTimeInEditable = !isReadOnly && (status === 'In Progress' || status === 'Resolved');
  const isTimeOutEditable = !isReadOnly && (status === 'Resolved');

  return (
    <div className="space-y-3 pb-6 max-w-6xl mx-auto p-2.5 sm:p-4">
      <PageHeroBanner
        title={troubleshooting?.title || (isReadOnly ? 'View Troubleshooting Details' : 'Edit Troubleshooting Details')}
        subtitle="Update technical support specifications, timings, and resolution outcomes."
        badge={status}
        icon={<Wrench className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.back()}
              className="rounded-xl h-8 px-3 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back to Troubleshooting
            </Button>
            {troubleshooting?.status === 'Resolved' && (
              <Button asChild className="rounded-xl px-3.5 h-8 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all">
                <Link href={`/troubleshooting/${troubleshooting.id}/report`}>
                  <FileText className="mr-1.5 h-3.5 w-3.5" /> View Report
                </Link>
              </Button>
            )}
          </>
        }
      />

      <div className={cn('grid grid-cols-1 gap-4 items-start', isManagerOrAdmin && troubleshooting && 'lg:grid-cols-12')}>
        <div className={cn(isManagerOrAdmin && troubleshooting ? 'lg:col-span-8' : 'lg:col-span-12')}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
          <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2.5 px-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <Wrench className="h-3.5 w-3.5" />
                  </div>
                  <CardTitle className="text-sm font-bold text-gray-900 tracking-tight">
                    {isReadOnly ? 'Session Overview' : 'Edit Troubleshooting Details'}
                  </CardTitle>
                  <Badge variant="outline" className={cn("capitalize text-[10px] font-semibold rounded-md border px-2 py-0", statusStyles[status])}>
                    {status}
                  </Badge>
                </div>

                <div className="text-right text-[11px] text-gray-500 flex items-center gap-3">
                  {troubleshooting?.createdAt && (
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-gray-400" />
                      <span>Created: {format(new Date(troubleshooting.createdAt), 'MMM dd, yyyy')}</span>
                    </div>
                  )}
                  {isOverdue && status === 'Pending' && (
                    <div className="flex items-center gap-1 font-bold text-red-600 animate-pulse">
                      <Clock className="h-3 w-3" />
                      <span>Overdue</span>
                    </div>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-3.5 sm:p-4 space-y-3">
              {/* Section 1: Overview & Client Information (Intelligent 12-col single row) */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 pb-1 border-b border-gray-100">
                  <Building2 className="h-3.5 w-3.5 text-[#52ab76]" />
                  <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#2e5b3e]">1. Session Overview &amp; Client Details</h3>
                </div>

                <div className={cn('grid grid-cols-1 gap-2.5', isManagerOrAdmin ? 'md:grid-cols-2' : 'md:grid-cols-12')}>
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem className={cn('space-y-1', !isManagerOrAdmin && 'md:col-span-4')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Issue Title *</FormLabel>
                        <FormControl>
                          <Input placeholder="Summary of the issue" {...field} className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" disabled={isReadOnly} />
                        </FormControl>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem className={cn('space-y-1', !isManagerOrAdmin && 'md:col-span-3')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Client Organization</FormLabel>
                        <div className="flex items-center gap-1.5">
                          <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn(
                                    "w-full justify-between h-8 px-2.5 text-xs rounded-lg border-gray-200 font-normal truncate",
                                    !field.value && "text-gray-400"
                                  )}
                                  disabled={isReadOnly}
                                >
                                  <span className="truncate">{field.value ? clients?.find(c => c.id === field.value)?.name : "Select client..."}</span>
                                  <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 text-gray-400" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[220px] p-0 rounded-xl">
                              <Command>
                                <CommandInput placeholder="Search client..." className="h-8 text-xs" />
                                <CommandList>
                                  <CommandEmpty className="py-2 text-center text-xs text-gray-500">No client found.</CommandEmpty>
                                  <CommandGroup>
                                    {clients?.map(client => (
                                      <CommandItem
                                        key={client.id}
                                        value={client.name}
                                        className="text-xs rounded-lg cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("clientId", client.id === field.value ? "" : client.id, { shouldDirty: true });
                                          setOpenClientPopover(false);
                                        }}
                                      >
                                        <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", client.id === field.value ? "opacity-100" : "opacity-0")} />
                                        {client.name}
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          {isManagerOrAdmin && (
                            <Button variant="outline" size="icon" asChild type="button" disabled={isReadOnly} className="h-8 w-8 rounded-lg border-gray-200 shrink-0 hover:bg-emerald-50 hover:text-[#52ab76]">
                              <Link href="/clients/new">
                                <PlusCircle className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          )}
                        </div>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="concernPerson"
                    render={({ field }) => (
                      <FormItem className={cn('space-y-1', !isManagerOrAdmin && 'md:col-span-3')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Met Person</FormLabel>
                        <FormControl>
                          <Input placeholder="John Doe" {...field} className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" disabled={isReadOnly} />
                        </FormControl>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="contactNumber"
                    render={({ field }) => (
                      <FormItem className={cn('space-y-1', !isManagerOrAdmin && 'md:col-span-2')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Contact No.</FormLabel>
                        <FormControl>
                          <Input placeholder="+971 50..." {...field} className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" disabled={isReadOnly} />
                        </FormControl>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 2: Schedule, Support & Timing Configuration */}
              <div className="space-y-2">
                <div className="flex items-center justify-between pb-1 border-b border-gray-100">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#52ab76]" />
                    <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#2e5b3e]">2. Schedule, Support &amp; Timing</h3>
                  </div>
                  {duration && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-[10px] font-bold text-[#2e5b3e]">
                      <Clock className="h-3 w-3 text-[#52ab76]" />
                      Duration: {duration}
                    </span>
                  )}
                </div>

                <div className={cn('grid grid-cols-2 gap-2.5', isManagerOrAdmin ? 'md:grid-cols-4' : 'md:grid-cols-12')}>
                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem className={cn('col-span-1 space-y-1', !isManagerOrAdmin && 'md:col-span-2')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Status *</FormLabel>
                        <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn(
                                  "w-full justify-between h-8 px-2.5 text-xs rounded-lg border-gray-200 font-normal",
                                  !field.value && "text-gray-400"
                                )}
                                disabled={isReadOnly}
                              >
                                <span className="truncate">{field.value ? troubleshootingStatusOptions.find(o => o.value === field.value)?.label : "Status..."}</span>
                                <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 text-gray-400" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[140px] p-0 rounded-xl">
                            <Command>
                              <CommandList>
                                <CommandGroup>
                                  {troubleshootingStatusOptions.map(o => (
                                    <CommandItem
                                      key={o.value}
                                      value={o.label}
                                      className="text-xs rounded-lg cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("status", o.value as any, { shouldDirty: true });
                                        setOpenStatusPopover(false);
                                      }}
                                    >
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", o.value === field.value ? "opacity-100" : "opacity-0")} />
                                      {o.label}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="supportType"
                    render={({ field }) => (
                      <FormItem className={cn('col-span-1 space-y-1', !isManagerOrAdmin && 'md:col-span-2')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Support Type *</FormLabel>
                        <Popover open={openSupportTypePopover} onOpenChange={setOpenSupportTypePopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn(
                                  "w-full justify-between h-8 px-2.5 text-xs rounded-lg border-gray-200 font-normal",
                                  !field.value && "text-gray-400"
                                )}
                                disabled={isReadOnly}
                              >
                                <span className="truncate">{field.value ? supportTypeOptions.find(o => o.value === field.value)?.label : "Method..."}</span>
                                <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 text-gray-400" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[140px] p-0 rounded-xl">
                            <Command>
                              <CommandList>
                                <CommandGroup>
                                  {supportTypeOptions.map(o => (
                                    <CommandItem
                                      key={o.value}
                                      value={o.label}
                                      className="text-xs rounded-lg cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("supportType", o.value, { shouldDirty: true });
                                        setOpenSupportTypePopover(false);
                                      }}
                                    >
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", o.value === field.value ? "opacity-100" : "opacity-0")} />
                                      {o.label}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="sessionDate"
                    render={({ field }) => (
                      <FormItem className={cn('col-span-1 space-y-1', !isManagerOrAdmin && 'md:col-span-2')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Session Date *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-8 text-xs rounded-lg border-gray-200 px-2 focus-visible:ring-emerald-500" disabled={isReadOnly} />
                        </FormControl>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="date"
                    render={({ field }) => (
                      <FormItem className={cn('col-span-1 space-y-1', !isManagerOrAdmin && 'md:col-span-2')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Due Date *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-8 text-xs rounded-lg border-gray-200 px-2 focus-visible:ring-emerald-500" disabled={isReadOnly} />
                        </FormControl>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="projectId"
                    render={({ field }) => (
                      <FormItem className={cn('col-span-2 space-y-1', isManagerOrAdmin ? 'md:col-span-2' : 'md:col-span-4')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Associated Project</FormLabel>
                        <Popover open={openProjectPopover} onOpenChange={setOpenProjectPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn(
                                  "w-full justify-between h-8 px-2.5 text-xs rounded-lg border-gray-200 font-normal",
                                  !field.value && "text-gray-400"
                                )}
                                disabled={isReadOnly || !selectedClientId}
                              >
                                <span className="truncate">{field.value ? clientProjects.find(p => p.id === field.value)?.name : (selectedClientId ? "Select project..." : "Select client first")}</span>
                                <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 text-gray-400" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                            <Command>
                              <CommandInput placeholder="Search project..." className="h-8 text-xs" />
                              <CommandList>
                                <CommandEmpty className="py-2 text-center text-xs text-gray-500">No project found.</CommandEmpty>
                                <CommandGroup>
                                  {clientProjects.map(p => (
                                    <CommandItem
                                      key={p.id}
                                      value={p.name}
                                      className="text-xs rounded-lg cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("projectId", p.id === field.value ? "" : p.id, { shouldDirty: true });
                                        setOpenProjectPopover(false);
                                      }}
                                    >
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", p.id === field.value ? "opacity-100" : "opacity-0")} />
                                      {p.name}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="assistanceUids"
                    render={({ field }) => (
                      <FormItem className={cn('col-span-2 space-y-1', isManagerOrAdmin ? 'md:col-span-2' : 'md:col-span-6')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Assistance Staff</FormLabel>
                        <FormControl>
                          <MultiSelect
                            options={staffOptions}
                            selected={field.value || []}
                            onChange={field.onChange}
                            placeholder="Select assistant staff..."
                            className="w-full text-xs rounded-lg"
                            disabled={isUsersLoading || isReadOnly}
                          />
                        </FormControl>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="timeIn"
                    render={({ field }) => (
                      <FormItem className={cn('col-span-1 space-y-1', isManagerOrAdmin ? 'md:col-span-2' : 'md:col-span-3')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Time In</FormLabel>
                        <FormControl>
                          <Input type="datetime-local" {...field} className="h-8 text-xs rounded-lg border-gray-200 px-2 focus-visible:ring-emerald-500" disabled={!isTimeInEditable} />
                        </FormControl>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="timeOut"
                    render={({ field }) => (
                      <FormItem className={cn('col-span-1 space-y-1', isManagerOrAdmin ? 'md:col-span-2' : 'md:col-span-3')}>
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Time Out</FormLabel>
                        <FormControl>
                          <Input type="datetime-local" {...field} className="h-8 text-xs rounded-lg border-gray-200 px-2 focus-visible:ring-emerald-500" disabled={!isTimeOutEditable} />
                        </FormControl>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 3: Field Notes & Resolution */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 pb-1 border-b border-gray-100">
                  <FileText className="h-3.5 w-3.5 text-[#52ab76]" />
                  <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#2e5b3e]">3. Issue Notes &amp; Resolution</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <FormField
                    control={form.control}
                    name="issueNotes"
                    render={({ field }) => (
                      <FormItem className="space-y-1">
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Issue Notes</FormLabel>
                        <FormControl>
                          <Textarea placeholder="Describe the problem..." {...field} rows={2} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 min-h-[60px] resize-none" disabled={isReadOnly} />
                        </FormControl>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="resolvedSummary"
                    render={({ field }) => (
                      <FormItem className="space-y-1">
                        <FormLabel className="text-[11px] font-semibold text-gray-700">Resolution Summary</FormLabel>
                        <FormControl>
                          <Textarea placeholder="Explain how the issue was resolved..." {...field} rows={2} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 min-h-[60px] resize-none" disabled={isReadOnly} />
                        </FormControl>
                        <FormMessage className="text-[10px]" />
                      </FormItem>
                    )}
                  />
                </div>

                {status === 'Resolved' && (
                  <div className="space-y-4 pt-4 border-t border-dashed border-gray-200">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[#52ab76]" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">Client Acknowledgement</h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start bg-emerald-50/30 p-4 rounded-xl border border-emerald-100">
                      <div className="space-y-3">
                        <FormField
                          control={form.control}
                          name="clientRepresentativeName"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs font-semibold text-gray-700">Client Representative Name</FormLabel>
                              <FormControl>
                                <Input placeholder="Enter representative name" {...field} className="h-9 text-xs rounded-lg border-gray-200 bg-white" disabled={isReadOnly} />
                              </FormControl>
                              <FormDescription className="text-[11px] text-gray-500">Person who verified the resolution on site.</FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <div className="space-y-2">
                          <Label className="text-xs font-semibold text-gray-700">Client Signature</Label>
                          <div className="flex gap-2">
                            <Button variant="outline" size="sm" type="button" disabled={isReadOnly} onClick={() => document.getElementById('signature-upload')?.click()} className="h-8 text-xs font-semibold rounded-lg border-gray-200 bg-white">
                              Upload Signature PNG
                            </Button>
                            {clientSignature && (
                              <Button variant="ghost" size="sm" type="button" className="h-8 text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg" onClick={() => form.setValue('clientSignature', '', { shouldDirty: true })}>
                                <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
                              </Button>
                            )}
                          </div>
                          <input id="signature-upload" type="file" accept="image/png" className="hidden" onChange={handleSignatureUpload} />
                        </div>
                      </div>

                      <div className="border-2 border-dashed border-emerald-200/80 rounded-xl p-4 bg-white flex flex-col items-center justify-center min-h-[130px] relative">
                        {clientSignature ? (
                          <div className="p-2 bg-white rounded-lg shadow-2xs">
                            <img src={clientSignature} alt="Client Signature" className="max-h-24 object-contain" />
                          </div>
                        ) : (
                          <div className="text-center text-gray-400">
                            <FileImage className="h-8 w-8 mx-auto mb-1.5 opacity-60 text-[#52ab76]" />
                            <p className="text-[10px] uppercase font-bold tracking-widest">Awaiting Signature</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Action Button */}
              {!isReadOnly && (
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                  <Button 
                    type="button" 
                    variant="outline" 
                    size="sm"
                    onClick={() => router.back()}
                    className="h-9 text-xs font-semibold rounded-lg border-gray-200"
                  >
                    Cancel
                  </Button>

                  <Button 
                    type="submit" 
                    disabled={isSaving}
                    className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
                  >
                    {isSaving && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                    {isSaving ? 'Saving Progress...' : 'Save Changes'}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </form>
      </Form>
        </div>

        {isManagerOrAdmin && troubleshooting && (
          <div className="lg:col-span-4">
            <TroubleshootingMembers
              key={troubleshooting.id}
              troubleshooting={troubleshooting}
            />
          </div>
        )}
      </div>
    </div>
  );
}
