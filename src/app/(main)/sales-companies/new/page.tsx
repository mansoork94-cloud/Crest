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
import { useFirestore, addDocumentNonBlocking } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useState } from 'react';

const salesCompanySchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters.' }),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional(),
  address: z.string().optional(),
  website: z.string().url().optional().or(z.literal('')),
  sector: z.enum(['Education', 'Hospitality', 'Government', 'Residential'], { required_error: 'Please select a sector.' }),
  notes: z.string().optional(),
});

const sectors = ['Education', 'Hospitality', 'Government', 'Residential'];

export default function NewSalesCompanyPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const [openSectorPopover, setOpenSectorPopover] = useState(false);

  const form = useForm<z.infer<typeof salesCompanySchema>>({
    resolver: zodResolver(salesCompanySchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      address: '',
      website: '',
      notes: '',
    },
  });

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof salesCompanySchema>) {
    if (!firestore) return;
    
    await new Promise(resolve => setTimeout(resolve, 800));

    const colRef = collection(firestore, 'salesCompanies');
    const now = new Date().toISOString();

    addDocumentNonBlocking(colRef, {
      ...values,
      createdAt: now,
    });
    
    toast({ title: 'Company Added', description: `"${values.name}" has been added to the sales database.` });
    form.reset();
    router.push('/sales-companies');
  }

  return (
    <div className="max-w-2xl mx-auto">
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/sales-companies">
                <ArrowLeft className="mr-2 h-4 w-4" /> Back to Companies
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Register Sales Company</CardTitle>
                <CardDescription>Add a new organization to the sales database.</CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Company Name</FormLabel>
                                <FormControl><Input placeholder="Acme Corp" {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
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
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn(
                                                        "w-full justify-between h-10 px-3 font-normal",
                                                        !field.value && "text-muted-foreground"
                                                    )}
                                                >
                                                    {field.value
                                                        ? sectors.find((s) => s === field.value)
                                                        : "Select sector"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                            <Command>
                                                <CommandInput placeholder="Search sector..." />
                                                <CommandList>
                                                    <CommandEmpty>No sector found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {sectors.map((s) => (
                                                            <CommandItem
                                                                value={s}
                                                                key={s}
                                                                onSelect={() => {
                                                                    form.setValue("sector", s as any, { shouldDirty: true })
                                                                    setOpenSectorPopover(false)
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        "mr-2 h-4 w-4",
                                                                        s === field.value
                                                                            ? "opacity-100"
                                                                            : "opacity-0"
                                                                    )}
                                                                />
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
                                    <FormLabel>Email</FormLabel>
                                    <FormControl><Input placeholder="contact@company.com" {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <FormField
                                control={form.control}
                                name="phone"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Phone</FormLabel>
                                    <FormControl><Input placeholder="+971..." {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="website"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Website</FormLabel>
                                    <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                        <FormField
                            control={form.control}
                            name="address"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Address</FormLabel>
                                <FormControl><Input placeholder="Office Location..." {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Discovery Notes</FormLabel>
                                <FormControl><Textarea placeholder="Initial conversation details..." {...field} rows={4} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="flex justify-end pt-4">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Create Record
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </div>
  );
}
