'use client';

import { useProjects } from '@/context/projects-context';
import { notFound, useParams, useSearchParams, useRouter } from 'next/navigation';
import GroupTaskForm from '@/components/projects/group-task-form';
import { Skeleton } from '@/components/ui/skeleton';
import { useMemo, Suspense } from 'react';
import type { Project } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { ArrowLeft, Edit } from 'lucide-react';

function EditDailyTaskLogContent() {
  const params = useParams<{ projectId: string; groupWorkLogId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const { projects, isLoading, updateProject } = useProjects();
  
  const siteId = searchParams.get('siteId');

  const project = useMemo(() => projects.find(p => p.id === params.projectId), [projects, params.projectId]);

  const targetData = useMemo(() => {
    if (!project) return null;
    
    if (siteId) {
        const site = project.projectSites?.find(s => s.id === siteId);
        if (!site) return null;
        
        const log = site.groupWorkLogs?.find(l => l.id === params.groupWorkLogId);
        if (!log) return null;

        return {
            siteAsProject: {
                ...project,
                id: site.id,
                name: site.name,
                description: site.description || '',
                workScopes: site.workScopes || [],
                groupWorkLogs: site.groupWorkLogs || [],
            } as Project,
            log
        };
    } else {
        const log = project.groupWorkLogs?.find(l => l.id === params.groupWorkLogId);
        if (!log) return null;
        return { siteAsProject: project, log };
    }
  }, [project, siteId, params.groupWorkLogId]);

  const handleSave = async (updatedItemAsProject: Project) => {
    if (!project) return;

    try {
        if (siteId) {
            const updatedSite = {
                id: updatedItemAsProject.id,
                name: updatedItemAsProject.name,
                description: updatedItemAsProject.description || '',
                workScopes: updatedItemAsProject.workScopes,
                groupWorkLogs: updatedItemAsProject.groupWorkLogs || [],
            };

            const updatedSites = (project.projectSites || []).map(s => 
                s.id === siteId ? updatedSite : s
            );

            await updateProject({
                ...project,
                projectSites: updatedSites,
                updatedAt: new Date().toISOString()
            });
        } else {
            await updateProject({
                ...updatedItemAsProject,
                updatedAt: new Date().toISOString()
            });
        }
        
        toast({ title: "Progress Updated Successfully" });
        router.push(`/projects/${project.id}${siteId ? `/sites/${siteId}` : ''}`);
    } catch (e: any) {
        toast({
            variant: "destructive",
            title: "Update Failed",
            description: e.message
        });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }
  if (!project || !targetData) return notFound();

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Edit Daily Task Log"
        subtitle={siteId ? `${project.name} • ${targetData.siteAsProject.name}` : project.name}
        badge={targetData.log.date}
        icon={<Edit className="h-5 w-5" />}
        actions={
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.back()}
            className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Button>
        }
      />

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <Edit className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-gray-900">Daily Work Log Details</CardTitle>
              <CardDescription className="text-xs text-gray-500">
                Modify logged hours, staff assignments, or completed task quantities.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <GroupTaskForm 
              project={targetData.siteAsProject} 
              groupWorkLog={targetData.log} 
              isEmbedded={true}
              onSave={handleSave}
          />
        </CardContent>
      </Card>
    </div>
  );
}

export default function EditDailyTaskLogPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <EditDailyTaskLogContent />
    </Suspense>
  );
}

