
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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { useFirestore, useCollection, useDoc, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection, doc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, MapPin, X } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteDetail, SiteDetailType, AMCType, AMCEntityStatus, AMC } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const siteDetailSchema = z.object({
  name: z.string().min(1, { message: 'Please enter a site name.' }),
  clientId: z.string().min(1, { message: 'Please select a client.' }),
  projectId: z.string().optional(),
  siteType: z.enum(['CCTV', 'Networking']).optional(),
  amcType: z.enum(['ADMCC', 'non ADMCC']).optional(),
  entityStatus: z.enum(['comply', 'non comply']).optional(),
  address: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  contactPerson: z.string().optional(),
  contactPhone: z.string().optional(),
  notes: z.string().optional(),
  mccId: z.string().optional(),
  totalCameras: z.coerce.number().optional(),
  totalNvrs: z.coerce.number().optional(),
});

const siteTypes: SiteDetailType[] = ['CCTV', 'Networking'];
const amcTypes: AMCType[] = ['ADMCC', 'non ADMCC'];
const entityStatuses: AMCEntityStatus[] = ['comply', 'non comply'];

export default function EditSiteDetailPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string }>();
  const siteDetailId = params.siteDetailId;
  const { toast } = useToast();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [openSiteTypePopover, setOpenSiteTypePopover] = useState(false);
  const [openEntityStatusPopover, setOpenEntityStatusPopover] = useState(false);
  
  const siteDetailRef = useMemoFirebase(() => {
    if (!firestore || !siteDetailId) return null;
    return doc(firestore, 'siteDetails', siteDetailId);
  }, [firestore, siteDetailId]);
  const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const amcsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'amcs');
  }, [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

  const { projects, isLoading: isProjectsLoading } = useProjects();

  const form = useForm<z.infer<typeof siteDetailSchema>>({
    resolver: zodResolver(siteDetailSchema),
    defaultValues: {
      totalCameras: 0,
      totalNvrs: 0,
    },
  });
  
  useLeavePrompt(form.formState.isDirty);

  useEffect(() => {
    if (siteDetail) {
      form.reset({
          ...siteDetail,
          entityStatus: siteDetail.entityStatus || undefined
      });
    }
  }, [siteDetail, form]);

  const selectedClientId = form.watch('clientId');
  const siteType = form.watch('siteType');
  const amcType = form.watch('amcType');

  // Autofill logic for ADMCC clients
  useEffect(() => {
    if (selectedClientId && clients && !isSiteDetailLoading) {
      const client = clients.find(c => c.id === selectedClientId);
      if (client?.amcType === 'ADMCC') {
        form.setValue('siteType', 'CCTV');
        form.setValue('amcType', 'ADMCC');
        if (client.mccId) {
          form.setValue('mccId', client.mccId);
        }

        // Fetch entity status from associated AMC if available
        if (amcs) {
            const associatedAmc = amcs.find(a => a.clientId === selectedClientId);
            if (associatedAmc?.entityStatus && !form.getValues('entityStatus')) {
                form.setValue('entityStatus', associatedAmc.entityStatus);
            }
        }
      }
    }
  }, [selectedClientId, clients, amcs, form, isSiteDetailLoading]);

  const clientProjects = useMemo(() => {
    if (!selectedClientId || !projects) return [];
    return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId]);

  useEffect(() => {
    if (selectedClientId && !clientProjects.some(p => p.id === form.getValues('projectId'))) {
        form.setValue('projectId', '');
    }
  }, [selectedClientId, clientProjects, form]);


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

  const latitude = form.watch('latitude');
  const longitude = form.watch('longitude');

  function onSubmit(values: z.infer<typeof siteDetailSchema>) {
    if (!firestore || !siteDetail) return;

    const selectedClient = clients?.find(c => c.id === values.clientId);
    if (!selectedClient) {
        toast({ variant: 'destructive', title: 'Error', description: 'Invalid client selected.' });
        return;
    }
    const selectedProject = projects.find(p => p.id === values.projectId);

    const siteDetailDocRef = doc(firestore, 'siteDetails', siteDetail.id);
    
    const updatedData = {
      ...values,
      clientName: selectedClient.name,
      projectName: selectedProject?.name || '',
      amcType: values.siteType === 'CCTV' ? values.amcType : undefined,
    };
    
    // Clean up undefined values before sending to Firestore
    Object.keys(updatedData).forEach(keyStr => {
      const key = keyStr as keyof typeof updatedData;
      if ((updatedData as any)[key] === undefined) {
        delete (updatedData as any)[key];
      }
    });
    
    updateDocumentNonBlocking(siteDetailDocRef, updatedData);
    
    toast({
      title: 'Site Detail Updated',
      description: `The site detail for ${siteDetail.name} has been updated.`,
    });
    router.push(`/site-details/${siteDetailId}`);
  }

  const isLoading = isSiteDetailLoading || isClientsLoading || isProjectsLoading || isAmcsLoading;

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

  if (!siteDetail) {
      return <div>Site detail not found</div>
  }

  const entityStatusOptions = entityStatuses.map(status => ({
    value: status,
    label: status.charAt(0).toUpperCase() + status.slice(1)
  }));

  return (
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/site-details/${siteDetailId}`}>
                <ArrowLeft />
                Back to Site Detail
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Edit Site Detail</CardTitle>
                <CardDescription>
                    Update details for {siteDetail.name}.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                       <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Site Name</FormLabel>
                                <FormControl>
                                    <Input placeholder="e.g. Downtown Office" {...field} />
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
                                <FormLabel>Client</FormLabel>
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
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                         {clientProjects.length > 0 &&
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
                                                    disabled={!selectedClientId || clientProjects.length === 0}
                                                >
                                                    {field.value
                                                        ? clientProjects.find(project => project.id === field.value)?.name
                                                        : !selectedClientId ? "Select a client first" : "Select a project"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search projects..." />
                                                <CommandList>
                                                    <CommandEmpty>No projects for this client.</CommandEmpty>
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
                        }
                        <FormField
                            control={form.control}
                            name="siteType"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Site Type (Optional)</FormLabel>
                                <Popover open={openSiteTypePopover} onOpenChange={setOpenSiteTypePopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                            >
                                                {field.value
                                                    ? siteTypes.find(type => type === field.value)
                                                    : "Select a site type"}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandList>
                                                <CommandGroup>
                                                    {siteTypes.map((type) => (
                                                        <CommandItem
                                                            value={type}
                                                            key={type}
                                                            onSelect={() => {
                                                                form.setValue("siteType", type === field.value ? undefined : type)
                                                                setOpenSiteTypePopover(false)
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    type === field.value
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
                                                                )}
                                                            />
                                                            {type}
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
                            name="address"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Address (Optional)</FormLabel>
                                <FormControl>
                                    <Input placeholder="123 Main St, Dubai, UAE" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="contactPerson"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>On-site Contact (Optional)</FormLabel>
                                <FormControl>
                                    <Input placeholder="John Doe" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="contactPhone"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Contact Phone (Optional)</FormLabel>
                                <FormControl>
                                    <Input placeholder="+971 50 123 4567" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="grid gap-2">
                            <FormLabel>Location (Optional)</FormLabel>
                            <div className="flex items-center gap-4">
                                <Button variant="outline" type="button" onClick={handlePinLocation}>
                                    <MapPin className="mr-2 h-4 w-4" />
                                    Pin Current Location
                                </Button>
                                {latitude && longitude && (
                                    <div className="text-sm text-muted-foreground flex items-center gap-2">
                                        <span>Pinned</span>
                                        <Button variant="ghost" size="icon" className="h-6 w-6" type="button" onClick={() => {
                                            form.setValue('latitude', undefined);
                                            form.setValue('longitude', undefined);
                                        }}>
                                            <X className="h-4 w-4"/>
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                    
                    {siteType === 'CCTV' && (
                        <div className="space-y-6">
                            <Separator />
                            <h3 className="text-lg font-semibold text-foreground">CCTV Details</h3>
                             <FormField
                                control={form.control}
                                name="amcType"
                                render={({ field }) => (
                                <FormItem className="space-y-3">
                                    <FormLabel>CCTV Type</FormLabel>
                                    <FormControl>
                                        <RadioGroup
                                            onValueChange={field.onChange}
                                            value={field.value}
                                            className="flex items-center space-x-4 pt-2"
                                        >
                                            {amcTypes.map((type) => (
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
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                    control={form.control}
                                    name="mccId"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Entity ID (Optional)</FormLabel>
                                        <FormControl>
                                            <Input 
                                                placeholder="Enter Entity ID" 
                                                {...field} 
                                                readOnly={amcType === 'ADMCC'}
                                                className={cn(amcType === 'ADMCC' && "bg-muted")}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="entityStatus"
                                    render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Entity Status (Optional)</FormLabel>
                                        <Popover open={openEntityStatusPopover} onOpenChange={setOpenEntityStatusPopover}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button
                                                        variant="outline"
                                                        role="combobox"
                                                        className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                    >
                                                        {field.value
                                                            ? entityStatusOptions.find(opt => opt.value === field.value)?.label
                                                            : "Select Status"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command>
                                                    <CommandList>
                                                        <CommandGroup>
                                                            {entityStatusOptions.map(option => (
                                                                <CommandItem
                                                                    key={option.value}
                                                                    onSelect={() => {
                                                                        form.setValue("entityStatus", option.value === field.value ? undefined : option.value)
                                                                        setOpenEntityStatusPopover(false)
                                                                    }}
                                                                >
                                                                    <Check className={cn("mr-2 h-4 w-4", field.value === option.value ? "opacity-100" : "opacity-0")} />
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
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                    control={form.control}
                                    name="totalCameras"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Total Cameras</FormLabel>
                                        <FormControl>
                                            <Input type="number" placeholder="0" value={field.value ?? ''} readOnly className="bg-muted" />
                                        </FormControl>
                                        <FormDescription>Automatically calculated from camera inventory.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="totalNvrs"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Total NVRs</FormLabel>
                                        <FormControl>
                                            <Input type="number" placeholder="0" value={field.value ?? ''} onChange={field.onChange} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                        </div>
                    )}
                    <Separator />
                    <FormField
                        control={form.control}
                        name="notes"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Notes (Optional)</FormLabel>
                            <FormControl>
                                <Textarea placeholder="Enter any additional details about the site..." {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
  );
}
