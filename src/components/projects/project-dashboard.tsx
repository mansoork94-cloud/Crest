'use client';

import type { Project, ProjectHandover, ProjectSite } from '@/lib/types';
import { useState, useMemo } from 'react';
import ProjectStats from './project-stats';
import { Button, buttonVariants } from '@/components/ui/button';
import { FolderKanban, ArrowLeft, PlusCircle, Edit, FileText, ChevronRight, LayoutGrid, Clock, Trash2, Loader2, Lock, Activity } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import WorkScopeList from '../work-scopes/work-scope-list';
import { formatDistanceToNow } from 'date-fns';
import { useAuth, useCollection, useValue, useFirestore, useMemoFirebase } from '@/firebase';
import ProjectMembers from './project-members';
import Link from 'next/link';
import GroupTaskHistory from './group-task-history';
import HandoverDialog from './handover-dialog';
import { collection, query, where } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

interface ProjectDashboardProps {
  project: Project;
}

export default function ProjectDashboard({ project }: ProjectDashboardProps) {
  const router = useRouter();
  const { updateProject } = useProjects();
  const { profile } = useAuth();
  const { toast } = useToast();
  const [showHandoverDialog, setShowHandoverDialog] = useState(false);
  const [siteToDelete, setSiteToDelete] = useState<ProjectSite | null>(null);
  const [isDeletingSite, setIsDeletingSite] = useState(false);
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
  
  const isSystemManager = profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'office-staff';
  const canManageProject = isSystemManager;
  const canLogDailyTasks = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor' || isSystemManager;
  
  const completionPercentage = useMemo(() => {
    if (!project.allowMultipleSites) {
        const tasks = project.workScopes.flatMap(ws => ws.tasks || []);
        if (tasks.length === 0) return 0;
        const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
        if (totalQty > 0) {
            return (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
        }
        return tasks.every(t => t.status === 'Done') ? 100 : 0;
    } else {
        const sites = project.projectSites || [];
        if (sites.length === 0) return 0;
        const siteProgresses = sites.map(s => {
            const tasks = (s.workScopes || []).flatMap(ws => ws.tasks || []);
            const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
            if (totalQty > 0) return (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
            return tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
        });
        return siteProgresses.reduce((acc, p) => acc + p, 0) / siteProgresses.length;
    }
  }, [project.workScopes, project.projectSites, project.allowMultipleSites]);

  const handleDeleteWorkScopes = (workScopeIds: string[]) => {
    const newWorkScopes = (project.workScopes || []).filter(ws => !workScopeIds.includes(ws.id));
    updateProject({ ...project, workScopes: newWorkScopes });
  };

  const handleDeleteSite = async () => {
    if (!siteToDelete) return;
    const hasHistory = (siteToDelete.groupWorkLogs || []).length > 0;
    if (hasHistory) {
        toast({ variant: 'destructive', title: 'Action blocked', description: 'Cannot delete site with activity history.' });
        return;
    }

    setIsDeletingSite(true);

    try {
        await new Promise(resolve => setTimeout(resolve, 800));

        const updatedSites = (project.projectSites || []).filter(s => s.id !== siteToDelete.id);
        const updatedSiteIds = (project.siteIds || []).filter(id => id !== siteToDelete.id);

        await updateProject({
            ...project,
            projectSites: updatedSites,
            siteIds: updatedSiteIds,
            updatedAt: new Date().toISOString()
        });

        toast({
            title: 'Site Removed',
            description: `"${siteToDelete.name}" has been removed.`
        });
    } catch (e: any) {
        toast({
            variant: 'destructive',
            title: 'Error',
            description: e.message || 'Could not delete site.'
        });
    } finally {
        setIsDeletingSite(false);
        setSiteToDelete(null);
    }
  };

  const siteToDeleteHasHistory = siteToDelete ? (siteToDelete.groupWorkLogs || []).length > 0 : false;

  return (
    <div className="flex flex-col h-full">
      <header className="bg-card border-b p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
          <Button variant="ghost" asChild className="mb-4">
              <Link href="/projects">
                  <ArrowLeft className="mr-2 h-4 w-4" />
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
            <div className="flex items-center gap-2 sm:gap-4 flex-wrap flex-shrink-0">
               {canManageProject && (
                 <Button asChild variant="outline" size="sm">
                   <Link href={`/settings/projects/${project.id}/edit`}>
                     <Edit className="mr-2 h-4 w-4" /> Edit Project
                   </Link>
                 </Button>
               )}
               
               <Button asChild variant="outline" size="sm" className="gap-2">
                 <Link href={`/projects/${project.id}/progress-report`}>
                   <Activity className="h-4 w-4 text-primary" />
                   Progress Report
                 </Link>
               </Button>

               {completionPercentage >= 100 && (
                 <Button asChild variant="secondary" size="sm" className="gap-2">
                    <Link href={`/projects/${project.id}/certificate`}>
                        <FileText className="h-4 w-4" />
                        Completion Report
                    </Link>
                 </Button>
               )}

               {completionPercentage >= 100 && isSystemManager && (
                 <Button size="sm" onClick={() => setShowHandoverDialog(true)} disabled={isHandoverAccepted}>Hand over</Button>
               )}
               
               {!project.allowMultipleSites && canLogDailyTasks && (
                  <Button asChild size="sm" disabled={isHandoverAccepted}>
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
                            <Card key={site.id} className="hover:border-primary/40 transition-all cursor-pointer group shadow-sm bg-card relative overflow-hidden">
                                <Link href={`/projects/${project.id}/sites/${site.id}`} className="block h-full">
                                    <CardHeader className="p-4 pb-2">
                                        <div className="flex justify-between items-start pr-8">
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
                                {canManageProject && (
                                    <Button 
                                        variant="ghost" 
                                        size="icon" 
                                        className="absolute top-2 right-2 h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity z-10"
                                        onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setSiteToDelete(site);
                                        }}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                )}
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

          {!project.allowMultipleSites && (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-2xl font-headline font-bold flex items-center gap-2">
                    <FolderKanban className="text-primary h-6 w-6" /> Work Scopes
                  </h2>
                  {canManageProject && (
                    <Button asChild size="sm" variant="outline">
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

      <AlertDialog open={!!siteToDelete} onOpenChange={(open) => !open && !isDeletingSite && setSiteToDelete(null)}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>{siteToDeleteHasHistory ? 'Deletion Restricted' : 'Remove Project Site?'}</AlertDialogTitle>
                <AlertDialogDescription>
                    {siteToDeleteHasHistory ? (
                        <div className="space-y-4">
                            <div className="flex items-start gap-2 p-3 bg-destructive/5 rounded-lg border border-destructive/10 text-destructive text-sm font-medium">
                                <Lock className="h-4 w-4 mt-0.5" />
                                <p>This site contains <strong>Site Activity History</strong> (Daily Logs) and cannot be removed.</p>
                            </div>
                            <p>To preserve audit integrity and accurate project accounting, sites with recorded work history must remain part of the project record.</p>
                        </div>
                    ) : (
                        <>
                            This will permanently delete "{siteToDelete?.name}" from this project, along with all its work scopes.
                            <br /><br />
                            <span className="font-bold text-destructive">This action cannot be undone.</span>
                        </>
                    )}
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel disabled={isDeletingSite}>Cancel</AlertDialogCancel>
                {!siteToDeleteHasHistory && (
                    <AlertDialogAction 
                        onClick={handleDeleteSite} 
                        className={cn(buttonVariants({ variant: 'destructive' }), "font-bold")}
                        disabled={isDeletingSite}
                    >
                        {isDeletingSite && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Delete Site
                    </AlertDialogAction>
                )}
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
