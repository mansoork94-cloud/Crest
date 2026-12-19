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
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, MapPin, X, Loader2, Building2, Video, FileText, Compass, Plus } from 'lucide-react';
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
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const siteDetailSchema = z.object({
  name: z.string().min(1, { message: 'Please enter a site name.' }),
  clientId: z.string().min(1, { message: 'Please select a client.' }),
  projectId: z.string().optional(),
  siteType: z.enum(['CCTV', 'Networking', 'Both']).optional(),
  amcType: z.enum(['ADMCC', 'SIRA', 'NONE']).optional(),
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
const amcTypes: AMCType[] = ['ADMCC', 'SIRA', 'NONE'];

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

  const projectClients = useMemo(() => {
    if (!clients || !projects) return [];
    const projectClientIds = new Set(
      projects.map((p) => p.clientId).filter((id): id is string => Boolean(id))
    );
    return clients
      .filter((c) => projectClientIds.has(c.id))
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
  }, [clients, projects]);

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
  const canManage = profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'office-staff' || profile?.role === 'project staff';
  const canVerify = profile?.role === 'admin' || profile?.role === 'manager';

  useEffect(() => {
    if (!isAuthLoading && !canManage) {
      toast({ variant: 'destructive', title: 'Permission Denied' });
      router.push('/dashboard');
    }
  }, [isAuthLoading, canManage, router, toast]);

  if (isLoading || !canManage) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <Skeleton className="h-6 w-48" />
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Create New Site Detail"
        subtitle="Configure location metadata, CCTV settings, and technical contact details."
        badge={siteType || 'New Site'}
        icon={<Building2 className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            onClick={() => router.back()}
            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Site Details
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            {/* Header */}
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-bold text-gray-900">Site Configuration</CardTitle>
                    <CardDescription className="text-xs text-gray-500">
                      Set operational status, client association, and technical parameters.
                    </CardDescription>
                  </div>
                </div>

                <div className="flex items-center gap-4 self-end sm:self-auto">
                  <FormField
                    control={form.control}
                    name="operationalStatus"
                    render={({ field }) => (
                      <FormItem className="space-y-0 flex items-center gap-2">
                        <FormLabel className="text-xs font-semibold text-gray-600">Ops Status:</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="h-8 text-xs rounded-lg border-gray-200 w-28 bg-white">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="text-xs rounded-xl">
                            <SelectItem value="Open" className="text-xs">Open</SelectItem>
                            <SelectItem value="Closed" className="text-xs">Closed</SelectItem>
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
                        <FormItem className="space-y-0 flex items-center gap-2 border-l border-gray-200 pl-4">
                          <FormLabel className={cn("text-xs font-bold uppercase", field.value === 'Verified' ? "text-[#52ab76]" : "text-gray-500")}>
                            {field.value}
                          </FormLabel>
                          <FormControl>
                            <Switch
                              checked={field.value === 'Verified'}
                              onCheckedChange={(checked) => field.onChange(checked ? 'Verified' : 'Unverified')}
                              className="data-[state=checked]:bg-[#52ab76]"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: General Information */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">1</span>
                  General Information
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Site Name *</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Downtown Office" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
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
                        <FormLabel className="text-xs font-semibold text-gray-700">Client *</FormLabel>
                        <div className="flex items-center gap-2">
                          <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal", !field.value && "text-muted-foreground")}
                                >
                                  {field.value
                                    ? projectClients.find(client => client.id === field.value)?.name || clients?.find(client => client.id === field.value)?.name
                                    : "Select a project client"}
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                              <Command>
                                <CommandInput placeholder="Search project clients..." className="text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs py-2 text-center text-gray-500">No project client found.</CommandEmpty>
                                  <CommandGroup>
                                    {projectClients.map(client => (
                                      <CommandItem
                                        value={`${client.name} ${client.companyName || ''} ${client.id}`}
                                        key={client.id}
                                        className="text-xs cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("clientId", client.id === field.value ? "" : client.id)
                                          setOpenClientPopover(false)
                                        }}
                                      >
                                        <Check
                                          className={cn(
                                            "mr-2 h-3.5 w-3.5 text-[#52ab76]",
                                            client.id === field.value ? "opacity-100" : "opacity-0"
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
                          <Button variant="outline" size="icon" asChild type="button" className="h-9 w-9 shrink-0 border-gray-200 hover:bg-emerald-50 rounded-lg">
                            <Link href="/clients/new">
                              <Plus className="h-4 w-4 text-[#52ab76]" />
                            </Link>
                          </Button>
                        </div>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="siteType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Site Type (Optional)</FormLabel>
                        <Popover open={openSiteTypePopover} onOpenChange={setOpenSiteTypePopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal", !field.value && "text-muted-foreground")}
                              >
                                {field.value
                                  ? siteTypes.find((type) => type === field.value)
                                  : "Select a site type"}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                            <Command>
                              <CommandList>
                                <CommandGroup>
                                  {siteTypes.map((type) => (
                                    <CommandItem
                                      value={type}
                                      key={type}
                                      className="text-xs cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("siteType", type === field.value ? undefined : type)
                                        setOpenSiteTypePopover(false)
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-3.5 w-3.5 text-[#52ab76]",
                                          type === field.value ? "opacity-100" : "opacity-0"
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
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal", !field.value && "text-muted-foreground")}
                                disabled={!selectedClientId}
                              >
                                {field.value
                                  ? clientProjects.find(project => project.id === field.value)?.name
                                  : !selectedClientId ? "Select a client first" : "Select a project"}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                            <Command>
                              <CommandInput placeholder="Search projects..." className="text-xs" />
                              <CommandList>
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No projects found for this client.</CommandEmpty>
                                <CommandGroup>
                                  {clientProjects.map(project => (
                                    <CommandItem
                                      value={project.name}
                                      key={project.id}
                                      className="text-xs cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("projectId", project.id === field.value ? "" : project.id)
                                        setOpenProjectPopover(false)
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-3.5 w-3.5 text-[#52ab76]",
                                          project.id === field.value ? "opacity-100" : "opacity-0"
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
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="contactPerson"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">On-site Contact (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="John Doe" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="contactPhone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Contact Phone (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="+971 50 123 4567" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Address (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="123 Main St, Dubai, UAE" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <div className="grid gap-1.5">
                    <FormLabel className="text-xs font-semibold text-gray-700">Location (Optional)</FormLabel>
                    <div className="flex items-center gap-2 h-9">
                      <Button variant="outline" type="button" onClick={handlePinLocation} className="h-9 flex-1 text-xs border-gray-200 hover:bg-emerald-50 hover:text-[#52ab76] rounded-lg">
                        <MapPin className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" />
                        Pin Current Location
                      </Button>
                      {latitude && longitude && (
                        <div className="text-xs text-gray-600 flex items-center gap-1.5 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-lg">
                          <span className="font-medium text-[#2e5b3e]">Pinned</span>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-5 w-5 hover:bg-emerald-100 rounded" 
                            type="button" 
                            onClick={() => {
                              form.setValue('latitude', undefined);
                              form.setValue('longitude', undefined);
                            }}
                          >
                            <X className="h-3 w-3 text-emerald-700"/>
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Technical & CCTV Details */}
              {siteType === 'CCTV' && (
                <div className="space-y-4 pt-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">2</span>
                    Technical & CCTV Details
                  </h3>

                  <FormField
                    control={form.control}
                    name="amcType"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-xs font-semibold text-gray-700">CCTV Type</FormLabel>
                        <FormControl>
                          <RadioGroup
                            onValueChange={field.onChange}
                            value={field.value}
                            className="flex items-center gap-6 pt-1"
                          >
                            {amcTypes.map((type) => (
                              <FormItem key={type} className="flex items-center space-x-2 space-y-0 cursor-pointer">
                                <FormControl>
                                  <RadioGroupItem value={type} className="text-[#52ab76] border-gray-300 focus:ring-[#52ab76]" />
                                </FormControl>
                                <FormLabel className="font-medium text-xs text-gray-700 cursor-pointer">
                                  {type}
                                </FormLabel>
                              </FormItem>
                            ))}
                          </RadioGroup>
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="mccId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Entity ID (Optional)</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="Enter Entity ID" 
                              {...field} 
                              readOnly={amcType === 'ADMCC'}
                              className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white", amcType === 'ADMCC' && "bg-gray-50 text-gray-500")}
                            />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="entityStatus"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Entity Status (Optional)</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="Autofilled from AMC" 
                              {...field} 
                              value={field.value ?? ''} 
                              readOnly 
                              className="h-9 text-xs rounded-lg border-gray-200 bg-gray-50 text-gray-500 capitalize" 
                            />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="totalCameras"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Total Cameras</FormLabel>
                          <FormControl>
                            <Input type="number" min="0" placeholder="0" value={field.value ?? ''} readOnly className="h-9 text-xs rounded-lg border-gray-200 bg-gray-50 text-gray-500" />
                          </FormControl>
                          <FormDescription className="text-[11px] text-gray-400">Automatically calculated from camera inventory.</FormDescription>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="totalNvrs"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Total NVRs</FormLabel>
                          <FormControl>
                            <Input type="number" min="0" placeholder="0" value={field.value ?? ''} onChange={field.onChange} className="h-9 text-xs rounded-lg border-gray-200 bg-white" />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              )}

              {/* Section 3: Additional Notes */}
              <div className="space-y-4 pt-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">{siteType === 'CCTV' ? '3' : '2'}</span>
                  Additional Notes
                </h3>

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-gray-700">Notes (Optional)</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Enter any additional details, access codes, or site instructions..." 
                          {...field} 
                          className="min-h-[90px] text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white"
                        />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => router.back()}
                  className="h-9 text-xs font-semibold rounded-lg border-gray-200 hover:bg-gray-50"
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={form.formState.isSubmitting}
                  className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg h-9 px-6 text-xs font-bold shadow-xs transition-colors"
                >
                  {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  {form.formState.isSubmitting ? 'Saving Progress...' : 'Create Site Detail'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </Form>

      {/* Warning Dialog */}
      <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent className="rounded-xl max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-gray-900">Incomplete Fields</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-500">
              Some optional fields are empty. Are you sure you want to proceed with creation?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingData(null)} className="h-8 text-xs font-semibold rounded-lg">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={async () => {
                if (pendingData) {
                  await proceedWithSubmit(pendingData);
                }
              }} 
              className="h-8 text-xs font-semibold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white"
            >
              Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
