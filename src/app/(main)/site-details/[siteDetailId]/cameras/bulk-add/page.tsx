'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, PlusCircle, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { SiteDetail, CameraBrand, Camera } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const cameraRowSchema = z.object({
  name: z.string().min(1, 'Required'),
  ipAddress: z.string().optional(),
  brand: z.string().optional(),
  model: z.string().optional(),
  nvr: z.string().optional(),
});

const bulkAddSchema = z.object({
  cameras: z.array(cameraRowSchema).min(1, 'Please add at least one camera.'),
});

export default function BulkAddCamerasPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ siteDetailId: string }>();
  const { siteDetailId } = params;
  const { toast } = useToast();

  const siteDetailRef = useMemoFirebase(() => (firestore ? doc(firestore, 'siteDetails', siteDetailId) : null), [firestore, siteDetailId]);
  const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

  const brandsCollectionRef = useMemoFirebase(() => (firestore ? collection(firestore, 'cameraBrands') : null), [firestore]);
  const { data: cameraBrands, isLoading: areBrandsLoading } = useCollection<CameraBrand>(brandsCollectionRef);

  const camerasCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'siteDetails', siteDetailId, 'cameras');
  }, [firestore, siteDetailId]);
  const { data: existingCameras, isLoading: areCamerasLoading } = useCollection<Camera>(camerasCollectionRef);

  const form = useForm<z.infer<typeof bulkAddSchema>>({
    resolver: zodResolver(bulkAddSchema),
    defaultValues: {
      cameras: [{ name: '', ipAddress: '', brand: '', model: '', nvr: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "cameras"
  });

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof bulkAddSchema>) {
    if (!firestore) return;

    const names = new Set<string>();
    const ipAddresses = new Set<string>();

    for (const camera of values.cameras) {
      const cameraNameLower = camera.name.toLowerCase();
      // Check for duplicates within the form
      if (names.has(cameraNameLower)) {
        toast({ variant: 'destructive', title: 'Duplicate Name', description: `Duplicate camera name found in the form: ${camera.name}` });
        return;
      }
      names.add(cameraNameLower);

      if (camera.ipAddress) {
        if (ipAddresses.has(camera.ipAddress)) {
          toast({ variant: 'destructive', title: 'Duplicate IP Address', description: `Duplicate IP address found in the form: ${camera.ipAddress}` });
          return;
        }
        ipAddresses.add(camera.ipAddress);
      }


      // Check against existing cameras in the database
      if (existingCameras?.some(c => c.name.toLowerCase() === cameraNameLower)) {
        toast({ variant: 'destructive', title: 'Duplicate Name', description: `A camera with the name "${camera.name}" already exists for this site.` });
        return;
      }

      if (camera.ipAddress && existingCameras?.some(c => c.ipAddress === camera.ipAddress)) {
        toast({ variant: 'destructive', title: 'Duplicate IP Address', description: `A camera with the IP address "${camera.ipAddress}" already exists for this site.` });
        return;
      }
    }

    const batch = writeBatch(firestore);
    const camerasCollectionRef = collection(firestore, 'siteDetails', siteDetailId, 'cameras');

    values.cameras.forEach(camera => {
      const newCameraRef = doc(camerasCollectionRef);
      
      // Cleanup undefined to prevent FirebaseError
      const dataToSave = Object.fromEntries(
        Object.entries(camera).filter(([_, v]) => v !== undefined)
      );
      
      batch.set(newCameraRef, dataToSave);
    });

    try {
      await batch.commit();
      toast({
        title: `${values.cameras.length} camera(s) added successfully.`,
      });
      router.push(`/site-details/${siteDetailId}`);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error adding cameras',
        description: error.message,
      });
    }
  }

  const isLoading = isSiteDetailLoading || areBrandsLoading || areCamerasLoading;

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
                <CardTitle className="font-headline text-2xl">Bulk Add Cameras</CardTitle>
                <CardDescription>
                    Add multiple cameras to the site at once.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Camera Name</TableHead>
                                    <TableHead>IP Address</TableHead>
                                    <TableHead>Brand</TableHead>
                                    <TableHead>Model</TableHead>
                                    <TableHead>NVR</TableHead>
                                    <TableHead className="w-[50px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {fields.map((field, index) => (
                                    <TableRow key={field.id}>
                                        <TableCell>
                                            <FormField control={form.control} name={`cameras.${index}.name`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`cameras.${index}.ipAddress`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`cameras.${index}.brand`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`cameras.${index}.model`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`cameras.${index}.nvr`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)} disabled={fields.length <= 1}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                     <Button
                        type="button"
                        variant="outline"
                        onClick={() => append({ name: '', ipAddress: '', brand: '', model: '', nvr: '' })}
                    >
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Add Row
                    </Button>
                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Adding...' : 'Add All Cameras'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
  );
}
