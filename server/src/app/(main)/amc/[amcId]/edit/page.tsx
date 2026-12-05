
'use client';

import { useState, useEffect } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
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
import { useFirestore, useCollection, useDoc, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  ArrowLeft, 
  Check, 
  ChevronsUpDown, 
  Loader2,
  Wrench,
  Building2,
  Calendar,
  ShieldCheck,
  DollarSign,
  Plus
} from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, AMCType, AMCStatus, AMC, AMCEntityStatus, SiteDetailType } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { generatePpmSchedules } from '@/lib/amc-utils';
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
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const amcSchema = z.object({
  name: z.string().min(1, { message: 'Please enter an AMC name.' }),
  clientId: z.string().min(1, { message: 'Please select a client.' }),
  amcType: z.enum(['ADMCC', 'SIRA', 'NONE'], { required_error: 'Please select an AMC type.' }),
  siteType: z.enum(['CCTV', 'Networking', 'Both']).optional(),
  mccId: z.string().optional(),
  totalCamera: z.coerce.number().min(0).optional(),
  totalNVR: z.coerce.number().min(0).optional(),
  startDate: z.string().min(1, { message: 'Please select a start date.' }),
  endDate: z.string().min(1, { message: 'Please select an end date.' }),
  contractValue: z.coerce.number().min(0, { message: 'Contract value must be non-negative.' }),
  details: z.string().optional(),
  status: z.enum(['active', 'expired', 'cancelled']),
  entityStatus: z.enum(['comply', 'non comply']).optional(),
  ppmFrequency: z.coerce.number().int().min(0, { message: 'PPM Frequency must be non-negative.' }),
}).refine(data => {
    if (data.amcType === 'ADMCC') {
        return !!data.mccId && data.mccId.length > 0;
    }
    return true;
}, {
    message: 'Entity ID is required for ADMCC type.',
    path: ['mccId'],
});

const amcTypes: AMCType[] = ['ADMCC', 'SIRA', 'NONE'];
const siteTypes: SiteDetailType[] = ['CCTV', 'Networking', 'Both'];
const amcStatuses: AMCStatus[] = ['active', 'expired', 'cancelled'];
const entityStatuses: AMCEntityStatus[] = ['comply', 'non comply'];

export default function EditAmcPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ amcId: string }>();
  const amcId = params.amcId;
  const { toast } = useToast();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openEntityStatusPopover, setOpenEntityStatusPopover] = useState(false);
  const [openSiteTypePopover, setOpenSiteTypePopover] = useState(false);
  const [showWarning, setShowWarning] = useState(false);
  const [pendingData, setPendingData] = useState<z.infer<typeof amcSchema> | null>(null);

  const amcRef = useMemoFirebase(() => {
    if (!firestore || !amcId) return null;
    return doc(firestore, 'amcs', amcId);
  }, [firestore, amcId]);
  const { data: amc, isLoading: isAmcLoading } = useDoc<AMC>(amcRef);
  
  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const form = useForm<z.infer<typeof amcSchema>>({
    resolver: zodResolver(amcSchema),
    defaultValues: {
      name: '',
      clientId: '',
      startDate: '',
      endDate: '',
      contractValue: 0,
      details: '',
      mccId: '',
      totalCamera: 0,
      totalNVR: 0,
      status: 'active',
      ppmFrequency: 0,
    },
  });
  
  useLeavePrompt(form.formState.isDirty);
  
  const amcType = form.watch('amcType');
  const selectedClientId = form.watch('clientId');

  useEffect(() => {
    if (amc) {
      form.reset({
        name: amc.name,
        clientId: amc.clientId || '',
        amcType: amc.amcType,
        siteType: amc.siteType || 'CCTV',
        mccId: amc.mccId || '',
        totalCamera: amc.totalCamera || 0,
        totalNVR: amc.totalNVR || 0,
        startDate: amc.startDate,
        endDate: amc.endDate,
        contractValue: amc.contractValue,
        details: amc.details || '',
        status: amc.status,
        entityStatus: amc.entityStatus || undefined,
        ppmFrequency: amc.ppmFrequency || 0,
      });
    }
  }, [amc, form]);

  // Autofill logic for ADMCC clients
  useEffect(() => {
    if (selectedClientId && clients && !isAmcLoading) {
      const client = clients.find(c => c.id === selectedClientId);
      if (client?.amcType === 'ADMCC') {
        form.setValue('amcType', 'ADMCC');
        form.setValue('siteType', 'CCTV');
        if (client.mccId) {
          form.setValue('mccId', client.mccId);
        }
      }
    }
  }, [selectedClientId, clients, form, isAmcLoading]);

  const proceedWithSubmit = async (values: z.infer<typeof amcSchema>) => {
    if (!firestore || !amc) return;

    const selectedClient = clients?.find(c => c.id === values.clientId);

    if (!selectedClient) {
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Invalid client selected.',
        });
        return;
    }

    const amcDocRef = doc(firestore, 'amcs', amc.id);
    
    const hasScheduleChanged = amc.startDate !== values.startDate ||
                                amc.endDate !== values.endDate ||
                                amc.ppmFrequency !== values.ppmFrequency;

    let ppmVisits = amc.ppmVisits || [];

    if (hasScheduleChanged) {
        const existingCompletedVisits = (amc.ppmVisits || []).filter(v => v.status !== 'Scheduled');
        const newScheduledVisits = generatePpmSchedules(values.startDate, values.endDate, values.ppmFrequency).map(visit => ({
            ...visit,
            id: `ppm-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
        }));
        ppmVisits = [...existingCompletedVisits, ...newScheduledVisits];
    }
    
    const allMemberUids = ppmVisits.flatMap(v => v.members?.map(m => m.uid) || []);
    const memberUids = [...new Set(allMemberUids)];

    const updatedAmcData = {
      ...values,
      clientName: selectedClient.name,
      ppmVisits,
      memberUids,
    };
    
    // Clean up undefined values before sending to Firestore
    Object.keys(updatedAmcData).forEach(key => {
      if ((updatedAmcData as any)[key] === undefined) {
        delete (updatedAmcData as any)[key];
      }
    });
    
    updateDocumentNonBlocking(amcDocRef, updatedAmcData);
    
    toast({
      title: 'AMC Updated',
      description: `The AMC for ${selectedClient.name} has been updated.`,
    });
    form.reset({}, { keepValues: true });
    router.push(`/amc/${amcId}`);
  };
  
  async function onSubmit(values: z.infer<typeof amcSchema>) {
    const optionalFields: (keyof z.infer<typeof amcSchema>)[] = ['details', 'mccId', 'totalCamera', 'totalNVR', 'entityStatus'];
    
    const hasEmptyFields = optionalFields.some(field => {
      const value = values[field];
      if (values.amcType !== 'ADMCC' && ['mccId', 'totalCamera', 'totalNVR', 'entityStatus'].includes(field)) {
        return false;
      }
      return value === undefined || value === '' || value === null;
    });
    
    if (hasEmptyFields) {
      setPendingData(values);
      setShowWarning(true);
    } else {
      await proceedWithSubmit(values);
    }
  }

  const isLoading = isClientsLoading || isAmcLoading;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4 px-5 sm:px-6">
            <Skeleton className="h-7 w-48 rounded-md" />
            <Skeleton className="h-4 w-64 mt-1.5 rounded-md" />
          </CardHeader>
          <CardContent className="space-y-5 pt-4">
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!amc) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="AMC Not Found"
          subtitle="The requested contract could not be loaded for editing."
          icon={<Wrench className="h-5 w-5" />}
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.back()}
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 p-8 text-center bg-white shadow-sm">
            <Wrench className="h-10 w-10 text-gray-400 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-gray-900">AMC Not Found</h2>
            <p className="text-xs text-gray-500 mt-1">The requested contract could not be loaded for editing.</p>
        </Card>
      </div>
    );
  }
  
  const entityStatusOptions = entityStatuses.map(status => ({
    value: status,
    label: status.charAt(0).toUpperCase() + status.slice(1)
  }));

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Edit AMC Contract"
        subtitle={`Update contract details for ${amc.clientName}.`}
        badge={amc.status}
        icon={<Wrench className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.back()}
            className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back to Contract Details
          </Button>
        }
      />

      <Form {...form}>
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4 px-5 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold text-gray-900 tracking-tight flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <Wrench className="h-4 w-4" />
                  </div>
                  Contract Configuration
                </CardTitle>
                <CardDescription className="text-xs text-gray-500 mt-1">
                  Modify contract parameters for <strong className="text-gray-700">{amc.name}</strong>
                </CardDescription>
              </div>

              {/* Quick Contract Type Selector Pill */}
              <FormField
                control={form.control}
                name="amcType"
                render={({ field }) => (
                  <FormItem className="space-y-1 shrink-0">
                    <FormLabel className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">Contract Type</FormLabel>
                    <FormControl>
                      <RadioGroup
                        onValueChange={field.onChange}
                        value={field.value}
                        className="flex items-center gap-1.5 bg-gray-100/70 p-1 rounded-lg border border-gray-200/50"
                      >
                        {amcTypes.map(type => (
                          <FormItem key={type} className="flex items-center space-y-0">
                            <FormControl>
                              <RadioGroupItem value={type} className="sr-only" />
                            </FormControl>
                            <FormLabel className={cn(
                              "cursor-pointer text-xs font-bold px-3 py-1.5 rounded-md transition-all",
                              field.value === type 
                                ? "bg-white text-[#2e5b3e] shadow-2xs" 
                                : "text-gray-600 hover:text-gray-900"
                            )}>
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
            </div>
          </CardHeader>

          <CardContent className="p-5 sm:p-6">
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              
              {/* Section 1: Overview */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Building2 className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">1. Contract & Client Overview</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">AMC Contract Name *</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="e.g. Annual CCTV Maintenance 2026" 
                            {...field} 
                            className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500"
                          />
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
                        <FormLabel className="text-xs font-semibold text-gray-700">Client Organization *</FormLabel>
                        <div className="flex items-center gap-2">
                          <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn(
                                    "w-full justify-between h-9 px-3 text-xs rounded-lg border-gray-200 font-normal",
                                    !field.value && "text-gray-400"
                                  )}
                                >
                                  {field.value
                                    ? clients?.find(client => client.id === field.value)?.name
                                    : "Select a client..."}
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                              <Command>
                                <CommandInput placeholder="Search client organization..." className="h-9 text-xs" />
                                <CommandList>
                                  <CommandEmpty className="py-2.5 text-center text-xs text-gray-500">No client found.</CommandEmpty>
                                  <CommandGroup>
                                    {clients?.map(client => (
                                      <CommandItem
                                        value={client.name}
                                        key={client.id}
                                        className="text-xs rounded-lg cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("clientId", client.id === field.value ? "" : client.id);
                                          setOpenClientPopover(false);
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

                          <Button variant="outline" size="icon" asChild type="button" className="h-9 w-9 rounded-lg border-gray-200 shrink-0 hover:bg-emerald-50 hover:text-[#52ab76]">
                            <Link href="/clients/new" title="Create New Client">
                              <Plus className="h-4 w-4" />
                            </Link>
                          </Button>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 2: Validity & Scope */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Calendar className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">2. Contract Validity & Scope</h3>
                </div>

                <div className={cn("grid grid-cols-1 gap-4", amcType === 'NONE' ? "md:grid-cols-3" : "md:grid-cols-2")}>
                  {amcType === 'NONE' && (
                    <FormField
                      control={form.control}
                      name="siteType"
                      render={({ field }) => (
                        <FormItem className="flex flex-col">
                          <FormLabel className="text-xs font-semibold text-gray-700">Site Type</FormLabel>
                          <Popover open={openSiteTypePopover} onOpenChange={setOpenSiteTypePopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 font-normal", !field.value && "text-gray-400")}
                                >
                                  {field.value || "Select site scope"}
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                              <Command>
                                <CommandList>
                                  <CommandGroup>
                                    {siteTypes.map((type) => (
                                      <CommandItem
                                        value={type}
                                        key={type}
                                        className="text-xs rounded-lg cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("siteType", type === field.value ? undefined : type);
                                          setOpenSiteTypePopover(false);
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
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}

                  <FormField
                    control={form.control}
                    name="startDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Contract Start Date *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-9 text-xs rounded-lg border-gray-200" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="endDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Contract End Date *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-9 text-xs rounded-lg border-gray-200" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 3: ADMCC Specifications */}
              {amcType === 'ADMCC' && (
                <div className="space-y-4 bg-emerald-50/40 p-4 rounded-xl border border-emerald-100">
                  <div className="flex items-center gap-2 pb-2 border-b border-emerald-200/60">
                    <ShieldCheck className="h-4 w-4 text-[#52ab76]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">3. ADMCC Compliance Specifications</h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="mccId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">MCC / Entity ID *</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="Entity ID autofilled from client profile" 
                              {...field} 
                              value={field.value ?? ''} 
                              readOnly 
                              className="h-9 text-xs rounded-lg bg-white/80 border-emerald-200 font-mono font-bold text-[#2e5b3e]" 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="totalCamera"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Total Registered Cameras</FormLabel>
                          <FormControl>
                            <Input type="number" min="0" placeholder="0" {...field} value={field.value ?? ''} className="h-9 text-xs rounded-lg bg-white border-gray-200" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="totalNVR"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Total Registered NVRs</FormLabel>
                          <FormControl>
                            <Input type="number" min="0" placeholder="0" {...field} value={field.value ?? ''} className="h-9 text-xs rounded-lg bg-white border-gray-200" />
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
                          <FormLabel className="text-xs font-semibold text-gray-700">Entity Status</FormLabel>
                          <Popover open={openEntityStatusPopover} onOpenChange={setOpenEntityStatusPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn("w-full justify-between h-9 text-xs rounded-lg bg-white border-gray-200 font-normal", !field.value && "text-gray-400")}
                                >
                                  {field.value
                                    ? entityStatusOptions.find(option => option.value === field.value)?.label
                                    : "Select compliance status"}
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                              <Command>
                                <CommandList>
                                  <CommandEmpty className="py-2.5 text-center text-xs text-gray-500">No status option found.</CommandEmpty>
                                  <CommandGroup>
                                    {entityStatusOptions.map(option => (
                                      <CommandItem
                                        value={option.label}
                                        key={option.value}
                                        className="text-xs rounded-lg cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("entityStatus", option.value === field.value ? undefined : option.value);
                                          setOpenEntityStatusPopover(false);
                                        }}
                                      >
                                        <Check
                                          className={cn(
                                            "mr-2 h-3.5 w-3.5 text-[#52ab76]",
                                            option.value === field.value ? "opacity-100" : "opacity-0"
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
              )}

              {/* Section 4: Financial & PPM Configuration */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <DollarSign className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">
                    {amcType === 'ADMCC' ? '4. Financial & Maintenance Configuration' : '3. Financial & Maintenance Configuration'}
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="contractValue"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Contract Value (AED)</FormLabel>
                        <FormControl>
                          <Input type="number" min="0" placeholder="0.00" {...field} className="h-9 text-xs rounded-lg border-gray-200" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="ppmFrequency"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">PPM Frequency (Visits / Year)</FormLabel>
                        <FormControl>
                          <Input type="number" min="0" placeholder="e.g. 4" {...field} className="h-9 text-xs rounded-lg border-gray-200" />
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
                        <FormLabel className="text-xs font-semibold text-gray-700">Contract Status *</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="h-9 text-xs rounded-lg border-gray-200">
                              <SelectValue placeholder="Select status" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="rounded-xl">
                            {amcStatuses.map(status => (
                              <SelectItem key={status} value={status} className="capitalize text-xs rounded-lg">
                                {status}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="details"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-gray-700">Contract Details / Notes (Optional)</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Enter any additional scope instructions, special requirements, or terms..." 
                          {...field} 
                          value={field.value ?? ''} 
                          className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 min-h-[90px]"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm"
                  onClick={() => router.back()}
                  className="h-9 text-xs font-semibold rounded-lg border-gray-200"
                >
                  Cancel
                </Button>

                <Button 
                  type="submit" 
                  disabled={form.formState.isSubmitting}
                  className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
                >
                  {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </Form>

      {/* Confirmation Warning Dialog for Incomplete Fields */}
      <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-gray-900">Incomplete Optional Fields</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-500">
              Some optional fields (such as asset counts or contract notes) are empty. Would you like to proceed with saving changes anyway?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingData(null)} className="rounded-lg text-xs font-semibold">
              Review Form
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={async () => {
                if (pendingData) {
                  await proceedWithSubmit(pendingData);
                }
              }}
              className="rounded-lg text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white"
            >
              Proceed & Save
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
