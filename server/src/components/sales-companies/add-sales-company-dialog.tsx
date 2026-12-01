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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogDescription,
} from '@/components/ui/dialog';
import { useFirestore, addDocumentNonBlocking, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useEffect, useState, useMemo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Check, ChevronsUpDown, PlusCircle, Edit, Loader2, Building, UserCheck, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SalesCompany } from '@/lib/types';
import { Separator } from '@/components/ui/separator';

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

interface AddSalesCompanyDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export default function AddSalesCompanyDialog({ open, onOpenChange }: AddSalesCompanyDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [openSectorPopover, setOpenSectorPopover] = useState(false);
  const [openCompanyNamePopover, setOpenCompanyNamePopover] = useState(false);
  const [companySearch, setCompanySearch] = useState('');
  const [customCompanyNames, setCustomCompanyNames] = useState<string[]>([]);
  const [showAddNameDialog, setShowAddNameDialog] = useState(false);
  const [newName, setNewName] = useState('');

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
    if (!open) {
      form.reset();
    }
  }, [open, form]);

  async function onSubmit(values: z.infer<typeof salesCompanySchema>) {
    if (!firestore) return;
    try {
      const colRef = collection(firestore, 'salesCompanies');
      await addDocumentNonBlocking(colRef, {
        ...values,
        createdAt: new Date().toISOString()
      });

      toast({ title: 'Company Added', description: `${values.name} has been added to the sales database.` });
      onOpenChange(false);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error?.message || 'Failed to add company.' });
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

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl">Add Sales Company</DialogTitle>
            <DialogDescription>Register a new organization for lead tracking.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 py-4">
                {/* Organization Details */}
                <div className="space-y-6">
                    <div className="flex items-center gap-2 text-primary">
                        <Building className="h-5 w-5" />
                        <h3 className="font-bold uppercase tracking-widest text-xs">Organization</h3>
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
                                                    className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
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
                                            <Button type="button" variant="outline" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}>
                                                {field.value || "Select sector"}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                        <Command>
                                            <CommandList>
                                                <CommandGroup>
                                                    {sectors.map((s) => (
                                                        <CommandItem key={s} value={s} onSelect={() => { form.setValue("sector", s as any); setOpenSectorPopover(false); }}>
                                                            <Check className={cn("mr-2 h-4 w-4", s === field.value ? "opacity-100" : "opacity-0")} />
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
                            name="email"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Email (Optional)</FormLabel>
                                <FormControl><Input placeholder="contact@company.com" {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </div>
                </div>

                <Separator />

                {/* Primary Contact */}
                <div className="space-y-6">
                    <div className="flex items-center gap-2 text-primary">
                        <UserCheck className="h-5 w-5" />
                        <h3 className="font-bold uppercase tracking-widest text-xs">Primary Contact</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="primaryContactName"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Name</FormLabel>
                                <FormControl><Input placeholder="Enter full name" {...field} /></FormControl>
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
                                <FormControl><Input placeholder="e.g. IT Director" {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </div>
                </div>

                <div className="pt-2">
                    <FormField
                        control={form.control}
                        name="notes"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Quick Discovery Notes</FormLabel>
                            <FormControl><Textarea {...field} rows={3} /></FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </div>

                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="outline" disabled={form.formState.isSubmitting}>Cancel</Button>
                    </DialogClose>
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Add Company
                    </Button>
                </DialogFooter>
              </form>
          </Form>
        </DialogContent>
      </Dialog>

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
    </>
  );
}
