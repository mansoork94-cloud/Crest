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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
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

  const canCreate = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'project staff', 'office-staff'].includes(profile.role);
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

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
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

  const handlePinLocation = () => {
    if (!navigator.geolocation) {
        toast({ variant: 'destructive', title: 'Geolocation not supported' });
        return;
    }
    navigator.geolocation.getCurrentPosition(
        (position) => {
            form.setValue('latitude', position.coords.latitude);
            form.setValue('longitude', position.coords.longitude);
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

  const latitude = form.watch('latitude');
  const longitude = form.watch('longitude');

  async function onSubmit(values: z.infer<typeof siteVisitSchema>) {
    if (!firestore || !allUsers || !profile) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = projects.find(p => p.id === values.projectId);
    
    await new Promise(resolve => setTimeout(resolve, 800));

    const newSiteVisitData = {
      ...values,
      clientName: selectedClient?.name || '',
      projectName: selectedProject?.name || '',
      createdAt: new Date().toISOString(),
      memberUids: values.members.map(m => m.uid),
    };
    
    addDocumentNonBlocking(collection(firestore, 'site-visits'), newSiteVisitData);
    
    toast({
      title: 'Site Visit Created',
      description: `A new site visit has been created.`,
    });
    form.reset();
    router.push('/site-visit');
  }

  const isLoading = isClientsLoading || isAuthLoading || isUsersLoading || isProjectsLoading;

  if (isLoading || !canCreate) {
    return (
      <div className="p-8 space-y-6">
        <Button variant="ghost" onClick={() => router.back()} className="mb-6">
            <ArrowLeft />
            Back
        </Button>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
        <Button variant="ghost" onClick={() => router.back()} className="mb-6">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
        </Button>
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
                <Card>
                    <CardHeader>
                        <CardTitle className="font-headline text-2xl">New Site Visit</CardTitle>
                        <CardDescription>Fill in the details for the upcoming site visit.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-8">
                        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                            <div className="lg:col-span-3 space-y-6">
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
                                                                {field.value ? clients?.find(c => c.id === field.value)?.name : "Select a client"}
                                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                            </Button>
                                                        </FormControl>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                        <Command><CommandInput placeholder="Search..." /><CommandList><CommandEmpty>No records.</CommandEmpty><CommandGroup>
                                                                {clients?.map(c => (
                                                                    <CommandItem key={c.id} value={c.name} onSelect={() => { form.setValue("clientId", c.id === field.value ? "" : c.id); setOpenClientPopover(false); }}>
                                                                        <Check className={cn("mr-2 h-4 w-4", c.id === field.value ? "opacity-100" : "opacity-0")} />{c.name}
                                                                    </CommandItem>
                                                                ))}
                                                        </CommandGroup></CommandList></Command>
                                                    </PopoverContent>
                                                </Popover>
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
                                                        <Button variant="outline" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")} disabled={!selectedClientId}>
                                                            {field.value ? clientProjects.find(p => p.id === field.value)?.name : "Select a project"}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                    <Command><CommandInput placeholder="Search..." /><CommandList><CommandEmpty>No projects.</CommandEmpty><CommandGroup>
                                                        {clientProjects.map(p => (
                                                            <CommandItem key={p.id} value={p.name} onSelect={() => { form.setValue("projectId", p.id === field.value ? "" : p.id); setOpenProjectPopover(false); }}>
                                                                <Check className={cn("mr-2 h-4 w-4", p.id === field.value ? "opacity-100" : "opacity-0")} />{p.name}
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
                                    <FormField control={form.control} name="mapLocation" render={({ field }) => (
                                        <FormItem className="flex flex-col"><FormLabel>Map Location URL (Optional)</FormLabel><div className="flex items-center gap-2"><FormControl><Input placeholder="https://..." {...field} className="h-10" /></FormControl><Button variant="outline" type="button" onClick={handlePinLocation} size="icon" className="h-10 w-10 shrink-0"><MapPin className="h-4 w-4" /></Button></div><FormMessage /></FormItem>
                                    )} />
                                    <FormField control={form.control} name="status" render={({ field }) => (
                                        <FormItem className="flex flex-col"><FormLabel>Status</FormLabel><Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}><PopoverTrigger asChild><FormControl><Button variant="outline" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}>{field.value ? statusOptions.find(o => o.value === field.value)?.label : "Select status"}<ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></FormControl></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command><CommandList><CommandGroup>{statusOptions.map(o => (<CommandItem key={o.value} onSelect={() => { form.setValue("status", o.value as any); setOpenStatusPopover(false); }}><Check className={cn("mr-2 h-4 w-4", o.value === field.value ? "opacity-100" : "opacity-0")} />{o.label}</CommandItem>))}</CommandGroup></CommandList></Command></PopoverContent></Popover><FormMessage /></FormItem>
                                    )} />
                                </div>
                            </div>
                            <div className="lg:col-span-2">
                                <FormField control={form.control} name="notes" render={({ field }) => (<FormItem className="h-full flex flex-col"><FormLabel>Visit Notes</FormLabel><FormControl className="flex-1"><Textarea placeholder="Note..." {...field} className="h-full min-h-[200px]" /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                        </div>

                        <div className="space-y-4 pt-4">
                            <Separator />
                            <CardTitle className="text-lg font-bold">Team Assignment</CardTitle>
                            <div className="flex gap-2 mb-4 p-4 border rounded-lg bg-muted/50">
                                <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                                    <PopoverTrigger asChild>
                                        <Button variant="outline" className={cn("flex-1 justify-between h-9", !newMemberId && "text-muted-foreground")} disabled={isUsersLoading}>
                                            {newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName : "Add staff..."}
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command><CommandInput placeholder="Search..." /><CommandList><CommandEmpty>No user.</CommandEmpty><CommandGroup>
                                            {potentialNewMembers.map(u => (
                                                <CommandItem key={u.uid} onSelect={() => { setNewMemberId(u.uid); setOpenUserPopover(false); }}>
                                                    <Check className={cn("mr-2 h-4 w-4", newMemberId === u.uid ? "opacity-100" : "opacity-0")} />{u.displayName || u.email}
                                                </CommandItem>
                                            ))}
                                        </CommandGroup></CommandList></Command>
                                    </PopoverContent>
                                </Popover>
                                <Select value={newMemberRole} onValueChange={(v: any) => setNewMemberRole(v)}>
                                    <SelectTrigger className="w-[120px] h-9"><SelectValue /></SelectTrigger>
                                    <SelectContent>{siteVisitRoles.map(role => (
                                        <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>
                                    ))}</SelectContent>
                                </Select>
                                <Button type="button" onClick={handleAddMember} disabled={!newMemberId} size="sm">
                                    <UserPlus className="h-4 w-4 mr-2" /> Add
                                </Button>
                            </div>
                            <Table>
                                <TableHeader><TableRow><TableHead>User</TableHead><TableHead>Role</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                                <TableBody>
                                    {memberFields.map((member, index) => (
                                        <TableRow key={member.id}>
                                            <TableCell><div className="flex items-center gap-2"><Avatar className="h-8 w-8"><AvatarFallback>{member.displayName?.charAt(0)}</AvatarFallback></Avatar><p className="font-medium">{member.displayName}</p></div></TableCell>
                                            <TableCell><Select value={member.role} onValueChange={(v: any) => updateMember(index, { ...member, role: v })}><SelectTrigger className="w-[120px] h-8 text-xs capitalize"><SelectValue /></SelectTrigger><SelectContent>{siteVisitRoles.map(r => (<SelectItem key={r} value={r} className="capitalize text-xs">{r}</SelectItem>))}</SelectContent></Select></TableCell>
                                            <TableCell className="text-right"><Button type="button" variant="ghost" size="icon" onClick={() => removeMember(index)} disabled={member.uid === profile?.uid} className="text-destructive"><Trash2 className="h-4 w-4" /></Button></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                    <CardFooter className="justify-end border-t pt-6"><Button type="submit" size="lg" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create Visit</Button></CardFooter>
                </Card>
            </form>
        </Form>
    </div>
  );
}
