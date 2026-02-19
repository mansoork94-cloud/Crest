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
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, MapPin, X } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, Meeting, MeetingStatus, MeetingType } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import MeetingMembers from '@/components/meetings/meeting-members';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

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

const meetingStatuses: MeetingStatus[] = ['attended', 'unattended', 'postponed'];
const meetingTypes: MeetingType[] = ['Online', 'Offline'];

export default function EditMeetingPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ meetingId: string }>();
  const meetingId = params.meetingId;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);

  const meetingRef = useMemoFirebase(() => {
    if (!firestore || !meetingId) return null;
    return doc(firestore, 'meetings', meetingId);
  }, [firestore, meetingId]);
  const { data: meeting, isLoading: isMeetingLoading } = useDoc<Meeting>(meetingRef);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);
  const { projects, isLoading: isProjectsLoading } = useProjects();

  const currentUserApptRole = useMemo(() => {
    if (!meeting || !profile) return null;
    return meeting.members.find(m => m.uid === profile.uid)?.role;
  }, [meeting, profile]);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  const canEditDetails = useMemo(() => {
    if (isManagerOrAdmin) return true;
    if (!currentUserApptRole) return false;
    return currentUserApptRole === 'owner' || currentUserApptRole === 'editor';
  }, [currentUserApptRole, isManagerOrAdmin]);


  useEffect(() => {
    if (!isMeetingLoading && !isAuthLoading && meeting && !canEditDetails) {
        toast({
            variant: 'destructive',
            title: 'Permission Denied',
            description: 'You do not have permission to edit this meeting.',
        });
        router.push('/meeting');
    }
  }, [isMeetingLoading, isAuthLoading, canEditDetails, router, toast, meeting]);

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
      rescheduledDateTime: '',
    },
  });
  
  useLeavePrompt(form.formState.isDirty);
  
  const status = form.watch('status');
  const selectedClientId = form.watch('clientId');
  const meetingType = form.watch('meetingType');

  useEffect(() => {
    if (status !== 'postponed') {
      form.setValue('rescheduledDateTime', '');
    }
  }, [status, form]);

  const clientProjects = useMemo(() => {
    if (!selectedClientId || isProjectsLoading) return [];
    return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId, isProjectsLoading]);

  const meetingStatusOptions = meetingStatuses.map(status => ({
    value: status,
    label: status.charAt(0).toUpperCase() + status.slice(1)
  }));

  useEffect(() => {
    if (meeting) {
      form.reset({
        title: meeting.title,
        clientId: meeting.clientId,
        projectId: meeting.projectId,
        concernPerson: meeting.concernPerson || '',
        contactNumber: meeting.contactNumber || '',
        dateTime: meeting.date && meeting.time ? `${meeting.date}T${meeting.time}` : '',
        notes: meeting.notes || '',
        minutes: meeting.minutes || '',
        status: meeting.status || 'unattended',
        meetingType: meeting.meetingType || 'Offline',
        meetingLink: meeting.meetingLink || '',
        mapLocation: meeting.mapLocation || '',
        latitude: meeting.latitude,
        longitude: meeting.longitude,
        rescheduledDateTime: meeting.rescheduledDate && meeting.rescheduledTime ? `${meeting.rescheduledDate}T${meeting.rescheduledTime}` : '',
      });
    }
  }, [meeting, form]);
  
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

  const latitude = form.watch('latitude');
  const longitude = form.watch('longitude');


  function onSubmit(values: z.infer<typeof meetingSchema>) {
    if (!firestore || !meeting || !canEditDetails) return;

    const selectedClient = values.clientId ? clients?.find(c => c.id === values.clientId) : null;
    const selectedProject = values.projectId ? clientProjects.find(p => p.id === values.projectId) : null;

    const meetingDocRef = doc(firestore, 'meetings', meeting.id);
    
    const [date, time] = values.dateTime.split('T');
    
    const rescheduledParts = (values.status === 'postponed' && values.rescheduledDateTime)
        ? values.rescheduledDateTime.split('T')
        : [];
    const rescheduledDate = rescheduledParts[0] || '';
    const rescheduledTime = rescheduledParts[1] || '';
    
    const updatedMeetingData = {
        title: values.title,
        clientId: values.clientId || '',
        clientName: selectedClient?.name || '',
        projectId: values.projectId || '',
        projectName: selectedProject?.name || '',
        concernPerson: values.concernPerson || '',
        contactNumber: values.contactNumber || '',
        date: date,
        time: time,
        notes: values.notes,
        minutes: values.minutes,
        status: values.status,
        meetingType: values.meetingType,
        meetingLink: values.meetingType === 'Online' ? (values.meetingLink || '') : '',
        mapLocation: values.meetingType === 'Offline' ? (values.mapLocation || '') : '',
        latitude: values.latitude || null,
        longitude: values.longitude || null,
        rescheduledDate,
        rescheduledTime,
    };
    
    updateDocumentNonBlocking(meetingDocRef, updatedMeetingData);
    
    toast({
      title: 'Meeting Updated',
      description: `The meeting details have been updated.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/meeting');
  }

  const isLoading = isClientsLoading || isMeetingLoading || isAuthLoading || isProjectsLoading;

  if (isLoading || !canEditDetails) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/meeting">
                <ArrowLeft />
                Back to Meetings
            </Link>
        </Button>
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!meeting) {
    return <div>Meeting not found.</div>;
  }

  return (
    <>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/meeting">
                <ArrowLeft />
                Back to Meetings
            </Link>
        </Button>
        <div className="max-w-7xl mx-auto space-y-6 pb-12">
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="lg:col-span-2 space-y-6">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="font-headline text-2xl">Meeting Info</CardTitle>
                                    <CardDescription>
                                        Basic details and scheduling for this meeting.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-6 pt-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <FormField
                                            control={form.control}
                                            name="title"
                                            render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Title</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="e.g. Project Kick-off Meeting" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="clientId"
                                            render={({ field }) => (
                                            <FormItem>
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
                                                                                value={client.name}
                                                                                key={client.id}
                                                                                onSelect={() => {
                                                                                    form.setValue("clientId", client.id === field.value ? "" : client.id)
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
                                                        <Button variant="outline" size="icon" asChild type="button">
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
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <FormField
                                            control={form.control}
                                            name="concernPerson"
                                            render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Met Person (Optional)</FormLabel>
                                                <FormControl>
                                                <Input placeholder="e.g. John Doe" {...field} value={field.value ?? ''} />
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
                                                <Input placeholder="e.g. +971 50 123 4567" {...field} value={field.value ?? ''} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                            )}
                                        />
                                    </div>
                                    {clientProjects.length > 0 &&
                                        <FormField
                                            control={form.control}
                                            name="projectId"
                                            render={({ field }) => (
                                            <FormItem>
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
                                                                            value={project.name}
                                                                            key={project.id}
                                                                            onSelect={() => {
                                                                                form.setValue("projectId", project.id === field.value ? "" : client.id)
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
                                    }
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <FormField
                                            control={form.control}
                                            name="dateTime"
                                            render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Date &amp; Time</FormLabel>
                                                <FormControl>
                                                    <Input type="datetime-local" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="meetingType"
                                            render={({ field }) => (
                                            <FormItem className="space-y-3">
                                                <FormLabel>Meeting Type</FormLabel>
                                                <FormControl>
                                                    <RadioGroup
                                                        onValueChange={field.onChange}
                                                        value={field.value}
                                                        className="flex items-center space-x-4 pt-2"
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
                                                <FormMessage />
                                            </FormItem>
                                            )}
                                        />
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        {meetingType === 'Online' ? (
                                            <FormField
                                                control={form.control}
                                                name="meetingLink"
                                                render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Meeting Link</FormLabel>
                                                    <FormControl>
                                                        <Input placeholder="https://meet.google.com/..." {...field} value={field.value ?? ''} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                                )}
                                            />
                                        ) : (
                                            <FormField
                                                control={form.control}
                                                name="mapLocation"
                                                render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Map Location URL (Optional)</FormLabel>
                                                    <div className="flex items-center gap-2">
                                                        <Input placeholder="https://maps.google.com/..." {...field} value={field.value ?? ''} />
                                                        <Button variant="outline" type="button" onClick={handlePinLocation} size="icon">
                                                            <MapPin className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                        {latitude && longitude && (
                                                        <div className="text-sm text-muted-foreground flex items-center gap-2">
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
                                        )}
                                        <FormField
                                            control={form.control}
                                            name="status"
                                            render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Status</FormLabel>
                                                <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                                                    <PopoverTrigger asChild>
                                                        <FormControl>
                                                            <Button
                                                                variant="outline"
                                                                role="combobox"
                                                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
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
                                                                <CommandEmpty>No status found.</CommandEmpty>
                                                                <CommandGroup>
                                                                    {meetingStatusOptions.map(option => (
                                                                        <CommandItem
                                                                            value={option.label}
                                                                            key={option.value}
                                                                            onSelect={() => {
                                                                                form.setValue("status", option.value)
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
                                    {status === 'postponed' && (
                                        <FormField
                                                control={form.control}
                                                name="rescheduledDateTime"
                                                render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Rescheduled Date &amp; Time</FormLabel>
                                                    <FormControl>
                                                        <Input type="datetime-local" {...field} value={field.value ?? ''} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                                )}
                                            />
                                    )}
                                    <FormField
                                        control={form.control}
                                        name="notes"
                                        render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Planning &amp; Internal Notes (Optional)</FormLabel>
                                            <FormControl>
                                                <Textarea placeholder="Internal planning notes or pre-meeting thoughts..." {...field} value={field.value ?? ''} rows={5}/>
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                        )}
                                    />
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader>
                                    <CardTitle className="font-headline text-xl">Minutes of Meeting</CardTitle>
                                    <CardDescription>
                                        Document the discussions, decisions, and action items from the meeting.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <FormField
                                        control={form.control}
                                        name="minutes"
                                        render={({ field }) => (
                                        <FormItem>
                                            <FormControl>
                                                <Textarea 
                                                    placeholder="Write the minutes of the meeting here..." 
                                                    {...field} 
                                                    value={field.value ?? ''} 
                                                    rows={15} 
                                                    className="min-h-[300px]"
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                        )}
                                    />
                                </CardContent>
                            </Card>

                            <div className="flex justify-end gap-4">
                                <Button type="button" variant="outline" onClick={() => router.push('/meeting')}>Cancel</Button>
                                <Button type="submit" disabled={form.formState.isSubmitting}>
                                    {form.formState.isSubmitting ? 'Saving...' : 'Save Meeting'}
                                </Button>
                            </div>
                        </div>

                        <div className="lg:col-span-1">
                            {isManagerOrAdmin && <MeetingMembers meeting={meeting} />}
                        </div>
                    </div>
                </form>
            </Form>
        </div>
    </>
  );
}
