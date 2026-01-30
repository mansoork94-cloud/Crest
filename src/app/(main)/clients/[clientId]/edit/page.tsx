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
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import type { Client } from '@/lib/types';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';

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

export default function EditClientPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ clientId: string }>();
  const clientId = params.clientId;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [openEmiratesPopover, setOpenEmiratesPopover] = useState(false);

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
      });
    }
  }, [client, form]);

  function onSubmit(values: z.infer<typeof clientSchema>) {
    if (!firestore || !client) return;
    const clientDocRef = doc(firestore, 'clients', client.id);
    
    updateDocumentNonBlocking(clientDocRef, values);
    toast({
      title: 'Client Updated',
      description: 'The client details have been saved.',
    });
    router.push('/clients');
  }
  
  const isLoading = isClientLoading || isAuthLoading;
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
                                    <FormControl>
                                    <Input placeholder="Acme Inc." {...field} />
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
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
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
                        <div className="flex justify-end pt-4">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </div>
  );
}