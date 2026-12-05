'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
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
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2, PhoneForwarded, Check, ChevronsUpDown, User, Building } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import type { FollowUpType, UserProfile, SalesCompany, Enquiry, FollowUpResponse, FollowUpStatus } from '@/lib/types';
import { useMemo, useState, Suspense } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';

const followUpSchema = z.object({
  title: z.string().min(3, { message: 'Enquiry must be selected.' }),
  type: z.enum(['Call', 'Email', 'WhatsApp', 'Meeting', 'Visit', 'Other']),
  clientResponse: z.enum(['Positive', 'Negative', 'Neither']).optional(),
  leadId: z.string().optional(),
  enquiryId: z.string().min(1, { message: 'Enquiry selection is required.' }),
  assignedToUid: z.string().min(1, { message: 'Follow up assignee is required.' }),
  status: z.enum(['In Progress', 'Awarded', 'Cancelled']),
  notes: z.string().min(5, { message: 'Activity notes are required (min 5 chars).' }),
});

const types: FollowUpType[] = ['Call', 'Email', 'WhatsApp', 'Meeting', 'Visit', 'Other'];
const responses: FollowUpResponse[] = ['Positive', 'Negative', 'Neither'];
const statuses: FollowUpStatus[] = ['In Progress', 'Awarded', 'Cancelled'];

const statusOptions = statuses.map(s => ({ value: s, label: s }));

function FollowUpNewContent() {
  const firestore = useFirestore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { profile } = useAuth();

  const [openEnquiryPopover, setOpenEnquiryPopover] = useState(false);
  const [openTypePopover, setOpenTypePopover] = useState(false);
  const [openResponsePopover, setOpenResponsePopover] = useState(false);
  const [openAssigneePopover, setOpenAssigneePopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);

  const initialEnquiryId = searchParams.get('enquiryId');

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const leadsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'salesCompanies') : null), [firestore]);
  const { data: leads, isLoading: isLeadsLoading } = useCollection<SalesCompany>(leadsCollection);

  const enquiriesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'enquiries') : null), [firestore]);
  const { data: enquiries, isLoading: isEnquiriesLoading } = useCollection<Enquiry>(enquiriesCollection);

  const salesUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(u => u.role === 'sales' && u.status === 'active');
  }, [allUsers]);

  const form = useForm<z.infer<typeof followUpSchema>>({
    resolver: zodResolver(followUpSchema),
    defaultValues: {
      title: '',
      type: 'Call',
      clientResponse: 'Neither',
      leadId: '',
      enquiryId: initialEnquiryId || '',
      assignedToUid: profile?.role === 'sales' ? profile.uid : '',
      status: 'In Progress',
      notes: '',
    },
  });

  const watchedEnquiryId = form.watch('enquiryId');
  
  const currentEnquiryInfo = useMemo(() => {
    if (!watchedEnquiryId || !enquiries) return null;
    return enquiries.find(e => e.id === watchedEnquiryId);
  }, [watchedEnquiryId, enquiries]);

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof followUpSchema>) {
    if (!firestore || !profile) return;

    const assignedUser = salesUsers.find(u => u.uid === values.assignedToUid);
    const selectedEnquiry = enquiries?.find(e => e.id === values.enquiryId);
    
    const lead = leads?.find(l => l.clientName === selectedEnquiry?.prospectName);

    const newFollowUp = {
      ...values,
      leadId: lead?.id || values.leadId || null,
      leadName: selectedEnquiry?.prospectName || null,
      companyName: selectedEnquiry?.companyName || lead?.name || null,
      enquiryTitle: selectedEnquiry?.title || null,
      assignedToName: assignedUser ? (assignedUser.displayName || assignedUser.email) : 'Unassigned',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdByUid: profile.uid,
    };

    addDocumentNonBlocking(collection(firestore, 'follow-ups'), newFollowUp);
    toast({ title: 'Activity Scheduled' });
    router.push('/follow-up');
  }

  const isLoading = isUsersLoading || isLeadsLoading || isEnquiriesLoading;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
            title="Schedule Follow Up"
            subtitle="Plan a new follow-up action and track client response for an active enquiry."
            badge="New Follow-Up"
            icon={<PhoneForwarded className="h-5 w-5" />}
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

        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
                <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                        <PhoneForwarded className="h-4 w-4" />
                    </div>
                    <div>
                        <CardTitle className="text-base font-bold text-gray-900">Activity Details</CardTitle>
                        <CardDescription className="text-xs text-gray-500">Plan a new action for an active enquiry.</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-5 sm:p-6">
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <FormField
                                control={form.control}
                                name="enquiryId"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Enquiry</FormLabel>
                                    <Popover open={openEnquiryPopover} onOpenChange={setOpenEnquiryPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value ? enquiries?.find(e => e.id === field.value)?.title : "Select enquiry..."}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search..." />
                                                <CommandList>
                                                    <CommandEmpty>No records.</CommandEmpty>
                                                    <CommandGroup>
                                                        {enquiries?.map((enquiry) => (
                                                            <CommandItem
                                                                key={enquiry.id}
                                                                onSelect={() => {
                                                                    form.setValue("enquiryId", enquiry.id, { shouldDirty: true });
                                                                    form.setValue("title", enquiry.title, { shouldDirty: true });
                                                                    setOpenEnquiryPopover(false);
                                                                }}
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", field.value === enquiry.id ? "opacity-100" : "opacity-0")} />
                                                                {enquiry.title}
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
                                name="type"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Type</FormLabel>
                                    <Popover open={openTypePopover} onOpenChange={setOpenTypePopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}>
                                                    {field.value || "Select type..."}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {types.map((type) => (
                                                            <CommandItem key={type} onSelect={(val) => { form.setValue("type", val as any, { shouldDirty: true }); setOpenTypePopover(false); }}>
                                                                <Check className={cn("mr-2 h-4 w-4", field.value === type ? "opacity-100" : "opacity-0")} />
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
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-muted/20 p-4 rounded-lg border border-dashed">
                             <div className="space-y-2">
                                <Label className="text-xs font-black uppercase text-muted-foreground flex items-center gap-2">
                                    <User className="h-3 w-3" /> Prospect / Client Name
                                </Label>
                                <Input value={currentEnquiryInfo?.prospectName || '---'} readOnly className="bg-muted h-9 text-sm font-bold border-none" />
                             </div>
                             <div className="space-y-2">
                                <Label className="text-xs font-black uppercase text-muted-foreground flex items-center gap-2">
                                    <Building className="h-3 w-3" /> Company
                                </Label>
                                <Input value={currentEnquiryInfo?.companyName || '---'} readOnly className="bg-muted h-9 text-sm font-bold border-none" />
                             </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <FormField
                                control={form.control}
                                name="assignedToUid"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Assigned To</FormLabel>
                                    <Popover open={openAssigneePopover} onOpenChange={setOpenAssigneePopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}>
                                                    {field.value ? salesUsers.find(u => u.uid === field.value)?.displayName || salesUsers.find(u => u.uid === field.value)?.email : "Select staff..."}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search..." />
                                                <CommandList>
                                                    <CommandEmpty>No results.</CommandEmpty>
                                                    <CommandGroup>
                                                        {salesUsers.map((user) => (
                                                            <CommandItem key={user.uid} onSelect={() => { form.setValue("assignedToUid", user.uid, { shouldDirty: true }); setOpenAssigneePopover(false); }}>
                                                                <Check className={cn("mr-2 h-4 w-4", field.value === user.uid ? "opacity-100" : "opacity-0")} />
                                                                {user.displayName || user.email}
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
                                name="clientResponse"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Client Response</FormLabel>
                                    <Popover open={openResponsePopover} onOpenChange={setOpenResponsePopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}>
                                                    {field.value || "Select response..."}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {responses.map((res) => (
                                                            <CommandItem key={res} onSelect={(val) => { form.setValue("clientResponse", val as any); setOpenResponsePopover(false); }}>
                                                                <Check className={cn("mr-2 h-4 w-4", field.value === res ? "opacity-100" : "opacity-0")} />
                                                                {res}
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
                                name="status"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Status</FormLabel>
                                    <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}>
                                                    {field.value || "Select status..."}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0">
                                            <Command>
                                                <CommandList>
                                                    <CommandGroup>
                                                        {statusOptions.map((opt) => (
                                                            <CommandItem key={opt.value} onSelect={(val) => { form.setValue("status", val as any); setOpenStatusPopover(false); }}>
                                                                <Check className={cn("mr-2 h-4 w-4", field.value === opt.value ? "opacity-100" : "opacity-0")} />
                                                                {opt.label}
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

                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Notes</FormLabel>
                                <FormControl><Textarea placeholder="Interaction summary..." {...field} rows={6} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />

                        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                            <Button variant="outline" size="sm" type="button" onClick={() => router.back()} disabled={form.formState.isSubmitting} className="h-9 rounded-lg text-xs font-semibold border-gray-200">
                                Cancel
                            </Button>
                            <Button type="submit" disabled={form.formState.isSubmitting} className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs">
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                                Schedule Activity
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </div>
  );
}

export default function NewFollowUpPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center">Loading...</div>}>
      <FollowUpNewContent />
    </Suspense>
  );
}
