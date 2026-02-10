'use client';

import { useForm, useFieldArray } from 'react-hook-form';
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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Trash2, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, InspectionStatus, SiteDetail, InspectionItemStatus, AMCType, AMC } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useMemo, useState, useEffect } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';


const inspectionItemSchema = z.object({
  category: z.string().min(1, { message: 'Category is required.' }),
  item: z.string().min(1, { message: 'Item description is required.' }),
  status: z.enum(['OK', 'Needs Repair', 'Needs Replacement', 'N/A']),
  comment: z.string().optional(),
});

const inspectionSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  siteId: z.string().min(1, 'Please select a site.'),
  date: z.string().min(1, 'Date is required.'),
  inspectorUid: z.string().min(1, 'Please select an inspector.'),
  status: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled']),
  inspectionType: z.enum(['ADMCC', 'non ADMCC']).optional(),
  summary: z.string().optional(),
  items: z.array(inspectionItemSchema),
});

const statuses: InspectionStatus[] = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
const itemStatuses: InspectionItemStatus[] = ['OK', 'Needs Repair', 'Needs Replacement', 'N/A'];
const inspectionTypes: AMCType[] = ['ADMCC', 'non ADMCC'];

export default function NewInspectionPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [openAmcPopover, setOpenAmcPopover] = useState(false);

  const sitesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
  const { data: sites, isLoading: areSitesLoading } = useCollection<SiteDetail>(sitesCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: areAmcsLoading } = useCollection<AMC>(amcsCollection);

  const staffUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager')
  ), [allUsers]);

  const form = useForm<z.infer<typeof inspectionSchema>>({
    resolver: zodResolver(inspectionSchema),
    defaultValues: {
      title: '',
      siteId: '',
      date: new Date().toISOString().split('T')[0],
      inspectorUid: '',
      status: 'Scheduled',
      inspectionType: undefined,
      summary: '',
      items: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'items',
  });

  useLeavePrompt(form.formState.isDirty);

  const inspectionType = form.watch('inspectionType');
  const titleValue = form.watch('title');

  const admccAmcs = useMemo(() => {
      if (!amcs) return [];
      return amcs.filter(amc => amc.amcType === 'ADMCC');
  }, [amcs]);

  const selectedAmc = useMemo(() => {
    if (inspectionType !== 'ADMCC' || !admccAmcs) return null;
    return admccAmcs.find(amc => amc.name === titleValue);
  }, [inspectionType, admccAmcs, titleValue]);

  const filteredSites = useMemo(() => {
    if (!sites) return [];
    if (selectedAmc) {
        return sites.filter(site => site.clientId === selectedAmc.clientId);
    }
    return sites;
  }, [sites, selectedAmc]);

  useEffect(() => {
    if (inspectionType !== 'ADMCC') {
        form.setValue('siteId', '');
    }
  }, [inspectionType, form]);

  function onSubmit(values: z.infer<typeof inspectionSchema>) {
    if (!firestore || !profile) {
      toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in to create an inspection.' });
      return;
    }
    
    const selectedSite = sites?.find(s => s.id === values.siteId);
    if (!selectedSite) {
        toast({ variant: 'destructive', title: 'Error', description: 'Invalid site selected.' });
        return;
    }
    const inspector = staffUsers.find(u => u.uid === values.inspectorUid);
     if (!inspector) {
        toast({ variant: 'destructive', title: 'Error', description: 'Invalid inspector selected.' });
        return;
    }

    const inspectionsCollectionRef = collection(firestore, 'inspections');
    const now = new Date().toISOString();
    
    const newInspectionData = {
      ...values,
      items: values.items.map(item => ({
        ...item,
        id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      })),
      siteName: selectedSite.name,
      inspectorName: inspector.displayName || inspector.email,
      createdAt: now,
      updatedAt: now,
    };
    
    addDocumentNonBlocking(inspectionsCollectionRef, newInspectionData);
    
    toast({
      title: 'Inspection Created',
      description: 'A new inspection has been successfully created.',
    });
    form.reset({}, { keepValues: true });
    router.push('/inspection');
  }

  const isLoading = isAuthLoading || isUsersLoading || areSitesLoading || areAmcsLoading;

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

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
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-4">
                       <FormField
                            control={form.control}
                            name="title"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Inspection Site</FormLabel>
                                {inspectionType === 'ADMCC' ? (
                                    <Popover open={openAmcPopover} onOpenChange={setOpenAmcPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value || "Select an ADMCC Contract"}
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
                                                        {admccAmcs?.map(amc => (
                                                            <CommandItem
                                                                value={amc.name}
                                                                key={amc.id}
                                                                onSelect={() => {
                                                                    form.setValue("title", amc.name === field.value ? "" : amc.name);
                                                                    form.setValue("siteId", ""); // Reset site
                                                                    setOpenAmcPopover(false);
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        amc.name === field.value ? "opacity-100" : "opacity-0"
                                                                    )}
                                                                />
                                                                {amc.name} ({amc.clientName})
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                ) : (
                                    <FormControl>
                                        <Input placeholder="e.g., Quarterly Site Check" {...field} />
                                    </FormControl>
                                )}
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                             <FormField
                                control={form.control}
                                name="siteId"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Site</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value} disabled={areSitesLoading || (inspectionType === 'ADMCC' && !selectedAmc)}>
                                    <FormControl>
                                        <SelectTrigger>
                                        <SelectValue placeholder={areSitesLoading ? "Loading sites..." : "Select a site"} />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {filteredSites?.map(site => (
                                            <SelectItem key={site.id} value={site.id}>{site.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="inspectorUid"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Inspector</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value} disabled={isUsersLoading}>
                                    <FormControl>
                                        <SelectTrigger>
                                        <SelectValue placeholder={isUsersLoading ? "Loading users..." : "Select an inspector"} />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {staffUsers.map(user => (
                                            <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                        ))}
                                    </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name="date"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" {...field} />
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
                                        <SelectValue />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {statuses.map(s => (
                                            <SelectItem key={s} value={s}>{s}</SelectItem>
                                        ))}
                                    </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Inspection Checklist</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Category</TableHead>
                                    <TableHead>Item</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Comment</TableHead>
                                    <TableHead className="w-[50px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {fields.map((field, index) => (
                                    <TableRow key={field.id}>
                                        <TableCell>
                                            <FormField control={form.control} name={`items.${index}.category`} render={({ field }) => (<Input {...field} placeholder="e.g. Cameras" />)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`items.${index}.item`} render={({ field }) => (<Input {...field} placeholder="e.g. Check camera view/focus" />)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`items.${index}.status`} render={({ field }) => (
                                                <Select onValueChange={field.onChange} defaultValue="N/A">
                                                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                                                    <SelectContent>{itemStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                                                </Select>
                                            )} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`items.${index}.comment`} render={({ field }) => (<Input {...field} placeholder="Add a comment..." />)} />
                                        </TableCell>
                                        <TableCell>
                                            <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                         <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-4"
                            onClick={() => append({ category: '', item: '', status: 'N/A', comment: '' })}
                        >
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Add Item
                        </Button>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Summary</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <FormField
                            control={form.control}
                            name="summary"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Overall Summary & Recommendations</FormLabel>
                                <FormControl>
                                    <Textarea {...field} rows={5} placeholder="Provide a summary of the inspection and any recommendations..." />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </CardContent>
                    <CardFooter className="justify-end">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Saving...' : 'Save Inspection'}
                        </Button>
                    </CardFooter>
                </Card>
            </form>
        </Form>
    </>
  );
}
