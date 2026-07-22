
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
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Clock, X, Calendar, FileText, Loader2, FileImage, Trash2 } from 'lucide-react';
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
  'Pending': 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border-red-200',
  'In Progress': 'bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300 border-orange-200',
  'Resolved': 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300 border-green-200',
  'Cancelled': 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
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
    // Strictly filter to 'staff' role only as per requirement
    return allUsers.filter(user => user.role === 'staff' && user.status === 'active');
  }, [allUsers]);

  const staffOptions: OptionType[] = useMemo(() => {
    return staffUsers.map(user => ({
        value: user.uid,
        label: user.displayName || user.email,
    }));
  }, [staffUsers]);

  const currentUserTroubleshootingRole = useMemo(() => {
    if (!troubleshooting || !profile) return null;
    return troubleshooting.members.find(m => m.uid === profile.uid)?.role;
  }, [troubleshooting, profile]);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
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

  // Sync troubleshooting data to form only when not dirty to avoid losing user input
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
        status: troubleshooting.status || 'Pending',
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
    await new Promise(resolve => setTimeout(resolve, 800));

    // Exclude members/memberUids from this update to avoid clobbering separate management logic
    const { ...dataToSave } = values;

    updateDocumentNonBlocking(doc(firestore, 'troubleshooting', troubleshooting.id), {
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
    form.reset(values); // Reset dirty state with new values
    setIsSaving(false);
    router.push('/troubleshooting');
  }

  const isLoading = isClientsLoading || isTroubleshootingLoading || isAuthLoading || isProjectsLoading || isUsersLoading;

  if (isLoading || !canAccessSession) {
    return (
      <div className="p-8 space-y-6">
        <Button variant="ghost" onClick={() => router.back()} className="mb-6">
            <ArrowLeft />
            Back
        </Button>
        <Skeleton className="h-96 w-full"/>
      </div>
    );
  }

  const isTimeInEditable = !isReadOnly && (status === 'In Progress' || status === 'Resolved');
  const isTimeOutEditable = !isReadOnly && (status === 'Resolved');

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <div className="flex justify-between items-center mb-6">
            <Button variant="ghost" onClick={() => router.back()}>
              <ArrowLeft className="mr-2 h-4 w-4" /> 
              Back
            </Button>
            {troubleshooting.status === 'Resolved' && (
                <Button asChild variant="outline" className="gap-2">
                    <Link href={`/troubleshooting/${troubleshooting.id}/report`}>
                        <FileText className="h-4 w-4" /> View Report
                    </Link>
                </Button>
            )}
        </div>
        
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                    <CardHeader>
                        <div className="flex justify-between items-start">
                            <div>
                                <div className="flex items-center gap-3">
                                    <CardTitle className="font-headline text-2xl">{isReadOnly ? 'View Details' : 'Edit Troubleshooting Details'}</CardTitle>
                                    <Badge variant="outline" className={cn("capitalize", statusStyles[status])}>{status}</Badge>
                                </div>
                                <CardDescription className="mt-1">Update details for this troubleshooting session.</CardDescription>
                            </div>
                            <div className="text-right text-sm text-muted-foreground flex flex-col items-end gap-1">
                                {troubleshooting.createdAt && (
                                  <div className="flex items-center gap-2">
                                    <Calendar className="h-4 w-4" />
                                    <span>Created: {format(new Date(troubleshooting.createdAt), 'MMM dd, yyyy p')}</span>
                                  </div>
                                )}
                                {isOverdue && status === 'Pending' && (
                                  <div className="flex items-center gap-2 font-bold animate-blink text-destructive">
                                    <Clock className="h-4 w-4" />
                                    <span>Overdue</span>
                                  </div>
                                )}
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-6 pt-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                                <FormField
                                  control={form.control}
                                  name="title"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Title</FormLabel>
                                      <FormControl>
                                        <Input placeholder="Summary of the issue" {...field} className="h-10" disabled={isReadOnly} />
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
                                      <FormLabel>Client (Optional)</FormLabel>
                                      <div className="flex items-center gap-2">
                                        <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                          <PopoverTrigger asChild>
                                            <FormControl>
                                              <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                disabled={isReadOnly}
                                              >
                                                {field.value ? clients?.find(c => c.id === field.value)?.name : "Select a client"}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                              </Button>
                                            </FormControl>
                                          </PopoverTrigger>
                                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                              <CommandInput placeholder="Search client..." />
                                              <CommandList>
                                                <CommandEmpty>No client found.</CommandEmpty>
                                                <CommandGroup>
                                                  {clients?.map(client => (
                                                    <CommandItem
                                                      key={client.id}
                                                      value={client.name}
                                                      onSelect={() => {
                                                        form.setValue("clientId", client.id === field.value ? "" : client.id, { shouldDirty: true });
                                                        setOpenClientPopover(false);
                                                      }}
                                                    >
                                                      <Check className={cn("mr-2 h-4 w-4", client.id === field.value ? "opacity-100" : "opacity-0")} />
                                                      {client.name}
                                                    </CommandItem>
                                                  ))}
                                                </CommandGroup>
                                              </CommandList>
                                            </Command>
                                          </PopoverContent>
                                        </Popover>
                                        {isManagerOrAdmin && (
                                          <Button variant="outline" size="icon" asChild type="button" disabled={isReadOnly} className="h-10 w-10 flex-shrink-0">
                                            <Link href="/clients/new">
                                              <PlusCircle className="h-4 w-4" />
                                            </Link>
                                          </Button>
                                        )}
                                      </div>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                                <FormField
                                  control={form.control}
                                  name="concernPerson"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Met Person (Optional)</FormLabel>
                                      <FormControl>
                                        <Input placeholder="John Doe" {...field} className="h-10" disabled={isReadOnly} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name="contactNumber"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Contact Number (Optional)</FormLabel>
                                      <FormControl>
                                        <Input placeholder="+971 50 123 4567" {...field} className="h-10" disabled={isReadOnly} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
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
                                              className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                              disabled={isReadOnly || !selectedClientId}
                                            >
                                              {field.value ? clientProjects.find(p => p.id === field.value)?.name : "Select a project"}
                                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                          </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                          <Command>
                                            <CommandInput placeholder="Search project..." />
                                            <CommandList>
                                              <CommandEmpty>No projects found.</CommandEmpty>
                                              <CommandGroup>
                                                {clientProjects.map(p => (
                                                  <CommandItem
                                                    key={p.id}
                                                    value={p.name}
                                                    onSelect={() => {
                                                      form.setValue("projectId", p.id === field.value ? "" : p.id, { shouldDirty: true });
                                                      setOpenProjectPopover(false);
                                                    }}
                                                  >
                                                    <Check className={cn("mr-2 h-4 w-4", p.id === field.value ? "opacity-100" : "opacity-0")} />
                                                    {p.name}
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
                                <FormField
                                  control={form.control}
                                  name="supportType"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Support Type</FormLabel>
                                      <Popover open={openSupportTypePopover} onOpenChange={setOpenSupportTypePopover}>
                                        <PopoverTrigger asChild>
                                          <FormControl>
                                            <Button
                                              variant="outline"
                                              className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                              disabled={isReadOnly}
                                            >
                                              {field.value ? supportTypeOptions.find(o => o.value === field.value)?.label : "Select support method"}
                                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                          </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                          <Command>
                                            <CommandList>
                                              <CommandGroup>
                                                {supportTypeOptions.map(o => (
                                                  <CommandItem
                                                    key={o.value}
                                                    onSelect={() => {
                                                      form.setValue("supportType", o.value, { shouldDirty: true });
                                                      setOpenSupportTypePopover(false);
                                                    }}
                                                  >
                                                    <Check className={cn("mr-2 h-4 w-4", o.value === field.value ? "opacity-100" : "opacity-0")} />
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
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                                <FormField
                                  control={form.control}
                                  name="sessionDate"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Session Date</FormLabel>
                                      <FormControl>
                                        <Input type="date" {...field} className="h-10" disabled={isReadOnly} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name="date"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Due Date</FormLabel>
                                      <FormControl>
                                        <Input type="date" {...field} className="h-10" disabled={isReadOnly} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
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
                                              className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                              disabled={isReadOnly}
                                            >
                                              {field.value ? troubleshootingStatusOptions.find(o => o.value === field.value)?.label : "Select status"}
                                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                          </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                          <Command>
                                            <CommandList>
                                              <CommandGroup>
                                                {troubleshootingStatusOptions.map(o => (
                                                  <CommandItem
                                                    key={o.value}
                                                    onSelect={() => {
                                                      form.setValue("status", o.value as any, { shouldDirty: true });
                                                      setOpenStatusPopover(false);
                                                    }}
                                                  >
                                                    <Check className={cn("mr-2 h-4 w-4", o.value === field.value ? "opacity-100" : "opacity-0")} />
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
                                <FormField
                                  control={form.control}
                                  name="assistanceUids"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Assistance (Optional)</FormLabel>
                                      <FormControl>
                                        <MultiSelect
                                          options={staffOptions}
                                          selected={field.value || []}
                                          onChange={field.onChange}
                                          placeholder="Select staff members"
                                          className="w-full"
                                          disabled={isUsersLoading || isReadOnly}
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                                <FormField
                                  control={form.control}
                                  name="timeIn"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Time In (Date & Time)</FormLabel>
                                      <FormControl>
                                        <Input type="datetime-local" {...field} className="h-10" disabled={!isTimeInEditable} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name="timeOut"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Time Out (Date & Time)</FormLabel>
                                      <FormControl>
                                        <Input type="datetime-local" {...field} className="h-10" disabled={!isTimeOutEditable} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                            </div>

                            {duration && (
                              <div className="flex items-center gap-2 pt-2 text-sm font-semibold text-primary">
                                <Clock className="h-4 w-4" />
                                <span>On-Site Duration: {duration}</span>
                              </div>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                  control={form.control}
                                  name="issueNotes"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Issue Notes (Optional)</FormLabel>
                                      <FormControl>
                                        <Textarea placeholder="Describe the problem..." {...field} rows={6} disabled={isReadOnly} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name="resolvedSummary"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Resolved Summary (Optional)</FormLabel>
                                      <FormControl>
                                        <Textarea placeholder="Explain how the issue was resolved..." {...field} rows={6} disabled={isReadOnly} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                            </div>
                            
                            {status === 'Resolved' && (
                                <div className="space-y-6 pt-4 border-t border-dashed">
                                    <h3 className="text-lg font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                        <Check className="h-5 w-5" /> Client Acknowledgement
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                                        <div className="space-y-4">
                                            <FormField
                                                control={form.control}
                                                name="clientRepresentativeName"
                                                render={({ field }) => (
                                                    <FormItem className="flex flex-col">
                                                        <FormLabel>Client Representative Name</FormLabel>
                                                        <FormControl>
                                                            <Input placeholder="Enter representative name" {...field} className="h-10" disabled={isReadOnly} />
                                                        </FormControl>
                                                        <FormDescription>The person who verified the resolution.</FormDescription>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            <div className="space-y-2">
                                                <Label className="text-sm font-medium">Capture Signature</Label>
                                                <div className="flex gap-2">
                                                    <Button variant="outline" size="sm" type="button" disabled={isReadOnly} onClick={() => document.getElementById('signature-upload')?.click()}>
                                                        Upload Signature PNG
                                                    </Button>
                                                    {clientSignature && (
                                                        <Button variant="ghost" size="sm" type="button" className="text-destructive" onClick={() => form.setValue('clientSignature', '', { shouldDirty: true })}>
                                                            <Trash2 className="h-4 w-4 mr-2" /> Remove
                                                        </Button>
                                                    )}
                                                </div>
                                                <input id="signature-upload" type="file" accept="image/png" className="hidden" onChange={handleSignatureUpload} />
                                            </div>
                                        </div>
                                        <div className="border-2 border-dashed rounded-lg p-4 bg-muted/30 flex flex-col items-center justify-center min-h-[140px] relative">
                                            {clientSignature ? (
                                                <div className="bg-white p-2 rounded shadow-sm">
                                                    <img src={clientSignature} alt="Client Signature" className="max-h-24 object-contain" />
                                                </div>
                                            ) : (
                                                <div className="text-center text-muted-foreground opacity-40">
                                                    <FileImage className="h-10 w-10 mx-auto mb-2" />
                                                    <p className="text-[10px] uppercase font-black tracking-widest leading-none">Awaiting Signature</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </CardContent>
                    {!isReadOnly && (
                        <CardFooter className="flex justify-end border-t pt-6 bg-muted/5">
                            <Button type="submit" disabled={isSaving}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {isSaving ? 'Saving Progress...' : 'Save Changes'}
                            </Button>
                        </CardFooter>
                    )}
                </Card>
            </form>
        </Form>

        {isManagerOrAdmin && (
          <TroubleshootingMembers 
            key={troubleshooting.id} 
            troubleshooting={troubleshooting} 
          />
        )}
    </div>
  );
}
