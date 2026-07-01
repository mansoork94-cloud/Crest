
'use client';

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
import { useFirestore, updateDocumentNonBlocking, useAuth, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2, Search, UserCheck, Shield, LifeBuoy, PlusCircle, Check, ChevronsUpDown, Calendar } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import type { Enquiry, EnquiryStatus, EnquiryPriority, UserProfile, SalesCompany } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMemo, useState, useEffect } from 'react';
import { Separator } from '@/components/ui/separator';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import AddSalesCompanyDialog from '@/components/sales-companies/add-sales-company-dialog';
import { format } from 'date-fns';

const enquirySchema = z.object({
  title: z.string().min(5, { message: 'Title must be at least 5 characters.' }),
  description: z.string().optional(),
  prospectName: z.string().min(2, { message: 'Prospect name is required.' }),
  companyName: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional(),
  assignedToUid: z.string().optional(),
  status: z.enum(['New', 'In Progress', 'Qualified', 'Lost']),
  priority: z.enum(['Low', 'Medium', 'High', 'Urgent']),
  notes: z.string().optional(),
});

const statuses: EnquiryStatus[] = ['New', 'In Progress', 'Qualified', 'Lost'];
const priorities: EnquiryPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

export default function EditEnquiryPage() {
  const params = useParams<{ enquiryId: string }>();
  const { enquiryId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile } = useAuth();

  const [openProspectPopover, setOpenProspectPopover] = useState(false);
  const [showAddLeadDialog, setShowAddLeadDialog] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const enquiryRef = useMemoFirebase(() => (firestore ? doc(firestore, 'enquiries', enquiryId) : null), [firestore, enquiryId]);
  const { data: enquiry, isLoading: isEnquiryLoading } = useDoc<Enquiry>(enquiryRef);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const salesUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(u => u.role === 'sales' && u.status === 'active');
  }, [allUsers]);

  const salesCompaniesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'salesCompanies') : null), [firestore]);
  const { data: leads, isLoading: isLeadsLoading } = useCollection<SalesCompany>(salesCompaniesCollection);

  const form = useForm<z.infer<typeof enquirySchema>>({
    resolver: zodResolver(enquirySchema),
    defaultValues: {
      title: '',
      description: '',
      prospectName: '',
      companyName: '',
      email: '',
      phone: '',
      status: 'New',
      priority: 'Medium',
      notes: '',
    },
  });

  useEffect(() => {
    if (enquiry) {
      form.reset({
        title: enquiry.title,
        description: enquiry.description || '',
        prospectName: enquiry.prospectName,
        companyName: enquiry.companyName || '',
        email: enquiry.email || '',
        phone: enquiry.phone || '',
        assignedToUid: enquiry.assignedToUid || undefined,
        status: enquiry.status,
        priority: enquiry.priority,
        notes: enquiry.notes || '',
      });
    }
  }, [enquiry, form]);

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof enquirySchema>) {
    if (!firestore || !enquiryRef || !profile) return;

    setIsSaving(true);
    const assignedUser = salesUsers.find(u => u.uid === values.assignedToUid);
    
    const updatedEnquiry = {
      ...values,
      assignedToName: assignedUser ? (assignedUser.displayName || assignedUser.email) : null,
      updatedAt: new Date().toISOString(),
      updatedByUid: profile.uid,
      updatedByName: profile.displayName || profile.email,
    };

    try {
        await new Promise(resolve => setTimeout(resolve, 800));
        updateDocumentNonBlocking(enquiryRef, updatedEnquiry);
        toast({ title: 'Enquiry Updated', description: 'Changes have been successfully saved.' });
        form.reset(values);
        router.push('/enquiry');
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
        setIsSaving(false);
    }
  }

  const isLoading = isEnquiryLoading || isUsersLoading || isLeadsLoading;

  if (isLoading) {
    return (
        <div className="max-w-4xl mx-auto space-y-6 pb-12">
            <Button variant="ghost" onClick={() => router.back()}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Back
            </Button>
            <Card>
                <CardHeader>
                    <Skeleton className="h-8 w-64" />
                    <Skeleton className="h-4 w-96 mt-2" />
                </CardHeader>
                <CardContent className="space-y-8 pt-6">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-32 w-full" />
                    <div className="grid grid-cols-2 gap-4">
                        <Skeleton className="h-12 w-full" />
                        <Skeleton className="h-12 w-full" />
                    </div>
                </CardContent>
            </Card>
        </div>
    );
  }

  if (!enquiry) {
      return (
          <div className="max-w-4xl mx-auto p-12 text-center">
              <p className="text-muted-foreground">Enquiry record not found.</p>
              <Button onClick={() => router.back()} variant="link" className="mt-4">
                  Back
              </Button>
          </div>
      )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
        <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>

        <Card>
            <CardHeader>
                <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center text-primary">
                            <Search className="h-6 w-6" />
                        </div>
                        <div>
                            <CardTitle className="font-headline text-2xl font-black uppercase tracking-tight">Edit Enquiry</CardTitle>
                            <CardDescription>Update discovery details for this enquiry.</CardDescription>
                        </div>
                    </div>
                    {enquiry.createdAt && (
                        <div className="text-right text-[10px] text-muted-foreground uppercase font-black tracking-widest flex items-center gap-2 bg-muted/50 px-3 py-1.5 rounded-full border">
                            <Calendar className="h-3 w-3" />
                            Registered: {format(new Date(enquiry.createdAt), 'MMM dd, yyyy')}
                        </div>
                    )}
                </div>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 pt-4">
                        {/* Section 1: Core Topic */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-2 text-primary border-b pb-1">
                                <LifeBuoy className="h-4 w-4" />
                                <h3 className="text-[10px] font-black uppercase tracking-widest">Enquiry Core</h3>
                            </div>
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Topic Summary</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g. CCTV Upgrade for Warehouse" {...field} className="h-10" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="description"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Intake Description (Optional)</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Specific details or requirements shared by the prospect..." {...field} rows={4} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        {/* Section 2: Prospect Information */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-2 text-primary border-b pb-1">
                                <UserCheck className="h-4 w-4" />
                                <h3 className="text-[10px] font-black uppercase tracking-widest">Prospect Context</h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="prospectName"
                                    render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel>Prospect Name</FormLabel>
                                        <div className="flex items-center gap-2">
                                          <Popover open={openProspectPopover} onOpenChange={setOpenProspectPopover}>
                                            <PopoverTrigger asChild>
                                              <FormControl>
                                                <Button
                                                  variant="outline"
                                                  role="combobox"
                                                  className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                                                >
                                                  {field.value || "Select lead..."}
                                                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                              </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                              <Command>
                                                <CommandInput placeholder="Search leads..." />
                                                <CommandList>
                                                  <CommandEmpty>No lead found.</CommandEmpty>
                                                  <CommandGroup>
                                                    {leads?.map((lead) => (
                                                      <CommandItem
                                                        key={lead.id}
                                                        value={lead.clientName}
                                                        onSelect={() => {
                                                          form.setValue("prospectName", lead.clientName, { shouldDirty: true });
                                                          form.setValue("companyName", lead.name, { shouldDirty: true });
                                                          form.setValue("email", lead.email || '', { shouldDirty: true });
                                                          form.setValue("phone", lead.phone || '', { shouldDirty: true });
                                                          setOpenProspectPopover(false);
                                                        }}
                                                      >
                                                        <Check className={cn("mr-2 h-4 w-4", field.value === lead.clientName ? "opacity-100" : "opacity-0")} />
                                                        {lead.clientName} ({lead.name})
                                                      </CommandItem>
                                                    ))}
                                                  </CommandGroup>
                                                </CommandList>
                                              </Command>
                                            </PopoverContent>
                                          </Popover>
                                          <Button variant="outline" size="icon" type="button" onClick={() => setShowAddLeadDialog(true)} className="h-10 w-10 shrink-0">
                                            <PlusCircle className="h-4 w-4" />
                                          </Button>
                                        </div>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="companyName"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Company (Optional)</FormLabel>
                                        <FormControl><Input placeholder="Organization name" {...field} value={field.value ?? ''} readOnly className="bg-muted" /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="email"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Contact Email</FormLabel>
                                        <FormControl><Input type="email" placeholder="name@email.com" {...field} value={field.value ?? ''} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="phone"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Contact Phone</FormLabel>
                                        <FormControl><Input placeholder="+971..." {...field} value={field.value ?? ''} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                        </div>

                        {/* Section 3: Dispatch & Priority */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-2 text-primary border-b pb-1">
                                <Shield className="h-4 w-4" />
                                <h3 className="text-[10px] font-black uppercase tracking-widest">Internal Routing</h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <FormField
                                    control={form.control}
                                    name="status"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Enquiry Status</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger className="h-10">
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {statuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="priority"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Discovery Priority</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger className="h-10">
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="assignedToUid"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Assign To (Sales Team Only)</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger className="h-10">
                                                    <SelectValue placeholder="Select sales staff..." />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {salesUsers.map(u => (
                                                    <SelectItem key={u.uid} value={u.uid}>{u.displayName || u.email}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                        </div>

                        <Separator />

                        <div className="space-y-4">
                            <FormField
                                control={form.control}
                                name="notes"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Discovery Notes & Intel</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Internal notes about this enquiry..." {...field} value={field.value ?? ''} rows={4} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        <div className="flex justify-end gap-4 pt-4">
                            <Button variant="outline" type="button" onClick={() => router.back()} disabled={isSaving}>
                                Cancel
                            </Button>
                            <Button type="submit" size="lg" disabled={isSaving || !form.formState.isDirty}>
                                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {isSaving ? 'Saving...' : 'Save Changes'}
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
        <AddSalesCompanyDialog 
            open={showAddLeadDialog} 
            onOpenChange={setShowAddLeadDialog} 
        />
    </div>
  );
}
