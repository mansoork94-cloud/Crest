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
import { useProjects } from '@/context/projects-context';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  ArrowLeft, 
  PlusCircle, 
  Check, 
  ChevronsUpDown, 
  Clock, 
  Trash2, 
  UserPlus, 
  Loader2, 
  Wrench, 
  Building2, 
  Calendar 
} from 'lucide-react';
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
import { useState, useMemo, useEffect } from 'react';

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
    return ['admin', 'manager', 'project staff', 'office-staff'].includes(profile.role);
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
    user.status === 'active' && user.role === 'project staff'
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

  async function onSubmit(values: z.infer<typeof troubleshootingSchema>) {
    if (!firestore || !allUsers || !profile) return;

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

    const selectedClient = clients?.find(c => c.id === values.clientId);
    const selectedProject = projects.find(p => p.id === values.projectId);

    const activeUid = profile.uid || (profile as any).id;
    const creatorMember = {
      uid: activeUid,
      displayName: profile.displayName || profile.email,
      role: 'owner',
    };

    const finalMembers = values.members && values.members.length > 0 
      ? Array.from(new Map([creatorMember, ...values.members].map(m => [m.uid, m])).values())
      : [creatorMember];
    
    await addDocumentNonBlocking(collection(firestore, 'troubleshooting'), {
      ...values,
      members: finalMembers,
      memberUids: finalMembers.map(m => m.uid),
      clientId: values.clientId || '',
      clientName: selectedClient?.name || '',
      projectId: values.projectId || '',
      projectName: selectedProject?.name || '',
      createdAt: new Date().toISOString(),
      createdByUid: activeUid,
      createdByName: profile.displayName || profile.email,
    });
    
    toast({ title: 'Session Created' });
    form.reset({}, { keepValues: true });
    router.push('/troubleshooting');
  }

  const isLoading = isClientsLoading || isAuthLoading || isUsersLoading || isProjectsLoading;

  if (isLoading || !canCreate) {
    return (
      <div className="space-y-5 p-3 sm:p-5 max-w-4xl mx-auto">
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => router.back()} 
          className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Troubleshooting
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
          Back to Troubleshooting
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
                      <Wrench className="h-4.5 w-4.5" />
                    </div>
                    Create Troubleshooting Session
                  </CardTitle>
                  <CardDescription className="text-xs text-gray-500 mt-1">
                    Schedule technical support, track field issue details, and assign field technicians.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: Overview & Client Information */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Building2 className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">1. Session Overview & Client Details</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Issue Title *</FormLabel>
                        <FormControl>
                          <Input placeholder="Short summary of the issue" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" />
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
                                    ? clients?.find(c => c.id === field.value)?.name
                                    : "Select a client..."}
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                              <Command>
                                <CommandInput placeholder="Search client organization..." className="h-9 text-xs" />
                                <CommandList>
                                  <CommandEmpty className="py-2.5 text-center text-xs text-gray-500">No client found.</CommandEmpty>
                                  <CommandGroup>
                                    {clients?.map(client => (
                                      <CommandItem
                                        key={client.id}
                                        value={client.name}
                                        className="text-xs rounded-lg cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("clientId", client.id === field.value ? "" : client.id);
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
                    name="concernPerson"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Met Person (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. John Doe (Site Engineer)" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" />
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
                        <FormLabel className="text-xs font-semibold text-gray-700">Contact Number (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="+971 50 123 4567" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 2: Schedule & Support Details */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Calendar className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">2. Schedule & Support Configuration</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                                        form.setValue("projectId", p.id === field.value ? "" : p.id);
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

                  <FormField
                    control={form.control}
                    name="supportType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Support Type *</FormLabel>
                        <Popover open={openSupportTypePopover} onOpenChange={setOpenSupportTypePopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn(
                                  "w-full justify-between h-9 px-3 text-xs rounded-lg border-gray-200 font-normal",
                                  !field.value && "text-gray-400"
                                )}
                              >
                                {field.value ? supportTypeOptions.find(o => o.value === field.value)?.label : "Select support method..."}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                            <Command>
                              <CommandList>
                                <CommandGroup>
                                  {supportTypeOptions.map(o => (
                                    <CommandItem
                                      key={o.value}
                                      value={o.label}
                                      className="text-xs rounded-lg cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("supportType", o.value);
                                        setOpenSupportTypePopover(false);
                                      }}
                                    >
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", o.value === field.value ? "opacity-100" : "opacity-0")} />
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
                    name="sessionDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Session Date *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="date"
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
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Session Status *</FormLabel>
                        <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                className={cn(
                                  "w-full justify-between h-9 px-3 text-xs rounded-lg border-gray-200 font-normal",
                                  !field.value && "text-gray-400"
                                )}
                              >
                                {field.value ? troubleshootingStatusOptions.find(o => o.value === field.value)?.label : "Select status..."}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                            <Command>
                              <CommandList>
                                <CommandGroup>
                                  {troubleshootingStatusOptions.map(o => (
                                    <CommandItem
                                      key={o.value}
                                      value={o.label}
                                      className="text-xs rounded-lg cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("status", o.value as any);
                                        setOpenStatusPopover(false);
                                      }}
                                    >
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", o.value === field.value ? "opacity-100" : "opacity-0")} />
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
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Assistance Staff (Optional)</FormLabel>
                        <FormControl>
                          <MultiSelect
                            options={staffOptions}
                            selected={field.value || []}
                            onChange={field.onChange}
                            placeholder="Select assistant staff..."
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

              {/* Section 3: Timing & Field Notes */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Clock className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">3. On-Site Timing & Notes</h3>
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
                            className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" 
                            disabled={form.watch('status') === 'Pending' || form.watch('status') === 'Cancelled'} 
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
                            className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" 
                            disabled={form.watch('status') !== 'Resolved'} 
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="issueNotes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Issue Notes (Optional)</FormLabel>
                        <FormControl>
                          <Textarea placeholder="Describe the technical issue or client complaint..." {...field} rows={5} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" />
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
                        <FormLabel className="text-xs font-semibold text-gray-700">Resolution Summary (Optional)</FormLabel>
                        <FormControl>
                          <Textarea placeholder="Explain how the issue was resolved or current progress..." {...field} rows={5} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 4: Technicians & Members */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <UserPlus className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">4. Assigned Technical Staff *</h3>
                </div>

                <div className="p-4 rounded-xl border border-gray-100 bg-[#fafcfb] space-y-4">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className={cn("flex-1 justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal", !newMemberId && "text-gray-400")} disabled={isUsersLoading}>
                          {newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName || allUsers?.find(u => u.uid === newMemberId)?.email : "Select staff member to assign..."}
                          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                        <Command>
                          <CommandInput placeholder="Search staff members..." className="h-9 text-xs" />
                          <CommandList>
                            <CommandEmpty className="py-2 text-center text-xs text-gray-500">No staff member found.</CommandEmpty>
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
                        {troubleshootingRoles.map(r => (
                          <SelectItem key={r} value={r} className="capitalize text-xs rounded-lg">{r}</SelectItem>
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
                          <TableHead className="text-[11px] font-bold text-gray-600 uppercase tracking-wider h-8">Technician</TableHead>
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
                                  {troubleshootingRoles.map(r => (
                                    <SelectItem key={r} value={r} className="capitalize text-xs rounded-lg">{r}</SelectItem>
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
                              No technicians assigned yet. Select a staff member above.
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
                  {form.formState.isSubmitting ? 'Saving Progress...' : 'Create Session'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
