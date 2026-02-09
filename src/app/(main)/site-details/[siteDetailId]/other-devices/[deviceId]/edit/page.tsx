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
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { OtherDevice } from '@/lib/types';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

const otherDeviceSchema = z.object({
  device: z.string().min(1, 'Device name is required'),
  brand: z.string().optional(),
  model: z.string().optional(),
  firmware: z.string().optional(),
});

export default function EditOtherDevicePage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string; deviceId: string }>();
  const { siteDetailId, deviceId } = params;
  const { toast } = useToast();

  const deviceRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'siteDetails', siteDetailId, 'otherDevices', deviceId);
  }, [firestore, siteDetailId, deviceId]);
  const { data: device, isLoading: isDeviceLoading } = useDoc<OtherDevice>(deviceRef);

  const form = useForm<z.infer<typeof otherDeviceSchema>>({
    resolver: zodResolver(otherDeviceSchema),
    defaultValues: {},
  });
  
  useEffect(() => {
      if (device) {
          form.reset(device);
      }
  }, [device, form]);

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

  if (!device) {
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
                    Update details for {device.device}.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="device" render={({ field }) => (
                            <FormItem><FormLabel>Device</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                         <FormField control={form.control} name="brand" render={({ field }) => (
                            <FormItem><FormLabel>Brand</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="model" render={({ field }) => (
                            <FormItem><FormLabel>Model</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="firmware" render={({ field }) => (
                            <FormItem><FormLabel>Firmware Version</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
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
