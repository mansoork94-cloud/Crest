'use client';

import { useMemo } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { collection } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { apiAddDoc } from '@/lib/api-mutations';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useToast } from '@/hooks/use-toast';
import type { Project, ToolTransferLog, UserProfile } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ArrowLeft, Loader2, Plus, Trash2, Wrench } from 'lucide-react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const toolRowSchema = z.object({
  assetType: z.string().min(1, { message: 'Required' }),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  serialNumber: z.string().optional(),
  quantity: z.coerce.number().min(1, { message: 'Min 1' }),
  condition: z.enum(['Good', 'Fair', 'Needs Repair', 'Damaged']).default('Good'),
  description: z.string().optional(),
});

const bulkToolsSchema = z
  .object({
    toolType: z.enum(['general', 'project', 'personal']),
    projectId: z.string().optional(),
    assignedToUid: z.string().optional(),
    assignedDate: z.string().optional(),
    returnDate: z.string().optional(),
    tools: z.array(toolRowSchema).min(1, 'Please add at least one tool.'),
  })
  .refine((data) => !(data.toolType === 'project' && (!data.projectId || data.projectId === 'none')), {
    message: 'Please select a project for Project Deployment.',
    path: ['projectId'],
  })
  .refine((data) => !(data.toolType === 'personal' && (!data.assignedToUid || data.assignedToUid === 'none')), {
    message: 'Please select a staff member for Personal Custody.',
    path: ['assignedToUid'],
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

export default function NewGeneralToolPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile } = useAuth();
  const { projects: allProjects, isLoading: isProjectsLoading } = useProjects();

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const activeStaff = useMemo(
    () =>
      (allUsers || [])
        .filter((u) => u.status !== 'disabled' && u.role !== 'client' && Boolean(u.uid || (u as any).id))
        .sort((a, b) => (a.displayName || a.email || '').localeCompare(b.displayName || b.email || '')),
    [allUsers]
  );

  const validProjects = useMemo(
    () => (allProjects || []).filter((p) => Boolean(p?.id)),
    [allProjects]
  );

  const form = useForm<z.infer<typeof bulkToolsSchema>>({
    resolver: zodResolver(bulkToolsSchema),
    defaultValues: {
      toolType: 'project',
      projectId: 'none',
      assignedToUid: 'none',
      assignedDate: new Date().toISOString().slice(0, 10),
      returnDate: '',
      tools: [
        {
          assetType: '',
          brand: '',
          modelNumber: '',
          serialNumber: '',
          quantity: 1,
          condition: 'Good',
          description: '',
        },
      ],
    },
  });

  useLeavePrompt(form.formState.isDirty);

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'tools',
  });

  const toolType = form.watch('toolType');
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

  async function onSubmit(values: z.infer<typeof bulkToolsSchema>) {
    const now = new Date().toISOString();
    const selectedProj =
      values.toolType === 'project' && values.projectId && values.projectId !== 'none'
        ? (allProjects || []).find((p) => p.id === values.projectId)
        : null;
    const selectedStaff =
      values.toolType !== 'general' && values.assignedToUid && values.assignedToUid !== 'none'
        ? activeStaff.find((u) => (u.uid || (u as any).id) === values.assignedToUid)
        : null;

    const isAllocated = Boolean(selectedProj || selectedStaff);

    try {
      await Promise.all(
        values.tools.map((tool) => {
          const initialHistory: ToolTransferLog[] = isAllocated
            ? [
                {
                  id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  action: 'Issued',
                  date: now,
                  byUid: profile?.uid || (profile as any)?.id || '',
                  byName: profile?.displayName || profile?.email || 'Admin',
                  toProjectName: selectedProj?.name || null,
                  toStaffName: selectedStaff?.displayName || selectedStaff?.email || null,
                  condition: tool.condition || 'Good',
                  note: tool.description || 'Initial deployment',
                },
              ]
            : [];

          const status =
            tool.condition === 'Damaged'
              ? 'Damaged'
              : tool.condition === 'Needs Repair'
                ? 'Maintenance'
                : isAllocated
                  ? 'In Use'
                  : 'Available';

          return apiAddDoc('generalTools', {
            assetType: tool.assetType.trim(),
            brand: tool.brand?.trim() || null,
            modelNumber: tool.modelNumber?.trim() || null,
            serialNumber: tool.serialNumber?.trim() || null,
            quantity: Math.max(1, Number(tool.quantity) || 1),
            condition: tool.condition || 'Good',
            status,
            description: tool.description?.trim() || null,
            toolType: values.toolType,
            projectId: selectedProj ? selectedProj.id : null,
            projectName: selectedProj ? selectedProj.name : null,
            assignedToUid: selectedStaff ? selectedStaff.uid || (selectedStaff as any).id : null,
            assignedToName: selectedStaff ? selectedStaff.displayName || selectedStaff.email : null,
            assignedDate: isAllocated ? values.assignedDate || now.slice(0, 10) : null,
            returnDate: isAllocated && values.returnDate ? values.returnDate : null,
            history: initialHistory,
            createdAt: now,
          });
        })
      );

      toast({
        title: 'Tools / Assets Added',
        description: `${values.tools.length} item(s) saved successfully.`,
      });
      form.reset(values);
      router.push('/tools-and-assets');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error Adding Items',
        description: error.message || 'Failed to save items.',
      });
    }
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Add Tools & Equipment"
        subtitle="Deploy tools directly to a Project & Project Staff, assign Personal Custody, or stock into Main Store."
        badge={`${fields.length} Row${fields.length !== 1 ? 's' : ''}`}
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
                  <CardTitle className="text-base font-bold text-gray-900">Equipment Allocation &amp; Inventory</CardTitle>
                  <CardDescription className="text-xs text-gray-500">
                    Configure destination and add one or more equipment rows below.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: Allocation */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">1</span>
                  Allocation Mode &amp; Project / Staff Assignment
                </h3>

                <FormField
                  control={form.control}
                  name="toolType"
                  render={({ field }) => (
                    <FormItem className="mb-4">
                      <FormLabel className="text-xs font-semibold text-gray-700">Where are these tools going?</FormLabel>
                      <FormControl>
                        <RadioGroup
                          onValueChange={field.onChange}
                          value={field.value}
                          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1"
                        >
                          <label className="flex items-center space-x-2.5 bg-white p-3 rounded-lg border border-gray-200 cursor-pointer hover:border-[#52ab76]">
                            <RadioGroupItem value="project" className="text-[#52ab76]" />
                            <div>
                              <p className="text-xs font-bold text-gray-800">Project Deployment</p>
                              <p className="text-[10px] text-gray-500">Assign to a Project &amp; Staff</p>
                            </div>
                          </label>
                          <label className="flex items-center space-x-2.5 bg-white p-3 rounded-lg border border-gray-200 cursor-pointer hover:border-[#52ab76]">
                            <RadioGroupItem value="personal" className="text-[#52ab76]" />
                            <div>
                              <p className="text-xs font-bold text-gray-800">Staff Custody</p>
                              <p className="text-[10px] text-gray-500">Personal kit for a staff member</p>
                            </div>
                          </label>
                          <label className="flex items-center space-x-2.5 bg-white p-3 rounded-lg border border-gray-200 cursor-pointer hover:border-[#52ab76]">
                            <RadioGroupItem value="general" className="text-[#52ab76]" />
                            <div>
                              <p className="text-xs font-bold text-gray-800">Main Store</p>
                              <p className="text-[10px] text-gray-500">Available in store inventory</p>
                            </div>
                          </label>
                        </RadioGroup>
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />

                {toolType !== 'general' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    {toolType === 'project' && (
                      <FormField
                        control={form.control}
                        name="projectId"
                        render={({ field }) => (
                          <FormItem className="md:col-span-2">
                            <FormLabel className="text-xs font-semibold text-gray-700">Project</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || 'none'} disabled={isProjectsLoading}>
                              <FormControl>
                                <SelectTrigger className="h-9 text-xs rounded-lg bg-white">
                                  <SelectValue placeholder="Select Project..." />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="none" className="text-xs">Select a project...</SelectItem>
                                {validProjects.map((proj) => (
                                  <SelectItem key={proj.id} value={proj.id} className="text-xs">
                                    {proj.name} {proj.clientName ? `— ${proj.clientName}` : ''}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage className="text-[11px]" />
                          </FormItem>
                        )}
                      />
                    )}

                    <FormField
                      control={form.control}
                      name="assignedToUid"
                      render={({ field }) => (
                        <FormItem className={toolType === 'personal' ? 'md:col-span-2' : 'md:col-span-2'}>
                          <FormLabel className="text-xs font-semibold text-gray-700">
                            {toolType === 'project' ? 'Project Staff Custodian (Optional)' : 'Staff Member'}
                          </FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || 'none'} disabled={isUsersLoading}>
                            <FormControl>
                              <SelectTrigger className="h-9 text-xs rounded-lg bg-white">
                                <SelectValue placeholder="Select Staff..." />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="none" className="text-xs">
                                {toolType === 'project' ? 'Site Pool (No Specific Staff)' : 'Select Staff...'}
                              </SelectItem>
                              {projectTeamStaff.length > 0 && (
                                <SelectGroup>
                                  <SelectLabel className="text-[10px] uppercase text-[#2e5b3e]">
                                    Project Team Members
                                  </SelectLabel>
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
                              {otherStaff.length > 0 && (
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
                              )}
                            </SelectContent>
                          </Select>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="assignedDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Issue Date</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} className="h-9 text-xs rounded-lg bg-white" />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="returnDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Expected Return</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} className="h-9 text-xs rounded-lg bg-white" />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>
                )}
              </div>

              {/* Section 2: Equipment Rows */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">2</span>
                  Equipment Items
                </h3>

                <div className="rounded-lg border border-gray-200/80 overflow-x-auto bg-white mb-3">
                  <Table>
                    <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                      <TableRow className="hover:bg-transparent border-none">
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Tool / Asset *</TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Brand</TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Model No</TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Serial / Tag</TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-20">Qty</TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-32">Condition</TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Notes</TableHead>
                        <TableHead className="w-10 h-9"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {fields.map((field, index) => (
                        <TableRow key={field.id}>
                          <TableCell className="py-2">
                            <FormField
                              control={form.control}
                              name={`tools.${index}.assetType`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormControl>
                                    <Input placeholder="e.g. Hammer Drill" {...field} className="h-8 text-xs" />
                                  </FormControl>
                                  <FormMessage className="text-[10px]" />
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
                                    <Input placeholder="Bosch" {...field} className="h-8 text-xs" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-2">
                            <FormField
                              control={form.control}
                              name={`tools.${index}.modelNumber`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormControl>
                                    <Input placeholder="Model" {...field} className="h-8 text-xs font-mono" />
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
                                    <Input placeholder="SN / Tag" {...field} className="h-8 text-xs font-mono" />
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
                          <TableCell className="py-2">
                            <FormField
                              control={form.control}
                              name={`tools.${index}.description`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormControl>
                                    <Input placeholder="Optional note..." {...field} className="h-8 text-xs" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                          </TableCell>
                          <TableCell className="py-2 text-right">
                            {fields.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => remove(index)}
                                className="h-7 w-7 text-red-500 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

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
                      condition: 'Good',
                      description: '',
                    })
                  }
                  className="h-8 px-3 text-xs font-semibold rounded-lg gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Another Item Row
                </Button>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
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
                  Save {fields.length} Item{fields.length !== 1 ? 's' : ''}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
