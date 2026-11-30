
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
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Loader2, LayoutGrid } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useEffect, useMemo } from 'react';

const siteSchema = z.object({
  name: z.string().min(1, 'Site name is required.'),
  description: z.string().optional().nullable().or(z.literal('')),
});

export default function EditProjectSitePage() {
  const router = useRouter();
  const { projectId, siteId } = useParams<{ projectId: string; siteId: string }>();
  const { projects, updateProject, isLoading } = useProjects();
  const project = projects.find(p => p.id === projectId);
  const site = project?.projectSites?.find(s => s.id === siteId);
  const { toast } = useToast();

  const form = useForm<z.infer<typeof siteSchema>>({
    resolver: zodResolver(siteSchema),
    defaultValues: { name: '', description: '' },
  });

  useEffect(() => {
    if (site) {
        form.reset({
            name: site.name || '',
            description: site.description || '',
        });
    }
  }, [site, form]);

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof siteSchema>) {
    if (!project || !site) return;

    const updatedSite = {
      ...site,
      name: values.name,
      description: values.description || '',
    };

    const updatedSites = (project.projectSites || []).map(s => s.id === siteId ? updatedSite : s);

    try {
      await updateProject({ ...project, projectSites: updatedSites, updatedAt: new Date().toISOString() });
      toast({ title: 'Project Site Updated' });
      form.reset(values);
      router.push(`/projects/${projectId}/sites/${siteId}`);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: err.message || 'Failed to update project site.' });
    }
  }

  const onError = (errors: any) => {
    console.error("Form Validation Errors:", errors);
    const firstKey = Object.keys(errors)[0];
    const message = errors[firstKey]?.message || `Please check the ${firstKey} field.`;
    toast({
      variant: 'destructive',
      title: 'Validation Error',
      description: message,
    });
  };

  if (isLoading) return <div className="p-12 text-center"><Loader2 className="animate-spin mx-auto h-8 w-8" /></div>;
  if (!project || !site) return <div>Site not found.</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
        <Button variant="ghost" asChild className="mb-2">
            <Link href={`/projects/${projectId}/sites/${siteId}`}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Back to Site
            </Link>
        </Button>

        <Card>
            <CardHeader>
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center text-primary">
                        <LayoutGrid className="h-6 w-6" />
                    </div>
                    <div>
                        <CardTitle className="font-headline text-2xl">Edit Project Site</CardTitle>
                        <CardDescription>Update the meta information for this operational site.</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit, onError)} className="space-y-6 pt-4">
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
                                <FormControl><Textarea placeholder="What work is covered in this specific site?" {...field} value={field.value ?? ''} rows={4} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="flex justify-end pt-4">
                            <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Save Changes
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </div>
  );
}
