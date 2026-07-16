'use client';

import { useProjects } from '@/context/projects-context';
import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { ArrowLeft, Edit, FolderKanban, LayoutGrid, Clock, PlusCircle, Trash2, Loader2, Info, Lock } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/firebase';
import WorkScopeList from '@/components/work-scopes/work-scope-list';
import GroupTaskHistory from '@/components/projects/group-task-history';
import ProjectStats from '@/components/projects/project-stats';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import type { Project } from '@/lib/types';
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
        await new Promise(resolve => setTimeout(resolve, 800));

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

  if (isLoading) return <Skeleton className="h-screen w-full" />;
  if (!project || !site) return <div className="p-12 text-center">Site not found.</div>;

  const siteAsProject = {
    ...project,
    id: site.id,
    parentProjectId: project.id,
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
                 <>
                   <Button asChild variant="outline" size="sm">
                     <Link href={`/projects/${projectId}/sites/${siteId}/edit`}>
                       <Edit className="mr-2 h-4 w-4" /> Edit Site Meta
                     </Link>
                   </Button>
                   <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" className="text-destructive hover:bg-destructive/10 border-destructive/20">
                          <Trash2 className="mr-2 h-4 w-4" /> Delete Site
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
                                    This will remove "{site.name}" from the project. This action cannot be undone.
                                </>
                            )}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
                          {!hasHistory && (
                            <AlertDialogAction 
                                onClick={(e) => { e.preventDefault(); handleDeleteSite(); }} 
                                className={cn(buttonVariants({ variant: 'destructive' }), "font-bold")}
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
