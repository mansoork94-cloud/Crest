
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
import { Check, ChevronsUpDown, PlusCircle, Edit, Loader2 } from 'lucide-react';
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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
      amcType: 'non ADMCC',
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
    
    await new Promise(resolve => setTimeout(resolve, 800));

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
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl">Add New Client</DialogTitle>
          </DialogHeader>
          <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
              <div className="flex items-center justify-between gap-4">
                  <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                      <FormItem className="flex-1">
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
                      name="status"
                      render={({ field }) => (
                          <FormItem className="w-32">
                              <FormLabel>Status</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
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
                              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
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
                          <AlertDialog open={showAddCompanyDialog} onOpenChange={setShowAddCompanyDialog}>
                              <AlertDialogTrigger asChild>
                                  <Button variant="outline" size="icon" type="button"><PlusCircle className="h-4 w-4" /></Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                  <AlertDialogHeader>
                                       <AlertDialogTitle>Add New Company</AlertDialogTitle>
                                       <AlertDialogDescriptionComponent>Enter the name of the new company.</AlertDialogDescriptionComponent>
                                  </AlertDialogHeader>
                                   <Input value={newCompanyName} onChange={(e) => setNewCompanyName(e.target.value)} placeholder="New Company Name" />
                                   <AlertDialogFooter>
                                       <AlertDialogCancel onClick={() => setNewCompanyName('')}>Cancel</AlertDialogCancel>
                                       <AlertDialogAction onClick={handleAddNewCompany}>Add</AlertDialogAction>
                                   </AlertDialogFooter>
                              </AlertDialogContent>
                          </AlertDialog>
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
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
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

              <DialogFooter className="pt-4">
                  <DialogClose asChild>
                      <Button variant="outline" disabled={form.formState.isSubmitting}>Cancel</Button>
                  </DialogClose>
                  <Button type="submit" disabled={form.formState.isSubmitting}>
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

    <AlertDialog open={!!companyToEdit} onOpenChange={(isOpen) => !isOpen && setCompanyToEdit(null)}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Rename Company</AlertDialogTitle>
                <AlertDialogDescriptionComponent>
                    This will update the company name for ALL clients currently associated with "{companyToEdit?.oldName}".
                </AlertDialogDescriptionComponent>
            </AlertDialogHeader>
            <div className="py-4">
                <Label htmlFor="new-company-name-dialog">New Company Name</Label>
                <Input
                    id="new-company-name-dialog"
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
