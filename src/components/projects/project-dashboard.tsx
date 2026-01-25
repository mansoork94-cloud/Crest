'use client';

import type { Project, WorkScope, UserProfile } from '@/lib/types';
import { useState, useMemo } from 'react';
import ProjectStats from './project-stats';
import { Button } from '@/components/ui/button';
import { FolderKanban, Users } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import AddWorkScopeDialog from '../work-scopes/add-work-scope-dialog';
import WorkScopeList from '../work-scopes/work-scope-list';
import ProjectMembers from './project-members';
import ManageMembersDialog from './manage-members-dialog';
import { formatDistanceToNow } from 'date-fns';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';

interface ProjectDashboardProps {
  project: Project;
}

export default function ProjectDashboard({ project }: ProjectDashboardProps) {
  const { updateProject } = useProjects();
  const [showAddWorkScopeDialog, setShowAddWorkScopeDialog] = useState(false);
  const [showManageMembersDialog, setShowManageMembersDialog] = useState(false);
  const { user } = useUser();
  const firestore = useFirestore();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile } = useDoc<UserProfile>(userProfileRef);

  const memberIds = useMemo(() => Object.keys(project.members), [project.members]);

  const handleAddWorkScope = (workScopeData: Omit<WorkScope, 'id' | 'tasks'>) => {
    const newWorkScope: WorkScope = {
      id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      tasks: [],
      ...workScopeData,
    };
    const updatedProject = { ...project, workScopes: [...(project.workScopes || []), newWorkScope] };
    updateProject(updatedProject);
  };

  const handleDeleteWorkScope = (workScopeId: string) => {
    const newWorkScopes = (project.workScopes || []).filter(ws => ws.id !== workScopeId);
    const updatedProject = { ...project, workScopes: newWorkScopes };
    updateProject(updatedProject);
    window.location.reload();
  }

  const memberRole = project.members[user?.uid ?? ''];
  const canManageMembers = userProfile?.role === 'admin' || memberRole === 'owner';
  const canManageContent = userProfile?.role === 'admin' || memberRole === 'owner' || memberRole === 'editor';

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
                <ProjectMembers memberIds={memberIds} />
                {canManageMembers && (
                    <Button onClick={() => setShowManageMembersDialog(true)}>
                        <Users />
                        Manage Members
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
              onDeleteWorkScope={handleDeleteWorkScope}
            />
          </div>
          <ProjectStats project={project} />
        </div>
      </div>

      <AddWorkScopeDialog
        open={showAddWorkScopeDialog}
        onOpenChange={setShowAddWorkScopeDialog}
        onAddWorkScope={handleAddWorkScope}
      />
      {canManageMembers && (
        <ManageMembersDialog
            open={showManageMembersDialog}
            onOpenChange={setShowManageMembersDialog}
            project={project}
        />
      )}
    </div>
  );
}
