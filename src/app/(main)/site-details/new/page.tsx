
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
import { useFirestore, useCollection, useDoc, useMemoFirebase, addDocumentNonBlocking, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, MapPin, X, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteDetailType, AMCType, AMC, SiteDetail } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Switch } from '@/components/ui/switch';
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

export default function NewSiteDetailPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [openSiteTypePopover, setOpenSiteTypePopover] = useState(false);
  const [showWarning, setShowWarning] = useState(false);
  const [pendingData, setPendingData] = useState<z.infer<typeof siteDetailSchema> | null>(null);
  
  const siteDetailsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
  const { data: existingSites } = useCollection<SiteDetail>(siteDetailsCollection);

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
      name: '',
      clientId: '',
      projectId: '',
      address: '',
      latitude: undefined,
      longitude: undefined,
      contactPerson: '',
      contactPhone: '',
      notes: '',
      mccId: '',
      totalCameras: 0,
      totalNvrs: 0,
      siteType: undefined,
      amcType: undefined,
      entityStatus: '',
      verificationStatus: 'Unverified',
      operationalStatus: 'Open',
    },
  });
  
  useLeavePrompt(form.formState.isDirty);

  const selectedClientId = form.watch('clientId');
  const siteType = form.watch('siteType');
  const amcType = form.watch('amcType');
  const verificationStatus = form.watch('verificationStatus');

  useEffect(() => {
    if (selectedClientId && clients) {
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
  }, [selectedClientId, clients, amcs, form]);

  const clientProjects = useMemo(() => {
    if (!selectedClientId || !projects) return [];
    return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId]);
  
  useEffect(() => {
    form.setValue('projectId', '');
  }, [selectedClientId, form]);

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
            form.setValue('latitude', position.coords.latitude);
            form.setValue('longitude', position.coords.longitude);
            toast({
                title: 'Location Pinned',
                description: 'Your current location has been attached to the site detail.',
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

  const proceedWithSubmit = async (values: z.infer<typeof siteDetailSchema>) => {
    if (!firestore) return;

    // Duplication Check: Same Site Name for Same Client
    const isDuplicate = existingSites?.some(
      (s) =>
        s.name.toLowerCase() === values.name.toLowerCase() &&
        s.clientId === values.clientId
    );

    if (isDuplicate) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Site',
        description: `A site detail with the name "${values.name}" already exists for this client.`,
      });
      return;
    }

    const selectedClient = clients?.find(c => c.id === values.clientId);
    if (!selectedClient) {
        toast({ variant: 'destructive', title: 'Error', description: 'Invalid client selected.' });
        return;
    }
    const selectedProject = projects.find(p => p.id === values.projectId);

    const siteDetailsCollectionRef = collection(firestore, 'siteDetails');
    
    const newSiteDetailData = {
      ...values,
      clientName: selectedClient.name,
      projectName: selectedProject?.name || '',
      amcType: values.siteType === 'CCTV' ? values.amcType : undefined,
      createdAt: new Date().toISOString(),
    };
    
    Object.keys(newSiteDetailData).forEach(keyStr => {
      const key = keyStr as keyof typeof newSiteDetailData;
      if ((newSiteDetailData as any)[key] === undefined) {
        delete (newSiteDetailData as any)[key];
      }
    });

    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));
    addDocumentNonBlocking(siteDetailsCollectionRef, newSiteDetailData);
    
    toast({
      title: 'Site Detail Created',
      description: `A new site detail for ${selectedClient.name} has been created.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/site-details');
  };

  async function onSubmit(values: z.infer<typeof siteDetailSchema>) {
    const optionalFields: (keyof z.infer<typeof siteDetailSchema>)[] = ['address', 'contactPerson', 'contactPhone', 'notes', 'mccId', 'totalCameras', 'totalNvrs', 'siteType', 'amcType', 'entityStatus'];
    
    const hasEmptyFields = optionalFields.some(field => {
      const value = values[field];
      return !value && value !== 0;
    });
    
    if (hasEmptyFields) {
      setPendingData(values);
      setShowWarning(true);
    } else {
      await proceedWithSubmit(values);
    }
  }

  const isLoading = isClientsLoading || isProjectsLoading || isAuthLoading || isAmcsLoading;
  const canManage = profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'staff';
  const canVerify = profile?.role === 'admin' || profile?.role === 'manager';

  useEffect(() => {
    if (!isAuthLoading && !canManage) {
        toast({ variant: 'destructive', title: 'Permission Denied' });
        router.push('/dashboard');
    }
  }, [isAuthLoading, canManage, router, toast]);

  if (isLoading || !canManage) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/site-details">
                <ArrowLeft />
                Back to Site Details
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
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/site-details">
                <ArrowLeft />
                Back to Site Details
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle className="font-headline text-2xl">Create New Site Detail</CardTitle>
                        <CardDescription>
                            Fill in the details to create a new site detail.
                        </CardDescription>
                    </div>
                    <div className="flex items-center gap-6">
                        <FormField
                            control={form.control}
                            name="operationalStatus"
                            render={({ field }) => (
                            <FormItem className="w-32">
                                <FormLabel>Operation Status</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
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
                        {canVerify && (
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
                       <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Site Name</FormLabel>
                                <FormControl>
                                    <Input placeholder="e.g. Downtown Office" {...field} className="h-10" />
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
                                    <Button variant="outline" size="icon" asChild type="button" className="h-10 w-10 shrink-0">
                                      <Link href="/clients/new">
                                        <PlusCircle className="h-4 w-4" />
                                      </Link>
                                    </Button>
                                </div>
                                <FormMessage />
                            </FormItem>
                            )}
                        />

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
                                            >
                                                {field.value
                                                    ? siteTypes.find(
                                                        (type) => type === field.value
                                                    )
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
                                                disabled={!selectedClientId}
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

                        <FormField
                            control={form.control}
                            name="contactPerson"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>On-site Contact (Optional)</FormLabel>
                                <FormControl>
                                    <Input placeholder="John Doe" {...field} className="h-10" />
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
                                    <Input placeholder="+971 50 123 4567" {...field} className="h-10" />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="address"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Address (Optional)</FormLabel>
                                <FormControl>
                                    <Input placeholder="123 Main St, Dubai, UAE" {...field} className="h-10" />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="grid gap-2">
                            <FormLabel>Location (Optional)</FormLabel>
                            <div className="flex items-center gap-4 h-10">
                                <Button variant="outline" type="button" onClick={handlePinLocation} className="h-10 flex-1">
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
                                                className={cn("h-10", amcType === 'ADMCC' && "bg-muted")}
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
                                            <Input type="number" min="0" placeholder="0" value={field.value ?? ''} onChange={field.onChange} className="h-10" />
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
                            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {form.formState.isSubmitting ? 'Saving Progress...' : 'Create Site Detail'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
    <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Incomplete Fields</AlertDialogTitle>
                <AlertDialogDescription>
                    Some optional fields are empty. Are you sure you want to continue?
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setPendingData(null)}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={async () => {
                    if (pendingData) {
                        await proceedWithSubmit(pendingData);
                    }
                }}>
                    Continue
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
