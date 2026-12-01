'use client';

import type { Project, ProjectHandover, ProjectSite, UserProfile } from '@/lib/types';
import { useState, useMemo } from 'react';
import ProjectStats from './project-stats';
import { Button, buttonVariants } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
  FolderKanban, 
  ArrowLeft, 
  PlusCircle, 
  Edit, 
  FileText, 
  ChevronRight, 
  LayoutGrid, 
  Clock, 
  Trash2, 
  Loader2, 
  Lock, 
  Activity,
  Building2,
  Layers,
  Plus,
  Sparkles,
  UserCheck,
  Crown
} from 'lucide-react';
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
import { cn } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

function getSafeWorkScopes(wsData: any): any[] {
  if (!wsData) return [];
  if (Array.isArray(wsData)) return wsData;
  if (typeof wsData === 'string') {
    try {
      const parsed = JSON.parse(wsData);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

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

  const { data: allUsers } = useCollection<UserProfile>('users');

  const isHandoverAccepted = useMemo(() => {
    return handovers?.some(h => h.status === 'accepted' || h.status === 'acknowledged');
  }, [handovers]);

  const currentUserProjectRole = (Array.isArray(project.members) ? project.members : []).find(m => m.uid === profile?.uid)?.role;
  
  const isSystemManager = profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'office-staff' || profile?.role === 'project staff' || profile?.role === 'sales';
  const isProjectMember = currentUserProjectRole === 'owner' || currentUserProjectRole === 'lead' || currentUserProjectRole === 'editor';
  const canManageProject = isSystemManager || isProjectMember;
  const canLogDailyTasks = canManageProject;
  
  const completionPercentage = useMemo(() => {
    if (!project.allowMultipleSites) {
        const scopes = getSafeWorkScopes(project.workScopes);
        const tasks = scopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
        if (tasks.length === 0) return 0;
        const totalQty = tasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
        if (totalQty > 0) {
            return (tasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0) / totalQty) * 100;
        }
        return tasks.every(t => t?.status === 'Done') ? 100 : 0;
    } else {
        const sites = project.projectSites || [];
        if (sites.length === 0) return 0;
        const siteProgresses = sites.map(s => {
            const siteScopes = getSafeWorkScopes(s?.workScopes);
            const tasks = siteScopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
            const totalQty = tasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
            if (totalQty > 0) return (tasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0) / totalQty) * 100;
            return tasks.length > 0 && tasks.every(t => t?.status === 'Done') ? 100 : 0;
        });
        return siteProgresses.reduce((acc, p) => acc + p, 0) / siteProgresses.length;
    }
  }, [project.workScopes, project.projectSites, project.allowMultipleSites]);

  const handleDeleteWorkScopes = (workScopeIds: string[]) => {
    const newWorkScopes = getSafeWorkScopes(project.workScopes).filter(ws => !workScopeIds.includes(ws.id));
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
    <div className="flex flex-col min-h-full space-y-4 pb-8">
      {/* Top Navigation & Header Banner */}
      <div className="space-y-3">
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => router.push('/projects')} 
          className="rounded-xl text-xs font-semibold gap-1.5 hover:bg-muted h-8"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Projects
        </Button>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-card border border-border/80 rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-headline font-bold tracking-tight text-foreground">{project.name}</h1>
              {project.clientName && (
                <Badge variant="secondary" className="gap-1 px-2.5 py-0.5 text-xs font-bold bg-primary/10 text-primary border-primary/20 rounded-full">
                  <Building2 className="h-3.5 w-3.5" />
                  {project.clientName}
                </Badge>
              )}
              {(() => {
                const rawMembers = Array.isArray(project.members) ? project.members : (typeof project.members === 'string' ? (() => { try { return JSON.parse(project.members); } catch { return []; } })() : []);
                const leadMember = rawMembers.find((m: any) => m.role === 'lead');
                if (!leadMember) return null;

                const mUid = leadMember.uid || leadMember.id;
                const userProfile = allUsers?.find(u => (u.uid || (u as any).id) === mUid || u.email === leadMember.email);
                const photoURL = userProfile?.photoURL || leadMember.photoURL;
                const displayName = leadMember.displayName || userProfile?.displayName || `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim() || leadMember.email;

                return (
                  <div className="flex items-center gap-3.5 px-4 py-2 rounded-2xl border border-indigo-200/90 dark:border-indigo-800/90 bg-gradient-to-r from-indigo-50/90 via-indigo-50/40 to-background dark:from-indigo-950/50 dark:to-background shadow-sm hover:shadow-md transition-all group">
                    <div className="relative shrink-0">
                      <Avatar className="h-16 w-16 border-2 border-white dark:border-zinc-900 shrink-0 shadow-md ring-4 ring-indigo-500/20 group-hover:ring-indigo-500/40 transition-all">
                        <AvatarImage src={photoURL || undefined} className="object-cover" />
                        <AvatarFallback className="text-lg font-black bg-indigo-200 text-indigo-900">
                          {displayName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="absolute bottom-0 right-0 h-4 w-4 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900 shadow-xs" title="Active Project Lead" />
                    </div>
                    <div className="flex flex-col text-left justify-center min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        <UserCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span>Project Lead</span>
                      </div>
                      <span className="font-headline font-bold text-base text-foreground leading-snug truncate">{displayName}</span>
                      <span className="text-[11px] text-muted-foreground font-medium truncate">{userProfile?.jobTitle || leadMember.email}</span>
                    </div>
                  </div>
                );
              })()}
              {project.category && (
                <Badge variant="outline" className="gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full border-border/60">
                  <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                  {project.category}
                </Badge>
              )}
              {project.poNumber && (
                <Badge variant="outline" className="gap-1 px-2.5 py-0.5 text-xs font-bold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80">
                  <FileText className="h-3.5 w-3.5 text-[#52ab76]" />
                  PO #: {project.poNumber}
                </Badge>
              )}
            </div>

            {project.description && (
              <p className="text-xs text-muted-foreground max-w-3xl leading-relaxed">
                {project.description}
              </p>
            )}

            {project.updatedAt && (
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-0.5">
                <Clock className="h-3 w-3 text-muted-foreground" />
                <span>Last updated {formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {canManageProject && (
              <Button asChild variant="outline" size="sm" className="rounded-xl text-xs font-semibold h-9 px-3.5">
                <Link href={`/settings/projects/${project.id}/edit`}>
                  <Edit className="mr-1.5 h-3.5 w-3.5" /> Edit Project
                </Link>
              </Button>
            )}
            
            <Button asChild variant="outline" size="sm" className="rounded-xl text-xs font-semibold h-9 px-3.5 gap-1.5">
              <Link href={`/projects/${project.id}/progress-report`}>
                <Activity className="h-3.5 w-3.5 text-primary" />
                Progress Report
              </Link>
            </Button>

            {completionPercentage >= 100 && (
              <Button asChild variant="secondary" size="sm" className="rounded-xl text-xs font-semibold h-9 px-3.5 gap-1.5">
                <Link href={`/projects/${project.id}/certificate`}>
                  <FileText className="h-3.5 w-3.5" />
                  Completion Report
                </Link>
              </Button>
            )}

            {completionPercentage >= 100 && isSystemManager && (
              <Button 
                size="sm" 
                onClick={() => setShowHandoverDialog(true)} 
                disabled={isHandoverAccepted}
                className="rounded-xl text-xs font-semibold h-9 px-3.5"
              >
                Hand Over Project
              </Button>
            )}
            
            {!project.allowMultipleSites && canLogDailyTasks && (
              <Button 
                asChild 
                size="sm" 
                disabled={isHandoverAccepted}
                className="rounded-xl text-xs font-semibold h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <Link href={`/projects/${project.id}/group-tasks`}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Daily Task
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="space-y-6">
        {/* KPI Metric Stats Bar */}
        <ProjectStats project={project} />

        {/* 2-Column Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Main Left Section: Work Scopes & History */}
          <div className="lg:col-span-2 space-y-6">
            {/* Project Sites Matrix (If Multi-Site Enabled) */}
            {project.allowMultipleSites && (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-xl font-headline font-bold flex items-center gap-2">
                    <LayoutGrid className="text-primary h-5 w-5" /> Project Sites
                  </h2>
                  {canManageProject && (
                    <Button asChild size="sm" className="rounded-xl text-xs font-semibold">
                      <Link href={`/projects/${project.id}/sites/new`}>
                        <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Add Site
                      </Link>
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {project.projectSites?.map(site => {
                    const siteScopes = getSafeWorkScopes(site.workScopes);
                    const allSiteTasks = siteScopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
                    const siteTotalQty = allSiteTasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
                    const siteDoneQty = allSiteTasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0);
                    const siteProgress = siteTotalQty > 0 ? Math.round((siteDoneQty / siteTotalQty) * 100) : (allSiteTasks.length > 0 && allSiteTasks.every(t => t?.status === 'Done') ? 100 : 0);

                    return (
                      <Card key={site.id} className="hover:border-primary/40 transition-all cursor-pointer group shadow-sm bg-card relative overflow-hidden rounded-2xl">
                        <Link href={`/projects/${project.id}/sites/${site.id}`} className="block h-full">
                          <CardHeader className="p-4 pb-2">
                            <div className="flex justify-between items-start pr-8">
                              <CardTitle className="text-base font-bold truncate group-hover:text-primary transition-colors">{site.name}</CardTitle>
                              <ChevronRight className="h-4 w-4 opacity-30 group-hover:opacity-100 transition-all transform group-hover:translate-x-1" />
                            </div>
                          </CardHeader>
                          <CardContent className="p-4 pt-0">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10px] uppercase font-black tracking-wider text-muted-foreground">{siteScopes.length} Work Scopes</span>
                              <span className="text-[10px] font-extrabold text-primary">{siteProgress}%</span>
                            </div>
                            <Progress value={siteProgress} className="h-1.5 rounded-full" />
                            <p className="text-xs text-muted-foreground mt-3 italic line-clamp-2">{site.description || 'No description provided.'}</p>
                          </CardContent>
                        </Link>
                        {canManageProject && (
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="absolute top-2 right-2 h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity z-10 rounded-lg"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setSiteToDelete(site);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </Card>
                    );
                  })}

                  {(!project.projectSites || project.projectSites.length === 0) && (
                    <div className="col-span-full py-12 text-center border border-dashed rounded-2xl bg-card">
                      <LayoutGrid className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                      <p className="text-sm font-semibold">Empty Site Matrix</p>
                      <p className="text-xs text-muted-foreground mt-1">This project is partitioned by site but no entries exist yet.</p>
                      {canManageProject && (
                        <Button variant="link" asChild className="mt-3 text-xs font-semibold">
                          <Link href={`/projects/${project.id}/sites/new`}>Create your first project site</Link>
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Work Scopes Section */}
            {!project.allowMultipleSites && (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-xl font-headline font-bold flex items-center gap-2">
                    <FolderKanban className="text-primary h-5 w-5" /> Work Scopes
                  </h2>
                  {canManageProject && (
                    <Button asChild size="sm" variant="outline" className="rounded-xl text-xs font-semibold border-dashed hover:bg-emerald-500/10 hover:text-emerald-600">
                      <Link href={`/projects/${project.id}/work-scopes/new`}>
                        <PlusCircle className="mr-1.5 h-3.5 w-3.5 text-emerald-600" /> Add Scope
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

            <GroupTaskHistory project={project} />
          </div>

          {/* Right Sidebar: Project Team */}
          <div className="lg:col-span-1 space-y-6">
            <ProjectMembers project={project} />
          </div>
        </div>
      </div>

      <HandoverDialog
        project={project}
        open={showHandoverDialog}
        onOpenChange={setShowHandoverDialog}
      />

      <AlertDialog open={!!siteToDelete} onOpenChange={(open) => !open && !isDeletingSite && setSiteToDelete(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{siteToDeleteHasHistory ? 'Deletion Restricted' : 'Remove Project Site?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {siteToDeleteHasHistory ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-2 p-3 bg-destructive/10 rounded-xl text-destructive text-xs font-medium">
                    <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                    <p>This site contains <strong>Site Activity History</strong> (Daily Logs) and cannot be removed.</p>
                  </div>
                  <p className="text-xs">To preserve audit integrity, sites with recorded work history must remain part of the project record.</p>
                </div>
              ) : (
                <p className="text-xs">
                  This will permanently delete "{siteToDelete?.name}" from this project, along with all its work scopes. Action cannot be undone.
                </p>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingSite} className="rounded-xl">Cancel</AlertDialogCancel>
            {!siteToDeleteHasHistory && (
              <AlertDialogAction 
                onClick={handleDeleteSite} 
                className={cn(buttonVariants({ variant: 'destructive' }), "rounded-xl font-semibold")}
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
