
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
import { Check, ChevronsUpDown, PlusCircle, ArrowLeft, Edit, Loader2, CheckCircle2, Ban } from 'lucide-react';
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
  amcType: z.enum(['ADMCC', 'non ADMCC']).optional(),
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
      amcType: 'non ADMCC',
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
    <>
    <Form {...form}>
        <Button variant="ghost" onClick={() => router.back()} className="mb-6">
            <ArrowLeft />
            Back
        </Button>
        <Card>
            <form onSubmit={form.handleSubmit(onSubmit)}>
                <CardHeader>
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-3">
                            <CardTitle className="font-headline text-2xl">Add New Client</CardTitle>
                            <Badge variant={isOpen ? 'default' : 'destructive'} className="gap-1.5 h-6 uppercase font-black text-[10px] tracking-widest">
                                {isOpen ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                                {status || 'Open'}
                            </Badge>
                        </div>
                        <FormField
                            control={form.control}
                            name="status"
                            render={({ field }) => (
                                <FormItem className="w-32">
                                    <FormLabel>Account Status</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value="Open">Open</SelectItem>
                                            <SelectItem value="Closed">Closed</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </FormItem>
                            )}
                        />
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="space-y-6">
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
                                                    <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}>
                                                        {field.value || "Select a company"}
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
                                                                    <div className="flex items-center">
                                                                        <Check className={cn("mr-2 h-4 w-4", name === field.value ? "opacity-100" : "opacity-0")} />
                                                                        {name}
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
                                            <DialogTrigger asChild><Button variant="outline" size="icon" type="button"><PlusCircle className="h-4 w-4" /></Button></DialogTrigger>
                                            <DialogContent>
                                                <DialogHeader><DialogTitle>Add New Company</DialogTitle></DialogHeader>
                                                <Input value={newCompanyName} onChange={(e) => setNewCompanyName(e.target.value)} placeholder="New Company Name" />
                                                <DialogFooter>
                                                    <DialogClose asChild><Button variant="outline" onClick={() => setNewCompanyName('')}>Cancel</Button></DialogClose>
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
                                <FormItem><FormLabel>Client Representative (Optional)</FormLabel><FormControl><Input placeholder="John Doe" {...field} /></FormControl><FormMessage /></FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="mobileNumber"
                                render={({ field }) => (
                                <FormItem><FormLabel>Mobile Number (Optional)</FormLabel><FormControl><Input placeholder="123-456-7890" {...field} /></FormControl><FormMessage /></FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="place"
                                render={({ field }) => (
                                <FormItem><FormLabel>Place (Optional)</FormLabel><FormControl><Input placeholder="e.g. Dubai" {...field} /></FormControl><FormMessage /></FormItem>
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
                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}>
                                                    {field.value
                                                        ? emirates.find(emirate => emirate === field.value)
                                                        : "Select an Emirate"}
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
                                                                <Check className={cn("mr-2 h-4 w-4", emirate === field.value ? "opacity-100" : "opacity-0")} />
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
                                <FormItem><FormLabel>Map Location URL (Optional)</FormLabel><FormControl><Input placeholder="https://maps.google.com/..." {...field} /></FormControl><FormMessage /></FormItem>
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
                                        <RadioGroup onValueChange={field.onChange} value={field.value} className="flex items-center space-x-4 pt-2">
                                            <FormItem className="flex items-center space-x-2 space-y-0"><FormControl><RadioGroupItem value="ADMCC" /></FormControl><FormLabel className="font-normal">ADMCC</FormLabel></FormItem>
                                            <FormItem className="flex items-center space-x-2 space-y-0"><FormControl><RadioGroupItem value="non ADMCC" /></FormControl><FormLabel className="font-normal">Non ADMCC</FormLabel></FormItem>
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
                                    <FormItem><FormLabel>Entity ID</FormLabel><FormControl><Input placeholder="Enter Entity ID" {...field} /></FormControl><FormMessage /></FormItem>
                                    )}
                                />
                            )}
                        </div>
                    </div>
                </CardContent>
                <CardFooter className="flex justify-end pt-4">
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {form.formState.isSubmitting ? 'Saving Progress...' : 'Add Client'}
                    </Button>
                </CardFooter>
            </form>
        </Card>
    </Form>
    <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Incomplete Fields</AlertDialogTitle><AlertDialogDescription>Some optional fields are empty. Are you sure you want to continue?</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setPendingData(null)}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={async () => { if (pendingData) await proceedWithSubmit(pendingData); }}>Continue</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>

    <AlertDialog open={!!companyToEdit} onOpenChange={(isOpen) => !isOpen && setCompanyToEdit(null)}>
        <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Rename Company</AlertDialogTitle><AlertDialogDescription>This will update the company name for ALL clients currently associated with "{companyToEdit?.oldName}".</AlertDialogDescription></AlertDialogHeader>
            <div className="py-4"><Label>New Company Name</Label><Input value={companyToEdit?.newName || ''} onChange={(e) => setCompanyToEdit(prev => prev ? ({ ...prev, newName: e.target.value }) : null)} className="mt-2" /></div>
            <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setCompanyToEdit(null)}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleUpdateCompanyName}>Rename Globally</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
