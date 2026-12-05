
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
import { ArrowLeft, PlusCircle, Trash2, Video } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { SiteDetail, CameraBrand, Camera } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const cameraRowSchema = z.object({
  name: z.string().min(1, 'Required'),
  ipAddress: z.string().min(1, 'Required'),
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
    if (!firestore || !camerasCollectionRef) return;

    const names = new Set<string>();
    const ipAddresses = new Set<string>();

    for (const camera of values.cameras) {
      const cameraNameLower = camera.name.toLowerCase();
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

    values.cameras.forEach(camera => {
      const newCameraRef = doc(camerasCollectionRef);
      const dataToSave = Object.fromEntries(
        Object.entries(camera).filter(([_, v]) => v !== undefined)
      );
      batch.set(newCameraRef, dataToSave);
    });

    try {
      await batch.commit();
      
      let description = `${values.cameras.length} camera(s) imported successfully.`;
      if (duplicates.length > 0) {
        description += ` ${duplicates.length} duplicate(s) were skipped.`;
      }

      toast({
        title: 'Import Complete',
        description: description,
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
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Bulk Add Cameras"
        subtitle={`Add multiple cameras to ${siteDetail?.name || 'this site'} at once.`}
        badge={`${fields.length} Row${fields.length === 1 ? '' : 's'}`}
        icon={<Video className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            onClick={() => router.back()}
            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Button>
        }
      />

      <Form {...form}>
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-row items-center justify-between">
                <div>
                    <CardTitle className="text-base font-bold text-gray-900">Camera Entries</CardTitle>
                    <CardDescription className="text-xs text-gray-500">
                        Enter camera details row by row and save in a single batch.
                    </CardDescription>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 hover:text-[#52ab76] rounded-lg"
                    onClick={() => append({ name: '', ipAddress: '', brand: '', model: '', nvr: '' })}
                >
                    <PlusCircle className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" />
                    Add Row
                </Button>
            </CardHeader>
            <CardContent className="p-4 sm:p-5">
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                    <div className="rounded-xl border border-gray-100 overflow-hidden">
                        <Table>
                            <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                <TableRow className="hover:bg-transparent border-none">
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Camera Name</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">IP Address</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Brand</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Model</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">NVR</TableHead>
                                    <TableHead className="w-[50px] text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {fields.map((field, index) => (
                                    <TableRow key={field.id} className="hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80">
                                        <TableCell>
                                            <FormField control={form.control} name={`cameras.${index}.name`} render={({ field }) => (<FormItem><FormControl><Input {...field} className="h-9 text-xs rounded-lg border-gray-200 bg-white" /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`cameras.${index}.ipAddress`} render={({ field }) => (<FormItem><FormControl><Input {...field} className="h-9 text-xs font-mono rounded-lg border-gray-200 bg-white" /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`cameras.${index}.brand`} render={({ field }) => (<FormItem><FormControl><Input {...field} className="h-9 text-xs rounded-lg border-gray-200 bg-white" /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`cameras.${index}.model`} render={({ field }) => (<FormItem><FormControl><Input {...field} className="h-9 text-xs rounded-lg border-gray-200 bg-white" /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`cameras.${index}.nvr`} render={({ field }) => (<FormItem><FormControl><Input {...field} className="h-9 text-xs rounded-lg border-gray-200 bg-white" /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)} disabled={fields.length <= 1} className="h-8 w-8 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg">
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <div className="flex justify-end pt-3 border-t border-gray-100">
                        <Button type="submit" disabled={form.formState.isSubmitting} className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg h-9 px-6 text-xs font-bold shadow-xs transition-colors">
                            {form.formState.isSubmitting ? 'Adding...' : 'Add All Cameras'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
      </Form>
    </div>
  );
}
