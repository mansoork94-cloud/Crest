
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
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Clock, Trash2, UserPlus, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, TroubleshootingStatus, UserProfile, TroubleshootingRole, TroubleshootingSupportType, Troubleshooting } from '@/lib/types';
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
  sessionDate: z.string().min(1, { message: 'Please select a session date.' }),
  date: z.string().min(1, { message: 'Please select a due date.' }),
  timeIn: z.string().optional(),
  timeOut: z.string().optional(),
  issueNotes: z.string().optional(),
  resolvedSummary: z.string().optional(),
  assistanceUids: z.array(z.string()).optional(),
  status: z.enum(['Pending', 'In Progress', 'Resolved', 'Cancelled']),
  supportType: z.enum(['Online', 'Onsite'], { 
    required_error: 'Please select a support type.',
    invalid_type_error: 'Please select a support type.' 
  }),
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

const troubleshootingStatusOptions = troubleshootingStatuses.map(status => ({
  value: status,
  label: status.charAt(0).toUpperCase() + status.slice(1)
}));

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

  const troubleshootingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
  const { data: existingSessions } = useCollection<Troubleshooting>(troubleshootingsCollection);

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

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const form = useForm<z.infer<typeof troubleshootingSchema>>({
    resolver: zodResolver(troubleshootingSchema),
    defaultValues: {
      title: '',
      clientId: '',
      concernPerson: '',
      contactNumber: '',
      projectId: '',
      sessionDate: new Date().toISOString().split('T')[0],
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
  
  const selectedClientId = form.watch('clientId');
  const timeInValue = form.watch('timeIn');
  const timeOutValue = form.watch('timeOut');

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

  const latitude = form.watch('latitude');
  const longitude = form.watch('longitude');

  async function onSubmit(values: z.infer<typeof troubleshootingSchema>) {
    if (!firestore || !allUsers || !profile) return;

    // Duplication Check: Same Title, Same Client, Same Date
    const isDuplicate = existingSessions?.some(
      (s) =>
        s.title.toLowerCase() === values.title.toLowerCase() &&
        s.clientId === values.clientId &&
        s.date === values.date
    );

    if (isDuplicate) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Session',
        description: `A troubleshooting session with the title "${values.title}" is already scheduled for this client on this date.`,
      });
      return;
    }

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = projects.find(p => p.id === values.projectId);
    
    await new Promise(resolve => setTimeout(resolve, 800));

    addDocumentNonBlocking(collection(firestore, 'troubleshooting'), {
      ...values,
      clientId: values.clientId || '',
      clientName: selectedClient?.name || '',
      projectId: values.projectId || '',
      projectName: selectedProject?.name || '',
      createdAt: new Date().toISOString(),
      memberUids: values.members.map(m => m.uid),
      createdByUid: profile.uid,
      createdByName: profile.displayName || profile.email,
    });
    
    toast({ title: 'Session Created' });
    form.reset({}, { keepValues: true });
    router.push('/troubleshooting');
  }

  const isLoading = isClientsLoading || isAuthLoading || isUsersLoading || isProjectsLoading;

  if (isLoading) {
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

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <Button variant="ghost" onClick={() => router.back()} className="mb-6">
          <ArrowLeft className="mr-2 h-4 w-4" /> 
          Back
        </Button>
        
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle className="font-headline text-2xl">New Troubleshooting Session</CardTitle>
                        <CardDescription>Fill in the details to create a new session.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-6 pt-4">
                            {/* Row 1: Title and Client */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                                <FormField
                                  control={form.control}
                                  name="title"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Title</FormLabel>
                                      <FormControl>
                                        <Input placeholder="Short summary of the issue" {...field} className="h-10" />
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
                                                        form.setValue("clientId", client.id === field.value ? "" : client.id);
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
                            </div>
                            
                            {/* Row 2: Met Person and Contact */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                                <FormField
                                  control={form.control}
                                  name="concernPerson"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Met Person (Optional)</FormLabel>
                                      <FormControl>
                                        <Input placeholder="John Doe" {...field} className="h-10" />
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
                                        <Input placeholder="+971 50 123 4567" {...field} className="h-10" />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                            </div>

                            {/* Row 3: Project | Support Type */}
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
                                              disabled={!selectedClientId}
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
                                                      form.setValue("projectId", p.id === field.value ? "" : p.id);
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
                                                      form.setValue("supportType", o.value);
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

                            {/* Row 4: Session Date | Due Date */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                                <FormField
                                  control={form.control}
                                  name="sessionDate"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Session Date</FormLabel>
                                      <FormControl>
                                        <Input type="date" {...field} className="h-10" />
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
                                        <Input type="date" {...field} className="h-10" />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                            </div>
                            
                            {/* Row 5: Status | Assistance Selection */}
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
                                                      form.setValue("status", o.value as any);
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
                                          disabled={isUsersLoading}
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                            </div>

                            {/* Row 6: Time In | Time Out */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                                <FormField
                                  control={form.control}
                                  name="timeIn"
                                  render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                      <FormLabel>Time In (Date & Time)</FormLabel>
                                      <FormControl>
                                        <Input type="datetime-local" {...field} className="h-10" disabled={status === 'Pending' || status === 'Cancelled'} />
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
                                        <Input type="datetime-local" {...field} className="h-10" disabled={status !== 'Resolved'} />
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
                                        <Textarea placeholder="Describe the problem..." {...field} rows={6} />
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
                                        <Textarea placeholder="Explain how the issue was resolved..." {...field} rows={6} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                      <CardTitle className="text-xl font-bold">Assign Members</CardTitle>
                      <CardDescription>Primary technicians for this session.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="flex gap-2 mb-4 p-4 border rounded-lg bg-muted/50">
                            <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                                <PopoverTrigger asChild>
                                  <Button variant="outline" className={cn("flex-1 justify-between h-9", !newMemberId && "text-muted-foreground")} disabled={isUsersLoading}>
                                    {newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName || allUsers?.find(u => u.uid === newMemberId)?.email : "Select a user to add"}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                  <Command>
                                    <CommandInput placeholder="Search users..." />
                                    <CommandList>
                                      <CommandEmpty>No user found.</CommandEmpty>
                                      <CommandGroup>
                                        {potentialNewMembers.map(u => (
                                          <CommandItem key={u.uid} value={u.displayName || u.email || ''} onSelect={() => { setNewMemberId(u.uid); setOpenUserPopover(false); }}>
                                            <Check className={cn("mr-2 h-4 w-4", newMemberId === u.uid ? "opacity-100" : "opacity-0")} />
                                            {u.displayName || u.email}
                                          </CommandItem>
                                        ))}
                                      </CommandGroup>
                                    </CommandList>
                                  </Command>
                                </PopoverContent>
                            </Popover>
                            <Select value={newMemberRole} onValueChange={(v: any) => setNewMemberRole(v)}>
                                <SelectTrigger className="w-[120px] h-9">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {troubleshootingRoles.map(r => (
                                    <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>
                                  ))}
                                </SelectContent>
                            </Select>
                            <Button type="button" onClick={handleAddMember} disabled={!newMemberId} size="sm">
                              <UserPlus className="h-4 w-4 mr-2" /> Add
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
                                      <div className="flex items-center gap-2">
                                        <Avatar className="h-7 w-7">
                                          <AvatarFallback>{member.displayName?.charAt(0) || '?'}</AvatarFallback>
                                        </Avatar>
                                        <span>{member.displayName}</span>
                                      </div>
                                    </TableCell>
                                    <TableCell>
                                      <Select value={member.role} onValueChange={(v: any) => updateMember(index, { ...member, role: v })}>
                                        <SelectTrigger className="w-[120px] h-8 text-xs capitalize">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {troubleshootingRoles.map(r => (
                                            <SelectItem key={r} value={r} className="capitalize text-xs">{r}</SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <Button type="button" variant="ghost" size="icon" onClick={() => removeMember(index)} disabled={member.uid === profile?.uid} className="h-8 w-8 text-destructive">
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                            {memberFields.length === 0 && (
                              <TableRow>
                                <TableCell colSpan={3} className="text-center py-4 text-muted-foreground text-xs">No members assigned.</TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <div className="flex justify-end pt-4">
                    <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {form.formState.isSubmitting ? 'Saving Progress...' : 'Create Session'}
                    </Button>
                </div>
            </form>
        </Form>
    </div>
  );
}
