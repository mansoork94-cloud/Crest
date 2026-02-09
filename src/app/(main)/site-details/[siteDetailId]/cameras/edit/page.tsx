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
import type { Camera } from '@/lib/types';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

const cameraSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  level: z.string().optional(),
  drawingNumber: z.string().optional(),
  brand: z.string().optional(),
  model: z.string().optional(),
  ipAddress: z.string().min(1, 'IP Address is required'),
  nvr: z.string().optional(),
  frameRate: z.coerce.number().optional(),
  bitrate: z.coerce.number().optional(),
  encoding: z.string().optional(),
  resolution: z.string().optional(),
  location: z.string().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
});

export default function EditCameraPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string; cameraId: string }>();
  const { siteDetailId, cameraId } = params;
  const { toast } = useToast();

  const cameraRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'siteDetails', siteDetailId, 'cameras', cameraId);
  }, [firestore, siteDetailId, cameraId]);
  const { data: camera, isLoading } = useDoc<Camera>(cameraRef);

  const form = useForm<z.infer<typeof cameraSchema>>({
    resolver: zodResolver(cameraSchema),
    defaultValues: {},
  });
  
  useEffect(() => {
      if (camera) {
          form.reset(camera);
      }
  }, [camera, form]);

  function onSubmit(values: z.infer<typeof cameraSchema>) {
    if (!firestore || !cameraRef) return;

    updateDocumentNonBlocking(cameraRef, values);
    
    toast({
      title: 'Camera Updated',
      description: `The camera details have been updated.`,
    });
    router.push(`/site-details/${siteDetailId}`);
  }

  if (isLoading) {
      return <Skeleton className="h-screen w-full" />
  }

  if (!camera) {
      return <div>Camera not found</div>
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
                <CardTitle className="font-headline text-2xl">Edit Camera</CardTitle>
                <CardDescription>
                    Update details for {camera.name}.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                     <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FormField control={form.control} name="name" render={({ field }) => (
                            <FormItem><FormLabel>Camera Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="level" render={({ field }) => (
                            <FormItem><FormLabel>Camera Level</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="drawingNumber" render={({ field }) => (
                            <FormItem><FormLabel>Drawing Number</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="brand" render={({ field }) => (
                            <FormItem><FormLabel>Brand</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="model" render={({ field }) => (
                            <FormItem><FormLabel>Model</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="ipAddress" render={({ field }) => (
                            <FormItem><FormLabel>IP Address</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="nvr" render={({ field }) => (
                            <FormItem><FormLabel>NVR</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="frameRate" render={({ field }) => (
                            <FormItem><FormLabel>Frame Rate (fps)</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="bitrate" render={({ field }) => (
                            <FormItem><FormLabel>Bitrate (kbps)</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="encoding" render={({ field }) => (
                            <FormItem><FormLabel>Encoding</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                         <FormField control={form.control} name="resolution" render={({ field }) => (
                            <FormItem><FormLabel>Resolution</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="location" render={({ field }) => (
                            <FormItem><FormLabel>Camera Location</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                         <FormField control={form.control} name="username" render={({ field }) => (
                            <FormItem><FormLabel>Username</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="password" render={({ field }) => (
                            <FormItem><FormLabel>Password</FormLabel><FormControl><Input type="password" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>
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
