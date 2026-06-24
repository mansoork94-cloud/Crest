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
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Loader2, Search, UserCheck, Shield, LifeBuoy, PlusCircle, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import type { EnquiryStatus, EnquiryPriority, UserProfile, SalesCompany } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMemo, useState } from 'react';
import { Separator } from '@/components/ui/separator';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import AddSalesCompanyDialog from '@/components/sales-companies/add-sales-company-dialog';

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

export default function NewEnquiryPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile } = useAuth();

  const [openProspectPopover, setOpenProspectPopover] = useState(false);
  const [showAddLeadDialog, setShowAddLeadDialog] = useState(false);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const salesCompaniesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'salesCompanies') : null), [firestore]);
  const { data: leads, isLoading: isLeadsLoading } = useCollection<SalesCompany>(salesCompaniesCollection);

  const salesUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(u => u.role === 'sales' && u.status === 'active');
  }, [allUsers]);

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

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof enquirySchema>) {
    if (!firestore || !profile) return;

    const assignedUser = salesUsers.find(u => u.uid === values.assignedToUid);
    
    const newEnquiry = {
      ...values,
      assignedToName: assignedUser ? (assignedUser.displayName || assignedUser.email) : null,
      createdAt: new Date().toISOString(),
      createdByUid: profile.uid,
      createdByName: profile.displayName || profile.email,
    };

    try {
        await addDocumentNonBlocking(collection(firestore, 'enquiries'), newEnquiry);
        toast({ title: 'Enquiry Recorded', description: 'The discovery intake has been successfully saved.' });
        form.reset();
        router.push('/enquiry');
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
        <Button variant="ghost" asChild>
            <Link href="/enquiry">
                <ArrowLeft className="mr-2 h-4 w-4" /> Back to Enquiry Hub
            </Link>
        </Button>

        <Card>
            <CardHeader>
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center text-primary">
                        <Search className="h-6 w-6" />
                    </div>
                    <div>
                        <CardTitle className="font-headline text-2xl font-black uppercase tracking-tight">Discovery Intake</CardTitle>
                        <CardDescription>Record new client interests and service enquiries.</CardDescription>
                    </div>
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
                                                          form.setValue("prospectName", lead.clientName);
                                                          form.setValue("companyName", lead.name);
                                                          form.setValue("email", lead.email || '');
                                                          form.setValue("phone", lead.phone || '');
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
                                        <FormLabel>Initial Status</FormLabel>
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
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
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger className="h-10">
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {priorities.map(p => (
                                                    <SelectItem key={p} value={p}>{p}</SelectItem>
                                                ))}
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
                        </div>

                        <Separator />

                        <div className="flex justify-end gap-4 pt-4">
                            <Button variant="outline" asChild disabled={form.formState.isSubmitting}>
                                <Link href="/enquiry">Cancel</Link>
                            </Button>
                            <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Record Enquiry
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
