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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2, PhoneForwarded, Calendar, UserCheck, Search, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import type { FollowUpType, UserProfile, SalesCompany, Enquiry } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMemo, useState, useEffect } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';

const followUpSchema = z.object({
  title: z.string().min(3, { message: 'Title must be at least 3 characters.' }),
  type: z.enum(['Call', 'Email', 'WhatsApp', 'Meeting', 'Visit', 'Other']),
  date: z.string().min(1, { message: 'Date and time are required.' }),
  leadId: z.string().optional(),
  enquiryId: z.string().optional(),
  assignedToUid: z.string().min(1, { message: 'Assignee is required.' }),
  notes: z.string().optional(),
});

const types: FollowUpType[] = ['Call', 'Email', 'WhatsApp', 'Meeting', 'Visit', 'Other'];

export default function NewFollowUpPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { profile } = useAuth();

  const [openLeadPopover, setOpenLeadPopover] = useState(false);
  const [openEnquiryPopover, setOpenEnquiryPopover] = useState(false);

  // Pre-fill from URL if coming from a specific record
  const initialLeadId = searchParams.get('leadId');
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
      date: new Date().toISOString().slice(0, 16),
      leadId: initialLeadId || '',
      enquiryId: initialEnquiryId || '',
      assignedToUid: profile?.role === 'sales' ? profile.uid : '',
      notes: '',
    },
  });

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof followUpSchema>) {
    if (!firestore || !profile) return;

    const assignedUser = salesUsers.find(u => u.uid === values.assignedToUid);
    const selectedLead = leads?.find(l => l.id === values.leadId);
    const selectedEnquiry = enquiries?.find(e => e.id === values.enquiryId);
    
    const newFollowUp = {
      ...values,
      leadName: selectedLead?.clientName || null,
      enquiryTitle: selectedEnquiry?.title || null,
      assignedToName: assignedUser ? (assignedUser.displayName || assignedUser.email) : 'Unassigned',
      status: 'Pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdByUid: profile.uid,
    };

    try {
        await addDocumentNonBlocking(collection(firestore, 'follow-ups'), newFollowUp);
        toast({ title: 'Follow up Scheduled', description: 'The task has been added to your queue.' });
        form.reset();
        router.push('/follow-up');
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  }

  const isLoading = isUsersLoading || isLeadsLoading || isEnquiriesLoading;

  if (isLoading) {
    return <div className="max-w-4xl mx-auto p-12"><Skeleton className="h-96 w-full" /></div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
        <Button variant="ghost" asChild>
            <Link href="/follow-up">
                <ArrowLeft className="mr-2 h-4 w-4" /> Back to Queue
            </Link>
        </Button>

        <Card>
            <CardHeader>
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center text-primary">
                        <PhoneForwarded className="h-6 w-6" />
                    </div>
                    <div>
                        <CardTitle className="font-headline text-2xl font-black uppercase tracking-tight">Schedule Follow up</CardTitle>
                        <CardDescription>Plan a recurring or one-time action for a lead or enquiry.</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Task Title</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g. Call regarding quotation" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="type"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Activity Type</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger className="h-10">
                                                <SelectValue />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {types.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <FormField
                                control={form.control}
                                name="date"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Scheduled Date & Time</FormLabel>
                                    <FormControl>
                                        <Input type="datetime-local" {...field} className="h-10" />
                                    </FormControl>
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
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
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

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <FormField
                                control={form.control}
                                name="leadId"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Link to Lead (Optional)</FormLabel>
                                    <Popover open={openLeadPopover} onOpenChange={setOpenLeadPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value ? leads?.find(l => l.id === field.value)?.clientName : "Select lead..."}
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
                                                                    form.setValue("leadId", lead.id === field.value ? "" : lead.id);
                                                                    setOpenLeadPopover(false);
                                                                }}
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", field.value === lead.id ? "opacity-100" : "opacity-0")} />
                                                                {lead.clientName}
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
                                name="enquiryId"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Link to Enquiry (Optional)</FormLabel>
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
                                                <CommandInput placeholder="Search enquiries..." />
                                                <CommandList>
                                                    <CommandEmpty>No enquiry found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {enquiries?.map((enquiry) => (
                                                            <CommandItem
                                                                key={enquiry.id}
                                                                value={enquiry.title}
                                                                onSelect={() => {
                                                                    form.setValue("enquiryId", enquiry.id === field.value ? "" : enquiry.id);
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
                        </div>

                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Activity Notes</FormLabel>
                                <FormControl>
                                    <Textarea placeholder="Context, goals, or preparation notes..." {...field} rows={6} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />

                        <div className="flex justify-end gap-4 pt-4">
                            <Button variant="outline" asChild disabled={form.formState.isSubmitting}>
                                <Link href="/follow-up">Cancel</Link>
                            </Button>
                            <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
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
