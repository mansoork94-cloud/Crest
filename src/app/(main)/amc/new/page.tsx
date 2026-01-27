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
import { useFirestore, useCollection, useMemoFirebase, addDocumentNonBlocking } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useProjects } from '@/context/projects-context';
import type { Client, Project } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const amcSchema = z.object({
  clientId: z.string().min(1, { message: 'Please select a client.' }),
  projectId: z.string().min(1, { message: 'Please select a project.' }),
  startDate: z.string().min(1, { message: 'Please select a start date.' }),
  endDate: z.string().min(1, { message: 'Please select an end date.' }),
  contractValue: z.coerce.number().min(0, { message: 'Contract value must be a positive number.' }),
  details: z.string().optional(),
});

export default function NewAmcPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  
  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const form = useForm<z.infer<typeof amcSchema>>({
    resolver: zodResolver(amcSchema),
    defaultValues: {
      clientId: '',
      projectId: '',
      startDate: '',
      endDate: '',
      contractValue: 0,
      details: '',
    },
  });

  const selectedClientId = form.watch('clientId');

  const filteredProjects = useMemo(() => {
    return projects.filter(p => p.clientId === selectedClientId);
  }, [projects, selectedClientId]);
  
  useEffect(() => {
      form.setValue('projectId', '');
  }, [selectedClientId, form]);

  function onSubmit(values: z.infer<typeof amcSchema>) {
    if (!firestore) return;

    const selectedClient = clients?.find(c => c.id === values.clientId);
    const selectedProject = projects.find(p => p.id === values.projectId);

    if (!selectedClient || !selectedProject) {
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Invalid client or project selected.',
        });
        return;
    }

    const amcCollectionRef = collection(firestore, 'amcs');
    
    const newAmcData = {
      ...values,
      clientName: selectedClient.name,
      projectName: selectedProject.name,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    
    addDocumentNonBlocking(amcCollectionRef, newAmcData);
    
    toast({
      title: 'AMC Created',
      description: `A new AMC for ${selectedProject.name} has been created.`,
    });
    router.push('/amc');
  }

  const isLoading = isClientsLoading || isProjectsLoading;

  if (isLoading) {
    return (
      <div>
        <Skeleton className="h-8 w-36 mb-6" />
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/amc">
                <ArrowLeft />
                Back to AMC
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Create New AMC</CardTitle>
                <CardDescription>
                    Fill in the details to create a new Annual Maintenance Contract.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="clientId"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Client</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select a client" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {clients?.map(client => (
                                                <SelectItem key={client.id} value={client.id}>{client.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="projectId"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Project</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value} disabled={!selectedClientId}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder={!selectedClientId ? "Select a client first" : "Select a project"} />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {filteredProjects.map(project => (
                                                <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <FormField
                                control={form.control}
                                name="startDate"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Start Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name="endDate"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>End Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                        <FormField
                            control={form.control}
                            name="contractValue"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Contract Value</FormLabel>
                                <FormControl>
                                    <Input type="number" placeholder="0.00" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="details"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Details (Optional)</FormLabel>
                                <FormControl>
                                    <Textarea placeholder="Enter any additional details about the contract..." {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="flex justify-end pt-4">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting ? 'Creating...' : 'Create AMC'}
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </div>
  );
}
