
'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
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
import { ArrowLeft, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Inspection, InspectionItemStatus, UserProfile, InspectionStatus, AMCType, InspectionInspector } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';


const categoryOrder = ['Cameras', 'Storage And Accessibility', 'System & Software'];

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
  inspectorUids: z.array(z.string()).min(1, 'Please select at least one inspector.'),
  status: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled']),
  inspectionType: z.enum(['ADMCC', 'non ADMCC']).optional(),
  siteId: z.string().optional(),
  mccId: z.string().optional(),
  summary: z.string().optional(),
  items: z.array(inspectionItemSchema),
});


const statuses: InspectionItemStatus[] = ['OK', 'Needs Repair', 'Needs Replacement', 'N/A'];
const inspectionStatuses: InspectionStatus[] = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
const inspectionTypes: AMCType[] = ['ADMCC', 'non ADMCC'];


export default function EditInspectionPage() {
  const params = useParams<{ inspectionId: string }>();
  const { inspectionId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile } = useAuth();
  
  const [openAmcPopover, setOpenAmcPopover] = useState(false);
  const [openMccIdPopover, setOpenMccIdPopover] = useState(false);

  const inspectionRef = useMemoFirebase(() => (firestore ? doc(firestore, 'inspections', inspectionId) : null), [firestore, inspectionId]);
  const { data: inspection, isLoading: isInspectionLoading } = useDoc<Inspection>(inspectionRef);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);
  
  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);
  
  const staffUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager')
  ), [allUsers]);

  const staffOptions: OptionType[] = useMemo(() => {
    return staffUsers.map(user => ({
        value: user.uid,
        label: user.displayName || user.email,
    }));
  }, [staffUsers]);

  const form = useForm<z.infer<typeof inspectionEditSchema>>({
    resolver: zodResolver(inspectionEditSchema),
    defaultValues: {
      items: [],
      summary: '',
      inspectorUids: [],
    },
  });

  const amcType = form.watch('inspectionType');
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
    if (inspection) {
      form.reset({
        ...inspection,
        inspectorUids: inspection.inspectors?.map(i => i.uid) || [],
      });
    }
  }, [inspection, form]);
  
  useEffect(() => {
    if (amcType !== 'ADMCC') {
        form.setValue('siteId', '');
        form.setValue('mccId', '');
    }
     // When switching to ADMCC, if a manual title was present, clear it 
    if (amcType === 'ADMCC' && !form.getValues('siteId')) {
       form.setValue('title', '');
    }
  }, [amcType, form]);

  useEffect(() => {
    if (amcType === 'ADMCC' && selectedMccId) {
        const amc = amcs?.find(a => a.mccId === selectedMccId);
        if(amc && amc.id !== form.getValues('siteId')) {
          form.setValue('title', amc.name);
          form.setValue('siteId', amc.id);
        }
    }
  }, [selectedMccId, amcType, amcs, form]);

  useEffect(() => {
    if (amcType === 'ADMCC' && selectedSiteId) {
        const amc = amcs?.find(a => a.id === selectedSiteId);
        if (amc && amc.mccId !== form.getValues('mccId')) {
            form.setValue('mccId', amc.mccId || '');
        }
    }
  }, [selectedSiteId, amcType, amcs, form]);

  const { fields } = useFieldArray({
    control: form.control,
    name: 'items',
  });

  const canEdit = useMemo(() => {
    if (!profile || !inspection) return false;
    if (profile.role === 'admin' || profile.role === 'manager') {
      return true;
    }
    return inspection.inspectors?.some(inspector => inspector.uid === profile.uid);
  }, [profile, inspection]);
  
  useEffect(() => {
    if (!isInspectionLoading && inspection && !canEdit) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to edit this inspection.',
      });
      router.push(`/inspection`);
    }
  }, [canEdit, isInspectionLoading, inspection, router, toast]);

  async function onSubmit(values: z.infer<typeof inspectionEditSchema>) {
    if (!firestore || !inspection) return;

    const inspectionDocRef = doc(firestore, 'inspections', inspection.id);
    
    const inspectors = staffUsers
        .filter(u => values.inspectorUids.includes(u.uid))
        .map(u => ({ uid: u.uid, displayName: u.displayName || u.email }));

    if (inspectors.length === 0) {
        toast({ variant: 'destructive', title: 'Error', description: 'Invalid inspector(s) selected.' });
        return;
    }

    const updatedInspectionData = {
        title: values.title,
        date: values.date,
        status: values.status,
        inspectionType: values.inspectionType,
        siteId: values.siteId,
        siteName: values.title,
        mccId: values.mccId,
        summary: values.summary,
        items: values.items,
        inspectors: inspectors,
        inspectorUids: inspectors.map(i => i.uid),
        updatedAt: new Date().toISOString(),
    };
    
    updateDocumentNonBlocking(inspectionDocRef, updatedInspectionData);
    
    toast({
      title: 'Inspection Report Updated',
      description: `The report has been saved successfully.`,
    });
    router.push(`/inspection`);
  }

  const groupedItems = useMemo(() => {
    return fields.reduce((acc, field, index) => {
      const category = field.category;
      if (!acc[category]) {
        acc[category] = [];
      }
      acc[category].push({ ...field, originalIndex: index });
      return acc;
    }, {} as Record<string, (typeof fields[0] & { originalIndex: number })[]>);
  }, [fields]);

  const sortedCategories = useMemo(() => {
      if(!groupedItems) return [];
      return Object.keys(groupedItems).sort((a, b) => {
          const indexA = categoryOrder.indexOf(a);
          const indexB = categoryOrder.indexOf(b);
          if (indexA === -1 && indexB === -1) return a.localeCompare(b);
          if (indexA === -1) return 1;
          if (indexB === -1) return -1;
          return indexA - indexB;
      });
  }, [groupedItems])

  const isLoading = isInspectionLoading || isUsersLoading || isAmcsLoading;

  if (isLoading || !canEdit) {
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
                  <CardTitle className="font-headline text-2xl">Edit Inspection</CardTitle>
                  <CardDescription>For {inspection.siteName} | Inspection Date: {inspection.date}</CardDescription>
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
                <div className={cn("grid grid-cols-1 gap-4 items-start", amcType === 'ADMCC' ? "md:grid-cols-3" : "md:grid-cols-2")}>
                    <FormField
                        control={form.control}
                        name="title"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Inspection Site</FormLabel>
                            {amcType === 'ADMCC' ? (
                                <Popover open={openAmcPopover} onOpenChange={setOpenAmcPopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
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
                                    <Input placeholder="e.g., Quarterly Site Check" {...field} />
                                </FormControl>
                            )}
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    {amcType === 'ADMCC' && (
                        <FormField
                            control={form.control}
                            name="mccId"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Entity No</FormLabel>
                                <Popover open={openMccIdPopover} onOpenChange={setOpenMccIdPopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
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
                     <div className="md:col-span-3">
                         <FormField
                            control={form.control}
                            name="inspectorUids"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Site attended by</FormLabel>
                                <FormControl>
                                    <MultiSelect
                                        options={staffOptions}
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
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                                {inspectionStatuses.map(s => (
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

          {inspection.items.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Inspection Checklist</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {sortedCategories.map((category) => (
                  <div key={category}>
                    <h3 className="font-semibold text-lg mb-2">{category}</h3>
                    <div className="border rounded-md">
                      <Table>
                        <TableBody>
                          {groupedItems[category]?.map((field) => (
                            <TableRow key={field.id}>
                              <TableCell className="font-medium w-1/3">{field.item}</TableCell>
                              <TableCell>
                                <FormField
                                  control={form.control}
                                  name={`items.${field.originalIndex}.status`}
                                  render={({ field: selectField }) => (
                                    <Select onValueChange={selectField.onChange} value={selectField.value}>
                                      <FormControl>
                                        <SelectTrigger>
                                          <SelectValue />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        {statuses.map((s) => (
                                          <SelectItem key={s} value={s}>
                                            {s}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  )}
                                />
                              </TableCell>
                              <TableCell>
                                <FormField
                                  control={form.control}
                                  name={`items.${field.originalIndex}.comment`}
                                  render={({ field: inputField }) => (
                                    <Input
                                      {...inputField}
                                      value={inputField.value ?? ''}
                                      placeholder="Add a comment..."
                                    />
                                  )}
                                />
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-6 text-center text-muted-foreground">
                No inspection checklist items found for this report type.
              </CardContent>
            </Card>
          )}
          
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
                                <Textarea {...field} value={field.value ?? ''} rows={5} placeholder="Provide a summary of the visit and any recommendations..." />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </CardContent>
                <CardFooter className="justify-end">
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                    </Button>
                </CardFooter>
            </Card>

        </form>
      </Form>
    </>
  );
}
