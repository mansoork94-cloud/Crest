'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { collection, doc } from 'firebase/firestore';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { SiteDetail, CameraBrand, Camera as CameraType } from '@/lib/types';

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
import { Check, ChevronsUpDown, Plus, Camera } from 'lucide-react';

const cameraSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  level: z.string().optional(),
  drawingNumber: z.string().optional(),
  brand: z.string().optional(),
  model: z.string().optional(),
  ipAddress: z.string().min(1, 'IP Address is required'),
  nvr: z.string().optional(),
  frameRate: z.coerce.number().min(0).optional(),
  bitrate: z.coerce.number().min(0).optional(),
  encoding: z.string().optional(),
  resolution: z.string().optional(),
  location: z.string().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
});

const cameraLevels = ['Identification', 'Recognition', 'Detection', 'Vehicle view', 'Client purpose'];
const encodingOptions = ['H.264', 'H.265'];
const resolutionOptions = [
  { value: '1280x720', label: '720p HD' },
  { value: '1920x1080', label: '1080p Full HD' },
];

const DEFAULT_VALUES: z.infer<typeof cameraSchema> = {
  name: '',
  ipAddress: '',
  drawingNumber: '',
  brand: '',
  level: '',
  model: '',
  nvr: '',
  encoding: '',
  resolution: '',
  location: '',
  username: '',
  password: '',
  frameRate: undefined,
  bitrate: undefined,
};

interface AddCameraDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  siteDetailId: string;
  editingCamera?: CameraType | null;
  readOnly?: boolean;
  onCreated?: () => void;
}

export function AddCameraDialog({ open, onOpenChange, siteDetailId, editingCamera, readOnly = false, onCreated }: AddCameraDialogProps) {
  const isEditing = Boolean(editingCamera);
  const firestore = useFirestore();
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

  const siteDetailRef = useMemoFirebase(() => {
    if (!firestore || !siteDetailId) return null;
    return doc(firestore, 'siteDetails', siteDetailId);
  }, [firestore, siteDetailId]);
  const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

  const brandsCollectionRef = useMemoFirebase(
    () => (firestore ? collection(firestore, 'cameraBrands') : null),
    [firestore]
  );
  const { data: cameraBrands, isLoading: areBrandsLoading } = useCollection<CameraBrand>(brandsCollectionRef);

  const camerasCollectionRef = useMemoFirebase(() => {
    if (!firestore || !siteDetailId) return null;
    return collection(firestore, 'siteDetails', siteDetailId, 'cameras');
  }, [firestore, siteDetailId]);
  const { data: existingCameras, isLoading: areCamerasLoading } = useCollection<CameraType>(camerasCollectionRef);

  const nvrOptions = useMemo(() => {
    const count = siteDetail?.totalNvrs && siteDetail.totalNvrs > 0 ? siteDetail.totalNvrs : 10;
    return Array.from({ length: count }, (_, i) => `NVR${(i + 1).toString().padStart(2, '0')}`);
  }, [siteDetail?.totalNvrs]);

  const form = useForm<z.infer<typeof cameraSchema>>({
    resolver: zodResolver(cameraSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (!open) return;
    if (editingCamera) {
      prevBrandRef.current = (editingCamera.brand || '').trim().toLowerCase();
      form.reset({
        name: editingCamera.name || '',
        ipAddress: editingCamera.ipAddress || '',
        drawingNumber: editingCamera.drawingNumber || '',
        brand: editingCamera.brand || '',
        level: editingCamera.level || '',
        model: editingCamera.model || '',
        nvr: editingCamera.nvr || '',
        encoding: editingCamera.encoding || '',
        resolution: editingCamera.resolution || '',
        location: editingCamera.location || '',
        username: editingCamera.username || '',
        password: editingCamera.password || '',
        frameRate: editingCamera.frameRate ?? undefined,
        bitrate: editingCamera.bitrate ?? undefined,
      });
    } else {
      prevBrandRef.current = '';
      form.reset(DEFAULT_VALUES);
    }
  }, [open, editingCamera, form]);

  const selectedBrandName = form.watch('brand');
  const modelsForSelectedBrand = useMemo(() => {
    if (!selectedBrandName || !cameraBrands) return [];
    const brand = cameraBrands.find(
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
  }, [selectedBrandName, cameraBrands]);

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
      await apiAddDoc('cameraBrands', { name, models: [] });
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
    const brandDoc = cameraBrands?.find(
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
    if (!siteDetailId || readOnly || siteDetail?.verificationStatus === 'Verified') return;

    if (
      existingCameras?.some(
        (c) => (!editingCamera || c.id !== editingCamera.id) && c.name.toLowerCase() === values.name.toLowerCase()
      )
    ) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Name',
        description: 'A camera with this name already exists for this site.',
      });
      return;
    }

    if (
      existingCameras?.some(
        (c) => (!editingCamera || c.id !== editingCamera.id) && c.ipAddress === values.ipAddress
      )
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
      const brandName = values.brand?.trim();
      const modelName = values.model?.trim();
      if (brandName) {
        const brandDoc = cameraBrands?.find(
          (b) => b?.name && b.name.trim().toLowerCase() === brandName.toLowerCase()
        );
        if (brandDoc) {
          if (modelName) {
            const existingModels = Array.isArray(brandDoc.models)
              ? brandDoc.models
              : typeof brandDoc.models === 'string'
                ? JSON.parse(brandDoc.models || '[]')
                : [];
            if (!existingModels.some((m: string) => m.toLowerCase() === modelName.toLowerCase())) {
              await apiUpdateDoc(`cameraBrands/${brandDoc.id}`, {
                models: [...existingModels, modelName],
              });
            }
          }
        } else {
          await apiAddDoc('cameraBrands', {
            name: brandName,
            models: modelName ? [modelName] : [],
          });
        }
      }

      if (editingCamera?.id) {
        await apiUpdateDoc(`siteDetails/${siteDetailId}/cameras/${editingCamera.id}`, dataToSubmit);
        toast({
          title: 'Camera Updated',
          description: `${values.name} has been updated.`,
        });
      } else {
        await apiAddDoc(`siteDetails/${siteDetailId}/cameras`, dataToSubmit);
        toast({
          title: 'Camera Added',
          description: 'A new camera has been added to the site.',
        });
      }
      form.reset(DEFAULT_VALUES);
      onOpenChange(false);
      onCreated?.();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: isEditing ? 'Error updating camera' : 'Error adding camera',
        description: error.message || (isEditing ? 'Could not update camera.' : 'Could not add camera.'),
      });
    }
  }

  const isLoading = isSiteDetailLoading || areBrandsLoading || areCamerasLoading;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl rounded-2xl p-0 overflow-visible border-0 shadow-2xl bg-white [&>button]:text-white [&>button]:bg-white/15 [&>button]:hover:bg-white/25 [&>button]:rounded-full [&>button]:h-7 [&>button]:w-7 [&>button]:top-3 [&>button]:right-4 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100">
          <DialogHeader className="mx-0 mt-0 mb-0 rounded-t-2xl bg-gradient-to-r from-[#1c4b2f] via-[#27603e] to-[#3f8a5b] text-white px-5 py-3 text-left">
            <div className="flex items-center gap-2.5 pr-9">
              <div className="p-1.5 rounded-lg bg-white/15 text-white shrink-0">
                <Camera className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-sm font-bold text-white truncate">
                  {readOnly ? 'Camera Details' : isEditing ? `Edit ${editingCamera?.name || 'Camera'}` : 'Add New Camera'}
                  {siteDetail?.name ? ` — ${siteDetail.name}` : ''}
                </DialogTitle>
                <DialogDescription className="text-[11px] text-emerald-100/90">
                  Configure camera identity, hardware, stream specs, and credentials.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 bg-white rounded-b-2xl">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
            ) : (
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5">
                  {/* Section 1: General & Assignment */}
                  <div className="space-y-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-1.5 border-b border-gray-100 pb-1">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">
                        1
                      </span>
                      General &amp; Assignment
                    </h3>

                    <div className="grid grid-cols-12 gap-2.5">
                      <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem className="col-span-6 sm:col-span-3 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Camera Name *</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="CAM-01"
                                {...field}
                                className="h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white px-2.5"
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
                          <FormItem className="col-span-6 sm:col-span-3 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">IP Address *</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="192.168.1.101"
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
                        name="nvr"
                        render={({ field }) => (
                          <FormItem className="col-span-4 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">NVR</FormLabel>
                            <Popover open={openNvrPopover} onOpenChange={setOpenNvrPopover}>
                              <PopoverTrigger asChild>
                                <FormControl>
                                  <Button
                                    variant="outline"
                                    role="combobox"
                                    className={cn(
                                      'w-full justify-between h-8 text-xs rounded-lg border-gray-200 bg-white font-normal px-2',
                                      !field.value && 'text-muted-foreground'
                                    )}
                                  >
                                    <span className="truncate">{field.value || 'NVR'}</span>
                                    <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                                  </Button>
                                </FormControl>
                              </PopoverTrigger>
                              <PopoverContent portalled={false} className="w-[150px] p-0 text-xs rounded-xl" align="start">
                                <Command>
                                  <CommandInput placeholder="Search..." className="text-xs" />
                                  <CommandList>
                                    <CommandEmpty className="text-xs py-2 text-center text-gray-500">
                                      No NVR.
                                    </CommandEmpty>
                                    <CommandGroup>
                                      {nvrOptions.map((option) => (
                                        <CommandItem
                                          value={option}
                                          key={option}
                                          className="text-xs cursor-pointer"
                                          onSelect={() => {
                                            form.setValue('nvr', option === field.value ? '' : option);
                                            setOpenNvrPopover(false);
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
                        name="drawingNumber"
                        render={({ field }) => (
                          <FormItem className="col-span-4 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Drawing No</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="DWG-01"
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
                        name="level"
                        render={({ field }) => (
                          <FormItem className="col-span-4 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Level</FormLabel>
                            <Popover open={openLevelPopover} onOpenChange={setOpenLevelPopover}>
                              <PopoverTrigger asChild>
                                <FormControl>
                                  <Button
                                    variant="outline"
                                    role="combobox"
                                    className={cn(
                                      'w-full justify-between h-8 text-xs rounded-lg border-gray-200 bg-white font-normal px-2',
                                      !field.value && 'text-muted-foreground'
                                    )}
                                  >
                                    <span className="truncate">{field.value || 'Level'}</span>
                                    <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                                  </Button>
                                </FormControl>
                              </PopoverTrigger>
                              <PopoverContent portalled={false} className="w-[180px] p-0 text-xs rounded-xl" align="end">
                                <Command>
                                  <CommandList>
                                    <CommandGroup>
                                      {cameraLevels.map((lvl) => (
                                        <CommandItem
                                          value={lvl}
                                          key={lvl}
                                          className="text-xs cursor-pointer"
                                          onSelect={() => {
                                            form.setValue('level', lvl === field.value ? '' : lvl);
                                            setOpenLevelPopover(false);
                                          }}
                                        >
                                          <Check
                                            className={cn(
                                              'mr-2 h-3.5 w-3.5 text-[#52ab76]',
                                              lvl === field.value ? 'opacity-100' : 'opacity-0'
                                            )}
                                          />
                                          {lvl}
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
                    </div>
                  </div>

                  {/* Section 2: Hardware & Location */}
                  <div className="space-y-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-1.5 border-b border-gray-100 pb-1">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">
                        2
                      </span>
                      Hardware &amp; Location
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
                                        {cameraBrands
                                          ?.filter((b) => b?.name)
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
                                title="Add new camera brand"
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
                                        placeholder="DS-2CD2143G2-I"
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
                        name="location"
                        render={({ field }) => (
                          <FormItem className="col-span-12 sm:col-span-4 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Location</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="e.g. Main Entrance"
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

                  {/* Section 3: Video & Credentials */}
                  <div className="space-y-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-1.5 border-b border-gray-100 pb-1">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">
                        3
                      </span>
                      Video &amp; Credentials
                    </h3>

                    <div className="grid grid-cols-12 gap-2.5">
                      <FormField
                        control={form.control}
                        name="encoding"
                        render={({ field }) => (
                          <FormItem className="col-span-6 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Encoding</FormLabel>
                            <Popover open={openEncodingPopover} onOpenChange={setOpenEncodingPopover}>
                              <PopoverTrigger asChild>
                                <FormControl>
                                  <Button
                                    variant="outline"
                                    role="combobox"
                                    className={cn(
                                      'w-full justify-between h-8 text-xs rounded-lg border-gray-200 bg-white font-normal px-2',
                                      !field.value && 'text-muted-foreground'
                                    )}
                                  >
                                    <span className="truncate">{field.value || 'H.265'}</span>
                                    <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                                  </Button>
                                </FormControl>
                              </PopoverTrigger>
                              <PopoverContent portalled={false} className="w-[120px] p-0 text-xs rounded-xl" align="start">
                                <Command>
                                  <CommandList>
                                    <CommandGroup>
                                      {encodingOptions.map((enc) => (
                                        <CommandItem
                                          value={enc}
                                          key={enc}
                                          className="text-xs cursor-pointer"
                                          onSelect={() => {
                                            form.setValue('encoding', enc === field.value ? '' : enc);
                                            setOpenEncodingPopover(false);
                                          }}
                                        >
                                          <Check
                                            className={cn(
                                              'mr-2 h-3.5 w-3.5 text-[#52ab76]',
                                              enc === field.value ? 'opacity-100' : 'opacity-0'
                                            )}
                                          />
                                          {enc}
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
                        name="resolution"
                        render={({ field }) => (
                          <FormItem className="col-span-6 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Resolution</FormLabel>
                            <Popover open={openResolutionPopover} onOpenChange={setOpenResolutionPopover}>
                              <PopoverTrigger asChild>
                                <FormControl>
                                  <Button
                                    variant="outline"
                                    role="combobox"
                                    className={cn(
                                      'w-full justify-between h-8 text-xs rounded-lg border-gray-200 bg-white font-normal px-2',
                                      !field.value && 'text-muted-foreground'
                                    )}
                                  >
                                    <span className="truncate">
                                      {resolutionOptions.find((r) => r.value === field.value)?.label || 'Select'}
                                    </span>
                                    <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                                  </Button>
                                </FormControl>
                              </PopoverTrigger>
                              <PopoverContent portalled={false} className="w-[150px] p-0 text-xs rounded-xl" align="start">
                                <Command>
                                  <CommandList>
                                    <CommandGroup>
                                      {resolutionOptions.map((res) => (
                                        <CommandItem
                                          value={res.label}
                                          key={res.value}
                                          className="text-xs cursor-pointer"
                                          onSelect={() => {
                                            form.setValue('resolution', res.value === field.value ? '' : res.value);
                                            setOpenResolutionPopover(false);
                                          }}
                                        >
                                          <Check
                                            className={cn(
                                              'mr-2 h-3.5 w-3.5 text-[#52ab76]',
                                              res.value === field.value ? 'opacity-100' : 'opacity-0'
                                            )}
                                          />
                                          {res.label}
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
                        name="frameRate"
                        render={({ field }) => (
                          <FormItem className="col-span-4 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">FPS</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="0"
                                placeholder="25"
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
                        name="bitrate"
                        render={({ field }) => (
                          <FormItem className="col-span-8 sm:col-span-2 space-y-1">
                            <FormLabel className="text-[11px] font-semibold text-gray-700">Bitrate</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="0"
                                placeholder="4096"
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
                            : 'Creating...'
                          : isEditing
                            ? 'Save Changes'
                            : 'Add Camera'}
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
            <DialogTitle className="text-base font-bold text-white pr-8">Add New Camera Brand</DialogTitle>
            <DialogDescription className="text-xs text-emerald-100/90">
              Enter the name of the new camera brand to register.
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
              placeholder="e.g. DS-2CD2143G2-I"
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
