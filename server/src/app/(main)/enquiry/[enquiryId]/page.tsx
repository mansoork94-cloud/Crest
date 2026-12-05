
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
import { ArrowLeft, Loader2, Search, UserCheck, Shield, LifeBuoy, PlusCircle, Check, ChevronsUpDown, Calendar, Activity, AlertCircle } from 'lucide-react';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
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
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
            </div>
            <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100">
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
          <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
              <PageHeroBanner
                  title="Enquiry Not Found"
                  subtitle="The requested enquiry record could not be located."
                  icon={<Search className="h-5 w-5" />}
                  actions={
                      <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.back()}
                          className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                      >
                          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                          Back
                      </Button>
                  }
              />
              <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-12 text-center">
                  <p className="text-xs text-gray-500">Enquiry record not found.</p>
              </Card>
          </div>
      )
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
            title={enquiry.title || 'Enquiry Details'}
            subtitle={`Prospect: ${enquiry.prospectName}${enquiry.companyName ? ` (${enquiry.companyName})` : ''}`}
            badge={enquiry.status}
            icon={<Search className="h-5 w-5" />}
            actions={
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.back()}
                    className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                >
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                    Back
                </Button>
            }
        />

        <MatrixKpiGrid>
            <MatrixKpiCard
                label="Enquiry Status"
                value={enquiry.status}
                icon={<Activity className="h-4.5 w-4.5" />}
                valueClassName="text-[#2e5b3e]"
            />
            <MatrixKpiCard
                label="Priority"
                value={enquiry.priority}
                icon={<AlertCircle className="h-4.5 w-4.5" />}
                iconBgClassName="bg-amber-50 text-amber-600"
            />
            <MatrixKpiCard
                label="Assigned To"
                value={enquiry.assignedToName || 'Unassigned'}
                icon={<UserCheck className="h-4.5 w-4.5" />}
                iconBgClassName="bg-blue-50 text-blue-600"
            />
            <MatrixKpiCard
                label="Registered Date"
                value={enquiry.createdAt ? format(new Date(enquiry.createdAt), 'MMM dd, yyyy') : 'N/A'}
                icon={<Calendar className="h-4.5 w-4.5" />}
                iconBgClassName="bg-indigo-50 text-indigo-600"
            />
        </MatrixKpiGrid>

        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
                <div className="flex justify-between items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5">
                        <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                            <Search className="h-4 w-4" />
                        </div>
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">Edit Enquiry Specifications</CardTitle>
                            <CardDescription className="text-xs text-gray-500">Update discovery details and internal routing for this enquiry.</CardDescription>
                        </div>
                    </div>
                    {enquiry.createdAt && (
                        <div className="text-right text-[10px] text-gray-500 uppercase font-bold tracking-wider flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-full border border-gray-200">
                            <Calendar className="h-3 w-3 text-[#52ab76]" />
                            Registered: {format(new Date(enquiry.createdAt), 'MMM dd, yyyy')}
                        </div>
                    )}
                </div>
            </CardHeader>
            <CardContent className="p-5 sm:p-6">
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

                        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                            <Button variant="outline" size="sm" type="button" onClick={() => router.back()} disabled={isSaving} className="h-9 rounded-lg text-xs font-semibold border-gray-200">
                                Cancel
                            </Button>
                            <Button type="submit" disabled={isSaving || !form.formState.isDirty} className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs">
                                {isSaving && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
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
