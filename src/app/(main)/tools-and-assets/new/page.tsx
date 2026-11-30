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
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { apiAddDoc } from '@/lib/api-mutations';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Plus, Trash2, Wrench, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useMemo } from 'react';
import type { UserProfile } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const toolRowSchema = z.object({
  assetType: z.string().min(1, { message: 'Required' }),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  quantity: z.coerce.number().min(1, { message: 'Min 1' }),
  description: z.string().optional(),
});

const bulkToolsSchema = z.object({
  toolType: z.enum(['general', 'personal']),
  assignedToUid: z.string().optional(),
  tools: z.array(toolRowSchema).min(1, 'Please add at least one tool.'),
}).refine(data => {
    if (data.toolType === 'personal' && !data.assignedToUid) {
        return false;
    }
    return true;
}, {
    message: 'Please assign to a user for personal assets.',
    path: ['assignedToUid'],
});

export default function NewGeneralToolPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffAndUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager' || user.role === 'sales')
  ), [allUsers]);

  const form = useForm<z.infer<typeof bulkToolsSchema>>({
    resolver: zodResolver(bulkToolsSchema),
    defaultValues: {
      toolType: 'general',
      assignedToUid: '',
      tools: [{
        assetType: '',
        brand: '',
        modelNumber: '',
        quantity: 1,
        description: '',
      }],
    },
  });

  useLeavePrompt(form.formState.isDirty);

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "tools"
  });

  const toolType = form.watch('toolType');

  async function onSubmit(values: z.infer<typeof bulkToolsSchema>) {
    const now = new Date().toISOString();

    try {
      const promises = values.tools.map(tool => {
        let dataToSave: any = { 
            ...tool,
            toolType: values.toolType,
            createdAt: now,
         };
        
        if (values.toolType === 'personal' && values.assignedToUid) {
            const assignedUser = staffAndUsers.find(u => u.uid === values.assignedToUid);
            dataToSave.assignedToUid = values.assignedToUid;
            dataToSave.assignedToName = assignedUser?.displayName || assignedUser?.email;
        } else {
            dataToSave.assignedToUid = null;
            dataToSave.assignedToName = null;
        }
        return apiAddDoc('generalTools', dataToSave);
      });

      await Promise.all(promises);

      toast({
        title: 'Tools/Assets Added',
        description: `${values.tools.length} new items have been added.`,
      });
      form.reset({}, { keepValues: true });
      router.push('/tools-and-assets');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error adding items',
        description: error.message || 'Failed to add items.',
      });
    }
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
                  <Wrench className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg font-bold text-gray-900">Add New Tools / Assets</CardTitle>
                  <CardDescription className="text-xs text-gray-500">Add multiple equipment items in bulk to inventory or assign to personnel.</CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: Tool Type & Assignment */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">1</span>
                  Tool Type &amp; Allocation
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="toolType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Tool Allocation Type</FormLabel>
                        <FormControl>
                          <RadioGroup
                            onValueChange={field.onChange}
                            value={field.value}
                            className="flex items-center space-x-4 bg-white p-2 rounded-lg border border-gray-200 h-9"
                          >
                            <FormItem className="flex items-center space-x-2 space-y-0 cursor-pointer">
                              <FormControl>
                                <RadioGroupItem value="general" className="text-[#52ab76]" />
                              </FormControl>
                              <FormLabel className="text-xs font-semibold text-gray-700 cursor-pointer">
                                General Tool
                              </FormLabel>
                            </FormItem>
                            <FormItem className="flex items-center space-x-2 space-y-0 cursor-pointer">
                              <FormControl>
                                <RadioGroupItem value="personal" className="text-[#52ab76]" />
                              </FormControl>
                              <FormLabel className="text-xs font-semibold text-gray-700 cursor-pointer">
                                Personal Asset
                              </FormLabel>
                            </FormItem>
                          </RadioGroup>
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  {toolType === 'personal' && (
                    <FormField
                      control={form.control}
                      name="assignedToUid"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Assign to User</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ''} disabled={isUsersLoading}>
                            <FormControl>
                              <SelectTrigger className="h-9 text-xs rounded-lg border-gray-200 bg-white">
                                <SelectValue placeholder={isUsersLoading ? "Loading users..." : "Select a user"} />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {staffAndUsers.map(user => (
                                <SelectItem key={user.uid} value={user.uid} className="text-xs">{user.displayName || user.email}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                  )}
                </div>
              </div>

              {/* Section 2: Equipment Rows Table */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">2</span>
                  Equipment Items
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
                      {fields.map((field, index) => (
                        <TableRow key={field.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/50">
                          <TableCell className="py-2">
                            <FormField control={form.control} name={`tools.${index}.assetType`} render={({ field }) => (
                              <FormItem><FormControl><Input placeholder="e.g. Drill" {...field} className="h-8 text-xs rounded-md border-gray-200 bg-white" /></FormControl><FormMessage className="text-[10px]" /></FormItem>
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
                            <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)} disabled={fields.length <= 1} className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md">
                              <Trash2 className="h-3.5 w-3.5" />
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
                  size="sm"
                  onClick={() => append({ assetType: '', brand: '', modelNumber: '', quantity: 1, description: '' })}
                  className="h-8 px-3 text-xs font-semibold rounded-lg border-gray-200 text-gray-700 hover:bg-gray-50 gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Another Row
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
                  Add All Tools / Assets
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
