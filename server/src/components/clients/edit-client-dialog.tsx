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
import type { Client } from '@/lib/types';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown, PlusCircle, Edit } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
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
  amcType: z.enum(['ADMCC', 'SIRA', 'NONE']).optional(),
  mccId: z.string().optional(),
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
      });
    }
  }, [client, form]);
  
  const amcType = form.watch('amcType');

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

  function onSubmit(values: z.infer<typeof clientSchema>) {
    // Check for Entity ID duplication (excluding current client)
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
    router.push('/clients');
  }
  
  const isLoading = isClientLoading || isAuthLoading || areClientsLoading;
  const canManage = profile?.role === 'admin' || profile?.role === 'manager';

  if (isLoading || !canManage) {
    return (
      <div>
        <Skeleton className="h-8 w-36 mb-6" />
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!client) {
    return <div>Client not found.</div>;
  }

  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/clients">
                <ArrowLeft />
                Back to Clients
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Edit Client</CardTitle>
                <CardDescription>
                    Update the details for {client.name}.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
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
                                                                  field.onChange(currentValue === field.value ? "" : currentValue)
                                                                  setOpenCompanyNamePopover(false);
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
                                         <Button variant="outline" size="icon" type="button" onClick={() => setShowAddCompanyDialog(true)}><PlusCircle className="h-4 w-4" /></Button>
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
                                    <Input placeholder="John Doe" {...field} value={field.value ?? ''} />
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
                                                    <RadioGroupItem value="SIRA" />
                                                </FormControl>
                                                <FormLabel className="font-normal">SIRA</FormLabel>
                                            </FormItem>
                                            <FormItem className="flex items-center space-x-2 space-y-0">
                                                <FormControl>
                                                    <RadioGroupItem value="NONE" />
                                                </FormControl>
                                                <FormLabel className="font-normal">NONE</FormLabel>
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
                                {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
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
                <Label htmlFor="new-company-name-edit" className="text-xs font-semibold">New Company Name</Label>
                <Input
                  id="new-company-name-edit"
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
    </div>
  );
}
