
'use client';

import { useProjects } from '@/context/projects-context';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import GroupTaskForm from '@/components/projects/group-task-form';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';

export default function ProjectSiteDailyTasksPage() {
  const { projectId, siteId } = useParams<{ projectId: string; siteId: string }>();
  const searchParams = useSearchParams();
  const { projects, updateProject, isLoading } = useProjects();
  const router = useRouter();
  const { toast } = useToast();
  
  const initialDate = searchParams.get('date');

  const project = useMemo(() => projects.find(p => p.id === projectId), [projects, projectId]);
  const site = useMemo(() => project?.projectSites?.find(s => s.id === siteId), [project, siteId]);

  if (isLoading) return <Skeleton className="h-screen w-full" />;
  if (!project || !site) return <div className="p-12 text-center">Site not found.</div>;

  // Adapt ProjectSite to look like a Project for the reusable GroupTaskForm
  const siteAsProject = {
    ...project,
    id: site.id, // Overriding ID for logging context
    name: site.name,
    workScopes: site.workScopes || [],
    groupWorkLogs: site.groupWorkLogs || [],
  };

  const handleUpdateSite = async (updatedSiteAsProject: any) => {
    if (!project || !site) return;
    
    // Create the updated site object by mapping the adapted project back to its specific site data
    const updatedSite = {
        ...site,
        workScopes: updatedSiteAsProject.workScopes,
        groupWorkLogs: updatedSiteAsProject.groupWorkLogs,
    };
    
    const updatedSites = project.projectSites!.map(s => s.id === siteId ? updatedSite : s);
    
    updateProject({ 
        ...project, 
        projectSites: updatedSites,
        updatedAt: new Date().toISOString() 
    });
    
    toast({ title: 'Daily Log Saved' });
    router.push(`/projects/${projectId}/sites/${siteId}`);
  };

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
            project={siteAsProject as any} 
            initialDate={initialDate || undefined}
            isEmbedded={true}
        />
    </div>
  );
}
