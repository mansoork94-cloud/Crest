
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
import { ArrowLeft, Loader2, LayoutGrid, Edit } from 'lucide-react';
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

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }
  if (!project || !site) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Edit Project Site"
          subtitle="Site not found."
          icon={<Edit className="h-5 w-5" />}
          actions={
            <Button
              asChild
              variant="ghost"
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <Link href={`/projects/${projectId}`}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Project
              </Link>
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardContent className="p-6 text-sm text-gray-600">Site not found.</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Edit Project Site"
        subtitle={`Update the operational metadata for ${site.name} (${project.name}).`}
        badge={site.name}
        icon={<Edit className="h-5 w-5" />}
        actions={
          <Button
            asChild
            variant="ghost"
            className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
          >
            <Link href={`/projects/${projectId}/sites/${siteId}`}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Site
            </Link>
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
              <CardTitle className="text-base font-bold text-gray-900">Site Details</CardTitle>
              <CardDescription className="text-xs text-gray-500">
                Update the name and scope description for this site.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, onError)}>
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
                      <Textarea placeholder="What work is covered in this specific site?" className="rounded-xl min-h-[110px]" {...field} value={field.value ?? ''} rows={4} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
            <CardFooter className="bg-[#fafcfb] border-t border-gray-100 py-3.5 px-4 sm:px-5 flex items-center justify-between">
              <Button
                asChild
                type="button"
                variant="ghost"
                className="rounded-xl text-xs font-semibold text-gray-600 hover:text-gray-900"
              >
                <Link href={`/projects/${projectId}/sites/${siteId}`}>Cancel</Link>
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting}
                className="rounded-xl px-6 h-10 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-sm"
              >
                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Changes
              </Button>
            </CardFooter>
          </form>
        </Form>
      </Card>
    </div>
  );
}
