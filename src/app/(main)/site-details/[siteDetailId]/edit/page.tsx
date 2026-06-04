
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
import { useFirestore, useCollection, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection, doc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, MapPin, X, Lock, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteDetail, SiteDetailType, AMCType, AMC } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const siteDetailSchema = z.object({
  name: z.string().min(1, { message: 'Please enter a site name.' }),
  clientId: z.string().min(1, { message: 'Please select a client.' }),
  projectId: z.string().optional(),
  siteType: z.enum(['CCTV', 'Networking', 'Both']).optional(),
  amcType: z.enum(['ADMCC', 'non ADMCC']).optional(),
  entityStatus: z.string().optional(),
  verificationStatus: z.enum(['Verified', 'Unverified']),
  operationalStatus: z.enum(['Open', 'Closed']),
  address: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  contactPerson: z.string().optional(),
  contactPhone: z.string().optional(),
  notes: z.string().optional(),
  mccId: z.string().optional(),
  totalCameras: z.coerce.number().min(0).optional(),
  totalNvrs: z.coerce.number().min(0).optional(),
});

const siteTypes: SiteDetailType[] = ['CCTV', 'Networking', 'Both'];
const amcTypes: AMCType[] = ['ADMCC', 'non ADMCC'];

export default function EditSiteDetailPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string }>();
  const siteDetailId = params.siteDetailId;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [openSiteTypePopover, setOpenSiteTypePopover] = useState(false);
  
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
      operationalStatus: 'Open',
    },
  });
  
  useLeavePrompt(form.formState.isDirty);

  useEffect(() => {
    if (siteDetail) {
      form.reset({
          ...siteDetail,
          entityStatus: siteDetail.entityStatus || '',
          verificationStatus: siteDetail.verificationStatus || 'Unverified',
          operationalStatus: siteDetail.operationalStatus || 'Open',
      });
    }
  }, [siteDetail, form]);

  const selectedClientId = form.watch('clientId');
  const siteType = form.watch('siteType');
  const amcType = form.watch('amcType');
  const verificationStatus = form.watch('verificationStatus');
  
  // Logic: Site is locked if Verified
  const isLocked = verificationStatus === 'Verified';

  useEffect(() => {
    if (selectedClientId && clients && !isSiteDetailLoading && !form.formState.isDirty) {
      const client = clients.find(c => c.id === selectedClientId);
      if (client?.amcType === 'ADMCC') {
        form.setValue('siteType', 'CCTV');
        form.setValue('amcType', 'ADMCC');
        if (client.mccId) {
          form.setValue('mccId', client.mccId);
        }

        if (amcs) {
            const associatedAmc = amcs.find(a => a.clientId === selectedClientId);
            if (associatedAmc?.entityStatus) {
                form.setValue('entityStatus', associatedAmc.entityStatus);
            } else {
                form.setValue('entityStatus', '');
            }
        }
      } else {
          form.setValue('entityStatus', '');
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

  async function onSubmit(values: z.infer<typeof siteDetailSchema>) {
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
    
    Object.keys(updatedData).forEach(keyStr => {
      const key = keyStr as keyof typeof updatedData;
      if ((updatedData as any)[key] === undefined) {
        delete (updatedData as any)[key];
      }
    });
    
    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));
    updateDocumentNonBlocking(siteDetailDocRef, updatedData);
    
    toast({
      title: 'Site Detail Updated',
      description: `The site detail for ${siteDetail.name} has been updated.`,
    });
    router.push(`/site-details/${siteDetailId}`);
  }

  const isLoading = isSiteDetailLoading || isClientsLoading || isProjectsLoading || isAmcsLoading;
  const isAdminOrManager = profile?.role === 'admin' || profile?.role === 'manager';

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

  if (!siteDetail) {
      return <div>Site detail not found</div>
  }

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
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle className="font-headline text-2xl">Edit Site Detail</CardTitle>
                        <CardDescription>
                            Update details for {siteDetail.name}.
                        </CardDescription>
                        {isLocked && (
                            <Badge variant="destructive" className="mt-2 gap-1.5 uppercase font-black text-[10px] tracking-widest">
                                <Lock className="h-3 w-3" /> Locked - Verified
                            </Badge>
                        )}
                    </div>
                    <div className="flex items-center gap-6">
                        <FormField
                            control={form.control}
                            name="operationalStatus"
                            render={({ field }) => (
                            <FormItem className="w-32">
                                <FormLabel>Operation Status</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={isLocked}>
                                    <FormControl>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        <SelectItem value="Open">Open</SelectItem>
                                        <SelectItem value="Closed">Closed</SelectItem>
                                    </SelectContent>
                                </Select>
                            </FormItem>
                            )}
                        />
                        {isAdminOrManager && (
                            <FormField
                                control={form.control}
                                name="verificationStatus"
                                render={({ field }) => (
                                <FormItem className="flex flex-col items-end space-y-2">
                                    <FormLabel className={cn("text-xs font-bold uppercase", field.value === 'Verified' ? "text-primary" : "text-muted-foreground")}>
                                        {field.value}
                                    </FormLabel>
                                    <FormControl>
                                        <Switch
                                            checked={field.value === 'Verified'}
                                            onCheckedChange={(checked) => field.onChange(checked ? 'Verified' : 'Unverified')}
                                        />
                                    </FormControl>
                                </FormItem>
                                )}
                            />
                        )}
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                       {/* Row 1: Site Name & Client */}
                       <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Site Name</FormLabel>
                                <FormControl>
                                    <Input placeholder="e.g. Downtown Office" {...field} className="h-10" disabled={isLocked} />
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
                                <div className="flex items-center gap-2">
                                    <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                    disabled={isLocked}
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
                                </div>
                                <FormMessage />
                            </FormItem>
                            )}
                        />

                        {/* Row 2: Site Type & Project */}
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
                                                className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                disabled={isLocked}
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
                                                disabled={isLocked || !selectedClientId || clientProjects.length === 0}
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

                        {/* Row 3: Contact Details */}
                        <FormField
                            control={form.control}
                            name="contactPerson"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>On-site Contact (Optional)</FormLabel>
                                <FormControl>
                                    <Input placeholder="John Doe" {...field} className="h-10" disabled={isLocked} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="contactPhone"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Contact Phone (Optional)</FormLabel>
                                <FormControl>
                                    <Input placeholder="+971 50 123 4567" {...field} className="h-10" disabled={isLocked} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />

                        {/* Row 4: Address & Location */}
                        <FormField
                            control={form.control}
                            name="address"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Address (Optional)</FormLabel>
                                <FormControl>
                                    <Input placeholder="123 Main St, Dubai, UAE" {...field} className="h-10" disabled={isLocked} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="grid gap-2">
                            <FormLabel>Location (Optional)</FormLabel>
                            <div className="flex items-center gap-4 h-10">
                                <Button variant="outline" type="button" onClick={handlePinLocation} className="h-10 flex-1" disabled={isLocked}>
                                    <MapPin className="mr-2 h-4 w-4" />
                                    Pin Current Location
                                </Button>
                                {latitude && longitude && (
                                    <div className="text-sm text-muted-foreground flex items-center gap-2">
                                        <span>Pinned</span>
                                        {!isLocked && (
                                            <Button variant="ghost" size="icon" className="h-6 w-6" type="button" onClick={() => {
                                                form.setValue('latitude', undefined);
                                                form.setValue('longitude', undefined);
                                            }}>
                                                <X className="h-4 w-4"/>
                                            </Button>
                                        )}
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
                                            disabled={isLocked}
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
                                                readOnly={isLocked || amcType === 'ADMCC'}
                                                className={cn("h-10", (isLocked || amcType === 'ADMCC') && "bg-muted")}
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
                                    <FormItem>
                                        <FormLabel>Entity Status (Optional)</FormLabel>
                                        <FormControl>
                                            <Input 
                                                placeholder="Autofilled from AMC" 
                                                {...field} 
                                                value={field.value ?? ''} 
                                                readOnly 
                                                className="h-10 bg-muted capitalize" 
                                            />
                                        </FormControl>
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
                                            <Input type="number" min="0" placeholder="0" value={field.value ?? ''} readOnly className="h-10 bg-muted" />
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
                                            <Input type="number" min="0" placeholder="0" value={field.value ?? ''} onChange={field.onChange} className="h-10" disabled={isLocked} />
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
                                <Textarea placeholder="Enter any additional details about the site..." {...field} disabled={isLocked} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    
                    {(isAdminOrManager || !isLocked) && (
                        <div className="flex justify-end pt-4">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
                            </Button>
                        </div>
                    )}
                </form>
            </CardContent>
        </Card>
    </Form>
  );
}
