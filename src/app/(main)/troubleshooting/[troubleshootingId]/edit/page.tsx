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
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Clock, X } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, Troubleshooting, TroubleshootingStatus, UserProfile, TroubleshootingSupportType } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import TroubleshootingMembers from '@/components/troubleshooting/troubleshooting-members';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { differenceInMinutes } from 'date-fns';

const troubleshootingSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().optional(),
  concernPerson: z.string().optional(),
  contactNumber: z.string().optional(),
  projectId: z.string().optional(),
  date: z.string().min(1, { message: 'Please select a date.' }),
  timeIn: z.string().optional(),
  timeOut: z.string().optional(),
  assistanceUid: z.string().optional(),
  supportType: z.enum(['Online', 'Onsite']).optional(),
  issueNotes: z.string().optional(),
  resolvedSummary: z.string().optional(),
  status: z.enum(['Pending', 'In Progress', 'Resolved', 'Cancelled']),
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
  const [openAssistancePopover, setOpenAssistancePopover] = useState(false);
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
      return troubleshooting.assistanceUid === profile.uid;
  }, [troubleshooting, profile]);
  
  const canEditDetails = useMemo(() => {
    if (isManagerOrAdmin) return true;
    if (isAssignedAssistant) return true;
    if (!currentUserTroubleshootingRole) return false;
    return currentUserTroubleshootingRole === 'owner' || currentUserTroubleshootingRole === 'editor';
  }, [currentUserTroubleshootingRole, isManagerOrAdmin, isAssignedAssistant]);


  useEffect(() => {
    if (!isTroubleshootingLoading && !isAuthLoading && troubleshooting && !canEditDetails) {
        toast({
            variant: 'destructive',
            title: 'Permission Denied',
            description: 'You do not have permission to edit this session.',
        });
        router.push('/troubleshooting');
    }
  }, [isTroubleshootingLoading, isAuthLoading, canEditDetails, router, toast, troubleshooting]);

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
      assistanceUid: '',
      supportType: undefined,
      status: 'Pending',
    },
  });
  
  useLeavePrompt(form.formState.isDirty);
  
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
        assistanceUid: troubleshooting.assistanceUid || '',
        supportType: troubleshooting.supportType,
        status: troubleshooting.status || 'Pending',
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


  function onSubmit(values: z.infer<typeof troubleshootingSchema>) {
    if (!firestore || !troubleshooting || !canEditDetails) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;
    const assistanceUser = staffUsers.find(u => u.uid === values.assistanceUid);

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
        assistanceUid: values.assistanceUid || '',
        assistanceName: assistanceUser?.displayName || assistanceUser?.email || '',
        supportType: values.supportType || null,
        status: values.status,
    };
    
    updateDocumentNonBlocking(troubleshootingDocRef, updatedTroubleshootingData);
    
    toast({
      title: 'Session Updated',
      description: `The troubleshooting session details have been updated.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/troubleshooting');
  }

  const isLoading = isClientsLoading || isTroubleshootingLoading || isAuthLoading || isProjectsLoading || isUsersLoading;

  if (isLoading || !canEditDetails) {
    return (
      <div>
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

  const showTimeIn = status === 'In Progress' || status === 'Resolved';
  const showTimeOut = status === 'Resolved';

  return (
    <>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/troubleshooting">
                <ArrowLeft />
                Back to Troubleshooting
            </Link>
        </Button>
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="font-headline text-2xl">Edit Troubleshooting Details</CardTitle>
                    <CardDescription>
                        Update details for the session.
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
                                            <Input placeholder="e.g. Server Connection Issue" {...field} />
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
                                                <Button variant="outline" size="icon" asChild type="button">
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
                                        <FormLabel>Concern Person (Optional)</FormLabel>
                                        <FormControl>
                                        <Input placeholder="e.g. John Doe" {...field} value={field.value ?? ''} />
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
                                        <Input placeholder="e.g. +971 50 123 4567" {...field} value={field.value ?? ''} />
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
                                                            className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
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
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
                                                        className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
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
                                                                    value={option.label}
                                                                    key={option.value}
                                                                    onSelect={() => {
                                                                        form.setValue("status", option.value)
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
                            </div>

                            {(showTimeIn || showTimeOut) && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 border rounded-lg bg-muted/20 relative">
                                    {showTimeIn && (
                                        <FormField
                                            control={form.control}
                                            name="timeIn"
                                            render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Time In (Date & Time)</FormLabel>
                                                <FormControl>
                                                    <Input type="datetime-local" {...field} value={field.value ?? ''} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                            )}
                                        />
                                    )}
                                    {showTimeOut && (
                                        <FormField
                                            control={form.control}
                                            name="timeOut"
                                            render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Time Out (Date & Time)</FormLabel>
                                                <FormControl>
                                                    <Input type="datetime-local" {...field} value={field.value ?? ''} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                            )}
                                        />
                                    )}
                                    {duration && (
                                        <div className="md:col-span-2 flex items-center gap-2 pt-2 text-sm font-semibold text-primary">
                                            <Clock className="h-4 w-4" />
                                            <span>On-Site Duration: {duration}</span>
                                        </div>
                                    )}
                                </div>
                            )}

                             <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {isManagerOrAdmin && (
                                    <FormField
                                        control={form.control}
                                        name="assistanceUid"
                                        render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel>Assistance (Optional)</FormLabel>
                                            <Popover open={openAssistancePopover} onOpenChange={setOpenAssistancePopover}>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button
                                                            variant="outline"
                                                            role="combobox"
                                                            className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                            disabled={isUsersLoading}
                                                        >
                                                            {field.value
                                                                ? staffUsers.find(user => user.uid === field.value)?.displayName
                                                                : "Select staff for assistance"}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                    <Command>
                                                        <CommandInput placeholder="Search staff..." />
                                                        <CommandList>
                                                            <CommandEmpty>No staff found.</CommandEmpty>
                                                            <CommandGroup>
                                                                {staffUsers.map(user => (
                                                                    <CommandItem
                                                                        value={user.displayName || user.email}
                                                                        key={user.uid}
                                                                        onSelect={() => {
                                                                            form.setValue("assistanceUid", user.uid === field.value ? '' : user.uid)
                                                                            setOpenAssistancePopover(false)
                                                                        }}
                                                                    >
                                                                        <Check
                                                                            className={cn(
                                                                                "mr-2 h-4 w-4",
                                                                                user.uid === field.value
                                                                                    ? "opacity-100"
                                                                                    : "opacity-0"
                                                                            )}
                                                                        />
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
                                        )}
                                    />
                                )}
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
                                                        className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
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
                                            <Textarea placeholder="Describe the problem..." {...field} value={field.value ?? ''} rows={6} />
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
                                            <Textarea placeholder="Describe how it was fixed..." {...field} value={field.value ?? ''} rows={6} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                            <div className="flex justify-end pt-4">
                                <Button type="submit" disabled={form.formState.isSubmitting}>
                                    {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                                </Button>
                            </div>
                        </form>
                    </Form>
                </CardContent>
            </Card>

            {isManagerOrAdmin && <TroubleshootingMembers troubleshooting={troubleshooting} />}
        </div>
    </>
  );
}
