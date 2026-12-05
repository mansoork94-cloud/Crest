'use client';

import { useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter, useParams } from 'next/navigation';
import { collection, doc, query, where } from 'firebase/firestore';
import { useFirestore, useCollection, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { apiDeleteDoc, apiUpdateDoc, apiAddDoc } from '@/lib/api-mutations';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, GeneralTool } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2, Plus, Trash2, UserCheck } from 'lucide-react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const userAssetsSchema = z.object({
  tools: z.array(
    z.object({
      id: z.string().optional(),
      assetType: z.string().min(1, 'Asset name is required.'),
      brand: z.string().optional(),
      modelNumber: z.string().optional(),
      serialNumber: z.string().optional(),
      quantity: z.coerce.number().min(1, 'Min 1'),
      projectId: z.string().optional(),
      condition: z.enum(['Good', 'Fair', 'Needs Repair', 'Damaged']).default('Good'),
      description: z.string().optional(),
    })
  ),
});

export default function UserAssetsPage() {
  const router = useRouter();
  const params = useParams<{ userId: string }>();
  const userId = params.userId as string;
  const firestore = useFirestore();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects: allProjects } = useProjects();

  useEffect(() => {
    if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
      router.push('/tools-and-assets');
    }
  }, [profile, isAuthLoading, router]);

  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !userId) return null;
    return doc(firestore, 'users', userId);
  }, [firestore, userId]);
  const { data: user, isLoading: isUserLoading } = useDoc<UserProfile>(userDocRef);

  const toolsQuery = useMemoFirebase(() => {
    return firestore && userId
      ? query(collection(firestore, 'generalTools'), where('assignedToUid', '==', userId))
      : null;
  }, [firestore, userId]);
  const { data: initialAssets, isLoading: isAssetsLoading } = useCollection<GeneralTool>(toolsQuery);

  const form = useForm<z.infer<typeof userAssetsSchema>>({
    resolver: zodResolver(userAssetsSchema),
    defaultValues: { tools: [] },
  });

  useLeavePrompt(form.formState.isDirty);

  useEffect(() => {
    if (initialAssets) {
      const validCond = ['Good', 'Fair', 'Needs Repair', 'Damaged'];
      form.reset({
        tools: initialAssets.map((a) => ({
          id: a.id,
          assetType: a.assetType,
          brand: a.brand || '',
          modelNumber: a.modelNumber || '',
          serialNumber: a.serialNumber || '',
          quantity: a.quantity || 1,
          projectId: a.projectId || 'none',
          condition: (a.condition && validCond.includes(a.condition) ? a.condition : 'Good') as any,
          description: a.description || '',
        })),
      });
    }
  }, [initialAssets, form]);

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'tools',
  });

  async function onSubmit(values: z.infer<typeof userAssetsSchema>) {
    if (!user) return;
    const initialAssetIds = initialAssets?.map((a) => a.id) || [];
    const finalAssetIds = values.tools.map((t) => t.id).filter(Boolean);

    const deletePromises = initialAssetIds
      .filter((id) => !finalAssetIds.includes(id as string))
      .map((id) => apiDeleteDoc(`generalTools/${id}`));

    const savePromises = values.tools.map((tool) => {
      const proj =
        tool.projectId && tool.projectId !== 'none'
          ? (allProjects || []).find((p) => p.id === tool.projectId)
          : null;

      const dataToSave = {
        assetType: tool.assetType.trim(),
        brand: tool.brand?.trim() || null,
        modelNumber: tool.modelNumber?.trim() || null,
        serialNumber: tool.serialNumber?.trim() || null,
        quantity: Math.max(1, Number(tool.quantity) || 1),
        condition: tool.condition || 'Good',
        status:
          tool.condition === 'Damaged'
            ? 'Damaged'
            : tool.condition === 'Needs Repair'
              ? 'Maintenance'
              : 'In Use',
        description: tool.description?.trim() || null,
        toolType: proj ? ('project' as const) : ('personal' as const),
        projectId: proj ? proj.id : null,
        projectName: proj ? proj.name : null,
        assignedToUid: userId,
        assignedToName: user.displayName || user.email,
      };

      if (tool.id) {
        return apiUpdateDoc(`generalTools/${tool.id}`, dataToSave);
      }
      return apiAddDoc('generalTools', {
        ...dataToSave,
        assignedDate: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      });
    });

    await Promise.all([...deletePromises, ...savePromises]);

    toast({
      title: 'Staff Kit Updated',
      description: `Equipment custody for ${user.displayName || user.email} has been updated.`,
    });
    form.reset(values);
    router.push('/tools-and-assets');
  }

  const isLoading = isUserLoading || isAssetsLoading || isAuthLoading;

  if (isLoading || (profile && profile.role !== 'admin' && profile.role !== 'manager')) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Staff Member Not Found"
          subtitle="The requested staff profile could not be loaded."
          icon={<UserCheck className="h-5 w-5" />}
          actions={
            <Button type="button" variant="outline" onClick={() => router.back()} className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={`Manage Kit — ${user.displayName || user.email}`}
        subtitle="Add, update, or link this staff member's tools to specific projects."
        badge={`${fields.length} Items`}
        icon={<UserCheck className="h-5 w-5" />}
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => router.back()}
            className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">
                    Assigned Equipment &amp; Tools
                  </CardTitle>
                  <CardDescription className="text-xs text-gray-500">
                    Manage personal kit and project-allocated assets for {user.displayName || user.email}.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-5">
              <div className="rounded-lg border border-gray-200/80 overflow-x-auto bg-white">
                <Table>
                  <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                    <TableRow className="hover:bg-transparent border-none">
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Tool / Asset *</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Project</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Brand / Model</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Serial</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-20">Qty</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-32">Condition</TableHead>
                      <TableHead className="w-10 h-9"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fields.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-6 text-xs text-gray-400">
                          No tools currently issued to this staff member. Click &quot;Add Tool Row&quot; below.
                        </TableCell>
                      </TableRow>
                    ) : (
                      fields.map((field, index) => (
                        <TableRow key={field.id}>
                          <TableCell className="py-2">
                            <FormField
                              control={form.control}
                              name={`tools.${index}.assetType`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormControl>
                                    <Input placeholder="e.g. Drill / Ladder" {...field} className="h-8 text-xs" />
                                  </FormControl>
                                  <FormMessage className="text-[10px]" />
                                </FormItem>
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-2">
                            <FormField
                              control={form.control}
                              name={`tools.${index}.projectId`}
                              render={({ field }) => (
                                <FormItem>
                                  <Select onValueChange={field.onChange} value={field.value || 'none'}>
                                    <FormControl>
                                      <SelectTrigger className="h-8 text-xs min-w-[150px]">
                                        <SelectValue />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="none" className="text-xs">Personal Kit</SelectItem>
                                      {(allProjects || []).map((proj) => (
                                        <SelectItem key={proj.id} value={proj.id} className="text-xs">
                                          {proj.name}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </FormItem>
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-2">
                            <FormField
                              control={form.control}
                              name={`tools.${index}.brand`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormControl>
                                    <Input placeholder="Brand" {...field} className="h-8 text-xs" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-2">
                            <FormField
                              control={form.control}
                              name={`tools.${index}.serialNumber`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormControl>
                                    <Input placeholder="SN" {...field} className="h-8 text-xs font-mono" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-2">
                            <FormField
                              control={form.control}
                              name={`tools.${index}.quantity`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormControl>
                                    <Input type="number" min={1} {...field} className="h-8 text-xs w-16" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-2">
                            <FormField
                              control={form.control}
                              name={`tools.${index}.condition`}
                              render={({ field }) => (
                                <FormItem>
                                  <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl>
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="Good" className="text-xs">Good</SelectItem>
                                      <SelectItem value="Fair" className="text-xs">Fair</SelectItem>
                                      <SelectItem value="Needs Repair" className="text-xs">Needs Repair</SelectItem>
                                      <SelectItem value="Damaged" className="text-xs">Damaged</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </FormItem>
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-2 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => remove(index)}
                              className="h-7 w-7 text-red-500 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="flex items-center justify-between pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    append({
                      assetType: '',
                      brand: '',
                      modelNumber: '',
                      serialNumber: '',
                      quantity: 1,
                      projectId: 'none',
                      condition: 'Good',
                      description: '',
                    })
                  }
                  className="h-8 px-3 text-xs font-semibold gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Tool Row
                </Button>

                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => router.back()}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={form.formState.isSubmitting}
                    className="bg-[#2e5b3e] hover:bg-[#234730]"
                  >
                    {form.formState.isSubmitting && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                    Save Custody Kit
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
