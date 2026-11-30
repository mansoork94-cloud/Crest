'use client';

import { useForm } from 'react-hook-form';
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
import { useFirestore, useDoc, useMemoFirebase, useCollection, useAuth } from '@/firebase';
import { doc, collection } from 'firebase/firestore';
import { apiUpdateDoc } from '@/lib/api-mutations';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Wrench, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { GeneralTool, UserProfile } from '@/lib/types';
import { useEffect, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Textarea } from '@/components/ui/textarea';

const generalToolSchema = z.object({
  assetType: z.string().min(1, { message: 'Asset type is required.' }),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  quantity: z.coerce.number().min(1, { message: 'Quantity must be at least 1.' }),
  description: z.string().optional(),
  toolType: z.enum(['general', 'personal']),
  assignedToUid: z.string().optional().nullable(),
}).refine(data => {
    if (data.toolType === 'personal' && !data.assignedToUid) {
        return false;
    }
    return true;
}, {
    message: 'Please assign to a user for personal assets.',
    path: ['assignedToUid'],
});

export default function EditGeneralToolPage() {
  const router = useRouter();
  const params = useParams();
  const toolId = params.toolId as string;
  const firestore = useFirestore();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();

  const isReadOnly = useMemo(() => profile?.role === 'staff' || profile?.role === 'sales', [profile]);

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

  const staffAndUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager' || user.role === 'sales')
  ), [allUsers]);

  const form = useForm<z.infer<typeof generalToolSchema>>({
    resolver: zodResolver(generalToolSchema),
    defaultValues: {
      assetType: '',
      brand: '',
      modelNumber: '',
      quantity: 1,
      description: '',
      toolType: 'general',
      assignedToUid: null,
    },
  });
  
  useLeavePrompt(form.formState.isDirty && !isReadOnly);
  
  useEffect(() => {
      if (tool) {
          form.reset({
              assetType: tool.assetType || '',
              brand: tool.brand || '',
              modelNumber: tool.modelNumber || '',
              quantity: tool.quantity || 1,
              description: tool.description || '',
              toolType: tool.toolType || 'general',
              assignedToUid: tool.assignedToUid || null,
          });
      }
  }, [tool, form]);

  const toolType = form.watch('toolType');
  
  async function onSubmit(values: z.infer<typeof generalToolSchema>) {
    if (isReadOnly) return;

    let dataToUpdate: any = { ...values };
    
    if (values.toolType === 'personal' && values.assignedToUid) {
        const assignedUser = staffAndUsers.find(u => u.uid === values.assignedToUid);
        dataToUpdate.assignedToName = assignedUser?.displayName || assignedUser?.email;
    } else {
        dataToUpdate.assignedToUid = null;
        dataToUpdate.assignedToName = null;
    }

    try {
      await apiUpdateDoc(`generalTools/${toolId}`, dataToUpdate);
      toast({
        title: 'Tool/Asset Updated',
        description: 'The tool/asset details have been updated.',
      });
      form.reset({}, { keepValues: true });
      router.push('/tools-and-assets');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error updating item',
        description: error.message || 'Failed to update item.',
      });
    }
  }

  const isLoading = isToolLoading || isUsersLoading || isAuthLoading;

  if (isLoading) {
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

  if (!tool) {
    return <div className="p-8 text-center text-sm text-gray-500">Tool/Asset not found.</div>;
  }

  if (isReadOnly && tool.toolType === 'personal' && tool.assignedToUid !== profile?.uid) {
    return (
      <div className="max-w-4xl mx-auto p-8 text-center space-y-3">
        <p className="text-xs text-gray-500">You do not have permission to view this asset.</p>
        <Button variant="outline" size="sm" onClick={() => router.push('/tools-and-assets')} className="text-xs rounded-lg">
          Back to Tools &amp; Assets
        </Button>
      </div>
    );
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
                  <CardTitle className="text-lg font-bold text-gray-900">
                    {isReadOnly ? 'View Tool / Asset' : 'Edit Tool / Asset'}
                  </CardTitle>
                  <CardDescription className="text-xs text-gray-500">
                    {isReadOnly ? `Details for your assigned ${tool.assetType}.` : `Update details for ${tool.assetType}.`}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: Tool Type & Allocation */}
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
                            disabled={isReadOnly}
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
                          <Select onValueChange={field.onChange} value={field.value || ''} disabled={isUsersLoading || isReadOnly}>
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

              {/* Section 2: Equipment Details */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">2</span>
                  Equipment Details
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <FormField
                    control={form.control}
                    name="assetType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Asset Type</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Drill" {...field} disabled={isReadOnly} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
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
                        <FormLabel className="text-xs font-semibold text-gray-700">Brand</FormLabel>
                        <FormControl>
                          <Input placeholder="Brand" {...field} disabled={isReadOnly} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="modelNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Model Number</FormLabel>
                        <FormControl>
                          <Input placeholder="Model No" {...field} disabled={isReadOnly} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white font-mono" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="quantity"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Quantity</FormLabel>
                        <FormControl>
                          <Input type="number" min="1" {...field} disabled={isReadOnly} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="mt-4">
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Description / Notes (Optional)</FormLabel>
                        <FormControl>
                          <Textarea placeholder="Provide additional details or serial numbers..." {...field} value={field.value ?? ''} disabled={isReadOnly} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400 min-h-[100px] resize-y" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Form Actions */}
              {!isReadOnly && (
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
              )}
            </CardContent>
          </Card>
        </form>
      </Form>
    </div>
  );
}
