'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { useFirestore, useCollection, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import { apiDeleteDoc, apiUpdateDoc, apiAddDoc } from '@/lib/api-mutations';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Plus, Trash2, UserCheck, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, GeneralTool } from '@/lib/types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { useEffect } from 'react';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const userAssetsSchema = z.object({
  tools: z.array(z.object({
    id: z.string().optional(),
    assetType: z.string().min(1, 'Asset type is required.'),
    brand: z.string().optional(),
    modelNumber: z.string().optional(),
    quantity: z.coerce.number().min(1, 'Quantity must be at least 1.'),
    description: z.string().optional(),
  }))
});

export default function UserAssetsPage() {
  const router = useRouter();
  const params = useParams<{ userId: string }>();
  const userId = params.userId as string;
  const firestore = useFirestore();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();

  useEffect(() => {
    if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
        router.push('/dashboard');
    }
  }, [profile, isAuthLoading, router]);

  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !userId) return null;
    return doc(firestore, 'users', userId);
  }, [firestore, userId]);
  const { data: user, isLoading: isUserLoading } = useDoc<UserProfile>(userDocRef);

  const toolsQuery = useMemoFirebase(() => {
    return firestore && userId ? query(collection(firestore, 'generalTools'), where('assignedToUid', '==', userId)) : null
  }, [firestore, userId]);
  const { data: initialAssets, isLoading: isAssetsLoading } = useCollection<GeneralTool>(toolsQuery);

  const form = useForm<z.infer<typeof userAssetsSchema>>({
    resolver: zodResolver(userAssetsSchema),
    defaultValues: {
      tools: [],
    },
  });

  useLeavePrompt(form.formState.isDirty);

  useEffect(() => {
    if (initialAssets) {
      form.reset({
        tools: initialAssets.map(a => ({
          id: a.id,
          assetType: a.assetType,
          brand: a.brand || '',
          modelNumber: a.modelNumber || '',
          quantity: a.quantity || 1,
          description: a.description || '',
        })),
      });
    }
  }, [initialAssets, form]);

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "tools"
  });

  async function onSubmit(values: z.infer<typeof userAssetsSchema>) {
    if (!user) return;
    
    const initialAssetIds = initialAssets?.map(a => a.id) || [];
    const finalAssetIds = values.tools.map(t => t.id).filter(Boolean);

    // Delete assets that are no longer in the list
    const deletePromises = initialAssetIds
        .filter(id => !finalAssetIds.includes(id as string))
        .map(id => apiDeleteDoc(`generalTools/${id}`));

    const savePromises = values.tools.map(tool => {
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
            return apiUpdateDoc(`generalTools/${tool.id}`, dataToSave);
        } else {
            return apiAddDoc('generalTools', { ...dataToSave, createdAt: new Date().toISOString() });
        }
    });

    await Promise.all([...deletePromises, ...savePromises]);

    toast({
      title: 'Assets Updated',
      description: `Assets for ${user.displayName || user.email} have been updated.`,
    });
    form.reset(values);
    router.push('/tools-and-assets');
  }

  const isLoading = isUserLoading || isAssetsLoading || isAuthLoading;

  if (isLoading || (profile && profile.role !== 'admin' && profile.role !== 'manager')) {
    return (
      <div className="max-w-4xl mx-auto p-3 sm:p-5 space-y-5">
        <Button variant="ghost" size="sm" onClick={() => router.back()} className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors mb-2">
            <ArrowLeft className="h-4 w-4" />
            Back
        </Button>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }
  
  if (!user) {
    return <div className="p-8 text-center text-sm text-gray-500">User not found.</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5 p-3 sm:p-5 pb-12">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => router.back()}
        className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors mb-2"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Button>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4 px-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg font-bold text-gray-900">Manage Assets for {user.displayName || user.email}</CardTitle>
                  <CardDescription className="text-xs text-gray-500">Add, edit, or remove personal equipment assigned to this staff member.</CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">1</span>
                  Assigned Personal Equipment
                </h3>

                <div className="rounded-lg border border-gray-200/80 overflow-hidden bg-white mb-3">
                  <Table>
                    <TableHeader className="bg-gray-50/80">
                      <TableRow className="border-b border-gray-200/80 hover:bg-transparent">
                        <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8">Asset Type</TableHead>
                        <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8">Brand</TableHead>
                        <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8">Model Number</TableHead>
                        <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8 w-20">Qty</TableHead>
                        <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8">Description</TableHead>
                        <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8 w-10 text-right"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {fields.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-6 text-xs text-gray-400">
                            No assets assigned to this user yet. Click "Add Asset Row" to assign equipment.
                          </TableCell>
                        </TableRow>
                      ) : (
                        fields.map((field, index) => (
                          <TableRow key={field.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/50">
                            <TableCell className="py-2">
                              <FormField control={form.control} name={`tools.${index}.assetType`} render={({ field }) => (
                                <FormItem><FormControl><Input placeholder="e.g. Laptop" {...field} className="h-8 text-xs rounded-md border-gray-200 bg-white" /></FormControl><FormMessage className="text-[10px]" /></FormItem>
                              )} />
                            </TableCell>
                            <TableCell className="py-2">
                              <FormField control={form.control} name={`tools.${index}.brand`} render={({ field }) => (
                                <FormItem><FormControl><Input placeholder="Brand" {...field} className="h-8 text-xs rounded-md border-gray-200 bg-white" /></FormControl></FormItem>
                              )} />
                            </TableCell>
                            <TableCell className="py-2">
                              <FormField control={form.control} name={`tools.${index}.modelNumber`} render={({ field }) => (
                                <FormItem><FormControl><Input placeholder="Model No" {...field} className="h-8 text-xs rounded-md border-gray-200 bg-white font-mono" /></FormControl></FormItem>
                              )} />
                            </TableCell>
                            <TableCell className="py-2">
                              <FormField control={form.control} name={`tools.${index}.quantity`} render={({ field }) => (
                                <FormItem><FormControl><Input type="number" min="1" {...field} className="h-8 text-xs rounded-md border-gray-200 bg-white w-16" /></FormControl></FormItem>
                              )} />
                            </TableCell>
                            <TableCell className="py-2">
                              <FormField control={form.control} name={`tools.${index}.description`} render={({ field }) => (
                                <FormItem><FormControl><Input placeholder="Notes..." {...field} className="h-8 text-xs rounded-md border-gray-200 bg-white" /></FormControl></FormItem>
                              )} />
                            </TableCell>
                            <TableCell className="py-2 text-right">
                              <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)} className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => append({ assetType: '', brand: '', modelNumber: '', quantity: 1, description: '' })}
                  className="h-8 px-3 text-xs font-semibold rounded-lg border-gray-200 text-gray-700 hover:bg-gray-50 gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Asset Row
                </Button>
              </div>

              {/* Form Actions */}
              <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-5 mt-6">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.back()}
                  className="h-9 px-4 text-xs font-medium rounded-lg border-gray-200 hover:bg-gray-50 text-gray-700 transition-all"
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  size="sm"
                  disabled={form.formState.isSubmitting}
                  className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all flex items-center gap-2"
                >
                  {form.formState.isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Changes
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
