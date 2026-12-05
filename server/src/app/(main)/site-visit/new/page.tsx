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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown, MapPin, Trash2, UserPlus, Loader2, Users, Compass } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteVisitStatus, UserProfile, SiteVisitRole } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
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
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="New Site Visit"
        subtitle="Schedule an upcoming site visit, pin coordinates, and assign field staff."
        badge="New Visit"
        icon={<MapPin className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.back()}
            className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Compact Configuration Card */}
            <Card className="lg:col-span-8 rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-gray-900">Site Visit Configuration</CardTitle>
                    <CardDescription className="text-xs text-gray-500">Fill in the details for the upcoming site visit.</CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2 lg:col-span-1">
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
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                                <span className="truncate">{field.value ? clients?.find(c => c.id === field.value)?.name : "Select a client"}</span>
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
                                <span className="truncate">{field.value ? clientProjects.find(p => p.id === field.value)?.name : "Select a project"}</span>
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
                </div>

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
                        <Button variant="outline" type="button" onClick={handlePinLocation} size="icon" title="Pin Current Location" className="h-9 w-9 rounded-lg border-gray-200 shrink-0 text-gray-600 hover:text-[#52ab76] hover:bg-emerald-50 transition-colors">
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

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-gray-700">Visit Notes</FormLabel>
                      <FormControl>
                        <Textarea rows={3} placeholder="Enter site visit details, instructions, or findings..." {...field} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400 resize-y" />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />

                {/* Form Actions */}
                <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 pt-4">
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

            {/* Right: Compact Assign Members Card */}
            <Card className="lg:col-span-4 rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 flex flex-row items-center justify-between space-y-0">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <Users className="h-4 w-4" />
                  </div>
                  <CardTitle className="text-sm font-bold text-gray-900">Assign Members</CardTitle>
                </div>
                <Badge variant="secondary" className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60 text-[11px] font-bold px-2 py-0.5">
                  {memberFields.length}
                </Badge>
              </CardHeader>

              <CardContent className="p-4 space-y-3.5">
                <div className="space-y-2 p-2.5 rounded-lg border border-gray-100 bg-[#fafcfb]">
                  <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className={cn("w-full h-8 text-xs rounded-lg border-gray-200 bg-white justify-between hover:bg-gray-50 focus:ring-emerald-500", !newMemberId && "text-gray-400")} disabled={isUsersLoading}>
                        <span className="truncate">{newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName : "Select staff member..."}</span>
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

                  <div className="flex items-center gap-2">
                    <Select value={newMemberRole} onValueChange={(v: any) => setNewMemberRole(v)}>
                      <SelectTrigger className="flex-1 h-8 text-xs rounded-lg border-gray-200 bg-white capitalize">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {siteVisitRoles.map(role => (
                          <SelectItem key={role} value={role} className="text-xs capitalize">{role}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Button type="button" onClick={handleAddMember} disabled={!newMemberId} className="h-8 px-3 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white transition-colors gap-1 shrink-0">
                      <UserPlus className="h-3.5 w-3.5" /> Add
                    </Button>
                  </div>
                </div>

                {form.formState.errors.members?.message && (
                  <p className="text-[11px] font-medium text-destructive">{form.formState.errors.members.message}</p>
                )}

                <div className="space-y-2">
                  {memberFields.length === 0 ? (
                    <div className="text-center py-6 px-3 rounded-lg border border-dashed border-gray-200 text-xs text-gray-400">
                      No team members assigned yet.
                    </div>
                  ) : (
                    memberFields.map((member, index) => {
                      const userProfile = allUsers?.find(u => u.uid === member.uid);
                      return (
                        <div key={member.id} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-gray-100 bg-white hover:bg-gray-50/60 transition-colors">
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar className="h-7 w-7 text-[10px] bg-emerald-100 text-[#2e5b3e] shrink-0">
                              <AvatarImage src={userProfile?.photoURL || undefined} alt={member.displayName} />
                              <AvatarFallback>{member.displayName?.charAt(0)?.toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <span className="font-medium text-xs text-gray-800 truncate">{member.displayName}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Select value={member.role} onValueChange={(v: any) => updateMember(index, { ...member, role: v })}>
                              <SelectTrigger className="w-[86px] h-7 text-[11px] rounded-md border-gray-200 bg-white capitalize px-2">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {siteVisitRoles.map(r => (
                                  <SelectItem key={r} value={r} className="text-xs capitalize">{r}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeMember(index)}
                              disabled={member.uid === profile?.uid}
                              className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </form>
      </Form>
    </div>
  );
}
