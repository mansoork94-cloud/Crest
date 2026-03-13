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
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, MapPin, X, Trash2, UserPlus, Calendar, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteVisitStatus, UserProfile, SiteVisitMember, SiteVisitRole } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Separator } from '@/components/ui/separator';

const siteVisitSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().optional(),
  projectId: z.string().optional(),
  dateTime: z.string().min(1, { message: 'Please select a date and time.' }),
  notes: z.string().optional(),
  status: z.enum(['planned', 'completed', 'cancelled']),
  members: z.array(z.object({
    uid: z.string(),
    displayName: z.string(),
    role: z.enum(['owner', 'editor', 'viewer']),
  })).min(1, 'Please assign at least one user.'),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  mapLocation: z.string().url().optional().or(z.literal('')),
});

const siteVisitStatuses: SiteVisitStatus[] = ['planned', 'completed', 'cancelled'];
const siteVisitRoles: SiteVisitRole[] = ['owner', 'editor', 'viewer'];

const statusOptions = siteVisitStatuses.map(status => ({
  value: status,
  label: status.charAt(0).toUpperCase() + status.slice(1)
}));

export default function NewSiteVisitPage() {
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
  const [newMemberRole, setNewMemberRole] = useState<SiteVisitRole>('viewer');

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  const canCreate = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'staff'].includes(profile.role);
  }, [profile]);
  
  useEffect(() => {
    if (!isAuthLoading && profile && !canCreate) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create site visits.',
      });
      router.push('/site-visit');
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

  const form = useForm<z.infer<typeof siteVisitSchema>>({
    resolver: zodResolver(siteVisitSchema),
    defaultValues: {
      title: '',
      clientId: '',
      projectId: '',
      dateTime: '',
      notes: '',
      status: 'planned',
      members: [],
      latitude: undefined,
      longitude: undefined,
      mapLocation: '',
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

  async function onSubmit(values: z.infer<typeof siteVisitSchema>) {
    if (!firestore || !allUsers || !profile) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;
    
    const siteVisitsCollectionRef = collection(firestore, 'site-visits');
    
    const [date, time] = values.dateTime.split('T');
    
    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));

    const newSiteVisitData = {
      title: values.title,
      clientId: values.clientId || '',
      clientName: selectedClient?.name || '',
      projectId: values.projectId || '',
      projectName: selectedProject?.name || '',
      date: date,
      time: time,
      notes: values.notes,
      createdAt: new Date().toISOString(),
      status: values.status,
      members: values.members,
      memberUids: values.members.map(m => m.uid),
      latitude: values.latitude || null,
      longitude: values.longitude || null,
      mapLocation: values.mapLocation || '',
    };
    
    addDocumentNonBlocking(siteVisitsCollectionRef, newSiteVisitData);
    
    toast({
      title: 'Site Visit Created',
      description: `A new site visit has been created.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/site-visit');
  }

  const isLoading = isClientsLoading || isAuthLoading || isUsersLoading || isProjectsLoading;

  if (isLoading || (profile && profile.role !== 'admin' && profile.role !== 'manager' && profile.role !== 'staff')) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/site-visit">
                <ArrowLeft />
                Back to Site Visits
            </Link>
        </Button>
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/site-visit">
                <ArrowLeft />
                Back to Site Visits
            </Link>
        </Button>
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
                <Card>
                    <CardHeader>
                        <CardTitle className="font-headline text-2xl">New Site Visit</CardTitle>
                        <CardDescription>
                            Fill in the details for the upcoming site visit.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-8">
                        {/* Core Details and Notes Grid */}
                        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                            {/* Left Column: Details (3/5 width) */}
                            <div className="lg:col-span-3 space-y-6">
                                {/* Row 1: Title and Date & Time */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                                    <FormField
                                        control={form.control}
                                        name="title"
                                        render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel>Title</FormLabel>
                                            <FormControl>
                                                <Input placeholder="e.g. Initial Site Survey" {...field} className="h-10" />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="dateTime"
                                        render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel>Date &amp; Time</FormLabel>
                                            <FormControl>
                                                <Input type="datetime-local" {...field} className="h-10" />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                        )}
                                    />
                                </div>

                                {/* Row 2: Client and Project */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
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
                                                            <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}>
                                                                {field.value ? clients?.find(client => client.id === field.value)?.name : "Select a client"}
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
                                                                            <CommandItem value={client.name} key={client.id} onSelect={() => {
                                                                                form.setValue("clientId", client.id === field.value ? "" : client.id)
                                                                                setOpenClientPopover(false)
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
                                                {isManagerOrAdmin && (
                                                    <Button variant="outline" size="icon" asChild type="button" className="h-10 w-10 flex-shrink-0">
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

                                {/* Row 3: Map Location and Status */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                                    <FormField
                                        control={form.control}
                                        name="mapLocation"
                                        render={({ field }) => (
                                        <FormItem className="flex flex-col">
                                            <FormLabel>Map Location URL (Optional)</FormLabel>
                                            <div className="flex items-center gap-2">
                                                <Input placeholder="https://maps.google.com/..." {...field} value={field.value ?? ''} className="h-10" />
                                                <Button variant="outline" type="button" onClick={handlePinLocation} size="icon" className="h-10 w-10 flex-shrink-0">
                                                    <MapPin className="h-4 w-4" />
                                                </Button>
                                            </div>
                                                {latitude && longitude && (
                                                <div className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
                                                    <span>Pinned at: {latitude.toFixed(4)}, {longitude.toFixed(4)}</span>
                                                    <Button variant="ghost" size="icon" className="h-6 w-6" type="button" onClick={() => {
                                                        form.setValue('latitude', undefined);
                                                        form.setValue('longitude', undefined);
                                                    }}>
                                                        <X className="h-4 w-4"/>
                                                    </Button>
                                                </div>
                                            )}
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
                                                                            form.setValue("status", option.value as SiteVisitStatus)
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
                                </div>
                            </div>

                            {/* Right Column: Visit Notes (2/5 width) */}
                            <div className="lg:col-span-2">
                                <FormField
                                    control={form.control}
                                    name="notes"
                                    render={({ field }) => (
                                    <FormItem className="h-full flex flex-col">
                                        <FormLabel>Visit Notes</FormLabel>
                                        <FormControl className="flex-1">
                                            <Textarea 
                                                placeholder="Enter any specific instructions or observations for the site visit..." 
                                                {...field} 
                                                value={field.value ?? ''} 
                                                className="h-full min-h-[200px]"
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                        </div>

                        {/* Member Assignment Section (Admin/Manager only) */}
                        {isManagerOrAdmin && (
                            <div className="space-y-4 pt-4">
                                <Separator />
                                <CardTitle className="text-lg font-bold">Team Assignment</CardTitle>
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
                                    <Select value={newMemberRole} onValueChange={(value: SiteVisitRole) => setNewMemberRole(value)}>
                                        <SelectTrigger className="w-[120px]">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {siteVisitRoles.map(role => (
                                                <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <Button type="button" onClick={handleAddMember} disabled={!newMemberId} size="icon">
                                        <UserPlus className="h-4 w-4" />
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
                                                        <Avatar className="h-8 w-8">
                                                            <AvatarFallback>
                                                                {member.displayName?.charAt(0) || '?'}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        <p className="font-medium">{member.displayName || 'No Name'}</p>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Select
                                                        value={member.role}
                                                        onValueChange={(value: SiteVisitRole) => updateMember(index, { ...member, role: value })}
                                                    >
                                                        <SelectTrigger className="w-[120px]">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {siteVisitRoles.map(role => (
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
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </CardContent>
                    <CardFooter className="justify-end border-t pt-6">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {form.formState.isSubmitting ? 'Saving Progress...' : 'Create Site Visit'}
                        </Button>
                    </CardFooter>
                </Card>
            </form>
        </Form>
    </>
  );
}
