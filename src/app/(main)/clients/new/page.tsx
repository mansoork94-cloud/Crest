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
import { useFirestore, addDocumentNonBlocking, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { useState, useMemo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { 
  Check, 
  ChevronsUpDown, 
  PlusCircle, 
  ArrowLeft, 
  Edit, 
  Loader2, 
  CheckCircle2, 
  Ban,
  User,
  Mail,
  Phone,
  Building2,
  MapPin,
  Globe,
  ShieldCheck,
  UserCheck,
  Building,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Client } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose
} from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import Link from 'next/link';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Badge } from '@/components/ui/badge';

const clientSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters.' }),
  email: z.string().email({ message: 'Please enter a valid email address.' }).optional().or(z.literal('')),
  companyName: z.string().min(2, { message: 'Company name must be at least 2 characters.' }),
  clientRepresentative: z.string().optional().or(z.literal('')),
  mobileNumber: z.string().min(10, { message: 'Mobile number must be at least 10 digits.' }).optional().or(z.literal('')),
  place: z.string().optional().or(z.literal('')),
  emirates: z.string().optional().or(z.literal('')),
  mapLocation: z.string().url({ message: 'Please enter a valid URL.' }).optional().or(z.literal('')),
  amcType: z.enum(['ADMCC', 'SIRA', 'NONE']).optional(),
  mccId: z.string().optional(),
  status: z.enum(['Open', 'Closed']),
});

const emirates = ["Abu Dhabi", "Dubai", "Sharjah", "Ajman", "Umm Al Quwain", "Ras Al Khaimah", "Fujairah"];

export default function NewClientPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();
  const [openEmiratesPopover, setOpenEmiratesPopover] = useState(false);
  const [openCompanyNamePopover, setOpenCompanyNamePopover] = useState(false);
  const [showAddCompanyDialog, setShowAddCompanyDialog] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [showWarning, setShowWarning] = useState(false);
  const [pendingData, setPendingData] = useState<z.infer<typeof clientSchema> | null>(null);
  const [companyToEdit, setCompanyToEdit] = useState<{oldName: string; newName: string} | null>(null);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients } = useCollection<Client>(clientsCollection);

  const companyNames = useMemo(() => {
    if (!clients) return [];
    return [...new Set(clients.map(c => c.companyName).filter(Boolean))].sort();
  }, [clients]);

  const form = useForm<z.infer<typeof clientSchema>>({
    resolver: zodResolver(clientSchema),
    defaultValues: {
      name: '',
      email: '',
      companyName: '',
      clientRepresentative: '',
      mobileNumber: '',
      place: '',
      emirates: '',
      mapLocation: '',
      amcType: 'NONE',
      mccId: '',
      status: 'Open',
    },
  });

  useLeavePrompt(form.formState.isDirty);

  const amcType = form.watch('amcType');
  const status = form.watch('status');

  const proceedWithSubmit = async (values: z.infer<typeof clientSchema>) => {
    if (!firestore) return;

    const isDuplicate = clients?.some(
      (c) => c.name.toLowerCase() === values.name.toLowerCase()
    );

    if (isDuplicate) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Client',
        description: `A client with the name "${values.name}" already exists.`,
      });
      return;
    }

    const clientsCollectionRef = collection(firestore, 'clients');
    
    const dataToSave = { 
      ...values,
      createdAt: new Date().toISOString()
    };
    if (values.amcType !== 'ADMCC') {
        delete (dataToSave as any).mccId;
    }

    addDocumentNonBlocking(clientsCollectionRef, dataToSave);
    
    toast({
      title: 'Client Added',
      description: `${values.name} has been added to the client list.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/clients');
  };
  
  async function onSubmit(values: z.infer<typeof clientSchema>) {
    if (values.amcType === 'ADMCC' && values.mccId?.trim()) {
        const trimmedId = values.mccId.trim().toLowerCase();
        const isDuplicate = clients?.some(c => 
            c.amcType === 'ADMCC' && 
            c.mccId?.trim().toLowerCase() === trimmedId
        );

        if (isDuplicate) {
            toast({
                variant: 'destructive',
                title: 'Duplicate Entity ID',
                description: `The Entity ID "${values.mccId}" is already assigned to another client.`,
            });
            return;
        }
    }

    const optionalFields: (keyof z.infer<typeof clientSchema>)[] = ['email', 'clientRepresentative', 'mobileNumber', 'place', 'emirates', 'mapLocation'];
    const hasEmptyFields = optionalFields.some(field => !values[field]);

    if (hasEmptyFields) {
        setPendingData(values);
        setShowWarning(true);
    } else {
        await proceedWithSubmit(values);
    }
  }

  const handleAddNewCompany = () => {
    if (newCompanyName.trim()) {
      form.setValue('companyName', newCompanyName.trim());
      setShowAddCompanyDialog(false);
      setNewCompanyName('');
    }
  }

  const handleUpdateCompanyName = async () => {
    if (!firestore || !companyToEdit || !clients) return;
    if (companyToEdit.newName.trim().length < 2) {
        toast({ variant: 'destructive', title: 'Invalid Name' });
        return;
    }
    const batch = writeBatch(firestore);
    clients.filter(c => c.companyName === companyToEdit.oldName).forEach(client => {
        batch.update(doc(firestore, 'clients', client.id), { companyName: companyToEdit.newName.trim() });
    });
    try {
        await batch.commit();
        if (form.getValues('companyName') === companyToEdit.oldName) form.setValue('companyName', companyToEdit.newName.trim());
        setCompanyToEdit(null);
        toast({ title: 'Company Name Updated' });
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
    }
  };

  const isOpen = status === 'Open' || !status;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button 
            variant="outline" 
            size="icon" 
            onClick={() => router.back()} 
            className="h-10 w-10 rounded-xl hover:bg-muted transition-colors shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-headline font-bold tracking-tight">Add New Client</h1>
              <Badge 
                variant={isOpen ? 'default' : 'destructive'} 
                className="gap-1 px-2.5 py-0.5 h-6 uppercase font-black text-[10px] tracking-wider rounded-full shadow-sm"
              >
                {isOpen ? <CheckCircle2 className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                {status || 'Open'}
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Enter client details, organization profile, and classification.
            </p>
          </div>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          {/* Card 1: Primary Contact Information */}
          <Card className="shadow-sm border-border/80 rounded-2xl overflow-hidden">
            <CardHeader className="bg-muted/30 border-b border-border/60 py-4 px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-primary/10 text-primary">
                  <User className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">Client & Contact Profile</CardTitle>
                  <CardDescription className="text-xs">Primary contact details and representative.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-foreground/90">Client Name <span className="text-destructive">*</span></FormLabel>
                      <FormControl>
                        <div className="relative">
                          <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="e.g. Jane Smith" className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-foreground/90">Email Address <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="jane.smith@example.com" className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="mobileNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-foreground/90">Mobile Number <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="e.g. +971 50 123 4567" className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="clientRepresentative"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-foreground/90">Client Representative <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                      <FormControl>
                        <div className="relative">
                          <UserCheck className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="e.g. John Doe" className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Company & Location Information */}
          <Card className="shadow-sm border-border/80 rounded-2xl overflow-hidden">
            <CardHeader className="bg-muted/30 border-b border-border/60 py-4 px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">Organization & Location Details</CardTitle>
                  <CardDescription className="text-xs">Company affiliation and geographical details.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <FormField
                  control={form.control}
                  name="companyName"
                  render={({ field }) => (
                    <FormItem className="md:col-span-2">
                      <FormLabel className="text-xs font-semibold text-foreground/90">Company Name <span className="text-destructive">*</span></FormLabel>
                      <div className="flex items-center gap-2">
                        <Popover open={openCompanyNamePopover} onOpenChange={setOpenCompanyNamePopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10 rounded-xl px-3", !field.value && "text-muted-foreground")}>
                                <div className="flex items-center gap-2 truncate">
                                  <Building className="h-4 w-4 text-muted-foreground shrink-0" />
                                  <span className="truncate">{field.value || "Select or search a company..."}</span>
                                </div>
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
                            <Command>
                              <CommandInput placeholder="Search company..." />
                              <CommandList>
                                <CommandEmpty>No company found.</CommandEmpty>
                                <CommandGroup>
                                  {companyNames.map(name => (
                                    <CommandItem key={name} value={name} onSelect={(val) => { form.setValue("companyName", val === field.value ? "" : val); setOpenCompanyNamePopover(false); }}>
                                      <div className="flex items-center gap-2">
                                        <Check className={cn("h-4 w-4 text-primary", name === field.value ? "opacity-100" : "opacity-0")} />
                                        <span>{name}</span>
                                      </div>
                                      <Button variant="ghost" size="icon" className="h-6 w-6 ml-auto" onClick={(e) => { e.stopPropagation(); setCompanyToEdit({ oldName: name, newName: name }); }}>
                                        <Edit className="h-3 w-3" />
                                      </Button>
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <Dialog open={showAddCompanyDialog} onOpenChange={setShowAddCompanyDialog}>
                          <DialogTrigger asChild>
                            <Button variant="outline" size="icon" type="button" className="h-10 w-10 rounded-xl shrink-0" title="Add new company">
                              <PlusCircle className="h-4 w-4" />
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="rounded-2xl">
                            <DialogHeader>
                              <DialogTitle>Add New Company</DialogTitle>
                            </DialogHeader>
                            <Input value={newCompanyName} onChange={(e) => setNewCompanyName(e.target.value)} placeholder="New Company Name" className="rounded-xl" />
                            <DialogFooter>
                              <DialogClose asChild><Button variant="outline" className="rounded-xl" onClick={() => setNewCompanyName('')}>Cancel</Button></DialogClose>
                              <Button className="rounded-xl" onClick={handleAddNewCompany}>Add Company</Button>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="place"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-foreground/90">City / District <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                      <FormControl>
                        <div className="relative">
                          <MapPin className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="e.g. Business Bay" className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="emirates"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel className="text-xs font-semibold text-foreground/90">Emirate <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                      <Popover open={openEmiratesPopover} onOpenChange={setOpenEmiratesPopover}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10 rounded-xl px-3", !field.value && "text-muted-foreground")}>
                              <div className="flex items-center gap-2 truncate">
                                <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                                <span>{field.value ? emirates.find(e => e === field.value) : "Select an Emirate"}</span>
                              </div>
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
                          <Command>
                            <CommandInput placeholder="Search emirate..." />
                            <CommandList>
                              <CommandEmpty>No emirate found.</CommandEmpty>
                              <CommandGroup>
                                {emirates.map(emirate => (
                                  <CommandItem key={emirate} value={emirate} onSelect={() => { form.setValue("emirates", emirate === field.value ? "" : emirate); setOpenEmiratesPopover(false); }}>
                                    <Check className={cn("mr-2 h-4 w-4 text-primary", emirate === field.value ? "opacity-100" : "opacity-0")} />
                                    {emirate}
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
                  name="mapLocation"
                  render={({ field }) => (
                    <FormItem className="md:col-span-2">
                      <FormLabel className="text-xs font-semibold text-foreground/90">Map Location URL <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Globe className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="https://maps.google.com/..." className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Account Classification & Settings */}
          <Card className="shadow-sm border-border/80 rounded-2xl overflow-hidden">
            <CardHeader className="bg-muted/30 border-b border-border/60 py-4 px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">Account Settings & Classification</CardTitle>
                  <CardDescription className="text-xs">ADMCC compliance and account status configuration.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <FormField
                  control={form.control}
                  name="amcType"
                  render={({ field }) => (
                    <FormItem className="space-y-3">
                      <FormLabel className="text-xs font-semibold text-foreground/90">Client Type</FormLabel>
                      <FormControl>
                        <RadioGroup 
                          onValueChange={field.onChange} 
                          value={field.value} 
                          className="grid grid-cols-3 gap-2 pt-1"
                        >
                          <label className={cn(
                            "flex items-center justify-between p-3 rounded-xl border-2 cursor-pointer transition-all",
                            field.value === 'ADMCC' 
                              ? "border-primary bg-primary/5 text-foreground font-semibold shadow-sm" 
                              : "border-border/60 hover:bg-muted/50 text-muted-foreground"
                          )}>
                            <div className="flex items-center gap-2">
                              <RadioGroupItem value="ADMCC" />
                              <span className="text-xs sm:text-sm">ADMCC</span>
                            </div>
                          </label>

                          <label className={cn(
                            "flex items-center justify-between p-3 rounded-xl border-2 cursor-pointer transition-all",
                            field.value === 'SIRA' 
                              ? "border-primary bg-primary/5 text-foreground font-semibold shadow-sm" 
                              : "border-border/60 hover:bg-muted/50 text-muted-foreground"
                          )}>
                            <div className="flex items-center gap-2">
                              <RadioGroupItem value="SIRA" />
                              <span className="text-xs sm:text-sm">SIRA</span>
                            </div>
                          </label>

                          <label className={cn(
                            "flex items-center justify-between p-3 rounded-xl border-2 cursor-pointer transition-all",
                            field.value === 'NONE' 
                              ? "border-primary bg-primary/5 text-foreground font-semibold shadow-sm" 
                              : "border-border/60 hover:bg-muted/50 text-muted-foreground"
                          )}>
                            <div className="flex items-center gap-2">
                              <RadioGroupItem value="NONE" />
                              <span className="text-xs sm:text-sm">NONE</span>
                            </div>
                          </label>
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem className="space-y-3">
                      <FormLabel className="text-xs font-semibold text-foreground/90">Account Status</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-11 rounded-xl">
                            <SelectValue placeholder="Select account status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="Open">Open (Active)</SelectItem>
                          <SelectItem value="Closed">Closed (Inactive)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {amcType === 'ADMCC' && (
                  <FormField
                    control={form.control}
                    name="mccId"
                    render={({ field }) => (
                      <FormItem className="md:col-span-2 space-y-1.5">
                        <FormLabel className="text-xs font-semibold text-foreground/90">ADMCC Entity ID <span className="text-destructive">*</span></FormLabel>
                        <FormControl>
                          <Input placeholder="Enter ADMCC Entity ID" className="rounded-xl h-10" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>
            </CardContent>
            
            {/* Footer Action Buttons */}
            <CardFooter className="bg-muted/20 border-t border-border/60 py-4 px-6 flex items-center justify-between">
              <Button 
                type="button" 
                variant="ghost" 
                onClick={() => router.back()} 
                className="rounded-xl text-muted-foreground hover:text-foreground"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={form.formState.isSubmitting}
                className="rounded-xl px-6 h-10 font-semibold shadow-md shadow-primary/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {form.formState.isSubmitting ? 'Saving Client...' : 'Add Client'}
              </Button>
            </CardFooter>
          </Card>
        </form>
      </Form>

      {/* Confirmation Dialog for Missing Optional Fields */}
      <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Incomplete Optional Fields</AlertDialogTitle>
            <AlertDialogDescription>
              Some optional fields (such as email, representative, or mobile number) are empty. Would you like to save the client now?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" onClick={() => setPendingData(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction className="rounded-xl" onClick={async () => { if (pendingData) await proceedWithSubmit(pendingData); }}>Continue & Save</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Rename Company Dialog */}
      <AlertDialog open={!!companyToEdit} onOpenChange={(isOpen) => !isOpen && setCompanyToEdit(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Rename Company</AlertDialogTitle>
            <AlertDialogDescription>
              This will update the company name for ALL clients currently associated with "{companyToEdit?.oldName}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Label className="text-xs font-semibold">New Company Name</Label>
            <Input 
              value={companyToEdit?.newName || ''} 
              onChange={(e) => setCompanyToEdit(prev => prev ? ({ ...prev, newName: e.target.value }) : null)} 
              className="mt-2 rounded-xl" 
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" onClick={() => setCompanyToEdit(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction className="rounded-xl" onClick={handleUpdateCompanyName}>Rename Globally</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
