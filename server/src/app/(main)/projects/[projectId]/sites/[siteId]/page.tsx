'use client';

import { useProjects } from '@/context/projects-context';
import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { ArrowLeft, Edit, FolderKanban, LayoutGrid, Clock, PlusCircle, Trash2, Loader2, Lock, CheckCircle2, Activity, ListTodo } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/firebase';
import WorkScopeList from '@/components/work-scopes/work-scope-list';
import GroupTaskHistory from '@/components/projects/group-task-history';
import { DailyTaskEntryDialog } from '@/components/projects/daily-task-entry-dialog';
import { WorkScopeFormDialog } from '@/components/work-scopes/work-scope-form-dialog';
import ProjectStats from '@/components/projects/project-stats';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import type { Project, WorkScope } from '@/lib/types';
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

export default function ProjectSiteDashboardPage() {
  const { projectId, siteId } = useParams<{ projectId: string; siteId: string }>();
  const { projects, isLoading, updateProject } = useProjects();
  const { profile } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showDailyTaskDialog, setShowDailyTaskDialog] = useState(false);
  const [showWorkScopeDialog, setShowWorkScopeDialog] = useState(false);
  const [editingWorkScope, setEditingWorkScope] = useState<WorkScope | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const project = useMemo(() => projects.find(p => p.id === projectId), [projects, projectId]);
  const site = useMemo(() => project?.projectSites?.find(s => s.id === siteId), [project, siteId]);

  const hasHistory = useMemo(() => (site?.groupWorkLogs || []).length > 0, [site]);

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

  const handleDeleteSite = async () => {
    if (!project || !site || hasHistory) return;
    setIsDeleting(true);

    try {

        const updatedSites = (project.projectSites || []).filter(s => s.id !== siteId);
        const updatedSiteIds = (project.siteIds || []).filter(id => id !== siteId);

        await updateProject({
            ...project,
            projectSites: updatedSites,
            siteIds: updatedSiteIds,
            updatedAt: new Date().toISOString()
        });

        toast({
            title: 'Site Deleted',
            description: `"${site.name}" has been removed.`
        });
        router.push(`/projects/${projectId}`);
    } catch (e: any) {
        toast({
            variant: 'destructive',
            title: 'Error',
            description: e.message || 'Could not delete site.'
        });
        setIsDeleting(false);
        setShowDeleteConfirm(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }
  if (!project || !site) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Site Not Found"
          subtitle="The requested project site could not be located."
          icon={<LayoutGrid className="h-5 w-5" />}
          actions={
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.push(`/projects/${projectId}`)}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Project
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardContent className="p-6 text-sm text-gray-600 text-center">Site not found.</CardContent>
        </Card>
      </div>
    );
  }

  const siteAsProject = {
    ...project,
    id: site.id,
    parentProjectId: project.id,
    name: site.name,
    description: site.description,
    workScopes: site.workScopes || [],
    groupWorkLogs: site.groupWorkLogs || [],
  };

  const siteScopes = site.workScopes || [];
  const allSiteTasks = siteScopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
  const doneTasksCount = allSiteTasks.filter(t => t?.status === 'Done').length;
  const siteTotalQty = allSiteTasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
  const siteDoneQty = allSiteTasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0);
  const siteProgress = siteTotalQty > 0
    ? Math.min(100, Math.round((siteDoneQty / siteTotalQty) * 100))
    : (allSiteTasks.length > 0 && doneTasksCount === allSiteTasks.length ? 100 : 0);
  const totalHoursLogged = (site.groupWorkLogs || []).reduce((acc, log) => acc + (Number(log.hours) || 0), 0);

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={site.name}
        subtitle={site.description || `Operational site under ${project.name}`}
        badge={project.name}
        icon={<LayoutGrid className="h-5 w-5" />}
        actions={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => router.push(`/projects/${project.id}`)}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to {project.name}
            </Button>
            {canManage && (
              <>
                <Button
                  asChild
                  size="sm"
                  className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
                >
                  <Link href={`/projects/${projectId}/sites/${siteId}/edit`}>
                    <Edit className="h-3.5 w-3.5" />
                    Edit Site Meta
                  </Link>
                </Button>
                <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      size="sm"
                      className="rounded-xl px-3.5 h-9 text-xs font-bold bg-rose-500/90 hover:bg-rose-600 text-white border border-rose-400/40 shadow-xs gap-1.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Site
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{hasHistory ? 'Deletion Restricted' : 'Permanently Delete Site?'}</AlertDialogTitle>
                      <AlertDialogDescription>
                        {hasHistory ? (
                          <div className="space-y-4">
                            <div className="flex items-start gap-2 p-3 bg-destructive/5 rounded-lg border border-destructive/10 text-destructive text-sm font-medium">
                              <Lock className="h-4 w-4 mt-0.5" />
                              <p>This site contains <strong>Site Activity History</strong> (Daily Logs) and cannot be deleted.</p>
                            </div>
                            <p>To preserve audit integrity and accurate project accounting, sites with work history must remain part of the project record.</p>
                          </div>
                        ) : (
                          <>
                            This will remove &quot;{site.name}&quot; from the project. This action cannot be undone.
                          </>
                        )}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
                      {!hasHistory && (
                        <AlertDialogAction
                          onClick={(e) => { e.preventDefault(); handleDeleteSite(); }}
                          className={cn(buttonVariants({ variant: 'destructive' }), 'font-bold')}
                          disabled={isDeleting}
                        >
                          {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Delete Site
                        </AlertDialogAction>
                      )}
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </>
            )}
            {canLogWork && (
              <Button
                type="button"
                size="sm"
                onClick={() => setShowDailyTaskDialog(true)}
                className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs gap-1.5"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Daily Task Entry
              </Button>
            )}
          </>
        }
      />

      <MatrixKpiGrid>
        <MatrixKpiCard
          label="Site Progress"
          value={`${siteProgress}%`}
          valueClassName="text-[#2e5b3e]"
          icon={<Activity className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Work Scopes"
          value={siteScopes.length}
          iconBgClassName="bg-indigo-50 text-indigo-600"
          valueClassName="text-indigo-700"
          icon={<FolderKanban className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Tasks Completed"
          value={`${doneTasksCount} / ${allSiteTasks.length}`}
          iconBgClassName="bg-emerald-50 text-[#52ab76]"
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Hours Logged"
          value={`${totalHoursLogged.toFixed(1)} hrs`}
          iconBgClassName="bg-amber-50 text-amber-600"
          valueClassName="text-amber-700"
          icon={<Clock className="h-4.5 w-4.5" />}
        />
      </MatrixKpiGrid>

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
                <ListTodo className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-gray-900">Site Deliverables</CardTitle>
                <CardDescription className="text-xs text-gray-500">
                  Manage work scopes and task completion targets for {site.name}.
                </CardDescription>
              </div>
            </div>
            {canManage && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingWorkScope(null);
                  setShowWorkScopeDialog(true);
                }}
                className="rounded-xl h-8 px-3.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-2xs gap-1.5"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Add Work Scope
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <WorkScopeList
            project={siteAsProject as any}
            onDeleteWorkScopes={handleDeleteWorkScopes}
            onEditWorkScope={(ws) => {
              setEditingWorkScope(ws);
              setShowWorkScopeDialog(true);
            }}
            canManage={canManage}
          />
        </CardContent>
      </Card>

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-gray-900">Site Activity History</CardTitle>
              <CardDescription className="text-xs text-gray-500">
                Chronological log of daily team sessions and task outputs.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <GroupTaskHistory
            project={siteAsProject as any}
            onUpdate={handleUpdateSiteAsProject}
            onAddDailyTask={canLogWork ? () => setShowDailyTaskDialog(true) : undefined}
          />
        </CardContent>
      </Card>

      <ProjectStats project={siteAsProject as any} />

      <DailyTaskEntryDialog
        open={showDailyTaskDialog}
        onOpenChange={setShowDailyTaskDialog}
        project={siteAsProject as any}
        title="Daily Task Entry"
        subtitle={`${project.name} • ${site.name}`}
        onSave={async (updatedSiteAsProject) => {
          await handleUpdateSiteAsProject(updatedSiteAsProject);
        }}
      />
      <WorkScopeFormDialog
        open={showWorkScopeDialog}
        onOpenChange={(open) => {
          setShowWorkScopeDialog(open);
          if (!open) setEditingWorkScope(null);
        }}
        project={project}
        siteId={siteId}
        editingWorkScope={editingWorkScope}
      />
    </div>
  );
}
