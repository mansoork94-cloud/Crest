'use client';

import type { Project, ProjectHandover, ProjectSite } from '@/lib/types';
import { useState, useMemo } from 'react';
import ProjectStats from './project-stats';
import { Button } from '@/components/ui/button';
import { FolderKanban, ArrowLeft, PlusCircle, Edit, FileText, MapPin, ChevronRight, LayoutGrid } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import WorkScopeList from '../work-scopes/work-scope-list';
import { formatDistanceToNow } from 'date-fns';
import { useAuth, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import ProjectMembers from './project-members';
import Link from 'next/link';
import GroupTaskHistory from './group-task-history';
import HandoverDialog from './handover-dialog';
import { collection, query, where } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

interface ProjectDashboardProps {
  project: Project;
}

export default function ProjectDashboard({ project }: ProjectDashboardProps) {
  const { updateProject } = useProjects();
  const { profile } = useAuth();
  const [showHandoverDialog, setShowHandoverDialog] = useState(false);
  const firestore = useFirestore();

  const projectHandoversQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'handovers'), where('projectId', '==', project.id));
  }, [firestore, project.id]);
  const { data: handovers } = useCollection<ProjectHandover>(projectHandoversQuery);

  const isHandoverAccepted = useMemo(() => {
    return handovers?.some(h => h.status === 'accepted' || h.status === 'acknowledged');
  }, [handovers]);

  const currentUserProjectRole = (Array.isArray(project.members) ? project.members : []).find(m => m.uid === profile?.uid)?.role;
  
  const isSystemManager = profile?.role === 'admin' || profile?.role === 'manager';
  const canManageProject = isSystemManager;
  const canLogDailyTasks = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor' || isSystemManager;
  
  const completionPercentage = useMemo(() => {
    // Aggregate progress across all sites if allowed, otherwise global
    const scopes = project.allowMultipleSites 
        ? (project.projectSites || []).flatMap(s => s.workScopes)
        : project.workScopes;

    const allTasks = (scopes || []).flatMap(ws => ws.tasks || []);
    if (allTasks.length === 0) return 0;
    
    const totalQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
    if (totalQuantity > 0) {
        const totalQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
        return (totalQuantityDone / totalQuantity) * 100;
    }
    return allTasks.every(t => t.status === 'Done') ? 100 : 0;
  }, [project.workScopes, project.projectSites, project.allowMultipleSites]);

  const handleDeleteWorkScopes = (workScopeIds: string[]) => {
    const newWorkScopes = (project.workScopes || []).filter(ws => !workScopeIds.includes(ws.id));
    updateProject({ ...project, workScopes: newWorkScopes });
  }

  return (
    <div className="flex flex-col h-full">
      <header className="bg-card border-b p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
          <Button variant="ghost" asChild className="mb-4">
              <Link href="/projects">
                  <ArrowLeft />
                  Back to Projects
              </Link>
          </Button>
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start">
            <div>
              <h1 className="text-3xl font-headline font-bold text-foreground">{project.name}</h1>
              {project.clientName && (
                <p className="text-lg font-bold text-muted-foreground">{project.clientName}</p>
              )}
              <p className="mt-1 text-muted-foreground max-w-2xl">{project.description}</p>
              {project.updatedAt && (
                <p className="text-xs text-muted-foreground mt-2">
                  Last updated: {formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}
                </p>
              )}
            </div>
            <div className="flex items-center gap-4 flex-shrink-0">
               {canManageProject && (
                 <Button asChild variant="outline">
                   <Link href={`/settings/projects/${project.id}/edit`}>
                     <Edit className="mr-2 h-4 w-4" /> Edit Project
                   </Link>
                 </Button>
               )}
               
               {completionPercentage >= 100 && (
                 <Button asChild variant="secondary" className="gap-2">
                    <Link href={`/projects/${project.id}/certificate`}>
                        <FileText className="h-4 w-4" />
                        Project Report
                    </Link>
                 </Button>
               )}

               {completionPercentage >= 100 && isSystemManager && (
                 <Button onClick={() => setShowHandoverDialog(true)} disabled={isHandoverAccepted}>Hand over</Button>
               )}
               
               {!project.allowMultipleSites && canLogDailyTasks && (
                  <Button asChild disabled={isHandoverAccepted}>
                      <Link href={`/projects/${project.id}/group-tasks`}>
                          Daily Task
                      </Link>
                  </Button>
               )}
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-4 sm:p-6 bg-muted/5">
        <div className="max-w-7xl mx-auto space-y-8">
          
          {/* Conditional Sites Section (Internal Project Sites) */}
          {project.allowMultipleSites && (
            <div className="space-y-4">
                <div className="flex justify-between items-center">
                    <h2 className="text-2xl font-headline font-bold flex items-center gap-2">
                        <LayoutGrid className="text-primary h-6 w-6" /> Project Sites
                    </h2>
                    {canManageProject && (
                        <Button asChild size="sm">
                            <Link href={`/projects/${project.id}/sites/new`}>
                                <PlusCircle className="mr-2 h-4 w-4" /> Add Site
                            </Link>
                        </Button>
                    )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {project.projectSites?.map(site => {
                        const allSiteTasks = (site.workScopes || []).flatMap(ws => ws.tasks || []);
                        const siteTotalQty = allSiteTasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                        const siteDoneQty = allSiteTasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
                        const siteProgress = siteTotalQty > 0 ? Math.round((siteDoneQty / siteTotalQty) * 100) : (allSiteTasks.length > 0 && allSiteTasks.every(t => t.status === 'Done') ? 100 : 0);

                        return (
                            <Card key={site.id} className="hover:border-primary/40 transition-all cursor-pointer group shadow-sm bg-card" asChild>
                                <Link href={`/projects/${project.id}/sites/${site.id}`}>
                                    <CardHeader className="p-4 pb-2">
                                        <div className="flex justify-between items-start">
                                            <CardTitle className="text-base font-bold truncate group-hover:text-primary transition-colors">{site.name}</CardTitle>
                                            <ChevronRight className="h-4 w-4 opacity-20 group-hover:opacity-100 transition-all transform group-hover:translate-x-1" />
                                        </div>
                                    </CardHeader>
                                    <CardContent className="p-4 pt-0">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">{site.workScopes?.length || 0} Work Scopes</span>
                                            <span className="text-[10px] font-black text-primary">{siteProgress}%</span>
                                        </div>
                                        <Progress value={siteProgress} className="h-1.5" />
                                        <p className="text-[10px] text-muted-foreground mt-3 italic line-clamp-2">{site.description || 'No description provided.'}</p>
                                    </CardContent>
                                </Link>
                            </Card>
                        );
                    })}
                    {(!project.projectSites || project.projectSites.length === 0) && (
                        <div className="col-span-full py-12 text-center border border-dashed rounded-lg bg-card">
                            <LayoutGrid className="h-10 w-10 text-muted-foreground/20 mx-auto mb-3" />
                            <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Empty Site Matrix</p>
                            <p className="text-xs text-muted-foreground mt-1">This project is partitioned by site but no entries exist yet.</p>
                            {canManageProject && (
                                <Button variant="link" asChild className="mt-4 text-xs font-bold uppercase">
                                    <Link href={`/projects/${project.id}/sites/new`}>Create your first project site</Link>
                                </Button>
                            )}
                        </div>
                    )}
                </div>
            </div>
          )}

          {/* Global Work Scopes (Visible only if Multiple Sites is disabled, or as shared deliverables) */}
          {!project.allowMultipleSites && (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-2xl font-headline font-bold flex items-center gap-2">
                    <FolderKanban className="text-primary h-6 w-6" /> Work Scopes
                  </h2>
                  {canManageProject && (
                    <Button asChild size="sm">
                      <Link href={`/projects/${project.id}/work-scopes/new`}>
                        <PlusCircle className="mr-2 h-4 w-4" /> Add Scope
                      </Link>
                    </Button>
                  )}
                </div>
                <WorkScopeList 
                  project={project}
                  onDeleteWorkScopes={handleDeleteWorkScopes}
                  canManage={canManageProject}
                />
              </div>
          )}
          
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-8">
                     {!project.allowMultipleSites && <GroupTaskHistory project={project} />}
                     <ProjectStats project={project} />
                </div>
                <div className="space-y-8">
                    <ProjectMembers project={project} />
                </div>
          </div>
        </div>
      </div>
      <HandoverDialog
        project={project}
        open={showHandoverDialog}
        onOpenChange={setShowHandoverDialog}
      />
    </div>
  );
}
