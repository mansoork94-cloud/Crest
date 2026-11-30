'use client';

import { useState, useMemo, useEffect } from 'react';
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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, TicketPriority } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ticketSchema = z.object({
  title: z.string().min(5, { message: 'Title must be at least 5 characters.' }),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  clientId: z.string().optional(),
  projectId: z.string().min(1, { message: 'Please select a project.' }),
  priority: z.enum(['Low', 'Medium', 'High', 'Urgent']),
});

const priorities: TicketPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

export default function NewTicketPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const form = useForm<z.infer<typeof ticketSchema>>({
    resolver: zodResolver(ticketSchema),
    defaultValues: {
      title: '',
      description: '',
      clientId: '',
      projectId: '',
      priority: 'Medium',
    },
  });

  // Auto-select project if only one project is available
  useEffect(() => {
    if (projects && projects.length > 0 && !form.getValues('projectId')) {
      const initialProject = projects[0];
      form.setValue('projectId', initialProject.id);
      if (initialProject.clientId) {
        form.setValue('clientId', initialProject.clientId);
      }
    }
  }, [projects, form]);

  // Restrict access: only client role can create tickets
  useEffect(() => {
    if (!isAuthLoading && profile && profile.role !== 'client') {
      toast({
        variant: 'destructive',
        title: 'Access Restricted',
        description: 'Only client accounts are permitted to create support tickets.',
      });
      router.replace('/tickets');
    }
  }, [isAuthLoading, profile, router, toast]);

  async function onSubmit(values: z.infer<typeof ticketSchema>) {
    if (!firestore || !profile || profile.role !== 'client') {
      toast({ variant: 'destructive', title: 'Error', description: 'You must be a client to submit a ticket.' });
      return;
    }
    
    const selectedProject = projects.find(p => p.id === values.projectId);
    const resolvedClientId = values.clientId || selectedProject?.clientId || profile.clientId || '';
    const client = clients?.find(c => c.id === resolvedClientId);

    const ticketsCollectionRef = collection(firestore, 'tickets');
    const now = new Date().toISOString();


    const newTicketData = {
      title: values.title,
      description: values.description,
      priority: values.priority,
      clientId: resolvedClientId,
      clientName: client?.name || selectedProject?.clientName || (profile as any).clientName || 'Client Organization',
      projectId: selectedProject?.id || values.projectId,
      projectName: selectedProject?.name || '',
      status: 'Open',
      createdAt: now,
      updatedAt: now,
      submittedByUid: profile.uid,
      submittedByName: profile.displayName || profile.email,
      createdByUid: profile.uid,
      createdByName: profile.displayName || profile.email,
    };
    
    await addDocumentNonBlocking(ticketsCollectionRef, newTicketData);
    
    toast({
      title: 'Ticket Submitted',
      description: 'Your support ticket has been submitted. We will get back to you shortly.',
    });
    router.push('/tickets');
  }

  const isLoading = isAuthLoading || isProjectsLoading || isClientsLoading;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/tickets">
                <ArrowLeft />
                Back to Tickets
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
  
  if (profile?.role !== 'client') {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 inline-block">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-bold font-headline tracking-tight text-foreground">
            Client Access Only
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
            Only client organizations are authorized to submit support tickets. Internal staff can review and manage existing tickets from the Support Matrix.
          </p>
        </div>
        <Button asChild variant="outline" className="rounded-xl mt-2">
          <Link href="/tickets">
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back to Support Desk
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/tickets">
                <ArrowLeft />
                Back to Tickets
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Create New Support Ticket</CardTitle>
                <CardDescription>
                    Please describe your issue in detail.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <FormField
                                control={form.control}
                                name="projectId"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Select Project</FormLabel>
                                    <Select 
                                      onValueChange={(val) => {
                                        field.onChange(val);
                                        const chosen = projects?.find(p => p.id === val);
                                        if (chosen?.clientId) {
                                          form.setValue('clientId', chosen.clientId);
                                        }
                                      }} 
                                      value={field.value}
                                    >
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select assigned project" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {(projects || []).map(p => (
                                                <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="title"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Title</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g., Cannot log in to my account" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Description</FormLabel>
                                <FormControl>
                                    <Textarea placeholder="Please provide as much detail as possible..." {...field} rows={6} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <FormField
                                control={form.control}
                                name="priority"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Priority</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select priority" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {priorities.map(p => (
                                                <SelectItem key={p} value={p}>{p}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>

                        <div className="flex justify-end pt-4">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {form.formState.isSubmitting ? 'Saving Progress...' : 'Submit Ticket'}
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </>
  );
}
