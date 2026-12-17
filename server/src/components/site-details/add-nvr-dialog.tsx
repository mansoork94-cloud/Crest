'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { collection, doc } from 'firebase/firestore';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { SiteDetail, NVR, NVRBrand } from '@/lib/types';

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
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Check, ChevronsUpDown, Plus, Trash2, HardDrive } from 'lucide-react';

const hddSchema = z.object({
  size: z.string().optional(),
  count: z.coerce.number().min(1, 'Count must be at least 1').optional(),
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

interface AddNvrDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  siteDetailId: string;
  editingNvr?: NVR | null;
  readOnly?: boolean;
  onCreated?: () => void;
}

const DEFAULT_VALUES: z.infer<typeof nvrSchema> = {
  nvrNumber: '',
  brand: '',
  model: '',
  firmwareVersion: '',
  ipAddress: '',
  username: '',
  password: '',
  totalChannels: 0,
  hdds: [{ size: '', count: 1 }],
};

export function AddNvrDialog({ open, onOpenChange, siteDetailId, editingNvr, readOnly = false, onCreated }: AddNvrDialogProps) {
  const isEditing = Boolean(editingNvr);
  const firestore = useFirestore();
  const { toast } = useToast();
  const [openNvrNumberPopover, setOpenNvrNumberPopover] = useState(false);
  const [openBrandPopover, setOpenBrandPopover] = useState(false);
  const [openModelPopover, setOpenModelPopover] = useState(false);
  const [showAddBrandDialog, setShowAddBrandDialog] = useState(false);
  const [showAddModelDialog, setShowAddModelDialog] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newModelName, setNewModelName] = useState('');

  const siteDetailRef = useMemoFirebase(() => {
    if (!firestore || !siteDetailId) return null;
    return doc(firestore, 'siteDetails', siteDetailId);
  }, [firestore, siteDetailId]);
  const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

  const nvrsCollectionRef = useMemoFirebase(() => {
    if (!siteDetailRef) return null;
    return collection(siteDetailRef, 'nvrs');
  }, [siteDetailRef]);
  const { data: existingNvrs, isLoading: areNvrsLoading } = useCollection<NVR>(nvrsCollectionRef);

  const brandsCollectionRef = useMemoFirebase(
    () => (firestore ? collection(firestore, 'nvrBrands') : null),
    [firestore]
  );
  const { data: nvrBrands, isLoading: areBrandsLoading } = useCollection<NVRBrand>(brandsCollectionRef);

  const nvrOptions = useMemo(() => {
    const usedNvrs =
      existingNvrs
        ?.filter((nvr) => !editingNvr || nvr.id !== editingNvr.id)
        .map((nvr) => nvr.nvrNumber) || [];
    const totalSlots =
      siteDetail?.totalNvrs && siteDetail.totalNvrs > 0
        ? siteDetail.totalNvrs
        : Math.max(10, usedNvrs.length + 1);
    const allPossibleNvrs = Array.from(
      { length: totalSlots },
      (_, i) => `NVR${(i + 1).toString().padStart(2, '0')}`
    );
    const available = allPossibleNvrs.filter((nvr) => !usedNvrs.includes(nvr));
    if (editingNvr?.nvrNumber && !available.includes(editingNvr.nvrNumber)) {
      return [editingNvr.nvrNumber, ...available];
    }
    return available;
  }, [siteDetail?.totalNvrs, existingNvrs, editingNvr]);

  const form = useForm<z.infer<typeof nvrSchema>>({
    resolver: zodResolver(nvrSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'hdds',
  });

  useEffect(() => {
    if (!open) return;
    if (editingNvr) {
      let parsedHdds: Array<{ size: string; count: number }> = [];
      if (Array.isArray(editingNvr.hdds)) {
        parsedHdds = editingNvr.hdds.map((h) => ({ size: String(h.size || ''), count: Number(h.count) || 1 }));
      } else if (typeof editingNvr.hdds === 'string') {
        try {
          const arr = JSON.parse(editingNvr.hdds);
          if (Array.isArray(arr)) {
            parsedHdds = arr.map((h: any) => ({ size: String(h?.size || ''), count: Number(h?.count) || 1 }));
          }
        } catch {}
      }
      prevBrandRef.current = (editingNvr.brand || '').trim().toLowerCase();
      form.reset({
        nvrNumber: editingNvr.nvrNumber || '',
        brand: editingNvr.brand || '',
        model: editingNvr.model || '',
        firmwareVersion: editingNvr.firmwareVersion || '',
        ipAddress: editingNvr.ipAddress || '',
        username: editingNvr.username || '',
        password: editingNvr.password || '',
        totalChannels: editingNvr.totalChannels ?? 0,
        hdds: parsedHdds.length > 0 ? parsedHdds : [{ size: '', count: 1 }],
      });
    } else {
      prevBrandRef.current = '';
      form.reset(DEFAULT_VALUES);
    }
  }, [open, editingNvr, form]);

  const selectedBrandName = form.watch('brand');
  const modelsForSelectedBrand = useMemo(() => {
    if (!selectedBrandName || !nvrBrands) return [];
    const brand = nvrBrands.find(
      (b) => b?.name && b.name.trim().toLowerCase() === selectedBrandName.trim().toLowerCase()
    );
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

  const prevBrandRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const currentBrand = (selectedBrandName || '').trim().toLowerCase();
    if (prevBrandRef.current !== undefined && prevBrandRef.current !== currentBrand) {
      const currentModel = form.getValues('model');
      if (currentModel) {
        const isModelValid = modelsForSelectedBrand.some(
          (m) => m.toLowerCase() === currentModel.toLowerCase()
        );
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
    try {
      await apiAddDoc('nvrBrands', { name, models: [] });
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
    const brandDoc = nvrBrands?.find(
      (b) => b?.name && b.name.trim().toLowerCase() === selectedBrandName.trim().toLowerCase()
    );

    try {
      if (brandDoc) {
        const existingModels = Array.isArray(brandDoc.models)
          ? brandDoc.models
          : typeof brandDoc.models === 'string'
            ? JSON.parse(brandDoc.models || '[]')
            : [];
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
    if (!siteDetailId || readOnly || siteDetail?.verificationStatus === 'Verified') return;

    const cleanedHdds = (values.hdds || [])
      .filter((h) => h.size && h.size.trim().length > 0)
      .map((h) => ({ size: h.size!.trim(), count: Number(h.count) || 1 }));

    const dataToSubmit = {
      ...values,
      totalChannels: values.totalChannels ?? 0,
      hdds: cleanedHdds,
    };

    try {
      const brandName = values.brand?.trim();
      const modelName = values.model?.trim();
      if (brandName) {
        const brandDoc = nvrBrands?.find(
          (b) => b?.name && b.name.toLowerCase() === brandName.toLowerCase()
        );
        if (brandDoc) {
          if (modelName) {
            const existingModels = Array.isArray(brandDoc.models) ? brandDoc.models : [];
            if (!existingModels.some((m) => m.toLowerCase() === modelName.toLowerCase())) {
              await apiUpdateDoc(`nvrBrands/${brandDoc.id}`, {
                models: [...existingModels, modelName],
              });
            }
          }
        } else {
          await apiAddDoc('nvrBrands', {
            name: brandName,
            models: modelName ? [modelName] : [],
          });
        }
      }

      if (editingNvr?.id) {
        await apiUpdateDoc(`siteDetails/${siteDetailId}/nvrs/${editingNvr.id}`, dataToSubmit);
        toast({
          title: 'NVR Updated',
          description: `${values.nvrNumber} has been updated.`,
        });
      } else {
        await apiAddDoc(`siteDetails/${siteDetailId}/nvrs`, dataToSubmit);
        toast({
          title: 'NVR Added',
          description: 'A new NVR has been added to the site.',
        });
      }
      form.reset(DEFAULT_VALUES);
      onOpenChange(false);
      onCreated?.();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: isEditing ? 'Error updating NVR' : 'Error adding NVR',
        description: err.message || (isEditing ? 'Could not update NVR.' : 'Could not add NVR.'),
      });
    }
  }

  const isLoading = isSiteDetailLoading || areNvrsLoading || areBrandsLoading;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl rounded-2xl p-0 overflow-visible border-0 shadow-2xl bg-white [&>button]:text-white [&>button]:bg-white/15 [&>button]:hover:bg-white/25 [&>button]:rounded-full [&>button]:h-7 [&>button]:w-7 [&>button]:top-3 [&>button]:right-4 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100">
          <DialogHeader className="mx-0 mt-0 mb-0 rounded-t-2xl bg-gradient-to-r from-[#1c4b2f] via-[#27603e] to-[#3f8a5b] text-white px-5 py-3 text-left">
            <div className="flex items-center gap-2.5 pr-9">
              <div className="p-1.5 rounded-lg bg-white/15 text-white shrink-0">
                <HardDrive className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-sm font-bold text-white truncate">
                  {readOnly ? 'NVR Details' : isEditing ? `Edit ${editingNvr?.nvrNumber || 'NVR'}` : 'Add New NVR'}
                  {siteDetail?.name ? ` — ${siteDetail.name}` : ''}
                </DialogTitle>
                <DialogDescription className="text-[11px] text-emerald-100/90">
                  Configure NVR number, network, brand/model, storage, and credentials.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 bg-white rounded-b-2xl">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-24 w-full rounded-lg" />
              </div>
            ) : (
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5">
                  {/* Row 1: General & Network */}
                  <div className="space-y-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-1.5 border-b border-gray-100 pb-1">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">
                        1
                      </span>
                      General &amp; Network
                    </h3>

                    <div className="grid grid-cols-12 gap-2.5">
                      <FormField
                        control={form.control}
                        name="nvrNumber"
                        render={({ field }) => (
                          <FormItem className="col-span-6 sm:col-span-3 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">NVR Number *</FormLabel>
                            <Popover open={openNvrNumberPopover} onOpenChange={setOpenNvrNumberPopover}>
                              <PopoverTrigger asChild>
                                <FormControl>
                                  <Button
                                    variant="outline"
                                    role="combobox"
                                    className={cn(
                                      'w-full justify-between h-8 text-xs rounded-lg border-gray-200 bg-white font-normal px-2.5',
                                      !field.value && 'text-muted-foreground'
                                    )}
                                    disabled={nvrOptions.length === 0}
                                  >
                                    <span className="truncate">
                                      {field.value || (nvrOptions.length > 0 ? 'Select NVR' : 'All assigned')}
                                    </span>
                                    <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                                  </Button>
                                </FormControl>
                              </PopoverTrigger>
                              <PopoverContent portalled={false} align="start" className="w-[--radix-popover-trigger-width] min-w-[160px] p-0 text-xs rounded-xl">
                                <Command>
                                  <CommandInput placeholder="Search NVR..." className="text-xs" />
                                  <CommandList>
                                    <CommandEmpty className="text-xs py-2 text-center text-gray-500">
                                      No NVR number found.
                                    </CommandEmpty>
                                    <CommandGroup>
                                      {nvrOptions.map((option) => (
                                        <CommandItem
                                          value={option}
                                          key={option}
                                          className="text-xs cursor-pointer"
                                          onSelect={() => {
                                            form.setValue('nvrNumber', option === field.value ? '' : option);
                                            setOpenNvrNumberPopover(false);
                                          }}
                                        >
                                          <Check
                                            className={cn(
                                              'mr-2 h-3.5 w-3.5 text-[#52ab76]',
                                              option === field.value ? 'opacity-100' : 'opacity-0'
                                            )}
                                          />
                                          {option}
                                        </CommandItem>
                                      ))}
                                    </CommandGroup>
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="totalChannels"
                        render={({ field }) => (
                          <FormItem className="col-span-6 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Cameras</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="0"
                                {...field}
                                readOnly
                                title="Calculated from assigned cameras"
                                className="h-8 text-xs rounded-lg border-gray-200 bg-gray-50 text-gray-600 px-2.5"
                              />
                            </FormControl>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="ipAddress"
                        render={({ field }) => (
                          <FormItem className="col-span-7 sm:col-span-4 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">IP Address *</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="192.168.1.100"
                                {...field}
                                className="h-8 text-xs font-mono rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white px-2.5"
                              />
                            </FormControl>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="firmwareVersion"
                        render={({ field }) => (
                          <FormItem className="col-span-5 sm:col-span-3 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Firmware</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="v4.2.1"
                                {...field}
                                value={field.value ?? ''}
                                className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white px-2.5"
                              />
                            </FormControl>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>

                  {/* Row 2: Brand, Model & Credentials */}
                  <div className="space-y-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-1.5 border-b border-gray-100 pb-1">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">
                        2
                      </span>
                      Brand, Model &amp; Credentials
                    </h3>

                    <div className="grid grid-cols-12 gap-2.5">
                      <FormField
                        control={form.control}
                        name="brand"
                        render={({ field }) => (
                          <FormItem className="col-span-12 sm:col-span-3 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Brand</FormLabel>
                            <div className="flex items-center gap-1">
                              <Popover open={openBrandPopover} onOpenChange={setOpenBrandPopover}>
                                <PopoverAnchor asChild>
                                  <div className="relative w-full">
                                    <FormControl>
                                      <Input
                                        placeholder="Hikvision"
                                        value={field.value ?? ''}
                                        onChange={(e) => field.onChange(e.target.value)}
                                        className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white pl-2.5 pr-7"
                                      />
                                    </FormControl>
                                    <PopoverTrigger asChild>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="absolute right-0 top-0 h-8 w-7 p-0 text-gray-400 hover:text-gray-600"
                                      >
                                        <ChevronsUpDown className="h-3 w-3" />
                                      </Button>
                                    </PopoverTrigger>
                                  </div>
                                </PopoverAnchor>
                                <PopoverContent
                                  portalled={false}
                                  className="w-[--radix-popover-trigger-width] min-w-[180px] p-0 text-xs rounded-xl"
                                  align="start"
                                >
                                  <Command>
                                    <CommandInput placeholder="Search brands..." className="text-xs" />
                                    <CommandList>
                                      <CommandEmpty className="text-xs py-2 text-center text-gray-500">
                                        No matching brand. Type directly.
                                      </CommandEmpty>
                                      <CommandGroup>
                                        {nvrBrands
                                          ?.filter((brand) => brand?.name)
                                          ?.map((brand) => (
                                            <CommandItem
                                              value={brand.name}
                                              key={brand.id}
                                              className="text-xs cursor-pointer"
                                              onSelect={() => {
                                                form.setValue('brand', brand.name);
                                                setOpenBrandPopover(false);
                                              }}
                                            >
                                              <Check
                                                className={cn(
                                                  'mr-2 h-3.5 w-3.5 text-[#52ab76]',
                                                  brand.name === field.value ? 'opacity-100' : 'opacity-0'
                                                )}
                                              />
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
                                className="h-8 w-8 shrink-0 border-gray-200 hover:bg-emerald-50 rounded-lg"
                              >
                                <Plus className="h-3.5 w-3.5 text-[#52ab76]" />
                              </Button>
                            </div>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="model"
                        render={({ field }) => (
                          <FormItem className="col-span-12 sm:col-span-4 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Model</FormLabel>
                            <div className="flex items-center gap-1">
                              <Popover open={openModelPopover} onOpenChange={setOpenModelPopover}>
                                <PopoverAnchor asChild>
                                  <div className="relative w-full">
                                    <FormControl>
                                      <Input
                                        placeholder="DS-7608NI-K2"
                                        value={field.value ?? ''}
                                        onChange={(e) => field.onChange(e.target.value)}
                                        className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white pl-2.5 pr-7"
                                      />
                                    </FormControl>
                                    <PopoverTrigger asChild>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="absolute right-0 top-0 h-8 w-7 p-0 text-gray-400 hover:text-gray-600"
                                      >
                                        <ChevronsUpDown className="h-3 w-3" />
                                      </Button>
                                    </PopoverTrigger>
                                  </div>
                                </PopoverAnchor>
                                <PopoverContent
                                  portalled={false}
                                  className="w-[--radix-popover-trigger-width] min-w-[200px] p-0 text-xs rounded-xl"
                                  align="start"
                                >
                                  <Command>
                                    <CommandInput placeholder="Search models..." className="text-xs" />
                                    <CommandList>
                                      <CommandEmpty className="text-xs py-2 text-center text-gray-500">
                                        {selectedBrandName
                                          ? 'No catalog model found. Type directly.'
                                          : 'Type custom model directly.'}
                                      </CommandEmpty>
                                      <CommandGroup>
                                        {modelsForSelectedBrand.map((model) => (
                                          <CommandItem
                                            value={model}
                                            key={model}
                                            className="text-xs cursor-pointer"
                                            onSelect={() => {
                                              form.setValue('model', model);
                                              setOpenModelPopover(false);
                                            }}
                                          >
                                            <Check
                                              className={cn(
                                                'mr-2 h-3.5 w-3.5 text-[#52ab76]',
                                                model === field.value ? 'opacity-100' : 'opacity-0'
                                              )}
                                            />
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
                                className="h-8 w-8 shrink-0 border-gray-200 hover:bg-emerald-50 rounded-lg"
                              >
                                <Plus className="h-3.5 w-3.5 text-[#52ab76]" />
                              </Button>
                            </div>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="username"
                        render={({ field }) => (
                          <FormItem className="col-span-6 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Username</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="admin"
                                {...field}
                                value={field.value ?? ''}
                                className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white px-2.5"
                              />
                            </FormControl>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="password"
                        render={({ field }) => (
                          <FormItem className="col-span-6 sm:col-span-3 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Password</FormLabel>
                            <FormControl>
                              <Input
                                type="text"
                                placeholder="••••••••"
                                {...field}
                                value={field.value ?? ''}
                                className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white px-2.5"
                              />
                            </FormControl>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>

                  {/* Row 3: Storage Configurations (HDDs) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-1">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-1.5">
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">
                          3
                        </span>
                        Storage (HDDs)
                      </h3>
                      <div className="flex items-center gap-3">
                        {fields.length > 0 && (
                          <div className="flex items-center gap-2.5 text-[11px] bg-[#fafcfb] px-2.5 py-0.5 rounded-md border border-gray-100">
                            <span className="font-bold text-gray-800">
                              Total:{' '}
                              {Number(
                                fields
                                  .reduce((acc, _, index) => {
                                    const size = form.watch(`hdds.${index}.size`) || '';
                                    const count = Number(form.watch(`hdds.${index}.count`)) || 0;
                                    return acc + (parseFloat(size) || 0) * count;
                                  }, 0)
                                  .toFixed(2)
                              )}{' '}
                              TB
                            </span>
                            <span className="font-bold text-[#52ab76]">
                              Usable:{' '}
                              {(
                                fields.reduce((acc, _, index) => {
                                  const size = form.watch(`hdds.${index}.size`) || '';
                                  const count = Number(form.watch(`hdds.${index}.count`)) || 0;
                                  return acc + (parseFloat(size) || 0) * count;
                                }, 0) * 0.9
                              ).toFixed(2)}{' '}
                              TB
                            </span>
                          </div>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => append({ size: '', count: 1 })}
                          className="h-7 px-2.5 text-[11px] font-semibold border-gray-200 hover:bg-emerald-50 hover:text-[#52ab76] rounded-lg"
                        >
                          <Plus className="mr-1 h-3 w-3 text-[#52ab76]" /> Add HDD
                        </Button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-gray-100 overflow-hidden bg-white max-h-[155px] overflow-y-auto">
                      {fields.length > 0 ? (
                        <Table>
                          <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                            <TableRow className="hover:bg-transparent border-none">
                              <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase tracking-wider h-7 py-1">
                                HDD Size (TB)
                              </TableHead>
                              <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase tracking-wider h-7 py-1">
                                Count
                              </TableHead>
                              <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase tracking-wider h-7 py-1">
                                Total
                              </TableHead>
                              <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase tracking-wider h-7 py-1">
                                Usable (90%)
                              </TableHead>
                              <TableHead className="w-[44px] text-right text-[#2e5b3e] font-bold text-[10px] uppercase tracking-wider h-7 py-1">
                                Action
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {fields.map((field, index) => {
                              const size = form.watch(`hdds.${index}.size`) || '';
                              const count = Number(form.watch(`hdds.${index}.count`)) || 0;
                              const rowTotal = Number(((parseFloat(size) || 0) * count).toFixed(2));
                              const usableTotal = rowTotal * 0.9;
                              return (
                                <TableRow
                                  key={field.id}
                                  className="hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80"
                                >
                                  <TableCell className="py-1.5">
                                    <FormField
                                      control={form.control}
                                      name={`hdds.${index}.size`}
                                      render={({ field }) => (
                                        <FormItem className="space-y-0">
                                          <FormControl>
                                            <Input
                                              placeholder="e.g. 4"
                                              {...field}
                                              className="h-7 text-xs rounded-md border-gray-200 bg-white w-24 px-2"
                                            />
                                          </FormControl>
                                          <FormMessage className="text-[10px]" />
                                        </FormItem>
                                      )}
                                    />
                                  </TableCell>
                                  <TableCell className="py-1.5">
                                    <FormField
                                      control={form.control}
                                      name={`hdds.${index}.count`}
                                      render={({ field }) => (
                                        <FormItem className="space-y-0">
                                          <FormControl>
                                            <Input
                                              type="number"
                                              min="1"
                                              {...field}
                                              className="h-7 text-xs rounded-md border-gray-200 bg-white w-16 px-2"
                                            />
                                          </FormControl>
                                          <FormMessage className="text-[10px]" />
                                        </FormItem>
                                      )}
                                    />
                                  </TableCell>
                                  <TableCell className="py-1.5 text-xs font-semibold text-gray-900">
                                    {rowTotal} TB
                                  </TableCell>
                                  <TableCell className="py-1.5 text-xs font-semibold text-[#52ab76]">
                                    {usableTotal.toFixed(2)} TB
                                  </TableCell>
                                  <TableCell className="py-1.5 text-right">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      type="button"
                                      onClick={() => remove(index)}
                                      className="h-6 w-6 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      ) : (
                        <div className="text-center py-4 text-xs text-gray-400 italic">
                          No HDDs added yet. Click &quot;Add HDD&quot; to configure storage.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Submit Buttons */}
                  <div className="flex items-center justify-end gap-2.5 pt-2.5 border-t border-gray-100">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => onOpenChange(false)}
                      className="h-8 text-xs font-semibold rounded-lg border-gray-200 hover:bg-gray-50 px-4"
                    >
                      {readOnly ? 'Close' : 'Cancel'}
                    </Button>
                    {!readOnly && (
                      <Button
                        type="submit"
                        disabled={form.formState.isSubmitting}
                        className="bg-[#1d442d] hover:bg-[#163623] text-white rounded-lg h-8 px-5 text-xs font-bold shadow-xs transition-colors"
                      >
                        {form.formState.isSubmitting
                          ? isEditing
                            ? 'Saving...'
                            : 'Creating...'
                          : isEditing
                            ? 'Save Changes'
                            : 'Add NVR'}
                      </Button>
                    )}
                  </div>
                </form>
              </Form>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialogs for Add Brand & Model */}
      <Dialog open={showAddBrandDialog} onOpenChange={setShowAddBrandDialog}>
        <DialogContent className="rounded-2xl max-w-md p-0 overflow-hidden border-0 shadow-2xl bg-white [&>button]:text-white [&>button]:bg-white/15 [&>button]:hover:bg-white/25 [&>button]:rounded-full [&>button]:h-8 [&>button]:w-8 [&>button]:top-3.5 [&>button]:right-4 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100">
          <DialogHeader className="mx-0 mt-0 mb-0 bg-gradient-to-r from-[#1c4b2f] via-[#27603e] to-[#3f8a5b] text-white px-6 py-4 text-left">
            <DialogTitle className="text-base font-bold text-white pr-8">Add New NVR Brand</DialogTitle>
            <DialogDescription className="text-xs text-emerald-100/90">
              Enter the name of the new NVR brand to register.
            </DialogDescription>
          </DialogHeader>
          <div className="p-6 space-y-5 bg-white">
            <Input
              value={newBrandName}
              onChange={(e) => setNewBrandName(e.target.value)}
              placeholder="e.g. Hikvision"
              className="h-10 text-xs rounded-xl border-emerald-500/70 focus-visible:ring-emerald-500"
            />
            <DialogFooter className="gap-2 sm:gap-2">
              <DialogClose asChild>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setNewBrandName('')}
                  className="h-9 text-xs font-semibold rounded-xl border-gray-200"
                >
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="button"
                onClick={handleAddNewBrand}
                className="h-9 text-xs font-bold rounded-xl bg-[#52ab76] hover:bg-[#439663] text-white px-5"
              >
                Add Brand
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showAddModelDialog} onOpenChange={setShowAddModelDialog}>
        <DialogContent className="rounded-2xl max-w-md p-0 overflow-hidden border-0 shadow-2xl bg-white [&>button]:text-white [&>button]:bg-white/15 [&>button]:hover:bg-white/25 [&>button]:rounded-full [&>button]:h-8 [&>button]:w-8 [&>button]:top-3.5 [&>button]:right-4 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100">
          <DialogHeader className="mx-0 mt-0 mb-0 bg-gradient-to-r from-[#1c4b2f] via-[#27603e] to-[#3f8a5b] text-white px-6 py-4 text-left">
            <DialogTitle className="text-base font-bold text-white pr-8">
              Add New Model{selectedBrandName ? ` for ${selectedBrandName}` : ''}
            </DialogTitle>
            <DialogDescription className="text-xs text-emerald-100/90">
              Enter the new model number for this brand.
            </DialogDescription>
          </DialogHeader>
          <div className="p-6 space-y-5 bg-white">
            <Input
              value={newModelName}
              onChange={(e) => setNewModelName(e.target.value)}
              placeholder="e.g. DS-7608NI-K2"
              className="h-10 text-xs rounded-xl border-emerald-500/70 focus-visible:ring-emerald-500"
            />
            <DialogFooter className="gap-2 sm:gap-2">
              <DialogClose asChild>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setNewModelName('')}
                  className="h-9 text-xs font-semibold rounded-xl border-gray-200"
                >
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="button"
                onClick={handleAddNewModel}
                className="h-9 text-xs font-bold rounded-xl bg-[#52ab76] hover:bg-[#439663] text-white px-5"
              >
                Add Model
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
