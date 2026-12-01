'use client';

import { useState, useEffect, useMemo } from 'react';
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
import { useFirestore, useCollection, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection, doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown, MapPin, X, Calendar, Loader2, Compass } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteVisit, SiteVisitStatus } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import SiteVisitMembers from '@/components/site-visits/site-visit-members';

const siteVisitSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().optional(),
  projectId: z.string().optional(),
  dateTime: z.string().min(1, { message: 'Please select a date and time.' }),
  notes: z.string().optional(),
  status: z.enum(['planned', 'completed', 'cancelled']),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  mapLocation: z.string().url().optional().or(z.literal('')),
});

const siteVisitStatuses: SiteVisitStatus[] = ['planned', 'completed', 'cancelled'];

const statusOptions = siteVisitStatuses.map(status => ({
  value: status,
  label: status.charAt(0).toUpperCase() + status.slice(1)
}));

export default function EditSiteVisitPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteVisitId: string }>();
  const siteVisitId = params.siteVisitId;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);

  const siteVisitRef = useMemoFirebase(() => {
    if (!firestore || !siteVisitId) return null;
    return doc(firestore, 'site-visits', siteVisitId);
  }, [firestore, siteVisitId]);
  const { data: siteVisit, isLoading: isSiteVisitLoading } = useDoc<SiteVisit>(siteVisitRef);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager' || profile.role === 'office-staff';
  }, [profile]);

  const currentUserRole = useMemo(() => {
    if (!siteVisit || !profile) return null;
    return siteVisit.members?.find(m => m.uid === profile.uid)?.role;
  }, [siteVisit, profile]);

  const isAssignedAssistant = useMemo(() => {
    if (!siteVisit || !profile) return false;
    return siteVisit.memberUids?.includes(profile.uid);
  }, [siteVisit, profile]);

  const canEditDetails = useMemo(() => {
    if (isManagerOrAdmin) return true;
    if (!currentUserRole) return false;
    return currentUserRole === 'owner' || currentUserRole === 'editor';
  }, [currentUserRole, isManagerOrAdmin]);

  const canAccessSession = useMemo(() => {
    return isManagerOrAdmin || canEditDetails || isAssignedAssistant;
  }, [isManagerOrAdmin, canEditDetails, isAssignedAssistant]);

  const isReadOnly = useMemo(() => {
    if (isManagerOrAdmin) return false;
    return isAssignedAssistant && !canEditDetails;
  }, [isManagerOrAdmin, isAssignedAssistant, canEditDetails]);

  const form = useForm<z.infer<typeof siteVisitSchema>>({
    resolver: zodResolver(siteVisitSchema),
    defaultValues: {
      title: '',
      clientId: '',
      projectId: '',
      dateTime: '',
      notes: '',
      status: 'planned',
      latitude: undefined,
      longitude: undefined,
      mapLocation: '',
    },
  });

  const selectedClientId = form.watch('clientId');

  const clientProjects = useMemo(() => {
      if (!selectedClientId || isProjectsLoading) return [];
      return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId, isProjectsLoading]);

  useEffect(() => {
    if (siteVisit) {
      form.reset({
        title: siteVisit.title || '',
        clientId: siteVisit.clientId || '',
        projectId: siteVisit.projectId || '',
        dateTime: siteVisit.date && siteVisit.time ? `${siteVisit.date}T${siteVisit.time}` : '',
        notes: siteVisit.notes || '',
        status: siteVisit.status || 'planned',
        latitude: siteVisit.latitude,
        longitude: siteVisit.longitude,
        mapLocation: siteVisit.mapLocation || '',
      });
    }
  }, [siteVisit, form]);

  useEffect(() => {
    if (selectedClientId && clientProjects.length > 0) {
      const currentProject = clientProjects.find(p => p.id === form.getValues('projectId'));
      if (!currentProject) {
        form.setValue('projectId', '');
      }
    } else {
      form.setValue('projectId', '');
    }
  }, [selectedClientId, clientProjects, form]);

  useLeavePrompt(form.formState.isDirty && !isReadOnly);

  useEffect(() => {
    if (!isSiteVisitLoading && !isAuthLoading && siteVisit && !canAccessSession) {
        toast({
            variant: 'destructive',
            title: 'Permission Denied',
            description: 'You do not have permission to access this site visit.',
        });
        router.push('/site-visit');
    }
  }, [isSiteVisitLoading, isAuthLoading, canAccessSession, router, toast, siteVisit]);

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
                description: 'Your current location has been attached to the site visit.',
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

  const latitude = form.watch('latitude');
  const longitude = form.watch('longitude');

  async function onSubmit(values: z.infer<typeof siteVisitSchema>) {
    if (!firestore || !siteVisit || !canEditDetails) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;
    
    const siteVisitDocRef = doc(firestore, 'site-visits', siteVisit.id);
    const [date, time] = values.dateTime.includes('T') ? values.dateTime.split('T') : [values.dateTime, ''];
    
    const updatedSiteVisitData = {
        title: values.title,
        clientId: values.clientId || '',
        clientName: selectedClient?.name || '',
        projectId: values.projectId || '',
        projectName: selectedProject?.name || '',
        date: date,
        time: time,
        notes: values.notes,
        status: values.status,
        latitude: values.latitude || null,
        longitude: values.longitude || null,
        mapLocation: values.mapLocation || '',
    };
    
    await updateDocumentNonBlocking(siteVisitDocRef, updatedSiteVisitData);
    toast({ title: 'Site Visit Updated' });
    router.push('/site-visit');
  }

  const isLoading = isClientsLoading || isSiteVisitLoading || isAuthLoading || isProjectsLoading;

  if (isLoading || !canAccessSession) {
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

  if (!siteVisit) {
    return <div className="p-8 text-center text-sm text-gray-500">Site Visit not found.</div>;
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
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg font-bold text-gray-900">Edit Site Visit</CardTitle>
                    <CardDescription className="text-xs text-gray-500">Update information and personnel for this visit.</CardDescription>
                  </div>
                </div>
                {siteVisit.createdAt && (
                  <div className="text-right text-[11px] text-gray-400 flex items-center gap-1.5 bg-gray-50 px-2.5 py-1 rounded-md border border-gray-100">
                    <Calendar className="h-3 w-3 text-gray-400" />
                    <span>Created: {new Date(siteVisit.createdAt).toLocaleDateString()}</span>
                  </div>
                )}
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
                          <Input placeholder="e.g. Initial Site Survey" {...field} disabled={isReadOnly} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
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
                          <Input type="datetime-local" {...field} disabled={isReadOnly} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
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
                              <Button variant="outline" role="combobox" className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500", !field.value && "text-gray-400")} disabled={isReadOnly}>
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
                              <Button variant="outline" role="combobox" className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500", !field.value && "text-gray-400")} disabled={isReadOnly || !selectedClientId}>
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
                              <Button variant="outline" role="combobox" className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500", !field.value && "text-gray-400")} disabled={isReadOnly}>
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
                            <Input placeholder="https://maps.google.com/..." {...field} value={field.value ?? ''} disabled={isReadOnly} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
                          </FormControl>
                          <Button variant="outline" type="button" onClick={handlePinLocation} size="icon" disabled={isReadOnly} className="h-9 w-9 rounded-lg border-gray-200 shrink-0 text-gray-600 hover:text-[#52ab76] hover:bg-emerald-50 transition-colors">
                            <Compass className="h-4 w-4" />
                          </Button>
                        </div>
                        {latitude && longitude && (
                          <div className="flex items-center gap-2 mt-1">
                            <p className="text-[11px] text-emerald-700 font-medium">Pinned: {latitude.toFixed(4)}, {longitude.toFixed(4)}</p>
                            {!isReadOnly && (
                              <button type="button" onClick={() => { form.setValue('latitude', undefined); form.setValue('longitude', undefined); }} className="text-gray-400 hover:text-red-500 transition-colors">
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>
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
                        <Textarea placeholder="Enter site visit details, instructions, or findings..." {...field} value={field.value ?? ''} disabled={isReadOnly} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400 min-h-[120px] resize-y" />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />
              </div>

              {/* Section 3: Team Assignment */}
              {isManagerOrAdmin && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">3</span>
                    Team Assignment
                  </h3>
                  <SiteVisitMembers siteVisit={siteVisit} />
                </div>
              )}

              {/* Form Actions */}
              {!isReadOnly && (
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
                    Save Changes
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
