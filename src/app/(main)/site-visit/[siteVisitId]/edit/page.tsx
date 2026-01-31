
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
  FormDescription,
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
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteVisit, SiteVisitStatus } from '@/lib/types';
import AddClientDialog from '@/components/clients/add-client-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import SiteVisitMembers from '@/components/site-visits/site-visit-members';

const siteVisitSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().optional(),
  projectId: z.string().optional(),
  date: z.string().min(1, { message: 'Please select a date.' }),
  time: z.string().min(1, { message: 'Please select a time.' }),
  notes: z.string().optional(),
  status: z.enum(['planned', 'completed', 'cancelled']),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  location: z.string().optional(),
});

const siteVisitStatuses: SiteVisitStatus[] = ['planned', 'completed', 'cancelled'];

export default function EditSiteVisitPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteVisitId: string }>();
  const siteVisitId = params.siteVisitId;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [isGettingLocation, setIsGettingLocation] = useState(false);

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
      date: '',
      time: '',
      notes: '',
      status: 'planned',
      latitude: undefined,
      longitude: undefined,
      location: '',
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
        date: siteVisit.date,
        time: siteVisit.time,
        notes: siteVisit.notes || '',
        status: siteVisit.status || 'planned',
        latitude: siteVisit.latitude,
        longitude: siteVisit.longitude,
        location: siteVisit.location || '',
      });
    }
  }, [siteVisit, form]);

  useEffect(() => {
    if (clientProjects.length > 0) {
      const currentProject = clientProjects.find(p => p.id === form.getValues('projectId'));
      if (!currentProject) {
        form.setValue('projectId', '');
      }
    } else {
      form.setValue('projectId', '');
    }
  }, [selectedClientId, clientProjects, form]);


  function handleGetLocation() {
    if (!navigator.geolocation) {
        toast({
            variant: 'destructive',
            title: 'Geolocation not supported',
            description: 'Your browser does not support geolocation.',
        });
        return;
    }
    setIsGettingLocation(true);
    navigator.geolocation.getCurrentPosition(
        (position) => {
            const { latitude, longitude } = position.coords;
            form.setValue('latitude', latitude);
            form.setValue('longitude', longitude);
            toast({
                title: 'Location Acquired',
                description: `Set to current location.`,
            });
            setIsGettingLocation(false);
        },
        (error) => {
            toast({
                variant: 'destructive',
                title: 'Location Error',
                description: error.message,
            });
            setIsGettingLocation(false);
        }
    );
  }

  function onSubmit(values: z.infer<typeof siteVisitSchema>) {
    if (!firestore || !siteVisit || !canEditDetails) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;
    
    const siteVisitDocRef = doc(firestore, 'site-visits', siteVisit.id);
    
    const updatedSiteVisitData = {
        title: values.title,
        clientId: values.clientId || '',
        clientName: selectedClient?.name || '',
        projectId: values.projectId || '',
        projectName: selectedProject?.name || '',
        date: values.date,
        time: values.time,
        notes: values.notes,
        status: values.status,
        latitude: values.latitude,
        longitude: values.longitude,
        location: values.location,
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
      <div>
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
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="font-headline text-2xl">Edit Site Visit Details</CardTitle>
                    <CardDescription>
                        Update details for the site visit.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-2 pt-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                <FormField
                                    control={form.control}
                                    name="title"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Title</FormLabel>
                                        <FormControl>
                                            <Input placeholder="e.g. Initial Site Survey" {...field} />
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
                                                            className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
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
                                                                        value={client.id}
                                                                        key={client.id}
                                                                        onSelect={(currentValue) => {
                                                                            form.setValue("clientId", currentValue === field.value ? "" : currentValue)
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
                                            {isManagerOrAdmin && (
                                                <Button variant="outline" size="icon" type="button" onClick={() => setShowAddClientDialog(true)}>
                                                    <PlusCircle className="h-4 w-4" />
                                                    <span className="sr-only">Add new client</span>
                                                </Button>
                                            )}
                                        </div>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                {clientProjects.length > 0 && (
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
                                                            className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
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
                                                                        value={project.id}
                                                                        key={project.id}
                                                                        onSelect={(currentValue) => {
                                                                            form.setValue("projectId", currentValue === field.value ? "" : currentValue)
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
                                )}
                                <FormField
                                    control={form.control}
                                    name="location"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Location (Optional)</FormLabel>
                                        <div className="flex items-center gap-2">
                                            <FormControl>
                                                <Input placeholder="e.g. Building A, Site 123" {...field} value={field.value ?? ''} />
                                            </FormControl>
                                            <Button type="button" variant="outline" size="icon" onClick={handleGetLocation} disabled={isGettingLocation}>
                                                {isGettingLocation ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary"></div> : <MapPin className="h-4 w-4" />}
                                                <span className="sr-only">Get Current Location</span>
                                            </Button>
                                        </div>
                                        {form.watch('latitude') && form.watch('longitude') && (
                                            <FormDescription>
                                                Lat: {form.watch('latitude')?.toFixed(4)}, Lng: {form.watch('longitude')?.toFixed(4)}
                                            </FormDescription>
                                        )}
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="date"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Date</FormLabel>
                                        <FormControl>
                                            <Input type="date" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="time"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Time</FormLabel>
                                        <FormControl>
                                            <Input type="time" {...field} />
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
                                        <FormLabel>Status</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select a status" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {siteVisitStatuses.map(status => (
                                                    <SelectItem key={status} value={status} className="capitalize">{status}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <div className="md:col-span-2">
                                <FormField
                                    control={form.control}
                                    name="notes"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Notes (Optional)</FormLabel>
                                        <FormControl>
                                            <Textarea placeholder="Enter any notes for the site visit..." {...field} value={field.value ?? ''} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                </div>
                            </div>
                            <div className="flex justify-end pt-4">
                                <Button type="submit" disabled={form.formState.isSubmitting}>
                                    {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                                </Button>
                            </div>
                        </form>
                    </Form>
                </CardContent>
            </Card>
            
            {isManagerOrAdmin && <SiteVisitMembers siteVisit={siteVisit} />}
        </div>
        <AddClientDialog 
          open={showAddClientDialog} 
          onOpenChange={setShowAddClientDialog}
        />
    </>
  );
}
