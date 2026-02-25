'use client';

import type { Project, ProjectHandover } from '@/lib/types';
import { useState, useMemo } from 'react';
import ProjectStats from './project-stats';
import { Button } from '@/components/ui/button';
import { FolderKanban, ArrowLeft, PlusCircle, Edit, FileBadge, FileText, LayoutTemplate, ClipboardList } from 'lucide-react';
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
  const canManageWorkScopes = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor' || profile?.role === 'admin';
  const canManageProject = currentUserProjectRole === 'owner' || profile?.role === 'admin';
  const canLogDailyTasks = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';
  const canSeeMembers = profile?.role === 'admin' || profile?.role === 'manager' || currentUserProjectRole === 'owner';
  const isClient = profile?.role === 'client';
  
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
                 <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="secondary" className="gap-2">
                            <FileBadge className="h-4 w-4" />
                            View Documents
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuItem asChild>
                            <Link href={`/projects/${project.id}/certificate`} className="cursor-pointer flex items-center">
                                <FileText className="mr-2 h-4 w-4" />
                                Report Style
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                            <Link href={`/projects/${project.id}/certificate-technical`} className="cursor-pointer flex items-center">
                                <ClipboardList className="mr-2 h-4 w-4" />
                                Technical Style
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                            <Link href={`/projects/${project.id}/certificate-classic`} className="cursor-pointer flex items-center">
                                <LayoutTemplate className="mr-2 h-4 w-4" />
                                Classic Style
                            </Link>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                 </DropdownMenu>
               )}

               {completionPercentage >= 100 && !isClient && (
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
          <div className="mb-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-2xl font-headline font-bold flex items-center gap-2">
                <FolderKanban /> Work Scopes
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
