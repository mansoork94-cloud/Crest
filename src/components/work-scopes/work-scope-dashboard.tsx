'use client';

import type { Project, Task, WorkScope, UserProfile } from '@/lib/types';
import TaskList from '../tasks/task-list';
import AddTaskDialog from '../tasks/add-task-dialog';
import { useProjects } from '@/context/projects-context';
import Link from 'next/link';
import { Button } from '../ui/button';
import { ArrowLeft } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Progress } from '../ui/progress';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';

interface WorkScopeDashboardProps {
  project: Project;
  workScope: WorkScope;
}

export default function WorkScopeDashboard({ project, workScope }: WorkScopeDashboardProps) {
  const { updateProject } = useProjects();
  const { user } = useUser();
  const firestore = useFirestore();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile } = useDoc<UserProfile>(userProfileRef);
  
  const handleAddTask = (newTaskData: Omit<Task, 'id' | 'loggedHours' | 'quantityDone'>) => {
    const newTask: Task = {
        id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        loggedHours: 0,
        quantityDone: 0,
        ...newTaskData,
        updatedAt: new Date().toISOString(),
    };
    
    const newWorkScope = { ...workScope, tasks: [...workScope.tasks, newTask] };
    const newWorkScopes = project.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    const updatedProject = { ...project, workScopes: newWorkScopes };
    updateProject(updatedProject);
  };
  
  const handleDeleteTask = (taskId: string) => {
    handleDeleteMultipleTasks([taskId]);
  };
  
  const handleDeleteMultipleTasks = (taskIds: string[]) => {
    const newTasks = workScope.tasks.filter((task) => !taskIds.includes(task.id));
    const newWorkScope = { ...workScope, tasks: newTasks };
    const newWorkScopes = project.workScopes.map((ws) =>
      ws.id === newWorkScope.id ? newWorkScope : ws
    );
    const updatedProject = { ...project, workScopes: newWorkScopes };
    updateProject(updatedProject);
  };

  const completionPercentage = workScope.tasks.length > 0 ? (workScope.tasks.filter(t=>t.status === 'Done').length / workScope.tasks.length) * 100 : 0;

  const memberRole = project.members[user?.uid ?? ''];
  const canManageContent = userProfile?.role === 'admin' || memberRole === 'owner' || memberRole === 'editor';

  return (
    <div className="flex flex-col h-full">
      <header className="bg-card border-b p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
            <Button variant="ghost" asChild className="mb-4">
                <Link href={`/projects/${project.id}`}>
                    <ArrowLeft />
                    Back to {project.name}
                </Link>
            </Button>
            <div className="flex flex-col sm:flex-row gap-4 justify-between items-start">
                <div>
                    <h1 className="text-3xl font-headline font-bold text-foreground">{workScope.name}</h1>
                    <p className="mt-1 text-muted-foreground max-w-2xl">{workScope.description}</p>
                </div>
            </div>
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>Work Scope Progress</CardTitle>
              </CardHeader>
              <CardContent>
                <Progress value={completionPercentage} className="h-4" />
                <p className="text-sm text-muted-foreground mt-2">{completionPercentage.toFixed(0)}% of tasks completed.</p>
              </CardContent>
            </Card>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-4 sm:p-6 bg-background/50">
        <div className="max-w-7xl mx-auto">
            <div className="mb-6">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl font-headline font-bold">Tasks</h2>
                    <div className="flex items-center gap-2">
                        {canManageContent && <AddTaskDialog onAddTask={handleAddTask} />}
                    </div>
                </div>
                <TaskList
                  tasks={workScope.tasks}
                  projectId={project.id}
                  workScopeId={workScope.id}
                  onDeleteTask={handleDeleteTask}
                  onDeleteTasks={handleDeleteMultipleTasks}
                />
            </div>
        </div>
      </div>
    </div>
  );
}
