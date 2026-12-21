'use client';

import { useEffect, useMemo } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { useToast } from '@/hooks/use-toast';
import type { GeneralTool, Project, ToolTransferLog, UserProfile } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Plus, Trash2, Wrench, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const toolRowSchema = z.object({
  assetType: z.string().min(1, { message: 'Required' }),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  serialNumber: z.string().optional(),
  quantity: z.coerce.number().min(1, { message: 'Min 1' }),
  condition: z.enum(['Good', 'Fair', 'Needs Repair', 'Damaged']).default('Good'),
  description: z.string().optional(),
});

const toolFormSchema = z
  .object({
    toolType: z.enum(['general', 'project', 'personal']),
    status: z.enum(['Available', 'In Use', 'Maintenance', 'Damaged']).default('Available'),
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
    message: 'Please select a staff member for Staff Custody.',
    path: ['assignedToUid'],
  });

type ToolFormValues = z.infer<typeof toolFormSchema>;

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

interface ToolFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTool?: GeneralTool | null;
  allProjects: Project[];
  allUsers: UserProfile[];
  currentUser?: { uid?: string; id?: string; displayName?: string | null; email?: string | null } | null;
}

export function ToolFormDialog({
  open,
  onOpenChange,
  editingTool,
  allProjects,
  allUsers,
  currentUser,
}: ToolFormDialogProps) {
  const { toast } = useToast();
  const isEditing = Boolean(editingTool);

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

  const form = useForm<ToolFormValues>({
    resolver: zodResolver(toolFormSchema),
    defaultValues: {
      toolType: 'project',
      status: 'Available',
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

  useEffect(() => {
    if (!open) return;
    if (editingTool) {
      const validStatuses = ['Available', 'In Use', 'Maintenance', 'Damaged'];
      const validConditions = ['Good', 'Fair', 'Needs Repair', 'Damaged'];
      const defaultStatus =
        editingTool.status && validStatuses.includes(editingTool.status)
          ? (editingTool.status as ToolFormValues['status'])
          : editingTool.projectId || editingTool.assignedToUid
            ? 'In Use'
            : 'Available';
      const defaultCondition =
        editingTool.condition && validConditions.includes(editingTool.condition)
          ? (editingTool.condition as 'Good' | 'Fair' | 'Needs Repair' | 'Damaged')
          : 'Good';
      const derivedToolType: ToolFormValues['toolType'] = editingTool.projectId
        ? 'project'
        : editingTool.assignedToUid
          ? 'personal'
          : 'general';

      form.reset({
        toolType: derivedToolType,
        status: defaultStatus,
        projectId: editingTool.projectId || 'none',
        assignedToUid: editingTool.assignedToUid || 'none',
        assignedDate: editingTool.assignedDate || '',
        returnDate: editingTool.returnDate || '',
        tools: [
          {
            assetType: editingTool.assetType || '',
            brand: editingTool.brand || '',
            modelNumber: editingTool.modelNumber || '',
            serialNumber: editingTool.serialNumber || '',
            quantity: editingTool.quantity || 1,
            condition: defaultCondition,
            description: editingTool.description || '',
          },
        ],
      });
    } else {
      form.reset({
        toolType: 'project',
        status: 'Available',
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
      });
    }
  }, [open, editingTool, form]);

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'tools',
  });

  const toolType = form.watch('toolType');
  const selectedProjectId = form.watch('projectId');

  const { projectTeamStaff, otherStaff } = useMemo(() => {
    const proj = validProjects.find((p) => p.id === selectedProjectId);
    const memberUids = new Set(getProjectMemberUids(proj));
    if (memberUids.size === 0) return { projectTeamStaff: [], otherStaff: activeStaff };
    return {
      projectTeamStaff: activeStaff.filter((u) => memberUids.has(u.uid || (u as any).id)),
      otherStaff: activeStaff.filter((u) => !memberUids.has(u.uid || (u as any).id)),
    };
  }, [validProjects, selectedProjectId, activeStaff]);

  async function onSubmit(values: ToolFormValues) {
    const now = new Date().toISOString();
    const selectedProj =
      values.toolType === 'project' && values.projectId && values.projectId !== 'none'
        ? validProjects.find((p) => p.id === values.projectId)
        : null;
    const selectedStaff =
      values.toolType !== 'general' && values.assignedToUid && values.assignedToUid !== 'none'
        ? activeStaff.find((u) => (u.uid || (u as any).id) === values.assignedToUid)
        : null;

    if (isEditing && editingTool) {
      const row = values.tools[0];
      const computedType = selectedProj ? 'project' : selectedStaff ? 'personal' : 'general';
      try {
        await apiUpdateDoc(`generalTools/${editingTool.id}`, {
          assetType: row.assetType.trim(),
          brand: row.brand?.trim() || null,
          modelNumber: row.modelNumber?.trim() || null,
          serialNumber: row.serialNumber?.trim() || null,
          quantity: Math.max(1, Number(row.quantity) || 1),
          status: values.status,
          condition: row.condition,
          toolType: computedType,
          projectId: selectedProj ? selectedProj.id : null,
          projectName: selectedProj ? selectedProj.name : null,
          assignedToUid: selectedStaff ? selectedStaff.uid || (selectedStaff as any).id : null,
          assignedToName: selectedStaff ? selectedStaff.displayName || selectedStaff.email : null,
          assignedDate: values.toolType !== 'general' ? values.assignedDate || null : null,
          returnDate: values.toolType !== 'general' ? values.returnDate || null : null,
          description: row.description?.trim() || null,
        });
        toast({ title: 'Tool Updated', description: `"${row.assetType}" has been updated.` });
        onOpenChange(false);
      } catch (error: any) {
        toast({
          variant: 'destructive',
          title: 'Update Failed',
          description: error?.message || 'Could not update tool.',
        });
      }
      return;
    }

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
                  byUid: currentUser?.uid || currentUser?.id || '',
                  byName: currentUser?.displayName || currentUser?.email || 'Admin',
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
      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error Adding Items',
        description: error?.message || 'Failed to save items.',
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]">
        {/* Forest-Green Gradient Header */}
        <div className="shrink-0 bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
              <DialogTitle className="text-base font-bold text-white leading-tight">
                {isEditing ? `Edit Tool / Asset — ${editingTool?.assetType}` : 'Add Tools & Equipment'}
              </DialogTitle>
              <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                {isEditing
                  ? 'Update equipment specifications, deployment, custody, and condition.'
                  : 'Deploy tools to a Project & Staff, assign Staff Custody, or stock into Main Store.'}
              </DialogDescription>
            </DialogHeader>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable White Body */}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex-1 overflow-y-auto px-5 py-4 bg-white space-y-5">
            {/* Section 1: Allocation Mode */}
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                1. Allocation Mode &amp; Assignment
              </p>

              <FormField
                control={form.control}
                name="toolType"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {[
                          { value: 'project', label: 'Project Deployment', sub: 'Assign to Project & Staff' },
                          { value: 'personal', label: 'Staff Custody', sub: 'Personal kit for staff' },
                          { value: 'general', label: 'Main Store', sub: 'Available in store pool' },
                        ].map((opt) => {
                          const active = field.value === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => field.onChange(opt.value)}
                              className={cn(
                                'text-left px-3.5 py-2.5 rounded-xl border transition-all',
                                active
                                  ? 'bg-[#1d442d] text-white border-[#1d442d] shadow-xs'
                                  : 'bg-[#f8fbf9] text-gray-800 border-emerald-200/80 hover:border-emerald-400'
                              )}
                            >
                              <p className="text-xs font-bold leading-tight">{opt.label}</p>
                              <p className={cn('text-[10px] mt-0.5', active ? 'text-emerald-100/90' : 'text-gray-500')}>
                                {opt.sub}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </FormControl>
                    <FormMessage className="text-[11px]" />
                  </FormItem>
                )}
              />

              {toolType !== 'general' && (
                <div className="grid grid-cols-12 gap-3 pt-1">
                  {toolType === 'project' && (
                    <FormField
                      control={form.control}
                      name="projectId"
                      render={({ field }) => (
                        <FormItem className="col-span-12 md:col-span-6">
                          <FormLabel className="text-xs font-semibold text-gray-700">Project *</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || 'none'}>
                            <FormControl>
                              <SelectTrigger className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80">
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
                      <FormItem className={toolType === 'project' ? 'col-span-12 md:col-span-6' : 'col-span-12 md:col-span-6'}>
                        <FormLabel className="text-xs font-semibold text-gray-700">
                          {toolType === 'project' ? 'Project Staff Custodian (Optional)' : 'Staff Member *'}
                        </FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || 'none'}>
                          <FormControl>
                            <SelectTrigger className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80">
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
                      <FormItem className="col-span-6 md:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">Issue Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80" />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="returnDate"
                    render={({ field }) => (
                      <FormItem className="col-span-6 md:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">Expected Return</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80" />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
              )}
            </div>

            {/* Section 2: Equipment Details (Single Edit vs Bulk Add Table) */}
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                2. Equipment Specifications
              </p>

              {isEditing ? (
                <div className="grid grid-cols-12 gap-3">
                  <FormField
                    control={form.control}
                    name="tools.0.assetType"
                    render={({ field }) => (
                      <FormItem className="col-span-12 sm:col-span-6">
                        <FormLabel className="text-xs font-semibold text-gray-700">Tool / Asset Name *</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Hammer Drill" {...field} className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="tools.0.brand"
                    render={({ field }) => (
                      <FormItem className="col-span-6 sm:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">Brand</FormLabel>
                        <FormControl>
                          <Input placeholder="Bosch" {...field} className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80" />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="tools.0.quantity"
                    render={({ field }) => (
                      <FormItem className="col-span-6 sm:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">Quantity</FormLabel>
                        <FormControl>
                          <Input type="number" min={1} {...field} className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80" />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="tools.0.modelNumber"
                    render={({ field }) => (
                      <FormItem className="col-span-6 sm:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">Model No</FormLabel>
                        <FormControl>
                          <Input placeholder="Model" {...field} className="h-10 text-xs font-mono rounded-xl bg-[#f8fbf9] border-emerald-200/80" />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="tools.0.serialNumber"
                    render={({ field }) => (
                      <FormItem className="col-span-6 sm:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">Serial / Tag</FormLabel>
                        <FormControl>
                          <Input placeholder="SN / Tag" {...field} className="h-10 text-xs font-mono rounded-xl bg-[#f8fbf9] border-emerald-200/80" />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem className="col-span-6 sm:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">Status</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Available" className="text-xs">Available</SelectItem>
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
                    name="tools.0.condition"
                    render={({ field }) => (
                      <FormItem className="col-span-6 sm:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">Condition</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80">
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

                  <FormField
                    control={form.control}
                    name="tools.0.description"
                    render={({ field }) => (
                      <FormItem className="col-span-12">
                        <FormLabel className="text-xs font-semibold text-gray-700">Notes / Description</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Optional notes or remarks..."
                            rows={2}
                            {...field}
                            className="text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-emerald-200/70 overflow-x-auto bg-white">
                    <Table>
                      <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
                        <TableRow className="hover:bg-transparent border-none">
                          <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Tool / Asset *</TableHead>
                          <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Brand</TableHead>
                          <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Model No</TableHead>
                          <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Serial / Tag</TableHead>
                          <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-20">Qty</TableHead>
                          <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-32">Condition</TableHead>
                          <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Notes</TableHead>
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
                                      <Input placeholder="e.g. Hammer Drill" {...field} className="h-8 text-xs rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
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
                                      <Input placeholder="Bosch" {...field} className="h-8 text-xs rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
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
                                      <Input placeholder="Model" {...field} className="h-8 text-xs font-mono rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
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
                                      <Input placeholder="SN / Tag" {...field} className="h-8 text-xs font-mono rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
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
                                      <Input type="number" min={1} {...field} className="h-8 text-xs w-16 rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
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
                                        <SelectTrigger className="h-8 text-xs rounded-lg bg-[#f8fbf9] border-emerald-200/80">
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
                                      <Input placeholder="Optional note..." {...field} className="h-8 text-xs rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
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
                    className="h-8 px-3 text-xs font-semibold rounded-xl border-emerald-200 text-[#1d442d] hover:bg-emerald-50 gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Another Item Row
                  </Button>
                </>
              )}
            </div>

            {/* Sticky Bottom Footer */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 sticky bottom-0 bg-white">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="rounded-xl px-6 h-10 border-gray-200 text-gray-700 font-bold text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting}
                className="rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm"
              >
                {form.formState.isSubmitting && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                {isEditing ? 'Save Changes' : `Save ${fields.length} Item${fields.length !== 1 ? 's' : ''}`}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
