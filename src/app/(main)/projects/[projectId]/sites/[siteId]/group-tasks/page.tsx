'use client';

import { useProjects } from '@/context/projects-context';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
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

  if (isLoading) return <Skeleton className="h-screen w-full" />;
  if (!project || !site || !siteAsProject) return <div className="p-12 text-center">Site not found.</div>;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
        <div className="flex items-center gap-2 mb-2">
            <Button variant="ghost" size="sm" onClick={() => router.back()}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Back to {site.name}
            </Button>
        </div>
        
        <div className="mb-4">
            <h1 className="text-3xl font-headline font-bold">Daily Task Entry</h1>
            <div className="flex items-center gap-2 mt-1">
                <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20">{project.name}</Badge>
                <span className="text-muted-foreground text-sm">/</span>
                <span className="text-sm font-medium">{site.name}</span>
            </div>
        </div>

        <GroupTaskForm 
            project={siteAsProject} 
            initialDate={initialDate || undefined}
            isEmbedded={true}
            onSave={handleUpdateSite}
        />
    </div>
  );
}

export default function ProjectSiteDailyTasksPage() {
  return (
    <Suspense fallback={<Skeleton className="h-screen w-full" />}>
      <ProjectSiteDailyTasksContent />
    </Suspense>
  );
}