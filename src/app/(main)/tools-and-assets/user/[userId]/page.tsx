'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useFirestore, useCollection, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { collection, writeBatch, doc, query, where } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, PlusCircle, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, GeneralTool } from '@/lib/types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { useEffect, useMemo } from 'react';

const toolRowSchema = z.object({
  id: z.string().optional(), // Existing tools will have an ID
  assetType: z.string().min(1, { message: 'Required' }),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  quantity: z.coerce.number().min(1, { message: 'Minimum 1' }),
  description: z.string().optional(),
});

const userAssetsSchema = z.object({
  tools: z.array(toolRowSchema),
});

export default function UserAssetsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ userId: string }>();
  const { userId } = params;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();

  useEffect(() => {
    if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
        router.push('/dashboard');
    }
  }, [profile, isAuthLoading, router]);

  const userRef = useMemoFirebase(() => (firestore ? doc(firestore, 'users', userId) : null), [firestore, userId]);
  const { data: user, isLoading: isUserLoading } = useDoc<UserProfile>(userRef);

  const assetsQuery = useMemoFirebase(() => (
      firestore && userId ? query(collection(firestore, 'generalTools'), where('assignedToUid', '==', userId)) : null
  ), [firestore, userId]);
  const { data: initialAssets, isLoading: areAssetsLoading } = useCollection<GeneralTool>(assetsQuery);

  const form = useForm<z.infer<typeof userAssetsSchema>>({
    resolver: zodResolver(userAssetsSchema),
    defaultValues: {
      tools: [],
    },
  });
  
  useEffect(() => {
    if (initialAssets) {
      form.reset({
        tools: initialAssets.map(asset => ({
          id: asset.id,
          assetType: asset.assetType,
          brand: asset.brand || '',
          modelNumber: asset.modelNumber || '',
          quantity: asset.quantity || 1,
          description: asset.description || '',
        }))
      });
    }
  }, [initialAssets, form]);


  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "tools"
  });

  async function onSubmit(values: z.infer<typeof userAssetsSchema>) {
    if (!firestore || !user) return;
    
    const batch = writeBatch(firestore);
    const toolsCollectionRef = collection(firestore, 'generalTools');

    const initialAssetIds = initialAssets?.map(a => a.id) || [];
    const finalAssetIds = values.tools.map(t => t.id).filter(Boolean);

    // Delete assets that are no longer in the list
    initialAssetIds.forEach(id => {
        if (!finalAssetIds.includes(id)) {
            batch.delete(doc(toolsCollectionRef, id));
        }
    });

    values.tools.forEach(tool => {
        const dataToSave = {
            assetType: tool.assetType,
            brand: tool.brand || null,
            modelNumber: tool.modelNumber || null,
            quantity: Math.max(1, Number(tool.quantity) || 1),
            description: tool.description || null,
            toolType: 'personal' as const,
            assignedToUid: userId,
            assignedToName: user.displayName || user.email,
        };

        if (tool.id) {
            // Update existing asset
            batch.update(doc(toolsCollectionRef, tool.id), dataToSave);
        } else {
            // Create new asset
            batch.set(doc(toolsCollectionRef), { ...dataToSave, createdAt: new Date().toISOString() });
        }
    });
    
    await batch.commit();

    toast({
      title: 'Assets Updated',
      description: `Assets for ${user.displayName || user.email} have been updated.`,
    });
    router.push('/tools-and-assets');
  }

  const isLoading = isUserLoading || areAssetsLoading || isAuthLoading;

  if (isLoading || (profile && profile.role !== 'admin' && profile.role !== 'manager')) {
    return <Skeleton className="h-screen w-full" />;
  }
  
  if (!user) {
    return <div>User not found.</div>
  }

  return (
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/tools-and-assets">
                <ArrowLeft />
                Back to Tools & Assets
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Manage Assets for {user.displayName}</CardTitle>
                <CardDescription>
                    Add, edit, or remove personal assets assigned to this user.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Asset Type</TableHead>
                                    <TableHead>Brand</TableHead>
                                    <TableHead>Model Number</TableHead>
                                    <TableHead>Qty</TableHead>
                                    <TableHead>Description</TableHead>
                                    <TableHead className="w-[50px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {fields.map((field, index) => (
                                    <TableRow key={field.id}>
                                        <TableCell>
                                            <FormField control={form.control} name={`tools.${index}.assetType`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`tools.${index}.brand`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`tools.${index}.modelNumber`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`tools.${index}.quantity`} render={({ field }) => (<FormItem><FormControl><Input type="number" min="1" {...field} className="w-20" /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`tools.${index}.description`} render={({ field }) => (<FormItem><FormControl><Input {...field} placeholder="Notes..." /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)}>
                                                <Trash2 className="h-4 w-4" />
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
                        onClick={() => append({ assetType: '', brand: '', modelNumber: '', quantity: 1, description: '' })}
                    >
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Add Row
                    </Button>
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
