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
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase, useCollection, useAuth } from '@/firebase';
import { doc, collection } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  ArrowLeft, 
  Check, 
  ChevronsUpDown, 
  Calendar, 
  Clock, 
  Loader2, 
  CheckSquare, 
  Building2, 
  PlusCircle 
} from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { GeneralTask, TaskPriority, TaskStatus, UserProfile, Client } from '@/lib/types';
import { useEffect, useMemo, useState } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { Skeleton as SkeletonUI } from '@/components/ui/skeleton';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useProjects } from '@/context/projects-context';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';
import { format, differenceInMinutes } from 'date-fns';
import GeneralTaskMembers from '@/components/general-tasks/general-task-members';
import { getUserIdentity, isAssignedToRecord, safeArray } from '@/lib/access-filter';

const generalTaskSchema = z.object({
  title: z.string().min(5, { message: 'Title must be at least 5 characters.' }),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  priority: z.enum(['Low', 'Medium', 'High']),
  status: z.enum(['To-do', 'In Progress', 'Done']),
  taskDate: z.string().min(1, { message: 'Task date is required.' }),
  dueDate: z.string().min(1, { message: 'Due date is required.' }),
  timeIn: z.string().optional(),
  timeOut: z.string().optional(),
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

export default function EditGeneralTaskPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ taskId: string }>();
  const { taskId } = params;
  const { toast } = useToast();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [openPriorityPopover, setOpenPriorityPopover] = useState(false);

  const taskRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'generalTasks', taskId);
  }, [firestore, taskId]);
  const { data: task, isLoading: isTaskLoading } = useDoc<GeneralTask>(taskRef);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const staffAndUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && ['project staff', 'admin', 'manager', 'sales', 'office-staff'].includes(user.role)
  ), [allUsers]);
  
  const staffOptions: OptionType[] = useMemo(() => {
    return (allUsers || [])
        .filter(u => u.role === 'project staff' && u.status === 'active')
        .map(user => ({
            value: user.uid,
            label: user.displayName || user.email,
        }));
  }, [allUsers]);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager' || profile.role === 'office-staff';
  }, [profile]);

  const currentUserTaskRole = useMemo(() => {
    if (!task || !profile) return null;
    const { uid, email } = getUserIdentity(profile);
    const membersList = safeArray((task as any).members);
    const matched = membersList.find((m: any) => {
      if (!m) return false;
      if (typeof m === 'string') {
        return (uid && m === uid) || (email && m.toLowerCase() === email);
      }
      const mUid = m.uid || m.id || m.userId || '';
      const mEmail = typeof m.email === 'string' ? m.email.toLowerCase() : '';
      return Boolean((uid && mUid === uid) || (email && mEmail === email));
    });
    if (!matched) return null;
    if (typeof matched === 'string') return 'editor';
    return String(matched.role || 'editor').trim().toLowerCase();
  }, [task, profile]);

  const canEdit = useMemo(() => {
    if (isManagerOrAdmin) return true;
    return (
      currentUserTaskRole === 'owner' ||
      currentUserTaskRole === 'editor' ||
      currentUserTaskRole === 'lead'
    );
  }, [currentUserTaskRole, isManagerOrAdmin]);

  const isAssignedAssistant = useMemo(() => {
    if (!task || !profile) return false;
    const { uid, email } = getUserIdentity(profile);
    const assistList = safeArray((task as any).assistanceUids);
    return assistList.some((item: any) => {
      if (typeof item === 'string') return (uid && item === uid) || (email && item.toLowerCase() === email);
      const itemUid = item?.uid || item?.id || '';
      return Boolean(uid && itemUid === uid);
    });
  }, [task, profile]);

  const canAccess = useMemo(() => {
    return (
      canEdit ||
      currentUserTaskRole === 'viewer' ||
      isAssignedAssistant ||
      isAssignedToRecord(task, profile)
    );
  }, [canEdit, currentUserTaskRole, isAssignedAssistant, task, profile]);

  const isReadOnly = !canEdit;

  useEffect(() => {
    if (!isTaskLoading && !isAuthLoading && task && !canAccess) {
        toast({
            variant: 'destructive',
            title: 'Permission Denied',
            description: 'You do not have permission to access this task.',
        });
        router.push('/general-tasks');
    }
  }, [isTaskLoading, isAuthLoading, canAccess, router, toast, task]);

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
      assistanceUids: [],
      clientId: '',
      projectId: '',
    },
  });
  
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
        if (diff < 0) return 'Invalid range';
        return `${Math.floor(diff / 60)}h ${diff % 60}m`;
    } catch (e) { return null; }
  }, [timeInValue, timeOutValue]);

  const clientProjects = useMemo(() => {
    if (!selectedClientId) return [];
    return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId]);

  useLeavePrompt(form.formState.isDirty && !isReadOnly);
  
  useEffect(() => {
      if (task) {
          form.reset({
            title: task.title,
            description: task.description,
            priority: task.priority,
            status: task.status === 'Deleted' ? 'To-do' : task.status,
            taskDate: task.taskDate || '',
            dueDate: task.dueDate,
            timeIn: task.timeIn || '',
            timeOut: task.timeOut || '',
            assistanceUids: safeArray((task as any).assistanceUids).map((x: any) => (typeof x === 'string' ? x : x?.uid || x?.id || '')).filter(Boolean),
            clientId: task.clientId || '',
            projectId: task.projectId || '',
          });
      }
  }, [task, form]);

  useEffect(() => {
    if (task && selectedClientId !== task?.clientId) {
      form.setValue('projectId', '');
    }
  }, [selectedClientId, task, form]);

  async function onSubmit(values: z.infer<typeof generalTaskSchema>) {
    if (!firestore || !taskRef || isReadOnly || !profile) return;

    const assistanceUsers = staffAndUsers.filter(u => (values.assistanceUids || []).includes(u.uid));
    
    const selectedClient = clients?.find(c => c.id === values.clientId);
    const selectedProject = projects.find(p => p.id === values.projectId);

    const dataToUpdate = {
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
        assistance: assistanceUsers.map(u => ({ uid: u.uid, displayName: u.displayName || u.email })),
        assistanceUids: values.assistanceUids || [],
        updatedAt: new Date().toISOString(),
        updatedByUid: profile.uid,
        updatedByName: profile.displayName || profile.email,
    };

    updateDocumentNonBlocking(taskRef, dataToUpdate);
    
    toast({
      title: 'Task Updated',
      description: `The task has been updated.`,
    });
    form.reset(values);
    router.push(`/general-tasks`);
  }

  const isLoading = isTaskLoading || isUsersLoading || isClientsLoading || isProjectsLoading;

  if (isLoading) {
      return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
          <SkeletonUI className="h-24 w-full rounded-2xl" />
          <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4 px-5 sm:px-6">
              <SkeletonUI className="h-7 w-48 rounded-md" />
              <SkeletonUI className="h-4 w-64 mt-1.5 rounded-md" />
            </CardHeader>
            <CardContent className="space-y-5 pt-6 p-5 sm:p-6">
              <SkeletonUI className="h-10 w-full rounded-lg" />
              <SkeletonUI className="h-24 w-full rounded-lg" />
              <SkeletonUI className="h-10 w-full rounded-lg" />
            </CardContent>
          </Card>
        </div>
      );
  }

  if (!task || !canAccess) {
      return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
          <PageHeroBanner
            title="General Task Unavailable"
            subtitle="Task not found or access denied."
            icon={<CheckSquare className="h-5 w-5" />}
            actions={
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.back()}
                className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
              >
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to General Tasks
              </Button>
            }
          />
          <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-8 text-center text-xs text-gray-500">
            Task not found or access denied.
          </Card>
        </div>
      );
  }

  const isTimeInEditable = !isReadOnly && (status === 'In Progress' || status === 'Done');
  const isTimeOutEditable = !isReadOnly && (status === 'Done');

  return (
    <div className={cn('mx-auto', isManagerOrAdmin ? 'space-y-5 pb-12 max-w-7xl p-3 sm:p-5' : 'space-y-3 pb-6 max-w-6xl p-2.5 sm:p-4')}>
      <PageHeroBanner
        title={isReadOnly ? `View Task: ${task.title}` : `Edit Task: ${task.title}`}
        subtitle={isReadOnly ? 'Viewing task details as assistant or viewer.' : 'Update task specifications, priorities, timings, and team assignments.'}
        badge={task.status}
        icon={<CheckSquare className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.back()}
            className="rounded-xl h-8 px-3 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back to General Tasks
          </Button>
        }
      />

      <div className={cn('grid grid-cols-1 gap-5 items-start', isManagerOrAdmin && 'lg:grid-cols-12')}>
        <div className={cn(isManagerOrAdmin ? 'lg:col-span-8' : 'lg:col-span-12')}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className={isManagerOrAdmin ? 'space-y-4' : 'space-y-3'}>
          <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
            <CardHeader className={cn('bg-[#fafcfb] border-b border-gray-100', isManagerOrAdmin ? 'py-3 px-4 sm:px-5' : 'py-2.5 px-4')}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold text-gray-900 tracking-tight flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                      <CheckSquare className="h-4 w-4" />
                    </div>
                    {isReadOnly ? 'Task Overview' : 'Task Configuration'}
                  </CardTitle>
                  {isManagerOrAdmin && (
                    <CardDescription className="text-[11px] text-gray-500 mt-0.5">
                      {isReadOnly ? 'Viewing task details as assistant or viewer.' : `Update details for ${task.title}.`}
                    </CardDescription>
                  )}
                </div>
                {task.createdAt && (
                  <div className="text-right text-[11px] text-gray-500 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-gray-400" />
                    <span>Created: {format(new Date(task.createdAt), 'MMM dd, yyyy')}</span>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className={cn(isManagerOrAdmin ? 'p-4 sm:p-5 space-y-4' : 'p-3.5 sm:p-4 space-y-3')}>
              {/* Section 1: Overview & Client Details */}
              <div className={isManagerOrAdmin ? 'space-y-3' : 'space-y-2'}>
                <div className="flex items-center gap-2 pb-1 border-b border-gray-100">
                  <Building2 className="h-3.5 w-3.5 text-[#52ab76]" />
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e]">1. Overview &amp; Client Specifications</h3>
                </div>

                <div className={cn('grid grid-cols-1 gap-2.5', isManagerOrAdmin ? 'md:grid-cols-2' : 'md:grid-cols-12')}>
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem className={cn(!isManagerOrAdmin && 'space-y-1 md:col-span-5', isManagerOrAdmin && 'md:col-span-2')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Task Title *</FormLabel>
                        <FormControl>
                          <Input placeholder="Task title" {...field} className={cn('text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500', isManagerOrAdmin ? 'h-9' : 'h-8')} disabled={isReadOnly} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem className={cn(!isManagerOrAdmin && 'space-y-1 md:col-span-3')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Client Organization</FormLabel>
                        <div className="flex items-center gap-2">
                          <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn(
                                    'w-full justify-between px-3 text-xs rounded-lg border-gray-200 font-normal',
                                    isManagerOrAdmin ? 'h-9' : 'h-8 px-2.5',
                                    !field.value && 'text-gray-400'
                                  )}
                                  disabled={isReadOnly}
                                >
                                  <span className="truncate">
                                    {field.value
                                      ? clients?.find(client => client.id === field.value)?.name
                                      : "Select a client..."}
                                  </span>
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
                          {isManagerOrAdmin && (
                            <Button variant="outline" size="icon" asChild type="button" disabled={isReadOnly} className="h-9 w-9 rounded-lg border-gray-200 shrink-0 hover:bg-emerald-50 hover:text-[#52ab76]">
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
                    name="projectId"
                    render={({ field }) => (
                      <FormItem className={cn(!isManagerOrAdmin && 'space-y-1 md:col-span-4')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Associated Project</FormLabel>
                        <Popover open={openProjectPopover} onOpenChange={setOpenProjectPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn(
                                  'w-full justify-between px-3 text-xs rounded-lg border-gray-200 font-normal',
                                  isManagerOrAdmin ? 'h-9' : 'h-8 px-2.5',
                                  !field.value && 'text-gray-400'
                                )}
                                disabled={isReadOnly || !selectedClientId || clientProjects.length === 0}
                              >
                                <span className="truncate">
                                  {field.value ? clientProjects.find(p => p.id === field.value)?.name : (selectedClientId ? "Select a project..." : "Select client first")}
                                </span>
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
              <div className={isManagerOrAdmin ? 'space-y-3' : 'space-y-2'}>
                <div className="flex items-center justify-between pb-1 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-[#52ab76]" />
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e]">2. Schedule &amp; Priority</h3>
                  </div>
                  {!isManagerOrAdmin && duration && (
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
                      <FormItem className={cn(!isManagerOrAdmin && 'col-span-1 md:col-span-2 space-y-1')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Status *</FormLabel>
                        <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn('w-full justify-between px-3 text-xs rounded-lg border-gray-200 font-normal', isManagerOrAdmin ? 'h-9' : 'h-8 px-2.5', !field.value && 'text-gray-400')}
                                disabled={isReadOnly}
                              >
                                <span className="truncate">{field.value || "Select status..."}</span>
                                <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 text-gray-400" />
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
                      <FormItem className={cn(!isManagerOrAdmin && 'col-span-1 md:col-span-2 space-y-1')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Priority *</FormLabel>
                        <Popover open={openPriorityPopover} onOpenChange={setOpenPriorityPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn('w-full justify-between px-3 text-xs rounded-lg border-gray-200 font-normal', isManagerOrAdmin ? 'h-9' : 'h-8 px-2.5', !field.value && 'text-gray-400')}
                                disabled={isReadOnly}
                              >
                                <span className="truncate">{field.value || "Select priority..."}</span>
                                <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 text-gray-400" />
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
                      <FormItem className={cn(!isManagerOrAdmin && 'col-span-1 md:col-span-2 space-y-1')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Task Date *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} value={field.value ?? ''} className={cn('text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500', isManagerOrAdmin ? 'h-9' : 'h-8 px-2')} disabled={isReadOnly} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="dueDate"
                    render={({ field }) => (
                      <FormItem className={cn(!isManagerOrAdmin && 'col-span-1 md:col-span-2 space-y-1')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Due Date *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className={cn('text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500', isManagerOrAdmin ? 'h-9' : 'h-8 px-2')} disabled={isReadOnly} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="assistanceUids"
                    render={({ field }) => (
                      <FormItem className={cn('col-span-2', isManagerOrAdmin ? 'md:col-span-4' : 'md:col-span-4 space-y-1')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Assistance Staff</FormLabel>
                        <FormControl>
                          <MultiSelect
                            options={staffOptions}
                            selected={field.value || []}
                            onChange={field.onChange}
                            placeholder={isUsersLoading ? "Loading personnel..." : "Select staff..."}
                            className="w-full text-xs rounded-lg"
                            disabled={isUsersLoading || isReadOnly}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 3: Timing & Task Details */}
              <div className={isManagerOrAdmin ? 'space-y-3' : 'space-y-2'}>
                <div className="flex items-center gap-2 pb-1 border-b border-gray-100">
                  <Clock className="h-3.5 w-3.5 text-[#52ab76]" />
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e]">3. Timing &amp; Details</h3>
                </div>

                <div className={cn('grid grid-cols-1 gap-2.5', isManagerOrAdmin ? 'md:grid-cols-2' : 'md:grid-cols-12')}>
                  <FormField
                    control={form.control}
                    name="timeIn"
                    render={({ field }) => (
                      <FormItem className={cn(!isManagerOrAdmin && 'md:col-span-3 space-y-1')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Time In</FormLabel>
                        <FormControl>
                          <Input 
                            type="datetime-local" 
                            {...field} 
                            value={field.value ?? ''} 
                            className={cn('text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500', isManagerOrAdmin ? 'h-9' : 'h-8 px-2')} 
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
                      <FormItem className={cn(!isManagerOrAdmin && 'md:col-span-3 space-y-1')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Time Out</FormLabel>
                        <FormControl>
                          <Input 
                            type="datetime-local" 
                            {...field} 
                            value={field.value ?? ''} 
                            className={cn('text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500', isManagerOrAdmin ? 'h-9' : 'h-8 px-2')} 
                            disabled={!isTimeOutEditable} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {!isManagerOrAdmin && (
                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem className="md:col-span-6 space-y-1">
                          <FormLabel className="text-[11px] font-semibold text-gray-700">Task Description *</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Detailed description of the task..."
                              {...field}
                              rows={2}
                              className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 min-h-[58px] resize-none"
                              disabled={isReadOnly}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </div>

                {isManagerOrAdmin && duration && (
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-100/80 text-xs font-bold text-[#2e5b3e]">
                    <Clock className="h-4 w-4 text-[#52ab76]" />
                    <span>Calculated Duration: {duration}</span>
                  </div>
                )}

                {isManagerOrAdmin && (
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-gray-700">Description *</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Please provide details about the task..." {...field} rows={3} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" disabled={isReadOnly} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                )}
              </div>

              {/* Form Footer Action Buttons */}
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
                    disabled={form.formState.isSubmitting || !form.formState.isDirty}
                    className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
                  >
                    {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                    {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </form>
      </Form>
        </div>

        {isManagerOrAdmin && (
          <div className="lg:col-span-4">
            <GeneralTaskMembers task={task} />
          </div>
        )}
      </div>
    </div>
  );
}
