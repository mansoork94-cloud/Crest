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
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase, useCollection, useAuth } from '@/firebase';
import { doc, collection } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { GeneralTool, UserProfile } from '@/lib/types';
import { useEffect, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Textarea } from '@/components/ui/textarea';

const generalToolSchema = z.object({
  toolType: z.enum(['general', 'personal']),
  assetType: z.string().min(1, { message: 'Asset type is required.' }),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  quantity: z.coerce.number().min(1, { message: 'Quantity must be at least 1.' }),
  description: z.string().optional(),
  assignedToUid: z.string().optional(),
}).refine(data => {
    if (data.toolType === 'personal') {
        return !!data.assignedToUid;
    }
    return true;
}, {
    message: 'Please assign to a user for personal assets.',
    path: ['assignedToUid'],
});

export default function EditGeneralToolPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ toolId: string }>();
  const { toolId } = params;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();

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

  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);
  const isReadOnly = !canManage;

  const form = useForm<z.infer<typeof generalToolSchema>>({
    resolver: zodResolver(generalToolSchema),
    defaultValues: {},
  });
  
  useLeavePrompt(form.formState.isDirty && !isReadOnly);
  
  useEffect(() => {
      if (tool) {
          form.reset({
              ...tool,
              brand: tool.brand || '',
              modelNumber: tool.modelNumber || '',
              description: tool.description || '',
              assignedToUid: tool.assignedToUid || '',
          });
      }
  }, [tool, form]);

  const toolType = form.watch('toolType');
  
  function onSubmit(values: z.infer<typeof generalToolSchema>) {
    if (!firestore || !toolRef || isReadOnly) return;

    let dataToUpdate: any = { ...values };
    
    if (values.toolType === 'personal' && values.assignedToUid) {
        const assignedUser = staffAndUsers.find(u => u.uid === values.assignedToUid);
        dataToUpdate.assignedToName = assignedUser?.displayName || assignedUser?.email;
    } else {
        dataToUpdate.assignedToUid = null;
        dataToUpdate.assignedToName = null;
    }

    updateDocumentNonBlocking(toolRef, dataToUpdate);
    
    toast({
      title: 'Tool/Asset Updated',
      description: 'The tool/asset details have been updated.',
    });
    form.reset({}, { keepValues: true });
    router.push('/tools-and-assets');
  }

  const isLoading = isToolLoading || isUsersLoading || isAuthLoading;

  if (isLoading) {
      return <Skeleton className="h-screen w-full" />
  }

  if (!tool) {
      return <div>Tool/Asset not found</div>
  }

  // Permission check for viewing
  if (isReadOnly && tool.toolType === 'personal' && tool.assignedToUid !== profile?.uid) {
      return (
          <div className="text-center py-12">
              <p className="text-muted-foreground">You do not have permission to view this asset.</p>
              <Button variant="link" asChild className="mt-4"><Link href="/tools-and-assets">Back to Tools & Assets</Link></Button>
          </div>
      )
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
                <CardTitle className="font-headline text-2xl">{isReadOnly ? 'View Tool/Asset' : 'Edit Tool/Asset'}</CardTitle>
                <CardDescription>
                    {isReadOnly ? `Details for your assigned ${tool.assetType}.` : `Update details for ${tool.assetType}.`}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                        <FormField
                            control={form.control}
                            name="toolType"
                            render={({ field }) => (
                                <FormItem className="space-y-3">
                                <FormLabel>Select Tool Type</FormLabel>
                                <FormControl>
                                    <RadioGroup
                                        onValueChange={field.onChange}
                                        value={field.value}
                                        className="flex space-x-4 pt-2"
                                        disabled={isReadOnly}
                                    >
                                    <FormItem className="flex items-center space-x-3 space-y-0">
                                        <FormControl>
                                        <RadioGroupItem value="general" />
                                        </FormControl>
                                        <FormLabel className="font-normal">
                                        General Tool
                                        </FormLabel>
                                    </FormItem>
                                    <FormItem className="flex items-center space-x-3 space-y-0">
                                        <FormControl>
                                        <RadioGroupItem value="personal" />
                                        </FormControl>
                                        <FormLabel className="font-normal">
                                        Personal Asset
                                        </FormLabel>
                                    </FormItem>
                                    </RadioGroup>
                                </FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                        />
                        {toolType === 'personal' && (
                          <FormField control={form.control} name="assignedToUid" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Assign to User</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={isUsersLoading || isReadOnly}>
                                  <FormControl>
                                    <SelectTrigger>
                                      <SelectValue placeholder={isUsersLoading ? "Loading users..." : "Select a user"} />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    {staffAndUsers.map(user => (
                                      <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                          )} />
                        )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <FormField control={form.control} name="assetType" render={({ field }) => (
                            <FormItem><FormLabel>Asset Type</FormLabel><FormControl><Input {...field} disabled={isReadOnly} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="brand" render={({ field }) => (
                            <FormItem><FormLabel>Brand</FormLabel><FormControl><Input {...field} disabled={isReadOnly} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="modelNumber" render={({ field }) => (
                            <FormItem><FormLabel>Model Number</FormLabel><FormControl><Input {...field} disabled={isReadOnly} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="quantity" render={({ field }) => (
                          <FormItem><FormLabel>Quantity</FormLabel><FormControl><Input type="number" min="1" {...field} disabled={isReadOnly} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <FormField control={form.control} name="description" render={({ field }) => (
                        <FormItem>
                            <FormLabel>Description / Notes (Optional)</FormLabel>
                            <FormControl>
                                <Textarea placeholder="Provide additional details..." {...field} value={field.value ?? ''} rows={4} disabled={isReadOnly} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    {!isReadOnly && (
                        <div className="flex justify-end pt-4">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                            </Button>
                        </div>
                    )}
                </form>
            </CardContent>
        </Card>
    </Form>
  );
}
