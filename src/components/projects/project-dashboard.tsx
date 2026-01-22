'use client';

import type { Project, WorkScope } from '@/lib/types';
import { useState } from 'react';
import ProjectStats from './project-stats';
import CompletionPrediction from './completion-prediction';
import { Button } from '@/components/ui/button';
import { Edit, FolderKanban, Users } from 'lucide-react';
import EditProjectDialog from './edit-project-dialog';
import DailyProgressDialog from './daily-progress-dialog';
import DailyUpdate from './daily-update';
import { useProjects } from '@/context/projects-context';
import AddWorkScopeDialog from '../work-scopes/add-work-scope-dialog';
import WorkScopeList from '../work-scopes/work-scope-list';
import EditWorkScopeDialog from '../work-scopes/edit-work-scope-dialog';
import ProjectMembers from './project-members';
import ManageMembersDialog from './manage-members-dialog';

interface ProjectDashboardProps {
  project: Project;
}

export default function ProjectDashboard({ project }: ProjectDashboardProps) {
  const { updateProject } = useProjects();
  const [showEditProjectDialog, setShowEditProjectDialog] = useState(false);
  const [showManageMembersDialog, setShowManageMembersDialog] = useState(false);
  const [showAddWorkScopeDialog, setShowAddWorkScopeDialog] = useState(false);
  const [workScopeToEdit, setWorkScopeToEdit] = useState<WorkScope | null>(null);

  const handleAddWorkScope = (workScopeData: Omit<WorkScope, 'id' | 'tasks'>) => {
    const newWorkScope: WorkScope = {
      id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      tasks: [],
      ...workScopeData,
    };
    const updatedProject = { ...project, workScopes: [...(project.workScopes || []), newWorkScope] };
    updateProject(updatedProject);
  };
  
  const handleUpdateWorkScope = (updatedWorkScope: WorkScope) => {
    const newWorkScopes = (project.workScopes || []).map(ws => (ws.id === updatedWorkScope.id ? updatedWorkScope : ws));
    const updatedProject = { ...project, workScopes: newWorkScopes };
    updateProject(updatedProject);
    setWorkScopeToEdit(null);
  }

  const handleDeleteWorkScope = (workScopeId: string) => {
    const newWorkScopes = (project.workScopes || []).filter(ws => ws.id !== workScopeId);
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
              <p className="mt-1 text-muted-foreground max-w-2xl">{project.description}</p>
              <div className="mt-4">
                <ProjectMembers memberIds={Object.keys(project.members)} />
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="outline" size="sm" onClick={() => setShowEditProjectDialog(true)}>
                <Edit />
                <span>Edit Project</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setShowManageMembersDialog(true)}>
                <Users />
                <span>Manage Members</span>
              </Button>
              <DailyProgressDialog project={project} />
              <DailyUpdate project={project} />
              <CompletionPrediction project={project} />
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-auto p-4 sm:p-6 bg-background/50">
        <div className="max-w-7xl mx-auto">
          <div className="mb-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-2xl font-headline font-bold flex items-center gap-2">
                <FolderKanban /> Work Scopes
              </h2>
              <Button onClick={() => setShowAddWorkScopeDialog(true)}>Add Work Scope</Button>
            </div>
            <WorkScopeList 
              project={project}
              onEditWorkScope={setWorkScopeToEdit}
              onDeleteWorkScope={handleDeleteWorkScope}
            />
          </div>
          <ProjectStats project={project} />
        </div>
      </main>

      <EditProjectDialog
        open={showEditProjectDialog}
        onOpenChange={setShowEditProjectDialog}
        project={project}
      />
      <AddWorkScopeDialog
        open={showAddWorkScopeDialog}
        onOpenChange={setShowAddWorkScopeDialog}
        onAddWorkScope={handleAddWorkScope}
      />
      {workScopeToEdit && (
        <EditWorkScopeDialog
            open={!!workScopeToEdit}
            onOpenChange={() => setWorkScopeToEdit(null)}
            workScope={workScopeToEdit}
            onUpdateWorkScope={handleUpdateWorkScope}
        />
      )}
      <ManageMembersDialog
        open={showManageMembersDialog}
        onOpenChange={setShowManageMembersDialog}
        project={project}
      />
    </div>
  );
}
