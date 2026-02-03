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
  DialogDescription
} from '@/components/ui/dialog';
import { useFirestore, addDocumentNonBlocking, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useEffect, useState, useMemo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Check, ChevronsUpDown, PlusCircle } from 'lucide-react';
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
  AlertDialogDescription,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

const clientSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters.' }),
  email: z.string().email({ message: 'Please enter a valid email address.' }).optional().or(z.literal('')),
  companyName: z.string().min(2, { message: 'Company name must be at least 2 characters.' }),
  clientRepresentative: z.string().optional().or(z.literal('')),
  mobileNumber: z.string().min(10, { message: 'Mobile number must be at least 10 digits.' }).optional().or(z.literal('')),
  place: z.string().optional().or(z.literal('')),
  emirates: z.string().optional().or(z.literal('')),
  mapLocation: z.string().url({ message: 'Please enter a valid URL.' }).optional().or(z.literal('')),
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

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients } = useCollection<Client>(clientsCollection);

  const companyNames = useMemo(() => {
    if (!clients) return [];
    return [...new Set(clients.map(c => c.companyName).filter(Boolean))];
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
    },
  });
  
  useEffect(() => {
    if (!open) {
      form.reset();
    }
  }, [open, form]);

  function onSubmit(values: z.infer<typeof clientSchema>) {
    if (!firestore) return;
    const clientsCollectionRef = collection(firestore, 'clients');
    
    const newClientData = {
      name: values.name,
      email: values.email,
      companyName: values.companyName,
      clientRepresentative: values.clientRepresentative,
      mobileNumber: values.mobileNumber,
      place: values.place,
      emirates: values.emirates,
      mapLocation: values.mapLocation,
    };
    
    addDocumentNonBlocking(clientsCollectionRef, newClientData);
    
    toast({
      title: 'Client Added',
      description: `${values.name} has been added to the client list.`,
    });
    onOpenChange(false);
  }

  const handleAddNewCompany = () => {
    if (newCompanyName.trim()) {
      form.setValue('companyName', newCompanyName.trim());
      setShowAddCompanyDialog(false);
      setNewCompanyName('');
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl">Add New Client</DialogTitle>
          </DialogHeader>
          <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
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
                          <AlertDialog open={showAddCompanyDialog} onOpenChange={setShowAddCompanyDialog}>
                              <AlertDialogTrigger asChild>
                                  <Button variant="outline" size="icon" type="button"><PlusCircle className="h-4 w-4" /></Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                  <AlertDialogHeader>
                                       <AlertDialogTitle>Add New Company</AlertDialogTitle>
                                       <AlertDialogDescription>Enter the name of the new company.</AlertDialogDescription>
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
              <DialogFooter className="pt-4">
                  <DialogClose asChild>
                      <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <Button type="submit" disabled={form.formState.isSubmitting}>
                      {form.formState.isSubmitting ? 'Adding...' : 'Add Client'}
                  </Button>
              </DialogFooter>
              </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
