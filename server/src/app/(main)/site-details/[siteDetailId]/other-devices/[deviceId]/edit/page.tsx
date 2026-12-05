'use client';

import { useForm } from 'react-hook-form';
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
} from '@/components/ui/form';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Check, ChevronsUpDown, Plus, Lock, Server } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { OtherDevice, OtherDeviceBrand, SiteDetail, OtherDeviceType } from '@/lib/types';
import { useEffect, useState, useMemo, useRef } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
} from '@/components/ui/alert-dialog';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Badge } from '@/components/ui/badge';
import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const otherDeviceSchema = z.object({
  device: z.string().min(1, 'Device name is required'),
  brand: z.string().optional(),
  quantity: z.coerce.number().min(1, { message: 'Quantity must be at least 1' }).optional(),
  model: z.string().optional(),
  firmware: z.string().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
});

const defaultNetworkDeviceOptions = ["Core Switch", "Distribution Switch", "Edge Switch", "UPS", "Rack"];
const defaultOtherMiscOptions = ["Screen", "VMS"];

export default function EditOtherDevicePage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string; deviceId: string }>();
  const { siteDetailId, deviceId } = params;
  const { toast } = useToast();
  
  const [openDevicePopover, setOpenDevicePopover] = useState(false);
  const [openBrandPopover, setOpenBrandPopover] = useState(false);
  const [openModelPopover, setOpenModelPopover] = useState(false);
  const [showAddBrandDialog, setShowAddBrandDialog] = useState(false);
  const [showAddModelDialog, setShowAddModelDialog] = useState(false);
  const [showAddTypeDialog, setShowAddTypeDialog] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newModelName, setNewModelName] = useState('');
  const [newTypeName, setNewType] = useState('');
  const [showWarning, setShowWarning] = useState(false);
  const [pendingData, setPendingData] = useState<z.infer<typeof otherDeviceSchema> | null>(null);

  // Use a ref to track if we are currently loading the initial data
  const isInitialLoad = useRef(true);

  const deviceRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'siteDetails', siteDetailId, 'otherDevices', deviceId);
  }, [firestore, siteDetailId, deviceId]);
  const { data: deviceData, isLoading: isDeviceLoading } = useDoc<OtherDevice>(deviceRef);

  const siteDetailRef = useMemoFirebase(() => (firestore ? doc(firestore, 'siteDetails', siteDetailId) : null), [firestore, siteDetailId]);
  const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

  const brandsCollectionRef = useMemoFirebase(() => (firestore ? collection(firestore, 'otherDeviceBrands') : null), [firestore]);
  const { data: otherDeviceBrands, isLoading: areBrandsLoading } = useCollection<OtherDeviceBrand>(brandsCollectionRef);

  const typesCollectionRef = useMemoFirebase(() => (firestore ? collection(firestore, 'otherDeviceTypes') : null), [firestore]);
  const { data: customTypes, isLoading: areTypesLoading } = useCollection<OtherDeviceType>(typesCollectionRef);

  const form = useForm<z.infer<typeof otherDeviceSchema>>({
    resolver: zodResolver(otherDeviceSchema),
    defaultValues: {
        device: '',
        brand: '',
        quantity: 1,
        model: '',
        firmware: '',
        username: '',
        password: '',
    },
  });
  
  useLeavePrompt(form.formState.isDirty);
  
  const isVerified = siteDetail?.verificationStatus === 'Verified';

  const watchedDevice = form.watch('device');
  const watchedBrand = form.watch('brand');

  const isNetworkDevice = useMemo(() => defaultNetworkDeviceOptions.includes(watchedDevice) || customTypes?.find(t => t.name === watchedDevice)?.category === 'network', [watchedDevice, customTypes]);

  const activeOptions = useMemo(() => {
    const customNetwork = (customTypes || []).filter(t => t.category === 'network').map(t => t.name);
    const customOther = (customTypes || []).filter(t => t.category === 'other').map(t => t.name);

    if (isNetworkDevice) {
        return [...new Set([...defaultNetworkDeviceOptions, ...customNetwork])].sort();
    } else {
        const base = siteDetail?.siteType === 'Both' ? [...defaultNetworkDeviceOptions, ...defaultOtherMiscOptions] : defaultOtherMiscOptions;
        const customs = siteDetail?.siteType === 'Both' ? [...customNetwork, ...customOther] : customOther;
        return [...new Set([...base, ...customs])].sort();
    }
  }, [isNetworkDevice, customTypes, siteDetail?.siteType]);

  // Handle resetting brand/model when device type changes
  useEffect(() => {
    if (isInitialLoad.current) return;
    
    form.setValue('brand', '');
    form.setValue('model', '');
  }, [watchedDevice, form]);

  // Handle resetting model when brand changes
  useEffect(() => {
    if (isInitialLoad.current) return;
    form.setValue('model', '');
  }, [watchedBrand, form]);

  useEffect(() => {
      if (deviceData) {
          form.reset({
              ...deviceData,
              quantity: deviceData.quantity ?? 1,
              brand: deviceData.brand || '',
              model: deviceData.model || '',
              firmware: deviceData.firmware || '',
              username: deviceData.username || '',
              password: deviceData.password || '',
          });
          setTimeout(() => {
            isInitialLoad.current = false;
          }, 100);
      }
  }, [deviceData, form]);

  const filteredBrands = useMemo(() => {
      if (!otherDeviceBrands || !watchedDevice) return [];
      return otherDeviceBrands.filter(brand => brand.deviceType === watchedDevice);
  }, [otherDeviceBrands, watchedDevice]);

  const modelsForSelectedBrand = useMemo(() => {
    if (!watchedBrand || !filteredBrands) return [];
    const brand = filteredBrands.find(b => b.name === watchedBrand);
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
    const newType = {
        name: newTypeName.trim(),
        category: isNetworkDevice ? 'network' : 'other',
        createdAt: new Date().toISOString(),
    };
    try {
        await apiAddDoc('otherDeviceTypes', newType);
        form.setValue('device', newType.name);
        toast({ title: 'Device type added' });
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error adding type', description: error.message });
    } finally {
        setShowAddTypeDialog(false);
        setNewType('');
    }
  };

  const handleAddNewBrand = async () => {
    if (!newBrandName.trim()) return;
    if (!watchedDevice) {
        toast({ variant: 'destructive', title: 'Device Type Required', description: 'Please select a device type before adding a brand.' });
        return;
    }
    const newBrand = {
      name: newBrandName.trim(),
      models: [],
      deviceType: watchedDevice,
      createdAt: new Date().toISOString(),
    };
    try {
      await apiAddDoc('otherDeviceBrands', newBrand);
      form.setValue('brand', newBrand.name);
      toast({ title: 'Brand added' });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error adding brand',
        description: error.message,
      });
    } finally {
      setShowAddBrandDialog(false);
      setNewBrandName('');
    }
  };

  const handleAddNewModel = async () => {
    if (!newModelName.trim() || !watchedBrand || !filteredBrands) return;
    const brandDoc = filteredBrands.find(b => b.name === watchedBrand);
    if (!brandDoc) {
      toast({
        variant: 'destructive',
        title: 'Please wait',
        description: 'The brand record is still being prepared. Please try again in a moment.',
      });
      return;
    }

    try {
      const existingModels = Array.isArray(brandDoc.models) ? brandDoc.models : [];
      const updatedModels = [...existingModels, newModelName.trim()];
      await apiUpdateDoc(`otherDeviceBrands/${brandDoc.id}`, { models: updatedModels });
      form.setValue('model', newModelName.trim());
      toast({ title: 'Model added' });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error adding model',
        description: error.message,
      });
    } finally {
      setShowAddModelDialog(false);
      setNewModelName('');
    }
  };

  const proceedWithSubmit = async (values: z.infer<typeof otherDeviceSchema>) => {
    if (!siteDetailId || !deviceId || isVerified) return;

    const dataToSubmit: { [key: string]: any } = {
        device: values.device,
        brand: values.brand || null,
        model: values.model || null,
        firmware: values.firmware || null,
        username: values.username || null,
        password: values.password || null,
    };
    
    if (values.device !== 'VMS') {
        dataToSubmit.quantity = values.quantity ?? 1;
    } else {
        dataToSubmit.quantity = null;
    }

    try {
      await apiUpdateDoc(`siteDetails/${siteDetailId}/otherDevices/${deviceId}`, dataToSubmit);
      
      toast({
        title: 'Device Updated',
        description: `The device details have been successfully updated.`,
      });
      form.reset(values);
      router.push(`/site-details/${siteDetailId}?tab=${isNetworkDevice ? 'network-devices' : 'other-devices'}`);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Error updating device',
        description: err.message || 'Could not update device.',
      });
    }
  };

  function onSubmit(values: z.infer<typeof otherDeviceSchema>) {
    const optionalFields: (keyof z.infer<typeof otherDeviceSchema>)[] = ['brand', 'model', 'firmware', 'username', 'password'];
    if (values.device !== 'VMS') {
        optionalFields.push('quantity');
    }

    const hasEmptyFields = optionalFields.some(field => {
        const value = values[field];
        return value === undefined || value === '' || value === null;
    });

    if (hasEmptyFields) {
        setPendingData(values);
        setShowWarning(true);
    } else {
        proceedWithSubmit(values);
    }
  }

  const isLoading = isDeviceLoading || isSiteDetailLoading || areBrandsLoading || areTypesLoading;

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

  if (!deviceData) {
    return (
      <div className="max-w-7xl mx-auto p-5 text-center">
        <p className="text-xs text-gray-500">Device not found.</p>
        <Button variant="ghost" asChild className="mt-2 text-xs">
          <Link href={`/site-details/${siteDetailId}`}>Back to Site Detail</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={isVerified ? `View Device: ${deviceData.device}` : `Edit Device: ${deviceData.device}`}
        subtitle={isVerified ? "Details for the verified device record." : `Update specifications for ${deviceData.device}.`}
        badge={isVerified ? 'Verified • Locked' : (isNetworkDevice ? 'Network' : 'Other Device')}
        icon={<Server className="h-5 w-5" />}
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
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <Server className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base font-bold text-gray-900">
                        {isVerified ? "View Device" : "Device Specifications"}
                      </CardTitle>
                      {isVerified && (
                        <Badge variant="destructive" className="gap-1 uppercase font-bold text-[9px] tracking-wider rounded-full px-2 py-0.5">
                          <Lock className="h-3 w-3" /> Locked - Verified
                        </Badge>
                      )}
                    </div>
                    <CardDescription className="text-xs text-gray-500">
                      {isVerified ? "Details for the verified device record." : `Update specifications for ${deviceData.device}.`}
                    </CardDescription>
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: General Device Information */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">1</span>
                  General Device Information
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                  {/* Device Type */}
                  <FormField
                    control={form.control}
                    name="device"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Device Type *</FormLabel>
                        <div className="flex items-center gap-2">
                          <Popover open={openDevicePopover} onOpenChange={setOpenDevicePopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal", !field.value && "text-muted-foreground")}
                                  disabled={isVerified}
                                >
                                  {field.value
                                    ? activeOptions.find((d) => d === field.value) || field.value
                                    : "Select device type"}
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                              <Command>
                                <CommandInput placeholder="Search device..." className="text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs py-2 text-center text-gray-500">No device found.</CommandEmpty>
                                  <CommandGroup>
                                    {activeOptions.map((d) => (
                                      <CommandItem
                                        value={d}
                                        key={d}
                                        className="text-xs cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("device", d === field.value ? "" : d);
                                          setOpenDevicePopover(false);
                                        }}
                                      >
                                        <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", d === field.value ? "opacity-100" : "opacity-0")} />
                                        {d}
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          {!isVerified && (
                            <Button 
                              variant="outline" 
                              size="icon" 
                              type="button" 
                              onClick={() => setShowAddTypeDialog(true)} 
                              className="h-9 w-9 shrink-0 rounded-lg border-gray-200 text-gray-500 hover:text-[#52ab76] hover:bg-emerald-50"
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  {/* Quantity */}
                  {watchedDevice !== 'VMS' && (
                    <FormField 
                      control={form.control} 
                      name="quantity" 
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Quantity</FormLabel>
                          <FormControl>
                            <Input 
                              type="number" 
                              min="1" 
                              disabled={isVerified}
                              {...field} 
                              value={field.value ?? ''}
                              className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" 
                            />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )} 
                    />
                  )}

                  {/* Firmware / Rack Size / Screen Size */}
                  <FormField 
                    control={form.control} 
                    name="firmware" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">
                          {watchedDevice === 'Rack' ? 'Rack Size (U)' : watchedDevice === 'Screen' ? 'Screen Size (Inches)' : 'Firmware / Specification'}
                        </FormLabel>
                        <FormControl>
                          <Input 
                            placeholder={watchedDevice === 'Rack' ? 'e.g. 42' : watchedDevice === 'Screen' ? 'e.g. 55' : 'e.g. v2.1.0'} 
                            disabled={isVerified}
                            {...field} 
                            value={field.value ?? ''} 
                            className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" 
                          />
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  {/* Brand */}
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
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal", !field.value && "text-muted-foreground")}
                                  disabled={areBrandsLoading || !watchedDevice || isVerified}
                                >
                                  {field.value || (!watchedDevice ? "Select device type first" : areBrandsLoading ? "Loading..." : "Select brand")}
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                              <Command>
                                <CommandInput placeholder="Search brand..." className="text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs py-2 text-center text-gray-500">No brand found for this device type.</CommandEmpty>
                                  <CommandGroup>
                                    {filteredBrands?.map((brand) => (
                                      <CommandItem
                                        value={brand.name}
                                        key={brand.id}
                                        className="text-xs cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("brand", brand.name === field.value ? "" : brand.name);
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
                          {!isVerified && (
                            <Button 
                              variant="outline" 
                              size="icon" 
                              type="button" 
                              onClick={() => setShowAddBrandDialog(true)} 
                              disabled={!watchedDevice}
                              className="h-9 w-9 shrink-0 rounded-lg border-gray-200 text-gray-500 hover:text-[#52ab76] hover:bg-emerald-50"
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  {/* Model */}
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
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal", !field.value && "text-muted-foreground")}
                                  disabled={!watchedBrand || isVerified}
                                >
                                  {field.value || (!watchedBrand ? "Select brand first" : "Select model")}
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                              <Command>
                                <CommandInput placeholder="Search model..." className="text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs py-2 text-center text-gray-500">No models for this brand.</CommandEmpty>
                                  <CommandGroup>
                                    {modelsForSelectedBrand.map((model) => (
                                      <CommandItem
                                        value={model}
                                        key={model}
                                        className="text-xs cursor-pointer"
                                        onSelect={() => {
                                          form.setValue("model", model === field.value ? "" : model);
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
                          {!isVerified && (
                            <Button 
                              variant="outline" 
                              size="icon" 
                              type="button" 
                              onClick={() => setShowAddModelDialog(true)} 
                              disabled={!watchedBrand}
                              className="h-9 w-9 shrink-0 rounded-lg border-gray-200 text-gray-500 hover:text-[#52ab76] hover:bg-emerald-50"
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 3: Credentials & Access */}
              <div className="space-y-4 pt-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">3</span>
                  Credentials & Access (Optional)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  <FormField 
                    control={form.control} 
                    name="username" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Username</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="admin" 
                            disabled={isVerified}
                            {...field} 
                            value={field.value ?? ''} 
                            className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" 
                          />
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
                          <Input 
                            type="text" 
                            placeholder="Password" 
                            disabled={isVerified}
                            {...field} 
                            value={field.value ?? ''} 
                            className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" 
                          />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )} 
                  />
                </div>
              </div>

              {/* Form Action Buttons */}
              {!isVerified && (
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.back()}
                    className="h-9 px-4 text-xs font-semibold rounded-lg border-gray-200 hover:bg-gray-50"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={form.formState.isSubmitting}
                    className="h-9 px-5 text-xs font-semibold rounded-lg bg-[#52ab76] hover:bg-[#469365] text-white shadow-sm transition-all"
                  >
                    {form.formState.isSubmitting ? 'Saving...' : 'Update Device'}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </form>
      </Form>

      {/* Dialog: Add New Device Type */}
      <Dialog open={showAddTypeDialog} onOpenChange={setShowAddTypeDialog}>
        <DialogContent className="rounded-xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">Add New Device Type</DialogTitle>
            <DialogDescription className="text-xs text-gray-500">
              Create a new category for {isNetworkDevice ? 'network' : 'other'} equipment.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Input 
              value={newTypeName} 
              onChange={(e) => setNewType(e.target.value)} 
              placeholder="e.g. Core Router" 
              className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" 
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose asChild>
              <Button variant="outline" type="button" onClick={() => setNewType('')} className="h-8 text-xs font-semibold rounded-lg">
                Cancel
              </Button>
            </DialogClose>
            <Button type="button" onClick={handleAddNewType} className="h-8 text-xs font-semibold rounded-lg bg-[#52ab76] hover:bg-[#469365] text-white">
              Add Type
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Add New Brand */}
      <Dialog open={showAddBrandDialog} onOpenChange={setShowAddBrandDialog}>
        <DialogContent className="rounded-xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">Add New Brand</DialogTitle>
            <DialogDescription className="text-xs text-gray-500">
              Enter the brand name for {watchedDevice || 'the selected device'}.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Input 
              value={newBrandName} 
              onChange={(e) => setNewBrandName(e.target.value)} 
              placeholder="e.g. Cisco" 
              className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" 
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose asChild>
              <Button variant="outline" type="button" onClick={() => setNewBrandName('')} className="h-8 text-xs font-semibold rounded-lg">
                Cancel
              </Button>
            </DialogClose>
            <Button type="button" onClick={handleAddNewBrand} disabled={!watchedDevice} className="h-8 text-xs font-semibold rounded-lg bg-[#52ab76] hover:bg-[#469365] text-white">
              Add Brand
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Add New Model */}
      <Dialog open={showAddModelDialog} onOpenChange={setShowAddModelDialog}>
        <DialogContent className="rounded-xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">Add New Model for {watchedBrand}</DialogTitle>
            <DialogDescription className="text-xs text-gray-500">
              Enter the new model designation.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Input 
              value={newModelName} 
              onChange={(e) => setNewModelName(e.target.value)} 
              placeholder="e.g. Catalyst 3850" 
              className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500" 
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose asChild>
              <Button variant="outline" type="button" onClick={() => setNewModelName('')} className="h-8 text-xs font-semibold rounded-lg">
                Cancel
              </Button>
            </DialogClose>
            <Button type="button" onClick={handleAddNewModel} className="h-8 text-xs font-semibold rounded-lg bg-[#52ab76] hover:bg-[#469365] text-white">
              Add Model
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Alert Dialog: Incomplete Fields Warning */}
      <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent className="rounded-xl max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-gray-900">Incomplete Optional Fields</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-500">
              Some optional fields (such as brand, model, or credentials) were left empty. Would you like to proceed anyway?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingData(null)} className="h-8 text-xs font-semibold rounded-lg">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                if (pendingData) {
                  proceedWithSubmit(pendingData);
                }
              }}
              className="h-8 text-xs font-semibold rounded-lg bg-[#52ab76] hover:bg-[#469365] text-white"
            >
              Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
