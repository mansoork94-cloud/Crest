'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { useEffect, useState, useMemo } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import type { Client } from '@/lib/types';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  ArrowLeft, 
  Check, 
  ChevronsUpDown, 
  PlusCircle, 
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
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose
} from '@/components/ui/dialog';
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

export default function EditClientPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ clientId: string }>();
  const clientId = params.clientId;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [openEmiratesPopover, setOpenEmiratesPopover] = useState(false);
  const [openCompanyNamePopover, setOpenCompanyNamePopover] = useState(false);
  const [showAddCompanyDialog, setShowAddCompanyDialog] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [showWarning, setShowWarning] = useState(false);
  const [pendingData, setPendingData] = useState<z.infer<typeof clientSchema> | null>(null);
  const [companyToEdit, setCompanyToEdit] = useState<{oldName: string; newName: string} | null>(null);

  useEffect(() => {
    if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
      router.push('/dashboard');
    }
  }, [profile, isAuthLoading, router]);

  const clientRef = useMemoFirebase(() => {
    if (!firestore || !clientId) return null;
    return doc(firestore, 'clients', clientId);
  }, [firestore, clientId]);
  const { data: client, isLoading: isClientLoading } = useDoc<Client>(clientRef);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: allClients, isLoading: areClientsLoading } = useCollection<Client>(clientsCollection);

  const companyNames = useMemo(() => {
    if (!allClients) return [];
    return [...new Set(allClients.map(c => c.companyName).filter(Boolean))].sort();
  }, [allClients]);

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
  
  useEffect(() => {
    if (client) {
      form.reset({
        name: client.name,
        email: client.email || '',
        companyName: client.companyName,
        clientRepresentative: client.clientRepresentative || '',
        mobileNumber: client.mobileNumber || '',
        place: client.place || '',
        emirates: client.emirates || '',
        mapLocation: client.mapLocation || '',
        amcType: client.amcType || 'NONE',
        mccId: client.mccId || '',
        status: client.status || 'Open',
      });
    }
  }, [client, form]);
  
  const amcType = form.watch('amcType');
  const status = form.watch('status');

  const handleAddNewCompany = () => {
    if (newCompanyName.trim()) {
      form.setValue('companyName', newCompanyName.trim());
      setShowAddCompanyDialog(false);
      setNewCompanyName('');
    }
  }

  const handleUpdateCompanyName = async () => {
    if (!firestore || !companyToEdit || !allClients) return;
    if (companyToEdit.newName.trim().length < 2) {
        toast({
            variant: 'destructive',
            title: 'Invalid Name',
            description: 'Company name must be at least 2 characters.',
        });
        return;
    }

    const batch = writeBatch(firestore);
    const clientsToUpdate = allClients.filter(c => c.companyName === companyToEdit.oldName);

    clientsToUpdate.forEach(client => {
        const clientRef = doc(firestore, 'clients', client.id);
        batch.update(clientRef, { companyName: companyToEdit.newName.trim() });
    });

    try {
        await batch.commit();
        toast({
            title: 'Company Name Updated',
            description: `"${companyToEdit.oldName}" has been renamed to "${companyToEdit.newName}".`,
        });
        if (form.getValues('companyName') === companyToEdit.oldName) {
            form.setValue('companyName', companyToEdit.newName.trim());
        }
        setCompanyToEdit(null);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Update Failed',
            description: error.message,
        });
    }
  };
  
  const proceedWithSubmit = async (values: z.infer<typeof clientSchema>) => {
    if (!firestore || !client) return;
    const clientDocRef = doc(firestore, 'clients', client.id);
    
    const dataToSave = { ...values };
    if (values.amcType !== 'ADMCC') {
        dataToSave.mccId = '';
    }

    updateDocumentNonBlocking(clientDocRef, dataToSave);
    
    toast({
      title: 'Client Updated',
      description: 'The client details have been saved.',
    });
    form.reset({}, { keepValues: true });
    router.push('/clients');
  };

  async function onSubmit(values: z.infer<typeof clientSchema>) {
    if (values.amcType === 'ADMCC' && values.mccId?.trim()) {
        const trimmedId = values.mccId.trim().toLowerCase();
        const isDuplicate = allClients?.some(c => 
            c.id !== clientId &&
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

    const hasEmptyFields = optionalFields.some(field => {
        const value = values[field];
        return !value;
    });

    if (hasEmptyFields) {
        setPendingData(values);
        setShowWarning(true);
    } else {
        await proceedWithSubmit(values);
    }
  }

  const isLoading = isAuthLoading || isClientLoading || areClientsLoading;
  const isOpen = status === 'Open' || !status;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100"><Skeleton className="h-7 w-48" /></CardHeader>
          <CardContent className="space-y-4 p-6">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Client Not Found"
          subtitle="The requested client record could not be located."
          icon={<Building2 className="h-5 w-5" />}
          actions={
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
            >
              <Link href="/clients">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Return to Clients List
              </Link>
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-8 text-center">
          <h2 className="text-lg font-bold text-gray-900">Client Not Found</h2>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={`Edit Client: ${client.name}`}
        subtitle={`Update client contact details, organization profile, and classification for ${client.name}.`}
        badge={status || 'Open'}
        icon={<Building2 className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.back()}
            className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back to Clients
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          {/* Card 1: Primary Contact Information */}
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                  <User className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">Client &amp; Contact Profile</CardTitle>
                  <CardDescription className="text-xs text-gray-500">Primary contact details and representative.</CardDescription>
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
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">Organization &amp; Location Details</CardTitle>
                  <CardDescription className="text-xs text-gray-500">Company affiliation and geographical details.</CardDescription>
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
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">Account Settings &amp; Classification</CardTitle>
                  <CardDescription className="text-xs text-gray-500">ADMCC compliance and account status configuration.</CardDescription>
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
            <CardFooter className="bg-[#fafcfb] border-t border-gray-100 py-3.5 px-5 sm:px-6 flex items-center justify-between">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => router.back()} 
                className="rounded-lg h-9 text-xs font-semibold border-gray-200"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={form.formState.isSubmitting}
                className="rounded-lg px-5 h-9 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
              >
                {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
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
              Some optional fields (such as email, representative, or mobile number) are empty. Would you like to save changes now?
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
