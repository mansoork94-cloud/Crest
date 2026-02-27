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
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PlusCircle, Check, ChevronsUpDown, MapPin, X, Calendar, ArrowLeft, Trash2, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, MeetingStatus, UserProfile, MeetingMember, MeetingType, MeetingRole } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

const meetingSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().optional(),
  projectId: z.string().optional(),
  concernPerson: z.string().optional(),
  contactNumber: z.string().optional(),
  dateTime: z.string().min(1, { message: 'Please select a date and time.' }),
  notes: z.string().optional(),
  minutes: z.string().optional(),
  status: z.enum(['attended', 'unattended', 'postponed']),
  meetingType: z.enum(['Online', 'Offline']).optional(),
  meetingLink: z.string().url().optional().or(z.literal('')),
  mapLocation: z.string().url().optional().or(z.literal('')),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  members: z.array(z.object({
    uid: z.string(),
    displayName: z.string(),
    role: z.enum(['owner', 'editor', 'viewer']),
  })).min(1, 'Please assign at least one user.'),
  rescheduledDateTime: z.string().optional(),
}).refine(data => {
    if (data.status === 'postponed') {
        return !!data.rescheduledDateTime;
    }
    return true;
}, {
    message: 'Rescheduled date and time are required when status is Postponed.',
    path: ['rescheduledDateTime'],
});

const meetingStatusOptions = [
  { value: 'attended', label: 'Attended' },
  { value: 'unattended', label: 'Unattended' },
  { value: 'postponed', label: 'Postponed' },
];
const meetingTypes: MeetingType[] = ['Online', 'Offline'];
const meetingRoles: MeetingRole[] = ['owner', 'editor', 'viewer'];

export default function NewMeetingPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [openUserPopover, setOpenUserPopover] = useState(false);
  
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<MeetingRole>('viewer');

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const canCreate = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'staff', 'sales'].includes(profile.role);
  }, [profile]);
  
  useEffect(() => {
    if (!isAuthLoading && profile && !canCreate) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create meetings.',
      });
      router.push('/meeting');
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

  const form = useForm<z.infer<typeof meetingSchema>>({
    resolver: zodResolver(meetingSchema),
    defaultValues: {
      title: '',
      clientId: '',
      projectId: '',
      concernPerson: '',
      contactNumber: '',
      dateTime: '',
      notes: '',
      minutes: '',
      status: 'unattended',
      meetingType: 'Offline',
      meetingLink: '',
      mapLocation: '',
      members: [],
      rescheduledDateTime: '',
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
  const meetingType = form.watch('meetingType');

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

  const latitude = form.watch('latitude');
  const longitude = form.watch('longitude');

  function onSubmit(values: z.infer<typeof meetingSchema>) {
    if (!firestore || !allUsers || !profile) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;
    
    const meetingsCollectionRef = collection(firestore, 'meetings');
    
    const [date, time] = values.dateTime.split('T');
    const [rescheduledDate, rescheduledTime] = values.rescheduledDateTime ? values.rescheduledDateTime.split('T') : ['', ''];

    const newMeetingData = {
      title: values.title,
      clientId: values.clientId || '',
      clientName: selectedClient?.name || '',
      concernPerson: values.concernPerson || '',
      contactNumber: values.contactNumber || '',
      projectId: values.projectId || '',
      projectName: selectedProject?.name || '',
      date: date,
      time: time,
      notes: values.notes,
      minutes: values.minutes,
      createdAt: new Date().toISOString(),
      status: values.status,
      meetingType: values.meetingType,
      meetingLink: values.meetingType === 'Online' ? (values.meetingLink || '') : '',
      mapLocation: values.meetingType === 'Offline' ? (values.mapLocation || '') : '',
      latitude: values.latitude || null,
      longitude: values.longitude || null,
      members: values.members,
      memberUids: values.members.map(m => m.uid),
      rescheduledDate,
      rescheduledTime,
    };
    
    addDocumentNonBlocking(meetingsCollectionRef, newMeetingData);
    
    toast({
      title: 'Meeting Created',
      description: `A new meeting has been created.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/meeting');
  }

  const isLoading = isClientsLoading || isAuthLoading || isUsersLoading || isProjectsLoading;

  if (isLoading || (profile && !['admin', 'manager', 'staff', 'sales'].includes(profile.role))) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/meeting">
                <ArrowLeft />
                Back to Meetings
            </Link>
        </Button>
        
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                    <CardHeader>
                        <div className="flex justify-between items-start">
                            <div>
                                <CardTitle className="font-headline text-2xl">New Meeting</CardTitle>
                                <CardDescription>Fill in the details to create a new meeting.</CardDescription>
                            </div>
                            <FormField
                                control={form.control}
                                name="meetingType"
                                render={({ field }) => (
                                <FormItem className="space-y-1">
                                    <FormLabel className="text-xs uppercase font-bold text-muted-foreground text-right block">Meeting Type</FormLabel>
                                    <FormControl>
                                        <RadioGroup
                                            onValueChange={field.onChange}
                                            value={field.value}
                                            className="flex items-center space-x-4 h-9"
                                        >
                                            {meetingTypes.map((type) => (
                                                <FormItem key={type} className="flex items-center space-x-2 space-y-0">
                                                    <FormControl>
                                                        <RadioGroupItem value={type} />
                                                    </FormControl>
                                                    <FormLabel className="font-normal">{type}</FormLabel>
                                                </FormItem>
                                            ))}
                                        </RadioGroup>
                                    </FormControl>
                                </FormItem>
                                )}
                            />
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {/* Row 1: Title and Client */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Title</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g. Project Kick-off Meeting" {...field} />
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
                        </div>
                        
                        {/* Row 2: Project, Met Person, Contact */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                            <FormField
                                control={form.control}
                                name="projectId"
                                render={({ field }) => (
                                <FormItem>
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
                            <FormField
                                control={form.control}
                                name="concernPerson"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Met Person (Optional)</FormLabel>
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
                        </div>

                        {/* Row 3: Date & Time, Link/Location, Status, Rescheduled */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-start">
                            <FormField
                                control={form.control}
                                name="dateTime"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Date &amp; Time</FormLabel>
                                    <FormControl>
                                        <Input type="datetime-local" className="h-10" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name={meetingType === 'Online' ? 'meetingLink' : 'mapLocation'}
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{meetingType === 'Online' ? 'Meeting Link' : 'Map Location URL (Optional)'}</FormLabel>
                                    <div className="flex items-center gap-2">
                                        <FormControl>
                                            <Input 
                                                className="h-10"
                                                placeholder={meetingType === 'Online' ? "https://meet.google.com/..." : "https://maps.google.com/..."} 
                                                {...field} 
                                                value={field.value ?? ''} 
                                            />
                                        </FormControl>
                                        {meetingType === 'Offline' && (
                                            <Button variant="outline" type="button" onClick={handlePinLocation} size="icon" className="h-10 w-10 flex-shrink-0">
                                                <MapPin className="h-4 w-4" />
                                            </Button>
                                        )}
                                    </div>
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
                                                        ? meetingStatusOptions.find(option => option.value === field.value)?.label
                                                        : "Select a status"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {meetingStatusOptions.map(option => (
                                                            <CommandItem
                                                                key={option.label}
                                                                onSelect={() => {
                                                                    form.setValue("status", option.value as MeetingStatus)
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
                                name="rescheduledDateTime"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Rescheduled Date &amp; Time</FormLabel>
                                    <FormControl>
                                        <Input type="datetime-local" className="h-10" {...field} disabled={status !== 'postponed'} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        {/* Row 4: Notes and Minutes */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                            <FormField
                                control={form.control}
                                name="notes"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Planning &amp; Internal Notes (Optional)</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Internal notes..." {...field} value={field.value ?? ''} rows={6} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="minutes"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Minutes of Meeting</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Document discussions..." {...field} value={field.value ?? ''} rows={6} />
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
                        <CardTitle className="text-xl font-bold">Assign Members (Internal Staff)</CardTitle>
                        <CardDescription>Manage who has primary access to this meeting.</CardDescription>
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
                            <Select value={newMemberRole} onValueChange={(value: MeetingRole) => setNewMemberRole(value)}>
                                <SelectTrigger className="w-[120px]">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {meetingRoles.map(role => (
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
                                                onValueChange={(value: MeetingRole) => updateMember(index, { ...member, role: value })}
                                            >
                                                <SelectTrigger className="w-[120px]">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {meetingRoles.map(role => (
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
                                            No staff members assigned yet.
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
                        {form.formState.isSubmitting ? 'Creating...' : 'Create Meeting'}
                    </Button>
                </div>
            </form>
        </Form>
    </div>
  );
}
