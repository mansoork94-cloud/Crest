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
} from '@/components/ui/form';
import { useFirestore, addDocumentNonBlocking, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const purchaseRequestSchema = z.object({
  title: z.string().min(5, { message: 'Title must be at least 5 characters.' }),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  projectId: z.string().optional(),
});

export default function NewPurchaseRequestPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();

  const form = useForm<z.infer<typeof purchaseRequestSchema>>({
    resolver: zodResolver(purchaseRequestSchema),
    defaultValues: {
      title: '',
      description: '',
      projectId: '',
    },
  });

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof purchaseRequestSchema>) {
    if (!firestore || !profile) {
      toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in to create a request.' });
      return;
    }
    
    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));

    const selectedProject = projects.find(p => p.id === values.projectId);

    const requestsCollectionRef = collection(firestore, 'purchase-requests');
    
    const now = new Date().toISOString();

    const newRequestData = {
      ...values,
      projectId: selectedProject?.id || '',
      projectName: selectedProject?.name || '',
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
      requestedByUid: profile.uid,
      requestedByName: profile.displayName || profile.email,
    };
    
    addDocumentNonBlocking(requestsCollectionRef, newRequestData);
    
    toast({
      title: 'Request Submitted',
      description: 'Your purchase request has been submitted for approval.',
    });
    form.reset({}, { keepValues: true });
    router.push('/purchase-request');
  }

  const isLoading = isAuthLoading || isProjectsLoading;

  if (isLoading) {
    return (
      <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/purchase-request">
                <ArrowLeft />
                Back to Purchase Requests
            </Link>
        </Button>
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/purchase-request">
                <ArrowLeft />
                Back to Purchase Requests
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Create New Purchase Request</CardTitle>
                <CardDescription>
                    Please describe the items you need to purchase.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                        <FormField
                            control={form.control}
                            name="title"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Request Title</FormLabel>
                                <FormControl>
                                    <Input placeholder="e.g., New Laptops for Design Team" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Description & Justification</FormLabel>
                                <FormControl>
                                    <Textarea placeholder="Please provide details about the items, quantities, and why they are needed..." {...field} rows={6} />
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
                                <FormLabel>Related Project (Optional)</FormLabel>
                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                    <SelectTrigger>
                                    <SelectValue placeholder="Select a project" />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    {projects.map(project => (
                                        <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>
                                    ))}
                                </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                            )}
                        />

                        <div className="flex justify-end pt-4">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {form.formState.isSubmitting ? 'Saving Progress...' : 'Submit Request'}
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </>
  );
}
