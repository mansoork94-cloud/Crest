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
import { useFirestore, addDocumentNonBlocking, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useState, useMemo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import type { SiteDetail, NVR } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';

const nvrSchema = z.object({
  nvrNumber: z.string().min(1, 'NVR Number is required'),
  brand: z.string().optional(),
  model: z.string().optional(),
  firmwareVersion: z.string().optional(),
  ipAddress: z.string().min(1, 'IP Address is required'),
  username: z.string().optional(),
  password: z.string().optional(),
});

export default function NewNvrPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string }>();
  const { siteDetailId } = params;
  const { toast } = useToast();
  const [openNvrNumberPopover, setOpenNvrNumberPopover] = useState(false);

  const siteDetailRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'siteDetails', siteDetailId);
  }, [firestore, siteDetailId]);
  const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

  const nvrsCollectionRef = useMemoFirebase(() => {
    if (!siteDetailRef) return null;
    return collection(siteDetailRef, 'nvrs');
  }, [siteDetailRef]);
  const { data: existingNvrs, isLoading: areNvrsLoading } = useCollection<NVR>(nvrsCollectionRef);

  const nvrOptions = useMemo(() => {
      if (!siteDetail?.totalNvrs || siteDetail.totalNvrs <= 0) {
          return [];
      }
      const allPossibleNvrs = Array.from({ length: siteDetail.totalNvrs }, (_, i) => `NVR${(i + 1).toString().padStart(2, '0')}`);
      const usedNvrs = existingNvrs?.map(nvr => nvr.nvrNumber) || [];
      return allPossibleNvrs.filter(nvr => !usedNvrs.includes(nvr));
  }, [siteDetail?.totalNvrs, existingNvrs]);

  const form = useForm<z.infer<typeof nvrSchema>>({
    resolver: zodResolver(nvrSchema),
    defaultValues: {
      nvrNumber: '',
      brand: '',
      model: '',
      firmwareVersion: '',
      ipAddress: '',
      username: '',
      password: '',
    },
  });

  function onSubmit(values: z.infer<typeof nvrSchema>) {
    if (!firestore || !siteDetailId) return;

    const nvrsCollectionRef = collection(firestore, 'siteDetails', siteDetailId, 'nvrs');
    addDocumentNonBlocking(nvrsCollectionRef, values);
    
    toast({
      title: 'NVR Added',
      description: `A new NVR has been added to the site.`,
    });
    router.push(`/site-details/${siteDetailId}`);
  }

  const isLoading = isSiteDetailLoading || areNvrsLoading;

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />
  }

  return (
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/site-details/${siteDetailId}`}>
                <ArrowLeft />
                Back to Site Detail
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Add New NVR</CardTitle>
                <CardDescription>
                    Fill in the details to add a new NVR.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="nvrNumber"
                            render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>NVR Number</FormLabel>
                                <Popover open={openNvrNumberPopover} onOpenChange={setOpenNvrNumberPopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                disabled={nvrOptions.length === 0}
                                            >
                                                {field.value || (nvrOptions.length > 0 ? "Select NVR Number" : "All NVRs assigned")}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search NVR..." />
                                            <CommandList>
                                                <CommandEmpty>No NVR number found.</CommandEmpty>
                                                <CommandGroup>
                                                    {nvrOptions.map((option) => (
                                                        <CommandItem
                                                            value={option}
                                                            key={option}
                                                            onSelect={() => {
                                                                form.setValue("nvrNumber", option === field.value ? "" : option)
                                                                setOpenNvrNumberPopover(false)
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn("mr-2 h-4 w-4", option === field.value ? "opacity-100" : "opacity-0")}
                                                            />
                                                            {option}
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
                         <FormField control={form.control} name="ipAddress" render={({ field }) => (
                            <FormItem><FormLabel>IP Address</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FormField control={form.control} name="brand" render={({ field }) => (
                            <FormItem><FormLabel>Brand</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="model" render={({ field }) => (
                            <FormItem><FormLabel>Model</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="firmwareVersion" render={({ field }) => (
                            <FormItem><FormLabel>Firmware Version</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="username" render={({ field }) => (
                            <FormItem><FormLabel>Username</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="password" render={({ field }) => (
                            <FormItem><FormLabel>Password</FormLabel><FormControl><Input type="text" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Creating...' : 'Add NVR'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
  );
}
