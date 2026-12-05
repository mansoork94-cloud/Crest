'use client';

import { useState, useMemo, useEffect } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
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
import { PlusCircle, Check, ChevronsUpDown, MapPin, X, Calendar, ArrowLeft, Trash2, UserPlus, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { SalesCompany, MeetingStatus, UserProfile, MeetingMember, MeetingType, MeetingRole } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import AddSalesCompanyDialog from '@/components/sales-companies/add-sales-company-dialog';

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
  const [showAddCompanyDialog, setShowAddCompanyDialog] = useState(false);
  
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

  const companiesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'salesCompanies');
  }, [firestore]);
  const { data: salesCompanies, isLoading: isCompaniesLoading } = useCollection<SalesCompany>(companiesCollection);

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
    user.status === 'active' && ['admin', 'manager', 'staff', 'sales'].includes(user.role) && user.role !== 'client'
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
        });
        return;
    }
    navigator.geolocation.getCurrentPosition(
        (position) => {
            const { latitude, longitude } = position.coords;
            form.setValue('latitude', latitude);
            form.setValue('longitude', longitude);
            toast({ title: 'Location Pinned' });
        },
        (error) => {
            toast({ variant: 'destructive', title: 'Location Error', description: error.message });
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

  async function onSubmit(values: z.infer<typeof meetingSchema>) {
    if (!firestore || !allUsers || !profile) return;

    const selectedCompany = values.clientId ? salesCompanies?.find(c => c.id === values.clientId) : null;
    const selectedProject = projects.find(p => p.id === values.projectId);
    
    const meetingsCollectionRef = collection(firestore, 'meetings');
    
    const [date, time] = values.dateTime.split('T');
    const [rescheduledDate, rescheduledTime] = values.rescheduledDateTime ? values.rescheduledDateTime.split('T') : ['', ''];


    const newMeetingData = {
      title: values.title,
      clientId: values.clientId || '',
      clientName: selectedCompany?.name || '',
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

  const isLoading = isCompaniesLoading || isAuthLoading || isUsersLoading || isProjectsLoading;

  if (isLoading || (profile && !['admin', 'manager', 'staff', 'sales'].includes(profile.role))) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
            title="New Meeting"
            subtitle="Schedule a sales or client engagement, record location/link, and assign internal staff."
            badge={meetingType || 'Meeting'}
            icon={<Calendar className="h-5 w-5" />}
            actions={
                <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                >
                    <Link href="/meeting">
                        <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                        Back to Meetings
                    </Link>
                </Button>
            }
        />
        
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <CardTitle className="text-base font-bold text-gray-900">Meeting Details</CardTitle>
                                <CardDescription className="text-xs text-gray-500">Fill in the details for a sales engagement.</CardDescription>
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
                        {/* Row 1: Title and Company */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Title</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g. Sales Discovery Session" {...field} />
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
                                    <FormLabel>Sales Company (Optional)</FormLabel>
                                    <div className="flex items-center gap-2">
                                        <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button
                                                        variant="outline"
                                                        role="combobox"
                                                        className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                                                    >
                                                        {field.value
                                                            ? salesCompanies?.find(c => c.id === field.value)?.name
                                                            : "Select a company"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command>
                                                    <CommandInput placeholder="Search companies..." />
                                                    <CommandList>
                                                        <CommandEmpty>No company found.</CommandEmpty>
                                                        <CommandGroup>
                                                                {salesCompanies?.map(company => (
                                                                    <CommandItem
                                                                        value={company.name}
                                                                        key={company.id}
                                                                        onSelect={() => {
                                                                            form.setValue("clientId", company.id === field.value ? "" : company.id)
                                                                            setOpenClientPopover(false)
                                                                        }}
                                                                    >
                                                                        <Check
                                                                            className={cn(
                                                                                "mr-2 h-4 w-4",
                                                                                company.id === field.value
                                                                                    ? "opacity-100"
                                                                                    : "opacity-0"
                                                                            )}
                                                                        />
                                                                        {company.name}
                                                                    </CommandItem>
                                                                ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                        <Button variant="outline" size="icon" onClick={() => setShowAddCompanyDialog(true)} type="button" className="h-10 w-10 flex-shrink-0">
                                            <PlusCircle className="h-4 w-4" />
                                        </Button>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                        
                        {/* Row 2: Met Person, Contact, Date & Time */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                            <FormField
                                control={form.control}
                                name="concernPerson"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Met Person (Optional)</FormLabel>
                                    <FormControl>
                                    <Input placeholder="John Doe" {...field} />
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
                                    <Input placeholder="+971..." {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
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
                        </div>

                        {/* Row 3: Link/Location, Status, Rescheduled */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                            <FormField
                                control={form.control}
                                name={meetingType === 'Online' ? 'meetingLink' : 'mapLocation'}
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{meetingType === 'Online' ? 'Meeting Link' : 'Map Location (Optional)'}</FormLabel>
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
                                                    className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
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
                                                                key={option.value}
                                                                onSelect={() => {
                                                                    form.setValue("status", option.value as any)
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
                                    <FormLabel>Internal Planning Notes</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Specific discussion goals..." {...field} value={field.value ?? ''} rows={6} />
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
                                        <Textarea placeholder="Key takeaways..." {...field} value={field.value ?? ''} rows={6} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                    </CardContent>
                </Card>

                {isManagerOrAdmin && (
                <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
                        <CardTitle className="text-base font-bold text-gray-900">Assign Internal Staff</CardTitle>
                        <CardDescription className="text-xs text-gray-500">Select team members involved in this meeting.</CardDescription>
                    </CardHeader>
                    <CardContent className="p-5 sm:p-6">
                        <div className="flex gap-2 mb-4 p-4 border rounded-lg bg-muted/50">
                            <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        className={cn("flex-1 justify-between h-9 px-3 font-normal", !newMemberId && "text-muted-foreground")}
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
                                        <CommandInput placeholder="Search staff..." />
                                        <CommandList>
                                            <CommandEmpty>No one found.</CommandEmpty>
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
                                <SelectTrigger className="w-[120px] h-9">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {meetingRoles.map(role => (
                                        <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Button type="button" onClick={handleAddMember} disabled={!newMemberId} size="sm">
                                <UserPlus className="h-4 w-4 mr-2" /> Add Member
                            </Button>
                        </div>

                        <div className="rounded-lg border border-gray-200/80 overflow-hidden bg-white">
                        <Table>
                            <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                <TableRow className="hover:bg-transparent border-none">
                                    <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">User</TableHead>
                                    <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Role</TableHead>
                                    <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {memberFields.map((member, index) => (
                                    <TableRow key={member.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <Avatar className="h-8 w-8">
                                                    <AvatarFallback>
                                                        {member.displayName?.charAt(0) || '?'}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <div>
                                                    <p className="font-medium text-sm">{member.displayName || 'No Name'}</p>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Select
                                                value={member.role}
                                                onValueChange={(value: MeetingRole) => updateMember(index, { ...member, role: value })}
                                            >
                                                <SelectTrigger className="w-[120px] h-8 text-xs capitalize">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {meetingRoles.map(role => (
                                                        <SelectItem key={role} value={role} className="capitalize text-xs">{role}</SelectItem>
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
                                                className="text-destructive hover:text-destructive h-8 w-8"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        </div>
                    </CardContent>
                </Card>
                )}

                <div className="flex justify-end gap-3 pt-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => router.back()} className="h-9 rounded-lg text-xs font-semibold border-gray-200">
                        Cancel
                    </Button>
                    <Button type="submit" disabled={form.formState.isSubmitting} className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs">
                        {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                        Create Meeting
                    </Button>
                </div>
            </form>
        </Form>
        <AddSalesCompanyDialog 
            open={showAddCompanyDialog} 
            onOpenChange={setShowAddCompanyDialog} 
        />
    </div>
  );
}
