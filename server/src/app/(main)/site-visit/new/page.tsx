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
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown, MapPin, Trash2, UserPlus, Loader2, Calendar, FileText, Users, Compass } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteVisitStatus, UserProfile, SiteVisitRole } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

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
    

    const newSiteVisitData = {
      ...values,
      clientName: selectedClient?.name || '',
      projectName: selectedProject?.name || '',
      createdAt: new Date().toISOString(),
      memberUids: values.members.map(m => m.uid),
    };
    
    await addDocumentNonBlocking(collection(firestore, 'site-visits'), newSiteVisitData);
    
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
      <div className="max-w-4xl mx-auto p-3 sm:p-5 space-y-5">
        <Button variant="ghost" size="sm" onClick={() => router.back()} className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors mb-2">
            <ArrowLeft className="h-4 w-4" />
            Back
        </Button>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5 p-3 sm:p-5 pb-12">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => router.back()}
        className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors mb-2"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Button>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4 px-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg font-bold text-gray-900">New Site Visit</CardTitle>
                  <CardDescription className="text-xs text-gray-500">Fill in the details for the upcoming site visit.</CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: Overview */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">1</span>
                  Visit Overview
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Title</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Initial Site Survey" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="dateTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Date &amp; Time</FormLabel>
                        <FormControl>
                          <Input type="datetime-local" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Client (Optional)</FormLabel>
                        <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button variant="outline" role="combobox" className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500", !field.value && "text-gray-400")}>
                                {field.value ? clients?.find(c => c.id === field.value)?.name : "Select a client"}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                              <CommandInput placeholder="Search client..." className="h-8 text-xs" />
                              <CommandList>
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No client found.</CommandEmpty>
                                <CommandGroup>
                                  {clients?.map(c => (
                                    <CommandItem key={c.id} value={c.name} onSelect={() => { form.setValue("clientId", c.id === field.value ? "" : c.id); setOpenClientPopover(false); }} className="text-xs">
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", c.id === field.value ? "opacity-100" : "opacity-0")} />
                                      {c.name}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="projectId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Project (Optional)</FormLabel>
                        <Popover open={openProjectPopover} onOpenChange={setOpenProjectPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button variant="outline" role="combobox" className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500", !field.value && "text-gray-400")} disabled={!selectedClientId}>
                                {field.value ? clientProjects.find(p => p.id === field.value)?.name : "Select a project"}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                              <CommandInput placeholder="Search project..." className="h-8 text-xs" />
                              <CommandList>
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No projects found.</CommandEmpty>
                                <CommandGroup>
                                  {clientProjects.map(p => (
                                    <CommandItem key={p.id} value={p.name} onSelect={() => { form.setValue("projectId", p.id === field.value ? "" : p.id); setOpenProjectPopover(false); }} className="text-xs">
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", p.id === field.value ? "opacity-100" : "opacity-0")} />
                                      {p.name}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Status</FormLabel>
                        <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button variant="outline" role="combobox" className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500", !field.value && "text-gray-400")}>
                                {field.value ? statusOptions.find(o => o.value === field.value)?.label : "Select status"}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                              <CommandList>
                                <CommandGroup>
                                  {statusOptions.map(o => (
                                    <CommandItem key={o.value} onSelect={() => { form.setValue("status", o.value as any); setOpenStatusPopover(false); }} className="text-xs">
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", o.value === field.value ? "opacity-100" : "opacity-0")} />
                                      {o.label}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="mapLocation"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Map Location URL (Optional)</FormLabel>
                        <div className="flex items-center gap-2">
                          <FormControl>
                            <Input placeholder="https://maps.google.com/..." {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
                          </FormControl>
                          <Button variant="outline" type="button" onClick={handlePinLocation} size="icon" className="h-9 w-9 rounded-lg border-gray-200 shrink-0 text-gray-600 hover:text-[#52ab76] hover:bg-emerald-50 transition-colors">
                            <Compass className="h-4 w-4" />
                          </Button>
                        </div>
                        {latitude && longitude && (
                          <p className="text-[11px] text-emerald-700 font-medium mt-1">Pinned: {latitude.toFixed(4)}, {longitude.toFixed(4)}</p>
                        )}
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 2: Visit Notes */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">2</span>
                  Visit Notes
                </h3>

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <Textarea placeholder="Enter site visit details, instructions, or findings..." {...field} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400 min-h-[120px] resize-y" />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />
              </div>

              {/* Section 3: Team Assignment */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">3</span>
                  Team Assignment
                </h3>

                <div className="flex items-center gap-2 mb-4 p-3 rounded-lg border border-gray-100 bg-[#fafcfb]">
                  <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className={cn("flex-1 h-9 text-xs rounded-lg border-gray-200 bg-white justify-between hover:bg-gray-50 focus:ring-emerald-500", !newMemberId && "text-gray-400")} disabled={isUsersLoading}>
                        {newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName : "Select staff member..."}
                        <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                      <Command>
                        <CommandInput placeholder="Search user..." className="h-8 text-xs" />
                        <CommandList>
                          <CommandEmpty className="text-xs py-2 text-center text-gray-500">No user found.</CommandEmpty>
                          <CommandGroup>
                            {potentialNewMembers.map(u => (
                              <CommandItem key={u.uid} onSelect={() => { setNewMemberId(u.uid); setOpenUserPopover(false); }} className="text-xs">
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
                    <SelectTrigger className="w-[120px] h-9 text-xs rounded-lg border-gray-200 bg-white capitalize">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {siteVisitRoles.map(role => (
                        <SelectItem key={role} value={role} className="text-xs capitalize">{role}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button type="button" onClick={handleAddMember} disabled={!newMemberId} className="h-9 px-4 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white transition-colors gap-1.5 shrink-0">
                    <UserPlus className="h-3.5 w-3.5" /> Add Member
                  </Button>
                </div>

                <div className="rounded-lg border border-gray-200/80 overflow-hidden bg-white">
                  <Table>
                    <TableHeader className="bg-gray-50/80">
                      <TableRow className="border-b border-gray-200/80 hover:bg-transparent">
                        <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8">User</TableHead>
                        <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8">Role</TableHead>
                        <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8 text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {memberFields.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={3} className="text-center py-4 text-xs text-gray-400">
                            No team members assigned yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        memberFields.map((member, index) => (
                          <TableRow key={member.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/50">
                            <TableCell className="py-2">
                              <div className="flex items-center gap-2">
                                <Avatar className="h-7 w-7 text-[10px] bg-emerald-100 text-[#2e5b3e]">
                                  <AvatarFallback>{member.displayName?.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <span className="font-medium text-xs text-gray-800">{member.displayName}</span>
                              </div>
                            </TableCell>
                            <TableCell className="py-2">
                              <Select value={member.role} onValueChange={(v: any) => updateMember(index, { ...member, role: v })}>
                                <SelectTrigger className="w-[110px] h-7 text-xs rounded-md border-gray-200 bg-white capitalize">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {siteVisitRoles.map(r => (
                                    <SelectItem key={r} value={r} className="text-xs capitalize">{r}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell className="py-2 text-right">
                              <Button type="button" variant="ghost" size="icon" onClick={() => removeMember(index)} disabled={member.uid === profile?.uid} className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Form Actions */}
              <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-5 mt-6">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.back()}
                  className="h-9 px-4 text-xs font-medium rounded-lg border-gray-200 hover:bg-gray-50 text-gray-700 transition-all"
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  size="sm"
                  disabled={form.formState.isSubmitting}
                  className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all flex items-center gap-2"
                >
                  {form.formState.isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Create Visit
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
