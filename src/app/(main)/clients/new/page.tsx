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
import { Check, ChevronsUpDown, PlusCircle, ArrowLeft, Edit, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Client } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogClose
} from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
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


const clientSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters.' }),
  email: z.string().email({ message: 'Please enter a valid email address.' }).optional().or(z.literal('')),
  companyName: z.string().min(2, { message: 'Company name must be at least 2 characters.' }),
  clientRepresentative: z.string().optional().or(z.literal('')),
  mobileNumber: z.string().min(10, { message: 'Mobile number must be at least 10 digits.' }).optional().or(z.literal('')),
  place: z.string().optional().or(z.literal('')),
  emirates: z.string().optional().or(z.literal('')),
  mapLocation: z.string().url({ message: 'Please enter a valid URL.' }).optional().or(z.literal('')),
  amcType: z.enum(['ADMCC', 'non ADMCC']).optional(),
  mccId: z.string().optional(),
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
      amcType: 'non ADMCC',
      mccId: '',
    },
  });

  useLeavePrompt(form.formState.isDirty);

  const amcType = form.watch('amcType');

  const proceedWithSubmit = async (values: z.infer<typeof clientSchema>) => {
    if (!firestore) return;

    // Duplication Check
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

    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));
    addDocumentNonBlocking(clientsCollectionRef, dataToSave);
    
    toast({
      title: 'Client Added',
      description: `${values.name} has been added to the client list.`,
    });
    form.reset({}, { keepValues: true });
    router.push('/clients');
  };
  
  async function onSubmit(values: z.infer<typeof clientSchema>) {
    // Check for Entity ID duplication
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
        toast({
            variant: 'destructive',
            title: 'Invalid Name',
            description: 'Company name must be at least 2 characters.',
        });
        return;
    }

    const batch = writeBatch(firestore);
    const clientsToUpdate = clients.filter(c => c.companyName === companyToEdit.oldName);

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

  return (
    <>
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/clients">
                <ArrowLeft />
                Back to Clients
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Add New Client</CardTitle>
                <CardDescription>Fill out the form to add a new client to the system.</CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="name"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Client Name</FormLabel>
                                    <FormControl>
                                    <Input placeholder="Jane Smith" {...field} />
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
                                    <FormLabel>Email (Optional)</FormLabel>
                                    <FormControl>
                                    <Input placeholder="jane.smith@example.com" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="companyName"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Company Name</FormLabel>
                                    <div className="flex items-center gap-2">
                                        <Popover open={openCompanyNamePopover} onOpenChange={setOpenCompanyNamePopover}>
                                            <PopoverTrigger asChild>
                                                <FormControl>
                                                    <Button
                                                        variant="outline"
                                                        role="combobox"
                                                        className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                    >
                                                        {field.value || "Select a company"}
                                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                    </Button>
                                                </FormControl>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" onCloseAutoFocus={(e) => e.preventDefault()}>
                                                <Command>
                                                    <CommandInput placeholder="Search company..." />
                                                    <CommandList>
                                                        <CommandEmpty>No company found.</CommandEmpty>
                                                        <CommandGroup>
                                                            {companyNames.map(name => (
                                                                <CommandItem
                                                                key={name}
                                                                value={name}
                                                                onSelect={(currentValue) => {
                                                                    form.setValue("companyName", currentValue === field.value ? "" : currentValue)
                                                                    setOpenCompanyNamePopover(false)
                                                                }}
                                                                className="flex items-center justify-between"
                                                                >
                                                                <div className="flex items-center">
                                                                    <Check className={cn("mr-2 h-4 w-4", name === field.value ? "opacity-100" : "opacity-0")} />
                                                                    {name}
                                                                </div>
                                                                <Button 
                                                                    variant="ghost" 
                                                                    size="icon" 
                                                                    className="h-6 w-6 ml-2" 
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
                                        <Dialog open={showAddCompanyDialog} onOpenChange={setShowAddCompanyDialog}>
                                            <DialogTrigger asChild>
                                                <Button variant="outline" size="icon" type="button"><PlusCircle className="h-4 w-4" /></Button>
                                            </DialogTrigger>
                                            <DialogContent>
                                                <DialogHeader>
                                                    <DialogTitle>Add New Company</DialogTitle>
                                                    <DialogDescription>Enter the name of the new company.</DialogDescription>
                                                </DialogHeader>
                                                <Input value={newCompanyName} onChange={(e) => setNewCompanyName(e.target.value)} placeholder="New Company Name" />
                                                <DialogFooter>
                                                    <DialogClose asChild>
                                                        <Button variant="outline" onClick={() => setNewCompanyName('')}>Cancel</Button>
                                                    </DialogClose>
                                                    <Button onClick={handleAddNewCompany}>Add</Button>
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
                                name="clientRepresentative"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Client Representative (Optional)</FormLabel>
                                    <FormControl>
                                    <Input placeholder="John Doe" {...field} />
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
                                    <FormLabel>Mobile Number (Optional)</FormLabel>
                                    <FormControl>
                                    <Input placeholder="123-456-7890" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="place"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Place (Optional)</FormLabel>
                                    <FormControl>
                                    <Input placeholder="e.g. Dubai" {...field} />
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
                                    <FormLabel>Emirates (Optional)</FormLabel>
                                    <Popover open={openEmiratesPopover} onOpenChange={setOpenEmiratesPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value
                                                        ? emirates.find(emirate => emirate === field.value)
                                                        : "Select an Emirate"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" onCloseAutoFocus={(e) => e.preventDefault()}>
                                            <Command>
                                                <CommandInput placeholder="Search emirate..." />
                                                <CommandList>
                                                    <CommandEmpty>No emirate found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {emirates.map(emirate => (
                                                            <CommandItem
                                                                value={emirate}
                                                                key={emirate}
                                                                onSelect={() => {
                                                                    form.setValue("emirates", emirate === field.value ? "" : emirate)
                                                                    setOpenEmiratesPopover(false)
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        emirate === field.value
                                                                            ? "opacity-100"
                                                                            : "opacity-0"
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
                            <FormField
                                control={form.control}
                                name="mapLocation"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Map Location URL (Optional)</FormLabel>
                                    <FormControl>
                                    <Input placeholder="https://maps.google.com/..." {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 border rounded-lg bg-muted/20">
                            <FormField
                                control={form.control}
                                name="amcType"
                                render={({ field }) => (
                                <FormItem className="space-y-3">
                                    <FormLabel>Client Type</FormLabel>
                                    <FormControl>
                                        <RadioGroup
                                            onValueChange={field.onChange}
                                            value={field.value}
                                            className="flex items-center space-x-4 pt-2"
                                        >
                                            <FormItem className="flex items-center space-x-2 space-y-0">
                                                <FormControl>
                                                    <RadioGroupItem value="ADMCC" />
                                                </FormControl>
                                                <FormLabel className="font-normal">ADMCC</FormLabel>
                                            </FormItem>
                                            <FormItem className="flex items-center space-x-2 space-y-0">
                                                <FormControl>
                                                    <RadioGroupItem value="non ADMCC" />
                                                </FormControl>
                                                <FormLabel className="font-normal">Non ADMCC</FormLabel>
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
                                        <FormLabel>Entity ID</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Enter Entity ID" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            )}
                        </div>

                        <div className="flex justify-end pt-4">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {form.formState.isSubmitting ? 'Saving Progress...' : 'Add Client'}
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </div>
    <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Incomplete Fields</AlertDialogTitle>
                <AlertDialogDescription>
                    Some optional fields are empty. Are you sure you want to continue?
                </AlertDialogDescription>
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

    <AlertDialog open={!!companyToEdit} onOpenChange={(isOpen) => !isOpen && setCompanyToEdit(null)}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Rename Company</AlertDialogTitle>
                <AlertDialogDescription>
                    This will update the company name for ALL clients currently associated with "{companyToEdit?.oldName}".
                </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="py-4">
                <Label htmlFor="new-company-name-new">New Company Name</Label>
                <Input
                    id="new-company-name-new"
                    value={companyToEdit?.newName || ''}
                    onChange={(e) => setCompanyToEdit(prev => prev ? ({ ...prev, newName: e.target.value }) : null)}
                    placeholder="Enter new name"
                    className="mt-2"
                />
            </div>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setCompanyToEdit(null)}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleUpdateCompanyName}>Rename Globally</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
