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
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, MapPin, X, Calendar } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteVisit, SiteVisitStatus } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Separator } from '@/components/ui/separator';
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

  const currentUserRole = useMemo(() => {
    if (!siteVisit || !profile) return null;
    return siteVisit.members.find(m => m.uid === profile.uid)?.role;
  }, [siteVisit, profile]);

  const canEditDetails = useMemo(() => {
    if (!currentUserRole) return false;
    return currentUserRole === 'owner' || currentUserRole === 'editor';
  }, [currentUserRole]);
  
  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  useEffect(() => {
    if (!isSiteVisitLoading && !isAuthLoading && siteVisit && !canEditDetails) {
        toast({
            variant: 'destructive',
            title: 'Permission Denied',
            description: 'You do not have permission to edit this site visit.',
        });
        router.push('/site-visit');
    }
  }, [isSiteVisitLoading, isAuthLoading, canEditDetails, router, toast, siteVisit]);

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
        title: siteVisit.title,
        clientId: siteVisit.clientId,
        projectId: siteVisit.projectId,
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

  function onSubmit(values: z.infer<typeof siteVisitSchema>) {
    if (!firestore || !siteVisit || !canEditDetails) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;
    
    const siteVisitDocRef = doc(firestore, 'site-visits', siteVisit.id);
    
    const [date, time] = values.dateTime.split('T');
    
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
    
    updateDocumentNonBlocking(siteVisitDocRef, updatedSiteVisitData);
    
    toast({
      title: 'Site Visit Updated',
      description: `The details for the site visit have been updated.`,
    });
    router.push('/site-visit');
  }

  const isLoading = isClientsLoading || isSiteVisitLoading || isAuthLoading || isProjectsLoading;

  if (isLoading || !canEditDetails) {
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

  if (!siteVisit) {
    return <div>Site Visit not found.</div>;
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
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="font-headline text-2xl">Edit Site Visit</CardTitle>
                  <CardDescription>Update all information for this visit.</CardDescription>
                </div>
                {siteVisit.createdAt && (
                    <div className="text-right text-xs text-muted-foreground flex items-center gap-2">
                        <Calendar className="h-3 w-3" />
                        <span>Created: {new Date(siteVisit.createdAt).toLocaleString()}</span>
                    </div>
                )}
              </div>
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
                                        placeholder="Enter any notes for the site visit..." 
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

                {/* Team Assignment Section (Full Width) */}
                {isManagerOrAdmin && (
                    <div className="space-y-4 pt-4">
                        <Separator />
                        <CardTitle className="text-lg font-bold">Team Assignment</CardTitle>
                        <SiteVisitMembers siteVisit={siteVisit} />
                    </div>
                )}
            </CardContent>
            <CardFooter className="justify-end border-t pt-6">
                <div className="flex gap-4">
                    <Button type="button" variant="outline" onClick={() => router.push('/site-visit')}>Cancel</Button>
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                    </Button>
                </div>
            </CardFooter>
          </Card>
        </form>
      </Form>
    </>
  );
}
