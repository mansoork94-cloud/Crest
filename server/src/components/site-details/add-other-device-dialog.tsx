'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { collection, doc } from 'firebase/firestore';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { OtherDevice, OtherDeviceBrand, SiteDetail, OtherDeviceType } from '@/lib/types';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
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
import { Skeleton } from '@/components/ui/skeleton';
import { Check, ChevronsUpDown, Plus, Server, Box } from 'lucide-react';

const otherDeviceSchema = z.object({
  device: z.string().min(1, { message: 'Device name/type is required.' }),
  brand: z.string().optional(),
  quantity: z.coerce.number().min(1, { message: 'Min 1' }).optional(),
  model: z.string().optional(),
  firmware: z.string().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
});

const defaultNetworkDeviceOptions = ['Core Switch', 'Distribution Switch', 'Edge Switch', 'UPS', 'Rack'];
const defaultOtherMiscOptions = ['Screen', 'VMS'];

const DEFAULT_VALUES: z.infer<typeof otherDeviceSchema> = {
  device: '',
  brand: '',
  quantity: 1,
  model: '',
  firmware: '',
  username: '',
  password: '',
};

interface AddOtherDeviceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  siteDetailId: string;
  mode: 'network' | 'other';
  editingDevice?: OtherDevice | null;
  readOnly?: boolean;
  onCreated?: () => void;
}

export function AddOtherDeviceDialog({
  open,
  onOpenChange,
  siteDetailId,
  mode,
  editingDevice,
  readOnly = false,
  onCreated,
}: AddOtherDeviceDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const isNetworkMode = mode === 'network';
  const isEditing = Boolean(editingDevice);

  const [openDevicePopover, setOpenDevicePopover] = useState(false);
  const [openBrandPopover, setOpenBrandPopover] = useState(false);
  const [openModelPopover, setOpenModelPopover] = useState(false);
  const [showAddTypeDialog, setShowAddTypeDialog] = useState(false);
  const [showAddBrandDialog, setShowAddBrandDialog] = useState(false);
  const [showAddModelDialog, setShowAddModelDialog] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [newBrandName, setNewBrandName] = useState('');
  const [newModelName, setNewModelName] = useState('');

  const siteDetailRef = useMemoFirebase(
    () => (firestore && siteDetailId ? doc(firestore, 'siteDetails', siteDetailId) : null),
    [firestore, siteDetailId]
  );
  const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

  const brandsCollectionRef = useMemoFirebase(
    () => (firestore ? collection(firestore, 'otherDeviceBrands') : null),
    [firestore]
  );
  const { data: otherDeviceBrands, isLoading: areBrandsLoading } = useCollection<OtherDeviceBrand>(brandsCollectionRef);

  const typesCollectionRef = useMemoFirebase(
    () => (firestore ? collection(firestore, 'otherDeviceTypes') : null),
    [firestore]
  );
  const { data: customTypes, isLoading: areTypesLoading } = useCollection<OtherDeviceType>(typesCollectionRef);

  const form = useForm<z.infer<typeof otherDeviceSchema>>({
    resolver: zodResolver(otherDeviceSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (!open) return;
    if (editingDevice) {
      form.reset({
        device: editingDevice.device || '',
        brand: editingDevice.brand || '',
        quantity: editingDevice.device === 'VMS' ? undefined : (editingDevice.quantity ?? 1),
        model: editingDevice.model || '',
        firmware: editingDevice.firmware || '',
        username: editingDevice.username || '',
        password: editingDevice.password || '',
      });
    } else {
      form.reset(DEFAULT_VALUES);
    }
  }, [open, editingDevice, mode, form]);

  const watchedDevice = form.watch('device');
  const watchedBrand = form.watch('brand');

  useEffect(() => {
    if (watchedDevice === 'VMS') {
      form.setValue('quantity', undefined);
    } else if (form.getValues('quantity') === undefined) {
      form.setValue('quantity', 1);
    }
  }, [watchedDevice, form]);

  const activeOptions = useMemo(() => {
    const customNetwork = (customTypes || []).filter((t) => t.category === 'network').map((t) => t.name);
    const customOther = (customTypes || []).filter((t) => t.category === 'other').map((t) => t.name);

    if (isNetworkMode) {
      return [...new Set([...defaultNetworkDeviceOptions, ...customNetwork])].sort();
    }
    const base =
      siteDetail?.siteType === 'Both'
        ? [...defaultNetworkDeviceOptions, ...defaultOtherMiscOptions]
        : defaultOtherMiscOptions;
    const customs =
      siteDetail?.siteType === 'Both' ? [...customNetwork, ...customOther] : customOther;
    return [...new Set([...base, ...customs])].sort();
  }, [isNetworkMode, customTypes, siteDetail?.siteType]);

  const filteredBrands = useMemo(() => {
    if (!otherDeviceBrands || !watchedDevice) return [];
    return otherDeviceBrands.filter((brand) => brand.deviceType === watchedDevice);
  }, [otherDeviceBrands, watchedDevice]);

  const modelsForSelectedBrand = useMemo(() => {
    if (!watchedBrand || !filteredBrands) return [];
    const brand = filteredBrands.find((b) => b.name.toLowerCase() === watchedBrand.trim().toLowerCase());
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
  }, [watchedBrand, filteredBrands]);

  const handleAddNewType = async () => {
    if (!newTypeName.trim()) return;
    const name = newTypeName.trim();
    try {
      await apiAddDoc('otherDeviceTypes', {
        name,
        category: isNetworkMode ? 'network' : 'other',
        createdAt: new Date().toISOString(),
      });
      form.setValue('device', name);
      toast({ title: 'Device type added', description: `Registered "${name}".` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error adding type', description: error.message });
    } finally {
      setShowAddTypeDialog(false);
      setNewTypeName('');
    }
  };

  const handleAddNewBrand = async () => {
    if (!newBrandName.trim()) return;
    if (!watchedDevice) {
      toast({
        variant: 'destructive',
        title: 'Device Type Required',
        description: 'Please select a device type before adding a brand.',
      });
      return;
    }
    const name = newBrandName.trim();
    try {
      await apiAddDoc('otherDeviceBrands', {
        name,
        models: [],
        deviceType: watchedDevice,
        createdAt: new Date().toISOString(),
      });
      form.setValue('brand', name);
      form.setValue('model', '');
      toast({ title: 'Brand added', description: `Registered "${name}".` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error adding brand', description: error.message });
    } finally {
      setShowAddBrandDialog(false);
      setNewBrandName('');
    }
  };

  const handleAddNewModel = async () => {
    if (!newModelName.trim() || !watchedBrand) {
      toast({
        variant: 'destructive',
        title: 'Brand Required',
        description: 'Please select or enter a Brand first before adding a Model.',
      });
      return;
    }
    const modelName = newModelName.trim();
    const brandDoc = filteredBrands.find((b) => b.name.toLowerCase() === watchedBrand.trim().toLowerCase());
    try {
      if (brandDoc) {
        const existingModels = Array.isArray(brandDoc.models) ? brandDoc.models : [];
        const updatedModels = Array.from(new Set([...existingModels, modelName]));
        await apiUpdateDoc(`otherDeviceBrands/${brandDoc.id}`, { models: updatedModels });
      } else if (watchedDevice) {
        await apiAddDoc('otherDeviceBrands', {
          name: watchedBrand.trim(),
          models: [modelName],
          deviceType: watchedDevice,
          createdAt: new Date().toISOString(),
        });
      }
      form.setValue('model', modelName);
      toast({ title: 'Model added', description: `Registered "${modelName}".` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error adding model', description: error.message });
    } finally {
      setShowAddModelDialog(false);
      setNewModelName('');
    }
  };

  async function onSubmit(values: z.infer<typeof otherDeviceSchema>) {
    if (!siteDetailId || readOnly || siteDetail?.verificationStatus === 'Verified') return;

    const dataToSubmit: Record<string, any> = {
      device: values.device,
      ...(isEditing ? {} : { createdAt: new Date().toISOString() }),
    };
    if (values.brand) dataToSubmit.brand = values.brand;
    else if (isEditing) dataToSubmit.brand = null;
    if (values.model) dataToSubmit.model = values.model;
    else if (isEditing) dataToSubmit.model = null;
    if (values.firmware) dataToSubmit.firmware = values.firmware;
    else if (isEditing) dataToSubmit.firmware = null;
    if (values.username) dataToSubmit.username = values.username;
    else if (isEditing) dataToSubmit.username = null;
    if (values.password) dataToSubmit.password = values.password;
    else if (isEditing) dataToSubmit.password = null;
    if (values.device !== 'VMS') {
      dataToSubmit.quantity = values.quantity ?? 1;
    } else if (isEditing) {
      dataToSubmit.quantity = null;
    }

    try {
      if (editingDevice?.id) {
        await apiUpdateDoc(`siteDetails/${siteDetailId}/otherDevices/${editingDevice.id}`, dataToSubmit);
        toast({
          title: 'Device Updated',
          description: `${values.device} has been updated.`,
        });
      } else {
        await apiAddDoc(`siteDetails/${siteDetailId}/otherDevices`, dataToSubmit);
        toast({
          title: 'Device Added',
          description: `A new ${isNetworkMode ? 'network device' : 'device'} has been added to the site.`,
        });
      }
      form.reset(DEFAULT_VALUES);
      onOpenChange(false);
      onCreated?.();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: isEditing ? 'Error updating device' : 'Error adding device',
        description: err.message || (isEditing ? 'Could not update device.' : 'Could not add device.'),
      });
    }
  }

  const isLoading = isSiteDetailLoading || areBrandsLoading || areTypesLoading;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl rounded-2xl p-0 overflow-visible border-0 shadow-2xl bg-white [&>button]:text-white [&>button]:bg-white/15 [&>button]:hover:bg-white/25 [&>button]:rounded-full [&>button]:h-7 [&>button]:w-7 [&>button]:top-3 [&>button]:right-4 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100">
          <DialogHeader className="mx-0 mt-0 mb-0 rounded-t-2xl bg-gradient-to-r from-[#1c4b2f] via-[#27603e] to-[#3f8a5b] text-white px-5 py-3 text-left">
            <div className="flex items-center gap-2.5 pr-9">
              <div className="p-1.5 rounded-lg bg-white/15 text-white shrink-0">
                {isNetworkMode ? <Server className="h-4 w-4" /> : <Box className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-sm font-bold text-white truncate">
                  {readOnly
                    ? `${isNetworkMode ? 'Network Device' : 'Other Device'} Details`
                    : isEditing
                      ? `Edit ${editingDevice?.device || (isNetworkMode ? 'Network Device' : 'Other Device')}`
                      : `Add New ${isNetworkMode ? 'Network Device' : 'Other Device'}`}
                  {siteDetail?.name ? ` — ${siteDetail.name}` : ''}
                </DialogTitle>
                <DialogDescription className="text-[11px] text-emerald-100/90">
                  Configure device type, hardware details, firmware, and credentials.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 bg-white rounded-b-2xl">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
            ) : (
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5">
                  {/* Section 1: Device & Firmware */}
                  <div className="space-y-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-1.5 border-b border-gray-100 pb-1">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">
                        1
                      </span>
                      Device &amp; Firmware
                    </h3>

                    <div className="grid grid-cols-12 gap-2.5">
                      <FormField
                        control={form.control}
                        name="device"
                        render={({ field }) => (
                          <FormItem className="col-span-12 sm:col-span-5 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Device Type *</FormLabel>
                            <div className="flex items-center gap-1">
                              <Popover open={openDevicePopover} onOpenChange={setOpenDevicePopover}>
                                <PopoverTrigger asChild>
                                  <FormControl>
                                    <Button
                                      variant="outline"
                                      role="combobox"
                                      className={cn(
                                        'w-full justify-between h-8 text-xs rounded-lg border-gray-200 bg-white font-normal px-2.5',
                                        !field.value && 'text-muted-foreground'
                                      )}
                                    >
                                      <span className="truncate">{field.value || 'Select device type'}</span>
                                      <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                                    </Button>
                                  </FormControl>
                                </PopoverTrigger>
                                <PopoverContent
                                  portalled={false}
                                  className="w-[--radix-popover-trigger-width] min-w-[200px] p-0 text-xs rounded-xl"
                                  align="start"
                                >
                                  <Command>
                                    <CommandInput placeholder="Search device type..." className="text-xs" />
                                    <CommandList>
                                      <CommandEmpty className="text-xs py-2 text-center text-gray-500">
                                        No device type found.
                                      </CommandEmpty>
                                      <CommandGroup>
                                        {activeOptions.map((option) => (
                                          <CommandItem
                                            value={option}
                                            key={option}
                                            className="text-xs cursor-pointer"
                                            onSelect={() => {
                                              form.setValue('device', option);
                                              form.setValue('brand', '');
                                              form.setValue('model', '');
                                              setOpenDevicePopover(false);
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
                              <Button
                                variant="outline"
                                size="icon"
                                type="button"
                                onClick={() => setShowAddTypeDialog(true)}
                                title="Add custom device type"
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
                        name="quantity"
                        render={({ field }) => (
                          <FormItem className="col-span-4 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Qty</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="1"
                                disabled={watchedDevice === 'VMS'}
                                {...field}
                                value={watchedDevice === 'VMS' ? '' : (field.value ?? 1)}
                                placeholder={watchedDevice === 'VMS' ? '—' : '1'}
                                className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white px-2.5"
                              />
                            </FormControl>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="firmware"
                        render={({ field }) => (
                          <FormItem className="col-span-8 sm:col-span-5 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Firmware</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="e.g. v2.1.4"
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

                  {/* Section 2: Brand, Model & Credentials */}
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
                          <FormItem className="col-span-12 sm:col-span-4 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Brand</FormLabel>
                            <div className="flex items-center gap-1">
                              <Popover open={openBrandPopover} onOpenChange={setOpenBrandPopover}>
                                <PopoverAnchor asChild>
                                  <div className="relative w-full">
                                    <FormControl>
                                      <Input
                                        placeholder="e.g. Cisco / APC"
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
                                        {filteredBrands.map((brand) => (
                                          <CommandItem
                                            value={brand.name}
                                            key={brand.id}
                                            className="text-xs cursor-pointer"
                                            onSelect={() => {
                                              form.setValue('brand', brand.name);
                                              form.setValue('model', '');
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
                                title="Add brand to catalog"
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
                                        placeholder="Model number"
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
                                    <CommandInput placeholder="Search models..." className="text-xs" />
                                    <CommandList>
                                      <CommandEmpty className="text-xs py-2 text-center text-gray-500">
                                        No catalog model. Type directly.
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
                                className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white px-2"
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
                          <FormItem className="col-span-6 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Password</FormLabel>
                            <FormControl>
                              <Input
                                type="text"
                                placeholder="••••••"
                                {...field}
                                value={field.value ?? ''}
                                className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white px-2"
                              />
                            </FormControl>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />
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
                            : 'Adding...'
                          : isEditing
                            ? 'Save Changes'
                            : isNetworkMode
                              ? 'Add Network Device'
                              : 'Add Device'}
                      </Button>
                    )}
                  </div>
                </form>
              </Form>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Quick-Add Device Type */}
      <Dialog open={showAddTypeDialog} onOpenChange={setShowAddTypeDialog}>
        <DialogContent className="rounded-2xl max-w-md p-0 overflow-hidden border-0 shadow-2xl bg-white [&>button]:text-white [&>button]:bg-white/15 [&>button]:hover:bg-white/25 [&>button]:rounded-full [&>button]:h-8 [&>button]:w-8 [&>button]:top-3.5 [&>button]:right-4 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100">
          <DialogHeader className="mx-0 mt-0 mb-0 bg-gradient-to-r from-[#1c4b2f] via-[#27603e] to-[#3f8a5b] text-white px-6 py-4 text-left">
            <DialogTitle className="text-base font-bold text-white pr-8">Add New Device Type</DialogTitle>
            <DialogDescription className="text-xs text-emerald-100/90">
              Enter the name of the new {isNetworkMode ? 'network' : 'other'} device type.
            </DialogDescription>
          </DialogHeader>
          <div className="p-6 space-y-5 bg-white">
            <Input
              value={newTypeName}
              onChange={(e) => setNewTypeName(e.target.value)}
              placeholder={isNetworkMode ? 'e.g. PoE Injector' : 'e.g. Video Wall Controller'}
              className="h-10 text-xs rounded-xl border-emerald-500/70 focus-visible:ring-emerald-500"
            />
            <DialogFooter className="gap-2 sm:gap-2">
              <DialogClose asChild>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setNewTypeName('')}
                  className="h-9 text-xs font-semibold rounded-xl border-gray-200"
                >
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="button"
                onClick={handleAddNewType}
                className="h-9 text-xs font-bold rounded-xl bg-[#52ab76] hover:bg-[#439663] text-white px-5"
              >
                Add Type
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Quick-Add Brand */}
      <Dialog open={showAddBrandDialog} onOpenChange={setShowAddBrandDialog}>
        <DialogContent className="rounded-2xl max-w-md p-0 overflow-hidden border-0 shadow-2xl bg-white [&>button]:text-white [&>button]:bg-white/15 [&>button]:hover:bg-white/25 [&>button]:rounded-full [&>button]:h-8 [&>button]:w-8 [&>button]:top-3.5 [&>button]:right-4 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100">
          <DialogHeader className="mx-0 mt-0 mb-0 bg-gradient-to-r from-[#1c4b2f] via-[#27603e] to-[#3f8a5b] text-white px-6 py-4 text-left">
            <DialogTitle className="text-base font-bold text-white pr-8">Add New Brand</DialogTitle>
            <DialogDescription className="text-xs text-emerald-100/90">
              Register a new brand for {watchedDevice || 'this device type'}.
            </DialogDescription>
          </DialogHeader>
          <div className="p-6 space-y-5 bg-white">
            <Input
              value={newBrandName}
              onChange={(e) => setNewBrandName(e.target.value)}
              placeholder="e.g. Cisco"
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

      {/* Quick-Add Model */}
      <Dialog open={showAddModelDialog} onOpenChange={setShowAddModelDialog}>
        <DialogContent className="rounded-2xl max-w-md p-0 overflow-hidden border-0 shadow-2xl bg-white [&>button]:text-white [&>button]:bg-white/15 [&>button]:hover:bg-white/25 [&>button]:rounded-full [&>button]:h-8 [&>button]:w-8 [&>button]:top-3.5 [&>button]:right-4 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100">
          <DialogHeader className="mx-0 mt-0 mb-0 bg-gradient-to-r from-[#1c4b2f] via-[#27603e] to-[#3f8a5b] text-white px-6 py-4 text-left">
            <DialogTitle className="text-base font-bold text-white pr-8">
              Add New Model{watchedBrand ? ` for ${watchedBrand}` : ''}
            </DialogTitle>
            <DialogDescription className="text-xs text-emerald-100/90">
              Enter the new model number for this brand.
            </DialogDescription>
          </DialogHeader>
          <div className="p-6 space-y-5 bg-white">
            <Input
              value={newModelName}
              onChange={(e) => setNewModelName(e.target.value)}
              placeholder="e.g. SG350-28P"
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
