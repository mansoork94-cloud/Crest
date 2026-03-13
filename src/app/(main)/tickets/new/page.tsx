'use client';

import { useState, useMemo } from 'react';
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
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Client, TicketPriority } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ticketSchema = z.object({
  title: z.string().min(5, { message: 'Title must be at least 5 characters.' }),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  projectId: z.string().optional(),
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
      projectId: '',
      priority: 'Medium',
    },
  });

  const clientProjects = useMemo(() => {
    if (!profile || profile.role !== 'client' || !projects) {
        return [];
    }
    
    // If projectIds is defined (even as an empty array), respect it.
    if (profile.projectIds) {
        return projects.filter(p => profile.projectIds!.includes(p.id));
    }
    
    // Fallback to filtering by clientId ONLY if projectIds is not defined at all.
    if (profile.clientId) {
        return projects.filter(p => p.clientId === profile.clientId);
    }
    
    return [];
  }, [projects, profile]);

  async function onSubmit(values: z.infer<typeof ticketSchema>) {
    if (!firestore || !profile || profile.role !== 'client' || !profile.clientId) {
      toast({ variant: 'destructive', title: 'Error', description: 'You must be a client to submit a ticket.' });
      return;
    }
    
    const selectedProject = projects.find(p => p.id === values.projectId);
    const client = clients?.find(c => c.id === profile.clientId);
    if (!client) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not find client information.' });
      return;
    }

    const ticketsCollectionRef = collection(firestore, 'tickets');
    const now = new Date().toISOString();

    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));

    const newTicketData = {
      ...values,
      clientId: profile.clientId,
      clientName: client.name,
      projectId: selectedProject?.id || '',
      projectName: selectedProject?.name || '',
      status: 'Open',
      createdAt: now,
      updatedAt: now,
      submittedByUid: profile.uid,
      submittedByName: profile.displayName || profile.email,
    };
    
    addDocumentNonBlocking(ticketsCollectionRef, newTicketData);
    
    toast({
      title: 'Ticket Submitted',
      description: 'Your support ticket has been submitted. We will get back to you shortly.',
    });
    router.push('/tickets');
  }

  const isLoading = isAuthLoading || isProjectsLoading || isClientsLoading;

  if (isLoading) {
    return (
      <div>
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
           <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/tickets">
                    <ArrowLeft />
                    Back to Tickets
                </Link>
            </Button>
            <p>Only client users can create tickets.</p>
        </div>
      )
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
                                name="projectId"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Related Project (Optional)</FormLabel>
                                    <Select 
                                      onValueChange={(value) => field.onChange(value === 'none' ? '' : value)} 
                                      value={field.value || 'none'}
                                    >
                                    <FormControl>
                                        <SelectTrigger>
                                        <SelectValue placeholder="Select a project" />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        <SelectItem value="none">None</SelectItem>
                                        {clientProjects.map(project => (
                                            <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name="priority"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Priority</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                    <FormControl>
                                        <SelectTrigger>
                                        <SelectValue />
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
