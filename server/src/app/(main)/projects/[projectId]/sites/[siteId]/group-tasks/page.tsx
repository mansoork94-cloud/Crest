'use client';

import { useProjects } from '@/context/projects-context';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import GroupTaskForm from '@/components/projects/group-task-form';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import type { Project } from '@/lib/types';

function ProjectSiteDailyTasksContent() {
  const { projectId, siteId } = useParams<{ projectId: string; siteId: string }>();
  const searchParams = useSearchParams();
  const { projects, updateProject, isLoading } = useProjects();
  const router = useRouter();
  const { toast } = useToast();
  
  const initialDate = searchParams.get('date');

  const project = useMemo(() => projects.find(p => p.id === projectId), [projects, projectId]);
  const site = useMemo(() => project?.projectSites?.find(s => s.id === siteId), [project, siteId]);

  const siteAsProject = useMemo(() => {
    if (!project || !site) return null;
    return {
      ...project,
      id: site.id, 
      name: site.name,
      workScopes: site.workScopes || [],
      groupWorkLogs: site.groupWorkLogs || [],
    } as Project;
  }, [project, site]);

  const handleUpdateSite = async (updatedSiteAsProject: Project) => {
    if (!project || !site) return;
    
    const updatedSite = {
        ...site,
        workScopes: updatedSiteAsProject.workScopes,
        groupWorkLogs: updatedSiteAsProject.groupWorkLogs,
    };
    
    const updatedSites = project.projectSites!.map(s => s.id === siteId ? updatedSite : s);
    
    await updateProject({ 
        ...project, 
        projectSites: updatedSites,
        updatedAt: new Date().toISOString() 
    });
    
    toast({ title: 'Daily Log Saved' });
    router.push(`/projects/${projectId}/sites/${siteId}`);
  };

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }
  if (!project || !site || !siteAsProject) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Daily Task Entry"
          subtitle="Site not found."
          icon={<ClipboardList className="h-5 w-5" />}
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
          <CardContent className="p-6 text-sm text-gray-600 text-center">Site not found.</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Daily Task Entry"
        subtitle={`${project.name} • ${site.name}`}
        badge={site.name}
        icon={<ClipboardList className="h-5 w-5" />}
        actions={
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.back()}
            className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {site.name}
          </Button>
        }
      />

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <ClipboardList className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-gray-900">Site Daily Work Log</CardTitle>
              <CardDescription className="text-xs text-gray-500">
                Log working hours, technical staff, and completed task quantities for {site.name}.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <GroupTaskForm 
              project={siteAsProject} 
              initialDate={initialDate || undefined}
              isEmbedded={true}
              onSave={handleUpdateSite}
          />
        </CardContent>
      </Card>
    </div>
  );
}

export default function ProjectSiteDailyTasksPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <ProjectSiteDailyTasksContent />
    </Suspense>
  );
}