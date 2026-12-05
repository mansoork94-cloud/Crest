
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
import { ArrowLeft, Check, ChevronsUpDown, Plus, Camera, Lock } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Camera as CameraType, SiteDetail, CameraBrand } from '@/lib/types';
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
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Badge } from '@/components/ui/badge';
import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const cameraSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  level: z.string().optional(),
  drawingNumber: z.string().optional(),
  brand: z.string().optional(),
  model: z.string().optional(),
  ipAddress: z.string().min(1, 'IP Address is required'),
  nvr: z.string().optional(),
  frameRate: z.coerce.number().optional(),
  bitrate: z.coerce.number().optional(),
  encoding: z.string().optional(),
  resolution: z.string().optional(),
  location: z.string().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
});

const cameraLevels = ["Identification", "Recognition", "Detection", "Vehicle view", "Client purpose"];
const encodingOptions = ["H.264", "H.265"];
const resolutionOptions = [
  { value: '1280x720', label: '720p HD' },
  { value: '1920x1080', label: '1080p Full HD' },
];

export default function EditCameraPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string; cameraId: string }>();
  const { siteDetailId, cameraId } = params;
  const { toast } = useToast();
  const [openLevelPopover, setOpenLevelPopover] = useState(false);
  const [openEncodingPopover, setOpenEncodingPopover] = useState(false);
  const [openResolutionPopover, setOpenResolutionPopover] = useState(false);
  const [openNvrPopover, setOpenNvrPopover] = useState(false);
  const [openBrandPopover, setOpenBrandPopover] = useState(false);
  const [openModelPopover, setOpenModelPopover] = useState(false);
  const [showAddBrandDialog, setShowAddBrandDialog] = useState(false);
  const [showAddModelDialog, setShowAddModelDialog] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newModelName, setNewModelName] = useState('');

  const cameraRef = useMemoFirebase(() => {
    if (!firestore || !siteDetailId || !cameraId) return null;
    return doc(firestore, 'siteDetails', siteDetailId, 'cameras', cameraId);
  }, [firestore, siteDetailId, cameraId]);
  const { data: camera, isLoading: isCameraLoading } = useDoc<CameraType>(cameraRef);
  
  const camerasCollectionRef = useMemoFirebase(() => {
    if (!firestore || !siteDetailId) return null;
    return collection(firestore, 'siteDetails', siteDetailId, 'cameras');
  }, [firestore, siteDetailId]);
  const { data: existingCameras, isLoading: areCamerasLoading } = useCollection<CameraType>(camerasCollectionRef);

  const siteDetailRef = useMemoFirebase(() => {
    if (!firestore || !siteDetailId) return null;
    return doc(firestore, 'siteDetails', siteDetailId);
  }, [firestore, siteDetailId]);
  const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

  const brandsCollectionRef = useMemoFirebase(() => (firestore ? collection(firestore, 'cameraBrands') : null), [firestore]);
  const { data: cameraBrands, isLoading: areBrandsLoading } = useCollection<CameraBrand>(brandsCollectionRef);

  const nvrOptions = useMemo(() => {
    if (!siteDetail?.totalNvrs || siteDetail.totalNvrs <= 0) {
      return [];
    }
    return Array.from({ length: siteDetail.totalNvrs }, (_, i) => `NVR${(i + 1).toString().padStart(2, '0')}`);
  }, [siteDetail?.totalNvrs]);

  const form = useForm<z.infer<typeof cameraSchema>>({
    resolver: zodResolver(cameraSchema),
    defaultValues: {},
  });
  
  useLeavePrompt(form.formState.isDirty);
  
  const isVerified = siteDetail?.verificationStatus === 'Verified';

  const selectedBrandName = form.watch('brand');
  const modelsForSelectedBrand = useMemo(() => {
    if (!selectedBrandName || !cameraBrands) return [];
    const brand = cameraBrands.find(b => b?.name && b.name.trim().toLowerCase() === selectedBrandName.trim().toLowerCase());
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
  }, [selectedBrandName, cameraBrands]);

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

  useEffect(() => {
    if (camera) {
      form.reset({
        ...camera,
        level: camera.level || '',
        drawingNumber: camera.drawingNumber || '',
        brand: camera.brand || '',
        model: camera.model || '',
        ipAddress: camera.ipAddress || '',
        nvr: camera.nvr || '',
        frameRate: camera.frameRate || undefined,
        bitrate: camera.bitrate || undefined,
        encoding: camera.encoding || '',
        resolution: camera.resolution || '',
        location: camera.location || '',
        username: camera.username || '',
        password: camera.password || '',
      });
    }
  }, [camera, form]);

  const handleAddNewBrand = async () => {
    if (!newBrandName.trim()) return;
    const name = newBrandName.trim();
    const newBrand = {
      name,
      models: [],
    };
    try {
      await apiAddDoc('cameraBrands', newBrand);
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
    const brandDoc = cameraBrands?.find(b => b?.name && b.name.trim().toLowerCase() === selectedBrandName.trim().toLowerCase());
    
    try {
      if (brandDoc) {
        const existingModels = Array.isArray(brandDoc.models) ? brandDoc.models : (typeof brandDoc.models === 'string' ? JSON.parse(brandDoc.models || '[]') : []);
        const updatedModels = Array.from(new Set([...existingModels, modelName]));
        await apiUpdateDoc(`cameraBrands/${brandDoc.id}`, { models: updatedModels });
      } else {
        await apiAddDoc('cameraBrands', {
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

  async function onSubmit(values: z.infer<typeof cameraSchema>) {
    if (!siteDetailId || !cameraId || isVerified) return;
    
    const normalizedName = values.name.trim().toLowerCase();
    const originalName = (camera?.name || '').trim().toLowerCase();
    if (
      normalizedName !== originalName &&
      existingCameras?.some(c => c.id !== cameraId && (c.name || '').trim().toLowerCase() === normalizedName)
    ) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Name',
        description: 'A camera with this name already exists for this site.',
      });
      return;
    }

    const normalizedIp = values.ipAddress.trim();
    const originalIp = (camera?.ipAddress || '').trim();
    if (
      normalizedIp &&
      normalizedIp !== '0.0.0.0' &&
      normalizedIp !== originalIp &&
      existingCameras?.some(c => c.id !== cameraId && (c.ipAddress || '').trim() === normalizedIp)
    ) {
      toast({
        variant: 'destructive',
        title: 'Duplicate IP Address',
        description: 'A camera with this IP address already exists for this site.',
      });
      return;
    }

    const dataToSubmit = Object.fromEntries(
      Object.entries({
        ...values,
        frameRate: values.frameRate ?? null,
        bitrate: values.bitrate ?? null,
      }).filter(([_, v]) => v !== undefined)
    );

    try {
      // Ensure brand and model are saved correspondingly to cameraBrands in database
      const brandName = values.brand?.trim();
      const modelName = values.model?.trim();
      if (brandName) {
        const brandDoc = cameraBrands?.find(b => b?.name && b.name.trim().toLowerCase() === brandName.toLowerCase());
        if (brandDoc) {
          if (modelName) {
            const existingModels = Array.isArray(brandDoc.models) ? brandDoc.models : (typeof brandDoc.models === 'string' ? JSON.parse(brandDoc.models || '[]') : []);
            if (!existingModels.some((m: string) => m.toLowerCase() === modelName.toLowerCase())) {
              const updatedModels = [...existingModels, modelName];
              await apiUpdateDoc(`cameraBrands/${brandDoc.id}`, { models: updatedModels });
            }
          }
        } else {
          await apiAddDoc('cameraBrands', {
            name: brandName,
            models: modelName ? [modelName] : [],
          });
        }
      }

      await apiUpdateDoc(`siteDetails/${siteDetailId}/cameras/${cameraId}`, dataToSubmit);

      toast({
        title: 'Camera Updated',
        description: `The camera details have been updated.`,
      });
      form.reset({}, { keepValues: true });
      router.push(`/site-details/${siteDetailId}?tab=cameras`);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error updating camera',
        description: error.message || 'Could not update camera.',
      });
    }
  }

  const isLoading = isCameraLoading || isSiteDetailLoading || areBrandsLoading || areCamerasLoading;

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

  if (!camera) {
    return (
      <div className="max-w-7xl mx-auto p-6 text-center text-xs text-gray-500">
        Camera not found.
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={isVerified ? `View Camera: ${camera.name}` : `Edit Camera: ${camera.name}`}
        subtitle={isVerified ? `View-only specifications for ${camera.name}.` : `Update specifications and configuration for ${camera.name}.`}
        badge={isVerified ? 'Verified • Locked' : (camera.ipAddress || 'Camera')}
        icon={<Camera className="h-5 w-5" />}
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
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <Camera className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-bold text-gray-900">{isVerified ? "View Camera" : "Camera Specifications"}</CardTitle>
                    <CardDescription className="text-xs text-gray-500">
                      {isVerified ? `View-only specifications for ${camera.name}.` : `Update specifications and configuration for ${camera.name}.`}
                    </CardDescription>
                  </div>
                </div>
                {isVerified && (
                  <Badge variant="destructive" className="gap-1.5 uppercase font-black text-[10px] tracking-widest">
                    <Lock className="h-3 w-3" /> Locked - Verified
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: General Camera Settings */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">1</span>
                  General Camera Settings
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Camera Name *</FormLabel>
                        <FormControl>
                          <Input placeholder="CAM-01 / Main Gate" {...field} disabled={isVerified} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white disabled:bg-gray-50 disabled:text-gray-500" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="level"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Camera Level</FormLabel>
                        <Popover open={openLevelPopover} onOpenChange={setOpenLevelPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                disabled={isVerified}
                                className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal disabled:bg-gray-50 disabled:text-gray-500", !field.value && "text-muted-foreground")}
                              >
                                {field.value || "Select level"}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                            <Command>
                              <CommandInput placeholder="Search level..." className="text-xs" />
                              <CommandList>
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No level found.</CommandEmpty>
                                <CommandGroup>
                                  {cameraLevels.map((level) => (
                                    <CommandItem
                                      value={level}
                                      key={level}
                                      className="text-xs cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("level", level === field.value ? "" : level)
                                        setOpenLevelPopover(false)
                                      }}
                                    >
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", level === field.value ? "opacity-100" : "opacity-0")} />
                                      {level}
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
                    name="drawingNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Drawing Number</FormLabel>
                        <FormControl>
                          <Input placeholder="DWG-102-B" {...field} value={field.value ?? ''} disabled={isVerified} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white disabled:bg-gray-50 disabled:text-gray-500" />
                        </FormControl>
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
                          <Input placeholder="192.168.1.201" {...field} disabled={isVerified} className="h-9 text-xs font-mono rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white disabled:bg-gray-50 disabled:text-gray-500" />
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
                                    disabled={isVerified}
                                    onChange={(e) => field.onChange(e.target.value)}
                                    className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white pr-8 disabled:bg-gray-50 disabled:text-gray-500"
                                  />
                                  {!isVerified && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setOpenBrandPopover(!openBrandPopover)}
                                      className="absolute right-0 top-0 h-9 w-8 p-0 text-gray-400 hover:text-gray-600"
                                    >
                                      <ChevronsUpDown className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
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
                                    {cameraBrands?.filter(brand => brand?.name)?.map((brand) => (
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
                          {!isVerified && (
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
                          )}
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
                                    placeholder="Type or select model (e.g. DS-2CD2143G0-I)"
                                    value={field.value ?? ''}
                                    disabled={isVerified}
                                    onChange={(e) => field.onChange(e.target.value)}
                                    className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white pr-8 disabled:bg-gray-50 disabled:text-gray-500"
                                  />
                                  {!isVerified && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setOpenModelPopover(!openModelPopover)}
                                      className="absolute right-0 top-0 h-9 w-8 p-0 text-gray-400 hover:text-gray-600"
                                    >
                                      <ChevronsUpDown className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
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
                          {!isVerified && (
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
                          )}
                        </div>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 3: Network & NVR Association */}
              <div className="space-y-4 pt-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">3</span>
                  Network & NVR Association
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  <FormField
                    control={form.control}
                    name="nvr"
                    render={({ field }) => (
                      <FormItem className="lg:col-span-1">
                        <FormLabel className="text-xs font-semibold text-gray-700">Assigned NVR</FormLabel>
                        <Popover open={openNvrPopover} onOpenChange={setOpenNvrPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal disabled:bg-gray-50 disabled:text-gray-500", !field.value && "text-muted-foreground")}
                                disabled={nvrOptions.length === 0 || isVerified}
                              >
                                {field.value || (nvrOptions.length > 0 ? "Select NVR" : "None available")}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                            <Command>
                              <CommandInput placeholder="Search NVR..." className="text-xs" />
                              <CommandList>
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No NVR found.</CommandEmpty>
                                <CommandGroup>
                                  {nvrOptions.map((option) => (
                                    <CommandItem
                                      value={option}
                                      key={option}
                                      className="text-xs cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("nvr", option === field.value ? "" : option)
                                        setOpenNvrPopover(false)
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
                    name="encoding"
                    render={({ field }) => (
                      <FormItem className="lg:col-span-1">
                        <FormLabel className="text-xs font-semibold text-gray-700">Encoding</FormLabel>
                        <Popover open={openEncodingPopover} onOpenChange={setOpenEncodingPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                disabled={isVerified}
                                className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal disabled:bg-gray-50 disabled:text-gray-500", !field.value && "text-muted-foreground")}
                              >
                                {field.value || "Select"}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                            <Command>
                              <CommandInput placeholder="Search encoding..." className="text-xs" />
                              <CommandList>
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No encoding found.</CommandEmpty>
                                <CommandGroup>
                                  {encodingOptions.map((option) => (
                                    <CommandItem
                                      value={option}
                                      key={option}
                                      className="text-xs cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("encoding", option === field.value ? "" : option)
                                        setOpenEncodingPopover(false)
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
                    name="resolution"
                    render={({ field }) => (
                      <FormItem className="lg:col-span-1">
                        <FormLabel className="text-xs font-semibold text-gray-700">Resolution</FormLabel>
                        <Popover open={openResolutionPopover} onOpenChange={setOpenResolutionPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                disabled={isVerified}
                                className={cn("w-full justify-between h-9 text-xs rounded-lg border-gray-200 bg-white font-normal disabled:bg-gray-50 disabled:text-gray-500", !field.value && "text-muted-foreground")}
                              >
                                {field.value
                                  ? resolutionOptions.find((option) => option.value === field.value)?.label ?? field.value
                                  : "Select"}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0 text-xs rounded-xl">
                            <Command>
                              <CommandInput placeholder="Search resolution..." className="text-xs" />
                              <CommandList>
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No resolution found.</CommandEmpty>
                                <CommandGroup>
                                  {resolutionOptions.map((option) => (
                                    <CommandItem
                                      value={option.value}
                                      key={option.value}
                                      className="text-xs cursor-pointer"
                                      onSelect={() => {
                                        form.setValue("resolution", option.value === field.value ? "" : option.value)
                                        setOpenResolutionPopover(false)
                                      }}
                                    >
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", option.value === field.value ? "opacity-100" : "opacity-0")} />
                                      {option.label}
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
                    name="frameRate"
                    render={({ field }) => (
                      <FormItem className="lg:col-span-1">
                        <FormLabel className="text-xs font-semibold text-gray-700">Frame Rate (fps)</FormLabel>
                        <FormControl>
                          <Input type="number" min="0" placeholder="25" {...field} value={field.value ?? ''} disabled={isVerified} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white disabled:bg-gray-50 disabled:text-gray-500" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="bitrate"
                    render={({ field }) => (
                      <FormItem className="lg:col-span-1">
                        <FormLabel className="text-xs font-semibold text-gray-700">Bitrate (kbps)</FormLabel>
                        <FormControl>
                          <Input type="number" min="0" placeholder="4096" {...field} value={field.value ?? ''} disabled={isVerified} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white disabled:bg-gray-50 disabled:text-gray-500" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 4: Location & Credentials */}
              <div className="space-y-4 pt-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">4</span>
                  Location & Credentials (Optional)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="location"
                    render={({ field }) => (
                      <FormItem className="md:col-span-1">
                        <FormLabel className="text-xs font-semibold text-gray-700">Camera Location</FormLabel>
                        <FormControl>
                          <Input placeholder="Main Entrance Lobby" {...field} value={field.value ?? ''} disabled={isVerified} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white disabled:bg-gray-50 disabled:text-gray-500" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="username"
                    render={({ field }) => (
                      <FormItem className="md:col-span-1">
                        <FormLabel className="text-xs font-semibold text-gray-700">Username</FormLabel>
                        <FormControl>
                          <Input placeholder="admin" {...field} value={field.value ?? ''} disabled={isVerified} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white disabled:bg-gray-50 disabled:text-gray-500" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem className="md:col-span-1">
                        <FormLabel className="text-xs font-semibold text-gray-700">Password</FormLabel>
                        <FormControl>
                          <Input type="text" placeholder="••••••••" {...field} value={field.value ?? ''} disabled={isVerified} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white disabled:bg-gray-50 disabled:text-gray-500" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Submit Buttons */}
              {!isVerified && (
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
                    {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </form>
      </Form>

      {/* Dialogs for Add Brand & Model */}
      <Dialog open={showAddBrandDialog} onOpenChange={setShowAddBrandDialog}>
        <DialogContent className="rounded-xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">Add New Camera Brand</DialogTitle>
            <DialogDescription className="text-xs text-gray-500">Enter the name of the new camera brand to register in catalog.</DialogDescription>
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
          <Input value={newModelName} onChange={(e) => setNewModelName(e.target.value)} placeholder="e.g. DS-2CD2143G0-I" className="h-9 text-xs rounded-lg border-gray-200" />
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" type="button" onClick={() => setNewModelName('')} className="h-8 text-xs font-semibold rounded-lg">Cancel</Button></DialogClose>
            <Button type="button" onClick={handleAddNewModel} className="h-8 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white">Add Model</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
