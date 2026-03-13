'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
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
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Clock, X, Trash2, UserPlus, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, TroubleshootingStatus, UserProfile, TroubleshootingMember, TroubleshootingSupportType, TroubleshootingRole } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { differenceInMinutes } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

const troubleshootingSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().optional(),
  concernPerson: z.string().optional(),
  contactNumber: z.string().optional(),
  projectId: z.string().optional(),
  date: z.string().min(1, { message: 'Please select a due date.' }),
  timeIn: z.string().optional(),
  timeOut: z.string().optional(),
  issueNotes: z.string().optional(),
  resolvedSummary: z.string().optional(),
  assistanceUids: z.array(z.string()).optional(),
  status: z.enum(['Pending', 'In Progress', 'Resolved', 'Cancelled']),
  supportType: z.enum(['Online', 'Onsite']).optional(),
  members: z.array(z.object({
    uid: z.string(),
    displayName: z.string(),
    role: z.enum(['owner', 'editor', 'viewer']),
  })).min(1, 'Please assign at least one user.'),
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
const troubleshootingRoles: TroubleshootingRole[] = ['owner', 'editor', 'viewer'];

export default function NewTroubleshootingPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [openSupportTypePopover, setOpenSupportTypePopover] = useState(false);
  const [openUserPopover, setOpenUserPopover] = useState(false);
  
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<TroubleshootingRole>('viewer');

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const canCreate = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'staff'].includes(profile.role);
  }, [profile]);
  
  useEffect(() => {
    if (!isAuthLoading && profile && !canCreate) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create troubleshooting sessions.',
      });
      router.push('/troubleshooting');
    }
  }, [profile, isAuthLoading, router, toast, canCreate]);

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

  const form = useForm<z.infer<typeof troubleshootingSchema>>({
    resolver: zodResolver(troubleshootingSchema),
    defaultValues: {
      title: '',
      clientId: '',
      concernPerson: '',
      contactNumber: '',
      projectId: '',
      date: new Date().toISOString().split('T')[0],
      timeIn: '',
      timeOut: '',
      issueNotes: '',
      resolvedSummary: '',
      assistanceUids: [],
      status: 'Pending',
      supportType: undefined,
      members: [],
    },
  });

  const { fields: memberFields, append: appendMember, remove: removeMember, update: updateMember } = useFieldArray({
    control: form.control,
    name: "members"
  });

  useEffect(() => {
    if (profile) {
      const currentMembers = form.getValues('members') || [];
      const isAlreadyAdded = currentMembers.some(m => m.uid === profile.uid);
      if (!isAlreadyAdded) {
        appendMember({
          uid: profile.uid,
          displayName: profile.displayName || profile.email,
          role: 'owner' as const
        });
      }
    }
  }, [profile, appendMember, form]);
  
  useLeavePrompt(form.formState.isDirty);
  
  const status = form.watch('status');
  const selectedClientId = form.watch('clientId');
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
  
  useEffect(() => {
    form.setValue('projectId', '');
  }, [selectedClientId, form]);

  const staffAndUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && ['admin', 'manager', 'staff', 'sales'].includes(user.role)
  ), [allUsers]);

  const potentialNewMembers = useMemo(() => {
    const currentMemberUids = new Set(memberFields.map(m => m.uid));
    return staffAndUsers.filter(user => !currentMemberUids.has(user.uid));
  }, [staffAndUsers, memberFields]);

  const staffOptions: OptionType[] = useMemo(() => {
    return staffAndUsers.map(user => ({
        value: user.uid,
        label: user.displayName || user.email,
    }));
  }, [staffAndUsers]);

  const handlePinLocation = () => {
    if (!navigator.geolocation) {
        toast({
            variant: 'destructive',
            title: 'Geolocation not supported',
            description: 'Your browser does not support geolocation.',
        });
        return;
    }
    navigator.geolocation.getCurrentPosition(
        (position) => {
            const { latitude, longitude } = position.coords;
            form.setValue('latitude', latitude);
            form.setValue('longitude', longitude);
            toast({
                title: 'Location Pinned',
                description: 'Your current location has been attached to the meeting.',
            });
        },
        (error) => {
            toast({
                variant: 'destructive',
                title: 'Location Error',
                description: `Could not get location: ${error.message}. Please check your browser permissions.`,
            });
        }
    );
  };

  const handleAddMember = () => {
    if (!newMemberId) return;
    const userToAdd = allUsers?.find(u => u.uid === newMemberId);
    if (!userToAdd) return;

    appendMember({
      uid: userToAdd.uid,
      displayName: userToAdd.displayName || userToAdd.email,
      role: newMemberRole,
    });
    setNewMemberId('');
    setNewMemberRole('viewer');
  };

  const troubleshootingStatusOptions = troubleshootingStatuses.map(status => ({
    value: status,
    label: status.charAt(0).toUpperCase() + status.slice(1)
  }));

  async function onSubmit(values: z.infer<typeof troubleshootingSchema>) {
    if (!firestore || !allUsers || !profile) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;
    
    const troubleshootingCollectionRef = collection(firestore, 'troubleshooting');

    const newTroubleshootingData = {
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
      createdAt: new Date().toISOString(),
      supportType: values.supportType || null,
      status: values.status,
      members: values.members,
      memberUids: values.members.map(m => m.uid),
    };
    
    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));
    addDocumentNonBlocking(troubleshootingCollectionRef, newTroubleshootingData);
    
    toast({
      title: 'Troubleshooting Session Created',
      description: `A new session has been created.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/troubleshooting');
  }

  const isLoading = isClientsLoading || isAuthLoading || isUsersLoading || isProjectsLoading;

  if (isLoading || (profile && !['admin', 'manager', 'staff'].includes(profile.role))) {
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

  const isTimeInEditable = status === 'In Progress' || status === 'Resolved';
  const isTimeOutEditable = status === 'Resolved';

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/troubleshooting">
                <ArrowLeft />
                Back to Troubleshooting
            </Link>
        </Button>
        
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle className="font-headline text-2xl">New Troubleshooting Session</CardTitle>
                        <CardDescription>
                            Fill in the details to create a new session.
                        </CardDescription>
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
                                                            className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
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
                                            <Button variant="outline" size="icon" asChild type="button" className="h-10 w-10 flex-shrink-0">
                                                <Link href="/clients/new">
                                                    <PlusCircle className="h-4 w-4" />
                                                </Link>
                                            </Button>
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
                                        <Input placeholder="e.g. John Doe" {...field} />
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
                                        <Input placeholder="e.g. +971 50 123 4567" {...field} />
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
                                <FormField
                                    control={form.control}
                                    name="date"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Due Date</FormLabel>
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
                                                        className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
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
                                                disabled={isUsersLoading}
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
                        </div>
                    </CardContent>
                </Card>

                {isManagerOrAdmin && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-xl font-bold">Assign Members</CardTitle>
                        <CardDescription>Manage who has primary access to this troubleshooting session.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="flex gap-2 mb-4 p-4 border rounded-lg bg-muted/50">
                            <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        className={cn("flex-1 justify-between", !newMemberId && "text-muted-foreground")}
                                        disabled={isUsersLoading}
                                    >
                                        {newMemberId
                                            ? allUsers?.find((user) => user.uid === newMemberId)?.displayName || allUsers?.find((user) => user.uid === newMemberId)?.email
                                            : "Select a user to add"}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command>
                                        <CommandInput placeholder="Search users..." />
                                        <CommandList>
                                            <CommandEmpty>No user found.</CommandEmpty>
                                            <CommandGroup>
                                                {potentialNewMembers.map((user) => (
                                                    <CommandItem
                                                        key={user.uid}
                                                        value={user.displayName || user.email || ''}
                                                        onSelect={() => {
                                                            setNewMemberId(user.uid);
                                                            setOpenUserPopover(false);
                                                        }}
                                                    >
                                                        <Check
                                                            className={cn(
                                                                "mr-2 h-4 w-4",
                                                                newMemberId === user.uid ? "opacity-100" : "opacity-0"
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
                            <Select value={newMemberRole} onValueChange={(value: TroubleshootingRole) => setNewMemberRole(value)}>
                                <SelectTrigger className="w-[120px]">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {troubleshootingRoles.map(role => (
                                        <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Button type="button" onClick={handleAddMember} disabled={!newMemberId}>
                                <UserPlus /> Add Member
                            </Button>
                        </div>

                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>User</TableHead>
                                    <TableHead>Role</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {memberFields.map((member, index) => (
                                    <TableRow key={member.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <Avatar>
                                                    <AvatarFallback>
                                                        {member.displayName?.charAt(0) || '?'}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <div>
                                                    <p className="font-medium">{member.displayName || 'No Name'}</p>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Select
                                                value={member.role}
                                                onValueChange={(value: TroubleshootingRole) => updateMember(index, { ...member, role: value })}
                                            >
                                                <SelectTrigger className="w-[120px]">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {troubleshootingRoles.map(role => (
                                                        <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button 
                                                type="button"
                                                variant="ghost" 
                                                size="icon" 
                                                onClick={() => removeMember(index)} 
                                                disabled={member.uid === profile?.uid}
                                                className="text-destructive hover:text-destructive"
                                            >
                                                <Trash2 />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {memberFields.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={3} className="text-center h-24 text-muted-foreground">
                                            No members assigned yet.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
                )}

                <div className="flex justify-end pt-4">
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {form.formState.isSubmitting ? 'Saving Progress...' : 'Create Session'}
                    </Button>
                </div>
            </form>
        </Form>
    </div>
  );
}
