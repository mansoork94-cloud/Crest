'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, useCollection, useDoc, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, AMCType, AMCStatus, AMC, AMCEntityStatus, SiteDetailType } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { generatePpmSchedules } from '@/lib/amc-utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const amcSchema = z.object({
  name: z.string().min(1, { message: 'Please enter an AMC name.' }),
  clientId: z.string().min(1, { message: 'Please select a client.' }),
  amcType: z.enum(['ADMCC', 'non ADMCC'], { required_error: 'Please select an AMC type.' }),
  siteType: z.enum(['CCTV', 'Networking', 'Both']).optional(),
  mccId: z.string().optional(),
  totalCamera: z.coerce.number().min(0).optional(),
  totalNVR: z.coerce.number().min(0).optional(),
  startDate: z.string().min(1, { message: 'Please select a start date.' }),
  endDate: z.string().min(1, { message: 'Please select an end date.' }),
  contractValue: z.coerce.number().min(0, { message: 'Contract value must be non-negative.' }),
  details: z.string().optional(),
  status: z.enum(['active', 'expired', 'cancelled']),
  entityStatus: z.enum(['comply', 'non comply']).optional(),
  ppmFrequency: z.coerce.number().int().min(0, { message: 'PPM Frequency must be non-negative.' }),
}).refine(data => {
    if (data.amcType === 'ADMCC') {
        return !!data.mccId && data.mccId.length > 0;
    }
    return true;
}, {
    message: 'Entity ID is required for ADMCC type.',
    path: ['mccId'],
});

const amcTypes: AMCType[] = ['ADMCC', 'non ADMCC'];
const siteTypes: SiteDetailType[] = ['CCTV', 'Networking', 'Both'];
const amcStatuses: AMCStatus[] = ['active', 'expired', 'cancelled'];
const entityStatuses: AMCEntityStatus[] = ['comply', 'non comply'];

export default function EditAmcPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ amcId: string }>();
  const amcId = params.amcId;
  const { toast } = useToast();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openEntityStatusPopover, setOpenEntityStatusPopover] = useState(false);
  const [openSiteTypePopover, setOpenSiteTypePopover] = useState(false);
  const [showWarning, setShowWarning] = useState(false);
  const [pendingData, setPendingData] = useState<z.infer<typeof amcSchema> | null>(null);

  const amcRef = useMemoFirebase(() => {
    if (!firestore || !amcId) return null;
    return doc(firestore, 'amcs', amcId);
  }, [firestore, amcId]);
  const { data: amc, isLoading: isAmcLoading } = useDoc<AMC>(amcRef);
  
  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const form = useForm<z.infer<typeof amcSchema>>({
    resolver: zodResolver(amcSchema),
    defaultValues: {
      name: '',
      clientId: '',
      startDate: '',
      endDate: '',
      contractValue: 0,
      details: '',
      mccId: '',
      totalCamera: 0,
      totalNVR: 0,
      status: 'active',
      ppmFrequency: 0,
    },
  });
  
  useLeavePrompt(form.formState.isDirty);
  
  const amcType = form.watch('amcType');
  const selectedClientId = form.watch('clientId');

  useEffect(() => {
    if (amc) {
      form.reset({
        name: amc.name,
        clientId: amc.clientId || '',
        amcType: amc.amcType,
        siteType: amc.siteType || 'CCTV',
        mccId: amc.mccId || '',
        totalCamera: amc.totalCamera || 0,
        totalNVR: amc.totalNVR || 0,
        startDate: amc.startDate,
        endDate: amc.endDate,
        contractValue: amc.contractValue,
        details: amc.details || '',
        status: amc.status,
        entityStatus: amc.entityStatus || undefined,
        ppmFrequency: amc.ppmFrequency || 0,
      });
    }
  }, [amc, form]);

  // Autofill logic for ADMCC clients
  useEffect(() => {
    if (selectedClientId && clients && !isAmcLoading) {
      const client = clients.find(c => c.id === selectedClientId);
      if (client?.amcType === 'ADMCC') {
        form.setValue('amcType', 'ADMCC');
        form.setValue('siteType', 'CCTV');
        if (client.mccId) {
          form.setValue('mccId', client.mccId);
        }
      }
    }
  }, [selectedClientId, clients, form, isAmcLoading]);

  const proceedWithSubmit = async (values: z.infer<typeof amcSchema>) => {
    if (!firestore || !amc) return;

    const selectedClient = clients?.find(c => c.id === values.clientId);

    if (!selectedClient) {
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Invalid client selected.',
        });
        return;
    }

    const amcDocRef = doc(firestore, 'amcs', amc.id);
    
    const hasScheduleChanged = amc.startDate !== values.startDate ||
                                amc.endDate !== values.endDate ||
                                amc.ppmFrequency !== values.ppmFrequency;

    let ppmVisits = amc.ppmVisits || [];

    if (hasScheduleChanged) {
        const existingCompletedVisits = (amc.ppmVisits || []).filter(v => v.status !== 'Scheduled');
        const newScheduledVisits = generatePpmSchedules(values.startDate, values.endDate, values.ppmFrequency).map(visit => ({
            ...visit,
            id: `ppm-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
        }));
        ppmVisits = [...existingCompletedVisits, ...newScheduledVisits];
    }
    
    const allMemberUids = ppmVisits.flatMap(v => v.members?.map(m => m.uid) || []);
    const memberUids = [...new Set(allMemberUids)];

    const updatedAmcData = {
      ...values,
      clientName: selectedClient.name,
      ppmVisits,
      memberUids,
    };
    
    // Clean up undefined values before sending to Firestore
    Object.keys(updatedAmcData).forEach(key => {
      if ((updatedAmcData as any)[key] === undefined) {
        delete (updatedAmcData as any)[key];
      }
    });
    
    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));
    updateDocumentNonBlocking(amcDocRef, updatedAmcData);
    
    toast({
      title: 'AMC Updated',
      description: `The AMC for ${selectedClient.name} has been updated.`,
    });
    form.reset({}, { keepValues: true });
    router.push(`/amc/${amcId}`);
  };
  
  async function onSubmit(values: z.infer<typeof amcSchema>) {
    const optionalFields: (keyof z.infer<typeof amcSchema>)[] = ['details', 'mccId', 'totalCamera', 'totalNVR', 'entityStatus'];
    
    const hasEmptyFields = optionalFields.some(field => {
      const value = values[field];
      if (values.amcType !== 'ADMCC' && ['mccId', 'totalCamera', 'totalNVR', 'entityStatus'].includes(field)) {
        return false;
      }
      return value === undefined || value === '' || value === null;
    });
    
    if (hasEmptyFields) {
      setPendingData(values);
      setShowWarning(true);
    } else {
      await proceedWithSubmit(values);
    }
  }

  const isLoading = isClientsLoading || isAmcLoading;

  if (isLoading) {
    return (
      <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/amc">
                <ArrowLeft />
                Back to AMC List
            </Link>
        </Button>
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!amc) {
    return <div>AMC not found.</div>;
  }
  
  const entityStatusOptions = entityStatuses.map(status => ({
    value: status,
    label: status.charAt(0).toUpperCase() + status.slice(1)
  }));

  return (
    <>
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/amc/${amcId}`}>
                <ArrowLeft />
                Back to AMC Details
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle className="font-headline text-2xl">Edit AMC</CardTitle>
                        <CardDescription>
                            Update details for the contract with {amc.clientName}.
                        </CardDescription>
                    </div>
                     <FormField
                        control={form.control}
                        name="amcType"
                        render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <RadioGroup
                                    onValueChange={field.onChange}
                                    value={field.value}
                                    className="flex items-center space-x-4"
                                >
                                    {amcTypes.map(type => (
                                        <FormItem key={type} className="flex items-center space-x-2 space-y-0">
                                            <FormControl>
                                                <RadioGroupItem value={type} />
                                            </FormControl>
                                            <FormLabel className="font-normal">
                                                {type}
                                            </FormLabel>
                                        </FormItem>
                                    ))}
                                </RadioGroup>
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </div>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>AMC Name</FormLabel>
                                <FormControl>
                                    <Input {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="clientId"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Client</FormLabel>
                                <div className="flex items-center gap-2">
                                <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value
                                                        ? clients?.find(client => client.id === field.value)?.name
                                                        : "Select a client"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search clients..." />
                                                <CommandList>
                                                    <CommandEmpty>No client found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {clients?.map(client => (
                                                            <CommandItem
                                                                value={client.name}
                                                                key={client.id}
                                                                onSelect={() => {
                                                                    form.setValue("clientId", client.id === field.value ? "" : client.id)
                                                                    setOpenClientPopover(false)
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        client.id === field.value
                                                                            ? "opacity-100"
                                                                            : "opacity-0"
                                                                    )}
                                                                />
                                                                {client.name}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                     <Button variant="outline" size="icon" type="button" asChild>
                                        <Link href="/clients/new">
                                          <PlusCircle className="h-4 w-4" />
                                        </Link>
                                    </Button>
                                </div>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </div>

                    <div className={cn("grid grid-cols-1 gap-4", amcType === 'non ADMCC' ? "md:grid-cols-3" : "md:grid-cols-2")}>
                        {amcType === 'non ADMCC' && (
                            <FormField
                                control={form.control}
                                name="siteType"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Site Type</FormLabel>
                                    <Popover open={openSiteTypePopover} onOpenChange={setOpenSiteTypePopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value || "Select a site type"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {siteTypes.map((type) => (
                                                            <CommandItem
                                                                value={type}
                                                                key={type}
                                                                onSelect={() => {
                                                                    form.setValue("siteType", type === field.value ? undefined : type)
                                                                    setOpenSiteTypePopover(false)
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        type === field.value
                                                                            ? "opacity-100"
                                                                            : "opacity-0"
                                                                    )}
                                                                />
                                                                {type}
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
                        )}
                        <FormField
                            control={form.control}
                            name="startDate"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Start Date</FormLabel>
                                <FormControl>
                                    <Input type="date" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="endDate"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>End Date</FormLabel>
                                <FormControl>
                                    <Input type="date" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </div>

                    {amcType === 'ADMCC' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <FormField
                                control={form.control}
                                name="mccId"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Entity ID</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Entity ID autofilled from client" {...field} value={field.value ?? ''} readOnly className="bg-muted" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="totalCamera"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Total Cameras</FormLabel>
                                    <FormControl>
                                        <Input type="number" min="0" placeholder="0" {...field} value={field.value ?? ''} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="totalNVR"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Total NVRs</FormLabel>
                                    <FormControl>
                                        <Input type="number" min="0" placeholder="0" {...field} value={field.value ?? ''} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name="entityStatus"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Entity Status</FormLabel>
                                    <Popover open={openEntityStatusPopover} onOpenChange={setOpenEntityStatusPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value
                                                        ? entityStatusOptions.find(option => option.value === field.value)?.label
                                                        : "Select entity status"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandEmpty>No status found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {entityStatusOptions.map(option => (
                                                            <CommandItem
                                                                value={option.label}
                                                                key={option.value}
                                                                onSelect={() => {
                                                                    form.setValue("entityStatus", option.value === field.value ? undefined : option.value)
                                                                    setOpenEntityStatusPopover(false)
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
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FormField
                            control={form.control}
                            name="contractValue"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Contract Value</FormLabel>
                                <FormControl>
                                    <Input type="number" min="0" placeholder="0.00" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="ppmFrequency"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>PPM Frequency (per year)</FormLabel>
                                <FormControl>
                                    <Input type="number" min="0" placeholder="e.g. 4" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="status"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Status</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Select status" />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {amcStatuses.map(status => (
                                            <SelectItem key={status} value={status} className="capitalize">{status}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </div>
                    <FormField
                        control={form.control}
                        name="details"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Details (Optional)</FormLabel>
                            <FormControl>
                                <Textarea placeholder="Enter any additional details about the contract..." {...field} value={field.value ?? ''} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    
                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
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
                <AlertDialogAction onClick={async () => {
                    if (pendingData) {
                        await proceedWithSubmit(pendingData);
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
