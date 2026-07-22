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
import { ArrowLeft, Check, ChevronsUpDown, Trash2, UserPlus, Calendar, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, InspectionStatus, AMCType, AMC, InspectionRole, Client, InspectionResult } from '@/lib/types';
import { useMemo, useState, useEffect } from 'react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Badge } from '@/components/ui/badge';

const inspectionSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  date: z.string().min(1, 'Date is required.'),
  clientId: z.string().min(1, 'Client is required.'),
  members: z.array(z.object({
    uid: z.string(),
    displayName: z.string(),
    role: z.enum(['owner', 'editor', 'viewer']),
  })).min(1, 'Please assign at least one member.'),
  status: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled']),
  result: z.enum(['Complied', 'Failed']).optional(),
  inspectionType: z.enum(['ADMCC', 'non ADMCC']).optional(),
  admccInspectorName: z.string().optional(),
  admccInspectorMobile: z.string().optional(),
  siteId: z.string().optional(),
  mccId: z.string().optional(),
  summary: z.string().optional(),
}).refine((data) => {
  if (data.status === 'Completed' && !data.result) {
    return false;
  }
  return true;
}, {
  message: "Result is required when status is Completed.",
  path: ["result"],
});

const inspectionStatuses: InspectionStatus[] = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
const inspectionResults: InspectionResult[] = ['Complied', 'Failed'];
const inspectionTypes: AMCType[] = ['ADMCC', 'non ADMCC'];
const inspectionRoles: InspectionRole[] = ['owner', 'editor', 'viewer'];

const statusOptions = inspectionStatuses.map(status => ({
  value: status,
  label: status.charAt(0).toUpperCase() + status.slice(1)
}));

const statusStyles: Record<string, string> = {
    Scheduled: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Completed: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};

export default function NewInspectionPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  
  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);
  
  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);
  
  const [openAmcPopover, setOpenAmcPopover] = useState(false);
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openMccIdPopover, setOpenMccIdPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [openUserPopover, setOpenUserPopover] = useState(false);
  
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<InspectionRole>('viewer');

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const canCreate = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'project staff', 'office-staff'].includes(profile.role);
  }, [profile]);
  
  const staffUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && user.role === 'project staff'
  ), [allUsers]);

  const form = useForm<z.infer<typeof inspectionSchema>>({
    resolver: zodResolver(inspectionSchema),
    defaultValues: {
      title: '',
      clientId: '',
      date: new Date().toISOString().split('T')[0],
      members: [],
      status: 'Scheduled',
      inspectionType: 'ADMCC',
      admccInspectorName: '',
      admccInspectorMobile: '',
      siteId: '',
      mccId: '',
      summary: '',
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

  useEffect(() => {
    if (!isAuthLoading && !canCreate) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create inspections.',
      });
      router.push('/inspection');
    }
  }, [profile, isAuthLoading, canCreate, router, toast]);

  const inspectionType = form.watch('inspectionType');
  const selectedMccId = form.watch('mccId');
  const selectedSiteId = form.watch('siteId');
  const status = form.watch('status');
  
  const mccIdOptions = useMemo(() => {
    if (!amcs) return [];
    const ids = amcs
        .filter(amc => amc.amcType === 'ADMCC' && amc.mccId)
        .map(amc => amc.mccId!);
    return [...new Set(ids)];
  }, [amcs]);

  useEffect(() => {
    if (inspectionType !== 'ADMCC') {
        form.setValue('siteId', '');
        form.setValue('mccId', '');
    }
  }, [inspectionType, form]);

  useEffect(() => {
    if (inspectionType === 'ADMCC' && selectedMccId) {
        const amc = amcs?.find(a => a.mccId === selectedMccId);
        if(amc && amc.id !== form.getValues('siteId')) {
          form.setValue('title', amc.name);
          form.setValue('siteId', amc.id);
          form.setValue('clientId', amc.clientId);
        }
    }
  }, [selectedMccId, inspectionType, amcs, form]);

  useEffect(() => {
    if (inspectionType === 'ADMCC' && selectedSiteId) {
        const amc = amcs?.find(a => a.id === selectedSiteId);
        if (amc) {
            if (amc.mccId !== form.getValues('mccId')) {
                form.setValue('mccId', amc.mccId || '');
            }
            form.setValue('clientId', amc.clientId);
        }
    }
  }, [selectedSiteId, inspectionType, amcs, form]);

  const potentialNewMembers = useMemo(() => {
    const currentMemberUids = new Set(memberFields.map(m => m.uid));
    return staffUsers.filter(user => !currentMemberUids.has(user.uid));
  }, [staffUsers, memberFields]);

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

  useLeavePrompt(form.formState.isDirty);

  function onSubmit(values: z.infer<typeof inspectionSchema>) {
    if (!firestore || !profile) return;
    
    const newInspectionData = {
      title: values.title,
      clientId: values.clientId,
      date: values.date,
      status: values.status,
      result: values.status === 'Completed' ? values.result : null,
      inspectionType: values.inspectionType,
      admccInspectorName: values.admccInspectorName || '',
      admccInspectorMobile: values.admccInspectorMobile || '',
      siteId: values.siteId || values.title,
      siteName: values.title,
      mccId: values.mccId,
      inspectors: values.members,
      inspectorUids: values.members.map(m => m.uid),
      items: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      summary: values.summary || '',
      createdByUid: profile.uid,
      createdByName: profile.displayName || profile.email,
    };
    
    addDocumentNonBlocking(collection(firestore, 'inspections'), newInspectionData);
    
    toast({
      title: 'Inspection Created',
      description: 'A new inspection has been successfully created.',
    });
    form.reset({}, { keepValues: true });
    router.push('/inspection');
  }

  const isLoading = isAuthLoading || isUsersLoading || isAmcsLoading || isClientsLoading;

  if (isLoading || (profile && !['admin', 'manager', 'office-staff'].includes(profile.role) && profile.role !== 'project staff')) {
    return <Skeleton className="h-screen w-full" />;
  }

  return (
    <>
      <Button variant="ghost" onClick={() => router.back()} className="mb-6">
          <ArrowLeft />
          Back
      </Button>
      <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                    <CardHeader>
                        <div className="flex justify-between items-center">
                            <div>
                                <div className="flex items-center gap-3">
                                    <CardTitle className="font-headline text-2xl">New Inspection</CardTitle>
                                    <Badge className={cn("capitalize", statusStyles[status])}>{status}</Badge>
                                </div>
                                <CardDescription className="mt-1">
                                    Fill out the form to create a new inspection.
                                </CardDescription>
                            </div>
                             <FormField
                                control={form.control}
                                name="inspectionType"
                                render={({ field }) => (
                                <FormItem>
                                    <FormControl>
                                        <RadioGroup
                                            onValueChange={field.onChange}
                                            value={field.value}
                                            className="flex items-center space-x-4"
                                        >
                                            {inspectionTypes.map((type) => (
                                                <FormItem key={type} className="flex items-center space-x-2 space-y-0">
                                                    <FormControl>
                                                        <RadioGroupItem value={type} />
                                                    </FormControl>
                                                    <FormLabel className="font-normal">
                                                        {type}
                                                    </FormLabel>
                                                </FormItem>
                                            ))}
                                        </RadioGroup>
                                    </FormControl>
                                </FormItem>
                                )}
                            />
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
                             <FormField
                                control={form.control}
                                name="clientId"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Client Organization</FormLabel>
                                    <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                    disabled={inspectionType === 'ADMCC'}
                                                >
                                                    {field.value
                                                        ? clients?.find(c => c.id === field.value)?.name
                                                        : "Select a client"}
                                                    <Check className={cn("ml-2 h-4 w-4 shrink-0 opacity-50")} />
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
                                                                    form.setValue("clientId", client.id === field.value ? "" : client.id)
                                                                    setOpenClientPopover(false)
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
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Inspection Site / Title</FormLabel>
                                    {inspectionType === 'ADMCC' ? (
                                        <Popover open={openAmcPopover} onOpenChange={setOpenAmcPopover}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button
                                                        variant="outline"
                                                        role="combobox"
                                                        className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                    >
                                                        {field.value
                                                            ? amcs?.find(amc => amc.id === form.getValues('siteId'))?.name
                                                            : "Select an ADMCC contract"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command>
                                                    <CommandInput placeholder="Search contracts..." />
                                                    <CommandList>
                                                        <CommandEmpty>No client found.</CommandEmpty>
                                                        <CommandGroup>
                                                            {amcs?.filter(amc => amc.amcType === 'ADMCC').map(amc => (
                                                                <CommandItem
                                                                    value={amc.name}
                                                                    key={amc.id}
                                                                    onSelect={() => {
                                                                        form.setValue("title", amc.name)
                                                                        form.setValue("siteId", amc.id)
                                                                        form.setValue("clientId", amc.clientId)
                                                                        setOpenAmcPopover(false)
                                                                    }}
                                                                >
                                                                    <Check className={cn("mr-2 h-4 w-4", amc.id === form.getValues('siteId') ? "opacity-100" : "opacity-0")} />
                                                                    {amc.name}
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                    ) : (
                                        <FormControl>
                                            <Input placeholder="e.g., Quarterly Site Check" {...field} className="h-10" />
                                        </FormControl>
                                    )}
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                       <div className={cn("grid grid-cols-1 gap-4 items-end", inspectionType === 'ADMCC' ? "md:grid-cols-2" : "md:grid-cols-1")}>
                            {inspectionType === 'ADMCC' && (
                                <FormField
                                    control={form.control}
                                    name="mccId"
                                    render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Entity No</FormLabel>
                                        <Popover open={openMccIdPopover} onOpenChange={setOpenMccIdPopover}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}>
                                                        {field.value || "Select Entity No"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command>
                                                    <CommandInput placeholder="Search Entity No..." />
                                                    <CommandList>
                                                        <CommandEmpty>No Entity No found.</CommandEmpty>
                                                        <CommandGroup>
                                                            {mccIdOptions.map(id => (
                                                                <CommandItem value={id} key={id} onSelect={() => {
                                                                        form.setValue("mccId", id === field.value ? "" : id)
                                                                        setOpenMccIdPopover(false)
                                                                    }}>
                                                                    <Check className={cn("mr-2 h-4 w-4", id === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {id}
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
                            <FormField
                                control={form.control}
                                name="date"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Inspection Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" {...field} className="h-10" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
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
                                                        ? statusOptions.find((option) => option.value === field.value)?.label
                                                        : "Select a status"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {statusOptions.map((option) => (
                                                            <CommandItem
                                                                key={option.value}
                                                                onSelect={() => {
                                                                    form.setValue("status", option.value as InspectionStatus)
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
                            {status === 'Completed' && (
                                <FormField
                                    control={form.control}
                                    name="result"
                                    render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Inspection Result</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger className="h-10">
                                                    <SelectValue placeholder="Select outcome..." />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {inspectionResults.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                            <FormField
                                control={form.control}
                                name="admccInspectorName"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Inspector Name (Optional)</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Inspector's Name" {...field} className="h-10" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="admccInspectorMobile"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Mobile Number (Optional)</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Inspector's Mobile" {...field} className="h-10" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Inspection Summary</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <FormField
                            control={form.control}
                            name="summary"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Overall Summary & Recommendations</FormLabel>
                                <FormControl>
                                    <Textarea {...field} rows={5} placeholder="Provide a summary of the visit and any recommendations..." />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </CardContent>
                </Card>

                {isManagerOrAdmin && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-xl font-bold">Assign Members</CardTitle>
                        <CardDescription>Manage who has primary access to this inspection.</CardDescription>
                    </CardHeader>
                    <CardContent>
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
                            <Select value={newMemberRole} onValueChange={(value: InspectionRole) => setNewMemberRole(value)}>
                                <SelectTrigger className="w-[120px]">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {inspectionRoles.map(role => (
                                        <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Button type="button" onClick={handleAddMember} disabled={!newMemberId}>
                                <UserPlus className="h-4 w-4" /> Add Member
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
                                                onValueChange={(value: InspectionRole) => updateMember(index, { ...member, role: value })}
                                            >
                                                <SelectTrigger className="w-[120px]">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {inspectionRoles.map(role => (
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
                                                <Trash2 className="h-4 w-4" />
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

                <CardFooter className="justify-end px-0">
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {form.formState.isSubmitting ? 'Creating...' : 'Create Inspection'}
                    </Button>
                </CardFooter>
            </form>
        </Form>
    </>
  );
}
