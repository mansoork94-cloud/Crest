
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
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection, arrayUnion, addDoc, updateDoc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Check, ChevronsUpDown, PlusCircle, Lock } from 'lucide-react';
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


const otherDeviceSchema = z.object({
  device: z.string().min(1, 'Device name is required'),
  brand: z.string().optional(),
  quantity: z.coerce.number().optional(),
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
        quantity: 0,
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

    // If it was already a network device, keep showing that context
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
    return brand?.models || [];
  }, [watchedBrand, filteredBrands]);

  const handleAddNewType = async () => {
    if (!firestore || !newTypeName.trim()) return;
    const newType = {
        name: newTypeName.trim(),
        category: isNetworkDevice ? 'network' : 'other',
        createdAt: new Date().toISOString(),
    };
    try {
        await addDoc(collection(firestore, 'otherDeviceTypes'), newType);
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
    if (!firestore || !newBrandName.trim()) return;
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
      await addDoc(collection(firestore, 'otherDeviceBrands'), newBrand);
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
    if (!firestore || !newModelName.trim() || !watchedBrand || !otherDeviceBrands) return;
    const brandDoc = otherDeviceBrands.find(b => b.name === watchedBrand);
    if (!brandDoc) {
      toast({
        variant: 'destructive',
        title: 'Please wait',
        description: 'The new brand is still being saved. Please try again in a moment.',
      });
      return;
    }

    const brandRef = doc(firestore, 'otherDeviceBrands', brandDoc.id);
    try {
      await updateDoc(brandRef, { models: arrayUnion(newModelName.trim()) });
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

  const proceedWithSubmit = (values: z.infer<typeof otherDeviceSchema>) => {
    if (!firestore || !deviceRef || isVerified) return;

    const dataToSubmit: { [key: string]: any } = {
        device: values.device,
        brand: values.brand || null,
        model: values.model || null,
        firmware: values.firmware || null,
        username: values.username || null,
        password: values.password || null,
    };
    
    if (values.device !== 'VMS') {
        dataToSubmit.quantity = values.quantity ?? null;
    } else {
        dataToSubmit.quantity = null;
    }

    updateDocumentNonBlocking(deviceRef, dataToSubmit);
    
    toast({
      title: 'Device Updated',
      description: `The device details have been updated.`,
    });
    form.reset(values);
    router.push(`/site-details/${siteDetailId}?tab=${isNetworkDevice ? 'network-devices' : 'other-devices'}`);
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
      return <Skeleton className="h-screen w-full" />
  }

  if (!deviceData) {
      return <div>Device not found</div>
  }

  return (
    <>
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/site-details/${siteDetailId}?tab=${isNetworkDevice ? 'network-devices' : 'other-devices'}`}>
                <ArrowLeft />
                Back to Site Detail
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle className="font-headline text-2xl">{isVerified ? "View Device" : "Edit Device"}</CardTitle>
                        <CardDescription>
                            {isVerified ? "Details for the verified device record." : `Update details for ${deviceData.device}.`}
                        </CardDescription>
                    </div>
                    {isVerified && (
                        <Badge variant="destructive" className="gap-1.5 uppercase font-black text-[10px] tracking-widest">
                            <Lock className="h-3 w-3" /> Locked - Verified
                        </Badge>
                    )}
                </div>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="device"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Device Type</FormLabel>
                                <div className="flex items-center gap-2">
                                    <Popover open={openDevicePopover} onOpenChange={setOpenDevicePopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                    disabled={isVerified}
                                                >
                                                    {field.value
                                                        ? activeOptions.find(
                                                            (d) => d === field.value
                                                        )
                                                        : "Select device"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search device..." />
                                                <CommandList>
                                                    <CommandEmpty>No device found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {activeOptions.map((d) => (
                                                            <CommandItem
                                                                value={d}
                                                                key={d}
                                                                onSelect={() => {
                                                                    form.setValue("device", d === field.value ? "" : d)
                                                                    setOpenDevicePopover(false)
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        d === field.value
                                                                            ? "opacity-100"
                                                                            : "opacity-0"
                                                                    )}
                                                                />
                                                                {d}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                    {!isVerified && (
                                        <Button variant="outline" size="icon" type="button" onClick={() => setShowAddTypeDialog(true)}>
                                            <PlusCircle className="h-4 w-4" />
                                        </Button>
                                    )}
                                </div>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        {watchedDevice !== 'VMS' && (
                            <FormField control={form.control} name="quantity" render={({ field }) => (
                                <FormItem><FormLabel>Quantity</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} disabled={isVerified} /></FormControl><FormMessage /></FormItem>
                            )} />
                        )}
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
                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")} disabled={areBrandsLoading || !watchedDevice || isVerified}>
                                                    {field.value || (areBrandsLoading ? "Loading..." : "Select brand")}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search brand..." />
                                                <CommandList>
                                                    <CommandEmpty>No brand found for this device type.</CommandEmpty>
                                                    <CommandGroup>
                                                        {filteredBrands?.map((brand) => (
                                                            <CommandItem value={brand.name} key={brand.id} onSelect={() => {
                                                                    form.setValue("brand", brand.name === field.value ? "" : brand.name)
                                                                    setOpenBrandPopover(false)
                                                                }}>
                                                                <Check className={cn("mr-2 h-4 w-4", brand.name === field.value ? "opacity-100" : "opacity-0")} />
                                                                {brand.name}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                    {!isVerified && (
                                        <Button variant="outline" size="icon" type="button" onClick={() => setShowAddBrandDialog(true)} disabled={!watchedDevice}><PlusCircle className="h-4 w-4" /></Button>
                                    )}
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
                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")} disabled={!watchedBrand || isVerified}>
                                                    {field.value || "Select model"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search model..." />
                                                <CommandList>
                                                    <CommandEmpty>No models for this brand.</CommandEmpty>
                                                    <CommandGroup>
                                                        {modelsForSelectedBrand.map((model) => (
                                                            <CommandItem value={model} key={model} onSelect={() => {
                                                                    form.setValue("model", model === field.value ? "" : model)
                                                                    setOpenModelPopover(false)
                                                                }}>
                                                                <Check className={cn("mr-2 h-4 w-4", model === field.value ? "opacity-100" : "opacity-0")} />
                                                                {model}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                    {!isVerified && (
                                        <Button variant="outline" size="icon" type="button" onClick={() => setShowAddModelDialog(true)} disabled={!watchedBrand}><PlusCircle className="h-4 w-4" /></Button>
                                    )}
                                </div>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="username" render={({ field }) => (
                            <FormItem><FormLabel>Username (Optional)</FormLabel><FormControl><Input {...field} value={field.value ?? ''} disabled={isVerified} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="password" render={({ field }) => (
                            <FormItem><FormLabel>Password (Optional)</FormLabel><FormControl><Input type="text" {...field} value={field.value ?? ''} disabled={isVerified} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <FormField control={form.control} name="firmware" render={({ field }) => (
                        <FormItem>
                            <FormLabel>{watchedDevice === 'Rack' ? 'Size by U' : watchedDevice === 'Screen' ? 'Screen Size' : 'Firmware Version'}</FormLabel>
                            <FormControl><Input {...field} value={field.value ?? ''} placeholder={watchedDevice === 'Rack' ? 'e.g. 42' : watchedDevice === 'Screen' ? 'e.g. 55"' : ''} disabled={isVerified} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    {!isVerified && (
                        <div className="flex justify-end pt-4">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                            </Button>
                        </div>
                    )}
                </form>
            </CardContent>
        </Card>
    </Form>

    <Dialog open={showAddTypeDialog} onOpenChange={setShowAddTypeDialog}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Add New Device Type</DialogTitle>
                <DialogDescription>Create a new category for {isNetworkDevice ? 'network' : 'other'} equipment.</DialogDescription>
            </DialogHeader>
            <Input value={newTypeName} onChange={(e) => setNewType(e.target.value)} placeholder="e.g. Router" />
            <DialogFooter>
                <DialogClose asChild><Button variant="outline" type="button" onClick={() => setNewType('')}>Cancel</Button></DialogClose>
                <Button type="button" onClick={handleAddNewType}>Add Type</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

    <Dialog open={showAddBrandDialog} onOpenChange={setShowAddBrandDialog}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Add New Brand</DialogTitle>
                <DialogDescription>Enter the name of the new brand for {watchedDevice || 'the selected device'}.</DialogDescription>
            </DialogHeader>
            <Input value={newBrandName} onChange={(e) => setNewBrandName(e.target.value)} placeholder="Brand Name" />
            <DialogFooter>
                <DialogClose asChild><Button variant="outline" type="button" onClick={() => setNewBrandName('')}>Cancel</Button></DialogClose>
                <Button type="button" onClick={handleAddNewBrand} disabled={!watchedDevice}>Add Brand</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

    <Dialog open={showAddModelDialog} onOpenChange={setShowAddModelDialog}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Add New Model for {watchedBrand}</DialogTitle>
                <DialogDescription>Enter the new model number.</DialogDescription>
            </DialogHeader>
            <Input value={newModelName} onChange={(e) => setNewModelName(e.target.value)} placeholder="Model Number" />
            <DialogFooter>
                <DialogClose asChild><Button variant="outline" type="button" onClick={() => setNewModelName('')}>Cancel</Button></DialogClose>
                <Button type="button" onClick={handleAddNewModel}>Add Model</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
    <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Incomplete Fields</AlertDialogTitle>
                <AlertDialogDescription>
                    Some optional fields are empty. Are you sure you want to continue?
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setPendingData(null)}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => {
                    if (pendingData) {
                        proceedWithSubmit(pendingData);
                    }
                }}>
                    Continue
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
