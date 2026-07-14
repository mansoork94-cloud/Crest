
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
import { useProjects } from '@/context/projects-context';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { ArrowLeft, Loader2, LayoutGrid } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import type { ProjectSite } from '@/lib/types';

const siteSchema = z.object({
  name: z.string().min(1, 'Site name is required.'),
  description: z.string().min(5, 'Please provide a brief description.'),
});

export default function NewProjectSitePage() {
  const router = useRouter();
  const { projectId } = useParams<{ projectId: string }>();
  const { projects, updateProject, isLoading } = useProjects();
  const project = projects.find(p => p.id === projectId);
  const { toast } = useToast();

  const form = useForm<z.infer<typeof siteSchema>>({
    resolver: zodResolver(siteSchema),
    defaultValues: { name: '', description: '' },
  });

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof siteSchema>) {
    if (!project) return;

    const newSite: ProjectSite = {
      id: `site-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      name: values.name,
      description: values.description,
      workScopes: [],
      groupWorkLogs: [],
    };

    const updatedSites = [...(project.projectSites || []), newSite];
    
    // Artificial delay
    await new Promise(resolve => setTimeout(resolve, 800));

    updateProject({ ...project, projectSites: updatedSites, updatedAt: new Date().toISOString() });
    
    toast({ title: 'Project Site Created', description: `"${values.name}" has been added to ${project.name}.` });
    form.reset();
    router.push(`/projects/${projectId}`);
  }

  if (isLoading) return <div className="p-12"><Loader2 className="animate-spin mx-auto h-8 w-8" /></div>;
  if (!project) return <div>Project not found.</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
        <Button variant="ghost" asChild className="mb-2">
            <Link href={`/projects/${projectId}`}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Back to Project
            </Link>
        </Button>

        <Card>
            <CardHeader>
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center text-primary">
                        <LayoutGrid className="h-6 w-6" />
                    </div>
                    <div>
                        <CardTitle className="font-headline text-2xl">New Project Site</CardTitle>
                        <CardDescription>Partition your project deliverables by physical site or phase.</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Site / Phase Name</FormLabel>
                                <FormControl><Input placeholder="e.g. Building A - Electrical" {...field} /></FormControl>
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
                                <FormControl><Textarea placeholder="What work is covered in this specific site?" {...field} rows={4} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="flex justify-end pt-4">
                            <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Create Site
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </div>
  );
}
