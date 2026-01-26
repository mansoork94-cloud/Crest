'use client';

import type { Project, WorkScope } from '@/lib/types';
import { useState } from 'react';
import ProjectStats from './project-stats';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FolderKanban, Timer } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import AddWorkScopeDialog from '../work-scopes/add-work-scope-dialog';
import WorkScopeList from '../work-scopes/work-scope-list';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '@/firebase/auth/auth-provider';
import ProjectMembers from './project-members';
import Link from 'next/link';
import GroupTaskHistory from './group-task-history';

interface ProjectDashboardProps {
  project: Project;
}

export default function ProjectDashboard({ project }: ProjectDashboardProps) {
  const { updateProject } = useProjects();
  const { profile } = useAuth();
  const [showAddWorkScopeDialog, setShowAddWorkScopeDialog] = useState(false);

  const currentUserProjectRole = (Array.isArray(project.members) ? project.members : []).find(m => m.uid === profile?.uid)?.role;
  const canManageContent = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';

  const handleAddWorkScope = (workScopeData: Omit<WorkScope, 'id' | 'tasks'>) => {
    const newWorkScope: WorkScope = {
      id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      tasks: [],
      ...workScopeData,
    };
    const updatedProject = { ...project, workScopes: [...(project.workScopes || []), newWorkScope] };
    updateProject(updatedProject);
  };

  const handleDeleteWorkScopes = (workScopeIds: string[]) => {
    const newWorkScopes = (project.workScopes || []).filter(ws => !workScopeIds.includes(ws.id));
    const updatedProject = { ...project, workScopes: newWorkScopes };
    updateProject(updatedProject);
  }

  return (
    <div className="flex flex-col h-full">
      <header className="bg-card border-b p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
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
               {canManageContent && (
                <Button asChild variant="outline">
                  <Link href={`/projects/${project.id}/log-work`}>
                    <Timer className="mr-2 h-4 w-4" />
                    Group Task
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
              {canManageContent && <Button onClick={() => setShowAddWorkScopeDialog(true)}>Add Work Scope</Button>}
            </div>
            <WorkScopeList 
              project={project}
              onDeleteWorkScopes={handleDeleteWorkScopes}
            />
          </div>
          
           <div className="mb-6">
             <Card>
                <CardHeader>
                  <CardTitle>Group Task History</CardTitle>
                  <CardDescription>A log of all group work sessions for this project.</CardDescription>
                </CardHeader>
                <CardContent>
                  <GroupTaskHistory project={project} />
                </CardContent>
             </Card>
           </div>

          <div className="mb-6">
            <ProjectMembers project={project} />
          </div>
          
          <ProjectStats project={project} />
        </div>
      </div>

      <AddWorkScopeDialog
        open={showAddWorkScopeDialog}
        onOpenChange={setShowAddWorkScopeDialog}
        onAddWorkScope={handleAddWorkScope}
      />
    </div>
  );
}
