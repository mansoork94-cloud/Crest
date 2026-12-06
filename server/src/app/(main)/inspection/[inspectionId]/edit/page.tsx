'use client';

import { useState, useMemo, useEffect } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth, useCollection } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown, Calendar, Loader2, ShieldCheck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Inspection, UserProfile, InspectionStatus, AMCType, AMC, Client, InspectionResult } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import InspectionMembers from '@/components/inspections/inspection-members';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const inspectionItemSchema = z.object({
  id: z.string(),
  category: z.string(),
  item: z.string(),
  status: z.enum(['OK', 'Needs Repair', 'Needs Replacement', 'N/A']),
  comment: z.string().optional(),
});

const inspectionEditSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  date: z.string().min(1, 'Date is required.'),
  clientId: z.string().min(1, 'Client is required.'),
  status: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled']),
  result: z.enum(['Complied', 'Failed']).optional(),
  inspectionType: z.enum(['ADMCC', 'SIRA', 'NONE']).optional(),
  admccInspectorName: z.string().optional(),
  admccInspectorMobile: z.string().optional(),
  siteId: z.string().optional(),
  mccId: z.string().optional(),
  summary: z.string().optional(),
  items: z.array(inspectionItemSchema),
}).refine((data) => {
  if (data.status === 'Completed' && !data.result) {
    return false;
  }
  return true;
}, {
  message: "Result is required when status is Completed.",
  path: ["result"],
});

const inspectionStatuses: InspectionStatus[] = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
const inspectionResults: InspectionResult[] = ['Complied', 'Failed'];
const inspectionTypes: AMCType[] = ['ADMCC', 'SIRA', 'NONE'];

const statusOptions = inspectionStatuses.map(status => ({
  value: status,
  label: status.charAt(0).toUpperCase() + status.slice(1)
}));

export default function EditInspectionPage() {
  const params = useParams<{ inspectionId: string }>();
  const { inspectionId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile } = useAuth();
  
  const [openAmcPopover, setOpenAmcPopover] = useState(false);
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openMccIdPopover, setOpenMccIdPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);

  const inspectionRef = useMemoFirebase(() => (firestore ? doc(firestore, 'inspections', inspectionId) : null), [firestore, inspectionId]);
  const { data: inspection, isLoading: isInspectionLoading } = useDoc<Inspection>(inspectionRef);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);
  
  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const form = useForm<z.infer<typeof inspectionEditSchema>>({
    resolver: zodResolver(inspectionEditSchema),
    defaultValues: {
      title: '',
      clientId: '',
      date: '',
      status: 'Scheduled',
      items: [],
      summary: '',
      inspectionType: 'ADMCC',
      admccInspectorName: '',
      admccInspectorMobile: '',
    },
  });

  const inspectionType = form.watch('inspectionType');
  const selectedMccId = form.watch('mccId');
  const selectedSiteId = form.watch('siteId');
  const status = form.watch('status');

  const mccIdOptions = useMemo(() => {
    if (!amcs) return [];
    const ids = amcs
        .filter(amc => amc.amcType === 'ADMCC' && amc.mccId)
        .map(amc => amc.mccId!);
    return [...new Set(ids)];
  }, [amcs]);

  useEffect(() => {
    if (inspection) {
      form.reset({
        ...inspection,
        clientId: inspection.clientId || '',
        admccInspectorName: inspection.admccInspectorName || '',
        admccInspectorMobile: inspection.admccInspectorMobile || '',
      });
    }
  }, [inspection, form]);
  
  useEffect(() => {
    if (inspectionType !== 'ADMCC') {
        form.setValue('siteId', '');
        form.setValue('mccId', '');
    }
  }, [inspectionType, form]);

  useEffect(() => {
    if (inspectionType === 'ADMCC' && selectedMccId) {
        const amc = amcs?.find(a => a.mccId === selectedMccId);
        if(amc && amc.id !== form.getValues('siteId')) {
          form.setValue('title', amc.name);
          form.setValue('siteId', amc.id);
          form.setValue('clientId', amc.clientId);
        }
    }
  }, [selectedMccId, inspectionType, amcs, form]);

  useEffect(() => {
    if (inspectionType === 'ADMCC' && selectedSiteId) {
        const amc = amcs?.find(a => a.id === selectedSiteId);
        if (amc) {
            if (amc.mccId !== form.getValues('mccId')) {
                form.setValue('mccId', amc.mccId || '');
            }
            form.setValue('clientId', amc.clientId);
        }
    }
  }, [selectedSiteId, inspectionType, amcs, form]);

  const currentUserRole = useMemo(() => {
    if (!profile || !inspection || !Array.isArray(inspection.inspectors)) return null;
    return inspection.inspectors.find(i => i.uid === profile.uid)?.role;
  }, [profile, inspection]);

  const canEdit = useMemo(() => {
    if (!profile || !inspection) return false;
    if (profile.role === 'admin' || profile.role === 'manager') return true;
    return currentUserRole === 'owner' || currentUserRole === 'editor';
  }, [profile, inspection, currentUserRole]);
  
  useLeavePrompt(form.formState.isDirty && canEdit);

  useEffect(() => {
    if (!isInspectionLoading && inspection && !canEdit && currentUserRole !== 'viewer') {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to view this inspection.',
      });
      router.push(`/inspection`);
    }
  }, [canEdit, isInspectionLoading, inspection, router, toast, currentUserRole]);

  async function onSubmit(values: z.infer<typeof inspectionEditSchema>) {
    if (!firestore || !inspection || !profile) return;

    const updatedInspectionData = {
        title: values.title,
        clientId: values.clientId,
        date: values.date,
        status: values.status,
        result: values.status === 'Completed' ? values.result : null,
        inspectionType: values.inspectionType,
        admccInspectorName: values.admccInspectorName || '',
        admccInspectorMobile: values.admccInspectorMobile || '',
        siteId: values.siteId || values.title,
        siteName: values.title,
        mccId: values.mccId,
        summary: values.summary || '',
        items: values.items,
        updatedAt: new Date().toISOString(),
        updatedByUid: profile.uid,
        updatedByName: profile.displayName || profile.email,
    };
    
    updateDocumentNonBlocking(inspectionRef!, updatedInspectionData);
    
    toast({
      title: 'Inspection Updated',
      description: `The inspection for ${values.title} has been saved.`,
    });
    form.reset(values);
    router.push(`/inspection`);
  }

  const isLoading = isInspectionLoading || isAmcsLoading || isClientsLoading;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }
  
  if (!inspection) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Inspection Not Found"
          subtitle="The requested inspection record could not be located."
          icon={<ShieldCheck className="h-5 w-5" />}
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
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-8 text-center text-sm text-gray-500">
          Inspection not found.
        </Card>
      </div>
    );
  }

  return (
    <div className={cn('mx-auto', isManagerOrAdmin ? 'space-y-5 pb-12 max-w-7xl p-3 sm:p-5' : 'space-y-3 pb-6 max-w-6xl p-2.5 sm:p-4')}>
      <PageHeroBanner
        title={inspection.title || 'Edit Inspection'}
        subtitle="Update inspection details, compliance outcome, and assigned inspectors."
        badge={inspection.status}
        icon={<ShieldCheck className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.back()}
            className="rounded-xl h-8 px-3 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back
          </Button>
        }
      />

      <div className={cn('grid grid-cols-1 gap-5 items-start', isManagerOrAdmin && 'lg:grid-cols-12')}>
        <div className={cn(isManagerOrAdmin ? 'lg:col-span-8' : 'lg:col-span-12')}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
            <CardHeader className={cn('bg-[#fafcfb] border-b border-gray-100', isManagerOrAdmin ? 'py-3 px-4 sm:px-5' : 'py-2.5 px-4')}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-gray-900">Edit Inspection</CardTitle>
                    {isManagerOrAdmin && (
                      <CardDescription className="text-[11px] text-gray-500">Update details for this inspection record.</CardDescription>
                    )}
                  </div>
                </div>

                <FormField
                  control={form.control}
                  name="inspectionType"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <RadioGroup
                          onValueChange={field.onChange}
                          value={field.value}
                          className="flex items-center space-x-3 bg-white p-1.5 rounded-lg border border-gray-200/80"
                          disabled={!canEdit}
                        >
                          {inspectionTypes.map((type) => (
                            <FormItem key={type} className="flex items-center space-x-1.5 space-y-0 cursor-pointer">
                              <FormControl>
                                <RadioGroupItem value={type} className="text-[#52ab76]" />
                              </FormControl>
                              <FormLabel className="text-xs font-semibold text-gray-700 cursor-pointer">
                                {type}
                              </FormLabel>
                            </FormItem>
                          ))}
                        </RadioGroup>
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
            </CardHeader>

            <CardContent className={cn(isManagerOrAdmin ? 'p-4 sm:p-5 space-y-4' : 'p-3.5 sm:p-4 space-y-3')}>
              {/* Section 1: General Information */}
              <div>
                <h3 className={cn('text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-1', isManagerOrAdmin ? 'mb-3' : 'mb-2')}>
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">1</span>
                  General Information
                </h3>

                <div className={cn('grid grid-cols-1 gap-2.5', isManagerOrAdmin ? 'md:grid-cols-2' : 'md:grid-cols-12')}>
                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem className={cn(!isManagerOrAdmin && (inspectionType === 'ADMCC' ? 'md:col-span-4 space-y-1' : 'md:col-span-5 space-y-1'))}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Client Organization</FormLabel>
                        <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn('text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500', isManagerOrAdmin ? 'h-9' : 'h-8 px-2.5', !field.value && 'text-gray-400')}
                                disabled={!canEdit || inspectionType === 'ADMCC'}
                              >
                                <span className="truncate">{field.value ? clients?.find(c => c.id === field.value)?.name : "Select a client"}</span>
                                <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                              <CommandInput placeholder="Search client..." className="h-8 text-xs" />
                              <CommandList>
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No client found.</CommandEmpty>
                                <CommandGroup>
                                  {clients?.map(client => (
                                    <CommandItem key={client.id} value={client.name} onSelect={() => { form.setValue("clientId", client.id === field.value ? "" : client.id); setOpenClientPopover(false); }} className="text-xs">
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", client.id === field.value ? "opacity-100" : "opacity-0")} />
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
                    name="title"
                    render={({ field }) => (
                      <FormItem className={cn(!isManagerOrAdmin && (inspectionType === 'ADMCC' ? 'md:col-span-5 space-y-1' : 'md:col-span-7 space-y-1'))}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Inspection Site / Title</FormLabel>
                        {inspectionType === 'ADMCC' ? (
                          <Popover open={openAmcPopover} onOpenChange={setOpenAmcPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button variant="outline" role="combobox" className={cn('text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500', isManagerOrAdmin ? 'h-9' : 'h-8 px-2.5', !field.value && 'text-gray-400')} disabled={!canEdit}>
                                  <span className="truncate">{field.value ? amcs?.find(amc => amc.id === form.getValues('siteId'))?.name : "Select an ADMCC contract"}</span>
                                  <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                              <Command>
                                <CommandInput placeholder="Search contracts..." className="h-8 text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs py-2 text-center text-gray-500">No ADMCC contracts found.</CommandEmpty>
                                  <CommandGroup>
                                    {amcs?.filter(amc => amc.amcType === 'ADMCC').map(amc => (
                                      <CommandItem key={amc.id} value={amc.name} onSelect={() => { form.setValue("title", amc.name); form.setValue("siteId", amc.id); form.setValue("clientId", amc.clientId); setOpenAmcPopover(false); }} className="text-xs">
                                        <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", amc.id === form.getValues('siteId') ? "opacity-100" : "opacity-0")} />
                                        {amc.name}
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                        ) : (
                          <FormControl>
                            <Input placeholder="e.g. Quarterly Site Check" {...field} disabled={!canEdit} className={cn('text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400', isManagerOrAdmin ? 'h-9' : 'h-8')} />
                          </FormControl>
                        )}
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  {inspectionType === 'ADMCC' && (
                    <FormField
                      control={form.control}
                      name="mccId"
                      render={({ field }) => (
                        <FormItem className={cn(!isManagerOrAdmin && 'md:col-span-3 space-y-1')}>
                          <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Entity No</FormLabel>
                          <Popover open={openMccIdPopover} onOpenChange={setOpenMccIdPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button variant="outline" role="combobox" className={cn('text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500', isManagerOrAdmin ? 'h-9' : 'h-8 px-2.5', !field.value && 'text-gray-400')} disabled={!canEdit}>
                                  <span className="truncate">{field.value || "Select Entity No"}</span>
                                  <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                              <Command>
                                <CommandInput placeholder="Search Entity No..." className="h-8 text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs py-2 text-center text-gray-500">No Entity No found.</CommandEmpty>
                                  <CommandGroup>
                                    {mccIdOptions.map(id => (
                                      <CommandItem key={id} value={id} onSelect={() => { form.setValue("mccId", id === field.value ? "" : id); setOpenMccIdPopover(false); }} className="text-xs">
                                        <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", id === field.value ? "opacity-100" : "opacity-0")} />
                                        {id}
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
                  )}
                </div>

                <div className={cn('grid gap-2.5', isManagerOrAdmin ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 mt-3' : 'grid-cols-2 md:grid-cols-12 mt-2.5')}>
                  <FormField
                    control={form.control}
                    name="date"
                    render={({ field }) => (
                      <FormItem className={cn(!isManagerOrAdmin && 'col-span-1 md:col-span-2 space-y-1')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Inspection Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} disabled={!canEdit} className={cn('text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white', isManagerOrAdmin ? 'h-9' : 'h-8 px-2')} />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem className={cn(!isManagerOrAdmin && 'col-span-1 md:col-span-2 space-y-1')}>
                        <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Status</FormLabel>
                        <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button variant="outline" role="combobox" className={cn('text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500', isManagerOrAdmin ? 'h-9' : 'h-8 px-2.5', !field.value && 'text-gray-400')} disabled={!canEdit}>
                                <span className="truncate">{field.value ? statusOptions.find(o => o.value === field.value)?.label : "Select status"}</span>
                                <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                              <CommandList>
                                <CommandGroup>
                                  {statusOptions.map(o => (
                                    <CommandItem key={o.value} onSelect={() => { form.setValue("status", o.value as any); setOpenStatusPopover(false); }} className="text-xs">
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", o.value === field.value ? "opacity-100" : "opacity-0")} />
                                      {o.label}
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

                  {status === 'Completed' && (
                    <FormField
                      control={form.control}
                      name="result"
                      render={({ field }) => (
                        <FormItem className={cn(!isManagerOrAdmin && 'col-span-2 md:col-span-2 space-y-1')}>
                          <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Result</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value} disabled={!canEdit}>
                            <FormControl>
                              <SelectTrigger className={cn('text-xs rounded-lg border-gray-200 bg-white', isManagerOrAdmin ? 'h-9' : 'h-8')}>
                                <SelectValue placeholder="Select outcome..." />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {inspectionResults.map(r => (
                                <SelectItem key={r} value={r} className="text-xs">{r}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                  )}

                  {!isManagerOrAdmin && (
                    <>
                      <FormField
                        control={form.control}
                        name="admccInspectorName"
                        render={({ field }) => (
                          <FormItem className={cn('col-span-1 space-y-1', status === 'Completed' ? 'md:col-span-3' : 'md:col-span-4')}>
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Inspector Name</FormLabel>
                            <FormControl>
                              <Input placeholder="Inspector's Name" {...field} disabled={!canEdit} className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
                            </FormControl>
                            <FormMessage className="text-[11px]" />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="admccInspectorMobile"
                        render={({ field }) => (
                          <FormItem className={cn('col-span-1 space-y-1', status === 'Completed' ? 'md:col-span-3' : 'md:col-span-4')}>
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Mobile No.</FormLabel>
                            <FormControl>
                              <Input placeholder="Inspector's Mobile" {...field} disabled={!canEdit} className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
                            </FormControl>
                            <FormMessage className="text-[11px]" />
                          </FormItem>
                        )}
                      />
                    </>
                  )}
                </div>

                {isManagerOrAdmin && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                  <FormField
                    control={form.control}
                    name="admccInspectorName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Inspector Name (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="Inspector's Name" {...field} disabled={!canEdit} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="admccInspectorMobile"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Mobile Number (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="Inspector's Mobile" {...field} disabled={!canEdit} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>
                )}
              </div>

              {/* Section 2: Summary */}
              <div>
                <h3 className={cn('text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-1', isManagerOrAdmin ? 'mb-3' : 'mb-2')}>
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">2</span>
                  Inspection Summary
                </h3>

                <FormField
                  control={form.control}
                  name="summary"
                  render={({ field }) => (
                    <FormItem className={cn(!isManagerOrAdmin && 'space-y-1')}>
                      <FormLabel className={cn('font-semibold text-gray-700', isManagerOrAdmin ? 'text-xs' : 'text-[11px]')}>Overall Summary &amp; Recommendations</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Provide a summary of the visit, observations, and recommendations..." {...field} value={field.value ?? ''} rows={isManagerOrAdmin ? 3 : 2} disabled={!canEdit} className={cn('text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400 resize-y', !isManagerOrAdmin && 'min-h-[58px]')} />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />
              </div>

              {/* Form Actions */}
              {canEdit && (
                <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => router.back()}
                    className="h-9 px-4 text-xs font-medium rounded-lg border-gray-200 hover:bg-gray-50 text-gray-700 transition-all"
                  >
                    Cancel
                  </Button>

                  <Button
                    type="submit"
                    size="sm"
                    disabled={form.formState.isSubmitting}
                    className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all flex items-center gap-2"
                  >
                    {form.formState.isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save Changes
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </form>
      </Form>
        </div>

        {isManagerOrAdmin && (
          <div className="lg:col-span-4">
            <InspectionMembers inspection={inspection} />
          </div>
        )}
      </div>
    </div>
  );
}
