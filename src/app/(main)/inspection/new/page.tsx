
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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, InspectionStatus, AMCType, AMC } from '@/lib/types';
import { useMemo, useState, useEffect } from 'react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';

const inspectionSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  date: z.string().min(1, 'Date is required.'),
  inspectorUids: z.array(z.string()).min(1, 'Please select at least one inspector.'),
  status: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled']),
  inspectionType: z.enum(['ADMCC', 'non ADMCC']).optional(),
  admccInspectorName: z.string().optional(),
  admccInspectorMobile: z.string().optional(),
  siteId: z.string().optional(),
  mccId: z.string().optional(),
});

const inspectionStatuses: InspectionStatus[] = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
const inspectionTypes: AMCType[] = ['ADMCC', 'non ADMCC'];

export default function NewInspectionPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  
  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);
  
  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);
  
  const [openAmcPopover, setOpenAmcPopover] = useState(false);
  const [openMccIdPopover, setOpenMccIdPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const canCreate = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'staff'].includes(profile.role);
  }, [profile]);
  
  const staffUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager')
  ), [allUsers]);

  const form = useForm<z.infer<typeof inspectionSchema>>({
    resolver: zodResolver(inspectionSchema),
    defaultValues: {
      title: '',
      date: new Date().toISOString().split('T')[0],
      inspectorUids: profile ? [profile.uid] : [],
      status: 'Scheduled',
      inspectionType: 'ADMCC',
      admccInspectorName: '',
      admccInspectorMobile: '',
      siteId: '',
      mccId: '',
    },
  });

  useEffect(() => {
    if (profile && !isManagerOrAdmin && form.getValues('inspectorUids').length === 0) {
      form.setValue('inspectorUids', [profile.uid]);
    }
  }, [profile, isManagerOrAdmin, form]);

  useEffect(() => {
    if (!isAuthLoading && !canCreate) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create inspections.',
      });
      router.push('/inspection');
    }
  }, [profile, isAuthLoading, canCreate, router, toast]);

  const inspectionType = form.watch('inspectionType');
  const selectedMccId = form.watch('mccId');
  const selectedSiteId = form.watch('siteId');
  
  const mccIdOptions = useMemo(() => {
    if (!amcs) return [];
    const ids = amcs
        .filter(amc => amc.amcType === 'ADMCC' && amc.mccId)
        .map(amc => amc.mccId!);
    return [...new Set(ids)];
  }, [amcs]);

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
        }
    }
  }, [selectedMccId, inspectionType, amcs, form]);

  useEffect(() => {
    if (inspectionType === 'ADMCC' && selectedSiteId) {
        const amc = amcs?.find(a => a.id === selectedSiteId);
        if (amc && amc.mccId !== form.getValues('mccId')) {
            form.setValue('mccId', amc.mccId || '');
        }
    }
  }, [selectedSiteId, inspectionType, amcs, form]);

  function onSubmit(values: z.infer<typeof inspectionSchema>) {
    if (!firestore || !profile) return;
    
    const inspectors = staffUsers
        .filter(u => values.inspectorUids.includes(u.uid))
        .map(u => ({ uid: u.uid, displayName: u.displayName || u.email }));

    const newInspectionData = {
      title: values.title,
      date: values.date,
      status: values.status,
      inspectionType: values.inspectionType,
      admccInspectorName: values.admccInspectorName || '',
      admccInspectorMobile: values.admccInspectorMobile || '',
      siteId: values.siteId || values.title,
      siteName: values.title,
      mccId: values.mccId,
      inspectors,
      inspectorUids: inspectors.map(i => i.uid),
      items: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      summary: '',
    };
    
    addDocumentNonBlocking(collection(firestore, 'inspections'), newInspectionData);
    
    toast({
      title: 'Inspection Created',
      description: 'A new inspection has been successfully created.',
    });
    router.push('/inspection');
  }

  const isLoading = isAuthLoading || isUsersLoading || isAmcsLoading;

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

  const inspectionStatusOptions = inspectionStatuses.map(status => ({
    value: status,
    label: status.charAt(0).toUpperCase() + status.slice(1)
  }));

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
                                <CardTitle className="font-headline text-2xl">New Inspection</CardTitle>
                                <CardDescription>
                                    Fill out the form to create a new inspection.
                                </CardDescription>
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
                       <div className={cn("grid grid-cols-1 gap-4 items-end", inspectionType === 'ADMCC' ? "md:grid-cols-3" : "md:grid-cols-2")}>
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Inspection Site</FormLabel>
                                    {inspectionType === 'ADMCC' ? (
                                        <Popover open={openAmcPopover} onOpenChange={setOpenAmcPopover}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button
                                                        variant="outline"
                                                        role="combobox"
                                                        className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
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
                                                        <CommandEmpty>No ADMCC contracts found.</CommandEmpty>
                                                        <CommandGroup>
                                                            {amcs?.filter(amc => amc.amcType === 'ADMCC').map(amc => (
                                                                <CommandItem
                                                                    value={amc.name}
                                                                    key={amc.id}
                                                                    onSelect={() => {
                                                                        form.setValue("title", amc.name)
                                                                        form.setValue("siteId", amc.id)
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
                                            <Input placeholder="e.g., Quarterly Site Check" {...field} className="h-10" />
                                        </FormControl>
                                    )}
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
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
                                                    <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}>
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
                                    <FormLabel>Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" {...field} className="h-10" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="admccInspectorName"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>ADMCC Inspector Name (Optional)</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Inspector's Name" {...field} className="h-10" />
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
                                    <FormLabel>ADMCC Mobile Number (Optional)</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Inspector's Mobile" {...field} className="h-10" />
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
                                                    className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value
                                                        ? inspectionStatusOptions.find(option => option.value === field.value)?.label
                                                        : "Select a status"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandEmpty>No status found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {inspectionStatusOptions.map(option => (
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
                            {isManagerOrAdmin && (
                                <FormField
                                    control={form.control}
                                    name="inspectorUids"
                                    render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Site attended by</FormLabel>
                                        <FormControl>
                                            <MultiSelect
                                                options={staffUsers.map(u => ({ label: u.displayName || u.email, value: u.uid }))}
                                                selected={field.value}
                                                onChange={field.onChange}
                                                placeholder={isUsersLoading ? "Loading users..." : "Select users..."}
                                                className="w-full"
                                                disabled={isUsersLoading}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            )}
                        </div>
                    </CardContent>
                    <CardFooter className="justify-end">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Creating...' : 'Create Inspection'}
                        </Button>
                    </CardFooter>
                </Card>
            </form>
        </Form>
    </>
  );
}
