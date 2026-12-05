'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { useFirestore, addDocumentNonBlocking, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { collection, doc, arrayUnion, addDoc, updateDoc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Check, ChevronsUpDown, Plus, PlusCircle, Trash2, HardDrive, Database } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useState, useMemo, useEffect, useRef } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import type { SiteDetail, NVR, NVRBrand } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@/components/ui/dialog';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const hddSchema = z.object({
  size: z.string().min(1, 'Size is required'),
  count: z.coerce.number().min(1, 'Count must be at least 1'),
});

const nvrSchema = z.object({
  nvrNumber: z.string().min(1, 'NVR Number is required'),
  totalChannels: z.coerce.number().min(0).optional(),
  brand: z.string().optional(),
  model: z.string().optional(),
  firmwareVersion: z.string().optional(),
  ipAddress: z.string().min(1, 'IP Address is required'),
  username: z.string().optional(),
  password: z.string().optional(),
  hdds: z.array(hddSchema).optional(),
});

export default function NewNvrPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string }>();
  const { siteDetailId } = params;
  const { toast } = useToast();
  const [openNvrNumberPopover, setOpenNvrNumberPopover] = useState(false);
  const [openBrandPopover, setOpenBrandPopover] = useState(false);
  const [openModelPopover, setOpenModelPopover] = useState(false);
  const [showAddBrandDialog, setShowAddBrandDialog] = useState(false);
  const [showAddModelDialog, setShowAddModelDialog] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newModelName, setNewModelName] = useState('');

  const siteDetailRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'siteDetails', siteDetailId);
  }, [firestore, siteDetailId]);
  const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

  const nvrsCollectionRef = useMemoFirebase(() => {
    if (!siteDetailRef) return null;
    return collection(siteDetailRef, 'nvrs');
  }, [siteDetailRef]);
  const { data: existingNvrs, isLoading: areNvrsLoading } = useCollection<NVR>(nvrsCollectionRef);
  
  const brandsCollectionRef = useMemoFirebase(() => (firestore ? collection(firestore, 'nvrBrands') : null), [firestore]);
  const { data: nvrBrands, isLoading: areBrandsLoading } = useCollection<NVRBrand>(brandsCollectionRef);

  const nvrOptions = useMemo(() => {
      if (!siteDetail?.totalNvrs || siteDetail.totalNvrs <= 0) {
          return [];
      }
      const allPossibleNvrs = Array.from({ length: siteDetail.totalNvrs }, (_, i) => `NVR${(i + 1).toString().padStart(2, '0')}`);
      const usedNvrs = existingNvrs?.map(nvr => nvr.nvrNumber) || [];
      return allPossibleNvrs.filter(nvr => !usedNvrs.includes(nvr));
  }, [siteDetail?.totalNvrs, existingNvrs]);

  const form = useForm<z.infer<typeof nvrSchema>>({
    resolver: zodResolver(nvrSchema),
    defaultValues: {
      nvrNumber: '',
      brand: '',
      model: '',
      firmwareVersion: '',
      ipAddress: '',
      username: '',
      password: '',
      totalChannels: 0,
      hdds: [{size: '', count: 1}],
    },
  });
  
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "hdds"
  });

  useLeavePrompt(form.formState.isDirty);

  useEffect(() => {
    if (siteDetail?.verificationStatus === 'Verified') {
        toast({
            variant: "destructive",
            title: "Access Denied",
            description: "Cannot add NVRs to a verified site.",
        });
        router.replace(`/site-details/${siteDetailId}?tab=nvrs`);
    }
  }, [siteDetail, router, siteDetailId, toast]);

  const selectedBrandName = form.watch('brand');
  const modelsForSelectedBrand = useMemo(() => {
    if (!selectedBrandName || !nvrBrands) return [];
    const brand = nvrBrands.find(b => b?.name && b.name.trim().toLowerCase() === selectedBrandName.trim().toLowerCase());
    if (!brand || !brand.models) return [];
    if (Array.isArray(brand.models)) return brand.models;
    if (typeof brand.models === 'string') {
      try {
        const parsed = JSON.parse(brand.models);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  }, [selectedBrandName, nvrBrands]);

  // Ensure model is cleared when brand changes if current model doesn't belong to the new brand
  const prevBrandRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const currentBrand = (selectedBrandName || '').trim().toLowerCase();
    if (prevBrandRef.current !== undefined && prevBrandRef.current !== currentBrand) {
      const currentModel = form.getValues('model');
      if (currentModel) {
        const isModelValid = modelsForSelectedBrand.some(m => m.toLowerCase() === currentModel.toLowerCase());
        if (!isModelValid) {
          form.setValue('model', '');
        }
      }
    }
    prevBrandRef.current = currentBrand;
  }, [selectedBrandName, modelsForSelectedBrand, form]);

  const handleAddNewBrand = async () => {
    if (!newBrandName.trim()) return;
    const name = newBrandName.trim();
    const newBrand = {
      name,
      models: [],
    };
    try {
      await apiAddDoc('nvrBrands', newBrand);
      form.setValue('brand', name);
      form.setValue('model', '');
      toast({ title: 'Brand added', description: `Registered "${name}" in catalog.` });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error adding brand',
        description: error.message || 'Could not add brand.',
      });
    } finally {
      setShowAddBrandDialog(false);
      setNewBrandName('');
    }
  };

  const handleAddNewModel = async () => {
    if (!selectedBrandName || !selectedBrandName.trim()) {
      toast({
        variant: 'destructive',
        title: 'Brand Required',
        description: 'Please select or enter a Brand first before adding a Model.',
      });
      return;
    }
    if (!newModelName.trim()) return;
    const modelName = newModelName.trim();
    const brandDoc = nvrBrands?.find(b => b?.name && b.name.trim().toLowerCase() === selectedBrandName.trim().toLowerCase());
    
    try {
      if (brandDoc) {
        const existingModels = Array.isArray(brandDoc.models) ? brandDoc.models : (typeof brandDoc.models === 'string' ? JSON.parse(brandDoc.models || '[]') : []);
        const updatedModels = Array.from(new Set([...existingModels, modelName]));
        await apiUpdateDoc(`nvrBrands/${brandDoc.id}`, { models: updatedModels });
      } else {
        await apiAddDoc('nvrBrands', {
          name: selectedBrandName.trim(),
          models: [modelName],
        });
      }
      form.setValue('model', modelName);
      toast({ title: 'Model added', description: `Registered "${modelName}" for ${selectedBrandName}.` });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error adding model',
        description: error.message || 'Could not add model.',
      });
    } finally {
      setShowAddModelDialog(false);
      setNewModelName('');
    }
  };

  async function onSubmit(values: z.infer<typeof nvrSchema>) {
    if (!siteDetailId || siteDetail?.verificationStatus === 'Verified') return;

    const dataToSubmit = {
      ...values,
      totalChannels: values.totalChannels ?? 0,
    };
    
    try {
      // Ensure brand and model are saved correspondingly to nvrBrands in database
      const brandName = values.brand?.trim();
      const modelName = values.model?.trim();
      if (brandName) {
        const brandDoc = nvrBrands?.find(b => b?.name && b.name.toLowerCase() === brandName.toLowerCase());
        if (brandDoc) {
          if (modelName) {
            const existingModels = Array.isArray(brandDoc.models) ? brandDoc.models : [];
            if (!existingModels.some(m => m.toLowerCase() === modelName.toLowerCase())) {
              const updatedModels = [...existingModels, modelName];
              await apiUpdateDoc(`nvrBrands/${brandDoc.id}`, { models: updatedModels });
            }
          }
        } else {
          await apiAddDoc('nvrBrands', {
            name: brandName,
            models: modelName ? [modelName] : [],
          });
        }
      }

      await apiAddDoc(`siteDetails/${siteDetailId}/nvrs`, dataToSubmit);
      
      toast({
        title: 'NVR Added',
        description: `A new NVR has been added to the site.`,
      });
      form.reset({}, { keepValues: true });
      router.push(`/site-details/${siteDetailId}?tab=nvrs`);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Error adding NVR',
        description: err.message || 'Could not add NVR.',
      });
    }
  }

  const isLoading = isSiteDetailLoading || areNvrsLoading || areBrandsLoading;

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

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Add New NVR"
        subtitle={`Configure network video recorder parameters, brand, storage drives, and IP address for ${siteDetail?.name || 'this site'}.`}
        badge={siteDetail?.name || 'New NVR'}
        icon={<HardDrive className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            onClick={() => router.back()}
            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Site Detail
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            {/* Header */}
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex items-center gap-3">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                  <HardDrive className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">NVR Specifications</CardTitle>
                  <CardDescription className="text-xs text-gray-500">
                    Set NVR number, network address, brand/model, and HDD bays.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: General NVR Settings */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">1</span>
                  General NVR Settings
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <FormField
                    control={form.control}
                    name="nvrNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">NVR Number *</FormLabel>
                        <Popover open={openNvrNumberPopover} onOpenChange={setOpenNvrNumberPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal", !field.value && "text-muted-foreground")}
                                disabled={nvrOptions.length === 0}
                              >
                                {field.value || (nvrOptions.length > 0 ? "Select NVR Number" : "All NVRs assigned")}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                            <Command>
                              <CommandInput placeholder="Search NVR..." className="text-xs" />
                              <CommandList>
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No NVR number found.</CommandEmpty>
                                <CommandGroup>
                                  {nvrOptions.map((option) => (
                                    <CommandItem
                                      value={option}
                                      key={option}
                                      className="text-xs cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("nvrNumber", option === field.value ? "" : option)
                                        setOpenNvrNumberPopover(false)
                                      }}
                                    >
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", option === field.value ? "opacity-100" : "opacity-0")} />
                                      {option}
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
                    name="totalChannels" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Total Cameras</FormLabel>
                        <FormControl>
                          <Input type="number" min="0" {...field} readOnly className="h-9 text-xs rounded-lg border-gray-200 bg-gray-50 text-gray-500" />
                        </FormControl>
                        <FormDescription className="text-[11px] text-gray-400">Calculated from assigned cameras.</FormDescription>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )} 
                  />

                  <FormField 
                    control={form.control} 
                    name="ipAddress" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">IP Address *</FormLabel>
                        <FormControl>
                          <Input placeholder="192.168.1.100" {...field} className="h-9 text-xs font-mono rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )} 
                  />

                  <FormField 
                    control={form.control} 
                    name="firmwareVersion" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Firmware Version</FormLabel>
                        <FormControl>
                          <Input placeholder="v4.2.1" {...field} value={field.value ?? ''} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )} 
                  />
                </div>
              </div>

              {/* Section 2: Brand & Model Information */}
              <div className="space-y-4 pt-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">2</span>
                  Brand & Model Information
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="brand"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Brand</FormLabel>
                        <div className="flex items-center gap-2">
                          <Popover open={openBrandPopover} onOpenChange={setOpenBrandPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <div className="relative w-full">
                                  <Input
                                    placeholder="Type or select brand (e.g. Hikvision)"
                                    value={field.value ?? ''}
                                    onChange={(e) => field.onChange(e.target.value)}
                                    className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white pr-8"
                                  />
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setOpenBrandPopover(!openBrandPopover)}
                                    className="absolute right-0 top-0 h-9 w-8 p-0 text-gray-400 hover:text-gray-600"
                                  >
                                    <ChevronsUpDown className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl" align="start">
                              <Command>
                                <CommandInput placeholder="Search catalog brands..." className="text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs py-2 text-center text-gray-500">
                                    No matching catalog brand. You can type directly in the field.
                                  </CommandEmpty>
                                  <CommandGroup>
                                    {nvrBrands?.filter(brand => brand?.name)?.map((brand) => (
                                      <CommandItem
                                        value={brand.name}
                                        key={brand.id}
                                        className="text-xs cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("brand", brand.name);
                                          setOpenBrandPopover(false);
                                        }}
                                      >
                                        <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", brand.name === field.value ? "opacity-100" : "opacity-0")} />
                                        {brand.name}
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          <Button 
                            variant="outline" 
                            size="icon" 
                            type="button" 
                            onClick={() => setShowAddBrandDialog(true)} 
                            title="Add new brand to catalog"
                            className="h-9 w-9 shrink-0 border-gray-200 hover:bg-emerald-50 rounded-lg"
                          >
                            <Plus className="h-4 w-4 text-[#52ab76]" />
                          </Button>
                        </div>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="model"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Model</FormLabel>
                        <div className="flex items-center gap-2">
                          <Popover open={openModelPopover} onOpenChange={setOpenModelPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <div className="relative w-full">
                                  <Input
                                    placeholder="Type or select model (e.g. DS-7608NI-K2)"
                                    value={field.value ?? ''}
                                    onChange={(e) => field.onChange(e.target.value)}
                                    className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white pr-8"
                                  />
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setOpenModelPopover(!openModelPopover)}
                                    className="absolute right-0 top-0 h-9 w-8 p-0 text-gray-400 hover:text-gray-600"
                                  >
                                    <ChevronsUpDown className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl" align="start">
                              <Command>
                                <CommandInput placeholder="Search catalog models..." className="text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs py-2 text-center text-gray-500">
                                    {selectedBrandName ? "No catalog model found for this brand. You can type directly." : "Type custom model directly."}
                                  </CommandEmpty>
                                  <CommandGroup>
                                    {modelsForSelectedBrand.map((model) => (
                                      <CommandItem
                                        value={model}
                                        key={model}
                                        className="text-xs cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("model", model);
                                          setOpenModelPopover(false);
                                        }}
                                      >
                                        <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", model === field.value ? "opacity-100" : "opacity-0")} />
                                        {model}
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          <Button 
                            variant="outline" 
                            size="icon" 
                            type="button" 
                            onClick={() => setShowAddModelDialog(true)} 
                            title="Add model to catalog"
                            className="h-9 w-9 shrink-0 border-gray-200 hover:bg-emerald-50 rounded-lg"
                          >
                            <Plus className="h-4 w-4 text-[#52ab76]" />
                          </Button>
                        </div>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 3: Storage Configurations (HDDs) */}
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">3</span>
                    Storage Configurations (HDDs)
                  </h3>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => append({ size: '', count: 1 })}
                    className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 hover:text-[#52ab76] rounded-lg"
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" /> Add HDD
                  </Button>
                </div>

                <div className="rounded-xl border border-gray-100 overflow-hidden bg-white shadow-xs">
                  {fields.length > 0 ? (
                    <Table>
                      <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                        <TableRow className="hover:bg-transparent border-none">
                          <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">HDD Size (TB)</TableHead>
                          <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Count</TableHead>
                          <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Total</TableHead>
                          <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Usable (90%)</TableHead>
                          <TableHead className="w-[50px] text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {fields.map((field, index) => {
                          const size = form.watch(`hdds.${index}.size`) || '';
                          const count = form.watch(`hdds.${index}.count`) || 0;
                          const rowTotal = (parseInt(size) || 0) * count;
                          const usableTotal = rowTotal * 0.9;
                          return (
                            <TableRow key={field.id} className="hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80">
                              <TableCell className="py-2">
                                <FormField
                                  control={form.control}
                                  name={`hdds.${index}.size`}
                                  render={({ field }) => (
                                    <FormItem className="space-y-0">
                                      <FormControl>
                                        <Input placeholder="e.g. 4" {...field} className="h-8 text-xs rounded-lg border-gray-200 bg-white max-w-[120px]" />
                                      </FormControl>
                                      <FormMessage className="text-[10px]" />
                                    </FormItem>
                                  )}
                                />
                              </TableCell>
                              <TableCell className="py-2">
                                <FormField
                                  control={form.control}
                                  name={`hdds.${index}.count`}
                                  render={({ field }) => (
                                    <FormItem className="space-y-0">
                                      <FormControl>
                                        <Input type="number" min="1" {...field} className="h-8 text-xs rounded-lg border-gray-200 bg-white w-20" />
                                      </FormControl>
                                      <FormMessage className="text-[10px]" />
                                    </FormItem>
                                  )}
                                />
                              </TableCell>
                              <TableCell className="py-2 text-xs font-semibold text-gray-900">
                                {rowTotal} TB
                              </TableCell>
                              <TableCell className="py-2 text-xs font-semibold text-[#52ab76]">
                                {usableTotal.toFixed(2)} TB
                              </TableCell>
                              <TableCell className="py-2 text-right">
                                <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)} className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  ) : (
                    <div className="text-center py-6 text-xs text-gray-400 italic">No HDDs added yet. Click &quot;Add HDD&quot; to configure storage.</div>
                  )}

                  {fields.length > 0 && (
                    <div className="bg-[#fafcfb] p-3 border-t border-gray-100 flex items-center justify-between text-xs px-4">
                      <span className="font-semibold text-gray-500">Storage Summary</span>
                      <div className="flex items-center gap-4">
                        <span className="font-bold text-gray-900">
                          Total: {
                            fields.reduce((acc, _, index) => {
                              const size = form.watch(`hdds.${index}.size`) || '';
                              const count = form.watch(`hdds.${index}.count`) || 0;
                              return acc + ((parseInt(size) || 0) * count);
                            }, 0)
                          } TB
                        </span>
                        <span className="font-bold text-[#52ab76]">
                          Usable: {(
                            fields.reduce((acc, _, index) => {
                              const size = form.watch(`hdds.${index}.size`) || '';
                              const count = form.watch(`hdds.${index}.count`) || 0;
                              return acc + ((parseInt(size) || 0) * count);
                            }, 0) * 0.9
                          ).toFixed(2)} TB
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 4: Network & Authentication */}
              <div className="space-y-4 pt-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">4</span>
                  Network & Authentication (Optional)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField 
                    control={form.control} 
                    name="username" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Username</FormLabel>
                        <FormControl>
                          <Input placeholder="admin" {...field} value={field.value ?? ''} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )} 
                  />

                  <FormField 
                    control={form.control} 
                    name="password" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Password</FormLabel>
                        <FormControl>
                          <Input type="text" placeholder="••••••••" {...field} value={field.value ?? ''} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )} 
                  />
                </div>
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
                  {form.formState.isSubmitting ? 'Creating...' : 'Add NVR'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </Form>

      {/* Dialogs for Add Brand & Model */}
      <Dialog open={showAddBrandDialog} onOpenChange={setShowAddBrandDialog}>
        <DialogContent className="rounded-xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">Add New NVR Brand</DialogTitle>
            <DialogDescription className="text-xs text-gray-500">Enter the name of the new NVR brand to register.</DialogDescription>
          </DialogHeader>
          <Input value={newBrandName} onChange={(e) => setNewBrandName(e.target.value)} placeholder="e.g. Hikvision" className="h-9 text-xs rounded-lg border-gray-200" />
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" type="button" onClick={() => setNewBrandName('')} className="h-8 text-xs font-semibold rounded-lg">Cancel</Button></DialogClose>
            <Button type="button" onClick={handleAddNewBrand} className="h-8 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white">Add Brand</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showAddModelDialog} onOpenChange={setShowAddModelDialog}>
        <DialogContent className="rounded-xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">Add New Model for {selectedBrandName}</DialogTitle>
            <DialogDescription className="text-xs text-gray-500">Enter the new model number for this brand.</DialogDescription>
          </DialogHeader>
          <Input value={newModelName} onChange={(e) => setNewModelName(e.target.value)} placeholder="e.g. DS-7608NI-K2" className="h-9 text-xs rounded-lg border-gray-200" />
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" type="button" onClick={() => setNewModelName('')} className="h-8 text-xs font-semibold rounded-lg">Cancel</Button></DialogClose>
            <Button type="button" onClick={handleAddNewModel} className="h-8 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white">Add Model</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
