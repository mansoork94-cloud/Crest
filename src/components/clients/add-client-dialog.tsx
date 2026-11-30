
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { useFirestore, addDocumentNonBlocking, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useEffect, useState, useMemo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { 
  Check, 
  ChevronsUpDown, 
  PlusCircle, 
  Edit, 
  Loader2, 
  User, 
  Mail, 
  Phone, 
  UserCheck, 
  Building2, 
  Building, 
  MapPin, 
  Globe, 
  ShieldCheck 
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { Client } from '@/lib/types';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  AlertDialogDescription as AlertDialogDescriptionComponent
} from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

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

interface AddClientDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export default function AddClientDialog({ open, onOpenChange }: AddClientDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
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
  
  useEffect(() => {
    if (!open) {
      form.reset();
    }
  }, [open, form]);

  const amcType = form.watch('amcType');

  const proceedWithSubmit = async (values: z.infer<typeof clientSchema>) => {
    if (!firestore) return;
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
    onOpenChange(false);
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

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl p-0 gap-0 border-border/80">
          <DialogHeader className="p-6 pb-4 bg-muted/20 border-b border-border/60">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="font-headline text-xl font-bold">Add New Client</DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Enter client credentials, company profile, and classification details.
                </p>
              </div>
            </div>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 space-y-6">
              
              {/* Section 1: Client & Contact Profile */}
              <Card className="shadow-none border-border/70 rounded-xl overflow-hidden">
                <CardHeader className="bg-muted/30 py-3.5 px-5 border-b border-border/50">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-primary" />
                    <CardTitle className="text-sm font-semibold">Client & Contact Profile</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold">Client Name <span className="text-destructive">*</span></FormLabel>
                          <FormControl>
                            <div className="relative">
                              <User className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                              <Input placeholder="Jane Smith" className="pl-9 rounded-lg h-9 text-xs" {...field} />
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
                          <FormLabel className="text-xs font-semibold">Email Address <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                              <Input placeholder="jane.smith@example.com" className="pl-9 rounded-lg h-9 text-xs" {...field} />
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
                          <FormLabel className="text-xs font-semibold">Mobile Number <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                              <Input placeholder="123-456-7890" className="pl-9 rounded-lg h-9 text-xs" {...field} />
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
                          <FormLabel className="text-xs font-semibold">Client Representative <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                          <FormControl>
                            <div className="relative">
                              <UserCheck className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                              <Input placeholder="John Doe" className="pl-9 rounded-lg h-9 text-xs" {...field} />
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Section 2: Company & Location Information */}
              <Card className="shadow-none border-border/70 rounded-xl overflow-hidden">
                <CardHeader className="bg-muted/30 py-3.5 px-5 border-b border-border/50">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" />
                    <CardTitle className="text-sm font-semibold">Company & Location Information</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="companyName"
                      render={({ field }) => (
                        <FormItem className="flex flex-col">
                          <FormLabel className="text-xs font-semibold">Company Name <span className="text-destructive">*</span></FormLabel>
                          <div className="flex items-center gap-2">
                            <Popover open={openCompanyNamePopover} onOpenChange={setOpenCompanyNamePopover}>
                              <PopoverTrigger asChild>
                                <FormControl>
                                  <Button
                                    variant="outline"
                                    role="combobox"
                                    className={cn("w-full justify-between h-9 rounded-lg px-3 text-xs font-normal", !field.value && "text-muted-foreground")}
                                  >
                                    <div className="flex items-center gap-2 truncate">
                                      <Building className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                      <span className="truncate">{field.value || "Select a company"}</span>
                                    </div>
                                    <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                  </Button>
                                </FormControl>
                              </PopoverTrigger>
                              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
                                <Command>
                                  <CommandInput placeholder="Search company..." className="text-xs" />
                                  <CommandList>
                                    <CommandEmpty className="text-xs p-2">No company found.</CommandEmpty>
                                    <CommandGroup>
                                      {companyNames.map(name => (
                                        <CommandItem
                                          key={name}
                                          value={name}
                                          onSelect={(currentValue) => {
                                            form.setValue("companyName", currentValue === field.value ? "" : currentValue)
                                            setOpenCompanyNamePopover(false)
                                          }}
                                          className="flex items-center justify-between text-xs rounded-lg"
                                        >
                                          <div className="flex items-center">
                                            <Check className={cn("mr-2 h-3.5 w-3.5 text-primary", name === field.value ? "opacity-100" : "opacity-0")} />
                                            {name}
                                          </div>
                                          <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-5 w-5 ml-2" 
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setCompanyToEdit({ oldName: name, newName: name });
                                            }}
                                          >
                                            <Edit className="h-3 w-3" />
                                          </Button>
                                        </CommandItem>
                                      ))}
                                    </CommandGroup>
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                            <Button variant="outline" size="icon" type="button" className="h-9 w-9 rounded-lg shrink-0" onClick={() => setShowAddCompanyDialog(true)}>
                              <PlusCircle className="h-4 w-4" />
                            </Button>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="status"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold">Status</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger className="h-9 text-xs rounded-lg">
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="Open" className="text-xs">Open</SelectItem>
                              <SelectItem value="Closed" className="text-xs">Closed</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="place"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold">Place <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                          <FormControl>
                            <div className="relative">
                              <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                              <Input placeholder="e.g. Dubai" className="pl-9 rounded-lg h-9 text-xs" {...field} />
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
                          <FormLabel className="text-xs font-semibold">Emirates <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                          <Popover open={openEmiratesPopover} onOpenChange={setOpenEmiratesPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn("w-full justify-between h-9 rounded-lg text-xs font-normal", !field.value && "text-muted-foreground")}
                                >
                                  {field.value
                                    ? emirates.find(emirate => emirate === field.value)
                                    : "Select an Emirate"}
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
                              <Command>
                                <CommandInput placeholder="Search emirate..." className="text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs p-2">No emirate found.</CommandEmpty>
                                  <CommandGroup>
                                    {emirates.map(emirate => (
                                      <CommandItem
                                        value={emirate}
                                        key={emirate}
                                        onSelect={() => {
                                          form.setValue("emirates", emirate === field.value ? "" : emirate)
                                          setOpenEmiratesPopover(false)
                                        }}
                                        className="text-xs rounded-lg"
                                      >
                                        <Check
                                          className={cn(
                                            "mr-2 h-3.5 w-3.5 text-primary",
                                            emirate === field.value ? "opacity-100" : "opacity-0"
                                          )}
                                        />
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
                  </div>

                  <FormField
                    control={form.control}
                    name="mapLocation"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold">Map Location URL <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Globe className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="https://maps.google.com/..." className="pl-9 rounded-lg h-9 text-xs" {...field} />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>

              {/* Section 3: Classification */}
              <Card className="shadow-none border-border/70 rounded-xl overflow-hidden">
                <CardHeader className="bg-muted/30 py-3.5 px-5 border-b border-border/50">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    <CardTitle className="text-sm font-semibold">Classification & Type</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="amcType"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <FormLabel className="text-xs font-semibold">Client Type</FormLabel>
                          <FormControl>
                            <RadioGroup
                              onValueChange={field.onChange}
                              value={field.value}
                              className="flex items-center space-x-3 pt-1"
                            >
                              <FormItem className="flex items-center space-x-1.5 space-y-0">
                                <FormControl>
                                  <RadioGroupItem value="ADMCC" />
                                </FormControl>
                                <FormLabel className="font-normal text-xs">ADMCC</FormLabel>
                              </FormItem>
                              <FormItem className="flex items-center space-x-1.5 space-y-0">
                                <FormControl>
                                  <RadioGroupItem value="SIRA" />
                                </FormControl>
                                <FormLabel className="font-normal text-xs">SIRA</FormLabel>
                              </FormItem>
                              <FormItem className="flex items-center space-x-1.5 space-y-0">
                                <FormControl>
                                  <RadioGroupItem value="NONE" />
                                </FormControl>
                                <FormLabel className="font-normal text-xs">NONE</FormLabel>
                              </FormItem>
                            </RadioGroup>
                          </FormControl>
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
                            <FormLabel className="text-xs font-semibold">Entity ID</FormLabel>
                            <FormControl>
                              <Input placeholder="Enter Entity ID" className="rounded-lg h-9 text-xs" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}
                  </div>
                </CardContent>
              </Card>

              <DialogFooter className="pt-2 gap-2">
                <DialogClose asChild>
                  <Button variant="outline" className="rounded-xl" disabled={form.formState.isSubmitting}>Cancel</Button>
                </DialogClose>
                <Button type="submit" className="bg-[#52ab76] hover:bg-[#449364] text-white rounded-xl" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {form.formState.isSubmitting ? 'Saving Progress...' : 'Add Client'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Incomplete Fields</AlertDialogTitle>
                <AlertDialogDescriptionComponent>
                    Some optional fields are empty. Are you sure you want to continue?
                </AlertDialogDescriptionComponent>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setPendingData(null)}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={async () => {
                    if (pendingData) {
                        await proceedWithSubmit(pendingData);
                    }
                }}>
                    Continue
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>

    {showAddCompanyDialog && (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-200">
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 shadow-2xl max-w-md w-full space-y-4 animate-in zoom-in-95 duration-150">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">Add New Company</h3>
            <p className="text-xs text-gray-500">Enter the name of the new company.</p>
          </div>
          <Input
            autoFocus
            value={newCompanyName}
            onChange={(e) => setNewCompanyName(e.target.value)}
            placeholder="New Company Name"
            className="rounded-xl text-sm"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddNewCompany();
              } else if (e.key === 'Escape') {
                setShowAddCompanyDialog(false);
                setNewCompanyName('');
              }
            }}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" className="rounded-xl" onClick={() => { setShowAddCompanyDialog(false); setNewCompanyName(''); }}>
              Cancel
            </Button>
            <Button className="bg-[#52ab76] hover:bg-[#449364] text-white rounded-xl" type="button" onClick={handleAddNewCompany}>
              Add
            </Button>
          </div>
        </div>
      </div>
    )}

    {companyToEdit && (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-200">
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 shadow-2xl max-w-md w-full space-y-4 animate-in zoom-in-95 duration-150">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">Rename Company</h3>
            <p className="text-xs text-gray-500">
              This will update the company name for ALL clients currently associated with "{companyToEdit.oldName}".
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-company-name-dialog" className="text-xs font-semibold">New Company Name</Label>
            <Input
              id="new-company-name-dialog"
              autoFocus
              value={companyToEdit.newName}
              onChange={(e) => setCompanyToEdit(prev => prev ? ({ ...prev, newName: e.target.value }) : null)}
              placeholder="Enter new name"
              className="rounded-xl text-sm"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleUpdateCompanyName();
                } else if (e.key === 'Escape') {
                  setCompanyToEdit(null);
                }
              }}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" className="rounded-xl" onClick={() => setCompanyToEdit(null)}>
              Cancel
            </Button>
            <Button className="bg-[#52ab76] hover:bg-[#449364] text-white rounded-xl" type="button" onClick={handleUpdateCompanyName}>
              Rename Globally
            </Button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
