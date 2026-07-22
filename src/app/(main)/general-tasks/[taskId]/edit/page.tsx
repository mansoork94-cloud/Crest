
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
import { ArrowLeft, Check, ChevronsUpDown, Calendar, Clock, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { GeneralTask, TaskPriority, TaskStatus, UserProfile, Client } from '@/lib/types';
import { useEffect, useMemo, useState } from 'react';
import { Skeleton as SkeletonUI } from '@/components/ui/skeleton';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useProjects } from '@/context/projects-context';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';
import { format, differenceInMinutes } from 'date-fns';
import GeneralTaskMembers from '@/components/general-tasks/general-task-members';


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
    return task.members?.find(m => m.uid === profile.uid)?.role;
  }, [task, profile]);

  const canEdit = useMemo(() => {
    if (isManagerOrAdmin) return true;
    return currentUserTaskRole === 'owner' || currentUserTaskRole === 'editor';
  }, [currentUserTaskRole, isManagerOrAdmin]);

  const isAssignedAssistant = useMemo(() => {
    if (!task || !profile) return false;
    return task.assistanceUids?.includes(profile.uid);
  }, [task, profile]);

  const canAccess = useMemo(() => {
    return canEdit || currentUserTaskRole === 'viewer' || isAssignedAssistant;
  }, [canEdit, currentUserTaskRole, isAssignedAssistant]);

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
            status: task.status,
            taskDate: task.taskDate || '',
            dueDate: task.dueDate,
            timeIn: task.timeIn || '',
            timeOut: task.timeOut || '',
            assistanceUids: task.assistanceUids || [],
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

    await new Promise(resolve => setTimeout(resolve, 800));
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
        <div className="space-y-6">
            <Button variant="ghost" onClick={() => router.back()} className="mb-6">
                <ArrowLeft />
                Back
            </Button>
            <Card>
            <CardHeader>
                <SkeletonUI className="h-7 w-48" />
                <SkeletonUI className="h-4 w-64 mt-2" />
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
                <SkeletonUI className="h-10 w-full" />
                <SkeletonUI className="h-24 w-full" />
                <SkeletonUI className="h-10 w-full" />
            </CardContent>
            </Card>
        </div>
      )
  }

  if (!task || !canAccess) {
      return <div>Task not found or access denied.</div>
  }

  const isTimeInEditable = !isReadOnly && (status === 'In Progress' || status === 'Done');
  const isTimeOutEditable = !isReadOnly && (status === 'Done');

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
                        <div className="flex justify-between items-start">
                            <div>
                                <CardTitle className="font-headline text-2xl">
                                    {isReadOnly ? 'View General Task' : 'Edit General Task'}
                                </CardTitle>
                                <CardDescription>
                                    {isReadOnly ? 'Viewing task details as assistant or viewer.' : `Update details for ${task.title}.`}
                                </CardDescription>
                            </div>
                            {task.createdAt && (
                                <div className="text-right text-sm text-muted-foreground flex items-center gap-2">
                                    <Calendar className="h-4 w-4" />
                                    <span>Created on: {format(new Date(task.createdAt), 'MMM dd, yyyy')}</span>
                                </div>
                            )}
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Title</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g., Organize office supplies" {...field} disabled={isReadOnly} />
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
                                                <CommandInput placeholder="Search client..." />
                                                <CommandList>
                                                    <CommandEmpty>No client found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {clients?.map(client => (
                                                            <CommandItem
                                                                value={client.name}
                                                                key={client.id}
                                                                onSelect={() => {
                                                                    form.setValue("clientId", client.id === field.value ? "" : client.id, { shouldDirty: true })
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
                                                    disabled={isReadOnly || !selectedClientId || clientProjects.length === 0}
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
                                                <CommandInput placeholder="Search project..." />
                                                <CommandList>
                                                    <CommandEmpty>No projects found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {clientProjects.map(project => (
                                                            <CommandItem
                                                                value={project.name}
                                                                key={project.id}
                                                                onSelect={() => {
                                                                    form.setValue("projectId", project.id === field.value ? "" : project.id, { shouldDirty: true })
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
                            <FormField
                                control={form.control}
                                name="status"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Status</FormLabel>
                                    <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")} disabled={isReadOnly}>
                                                    {field.value || "Select status"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {statuses.map(s => (
                                                            <CommandItem value={s} key={s} onSelect={() => { form.setValue("status", s, { shouldDirty: true }); setOpenStatusPopover(false); }}>
                                                                <Check className={cn("mr-2 h-4 w-4", s === field.value ? "opacity-100" : "opacity-0")} />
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
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                            <FormField
                                control={form.control}
                                name="priority"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Priority</FormLabel>
                                    <Popover open={openPriorityPopover} onOpenChange={setOpenPriorityPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")} disabled={isReadOnly}>
                                                    {field.value || "Select priority"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {priorities.map(p => (
                                                            <CommandItem value={p} key={p} onSelect={() => { form.setValue("priority", p, { shouldDirty: true }); setOpenPriorityPopover(false); }}>
                                                                <Check className={cn("mr-2 h-4 w-4", p === field.value ? "opacity-100" : "opacity-0")} />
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
                                name="assistanceUids"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Assistance (Optional)</FormLabel>
                                    <FormControl>
                                        <MultiSelect
                                            options={staffOptions}
                                            selected={field.value || []}
                                            onChange={field.onChange}
                                            placeholder={isUsersLoading ? "Loading personnel..." : "Select project staff for assistance"}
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
                                name="taskDate"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Task Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" className="h-10" {...field} value={field.value ?? ''} disabled={isReadOnly} />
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
                                    <FormLabel>Due Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" className="h-10" {...field} disabled={isReadOnly} />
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
                                <FormItem>
                                    <FormLabel>Time In (Date & Time)</FormLabel>
                                    <FormControl>
                                        <Input type="datetime-local" className="h-10" {...field} value={field.value ?? ''} disabled={!isTimeInEditable} />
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
                                        <Input type="datetime-local" className="h-10" {...field} value={field.value ?? ''} disabled={!isTimeOutEditable} />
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

                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Description</FormLabel>
                                <FormControl>
                                    <Textarea placeholder="Please provide details about the task..." {...field} rows={6} disabled={isReadOnly} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </CardContent>
                </Card>

                {isManagerOrAdmin && <GeneralTaskMembers task={task} />}

                {!isReadOnly && (
                    <div className="flex justify-end pt-4">
                        <Button type="submit" size="lg" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
                            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Save Changes
                        </Button>
                    </div>
                )}
            </form>
        </Form>
    </div>
  );
}
