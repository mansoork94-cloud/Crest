'use client';

import { useProjects } from '@/context/projects-context';
import { useParams, useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Edit, FolderKanban, ChevronRight, LayoutGrid, Clock, PlusCircle } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/firebase';
import WorkScopeList from '@/components/work-scopes/work-scope-list';
import GroupTaskHistory from '@/components/projects/group-task-history';
import ProjectStats from '@/components/projects/project-stats';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import type { Project } from '@/lib/types';

export default function ProjectSiteDashboardPage() {
  const { projectId, siteId } = useParams<{ projectId: string; siteId: string }>();
  const { projects, isLoading, updateProject } = useProjects();
  const { profile } = useAuth();
  const router = useRouter();

  const project = useMemo(() => projects.find(p => p.id === projectId), [projects, projectId]);
  const site = useMemo(() => project?.projectSites?.find(s => s.id === siteId), [project, siteId]);

  const isSystemManager = profile?.role === 'admin' || profile?.role === 'manager';
  const currentUserProjectRole = project?.members?.find(m => m.uid === profile?.uid)?.role;
  const canManage = isSystemManager;
  const canLogWork = isSystemManager || currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';

  const handleUpdateSiteAsProject = (updatedSiteAsProject: Project) => {
    if (!project || !site) return;
    const updatedSite = {
      ...site,
      workScopes: updatedSiteAsProject.workScopes,
      groupWorkLogs: updatedSiteAsProject.groupWorkLogs,
    };
    const updatedSites = project.projectSites!.map(s => s.id === siteId ? updatedSite : s);
    updateProject({ ...project, projectSites: updatedSites, updatedAt: new Date().toISOString() });
  };

  const handleDeleteWorkScopes = (workScopeIds: string[]) => {
    if (!project || !site) return;
    const updatedSite = {
      ...site,
      workScopes: (site.workScopes || []).filter(ws => !workScopeIds.includes(ws.id))
    };
    const updatedSites = project.projectSites!.map(s => s.id === siteId ? updatedSite : s);
    updateProject({ ...project, projectSites: updatedSites, updatedAt: new Date().toISOString() });
  };

  if (isLoading) return <Skeleton className="h-screen w-full" />;
  if (!project || !site) return <div className="p-12 text-center">Site not found.</div>;

  const siteAsProject = {
    ...project,
    id: site.id,
    parentProjectId: project.id, // For routing in child components
    name: site.name,
    description: site.description,
    workScopes: site.workScopes || [],
    groupWorkLogs: site.groupWorkLogs || [],
  };

  return (
    <div className="flex flex-col h-full">
      <header className="bg-card border-b p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center gap-2 mb-4">
              <Button variant="ghost" size="sm" onClick={() => router.push(`/projects/${project.id}`)}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> Back to {project.name}
              </Button>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start">
            <div>
              <h1 className="text-3xl font-headline font-bold text-foreground flex items-center gap-3">
                  <LayoutGrid className="text-primary h-7 w-7" /> {site.name}
              </h1>
              <p className="mt-1 text-muted-foreground max-w-2xl">{site.description}</p>
            </div>
            <div className="flex items-center gap-3 flex-shrink-0">
               {canManage && (
                 <Button asChild variant="outline" size="sm">
                   <Link href={`/projects/${projectId}/sites/${siteId}/edit`}>
                     <Edit className="mr-2 h-4 w-4" /> Edit Site Meta
                   </Link>
                 </Button>
               )}
               {canLogWork && (
                  <Button asChild>
                      <Link href={`/projects/${projectId}/sites/${siteId}/group-tasks`}>
                          Daily Task Entry
                      </Link>
                  </Button>
               )}
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-4 sm:p-6 bg-muted/5">
        <div className="max-w-7xl mx-auto space-y-8">
            <section className="space-y-4">
                <div className="flex justify-between items-center">
                    <h2 className="text-2xl font-headline font-bold flex items-center gap-2">
                        <FolderKanban className="text-primary h-6 w-6" /> Site Deliverables
                    </h2>
                    {canManage && (
                        <Button asChild size="sm" variant="outline">
                            <Link href={`/projects/${projectId}/sites/${siteId}/work-scopes/new`}>
                                <PlusCircle className="mr-2 h-4 w-4" /> Add Work Scope
                            </Link>
                        </Button>
                    )}
                </div>
                <WorkScopeList 
                    project={siteAsProject as any}
                    onDeleteWorkScopes={handleDeleteWorkScopes}
                    canManage={canManage}
                />
            </section>

            <section className="space-y-4">
                <div className="flex items-center gap-2 mb-4">
                    <Clock className="h-6 w-6 text-primary" />
                    <h2 className="text-2xl font-headline font-bold">Site Activity History</h2>
                </div>
                <GroupTaskHistory 
                    project={siteAsProject as any} 
                    onUpdate={handleUpdateSiteAsProject}
                />
            </section>

            <ProjectStats project={siteAsProject as any} />
        </div>
      </div>
    </div>
  );
}
