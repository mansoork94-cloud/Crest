
'use client';

import { useProjects } from '@/context/projects-context';
import { useParams, useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, PlusCircle, Edit, FolderKanban, ChevronRight, LayoutGrid, Clock } from 'lucide-react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '@/firebase';
import WorkScopeList from '@/components/work-scopes/work-scope-list';
import GroupTaskHistory from '@/components/projects/group-task-history';
import ProjectStats from '@/components/projects/project-stats';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';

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

  const handleUpdateProject = (updatedProject: any) => {
    updateProject(updatedProject);
  };

  const handleDeleteWorkScopes = (workScopeIds: string[]) => {
    if (!project || !site) return;
    const updatedSite = {
      ...site,
      workScopes: (site.workScopes || []).filter(ws => !workScopeIds.includes(ws.id))
    };
    const updatedSites = project.projectSites!.map(s => s.id === siteId ? updatedSite : s);
    handleUpdateProject({ ...project, projectSites: updatedSites });
  };

  if (isLoading) return <Skeleton className="h-screen w-full" />;
  if (!project || !site) return <div className="p-12 text-center">Site not found.</div>;

  // Create an adapted "Project" object for reusable components that expect a project structure
  const siteAsProject = {
    ...project,
    id: site.id, // Overriding ID for logging context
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
              <Button variant="ghost" size="sm" asChild>
                  <Link href={`/projects/${projectId}`}>
                      <ArrowLeft className="mr-2 h-4 w-4" /> Project Overview
                  </Link>
              </Button>
              <ChevronRight className="h-3 w-3 opacity-30" />
              <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20">{project.name}</Badge>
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
                <GroupTaskHistory project={siteAsProject as any} />
            </section>

            <ProjectStats project={siteAsProject as any} />
        </div>
      </div>
    </div>
  );
}
