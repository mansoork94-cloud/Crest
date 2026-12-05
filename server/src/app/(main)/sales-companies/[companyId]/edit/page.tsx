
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
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { ArrowLeft, Check, ChevronsUpDown, Loader2, Building, UserCheck, Users, PlusCircle } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useEffect, useState, useMemo } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { Skeleton } from '@/components/ui/skeleton';
import type { SalesCompany } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';

const salesCompanySchema = z.object({
  clientName: z.string().min(2, { message: 'Client name must be at least 2 characters.' }),
  name: z.string().min(2, { message: 'Company name must be at least 2 characters.' }),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional(),
  address: z.string().optional(),
  website: z.string().url().optional().or(z.literal('')),
  sector: z.enum(['Education', 'Hospitality', 'Government', 'Residential'], { required_error: 'Please select a sector.' }),
  primaryContactName: z.string().optional(),
  primaryContactDesignation: z.string().optional(),
  primaryContactPhone: z.string().optional(),
  primaryContactEmail: z.string().email().optional().or(z.literal('')),
  secondaryContactName: z.string().optional(),
  secondaryContactDesignation: z.string().optional(),
  secondaryContactPhone: z.string().optional(),
  secondaryContactEmail: z.string().email().optional().or(z.literal('')),
  notes: z.string().optional(),
});

const sectors = ['Education', 'Hospitality', 'Government', 'Residential'];

export default function EditSalesCompanyPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ companyId: string }>();
  const { companyId } = params;
  const { toast } = useToast();
  const [openSectorPopover, setOpenSectorPopover] = useState(false);
  const [openCompanyNamePopover, setOpenCompanyNamePopover] = useState(false);
  const [companySearch, setCompanySearch] = useState('');
  const [customCompanyNames, setCustomCompanyNames] = useState<string[]>([]);
  const [showAddNameDialog, setShowAddNameDialog] = useState(false);
  const [newName, setNewName] = useState('');

  const companyRef = useMemoFirebase(() => (firestore ? doc(firestore, 'salesCompanies', companyId) : null), [firestore, companyId]);
  const { data: company, isLoading } = useDoc<SalesCompany>(companyRef);

  const companiesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'salesCompanies') : null), [firestore]);
  const { data: companies } = useCollection<SalesCompany>(companiesCollection);

  const existingCompanyNames = useMemo(() => {
    const dbNames = companies ? companies.map(c => c.name).filter(Boolean) : [];
    return [...new Set([...dbNames, ...customCompanyNames])].sort();
  }, [companies, customCompanyNames]);

  const form = useForm<z.infer<typeof salesCompanySchema>>({
    resolver: zodResolver(salesCompanySchema),
    defaultValues: {
      clientName: '',
      name: '',
      email: '',
      phone: '',
      address: '',
      website: '',
      primaryContactName: '',
      primaryContactDesignation: '',
      primaryContactPhone: '',
      primaryContactEmail: '',
      secondaryContactName: '',
      secondaryContactDesignation: '',
      secondaryContactPhone: '',
      secondaryContactEmail: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (company) {
      form.reset({
        clientName: company.clientName || '',
        name: company.name,
        email: company.email || '',
        phone: company.phone || '',
        address: company.address || '',
        website: company.website || '',
        sector: company.sector as any || undefined,
        primaryContactName: company.primaryContactName || '',
        primaryContactDesignation: company.primaryContactDesignation || '',
        primaryContactPhone: company.primaryContactPhone || '',
        primaryContactEmail: company.primaryContactEmail || '',
        secondaryContactName: company.secondaryContactName || '',
        secondaryContactDesignation: company.secondaryContactDesignation || '',
        secondaryContactPhone: company.secondaryContactPhone || '',
        secondaryContactEmail: company.secondaryContactEmail || '',
        notes: company.notes || '',
      });
    }
  }, [company, form]);

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof salesCompanySchema>) {
    if (!firestore || !companyRef) return;

    try {
      await updateDocumentNonBlocking(companyRef, values);
      toast({ title: 'Record Updated', description: 'Company details have been saved.' });
      form.reset(values);
      router.push('/sales-companies');
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error?.message || 'Failed to update company.' });
    }
  }

  const applyCompanyName = (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed) return;
    setCustomCompanyNames(prev => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    form.setValue('name', trimmed, { shouldDirty: true, shouldValidate: true });
  };

  const handleAddNewName = () => {
    if (newName.trim()) {
      applyCompanyName(newName);
      setShowAddNameDialog(false);
      setNewName('');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (!company) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Company Not Found"
          subtitle="Company record could not be located."
          icon={<Building className="h-5 w-5" />}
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
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-8 text-center">
          <p className="text-xs text-gray-500">Company record not found.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={`Edit Sales Company: ${company.name}`}
        subtitle="Update organization details, sector classification, and discovery information."
        badge={company.sector || 'Sales'}
        icon={<Building className="h-5 w-5" />}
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
              <Building className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-gray-900">Organization &amp; Stakeholder Profile</CardTitle>
              <CardDescription className="text-xs text-gray-500">Update organization details and discovery information.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-5 sm:p-6">
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-10 pt-4">
                        {/* SECTION 1: ORGANIZATION DETAILS */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-2 text-primary">
                                <Building className="h-5 w-5" />
                                <h3 className="font-bold uppercase tracking-widest text-sm">Organization Details</h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="clientName"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Lead Client Name</FormLabel>
                                        <FormControl><Input placeholder="Full name" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="name"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Company Name</FormLabel>
                                        <div className="flex items-center gap-2">
                                            <Popover open={openCompanyNamePopover} onOpenChange={(open) => { setOpenCompanyNamePopover(open); if (!open) setCompanySearch(''); }}>
                                                <PopoverTrigger asChild>
                                                    <FormControl>
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            role="combobox"
                                                            className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                                                        >
                                                            {field.value || "Select organization"}
                                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                        </Button>
                                                    </FormControl>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                    <Command>
                                                        <CommandInput
                                                            placeholder="Search or type company..."
                                                            value={companySearch}
                                                            onValueChange={setCompanySearch}
                                                        />
                                                        <CommandList>
                                                            <CommandEmpty>
                                                                {companySearch.trim() ? (
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="w-full justify-start gap-2 font-normal"
                                                                        onClick={() => {
                                                                            applyCompanyName(companySearch);
                                                                            setCompanySearch('');
                                                                            setOpenCompanyNamePopover(false);
                                                                        }}
                                                                    >
                                                                        <PlusCircle className="h-4 w-4 text-primary" />
                                                                        Add &quot;{companySearch.trim()}&quot;
                                                                    </Button>
                                                                ) : (
                                                                    "No records found."
                                                                )}
                                                            </CommandEmpty>
                                                            <CommandGroup>
                                                                    {existingCompanyNames.map(name => (
                                                                        <CommandItem
                                                                            key={name}
                                                                            value={name}
                                                                            onSelect={() => {
                                                                                form.setValue("name", name, { shouldDirty: true, shouldValidate: true });
                                                                                setCompanySearch('');
                                                                                setOpenCompanyNamePopover(false);
                                                                            }}
                                                                        >
                                                                            <Check className={cn("mr-2 h-4 w-4", name === field.value ? "opacity-100" : "opacity-0")} />
                                                                            {name}
                                                                        </CommandItem>
                                                                    ))}
                                                            </CommandGroup>
                                                        </CommandList>
                                                    </Command>
                                                </PopoverContent>
                                            </Popover>
                                            <Button variant="outline" size="icon" type="button" onClick={() => setShowAddNameDialog(true)}>
                                                <PlusCircle className="h-4 w-4" />
                                            </Button>
                                        </div>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="sector"
                                    render={({ field }) => (
                                    <FormItem className="flex flex-col">
                                        <FormLabel className="mb-1">Sector</FormLabel>
                                        <Popover open={openSectorPopover} onOpenChange={setOpenSectorPopover}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        role="combobox"
                                                        className={cn(
                                                            "w-full justify-between h-10 px-3 font-normal",
                                                            !field.value && "text-muted-foreground"
                                                        )}
                                                    >
                                                        {field.value
                                                            ? sectors.find((s) => s === field.value)
                                                            : "Select sector"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                                <Command>
                                                    <CommandInput placeholder="Search sector..." />
                                                    <CommandList>
                                                        <CommandEmpty>No sector found.</CommandEmpty>
                                                        <CommandGroup>
                                                            {sectors.map((s) => (
                                                                <CommandItem
                                                                    value={s}
                                                                    key={s}
                                                                    onSelect={() => {
                                                                        form.setValue("sector", s as any, { shouldDirty: true })
                                                                        setOpenSectorPopover(false)
                                                                    }}
                                                                >
                                                                    <Check
                                                                        className={cn(
                                                                            "mr-2 h-4 w-4",
                                                                            s === field.value
                                                                                ? "opacity-100"
                                                                                : "opacity-0"
                                                                        )}
                                                                    />
                                                                    {s}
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
                                    name="website"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Website</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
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
                                        <FormLabel>General Email (Optional)</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="phone"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>General Phone (Optional)</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                            <FormField
                                control={form.control}
                                name="address"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Address</FormLabel>
                                    <FormControl><Input {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        <Separator />

                        {/* SECTION 2: PRIMARY CONTACT */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-2 text-primary">
                                <UserCheck className="h-5 w-5" />
                                <h3 className="font-bold uppercase tracking-widest text-sm">Primary Stakeholder</h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="primaryContactName"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Name</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="primaryContactDesignation"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Designation</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="primaryContactEmail"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Direct Email</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="primaryContactPhone"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Direct Phone</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                        </div>

                        <Separator />

                        {/* SECTION 3: SECONDARY CONTACT */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-2 text-muted-foreground">
                                <Users className="h-5 w-5" />
                                <h3 className="font-bold uppercase tracking-widest text-sm">Secondary Contact</h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="secondaryContactName"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Name</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="secondaryContactDesignation"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Designation</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="secondaryContactEmail"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Direct Email</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="secondaryContactPhone"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Direct Phone</FormLabel>
                                        <FormControl><Input {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                        </div>

                        <Separator />

                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Discovery & Intelligence Notes</FormLabel>
                                <FormControl><Textarea {...field} rows={6} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                            <Button type="button" variant="outline" size="sm" onClick={() => router.back()} className="h-9 rounded-lg text-xs font-semibold border-gray-200">
                                Cancel
                            </Button>
                            <Button type="submit" disabled={form.formState.isSubmitting} className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs">
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                                Save Changes
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>

        <Dialog open={showAddNameDialog} onOpenChange={setShowAddNameDialog}>
            <DialogContent>
                <DialogHeader><DialogTitle>New Organization Name</DialogTitle></DialogHeader>
                <Input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddNewName();
                        }
                    }}
                    placeholder="Company Name"
                    autoFocus
                />
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => {setShowAddNameDialog(false); setNewName('');}}>Cancel</Button>
                    <Button type="button" onClick={handleAddNewName} disabled={!newName.trim()}>Add</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </div>
  );
}
