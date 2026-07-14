
'use client';

import type { Project, ProjectHandover, SiteDetail } from '@/lib/types';
import { useState, useMemo } from 'react';
import ProjectStats from './project-stats';
import { Button } from '@/components/ui/button';
import { FolderKanban, ArrowLeft, PlusCircle, Edit, FileBadge, FileText, LayoutTemplate, ClipboardList, MapPin, CheckCircle2, CircleAlert, Ban, HardDrive, Video, ChevronRight } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import WorkScopeList from '../work-scopes/work-scope-list';
import { formatDistanceToNow } from 'date-fns';
import { useAuth, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import ProjectMembers from './project-members';
import Link from 'next/link';
import GroupTaskHistory from './group-task-history';
import HandoverDialog from './handover-dialog';
import { collection, query, where } from 'firebase/firestore';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table';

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

  const siteDetailsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
  const { data: allSites, isLoading: isSitesLoading } = useCollection<SiteDetail>(siteDetailsCollection);

  const projectSites = useMemo(() => {
      if (!allSites || !project.siteIds) return [];
      const siteIds = new Set(project.siteIds);
      return allSites.filter(s => siteIds.has(s.id));
  }, [allSites, project.siteIds]);
  
  const isHandoverAccepted = useMemo(() => {
    return handovers?.some(h => h.status === 'accepted' || h.status === 'acknowledged');
  }, [handovers]);

  const currentUserProjectRole = (Array.isArray(project.members) ? project.members : []).find(m => m.uid === profile?.uid)?.role;
  
  // Amendments (edit/delete of existing scopes/project info) restricted to Admin/Manager
  const isSystemManager = profile?.role === 'admin' || profile?.role === 'manager';
  const canManageWorkScopes = isSystemManager;
  const canManageProject = isSystemManager;
  
  // Progress logging (new entries) allowed for Project Owners/Editors (Staff)
  const canLogDailyTasks = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';
  const canSeeMembers = isSystemManager || currentUserProjectRole === 'owner';
  
  // Issuance permission
  const canIssueHandover = isSystemManager || currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';
  
  const completionPercentage = useMemo(() => {
    const allTasks = (project.workScopes || []).flatMap(ws => ws.tasks || []);
    if (allTasks.length === 0) {
      return 0;
    }
    
    const totalQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
    
    if (totalQuantity > 0) {
        const totalQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
        return (totalQuantityDone / totalQuantity) * 100;
    } else {
        const allTasksDone = allTasks.every(t => t.status === 'Done');
        return allTasksDone ? 100 : 0;
    }
  }, [project.workScopes]);

  const handleDeleteWorkScopes = (workScopeIds: string[]) => {
    const newWorkScopes = (project.workScopes || []).filter(ws => !workScopeIds.includes(ws.id));
    const updatedProject = { ...project, workScopes: newWorkScopes };
    updateProject(updatedProject);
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
                        View Project Report
                    </Link>
                 </Button>
               )}

               {completionPercentage >= 100 && canIssueHandover && (
                 <Button onClick={() => setShowHandoverDialog(true)} disabled={isHandoverAccepted}>Hand over</Button>
               )}
               {canLogDailyTasks && (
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

      <div className="flex-1 overflow-auto p-4 sm:p-6 bg-background/50">
        <div className="max-w-7xl mx-auto">
            {/* Sites Section */}
          <div className="mb-8">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl font-headline font-bold flex items-center gap-2">
                        <MapPin className="text-primary" /> Project Sites
                    </h2>
                    {canManageProject && (
                        <Button variant="outline" size="sm" asChild>
                            <Link href={`/settings/projects/${project.id}/edit`}>
                                Manage Sites
                            </Link>
                        </Button>
                    )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {projectSites.map(site => (
                        <Card key={site.id} className="hover:border-primary/40 transition-colors cursor-pointer group" asChild>
                            <Link href={`/site-details/${site.id}`}>
                                <CardHeader className="p-4 pb-2">
                                    <div className="flex justify-between items-start">
                                        <CardTitle className="text-sm font-bold truncate pr-6">{site.name}</CardTitle>
                                        <ChevronRight className="h-4 w-4 opacity-20 group-hover:opacity-100 transition-opacity" />
                                    </div>
                                    <div className="flex items-center gap-2 mt-1">
                                        <Badge variant={site.verificationStatus === 'Verified' ? 'default' : 'secondary'} className="h-4 text-[8px] uppercase px-1">
                                            {site.verificationStatus || 'Unverified'}
                                        </Badge>
                                        <Badge variant={site.operationalStatus === 'Open' ? 'outline' : 'destructive'} className="h-4 text-[8px] uppercase px-1">
                                            {site.operationalStatus || 'Open'}
                                        </Badge>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-4 pt-0">
                                    <div className="grid grid-cols-2 gap-2 mt-3">
                                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                            <Video className="h-3 w-3" />
                                            <span>{site.totalCameras || 0} Cameras</span>
                                        </div>
                                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                            <HardDrive className="h-3 w-3" />
                                            <span>{site.totalNvrs || 0} NVRs</span>
                                        </div>
                                    </div>
                                    <p className="text-[10px] text-muted-foreground mt-3 italic truncate">{site.address || 'No address specified'}</p>
                                </CardContent>
                            </Link>
                        </Card>
                    ))}
                    {projectSites.length === 0 && !isSitesLoading && (
                        <div className="col-span-full py-8 text-center border border-dashed rounded-lg bg-muted/5">
                            <MapPin className="h-8 w-8 text-muted-foreground/20 mx-auto mb-2" />
                            <p className="text-sm text-muted-foreground">No physical sites linked to this project yet.</p>
                            {canManageProject && (
                                <Button variant="link" asChild className="mt-2 text-xs">
                                    <Link href={`/settings/projects/${project.id}/edit`}>Select sites for this project</Link>
                                </Button>
                            )}
                        </div>
                    )}
                </div>
          </div>

          <div className="mb-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-2xl font-headline font-bold flex items-center gap-2">
                <FolderKanban className="text-primary" /> Work Scopes
              </h2>
              {canManageWorkScopes && (
                <Button asChild>
                  <Link href={`/projects/${project.id}/work-scopes/new`}>
                    <PlusCircle />
                    Add Work Scope
                  </Link>
                </Button>
              )}
            </div>
            <WorkScopeList 
              project={project}
              onDeleteWorkScopes={handleDeleteWorkScopes}
              canManage={canManageWorkScopes}
            />
          </div>
          
           <div className="mb-6">
                <GroupTaskHistory project={project} />
           </div>

          {canSeeMembers && (
            <div className="mb-6">
              <ProjectMembers project={project} />
            </div>
          )}
          
          <ProjectStats project={project} />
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
