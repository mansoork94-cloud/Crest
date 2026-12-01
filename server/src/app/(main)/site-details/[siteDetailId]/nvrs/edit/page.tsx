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
} from '@/components/ui/form';
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { collection, doc, arrayUnion, addDoc, updateDoc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Check, ChevronsUpDown, Plus, PlusCircle, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { NVR, SiteDetail, NVRBrand } from '@/lib/types';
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';

const hddSchema = z.object({
  size: z.string().min(1, 'Size is required'),
  count: z.coerce.number().min(1, 'Count must be at least 1'),
});

const nvrSchema = z.object({
  nvrNumber: z.string().min(1, 'NVR Number is required'),
  totalChannels: z.coerce.number().optional(),
  brand: z.string().optional(),
  model: z.string().optional(),
  firmwareVersion: z.string().optional(),
  ipAddress: z.string().min(1, 'IP Address is required'),
  username: z.string().optional(),
  password: z.string().optional(),
  hdds: z.array(hddSchema).optional(),
});

export default function EditNvrPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string; nvrId: string }>();
  const { siteDetailId, nvrId } = params;
  const { toast } = useToast();
  const [openNvrNumberPopover, setOpenNvrNumberPopover] = useState(false);
  const [openBrandPopover, setOpenBrandPopover] = useState(false);
  const [openModelPopover, setOpenModelPopover] = useState(false);
  const [showAddBrandDialog, setShowAddBrandDialog] = useState(false);
  const [showAddModelDialog, setShowAddModelDialog] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newModelName, setNewModelName] = useState('');

  const nvrRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'siteDetails', siteDetailId, 'nvrs', nvrId);
  }, [firestore, siteDetailId, nvrId]);
  const { data: nvr, isLoading: isNvrLoading } = useDoc<NVR>(nvrRef);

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
      const usedNvrs = existingNvrs?.map(n => n.nvrNumber).filter(n => n !== nvr?.nvrNumber) || [];
      return allPossibleNvrs.filter(n => !usedNvrs.includes(n));
  }, [siteDetail?.totalNvrs, existingNvrs, nvr]);

  const form = useForm<z.infer<typeof nvrSchema>>({
    resolver: zodResolver(nvrSchema),
    defaultValues: {},
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "hdds"
  });

  useLeavePrompt(form.formState.isDirty);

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

  useEffect(() => {
      if (nvr) {
          const hddData = (nvr as any).hdds || ( (nvr as any).hddSize && (nvr as any).hddCount ? [{ size: (nvr as any).hddSize, count: (nvr as any).hddCount }] : []);
          form.reset({
              ...nvr,
              brand: nvr.brand || '',
              model: nvr.model || '',
              firmwareVersion: nvr.firmwareVersion || '',
              username: nvr.username || '',
              password: nvr.password || '',
              hdds: hddData,
          });
      }
  }, [nvr, form]);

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
    if (!siteDetailId || !nvrId) return;
    
    const dataToSubmit = {
      ...values,
      totalChannels: values.totalChannels ?? null,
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

      await apiUpdateDoc(`siteDetails/${siteDetailId}/nvrs/${nvrId}`, dataToSubmit);
      
      toast({
        title: 'NVR Updated',
        description: `The NVR details have been updated.`,
      });
      form.reset({}, { keepValues: true });
      router.push(`/site-details/${siteDetailId}?tab=nvrs`);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Error updating NVR',
        description: err.message || 'Could not update NVR.',
      });
    }
  }

  const isLoading = isNvrLoading || isSiteDetailLoading || areNvrsLoading || areBrandsLoading;

  if (isLoading) {
      return <Skeleton className="h-screen w-full" />
  }

  if (!nvr) {
      return <div>NVR not found</div>
  }

  return (
    <>
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/site-details/${siteDetailId}`}>
                <ArrowLeft />
                Back to Site Detail
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Edit NVR</CardTitle>
                <CardDescription>
                    Update details for {nvr.nvrNumber}.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                     <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <FormField
                            control={form.control}
                            name="nvrNumber"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>NVR Number</FormLabel>
                                <Popover open={openNvrNumberPopover} onOpenChange={setOpenNvrNumberPopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                disabled={nvrOptions.length === 0}
                                            >
                                                {field.value || (nvrOptions.length > 0 ? "Select NVR Number" : "No NVRs available")}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search NVR..." />
                                            <CommandList>
                                                <CommandEmpty>No NVR number found.</CommandEmpty>
                                                <CommandGroup>
                                                    {nvrOptions.map((option) => (
                                                        <CommandItem
                                                            value={option}
                                                            key={option}
                                                            onSelect={() => {
                                                                form.setValue("nvrNumber", option === field.value ? "" : option)
                                                                setOpenNvrNumberPopover(false)
                                                            }}
                                                        >
                                                            <Check className={cn("mr-2 h-4 w-4", option === field.value ? "opacity-100" : "opacity-0")} />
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
                         <FormField control={form.control} name="totalChannels" render={({ field }) => (
                            <FormItem><FormLabel>Total Camera Number</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="ipAddress" render={({ field }) => (
                            <FormItem><FormLabel>IP Address</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="firmwareVersion" render={({ field }) => (
                            <FormItem><FormLabel>Firmware Version</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="brand"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Brand</FormLabel>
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
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                            <Command>
                                                <CommandInput placeholder="Search catalog brand..." />
                                                <CommandList>
                                                    <CommandEmpty>No matching catalog brand. You can type directly.</CommandEmpty>
                                                    <CommandGroup>
                                                        {nvrBrands?.filter(brand => brand?.name)?.map((brand) => (
                                                            <CommandItem
                                                                value={brand.name}
                                                                key={brand.id}
                                                                onSelect={() => {
                                                                    form.setValue("brand", brand.name);
                                                                    setOpenBrandPopover(false);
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
                                        <Plus className="h-4 w-4 text-[#52ab76]" />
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
                            <FormItem>
                                <FormLabel>Model</FormLabel>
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
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                            <Command>
                                                <CommandInput placeholder="Search catalog model..." />
                                                <CommandList>
                                                    <CommandEmpty>
                                                      {selectedBrandName ? "No catalog model found for this brand. You can type directly." : "Type custom model directly."}
                                                    </CommandEmpty>
                                                    <CommandGroup>
                                                        {modelsForSelectedBrand.map((model) => (
                                                            <CommandItem
                                                                value={model}
                                                                key={model}
                                                                onSelect={() => {
                                                                    form.setValue("model", model);
                                                                    setOpenModelPopover(false);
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
                                    <Button variant="outline" size="icon" type="button" onClick={() => setShowAddModelDialog(true)}>
                                        <Plus className="h-4 w-4 text-[#52ab76]" />
                                    </Button>
                                </div>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </div>
                    <Card>
                        <CardHeader>
                            <div className="flex justify-between items-center">
                                <CardTitle className="text-lg">Storage</CardTitle>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => append({ size: '', count: 1 })}
                                >
                                    <PlusCircle className="mr-2 h-4 w-4" /> Add HDD
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {fields.length > 0 && (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>HDD Size (TB)</TableHead>
                                            <TableHead>Count</TableHead>
                                            <TableHead>Total</TableHead>
                                            <TableHead>Usable</TableHead>
                                            <TableHead className="w-[50px]"></TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {fields.map((field, index) => {
                                            const size = form.watch(`hdds.${index}.size`) || '';
                                            const count = form.watch(`hdds.${index}.count`) || 0;
                                            const rowTotal = (parseInt(size) || 0) * count;
                                            const usableTotal = rowTotal * 0.9;
                                            return (
                                                <TableRow key={field.id}>
                                                    <TableCell>
                                                        <FormField
                                                            control={form.control}
                                                            name={`hdds.${index}.size`}
                                                            render={({ field }) => (
                                                                <FormItem><FormControl><Input placeholder="e.g. 4" {...field} /></FormControl><FormMessage /></FormItem>
                                                            )}
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <FormField
                                                            control={form.control}
                                                            name={`hdds.${index}.count`}
                                                            render={({ field }) => (
                                                                <FormItem><FormControl><Input type="number" {...field} className="w-24" /></FormControl><FormMessage /></FormItem>
                                                            )}
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <span className="font-medium">{rowTotal} TB</span>
                                                    </TableCell>
                                                    <TableCell>
                                                        <span className="font-medium">{usableTotal.toFixed(2)} TB</span>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)}>
                                                            <Trash2 className="h-4 w-4 text-destructive" />
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            )}
                            {fields.length > 0 && (
                                <div className="text-right mt-4 pr-4 space-y-1">
                                    <p className="font-bold text-lg">
                                        Total Storage: {
                                            fields.reduce((acc, _, index) => {
                                                const size = form.watch(`hdds.${index}.size`) || '';
                                                const count = form.watch(`hdds.${index}.count`) || 0;
                                                return acc + ((parseInt(size) || 0) * count);
                                            }, 0)
                                        } TB
                                    </p>
                                    <p className="font-semibold text-muted-foreground text-sm">
                                        Total Usable Storage: {(
                                            fields.reduce((acc, _, index) => {
                                                const size = form.watch(`hdds.${index}.size`) || '';
                                                const count = form.watch(`hdds.${index}.count`) || 0;
                                                return acc + ((parseInt(size) || 0) * count);
                                            }, 0) * 0.9
                                        ).toFixed(2)} TB
                                    </p>
                                </div>
                            )}
                            {fields.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No HDDs added.</p>}
                        </CardContent>
                    </Card>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="username" render={({ field }) => (
                            <FormItem><FormLabel>Username</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="password" render={({ field }) => (
                            <FormItem><FormLabel>Password</FormLabel><FormControl><Input type="text" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
    <Dialog open={showAddBrandDialog} onOpenChange={setShowAddBrandDialog}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Add New NVR Brand</DialogTitle>
                <DialogDescription>Enter the name of the new NVR brand.</DialogDescription>
            </DialogHeader>
            <Input value={newBrandName} onChange={(e) => setNewBrandName(e.target.value)} placeholder="Brand Name" />
            <DialogFooter>
                <DialogClose asChild><Button variant="outline" type="button" onClick={() => setNewBrandName('')}>Cancel</Button></DialogClose>
                <Button type="button" onClick={handleAddNewBrand}>Add Brand</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

    <Dialog open={showAddModelDialog} onOpenChange={setShowAddModelDialog}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Add New Model for {selectedBrandName}</DialogTitle>
                <DialogDescription>Enter the new model number.</DialogDescription>
            </DialogHeader>
            <Input value={newModelName} onChange={(e) => setNewModelName(e.target.value)} placeholder="Model Number" />
            <DialogFooter>
                <DialogClose asChild><Button variant="outline" type="button" onClick={() => setNewModelName('')}>Cancel</Button></DialogClose>
                <Button type="button" onClick={handleAddNewModel}>Add Model</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
    </>
  );
}
