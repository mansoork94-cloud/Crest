
'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth, useCollection } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown, Calendar } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Inspection, InspectionItemStatus, UserProfile, InspectionStatus, AMCType, AMC, Client, InspectionResult } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import InspectionMembers from '@/components/inspections/inspection-members';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const inspectionItemSchema = z.object({
  id: z.string(),
  category: z.string(),
  item: z.string(),
  status: z.enum(['OK', 'Needs Repair', 'Needs Replacement', 'N/A']),
  comment: z.string().optional(),
});

const inspectionEditSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  date: z.string().min(1, 'Date is required.'),
  clientId: z.string().min(1, 'Client is required.'),
  status: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled']),
  result: z.enum(['Complied', 'Failed']).optional(),
  inspectionType: z.enum(['ADMCC', 'non ADMCC']).optional(),
  admccInspectorName: z.string().optional(),
  admccInspectorMobile: z.string().optional(),
  siteId: z.string().optional(),
  mccId: z.string().optional(),
  summary: z.string().optional(),
  items: z.array(inspectionItemSchema),
}).refine((data) => {
  if (data.status === 'Completed' && !data.result) {
    return false;
  }
  return true;
}, {
  message: "Result is required when status is Completed.",
  path: ["result"],
});

const inspectionStatuses: InspectionStatus[] = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
const inspectionResults: InspectionResult[] = ['Complied', 'Failed'];
const inspectionTypes: AMCType[] = ['ADMCC', 'non ADMCC'];

const statusOptions = inspectionStatuses.map(status => ({
  value: status,
  label: status.charAt(0).toUpperCase() + status.slice(1)
}));

const statusStyles: Record<string, string> = {
    Scheduled: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Completed: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};

export default function EditInspectionPage() {
  const params = useParams<{ inspectionId: string }>();
  const { inspectionId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile } = useAuth();
  
  const [openAmcPopover, setOpenAmcPopover] = useState(false);
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openMccIdPopover, setOpenMccIdPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);

  const inspectionRef = useMemoFirebase(() => (firestore ? doc(firestore, 'inspections', inspectionId) : null), [firestore, inspectionId]);
  const { data: inspection, isLoading: isInspectionLoading } = useDoc<Inspection>(inspectionRef);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);
  
  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const form = useForm<z.infer<typeof inspectionEditSchema>>({
    resolver: zodResolver(inspectionEditSchema),
    defaultValues: {
      title: '',
      clientId: '',
      date: '',
      status: 'Scheduled',
      items: [],
      summary: '',
      inspectionType: 'ADMCC',
      admccInspectorName: '',
      admccInspectorMobile: '',
    },
  });

  const inspectionType = form.watch('inspectionType');
  const selectedMccId = form.watch('mccId');
  const selectedSiteId = form.watch('siteId');
  const status = form.watch('status');

  const mccIdOptions = useMemo(() => {
    if (!amcs) return [];
    const ids = amcs
        .filter(amc => amc.amcType === 'ADMCC' && amc.mccId)
        .map(amc => amc.mccId!);
    return [...new Set(ids)];
  }, [amcs]);

  useEffect(() => {
    if (inspection) {
      form.reset({
        ...inspection,
        clientId: inspection.clientId || '',
        admccInspectorName: inspection.admccInspectorName || '',
        admccInspectorMobile: inspection.admccInspectorMobile || '',
      });
    }
  }, [inspection, form]);
  
  useEffect(() => {
    if (inspectionType !== 'ADMCC') {
        form.setValue('siteId', '');
        form.setValue('mccId', '');
    }
  }, [inspectionType, form]);

  useEffect(() => {
    if (inspectionType === 'ADMCC' && selectedMccId) {
        const amc = amcs?.find(a => a.mccId === selectedMccId);
        if(amc && amc.id !== form.getValues('siteId')) {
          form.setValue('title', amc.name);
          form.setValue('siteId', amc.id);
          form.setValue('clientId', amc.clientId);
        }
    }
  }, [selectedMccId, inspectionType, amcs, form]);

  useEffect(() => {
    if (inspectionType === 'ADMCC' && selectedSiteId) {
        const amc = amcs?.find(a => a.id === selectedSiteId);
        if (amc) {
            if (amc.mccId !== form.getValues('mccId')) {
                form.setValue('mccId', amc.mccId || '');
            }
            form.setValue('clientId', amc.clientId);
        }
    }
  }, [selectedSiteId, inspectionType, amcs, form]);

  const currentUserRole = useMemo(() => {
    if (!profile || !inspection) return null;
    return inspection.inspectors?.find(i => i.uid === profile.uid)?.role;
  }, [profile, inspection]);

  const canEdit = useMemo(() => {
    if (!profile || !inspection) return false;
    if (profile.role === 'admin' || profile.role === 'manager') return true;
    return currentUserRole === 'owner' || currentUserRole === 'editor';
  }, [profile, inspection, currentUserRole]);
  
  useLeavePrompt(form.formState.isDirty && canEdit);

  useEffect(() => {
    if (!isInspectionLoading && inspection && !canEdit && currentUserRole !== 'viewer') {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to view this inspection.',
      });
      router.push(`/inspection`);
    }
  }, [canEdit, isInspectionLoading, inspection, router, toast, currentUserRole]);

  async function onSubmit(values: z.infer<typeof inspectionEditSchema>) {
    if (!firestore || !inspection || !profile) return;

    const updatedInspectionData = {
        title: values.title,
        clientId: values.clientId,
        date: values.date,
        status: values.status,
        result: values.status === 'Completed' ? values.result : null,
        inspectionType: values.inspectionType,
        admccInspectorName: values.admccInspectorName || '',
        admccInspectorMobile: values.admccInspectorMobile || '',
        siteId: values.siteId || values.title,
        siteName: values.title,
        mccId: values.mccId,
        summary: values.summary || '',
        items: values.items,
        updatedAt: new Date().toISOString(),
        updatedByUid: profile.uid,
        updatedByName: profile.displayName || profile.email,
    };
    
    updateDocumentNonBlocking(inspectionRef!, updatedInspectionData);
    
    toast({
      title: 'Inspection Updated',
      description: `The inspection for ${values.title} has been saved.`,
    });
    form.reset(values);
    router.push(`/inspection`);
  }

  const isLoading = isInspectionLoading || isAmcsLoading || isClientsLoading;

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
  }
  
  if (!inspection) return <div>Inspection not found.</div>

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/inspection">
          <ArrowLeft />
          Back to Inspections
        </Link>
      </Button>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <div className="flex items-center gap-3">
                    <CardTitle className="font-headline text-2xl">Edit Inspection</CardTitle>
                    <Badge className={cn("capitalize", statusStyles[status])}>{status}</Badge>
                  </div>
                  <CardDescription className="mt-1">Update details for this inspection.</CardDescription>
                </div>
                 <FormField
                    control={form.control}
                    name="inspectionType"
                    render={({ field }) => (
                    <FormItem>
                        <FormControl>
                            <RadioGroup
                                onValueChange={field.onChange}
                                value={field.value}
                                className="flex items-center space-x-4"
                                disabled={!canEdit}
                            >
                                {inspectionTypes.map((type) => (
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
                    </FormItem>
                    )}
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-6 pt-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
                    <FormField
                        control={form.control}
                        name="clientId"
                        render={({ field }) => (
                        <FormItem className="flex flex-col">
                            <FormLabel>Client Organization</FormLabel>
                            <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                <PopoverTrigger asChild>
                                    <FormControl>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                            disabled={!canEdit || inspectionType === 'ADMCC'}
                                        >
                                            {field.value
                                                ? clients?.find(c => c.id === field.value)?.name
                                                : "Select a client"}
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </FormControl>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command>
                                        <CommandInput placeholder="Search client..." />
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
                                                        <Check className={cn("mr-2 h-4 w-4", client.id === field.value ? "opacity-100" : "opacity-0")} />
                                                        {client.name}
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
                        name="title"
                        render={({ field }) => (
                        <FormItem className="flex flex-col">
                            <FormLabel>Inspection Site / Title</FormLabel>
                            {inspectionType === 'ADMCC' ? (
                                <Popover open={openAmcPopover} onOpenChange={setOpenAmcPopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                disabled={!canEdit}
                                            >
                                                {field.value
                                                    ? amcs?.find(amc => amc.id === form.getValues('siteId'))?.name
                                                    : "Select an ADMCC contract"}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search contracts..." />
                                            <CommandList>
                                                <CommandEmpty>No client found.</CommandEmpty>
                                                <CommandGroup>
                                                    {amcs?.filter(amc => amc.amcType === 'ADMCC').map(amc => (
                                                        <CommandItem
                                                            value={amc.name}
                                                            key={amc.id}
                                                            onSelect={() => {
                                                                form.setValue("title", amc.name)
                                                                form.setValue("siteId", amc.id)
                                                                form.setValue("clientId", amc.clientId)
                                                                setOpenAmcPopover(false)
                                                            }}
                                                        >
                                                            <Check className={cn("mr-2 h-4 w-4", amc.id === form.getValues('siteId') ? "opacity-100" : "opacity-0")} />
                                                            {amc.name}
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            ) : (
                                <FormControl>
                                    <Input placeholder="e.g., Quarterly Site Check" {...field} className="h-10" disabled={!canEdit} />
                                </FormControl>
                            )}
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </div>

                <div className={cn("grid grid-cols-1 gap-4 items-end", inspectionType === 'ADMCC' ? "md:grid-cols-2" : "md:grid-cols-1")}>
                    {inspectionType === 'ADMCC' && (
                        <FormField
                            control={form.control}
                            name="mccId"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Entity No</FormLabel>
                                <Popover open={openMccIdPopover} onOpenChange={setOpenMccIdPopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")} disabled={!canEdit}>
                                                {field.value || "Select Entity No"}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search Entity No..." />
                                            <CommandList>
                                                <CommandEmpty>No Entity No found.</CommandEmpty>
                                                <CommandGroup>
                                                    {mccIdOptions.map(id => (
                                                        <CommandItem value={id} key={id} onSelect={() => {
                                                                form.setValue("mccId", id === field.value ? "" : id)
                                                                setOpenMccIdPopover(false)
                                                            }}>
                                                            <Check className={cn("mr-2 h-4 w-4", id === field.value ? "opacity-100" : "opacity-0")} />
                                                            {id}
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
                        name="date"
                        render={({ field }) => (
                        <FormItem className="flex flex-col">
                            <FormLabel>Inspection Date</FormLabel>
                            <FormControl>
                                <Input type="date" {...field} className="h-10" disabled={!canEdit} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                    <FormField
                        control={form.control}
                        name="status"
                        render={({ field }) => (
                        <FormItem className="flex flex-col">
                            <FormLabel>Status</FormLabel>
                            <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                                <PopoverTrigger asChild>
                                    <FormControl>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                                            disabled={!canEdit}
                                        >
                                            {field.value
                                                ? statusOptions.find((option) => option.value === field.value)?.label
                                                : "Select a status"}
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </FormControl>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command>
                                        <CommandList>
                                            <CommandGroup>
                                                {statusOptions.map((option) => (
                                                    <CommandItem
                                                        key={option.value}
                                                        onSelect={() => {
                                                            form.setValue("status", option.value as InspectionStatus)
                                                            setOpenStatusPopover(false)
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
                    {status === 'Completed' && (
                        <FormField
                            control={form.control}
                            name="result"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Inspection Result</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={!canEdit}>
                                    <FormControl>
                                        <SelectTrigger className="h-10">
                                            <SelectValue placeholder="Select outcome..." />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {inspectionResults.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                    <FormField
                        control={form.control}
                        name="admccInspectorName"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Inspector Name (Optional)</FormLabel>
                            <FormControl>
                                <Input placeholder="Inspector's Name" {...field} className="h-10" disabled={!canEdit} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="admccInspectorMobile"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Mobile Number (Optional)</FormLabel>
                            <FormControl>
                                <Input placeholder="Inspector's Mobile" {...field} className="h-10" disabled={!canEdit} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </div>
            </CardContent>
          </Card>

          <Card>
                <CardHeader>
                    <CardTitle>Inspection Summary</CardTitle>
                </CardHeader>
                <CardContent>
                    <FormField
                        control={form.control}
                        name="summary"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Overall Summary & Recommendations</FormLabel>
                            <FormControl>
                                <Textarea {...field} value={field.value ?? ''} rows={5} placeholder="Provide a summary of the visit and any recommendations..." disabled={!canEdit} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </CardContent>
                {canEdit && (
                    <CardFooter className="justify-end">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </CardFooter>
                )}
            </Card>

          {isManagerOrAdmin && <InspectionMembers inspection={inspection} />}
          
        </form>
      </Form>
    </>
  );
}
