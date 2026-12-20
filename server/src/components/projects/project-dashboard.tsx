'use client';

import type { Project, ProjectHandover, ProjectSite, UserProfile, WorkScope } from '@/lib/types';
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
  Crown,
  BellRing
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { useProjects } from '@/context/projects-context';
import WorkScopeList from '../work-scopes/work-scope-list';
import { formatDistanceToNow } from 'date-fns';
import { useAuth, useCollection, useValue, useFirestore, useMemoFirebase } from '@/firebase';
import ProjectMembers from './project-members';
import Link from 'next/link';
import GroupTaskHistory from './group-task-history';
import HandoverDialog from './handover-dialog';
import { DailyTaskEntryDialog } from './daily-task-entry-dialog';
import { WorkScopeFormDialog } from '../work-scopes/work-scope-form-dialog';
import { collection, query, where } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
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
  const [showDailyTaskDialog, setShowDailyTaskDialog] = useState(false);
  const [showWorkScopeDialog, setShowWorkScopeDialog] = useState(false);
  const [editingWorkScope, setEditingWorkScope] = useState<WorkScope | null>(null);
  const [siteToDelete, setSiteToDelete] = useState<ProjectSite | null>(null);
  const [isDeletingSite, setIsDeletingSite] = useState(false);
  const [isNotifyingLead, setIsNotifyingLead] = useState(false);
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
  const canNotifyLead = profile?.role === 'admin' || profile?.role === 'manager';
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

  const handleNotifyLead = async (leadName?: string) => {
    setIsNotifyingLead(true);
    try {
      const res = await apiFetch('/api/reminders/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module: 'projects', itemId: project.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to send notification.');
      }
      toast({
        title: 'Notification Sent',
        description: `Sent project update reminder to ${leadName || 'Project Lead'}.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Notification Failed',
        description: err?.message || 'Could not notify project lead.',
      });
    } finally {
      setIsNotifyingLead(false);
    }
  };

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={project.name}
        subtitle={
          [
            project.clientName,
            project.category,
            project.poNumber ? `PO #: ${project.poNumber}` : '',
            project.description,
          ]
            .filter(Boolean)
            .join(' • ') || 'Project execution overview, work scopes, and site progress.'
        }
        badge={`${completionPercentage}% Complete`}
        icon={<FolderKanban className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push('/projects')}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20 gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Projects
            </Button>
            {canManageProject && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20 gap-1.5"
              >
                <Link href={`/settings/projects/${project.id}/edit`}>
                  <Edit className="h-3.5 w-3.5" /> Edit Project
                </Link>
              </Button>
            )}
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20 gap-1.5"
            >
              <Link href={`/projects/${project.id}/progress-report`}>
                <Activity className="h-3.5 w-3.5" />
                Progress Report
              </Link>
            </Button>
            {completionPercentage >= 100 && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="rounded-xl px-3.5 h-9 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-amber-950 border-amber-300 gap-1.5"
              >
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
                className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50"
              >
                Hand Over Project
              </Button>
            )}
            {!project.allowMultipleSites && canLogDailyTasks && (
              <Button
                type="button"
                size="sm"
                disabled={isHandoverAccepted}
                onClick={() => setShowDailyTaskDialog(true)}
                className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs"
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Daily Task
              </Button>
            )}
          </>
        }
        secondaryActions={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-100">
              {(() => {
                const rawMembers = Array.isArray(project.members)
                  ? project.members
                  : typeof project.members === 'string'
                  ? (() => {
                      try {
                        return JSON.parse(project.members);
                      } catch {
                        return [];
                      }
                    })()
                  : [];
                const leadMember = rawMembers.find((m: any) => m.role === 'lead');
                if (!leadMember) return null;
                const mUid = leadMember.uid || leadMember.id;
                const userProfile = allUsers?.find(
                  (u) => (u.uid || (u as any).id) === mUid || u.email === leadMember.email
                );
                const displayName =
                  leadMember.displayName ||
                  userProfile?.displayName ||
                  `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim() ||
                  leadMember.email;
                const photoURL = userProfile?.photoURL || leadMember.photoURL;
                return (
                  <div className="inline-flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-3 pl-1.5 pr-4 py-1.5 rounded-full bg-white/15 border border-white/20 font-semibold text-white">
                      <Avatar className="h-14 w-14 border-2 border-white/60 shrink-0 shadow-sm">
                        <AvatarImage src={photoURL || undefined} className="object-cover" />
                        <AvatarFallback className="text-base font-bold bg-emerald-200 text-[#1d442d]">
                          {displayName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-bold">Lead: {displayName}</span>
                    </span>
                    {canNotifyLead && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isNotifyingLead}
                        onClick={() => handleNotifyLead(displayName)}
                        title="Send notification to Project Lead to update this project"
                        className="h-8 rounded-full px-3.5 text-xs font-bold bg-amber-400/20 hover:bg-amber-400/30 text-amber-100 border border-amber-300/35 gap-1.5 transition-all"
                      >
                        {isNotifyingLead ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <BellRing className="h-3.5 w-3.5" />
                        )}
                        Notify Lead
                      </Button>
                    )}
                  </div>
                );
              })()}
              {project.updatedAt && (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-100/80">
                  <Clock className="h-3 w-3" />
                  Updated {formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}
                </span>
              )}
            </div>
          </div>
        }
      />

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
                    const rawSiteProgress = siteTotalQty > 0 ? (siteDoneQty / siteTotalQty) * 100 : (allSiteTasks.length > 0 && allSiteTasks.every(t => t?.status === 'Done') ? 100 : 0);
                    const siteProgress = rawSiteProgress >= 100 ? 100 : Math.min(99, Math.floor(rawSiteProgress));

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
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingWorkScope(null);
                        setShowWorkScopeDialog(true);
                      }}
                      className="rounded-xl text-xs font-semibold border-dashed hover:bg-emerald-500/10 hover:text-emerald-600"
                    >
                      <PlusCircle className="mr-1.5 h-3.5 w-3.5 text-emerald-600" /> Add Scope
                    </Button>
                  )}
                </div>
                
                <WorkScopeList 
                  project={project}
                  onDeleteWorkScopes={handleDeleteWorkScopes}
                  onEditWorkScope={(ws) => {
                    setEditingWorkScope(ws);
                    setShowWorkScopeDialog(true);
                  }}
                  canManage={canManageProject}
                />
              </div>
            )}

            <GroupTaskHistory
              project={project}
              onAddDailyTask={!project.allowMultipleSites && canLogDailyTasks && !isHandoverAccepted ? () => setShowDailyTaskDialog(true) : undefined}
            />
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
      <DailyTaskEntryDialog
        open={showDailyTaskDialog}
        onOpenChange={setShowDailyTaskDialog}
        project={project}
        title="Daily Task Entry"
        subtitle={project.name}
        onSave={async (updatedProject) => {
          await updateProject(updatedProject);
        }}
      />
      <WorkScopeFormDialog
        open={showWorkScopeDialog}
        onOpenChange={(open) => {
          setShowWorkScopeDialog(open);
          if (!open) setEditingWorkScope(null);
        }}
        project={project}
        editingWorkScope={editingWorkScope}
      />
    </div>
  );
}
