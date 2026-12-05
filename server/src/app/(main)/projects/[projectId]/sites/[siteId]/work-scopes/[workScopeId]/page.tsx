'use client';

import WorkScopeDashboard from '@/components/work-scopes/work-scope-dashboard';
import { useProjects } from '@/context/projects-context';
import { Skeleton } from '@/components/ui/skeleton';
import { notFound, useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/firebase';
import { useEffect, useMemo } from 'react';
import type { Project } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';

export default function ProjectSiteWorkScopePage() {
  const params = useParams<{ projectId: string; siteId: string; workScopeId: string }>();
  const { projects, isLoading, updateProject } = useProjects();
  const { profile } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  
  const isClient = profile?.role === 'client';

  useEffect(() => {
    if (isClient && !isLoading) {
        router.replace(`/projects/${params.projectId}`);
    }
  }, [isClient, isLoading, router, params.projectId]);

  const project = useMemo(() => projects.find(p => p.id === params.projectId), [projects, params.projectId]);
  const site = useMemo(() => project?.projectSites?.find(s => s.id === params.siteId), [project, params.siteId]);
  const workScope = useMemo(() => site?.workScopes.find(ws => ws.id === params.workScopeId), [site, params.workScopeId]);

  const handleUpdateSite = async (updatedSiteAsProject: Project) => {
    if (!project || !site) return;
    
    const updatedSite = {
        ...site,
        workScopes: updatedSiteAsProject.workScopes,
        groupWorkLogs: updatedSiteAsProject.groupWorkLogs,
    };
    
    const updatedSites = project.projectSites!.map(s => s.id === params.siteId ? updatedSite : s);
    
    await updateProject({ 
        ...project, 
        projectSites: updatedSites,
        updatedAt: new Date().toISOString() 
    });
    
    toast({ title: 'Tasks Updated' });
  };

  if (isLoading || isClient) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }
  
  if (!project || !site || !workScope) return notFound();

  const siteAsProject = {
    ...project,
    id: site.id,
    parentProjectId: project.id,
    name: site.name,
    description: site.description,
    workScopes: site.workScopes || [],
    groupWorkLogs: site.groupWorkLogs || [],
  };

  return <WorkScopeDashboard project={siteAsProject as any} workScope={workScope} onUpdate={handleUpdateSite} />;
}
