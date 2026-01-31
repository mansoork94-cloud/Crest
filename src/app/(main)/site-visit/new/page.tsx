'use client';

import { useState, useMemo, useEffect } from 'react';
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
import { useFirestore, useCollection, useMemoFirebase, addDocumentNonBlocking, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteVisitStatus, UserProfile, SiteVisitMember } from '@/lib/types';
import AddClientDialog from '@/components/clients/add-client-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';

const siteVisitSchema = z.object({
  title: z.string().min(1, { message: 'Please enter a title.' }),
  clientId: z.string().optional(),
  projectId: z.string().optional(),
  date: z.string().min(1, { message: 'Please select a date.' }),
  time: z.string().min(1, { message: 'Please select a time.' }),
  notes: z.string().optional(),
  status: z.enum(['planned', 'completed', 'cancelled']),
  memberUids: z.array(z.string()).min(1, 'Please assign at least one user.'),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  location: z.string().optional(),
});

const siteVisitStatuses: SiteVisitStatus[] = ['planned', 'completed', 'cancelled'];

export default function NewSiteVisitPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  
  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  useEffect(() => {
    if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager' && profile.role !== 'staff') {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create site visits.',
      });
      router.push('/site-visit');
    }
  }, [profile, isAuthLoading, router, toast]);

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
      date: '',
      time: '',
      notes: '',
      status: 'planned',
      memberUids: profile ? [profile.uid] : [],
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
    form.setValue('projectId', '');
  }, [selectedClientId, form]);


  const userOptions: OptionType[] = useMemo(() => {
    return (allUsers || [])
        .filter(user => user.status === 'active')
        .map(user => ({
            value: user.uid,
            label: user.displayName || user.email,
        }));
  }, [allUsers]);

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
    if (!firestore || !allUsers || !profile) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;
    
    const siteVisitsCollectionRef = collection(firestore, 'site-visits');

    const members: SiteVisitMember[] = allUsers
        .filter(user => values.memberUids.includes(user.uid))
        .map(user => ({
            uid: user.uid,
            displayName: user.displayName || user.email,
            role: user.uid === profile.uid ? 'owner' : 'viewer',
        }));
    
    if (!values.memberUids.includes(profile.uid)) {
        members.push({
            uid: profile.uid,
            displayName: profile.displayName || profile.email,
            role: 'owner',
        });
        values.memberUids.push(profile.uid);
    }
    
    const newSiteVisitData = {
      title: values.title,
      clientId: values.clientId || '',
      clientName: selectedClient?.name || '',
      projectId: values.projectId || '',
      projectName: selectedProject?.name || '',
      date: values.date,
      time: values.time,
      notes: values.notes,
      createdAt: new Date().toISOString(),
      status: values.status,
      members: members,
      memberUids: values.memberUids,
      latitude: values.latitude,
      longitude: values.longitude,
      location: values.location,
    };
    
    addDocumentNonBlocking(siteVisitsCollectionRef, newSiteVisitData);
    
    toast({
      title: 'Site Visit Created',
      description: `A new site visit has been created.`,
    });
    router.push('/site-visit');
  }

  const isLoading = isClientsLoading || isAuthLoading || isUsersLoading || isProjectsLoading;

  if (isLoading || (profile && profile.role !== 'admin' && profile.role !== 'manager' && profile.role !== 'staff')) {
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

  return (
    <>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/site-visit">
                <ArrowLeft />
                Back to Site Visits
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Create New Site Visit</CardTitle>
                <CardDescription>
                    Fill in the details to create a new site visit.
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
                                    <FormDescription>
                                        {form.watch('latitude') && form.watch('longitude') 
                                            ? `Current coordinates: Lat: ${form.watch('latitude')?.toFixed(4)}, Lng: ${form.watch('longitude')?.toFixed(4)}`
                                            : 'You can manually enter a location or use the pin to get coordinates.'
                                        }
                                    </FormDescription>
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
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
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
                            {isManagerOrAdmin && (
                                <div className="md:col-span-2">
                                <FormField
                                    control={form.control}
                                    name="memberUids"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Assign Members</FormLabel>
                                        <FormControl>
                                            <MultiSelect
                                                options={userOptions}
                                                selected={field.value}
                                                onChange={field.onChange}
                                                placeholder="Select users..."
                                                className="w-full"
                                                disabled={isUsersLoading}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                </div>
                            )}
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
                                {form.formState.isSubmitting ? 'Creating...' : 'Create Site Visit'}
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
        <AddClientDialog 
          open={showAddClientDialog} 
          onOpenChange={setShowAddClientDialog}
        />
    </>
  );
}
