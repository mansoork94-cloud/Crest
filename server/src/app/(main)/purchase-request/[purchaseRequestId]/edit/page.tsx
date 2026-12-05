'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { useFirestore, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2, ShoppingBag, FolderKanban } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { PurchaseRequest } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useEffect, useMemo } from 'react';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

const purchaseRequestSchema = z.object({
  title: z.string().min(5, { message: 'Title must be at least 5 characters.' }),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  projectId: z.string().optional(),
});

export default function EditPurchaseRequestPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ purchaseRequestId: string }>();
  const purchaseRequestId = params.purchaseRequestId;
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();

  const requestRef = useMemoFirebase(() => {
    if (!firestore || !purchaseRequestId) return null;
    return doc(firestore, 'purchase-requests', purchaseRequestId);
  }, [firestore, purchaseRequestId]);
  const { data: request, isLoading: isRequestLoading } = useDoc<PurchaseRequest>(requestRef);

  const form = useForm<z.infer<typeof purchaseRequestSchema>>({
    resolver: zodResolver(purchaseRequestSchema),
    defaultValues: {
      title: '',
      description: '',
      projectId: '',
    },
  });

  useLeavePrompt(form.formState.isDirty);

  const canEditRequest = useMemo(() => {
    if (!profile || !request) return false;
    const isManagerOrAdmin = profile.role === 'admin' || profile.role === 'manager';
    const isOwner = profile.uid === request.requestedByUid;
    return (isManagerOrAdmin || isOwner) && request.status === 'Pending';
  }, [profile, request]);

  useEffect(() => {
    if (request) {
      form.reset({
        title: request.title,
        description: request.description,
        projectId: request.projectId || '',
      });
    }
  }, [request, form]);

  useEffect(() => {
    if (!isRequestLoading && request && !canEditRequest) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You cannot edit this purchase request.',
      });
      router.push(`/purchase-request/${purchaseRequestId}`);
    }
  }, [isRequestLoading, request, canEditRequest, router, toast, purchaseRequestId]);

  async function onSubmit(values: z.infer<typeof purchaseRequestSchema>) {
    if (!firestore || !requestRef) return;

    const selectedProject = values.projectId && values.projectId !== 'none'
      ? projects.find(p => p.id === values.projectId)
      : null;

    const updatedRequestData = {
      ...values,
      projectId: selectedProject?.id || '',
      projectName: selectedProject?.name || '',
      updatedAt: new Date().toISOString(),
    };

    updateDocumentNonBlocking(requestRef, updatedRequestData);

    toast({
      title: 'Request Updated',
      description: 'Your purchase request modifications have been saved.',
    });
    form.reset({}, { keepValues: true });
    router.push(`/purchase-request/${purchaseRequestId}`);
  }

  const isLoading = isAuthLoading || isProjectsLoading || isRequestLoading;

  if (isLoading || !canEditRequest) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 p-5 sm:p-6">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-60 mt-1" />
          </CardHeader>
          <CardContent className="space-y-6 p-6 pt-4">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!request) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Purchase Request Not Found"
          subtitle="The requested purchase request record could not be located."
          icon={<ShoppingBag className="h-5 w-5" />}
          actions={
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
            >
              <Link href="/purchase-request">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back to Purchase Requests
              </Link>
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-12 text-center">
          <h2 className="text-lg font-bold">Purchase Request Not Found</h2>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={`Edit Request: ${request.title}`}
        subtitle="Update procurement specifications and item justifications."
        badge={request.status}
        icon={<ShoppingBag className="h-5 w-5" />}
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
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">Update Specifications</CardTitle>
                  <CardDescription className="text-xs text-gray-500">Edit item breakdown and associated project context.</CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-5">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-foreground/90">
                      Request Title <span className="text-destructive">*</span>
                    </FormLabel>
                    <FormControl>
                      <div className="relative">
                        <ShoppingBag className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input 
                          placeholder="e.g., 24-Port Gigabit PoE+ Switches & Cat6 Cabling" 
                          className="pl-9 rounded-xl h-10" 
                          {...field} 
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="projectId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-foreground/90">
                      Associated Project (Optional)
                    </FormLabel>
                    <Select 
                      onValueChange={(val) => field.onChange(val === 'none' ? '' : val)} 
                      value={field.value || 'none'}
                    >
                      <FormControl>
                        <SelectTrigger className="rounded-xl h-10">
                          <div className="flex items-center gap-2 truncate">
                            <FolderKanban className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <SelectValue placeholder="None (General / Unassigned)" />
                          </div>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="rounded-xl max-h-60">
                        <SelectItem value="none" className="rounded-lg text-xs font-medium text-muted-foreground">
                          None (General / Unassigned)
                        </SelectItem>
                        {projects.map(project => (
                          <SelectItem key={project.id} value={project.id} className="rounded-lg text-xs font-medium">
                            {project.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription className="text-[11px]">
                      Link this request to an ongoing project or choose None for general company/office purchases.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-foreground/90">
                      Description & Justification <span className="text-destructive">*</span>
                    </FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Detail specific model numbers, quantities, target supplier quotes..." 
                        className="rounded-xl min-h-[140px] resize-y" 
                        {...field} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Action Bar */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
              className="rounded-xl h-10 px-5 text-xs font-semibold"
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              disabled={form.formState.isSubmitting}
              className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-xl h-10 px-6 text-xs font-bold shadow-xs transition-all"
            >
              {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {form.formState.isSubmitting ? 'Saving Changes...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
