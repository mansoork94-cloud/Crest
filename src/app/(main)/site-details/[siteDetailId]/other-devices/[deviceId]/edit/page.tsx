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
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { OtherDevice } from '@/lib/types';
import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';


const otherDeviceSchema = z.object({
  device: z.string().min(1, 'Device name is required'),
  brand: z.string().optional(),
  quantity: z.coerce.number().optional(),
  model: z.string().optional(),
  firmware: z.string().optional(),
});

const deviceOptions = ["Core Switch", "Distribution Switch", "Edge Switch", "UPS", "Rack", "Screen", "VMS"];


export default function EditOtherDevicePage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string; deviceId: string }>();
  const { siteDetailId, deviceId } = params;
  const { toast } = useToast();
  const [openDevicePopover, setOpenDevicePopover] = useState(false);

  const deviceRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'siteDetails', siteDetailId, 'otherDevices', deviceId);
  }, [firestore, siteDetailId, deviceId]);
  const { data: deviceData, isLoading: isDeviceLoading } = useDoc<OtherDevice>(deviceRef);

  const form = useForm<z.infer<typeof otherDeviceSchema>>({
    resolver: zodResolver(otherDeviceSchema),
    defaultValues: {},
  });
  
  const device = form.watch('device');

  useEffect(() => {
    if (device === 'VMS') {
      form.setValue('quantity', undefined);
    }
  }, [device, form]);

  useEffect(() => {
      if (deviceData) {
          form.reset(deviceData);
      }
  }, [deviceData, form]);

  function onSubmit(values: z.infer<typeof otherDeviceSchema>) {
    if (!firestore || !deviceRef) return;

    updateDocumentNonBlocking(deviceRef, values);
    
    toast({
      title: 'Device Updated',
      description: `The device details have been updated.`,
    });
    router.push(`/site-details/${siteDetailId}`);
  }

  if (isDeviceLoading) {
      return <Skeleton className="h-screen w-full" />
  }

  if (!deviceData) {
      return <div>Device not found</div>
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
                <CardTitle className="font-headline text-2xl">Edit Device</CardTitle>
                <CardDescription>
                    Update details for {deviceData.device}.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                    <div className="grid grid-cols-1 md:grid-cols-9 gap-4">
                        <FormField
                            control={form.control}
                            name="device"
                            render={({ field }) => (
                            <FormItem className="flex flex-col md:col-span-2">
                                <FormLabel>Device</FormLabel>
                                <Popover open={openDevicePopover} onOpenChange={setOpenDevicePopover}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                            >
                                                {field.value
                                                    ? deviceOptions.find(
                                                        (device) => device === field.value
                                                    )
                                                    : "Select device"}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search device..." />
                                            <CommandList>
                                                <CommandEmpty>No device found.</CommandEmpty>
                                                <CommandGroup>
                                                    {deviceOptions.map((device) => (
                                                        <CommandItem
                                                            value={device}
                                                            key={device}
                                                            onSelect={() => {
                                                                form.setValue("device", device === field.value ? "" : device)
                                                                setOpenDevicePopover(false)
                                                            }}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    device === field.value
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
                                                                )}
                                                            />
                                                            {device}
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
                        <FormField control={form.control} name="quantity" render={({ field }) => (
                            <FormItem className="md:col-span-1"><FormLabel>Quantity</FormLabel><FormControl><Input type="number" {...field} disabled={device === 'VMS'} /></FormControl><FormMessage /></FormItem>
                        )} />
                         <FormField control={form.control} name="brand" render={({ field }) => (
                            <FormItem className="md:col-span-2"><FormLabel>Brand</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="model" render={({ field }) => (
                            <FormItem className="md:col-span-2"><FormLabel>Model</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="firmware" render={({ field }) => (
                            <FormItem className="md:col-span-2">
                                <FormLabel>{device === 'Rack' ? 'Size by U' : device === 'Screen' ? 'Screen Size' : 'Firmware Version'}</FormLabel>
                                <FormControl><Input {...field} placeholder={device === 'Rack' ? 'e.g. 42' : device === 'Screen' ? 'e.g. 55"' : ''} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                    </div>
                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
  );
}
