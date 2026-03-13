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
  FormDescription,
} from '@/components/ui/form';
import { useFirestore, useCollection, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection, doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Clock, X, Calendar, FileText, Loader2 } from 'lucide-react';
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
  date: z.string().min(1, { message: 'Please select a due date.' }),
  timeIn: z.string().optional(),
  timeOut: z.string().optional(),
  assistanceUids: z.array(z.string()).optional(),
  supportType: z.enum(['Online', 'Onsite']).optional(),
  issueNotes: z.string().optional(),
  resolvedSummary: z.string().optional(),
  status: z.enum(['Pending', 'In Progress', 'Resolved', 'Cancelled']),
  clientRepresentativeName: z.string().optional(),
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

  const troubleshootingRef = useMemoFirebase(() => {
    if (!firestore || !troubleshootingId) return null;
    return doc(firestore, 'troubleshooting', troubleshootingId);
  }, [firestore, troubleshootingId]);
  const { data: troubleshooting, isLoading: isTroubleshootingLoading } = useDoc<Troubleshooting>(troubleshootingRef);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);
  const { projects, isLoading: isProjectsLoading } = useProjects();

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => user.role === 'staff' || user.role === 'manager' || user.role === 'admin');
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

  const shouldMoveDueDate = useMemo(() => {
    if (!profile || !troubleshooting || !allUsers) return false;
    
    const isCurrentUserStaff = profile.role === 'staff';
    const ownerMember = troubleshooting.members.find(m => m.role === 'owner');
    const ownerProfile = allUsers.find(u => u.uid === ownerMember?.uid);
    const isEntryOwnedByAdmin = ownerProfile?.role === 'admin';
    
    return isCurrentUserStaff && isEntryOwnedByAdmin;
  }, [profile, troubleshooting, allUsers]);

  const isOverdue = useMemo(() => {
    if (!troubleshooting?.date) return false;
    const today = startOfDay(new Date());
    const dueDate = startOfDay(new Date(troubleshooting.date));
    return isAfter(today, dueDate);
  }, [troubleshooting?.date]);


  useEffect(() => {
    if (!isTroubleshootingLoading && !isAuthLoading && troubleshooting && !canAccessSession) {
        toast({
            variant: 'destructive',
            title: 'Permission Denied',
            description: 'You do not have permission to access this session.',
        });
        router.push('/troubleshooting');
    }
  }, [isTroubleshootingLoading, isAuthLoading, canAccessSession, router, toast, troubleshooting]);

  const form = useForm<z.infer<typeof troubleshootingSchema>>({
    resolver: zodResolver(troubleshootingSchema),
    defaultValues: {
      title: '',
      clientId: '',
      concernPerson: '',
      contactNumber: '',
      projectId: '',
      date: '',
      timeIn: '',
      timeOut: '',
      issueNotes: '',
      resolvedSummary: '',
      assistanceUids: [],
      supportType: undefined,
      status: 'Pending',
      clientRepresentativeName: '',
    },
  });
  
  useLeavePrompt(form.formState.isDirty && !isReadOnly);
  
  const selectedClientId = form.watch('clientId');
  const status = form.watch('status');
  const timeInValue = form.watch('timeIn');
  const timeOutValue = form.watch('timeOut');

  const duration = useMemo(() => {
    if (!timeInValue || !timeOutValue) return null;
    try {
        const start = new Date(timeInValue);
        const end = new Date(timeOutValue);
        const diff = differenceInMinutes(end, start);
        if (diff < 0) return 'Invalid time range';
        
        const hours = Math.floor(diff / 60);
        const mins = diff % 60;
        return `${hours}h ${mins}m`;
    } catch (e) {
        return null;
    }
  }, [timeInValue, timeOutValue]);

  const clientProjects = useMemo(() => {
    if (!selectedClientId || isProjectsLoading) return [];
    return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId, isProjectsLoading]);

  const troubleshootingStatusOptions = troubleshootingStatuses.map(status => ({
    value: status,
    label: status.charAt(0).toUpperCase() + status.slice(1)
  }));

  useEffect(() => {
    if (troubleshooting) {
      form.reset({
        title: troubleshooting.title,
        clientId: troubleshooting.clientId,
        concernPerson: troubleshooting.concernPerson || '',
        contactNumber: troubleshooting.contactNumber || '',
        projectId: troubleshooting.projectId,
        date: troubleshooting.date,
        timeIn: troubleshooting.timeIn || '',
        timeOut: troubleshooting.timeOut || '',
        issueNotes: troubleshooting.issueNotes || '',
        resolvedSummary: troubleshooting.resolvedSummary || '',
        assistanceUids: troubleshooting.assistanceUids || [],
        supportType: troubleshooting.supportType,
        status: troubleshooting.status || 'Pending',
        clientRepresentativeName: troubleshooting.clientRepresentativeName || '',
      });
    }
  }, [troubleshooting, form]);
  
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


  async function onSubmit(values: z.infer<typeof troubleshootingSchema>) {
    if (!firestore || !troubleshooting || !canEditDetails) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;

    const troubleshootingDocRef = doc(firestore, 'troubleshooting', troubleshooting.id);
    
    const updatedTroubleshootingData = {
        title: values.title,
        clientId: values.clientId || '',
        clientName: selectedClient?.name || '',
        concernPerson: values.concernPerson || '',
        contactNumber: values.contactNumber || '',
        projectId: values.projectId || '',
        projectName: selectedProject?.name || '',
        date: values.date,
        timeIn: values.timeIn || '',
        timeOut: values.timeOut || '',
        issueNotes: values.issueNotes || '',
        resolvedSummary: values.resolvedSummary || '',
        assistanceUids: values.assistanceUids || [],
        supportType: values.supportType || null,
        status: values.status,
        clientRepresentativeName: values.clientRepresentativeName || '',
    };
    
    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));
    updateDocumentNonBlocking(troubleshootingDocRef, updatedTroubleshootingData);
    
    toast({
      title: 'Session Updated',
      description: `The troubleshooting session details have been updated.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/troubleshooting');
  }

  const isLoading = isClientsLoading || isTroubleshootingLoading || isAuthLoading || isProjectsLoading || isUsersLoading;

  if (isLoading || !canAccessSession) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/troubleshooting">
                <ArrowLeft />
                Back to Troubleshooting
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

  if (!troubleshooting) {
    return <div>Session not found.</div>;
  }

  const isTimeInEditable = !isReadOnly && (status === 'In Progress' || status === 'Resolved');
  const isTimeOutEditable = !isReadOnly && (status === 'Resolved');

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <div className="flex justify-between items-center mb-6">
            <Button variant="ghost" asChild>
                <Link href="/troubleshooting">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Troubleshooting
                </Link>
            </Button>
            {troubleshooting.status === 'Resolved' && (
                <Button asChild variant="outline" className="gap-2">
                    <Link href={`/troubleshooting/${troubleshooting.id}/report`}>
                        <FileText className="h-4 w-4" />
                        View Service Report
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
                                    <CardTitle className="font-headline text-2xl">
                                        {isReadOnly ? 'View General Task' : 'Edit Troubleshooting Details'}
                                    </CardTitle>
                                    <Badge variant="outline" className={cn("capitalize", statusStyles[status])}>
                                        {status}
                                    </Badge>
                                </div>
                                <CardDescription className="mt-1">
                                    {isReadOnly ? 'Viewing session details as assistant.' : 'Update details for the session.'}
                                </CardDescription>
                            </div>
                            <div className="text-right text-sm text-muted-foreground flex flex-col items-end gap-1">
                                {troubleshooting.createdAt && (
                                    <div className="flex items-center gap-2">
                                        <Calendar className="h-4 w-4" />
                                        <span>Created: {format(new Date(troubleshooting.createdAt), 'MMM dd, yyyy p')}</span>
                                    </div>
                                )}
                                {shouldMoveDueDate && (
                                    <div className={cn(
                                        "flex items-center gap-2 font-bold animate-blink",
                                        isOverdue ? "text-destructive" : "text-primary"
                                    )}>
                                        <Clock className="h-4 w-4" />
                                        <span>Due Date: {troubleshooting.date ? format(new Date(troubleshooting.date), 'MMM dd, yyyy') : 'N/A'}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-6 pt-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                    control={form.control}
                                    name="title"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Title</FormLabel>
                                        <FormControl>
                                            <Input placeholder="e.g. Server Connection Issue" {...field} disabled={isReadOnly} />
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
                                                                        value={client.name}
                                                                        key={client.id}
                                                                        onSelect={() => {
                                                                            form.setValue("clientId", client.id === field.value ? "" : client.id)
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
                                            {isManagerOrAdmin && (
                                                <Button variant="outline" size="icon" asChild type="button" disabled={isReadOnly}>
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
                                <FormField
                                    control={form.control}
                                    name="concernPerson"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Met Person (Optional)</FormLabel>
                                        <FormControl>
                                        <Input placeholder="e.g. John Doe" {...field} value={field.value ?? ''} disabled={isReadOnly} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="contactNumber"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Contact Number (Optional)</FormLabel>
                                        <FormControl>
                                        <Input placeholder="e.g. +971 50 123 4567" {...field} value={field.value ?? ''} disabled={isReadOnly} />
                                        </FormControl>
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
                                                            className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                            disabled={isReadOnly}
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
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-end">
                                {!shouldMoveDueDate && (
                                    <FormField
                                        control={form.control}
                                        name="date"
                                        render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Due Date</FormLabel>
                                            <FormControl>
                                                <Input type="date" {...field} disabled={isReadOnly} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                        )}
                                    />
                                )}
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
                                                        className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                        disabled={isReadOnly}
                                                    >
                                                        {field.value
                                                            ? troubleshootingStatusOptions.find(option => option.value === field.value)?.label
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
                                                            {troubleshootingStatusOptions.map(option => (
                                                                <CommandItem
                                                                    key={option.label}
                                                                    onSelect={() => {
                                                                        form.setValue("status", option.value as TroubleshootingStatus)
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
                                <FormField
                                    control={form.control}
                                    name="timeIn"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Time In (Date & Time)</FormLabel>
                                        <FormControl>
                                            <Input type="datetime-local" {...field} value={field.value ?? ''} disabled={!isTimeInEditable} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="timeOut"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Time Out (Date & Time)</FormLabel>
                                        <FormControl>
                                            <Input type="datetime-local" {...field} value={field.value ?? ''} disabled={!isTimeOutEditable} />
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
                                    name="assistanceUids"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Assistance (Optional)</FormLabel>
                                        <FormControl>
                                            <MultiSelect
                                                options={staffOptions}
                                                selected={field.value || []}
                                                onChange={field.onChange}
                                                placeholder={isUsersLoading ? "Loading staff..." : "Select staff for assistance"}
                                                className="w-full"
                                                disabled={isUsersLoading || isReadOnly}
                                            />
                                        </FormControl>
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
                                                        role="combobox"
                                                        className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                        disabled={isReadOnly}
                                                    >
                                                        {field.value
                                                            ? supportTypeOptions.find(option => option.value === field.value)?.label
                                                            : "Select a support type"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command>
                                                    <CommandList>
                                                        <CommandGroup>
                                                            {supportTypeOptions.map(option => (
                                                                <CommandItem
                                                                    key={option.value}
                                                                    onSelect={() => {
                                                                        form.setValue("supportType", option.value)
                                                                        setOpenSupportTypePopover(false)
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
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                    control={form.control}
                                    name="issueNotes"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Issue Notes (Optional)</FormLabel>
                                        <FormControl>
                                            <Textarea placeholder="Describe the problem..." {...field} value={field.value ?? ''} rows={6} disabled={isReadOnly} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="resolvedSummary"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Resolved Summary (Optional)</FormLabel>
                                        <FormControl>
                                            <Textarea placeholder="Describe how it was fixed..." {...field} value={field.value ?? ''} rows={6} disabled={isReadOnly} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                            
                            {status === 'Resolved' && (
                                <FormField
                                    control={form.control}
                                    name="clientRepresentativeName"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Client Representative (Acknowledged By)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Name of person acknowledging the service" {...field} value={field.value ?? ''} disabled={isReadOnly} />
                                        </FormControl>
                                        <FormDescription>Required for the final Service Report.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            )}
                        </div>
                    </CardContent>
                </Card>

                {isManagerOrAdmin && <TroubleshootingMembers troubleshooting={troubleshooting} />}

                {!isReadOnly && (
                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
                        </Button>
                    </div>
                )}
            </form>
        </Form>
    </div>
  );
}
