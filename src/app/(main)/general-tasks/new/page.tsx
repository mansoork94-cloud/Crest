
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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown, PlusCircle } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, TaskPriority, TaskStatus, Client, GeneralTaskMember } from '@/lib/types';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useMemo, useState, useEffect } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useProjects } from '@/context/projects-context';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';

const generalTaskSchema = z.object({
  title: z.string().min(5, { message: 'Title must be at least 5 characters.' }),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  priority: z.enum(['Low', 'Medium', 'High']),
  status: z.enum(['To-do', 'In Progress', 'Done']),
  dueDate: z.string().min(1, { message: 'Due date is required.' }),
  timeIn: z.string().optional(),
  timeOut: z.string().optional(),
  memberUids: z.array(z.string()).min(1, { message: 'Please assign at least one user.' }),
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

  const canCreate = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'staff'].includes(profile.role);
  }, [profile]);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  useEffect(() => {
    if (!isAuthLoading && !canCreate) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create general tasks.',
      });
      router.push('/general-tasks');
    }
  }, [profile, isAuthLoading, canCreate, router, toast]);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);
  
  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const staffAndUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && ['admin', 'manager', 'staff', 'sales'].includes(user.role)
  ), [allUsers]);

  const staffOptions: OptionType[] = useMemo(() => {
    return staffAndUsers.map(user => ({
        value: user.uid,
        label: user.displayName || user.email,
    }));
  }, [staffAndUsers]);

  const form = useForm<z.infer<typeof generalTaskSchema>>({
    resolver: zodResolver(generalTaskSchema),
    defaultValues: {
      title: '',
      description: '',
      priority: 'Medium',
      status: 'To-do',
      dueDate: new Date().toISOString().split('T')[0],
      timeIn: '',
      timeOut: '',
      memberUids: profile ? [profile.uid] : [],
      assistanceUids: [],
    },
  });

  const selectedClientId = form.watch('clientId');
  const status = form.watch('status');

  const clientProjects = useMemo(() => {
    if (!selectedClientId) return [];
    return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId]);

  useEffect(() => {
    form.setValue('projectId', '');
  }, [selectedClientId, form]);

  useLeavePrompt(form.formState.isDirty);

  function onSubmit(values: z.infer<typeof generalTaskSchema>) {
    if (!firestore || !profile) {
      toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in to create a task.' });
      return;
    }
    
    const taskMembers: GeneralTaskMember[] = staffAndUsers
        .filter(u => values.memberUids.includes(u.uid))
        .map(u => ({
            uid: u.uid,
            displayName: u.displayName || u.email,
            role: u.uid === profile.uid ? 'owner' : 'viewer',
        }));

    if (taskMembers.length === 0) {
        toast({ variant: 'destructive', title: 'Error', description: 'Invalid user(s) selected.' });
        return;
    }

    const assistanceUsers = staffAndUsers.filter(u => (values.assistanceUids || []).includes(u.uid));
    
    const selectedClient = clients?.find(c => c.id === values.clientId);
    const selectedProject = projects.find(p => p.id === values.projectId);

    const generalTasksCollectionRef = collection(firestore, 'generalTasks');
    const now = new Date().toISOString();
    
    const newGeneralTaskData = {
      title: values.title,
      description: values.description,
      priority: values.priority,
      status: values.status,
      dueDate: values.dueDate,
      timeIn: values.timeIn || '',
      timeOut: values.timeOut || '',
      clientId: selectedClient?.id || '',
      clientName: selectedClient?.name || '',
      projectId: selectedProject?.id || '',
      projectName: selectedProject?.name || '',
      members: taskMembers,
      memberUids: values.memberUids,
      assistance: assistanceUsers.map(u => ({ uid: u.uid, displayName: u.displayName || u.email })),
      assistanceUids: values.assistanceUids || [],
      createdAt: now,
      updatedAt: now,
    };
    
    addDocumentNonBlocking(generalTasksCollectionRef, newGeneralTaskData);
    
    toast({
      title: 'General Task Created',
      description: `A new task "${values.title}" has been created.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/general-tasks');
  }

  const isLoading = isAuthLoading || isUsersLoading || isClientsLoading || isProjectsLoading;

  if (isLoading || (profile && profile.role !== 'admin' && profile.role !== 'manager' && profile.role !== 'staff')) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  const isTimeInEditable = status === 'In Progress' || status === 'Done';
  const isTimeOutEditable = status === 'Done';

  return (
    <div className="space-y-6">
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/general-tasks">
                <ArrowLeft />
                Back to General Tasks
            </Link>
        </Button>
        
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle className="font-headline text-2xl">New General Task</CardTitle>
                        <CardDescription>
                            Fill in the details to create a new standalone task.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-4">
                        <FormField
                            control={form.control}
                            name="title"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Title</FormLabel>
                                <FormControl>
                                    <Input placeholder="e.g., Organize office supplies" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Description</FormLabel>
                                <FormControl>
                                    <Textarea placeholder="Please provide as much detail as possible..." {...field} rows={6} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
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
                                                    disabled={!selectedClientId || clientProjects.length === 0}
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
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <FormField
                                control={form.control}
                                name="status"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Status</FormLabel>
                                     <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}>
                                                    {field.value ? statuses.find(s => s === field.value) : "Select status"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {statuses.map(s => (
                                                            <CommandItem value={s} key={s} onSelect={() => { form.setValue("status", s); setOpenStatusPopover(false); }}>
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
                            <FormField
                                control={form.control}
                                name="priority"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Priority</FormLabel>
                                    <Popover open={openPriorityPopover} onOpenChange={setOpenPriorityPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}>
                                                    {field.value ? priorities.find(p => p === field.value) : "Select priority"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {priorities.map(p => (
                                                            <CommandItem value={p} key={p} onSelect={() => { form.setValue("priority", p); setOpenPriorityPopover(false); }}>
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
                                name="dueDate"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Due Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" className="h-10" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <FormField
                                control={form.control}
                                name="assistanceUids"
                                render={({ field }) => (
                                <FormItem className="md:col-span-2">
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
                                name="timeIn"
                                render={({ field }) => (
                                <FormItem className="md:col-span-1">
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
                                <FormItem className="md:col-span-1">
                                    <FormLabel>Time Out (Date & Time)</FormLabel>
                                    <FormControl>
                                        <Input type="datetime-local" className="h-10" {...field} value={field.value ?? ''} disabled={!isTimeOutEditable} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                    </CardContent>
                </Card>

                {isManagerOrAdmin && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-xl font-bold">Assign Members</CardTitle>
                            <CardDescription>Select primary assignees for this task.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <FormField
                                control={form.control}
                                name="memberUids"
                                render={({ field }) => (
                                <FormItem>
                                    <FormControl>
                                        <MultiSelect
                                            options={staffOptions}
                                            selected={field.value}
                                            onChange={field.onChange}
                                            placeholder={isUsersLoading ? "Loading users..." : "Select users..."}
                                            className="w-full"
                                            disabled={isUsersLoading}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </CardContent>
                    </Card>
                )}

                <div className="flex justify-end pt-4">
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting ? 'Creating...' : 'Create Task'}
                    </Button>
                </div>
            </form>
        </Form>
    </div>
  );
}
