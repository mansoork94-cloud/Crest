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
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown, PlusCircle, Trash2, UserPlus, Loader2 } from 'lucide-react';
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
    if (!isAuthLoading && !isAuthLoading && profile && !['admin', 'manager', 'project staff', 'office-staff'].includes(profile.role)) {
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

  async function onSubmit(values: z.infer<typeof generalTaskSchema>) {
    if (!firestore || !profile) return;
    
    const assistanceUsers = staffAndUsers.filter(u => (values.assistanceUids || []).includes(u.uid));
    const selectedClient = clients?.find(c => c.id === values.clientId);
    const selectedProject = projects.find(p => p.id === values.projectId);

    await new Promise(resolve => setTimeout(resolve, 800));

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
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => router.back()} className="mb-6">
            <ArrowLeft />
            Back
        </Button>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const statusValue = form.watch('status');
  const isTimeInEditable = statusValue === 'In Progress' || statusValue === 'Done';
  const isTimeOutEditable = statusValue === 'Done';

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
                        <CardTitle className="font-headline text-2xl">New General Task</CardTitle>
                        <CardDescription>Fill in the details to create a new standalone task.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Title</FormLabel>
                                    <FormControl><Input placeholder="Task title" {...field} /></FormControl>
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
                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}>
                                                    {field.value ? clients?.find(client => client.id === field.value)?.name : "Select a client"}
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
                                                            <CommandItem key={client.id} value={client.name} onSelect={() => {
                                                                form.setValue("clientId", client.id === field.value ? "" : client.id, { shouldDirty: true });
                                                                setOpenClientPopover(false);
                                                            }}>
                                                                <Check className={cn("mr-2 h-4 w-4", client.id === field.value ? "opacity-100" : "opacity-0")} />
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
                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")} disabled={!selectedClientId}>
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
                                                                    <CommandItem key={p.id} value={p.name} onSelect={() => {
                                                                        form.setValue("projectId", p.id === field.value ? "" : p.id, { shouldDirty: true });
                                                                        setOpenProjectPopover(false);
                                                                    }}>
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
                                name="status"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Status</FormLabel>
                                     <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" className="w-full justify-between h-10">
                                                    {field.value || "Select status"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                            <Command><CommandList><CommandGroup>
                                                {statuses.map(s => (
                                                    <CommandItem key={s} value={s} onSelect={() => { form.setValue("status", s, { shouldDirty: true }); setOpenStatusPopover(false); }}>
                                                        <Check className={cn("mr-2 h-4 w-4", s === field.value ? "opacity-100" : "opacity-0")} />
                                                        {s}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup></CommandList></Command>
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
                                                <Button variant="outline" className="w-full justify-between h-10">
                                                    {field.value || "Select priority"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                            <Command><CommandList><CommandGroup>
                                                {priorities.map(p => (
                                                    <CommandItem key={p} value={p} onSelect={() => { form.setValue("priority", p, { shouldDirty: true }); setOpenPriorityPopover(false); }}>
                                                        <Check className={cn("mr-2 h-4 w-4", p === field.value ? "opacity-100" : "opacity-0")} />
                                                        {p}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup></CommandList></Command>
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
                                            placeholder="Select field staff for assistance"
                                            className="w-full"
                                            disabled={isUsersLoading}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                            <FormField control={form.control} name="taskDate" render={({ field }) => (<FormItem><FormLabel>Task Date</FormLabel><FormControl><Input type="date" className="h-10" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="dueDate" render={({ field }) => (<FormItem><FormLabel>Due Date</FormLabel><FormControl><Input type="date" className="h-10" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                            <FormField control={form.control} name="timeIn" render={({ field }) => (<FormItem><FormLabel>Time In (Date & Time)</FormLabel><FormControl><Input type="datetime-local" className="h-10" {...field} value={field.value ?? ''} disabled={!isTimeInEditable} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="timeOut" render={({ field }) => (<FormItem><FormLabel>Time Out (Date & Time)</FormLabel><FormControl><Input type="datetime-local" className="h-10" {...field} value={field.value ?? ''} disabled={!isTimeOutEditable} /></FormControl><FormMessage /></FormItem>)} />
                        </div>

                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Description</FormLabel>
                                <FormControl><Textarea placeholder="Task details..." {...field} rows={6} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                      <CardTitle className="text-xl font-bold">Assign Members</CardTitle>
                      <CardDescription>Primary team members assigned to this task.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="flex gap-2 mb-4 p-4 border rounded-lg bg-muted/50">
                            <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" className={cn("flex-1 justify-between h-9", !newMemberId && "text-muted-foreground")} disabled={isUsersLoading}>
                                        {newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName : "Select personnel..."}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command><CommandInput placeholder="Search..." /><CommandList><CommandEmpty>No results.</CommandEmpty><CommandGroup>
                                        {potentialNewMembers.map(u => (
                                            <CommandItem key={u.uid} value={u.displayName || u.email || ''} onSelect={() => { setNewMemberId(u.uid); setOpenUserPopover(false); }}>
                                                <Check className={cn("mr-2 h-4 w-4", newMemberId === u.uid ? "opacity-100" : "opacity-0")} />
                                                {u.displayName || u.email}
                                            </CommandItem>
                                        ))}
                                    </CommandGroup></CommandList></Command>
                                </PopoverContent>
                            </Popover>
                            <Select value={newMemberRole} onValueChange={(v: any) => setNewMemberRole(v)}>
                                <SelectTrigger className="w-[120px] h-9"><SelectValue /></SelectTrigger>
                                <SelectContent>{generalTaskRoles.map(role => (<SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>))}</SelectContent>
                            </Select>
                            <Button type="button" onClick={handleAddMember} disabled={!newMemberId} size="sm"><UserPlus className="h-4 w-4 mr-2" /> Add</Button>
                        </div>
                        <Table>
                            <TableHeader><TableRow><TableHead>User</TableHead><TableHead>Role</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                            <TableBody>
                                {memberFields.map((member, index) => (
                                    <TableRow key={member.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <Avatar className="h-8 w-8"><AvatarFallback>{member.displayName?.charAt(0)}</AvatarFallback></Avatar>
                                                <p className="font-medium text-sm">{member.displayName}</p>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Select value={member.role} onValueChange={(v: any) => updateMember(index, { ...member, role: v })}>
                                                <SelectTrigger className="w-[120px] h-8 text-xs capitalize"><SelectValue /></SelectTrigger>
                                                <SelectContent>{generalTaskRoles.map(role => (<SelectItem key={role} value={role} className="capitalize text-xs">{role}</SelectItem>))}</SelectContent>
                                            </Select>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button type="button" variant="ghost" size="icon" onClick={() => removeMember(index)} disabled={member.uid === profile?.uid} className="text-destructive h-8 w-8"><Trash2 className="h-4 w-4" /></Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <div className="flex justify-end pt-4">
                    <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Create Task
                    </Button>
                </div>
            </form>
        </Form>
    </div>
  );
}
