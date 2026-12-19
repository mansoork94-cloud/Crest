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
import { ArrowLeft, Check, ChevronsUpDown, MapPin, X, Lock, Loader2, Building2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, SiteDetail, SiteDetailType, AMCType, AMC } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import { apiUpdateDoc } from '@/lib/api-mutations';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const siteDetailSchema = z.object({
  name: z.string().min(1, { message: 'Please enter a site name.' }),
  clientId: z.string().optional().nullable().or(z.literal('')),
  projectId: z.string().optional().nullable().or(z.literal('')),
  siteType: z.enum(['CCTV', 'Networking', 'Both']).optional().nullable().or(z.literal('')),
  amcType: z.enum(['ADMCC', 'SIRA', 'NONE', 'non ADMCC']).optional().nullable().or(z.literal('')),
  entityStatus: z.string().optional().nullable(),
  verificationStatus: z.enum(['Verified', 'Unverified']).optional().default('Unverified'),
  operationalStatus: z.enum(['Open', 'Closed']).optional().default('Open'),
  address: z.string().optional().nullable(),
  latitude: z.union([z.number(), z.string(), z.null(), z.undefined()]).transform(val => {
    if (val === null || val === undefined || val === '') return undefined;
    const num = Number(val);
    return isNaN(num) ? undefined : num;
  }),
  longitude: z.union([z.number(), z.string(), z.null(), z.undefined()]).transform(val => {
    if (val === null || val === undefined || val === '') return undefined;
    const num = Number(val);
    return isNaN(num) ? undefined : num;
  }),
  contactPerson: z.string().optional().nullable(),
  contactPhone: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  mccId: z.string().optional().nullable(),
  totalCameras: z.union([z.number(), z.string(), z.null(), z.undefined()]).transform(val => {
    if (val === null || val === undefined || val === '') return 0;
    const num = Number(val);
    return isNaN(num) ? 0 : num;
  }),
  totalNvrs: z.union([z.number(), z.string(), z.null(), z.undefined()]).transform(val => {
    if (val === null || val === undefined || val === '') return 0;
    const num = Number(val);
    return isNaN(num) ? 0 : num;
  }),
});

const siteTypes: SiteDetailType[] = ['CCTV', 'Networking', 'Both'];
const amcTypes: AMCType[] = ['ADMCC', 'SIRA', 'NONE'];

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

  const projectClients = useMemo(() => {
    if (!clients || !projects) return [];
    const projectClientIds = new Set(
      projects.map((p) => p.clientId).filter((id): id is string => Boolean(id))
    );
    if (siteDetail?.clientId) {
      projectClientIds.add(siteDetail.clientId);
    }
    return clients
      .filter((c) => projectClientIds.has(c.id))
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
  }, [clients, projects, siteDetail?.clientId]);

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
      const rawAmc = siteDetail.amcType as string | undefined;
      const normalizedAmc: AMCType | undefined = 
        rawAmc === 'non ADMCC' ? 'NONE' :
        (rawAmc === 'ADMCC' || rawAmc === 'SIRA' || rawAmc === 'NONE') ? rawAmc : undefined;

      const rawSiteType = siteDetail.siteType as SiteDetailType | undefined;
      const normalizedSiteType = (rawSiteType === 'CCTV' || rawSiteType === 'Networking' || rawSiteType === 'Both') ? rawSiteType : undefined;

      form.reset({
        name: siteDetail.name || '',
        clientId: siteDetail.clientId || '',
        projectId: siteDetail.projectId || '',
        siteType: normalizedSiteType,
        amcType: normalizedAmc,
        entityStatus: siteDetail.entityStatus || '',
        verificationStatus: siteDetail.verificationStatus || 'Unverified',
        operationalStatus: siteDetail.operationalStatus || 'Open',
        address: siteDetail.address || '',
        latitude: siteDetail.latitude ?? undefined,
        longitude: siteDetail.longitude ?? undefined,
        contactPerson: siteDetail.contactPerson || '',
        contactPhone: siteDetail.contactPhone || '',
        notes: siteDetail.notes || '',
        mccId: siteDetail.mccId || '',
        totalCameras: siteDetail.totalCameras ?? 0,
        totalNvrs: siteDetail.totalNvrs ?? 0,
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
    const clientName = selectedClient ? selectedClient.name : (siteDetail.clientName || '');
    const selectedProject = projects?.find(p => p.id === values.projectId);

    const siteDetailDocRef = doc(firestore, 'siteDetails', siteDetail.id);

    const rawAmc = values.amcType;
    const normalizedAmc = (rawAmc === 'non ADMCC' ? 'NONE' : rawAmc) as AMCType | undefined;
    
    const updatedData: Record<string, any> = {
      name: values.name,
      clientId: values.clientId,
      clientName: clientName,
      projectId: values.projectId || '',
      projectName: selectedProject?.name || siteDetail.projectName || '',
      siteType: values.siteType || null,
      amcType: values.siteType === 'CCTV' ? (normalizedAmc || null) : null,
      entityStatus: values.entityStatus || '',
      verificationStatus: values.verificationStatus || 'Unverified',
      operationalStatus: values.operationalStatus || 'Open',
      address: values.address || '',
      contactPerson: values.contactPerson || '',
      contactPhone: values.contactPhone || '',
      notes: values.notes || '',
      mccId: values.mccId || '',
      totalCameras: values.totalCameras ?? 0,
      totalNvrs: values.totalNvrs ?? 0,
    };

    if (values.latitude !== undefined) updatedData.latitude = values.latitude;
    if (values.longitude !== undefined) updatedData.longitude = values.longitude;

    Object.keys(updatedData).forEach(keyStr => {
      if (updatedData[keyStr] === undefined) {
        delete updatedData[keyStr];
      }
    });

    try {
      await apiUpdateDoc(`siteDetails/${siteDetail.id}`, updatedData);
      
      toast({
        title: 'Site Detail Updated',
        description: `The site detail for "${values.name}" has been updated.`,
      });
      router.push(`/site-details/${siteDetailId}`);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: err.message || 'Could not update site details.',
      });
    }
  }

  const onError = (errors: any) => {
    console.error("Form Validation Errors:", errors);
    const firstKey = Object.keys(errors)[0];
    const message = errors[firstKey]?.message || `Please check the ${firstKey} field.`;
    toast({
      variant: 'destructive',
      title: 'Validation Error',
      description: message,
    });
  };

  const isLoading = isSiteDetailLoading || isClientsLoading || isProjectsLoading || isAmcsLoading;
  const isAdminOrManager = profile?.role === 'admin' || profile?.role === 'manager';

  if (isLoading) {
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
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!siteDetail) {
    return <div className="p-6 text-center text-xs text-gray-500">Site detail not found</div>;
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={`Edit Site: ${siteDetail.name}`}
        subtitle={`Update details and configuration for ${siteDetail.name}.`}
        badge={isLocked ? 'Verified • Locked' : (siteType || siteDetail.operationalStatus || 'Open')}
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
        <form onSubmit={form.handleSubmit(onSubmit, onError)}>
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            {/* Header */}
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base font-bold text-gray-900">Site Configuration</CardTitle>
                      {isLocked && (
                        <Badge variant="destructive" className="gap-1 uppercase font-bold text-[9px] tracking-wider rounded-full px-2 py-0.5">
                          <Lock className="h-3 w-3" /> Locked - Verified
                        </Badge>
                      )}
                    </div>
                    <CardDescription className="text-xs text-gray-500">
                      {isLocked ? 'Site is verified and locked for editing.' : `Modify metadata, location, and technical parameters for ${siteDetail.name}.`}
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
                        <Select onValueChange={field.onChange} value={field.value} disabled={isLocked}>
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

                  {isAdminOrManager && (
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
                          <Input placeholder="e.g. Downtown Office" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" disabled={isLocked} />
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
                        <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal", !field.value && "text-muted-foreground")}
                                disabled={isLocked}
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
                                disabled={isLocked}
                              >
                                {field.value
                                  ? siteTypes.find(type => type === field.value)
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
                                disabled={isLocked || !selectedClientId || clientProjects.length === 0}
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
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No projects for this client.</CommandEmpty>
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
                          <Input placeholder="John Doe" {...field} value={field.value ?? ''} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" disabled={isLocked} />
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
                          <Input placeholder="+971 50 123 4567" {...field} value={field.value ?? ''} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" disabled={isLocked} />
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
                          <Input placeholder="123 Main St, Dubai, UAE" {...field} value={field.value ?? ''} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" disabled={isLocked} />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <div className="grid gap-1.5">
                    <FormLabel className="text-xs font-semibold text-gray-700">Location (Optional)</FormLabel>
                    <div className="flex items-center gap-2 h-9">
                      <Button variant="outline" type="button" onClick={handlePinLocation} className="h-9 flex-1 text-xs border-gray-200 hover:bg-emerald-50 hover:text-[#52ab76] rounded-lg" disabled={isLocked}>
                        <MapPin className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" />
                        Pin Current Location
                      </Button>
                      {latitude && longitude && (
                        <div className="text-xs text-gray-600 flex items-center gap-1.5 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-lg">
                          <span className="font-medium text-[#2e5b3e]">Pinned</span>
                          {!isLocked && (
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
                          )}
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
                            value={field.value || undefined}
                            className="flex items-center gap-6 pt-1"
                            disabled={isLocked}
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
                              value={field.value ?? ''}
                              readOnly={isLocked || amcType === 'ADMCC'}
                              className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white", (isLocked || amcType === 'ADMCC') && "bg-gray-50 text-gray-500")}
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
                            <Input type="number" min="0" placeholder="0" value={field.value ?? ''} onChange={field.onChange} className="h-9 text-xs rounded-lg border-gray-200 bg-white" disabled={isLocked} />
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
                          value={field.value ?? ''}
                          className="min-h-[90px] text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white"
                          disabled={isLocked}
                        />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />
              </div>

              {/* Action Buttons */}
              {(isAdminOrManager || !isLocked) && (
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
                    {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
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
