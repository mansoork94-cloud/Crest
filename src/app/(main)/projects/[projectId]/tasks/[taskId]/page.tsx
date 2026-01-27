'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import type { Task, Project, WorkScope, WorkLog } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Edit } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { format } from 'date-fns';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import EditTaskDialog from '@/components/tasks/edit-task-dialog';
import { useAuth } from '@/firebase';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function WorkHistory({ workLogs }: { workLogs?: WorkLog[] }) {
  if (!workLogs || workLogs.length === 0) {
    return (
      <div className="text-center text-sm text-muted-foreground py-4">
        No work has been logged for this task yet.
      </div>
    );
  }

  // Sort logs by date, most recent first
  const sortedLogs = [...workLogs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          <TableHead>Hours</TableHead>
          <TableHead>Users</TableHead>
          <TableHead>Qty Done</TableHead>
          <TableHead>Description</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sortedLogs.map(log => (
          <TableRow key={log.id}>
            <TableCell>{format(new Date(log.date), 'MMM dd, yyyy')}</TableCell>
            <TableCell>{log.hours.toFixed(2)}</TableCell>
            <TableCell>{log.users.map(u => u.displayName).join(', ')}</TableCell>
            <TableCell>{log.quantityDone}</TableCell>
            <TableCell>{log.description}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}


export default function TaskPage() {
  const params = useParams<{ projectId: string; taskId: string }>();
  const { projectId, taskId } = params;
  
  const { projects, isLoading, updateProject } = useProjects();
  const { profile } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [workScope, setWorkScope] = useState<WorkScope | null>(null);
  const [task, setTask] = useState<Task | null>(null);

  const [isEditTaskDialogOpen, setIsEditTaskDialogOpen] = useState(false);

  useEffect(() => {
    if (projects.length > 0) {
      const currentProject = projects.find(p => p.id === projectId);
      if (currentProject) {
        setProject(currentProject);
        // This page has a simplified path, so we have to find the workscope containing the task
        const currentWorkScope = currentProject.workScopes.find(ws => ws.tasks.some(t => t.id === taskId));
        if (currentWorkScope) {
          setWorkScope(currentWorkScope);
          const currentTask = currentWorkScope.tasks.find(t => t.id === taskId);
          if (currentTask) {
            setTask(currentTask);
          }
        }
      }
    }
  }, [projects, projectId, taskId]);
  
  const handleTaskPropertyUpdate = (updatedTask: Task) => {
    if (!project || !workScope) return;
    
    const taskWithStatusCheck = { ...updatedTask };
    
    if (taskWithStatusCheck.quantity != null && (taskWithStatusCheck.quantityDone ?? 0) >= taskWithStatusCheck.quantity) {
        taskWithStatusCheck.status = 'Done';
    } else if ((taskWithStatusCheck.quantityDone ?? 0) > 0 && taskWithStatusCheck.status === 'To-do') {
        taskWithStatusCheck.status = 'In Progress';
    }
    
    const newTasks = workScope.tasks.map(t => t.id === taskWithStatusCheck.id ? taskWithStatusCheck : t);
    const newWorkScope = { ...workScope, tasks: newTasks };
    const newWorkScopes = project.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    const updatedProject = { ...project, workScopes: newWorkScopes, updatedAt: new Date().toISOString() };
    updateProject(updatedProject);
    setTask(taskWithStatusCheck); // update local state
  };

  const currentUserProjectRole = (Array.isArray(project?.members) ? project.members : []).find(m => m.uid === profile?.uid)?.role;
  const canEdit = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';

  if (isLoading) {
    return <Skeleton className="h-full w-full" />
  }

  if (!project || !workScope || !task) {
      return <div>Task not found.</div>
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
          <Link href={`/projects/${projectId}/work-scopes/${workScope.id}`}>
              <ArrowLeft />
              Back to {workScope.name}
          </Link>
      </Button>
      <Card>
          <CardHeader>
              <div className="flex justify-between items-start">
                  <div>
                      <CardTitle className="font-headline text-2xl">{task.name}</CardTitle>
                      <CardDescription>
                          View the task details.
                      </CardDescription>
                  </div>
                  {canEdit && (
                    <Button onClick={() => setIsEditTaskDialogOpen(true)}>
                        <Edit />
                        Edit Task
                    </Button>
                  )}
              </div>
          </CardHeader>
          <CardContent>
              <div className="grid gap-6 py-6">
                <div className="grid gap-2">
                    <Label htmlFor="task-name">Task Name</Label>
                    <Input id="task-name" value={task.name} disabled />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="status">Status</Label>
                        <Input id="status" value={task.status} disabled />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="priority">Priority</Label>
                        <Input id="priority" value={task.priority} disabled />
                    </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="start-date">Start Date</Label>
                        <Input id="start-date" type="text" value={task.startDate ? format(new Date(task.startDate), 'MMM dd, yyyy') : 'Not started'} disabled />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="due-date">Due Date</Label>
                        <Input id="due-date" type="date" value={task.dueDate} disabled />
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="hours-per-qty">Hours/Qty</Label>
                        <Input id="hours-per-qty" type="number" value={task.hoursPerQty ?? ''} disabled />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="quantity">Quantity</Label>
                        <Input 
                            id="quantity" 
                            type="number" 
                            value={task.quantity ?? ''} 
                            placeholder="e.g. 1"
                            disabled
                        />
                    </div>
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="notes">Notes</Label>
                    <Textarea id="notes" placeholder="Add any notes about this task..." value={task.notes || ''} disabled />
                </div>

                <Separator />
                
                <div>
                    <h3 className="text-lg font-medium mb-4">Progress Summary</h3>
                    <div className="rounded-lg border bg-muted/50 p-4 space-y-4">
                        {task.quantity != null && (
                            <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm text-muted-foreground">Quantity Done:</p>
                                    <p className="font-bold text-sm text-foreground">{task.quantityDone || 0} / {task.quantity}</p>
                                </div>
                                <Progress value={task.quantity > 0 ? ((task.quantityDone || 0) / task.quantity) * 100 : 0} className="h-2" />
                            </div>
                        )}
                         <div className="space-y-1">
                            <div className="flex items-center justify-between">
                                <p className="text-sm text-muted-foreground">Hours Logged:</p>
                                <p className="font-bold text-sm text-foreground">{task.loggedHours?.toFixed(2) || '0.00'} hrs</p>
                            </div>
                        </div>
                    </div>
                </div>

                <Separator />

                <div>
                    <h3 className="text-lg font-medium mb-4">Work History</h3>
                    <WorkHistory workLogs={task.workLogs} />
                </div>
              </div>
          </CardContent>
      </Card>
      
      <EditTaskDialog
        open={isEditTaskDialogOpen}
        onOpenChange={setIsEditTaskDialogOpen}
        project={project}
        workScope={workScope}
        task={task}
      />
    </>
  );
}
