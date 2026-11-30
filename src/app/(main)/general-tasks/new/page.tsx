'use client';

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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  ArrowLeft, 
  Check, 
  ChevronsUpDown, 
  PlusCircle, 
  Trash2, 
  UserPlus, 
  Loader2, 
  CheckSquare, 
  Building2, 
  Calendar, 
  Clock, 
  FileText 
} from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, TaskPriority, TaskStatus, Client, GeneralTaskRole } from '@/lib/types';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useMemo, useState, useEffect } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useProjects } from '@/context/projects-context';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { differenceInMinutes } from 'date-fns';

const generalTaskSchema = z.object({
  title: z.string().min(5, { message: 'Title must be at least 5 characters.' }),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  priority: z.enum(['Low', 'Medium', 'High']),
  status: z.enum(['To-do', 'In Progress', 'Done']),
  taskDate: z.string().min(1, { message: 'Task date is required.' }),
  dueDate: z.string().min(1, { message: 'Due date is required.' }),
  timeIn: z.string().optional(),
  timeOut: z.string().optional(),
  members: z.array(z.object({
    uid: z.string(),
    displayName: z.string(),
    role: z.enum(['owner', 'editor', 'viewer']),
  })).min(1, { message: 'Please assign at least one user.' }),
  assistanceUids: z.array(z.string()).optional(),
  clientId: z.string().optional(),
  projectId: z.string().optional(),
}).refine(data => {
    if (data.status === 'In Progress' || data.status === 'Done') {
        return !!data.timeIn && data.timeIn.length > 0;
    }
    return true;
}, {
    message: 'Time In is required when session is in progress or done.',
    path: ['timeIn'],
}).refine(data => {
    if (data.status === 'Done') {
        return !!data.timeOut && data.timeOut.length > 0;
    }
    return true;
}, {
    message: 'Time Out is required when session is done.',
    path: ['timeOut'],
});

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];
const generalTaskRoles: GeneralTaskRole[] = ['owner', 'editor', 'viewer'];

export default function NewGeneralTaskPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [openPriorityPopover, setOpenPriorityPopover] = useState(false);
  const [openUserPopover, setOpenUserPopover] = useState(false);
  
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<GeneralTaskRole>('viewer');

  const [mounted, setMounted] = useState(false);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);
  
  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const staffAndUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && user.role === 'project staff'
  ), [allUsers]);

  const staffOptions: OptionType[] = useMemo(() => {
    return (allUsers || [])
        .filter(u => u.role === 'project staff' && u.status === 'active')
        .map(user => ({
            value: user.uid,
            label: user.displayName || user.email,
        }));
  }, [allUsers]);

  const form = useForm<z.infer<typeof generalTaskSchema>>({
    resolver: zodResolver(generalTaskSchema),
    defaultValues: {
      title: '',
      description: '',
      priority: 'Medium',
      status: 'To-do',
      taskDate: '',
      dueDate: '',
      timeIn: '',
      timeOut: '',
      members: [],
      assistanceUids: [],
    },
  });

  useEffect(() => {
    setMounted(true);
    const today = new Date().toISOString().split('T')[0];
    form.setValue('taskDate', today);
    form.setValue('dueDate', today);
  }, [form]);

  const { fields: memberFields, append: appendMember, remove: removeMember, update: updateMember } = useFieldArray({
    control: form.control,
    name: "members"
  });

  useEffect(() => {
    if (profile && profile.role === 'project staff') {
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

  useEffect(() => {
    if (!isAuthLoading && profile && !['admin', 'manager', 'project staff', 'office-staff'].includes(profile.role)) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create general tasks.',
      });
      router.push('/general-tasks');
    }
  }, [profile, isAuthLoading, router, toast]);

  const selectedClientId = form.watch('clientId');

  const clientProjects = useMemo(() => {
      if (!selectedClientId) return [];
      return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId]);

  useEffect(() => {
    form.setValue('projectId', '');
  }, [selectedClientId, form]);

  useLeavePrompt(form.formState.isDirty);

  const potentialNewMembers = useMemo(() => {
    const currentMemberUids = new Set(memberFields.map(m => m.uid));
    return staffAndUsers.filter(user => !currentMemberUids.has(user.uid));
  }, [staffAndUsers, memberFields]);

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

  async function onSubmit(values: z.infer<typeof generalTaskSchema>) {
    if (!firestore || !profile) return;
    
    const assistanceUsers = staffAndUsers.filter(u => (values.assistanceUids || []).includes(u.uid));
    const selectedClient = clients?.find(c => c.id === values.clientId);
    const selectedProject = projects.find(p => p.id === values.projectId);


    const newGeneralTaskData = {
      title: values.title,
      description: values.description,
      priority: values.priority,
      status: values.status,
      taskDate: values.taskDate,
      dueDate: values.dueDate,
      timeIn: values.timeIn || '',
      timeOut: values.timeOut || '',
      clientId: selectedClient?.id || '',
      clientName: selectedClient?.name || '',
      projectId: selectedProject?.id || '',
      projectName: selectedProject?.name || '',
      members: values.members,
      memberUids: values.members.map(m => m.uid),
      assistance: assistanceUsers.map(u => ({ uid: u.uid, displayName: u.displayName || u.email })),
      assistanceUids: values.assistanceUids || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdByUid: profile.uid,
      createdByName: profile.displayName || profile.email,
    };
    
    addDocumentNonBlocking(collection(firestore, 'generalTasks'), newGeneralTaskData);
    
    toast({
      title: 'General Task Created',
      description: `A new task "${values.title}" has been created.`,
    });
    form.reset();
    router.push('/general-tasks');
  }

  const isLoading = !mounted || isAuthLoading || isUsersLoading || isClientsLoading || isProjectsLoading;

  if (isLoading) {
    return (
      <div className="space-y-5 p-3 sm:p-5 max-w-4xl mx-auto">
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => router.back()} 
          className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to General Tasks
        </Button>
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

  const statusValue = form.watch('status');
  const isTimeInEditable = statusValue === 'In Progress' || statusValue === 'Done';
  const isTimeOutEditable = statusValue === 'Done';

  return (
    <div className="space-y-5 pb-12 max-w-4xl mx-auto p-3 sm:p-5">
      {/* Top Navigation */}
      <div>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => router.back()} 
          className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to General Tasks
        </Button>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4 px-5 sm:px-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                      <CheckSquare className="h-4.5 w-4.5" />
                    </div>
                    Create General Task
                  </CardTitle>
                  <CardDescription className="text-xs text-gray-500 mt-1">
                    Fill in task details, set priorities, track timings, and assign team members.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: Overview & Client Details */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Building2 className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">1. Overview & Client Specifications</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem className="md:col-span-2">
                        <FormLabel className="text-xs font-semibold text-gray-700">Task Title *</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Annual Network Maintenance Check" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Client Organization (Optional)</FormLabel>
                        <div className="flex items-center gap-2">
                          <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn(
                                    "w-full justify-between h-9 px-3 text-xs rounded-lg border-gray-200 font-normal",
                                    !field.value && "text-gray-400"
                                  )}
                                >
                                  {field.value
                                    ? clients?.find(client => client.id === field.value)?.name
                                    : "Select a client..."}
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                              <Command>
                                <CommandInput placeholder="Search client..." className="h-9 text-xs" />
                                <CommandList>
                                  <CommandEmpty className="py-2.5 text-center text-xs text-gray-500">No client found.</CommandEmpty>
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
                          <Button variant="outline" size="icon" asChild type="button" className="h-9 w-9 rounded-lg border-gray-200 shrink-0 hover:bg-emerald-50 hover:text-[#52ab76]">
                            <Link href="/clients/new" title="Create New Client">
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
                    name="projectId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Associated Project (Optional)</FormLabel>
                        <Popover open={openProjectPopover} onOpenChange={setOpenProjectPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn(
                                  "w-full justify-between h-9 px-3 text-xs rounded-lg border-gray-200 font-normal",
                                  !field.value && "text-gray-400"
                                )}
                                disabled={!selectedClientId}
                              >
                                {field.value ? clientProjects.find(p => p.id === field.value)?.name : (selectedClientId ? "Select a project..." : "Select client first")}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                            <Command>
                              <CommandInput placeholder="Search project..." className="h-9 text-xs" />
                              <CommandList>
                                <CommandEmpty className="py-2.5 text-center text-xs text-gray-500">No project found.</CommandEmpty>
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
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 2: Schedule & Priority Configuration */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Calendar className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">2. Schedule & Priority Configuration</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Status *</FormLabel>
                        <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn("w-full justify-between h-9 px-3 text-xs rounded-lg border-gray-200 font-normal", !field.value && "text-gray-400")}
                              >
                                {field.value || "Select status..."}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                            <Command>
                              <CommandList>
                                <CommandGroup>
                                  {statuses.map(s => (
                                    <CommandItem key={s} value={s} className="text-xs rounded-lg cursor-pointer" onSelect={() => { form.setValue("status", s, { shouldDirty: true }); setOpenStatusPopover(false); }}>
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", s === field.value ? "opacity-100" : "opacity-0")} />
                                      {s}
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
                    name="priority"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Priority *</FormLabel>
                        <Popover open={openPriorityPopover} onOpenChange={setOpenPriorityPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn("w-full justify-between h-9 px-3 text-xs rounded-lg border-gray-200 font-normal", !field.value && "text-gray-400")}
                              >
                                {field.value || "Select priority..."}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                            <Command>
                              <CommandList>
                                <CommandGroup>
                                  {priorities.map(p => (
                                    <CommandItem key={p} value={p} className="text-xs rounded-lg cursor-pointer" onSelect={() => { form.setValue("priority", p, { shouldDirty: true }); setOpenPriorityPopover(false); }}>
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", p === field.value ? "opacity-100" : "opacity-0")} />
                                      {p}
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
                    name="taskDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Task Date *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="dueDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Due Date *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="assistanceUids"
                    render={({ field }) => (
                      <FormItem className="md:col-span-2">
                        <FormLabel className="text-xs font-semibold text-gray-700">Assistance Staff (Optional)</FormLabel>
                        <FormControl>
                          <MultiSelect
                            options={staffOptions}
                            selected={field.value || []}
                            onChange={field.onChange}
                            placeholder="Select field staff for assistance..."
                            className="w-full text-xs rounded-lg"
                            disabled={isUsersLoading}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 3: Timing & Task Details */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Clock className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">3. Timing & Task Details</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="timeIn"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Time In (Date & Time)</FormLabel>
                        <FormControl>
                          <Input 
                            type="datetime-local" 
                            {...field} 
                            value={field.value ?? ''} 
                            className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" 
                            disabled={!isTimeInEditable} 
                          />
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
                        <FormLabel className="text-xs font-semibold text-gray-700">Time Out (Date & Time)</FormLabel>
                        <FormControl>
                          <Input 
                            type="datetime-local" 
                            {...field} 
                            value={field.value ?? ''} 
                            className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" 
                            disabled={!isTimeOutEditable} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {duration && (
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-100/80 text-xs font-bold text-[#2e5b3e]">
                    <Clock className="h-4 w-4 text-[#52ab76]" />
                    <span>Calculated Duration: {duration}</span>
                  </div>
                )}

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-gray-700">Description *</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Provide detailed instructions and scope for this task..." {...field} rows={5} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Section 4: Assigned Team Members */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <UserPlus className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">4. Assigned Team Members *</h3>
                </div>

                <div className="p-4 rounded-xl border border-gray-100 bg-[#fafcfb] space-y-4">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className={cn("flex-1 justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal", !newMemberId && "text-gray-400")} disabled={isUsersLoading}>
                          {newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName || allUsers?.find(u => u.uid === newMemberId)?.email : "Select team member to assign..."}
                          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                        <Command>
                          <CommandInput placeholder="Search team members..." className="h-9 text-xs" />
                          <CommandList>
                            <CommandEmpty className="py-2 text-center text-xs text-gray-500">No team member found.</CommandEmpty>
                            <CommandGroup>
                              {potentialNewMembers.map(u => (
                                <CommandItem key={u.uid} value={u.displayName || u.email || ''} className="text-xs rounded-lg cursor-pointer" onSelect={() => { setNewMemberId(u.uid); setOpenUserPopover(false); }}>
                                  <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", newMemberId === u.uid ? "opacity-100" : "opacity-0")} />
                                  {u.displayName || u.email}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>

                    <Select value={newMemberRole} onValueChange={(v: any) => setNewMemberRole(v)}>
                      <SelectTrigger className="w-full sm:w-[130px] h-9 text-xs rounded-lg border-gray-200 bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {generalTaskRoles.map(role => (
                          <SelectItem key={role} value={role} className="capitalize text-xs rounded-lg">{role}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Button type="button" onClick={handleAddMember} disabled={!newMemberId} size="sm" className="h-9 px-4 text-xs font-semibold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white">
                      <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Add Member
                    </Button>
                  </div>

                  <div className="rounded-lg border border-gray-200/80 overflow-hidden bg-white">
                    <Table>
                      <TableHeader className="bg-gray-50/80">
                        <TableRow className="hover:bg-transparent">
                          <TableHead className="text-[11px] font-bold text-gray-600 uppercase tracking-wider h-8">Member</TableHead>
                          <TableHead className="text-[11px] font-bold text-gray-600 uppercase tracking-wider h-8">Role</TableHead>
                          <TableHead className="text-[11px] font-bold text-gray-600 uppercase tracking-wider h-8 text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {memberFields.map((member, index) => (
                          <TableRow key={member.id} className="hover:bg-emerald-50/20 transition-colors">
                            <TableCell className="py-2 text-xs font-medium text-gray-900">
                              <div className="flex items-center gap-2">
                                <Avatar className="h-6 w-6">
                                  <AvatarFallback className="bg-emerald-100 text-[#2e5b3e] text-[10px] font-bold">
                                    {member.displayName?.charAt(0)?.toUpperCase() || '?'}
                                  </AvatarFallback>
                                </Avatar>
                                <span>{member.displayName}</span>
                              </div>
                            </TableCell>
                            <TableCell className="py-2">
                              <Select value={member.role} onValueChange={(v: any) => updateMember(index, { ...member, role: v })}>
                                <SelectTrigger className="w-[110px] h-7 text-xs capitalize rounded-md border-gray-200">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl">
                                  {generalTaskRoles.map(role => (
                                    <SelectItem key={role} value={role} className="capitalize text-xs rounded-lg">{role}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell className="py-2 text-right">
                              <Button 
                                type="button" 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => removeMember(index)} 
                                disabled={member.uid === profile?.uid} 
                                className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                        {memberFields.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={3} className="text-center py-6 text-xs text-gray-400">
                              No team members assigned yet. Select a user above.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                  {form.formState.errors.members && (
                    <p className="text-xs font-medium text-destructive mt-1">
                      {form.formState.errors.members.message}
                    </p>
                  )}
                </div>
              </div>

              {/* Form Footer Action Buttons */}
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
                  disabled={form.formState.isSubmitting}
                  className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
                >
                  {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  {form.formState.isSubmitting ? 'Saving Progress...' : 'Create General Task'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
