'use client';

import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter, useParams } from 'next/navigation';
import { collection, doc } from 'firebase/firestore';
import { useFirestore, useDoc, useMemoFirebase, useCollection, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { apiUpdateDoc } from '@/lib/api-mutations';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useToast } from '@/hooks/use-toast';
import type { GeneralTool, Project, UserProfile } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2, Wrench } from 'lucide-react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const editToolSchema = z.object({
  assetType: z.string().min(1, 'Asset name is required.'),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  serialNumber: z.string().optional(),
  quantity: z.coerce.number().min(1, 'Quantity must be at least 1.'),
  status: z.enum(['Available', 'In Use', 'Maintenance', 'Damaged']),
  condition: z.enum(['Good', 'Fair', 'Needs Repair', 'Damaged']),
  projectId: z.string().optional(),
  assignedToUid: z.string().optional(),
  assignedDate: z.string().optional(),
  returnDate: z.string().optional(),
  description: z.string().optional(),
});

function getProjectMemberUids(project?: Project | null): string[] {
  if (!project) return [];
  const uids = new Set<string>();
  const addFrom = (arr: any) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (typeof item === 'string' && item) uids.add(item);
      else if (item?.uid) uids.add(item.uid);
      else if (item?.id) uids.add(item.id);
    }
  };
  addFrom((project as any).memberUids);
  addFrom((project as any).members);
  if (Array.isArray((project as any).projectSites)) {
    for (const site of (project as any).projectSites) {
      addFrom(site?.memberUids);
      addFrom(site?.members);
    }
  }
  return Array.from(uids);
}

export default function EditGeneralToolPage() {
  const router = useRouter();
  const params = useParams();
  const toolId = params.toolId as string;
  const firestore = useFirestore();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects: allProjects, isLoading: isProjectsLoading } = useProjects();

  const canManage = useMemo(
    () => profile?.role === 'admin' || profile?.role === 'manager',
    [profile]
  );

  const toolRef = useMemoFirebase(() => {
    if (!firestore || !toolId) return null;
    return doc(firestore, 'generalTools', toolId);
  }, [firestore, toolId]);
  const { data: tool, isLoading: isToolLoading } = useDoc<GeneralTool>(toolRef);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const activeStaff = useMemo(
    () =>
      (allUsers || [])
        .filter((u) => u.status !== 'disabled' && u.role !== 'client')
        .sort((a, b) => (a.displayName || a.email || '').localeCompare(b.displayName || b.email || '')),
    [allUsers]
  );

  const form = useForm<z.infer<typeof editToolSchema>>({
    resolver: zodResolver(editToolSchema),
    defaultValues: {
      assetType: '',
      brand: '',
      modelNumber: '',
      serialNumber: '',
      quantity: 1,
      status: 'Available',
      condition: 'Good',
      projectId: 'none',
      assignedToUid: 'none',
      assignedDate: '',
      returnDate: '',
      description: '',
    },
  });

  useLeavePrompt(form.formState.isDirty && canManage);

  useEffect(() => {
    if (!tool) return;
    const validStatuses = ['Available', 'In Use', 'Maintenance', 'Damaged'];
    const validConditions = ['Good', 'Fair', 'Needs Repair', 'Damaged'];
    const defaultStatus =
      tool.status && validStatuses.includes(tool.status)
        ? (tool.status as any)
        : tool.projectId || tool.assignedToUid
          ? 'In Use'
          : 'Available';
    const defaultCondition =
      tool.condition && validConditions.includes(tool.condition) ? (tool.condition as any) : 'Good';

    form.reset({
      assetType: tool.assetType || '',
      brand: tool.brand || '',
      modelNumber: tool.modelNumber || '',
      serialNumber: tool.serialNumber || '',
      quantity: tool.quantity || 1,
      status: defaultStatus,
      condition: defaultCondition,
      projectId: tool.projectId || 'none',
      assignedToUid: tool.assignedToUid || 'none',
      assignedDate: tool.assignedDate || '',
      returnDate: tool.returnDate || '',
      description: tool.description || '',
    });
  }, [tool, form]);

  const selectedProjectId = form.watch('projectId');

  const { projectTeamStaff, otherStaff } = useMemo(() => {
    const proj = (allProjects || []).find((p) => p.id === selectedProjectId);
    const memberUids = new Set(getProjectMemberUids(proj));
    if (memberUids.size === 0) return { projectTeamStaff: [], otherStaff: activeStaff };
    return {
      projectTeamStaff: activeStaff.filter((u) => memberUids.has(u.uid || (u as any).id)),
      otherStaff: activeStaff.filter((u) => !memberUids.has(u.uid || (u as any).id)),
    };
  }, [allProjects, selectedProjectId, activeStaff]);

  async function onSubmit(values: z.infer<typeof editToolSchema>) {
    if (!canManage) return;
    const selectedProj =
      values.projectId && values.projectId !== 'none'
        ? (allProjects || []).find((p) => p.id === values.projectId)
        : null;
    const selectedStaff =
      values.assignedToUid && values.assignedToUid !== 'none'
        ? activeStaff.find((u) => (u.uid || (u as any).id) === values.assignedToUid)
        : null;

    const toolType = selectedProj ? 'project' : selectedStaff ? 'personal' : 'general';

    try {
      await apiUpdateDoc(`generalTools/${toolId}`, {
        assetType: values.assetType.trim(),
        brand: values.brand?.trim() || null,
        modelNumber: values.modelNumber?.trim() || null,
        serialNumber: values.serialNumber?.trim() || null,
        quantity: Math.max(1, Number(values.quantity) || 1),
        status: values.status,
        condition: values.condition,
        toolType,
        projectId: selectedProj ? selectedProj.id : null,
        projectName: selectedProj ? selectedProj.name : null,
        assignedToUid: selectedStaff ? selectedStaff.uid || (selectedStaff as any).id : null,
        assignedToName: selectedStaff ? selectedStaff.displayName || selectedStaff.email : null,
        assignedDate: values.assignedDate || null,
        returnDate: values.returnDate || null,
        description: values.description?.trim() || null,
      });

      toast({ title: 'Tool Updated', description: `"${values.assetType}" has been updated.` });
      form.reset({}, { keepValues: true });
      router.push('/tools-and-assets');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: error.message || 'Could not update tool.',
      });
    }
  }

  const isLoading = isToolLoading || isUsersLoading || isAuthLoading || isProjectsLoading;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (!tool) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Tool / Asset Not Found"
          subtitle="The requested tool or asset could not be located."
          icon={<Wrench className="h-5 w-5" />}
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.back()}
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-8 text-center text-sm text-gray-500">
          Tool / Asset not found.
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={tool.assetType || (canManage ? 'Edit Tool / Asset' : 'Tool / Asset Details')}
        subtitle="Manage specifications, project deployment, staff custody, and condition."
        badge={tool.status || 'Available'}
        icon={<Wrench className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.back()}
            className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                  <Wrench className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">
                    {canManage ? 'Edit Tool / Asset' : 'Tool / Asset Details'}
                  </CardTitle>
                  <CardDescription className="text-xs text-gray-500">
                    Manage specifications, project deployment, staff custody, and condition.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="assetType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Tool / Asset Name *</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={!canManage} className="h-9 text-xs" />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="brand"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Brand</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={!canManage} className="h-9 text-xs" />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="modelNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Model Number</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={!canManage} className="h-9 text-xs font-mono" />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="serialNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Serial Number / Asset Tag</FormLabel>
                      <FormControl>
                        <Input {...field} disabled={!canManage} className="h-9 text-xs font-mono" />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="quantity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Quantity</FormLabel>
                      <FormControl>
                        <Input type="number" min={1} {...field} disabled={!canManage} className="h-9 text-xs" />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value} disabled={!canManage}>
                        <FormControl>
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Available" className="text-xs">Available (In Store)</SelectItem>
                          <SelectItem value="In Use" className="text-xs">In Use</SelectItem>
                          <SelectItem value="Maintenance" className="text-xs">Maintenance</SelectItem>
                          <SelectItem value="Damaged" className="text-xs">Damaged</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="condition"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Condition</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value} disabled={!canManage}>
                        <FormControl>
                          <SelectTrigger className="h-9 text-xs">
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
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
                <FormField
                  control={form.control}
                  name="projectId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Assigned Project</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || 'none'} disabled={!canManage}>
                        <FormControl>
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none" className="text-xs">No Project (Store / Personal)</SelectItem>
                          {(allProjects || []).map((proj) => (
                            <SelectItem key={proj.id} value={proj.id} className="text-xs">
                              {proj.name} {proj.clientName ? `— ${proj.clientName}` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="assignedToUid"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Staff Custodian</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || 'none'} disabled={!canManage}>
                        <FormControl>
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none" className="text-xs">Unassigned / Site Pool</SelectItem>
                          {projectTeamStaff.length > 0 && (
                            <SelectGroup>
                              <SelectLabel className="text-[10px] uppercase text-[#2e5b3e]">Project Team Members</SelectLabel>
                              {projectTeamStaff.map((u) => {
                                const uid = u.uid || (u as any).id;
                                return (
                                  <SelectItem key={uid} value={uid} className="text-xs font-medium">
                                    {u.displayName || u.email} ({u.role})
                                  </SelectItem>
                                );
                              })}
                            </SelectGroup>
                          )}
                          <SelectGroup>
                            <SelectLabel className="text-[10px] uppercase text-gray-500">
                              {projectTeamStaff.length > 0 ? 'Other Active Staff' : 'Active Staff'}
                            </SelectLabel>
                            {otherStaff.map((u) => {
                              const uid = u.uid || (u as any).id;
                              return (
                                <SelectItem key={uid} value={uid} className="text-xs">
                                  {u.displayName || u.email} ({u.role})
                                </SelectItem>
                              );
                            })}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="assignedDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Issue Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} disabled={!canManage} className="h-9 text-xs" />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="returnDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold">Expected Return Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} disabled={!canManage} className="h-9 text-xs" />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold">Description / Notes</FormLabel>
                    <FormControl>
                      <Textarea rows={3} {...field} disabled={!canManage} className="text-xs" />
                    </FormControl>
                  </FormItem>
                )}
              />

              {canManage && (
                <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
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
                    Save Changes
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
