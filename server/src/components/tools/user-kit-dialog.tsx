'use client';

import { useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiAddDoc, apiDeleteDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { useToast } from '@/hooks/use-toast';
import type { GeneralTool, Project } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Plus, Trash2, UserCheck, X } from 'lucide-react';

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

type UserAssetsValues = z.infer<typeof userAssetsSchema>;

export interface KitStaffTarget {
  uid: string;
  name: string;
  role?: string;
}

interface UserKitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: KitStaffTarget | null;
  allTools: GeneralTool[];
  allProjects: Project[];
}

export function UserKitDialog({
  open,
  onOpenChange,
  staff,
  allTools,
  allProjects,
}: UserKitDialogProps) {
  const { toast } = useToast();

  const initialAssets = staff
    ? (allTools || []).filter((t) => t.assignedToUid === staff.uid)
    : [];

  const form = useForm<UserAssetsValues>({
    resolver: zodResolver(userAssetsSchema),
    defaultValues: { tools: [] },
  });

  useEffect(() => {
    if (!open || !staff) return;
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
        condition: (a.condition && validCond.includes(a.condition) ? a.condition : 'Good') as
          | 'Good'
          | 'Fair'
          | 'Needs Repair'
          | 'Damaged',
        description: a.description || '',
      })),
    });
  }, [open, staff?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'tools',
  });

  async function onSubmit(values: UserAssetsValues) {
    if (!staff) return;
    const initialAssetIds = initialAssets.map((a) => a.id);
    const finalAssetIds = values.tools.map((t) => t.id).filter(Boolean);

    const deletePromises = initialAssetIds
      .filter((id) => !finalAssetIds.includes(id))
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
        assignedToUid: staff.uid,
        assignedToName: staff.name,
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

    try {
      await Promise.all([...deletePromises, ...savePromises]);
      toast({
        title: 'Staff Kit Updated',
        description: `Equipment custody for ${staff.name} has been updated.`,
      });
      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: error?.message || 'Could not update staff kit.',
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]">
        {/* Forest-Green Gradient Header */}
        <div className="shrink-0 bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
              <UserCheck className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
              <DialogTitle className="text-base font-bold text-white leading-tight">
                Manage Staff Kit — {staff?.name || 'Staff Member'}
              </DialogTitle>
              <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                Add, update, or remove tools &amp; equipment assigned to {staff?.name || 'this staff member'} ({fields.length} item{fields.length !== 1 ? 's' : ''}).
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
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex-1 overflow-y-auto px-5 py-4 bg-white space-y-4">
            <div className="rounded-xl border border-emerald-200/70 overflow-x-auto bg-white">
              <Table>
                <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
                  <TableRow className="hover:bg-transparent border-none">
                    <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Tool / Asset *</TableHead>
                    <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Brand</TableHead>
                    <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Model / SN</TableHead>
                    <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-20">Qty</TableHead>
                    <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Project</TableHead>
                    <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-32">Condition</TableHead>
                    <TableHead className="py-2 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Notes</TableHead>
                    <TableHead className="w-10 h-9"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fields.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-xs text-gray-400">
                        No tools currently assigned. Click &ldquo;Add Item&rdquo; below to assign equipment.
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
                                  <Input placeholder="Tool name" {...field} className="h-8 text-xs rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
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
                                  <Input placeholder="Brand" {...field} className="h-8 text-xs rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
                                </FormControl>
                              </FormItem>
                            )}
                          />
                        </TableCell>
                        <TableCell className="py-2 space-y-1">
                          <FormField
                            control={form.control}
                            name={`tools.${index}.modelNumber`}
                            render={({ field }) => (
                              <FormItem>
                                <FormControl>
                                  <Input placeholder="Model" {...field} className="h-7 text-[11px] font-mono rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
                                </FormControl>
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name={`tools.${index}.serialNumber`}
                            render={({ field }) => (
                              <FormItem>
                                <FormControl>
                                  <Input placeholder="Serial / Tag" {...field} className="h-7 text-[11px] font-mono rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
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
                            name={`tools.${index}.projectId`}
                            render={({ field }) => (
                              <FormItem>
                                <Select onValueChange={field.onChange} value={field.value || 'none'}>
                                  <FormControl>
                                    <SelectTrigger className="h-8 text-xs min-w-[140px] rounded-lg bg-[#f8fbf9] border-emerald-200/80">
                                      <SelectValue placeholder="Personal Kit" />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    <SelectItem value="none" className="text-xs">Personal Kit (No Project)</SelectItem>
                                    {(allProjects || [])
                                      .filter((p) => Boolean(p?.id))
                                      .map((p) => (
                                        <SelectItem key={p.id} value={p.id} className="text-xs">
                                          {p.name}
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
                                  <Input placeholder="Notes" {...field} className="h-8 text-xs rounded-lg bg-[#f8fbf9] border-emerald-200/80" />
                                </FormControl>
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
              className="h-8 px-3 text-xs font-semibold rounded-xl border-emerald-200 text-[#1d442d] hover:bg-emerald-50 gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Item
            </Button>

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
                Save Staff Kit
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
