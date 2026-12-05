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
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { Skeleton } from '@/components/ui/skeleton';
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
    

    updateProject({ ...project, projectSites: updatedSites, updatedAt: new Date().toISOString() });
    
    toast({ title: 'Project Site Created', description: `"${values.name}" has been added to ${project.name}.` });
    form.reset();
    router.back();
  }

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }
  if (!project) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="New Project Site"
          subtitle="Project not found."
          icon={<LayoutGrid className="h-5 w-5" />}
          actions={
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardContent className="p-6 text-sm text-gray-600">Project not found.</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="New Project Site"
        subtitle={`Partition your project deliverables by physical site or phase for ${project.name}.`}
        badge={project.name}
        icon={<LayoutGrid className="h-5 w-5" />}
        actions={
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.back()}
            className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Button>
        }
      />

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <LayoutGrid className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-gray-900">Site Specifications</CardTitle>
              <CardDescription className="text-xs text-gray-500">
                Define the site name and operational scope description.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="p-4 sm:p-6 space-y-5">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-gray-700">Site / Phase Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Building A - Electrical" className="rounded-xl h-10" {...field} />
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
                    <FormLabel className="text-xs font-semibold text-gray-700">Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="What work is covered in this specific site?" className="rounded-xl min-h-[110px]" {...field} rows={4} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
            <CardFooter className="bg-[#fafcfb] border-t border-gray-100 py-3.5 px-4 sm:px-5 flex items-center justify-between">
              <Button
                type="button"
                variant="ghost"
                onClick={() => router.back()}
                className="rounded-xl text-xs font-semibold text-gray-600 hover:text-gray-900"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting}
                className="rounded-xl px-6 h-10 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-sm"
              >
                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Site
              </Button>
            </CardFooter>
          </form>
        </Form>
      </Card>
    </div>
  );
}
