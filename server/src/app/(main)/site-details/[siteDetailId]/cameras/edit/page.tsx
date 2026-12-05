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
import { useFirestore, useDoc, useMemoFirebase, useCollection, updateDocumentNonBlocking } from '@/firebase';
import { doc, collection, arrayUnion, addDoc, updateDoc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Check, ChevronsUpDown, PlusCircle, Video } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Camera, SiteDetail, CameraBrand } from '@/lib/types';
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
  const { data: camera, isLoading: isCameraLoading } = useDoc<Camera>(cameraRef);
  
  const camerasCollectionRef = useMemoFirebase(() => {
    if (!firestore || !siteDetailId) return null;
    return collection(firestore, 'siteDetails', siteDetailId, 'cameras');
  }, [firestore, siteDetailId]);
  const { data: existingCameras, isLoading: areCamerasLoading } = useCollection<Camera>(camerasCollectionRef);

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
    if (!siteDetailId || !cameraId) return;
    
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
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      );
  }

  if (!camera) {
      return <div className="p-6 text-center text-xs text-gray-500">Camera not found</div>
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={`Edit Camera: ${camera.name}`}
        subtitle={`Update specifications and configuration for ${camera.name}${siteDetail?.name ? ` (${siteDetail.name})` : ''}.`}
        badge={camera.ipAddress || 'Camera'}
        icon={<Video className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            asChild
            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5"
          >
            <Link href={`/site-details/${siteDetailId}`}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Site Detail
            </Link>
          </Button>
        }
      />

      <Form {...form}>
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                <div className="flex items-center gap-3">
                    <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                        <Video className="h-5 w-5" />
                    </div>
                    <div>
                        <CardTitle className="text-base font-bold text-gray-900">Camera Specifications</CardTitle>
                        <CardDescription className="text-xs text-gray-500">
                            Update details for {camera.name}.
                        </CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-5 sm:p-6">
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                     <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FormField control={form.control} name="name" render={({ field }) => (
                            <FormItem className="flex flex-col"><FormLabel>Camera Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField
                            control={form.control}
                            name="level"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Camera Level (Optional)</FormLabel>
                                <Popover open={openLevelPopover} onOpenChange={setOpenLevelPopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                            >
                                                {field.value
                                                    ? cameraLevels.find(
                                                        (level) => level === field.value
                                                    )
                                                    : "Select level"}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search level..." />
                                            <CommandList>
                                                <CommandEmpty>No level found.</CommandEmpty>
                                                <CommandGroup>
                                                    {cameraLevels.map((level) => (
                                                        <CommandItem
                                                            value={level}
                                                            key={level}
                                                            onSelect={() => {
                                                                form.setValue("level", level === field.value ? "" : level)
                                                                setOpenLevelPopover(false)
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    level === field.value
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
                                                                )}
                                                            />
                                                            {level}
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
                        <FormField control={form.control} name="drawingNumber" render={({ field }) => (
                            <FormItem className="flex flex-col"><FormLabel>Drawing Number (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                       <FormField
                            control={form.control}
                            name="brand"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Brand (Optional)</FormLabel>
                                <div className="flex items-center gap-2">
                                    <Popover open={openBrandPopover} onOpenChange={setOpenBrandPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                    disabled={areBrandsLoading}
                                                >
                                                    {field.value || (areBrandsLoading ? "Loading brands..." : "Select brand")}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search brand..." />
                                                <CommandList>
                                                    <CommandEmpty>No brand found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {cameraBrands?.map((brand) => (
                                                            <CommandItem
                                                                value={brand.name}
                                                                key={brand.id}
                                                                onSelect={() => {
                                                                    form.setValue("brand", brand.name === field.value ? "" : brand.name)
                                                                    setOpenBrandPopover(false)
                                                                }}
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", brand.name === field.value ? "opacity-100" : "opacity-0")} />
                                                                {brand.name}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                    <Button variant="outline" size="icon" type="button" onClick={() => setShowAddBrandDialog(true)}>
                                        <PlusCircle className="h-4 w-4" />
                                    </Button>
                                </div>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="model"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Model (Optional)</FormLabel>
                                <div className="flex items-center gap-2">
                                    <Popover open={openModelPopover} onOpenChange={setOpenModelPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                    disabled={!selectedBrandName}
                                                >
                                                    {field.value || "Select model"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search model..." />
                                                <CommandList>
                                                    <CommandEmpty>No model found for this brand.</CommandEmpty>
                                                    <CommandGroup>
                                                        {modelsForSelectedBrand.map((model) => (
                                                            <CommandItem
                                                                value={model}
                                                                key={model}
                                                                onSelect={() => {
                                                                    form.setValue("model", model === field.value ? "" : model)
                                                                    setOpenModelPopover(false)
                                                                }}
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", model === field.value ? "opacity-100" : "opacity-0")} />
                                                                {model}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                    <Button variant="outline" size="icon" type="button" onClick={() => setShowAddModelDialog(true)} disabled={!selectedBrandName}>
                                        <PlusCircle className="h-4 w-4" />
                                    </Button>
                                </div>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField control={form.control} name="ipAddress" render={({ field }) => (
                            <FormItem className="flex flex-col"><FormLabel>IP Address</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField
                            control={form.control}
                            name="nvr"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>NVR (Optional)</FormLabel>
                                <Popover open={openNvrPopover} onOpenChange={setOpenNvrPopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                disabled={nvrOptions.length === 0}
                                            >
                                                {field.value || (nvrOptions.length > 0 ? "Select NVR" : "No NVRs configured")}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search NVR..." />
                                            <CommandList>
                                                <CommandEmpty>No NVR found.</CommandEmpty>
                                                <CommandGroup>
                                                    {nvrOptions.map((option) => (
                                                        <CommandItem
                                                            value={option}
                                                            key={option}
                                                            onSelect={() => {
                                                                form.setValue("nvr", option === field.value ? "" : option)
                                                                setOpenNvrPopover(false)
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    option === field.value
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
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
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-10 gap-4">
                        <FormField control={form.control} name="frameRate" render={({ field }) => (
                            <FormItem className="flex flex-col md:col-span-1"><FormLabel>Frame Rate (fps)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="bitrate" render={({ field }) => (
                            <FormItem className="flex flex-col md:col-span-1"><FormLabel>Bitrate (kbps)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                         <FormField
                            control={form.control}
                            name="encoding"
                            render={({ field }) => (
                            <FormItem className="flex flex-col md:col-span-1">
                                <FormLabel>Encoding</FormLabel>
                                <Popover open={openEncodingPopover} onOpenChange={setOpenEncodingPopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                            >
                                                {field.value || "Select"}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search encoding..." />
                                            <CommandList>
                                                <CommandEmpty>No encoding found.</CommandEmpty>
                                                <CommandGroup>
                                                    {encodingOptions.map((option) => (
                                                        <CommandItem
                                                            value={option}
                                                            key={option}
                                                            onSelect={() => {
                                                                form.setValue("encoding", option === field.value ? "" : option)
                                                                setOpenEncodingPopover(false)
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    option === field.value
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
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
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="resolution"
                            render={({ field }) => (
                            <FormItem className="flex flex-col md:col-span-3">
                                <FormLabel>Resolution (Optional)</FormLabel>
                                <Popover open={openResolutionPopover} onOpenChange={setOpenResolutionPopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                            >
                                                {field.value
                                                    ? resolutionOptions.find((option) => option.value === field.value)?.label ?? field.value
                                                    : "Select resolution"}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search resolution..." />
                                            <CommandList>
                                                <CommandEmpty>No resolution found.</CommandEmpty>
                                                <CommandGroup>
                                                    {resolutionOptions.map((option) => (
                                                        <CommandItem
                                                            value={option.value}
                                                            key={option.value}
                                                            onSelect={() => {
                                                                form.setValue("resolution", option.value === field.value ? "" : option.value)
                                                                setOpenResolutionPopover(false)
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    option.value === field.value
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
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
                        <FormField control={form.control} name="location" render={({ field }) => (
                            <FormItem className="flex flex-col md:col-span-4"><FormLabel>Camera Location (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                         <FormField control={form.control} name="username" render={({ field }) => (
                            <FormItem className="flex flex-col"><FormLabel>Username (Optional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="password" render={({ field }) => (
                            <FormItem className="flex flex-col"><FormLabel>Password (Optional)</FormLabel><FormControl><Input type="text" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <div className="flex justify-end pt-4 border-t border-gray-100">
                        <Button type="submit" disabled={form.formState.isSubmitting} className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg h-9 px-6 text-xs font-bold shadow-xs transition-colors">
                            {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
    <Dialog open={showAddBrandDialog} onOpenChange={setShowAddBrandDialog}>
        <DialogContent className="rounded-xl max-w-md">
            <DialogHeader>
                <DialogTitle className="text-base font-bold text-gray-900">Add New Brand</DialogTitle>
                <DialogDescription className="text-xs text-gray-500">Enter the name of the new camera brand.</DialogDescription>
            </DialogHeader>
            <Input value={newBrandName} onChange={(e) => setNewBrandName(e.target.value)} placeholder="Brand Name" className="h-9 text-xs rounded-lg border-gray-200" />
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
                <DialogDescription className="text-xs text-gray-500">Enter the new model number.</DialogDescription>
            </DialogHeader>
            <Input value={newModelName} onChange={(e) => setNewModelName(e.target.value)} placeholder="Model Number" className="h-9 text-xs rounded-lg border-gray-200" />
            <DialogFooter>
                <DialogClose asChild><Button variant="outline" type="button" onClick={() => setNewModelName('')} className="h-8 text-xs font-semibold rounded-lg">Cancel</Button></DialogClose>
                <Button type="button" onClick={handleAddNewModel} className="h-8 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white">Add Model</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
    </div>
  );
}
