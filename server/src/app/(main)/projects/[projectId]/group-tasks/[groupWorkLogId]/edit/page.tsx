'use client';

import { useProjects } from '@/context/projects-context';
import { notFound, useParams, useSearchParams, useRouter } from 'next/navigation';
import GroupTaskForm from '@/components/projects/group-task-form';
import { Skeleton } from '@/components/ui/skeleton';
import { useMemo, Suspense } from 'react';
import type { Project } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';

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

  if (isLoading) return <Skeleton className="h-screen w-full" />;
  if (!project || !targetData) return notFound();

  return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => router.back()} className="mb-2">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Dashboard
        </Button>
        <GroupTaskForm 
            project={targetData.siteAsProject} 
            groupWorkLog={targetData.log} 
            isEmbedded={true}
            onSave={handleSave}
        />
      </div>
  );
}

export default function EditDailyTaskLogPage() {
  return (
    <Suspense fallback={<Skeleton className="h-screen w-full" />}>
      <EditDailyTaskLogContent />
    </Suspense>
  );
}

