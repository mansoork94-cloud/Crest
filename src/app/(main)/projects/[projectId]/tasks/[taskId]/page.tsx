'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import type { Task, WorkLog, Project, WorkScope } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Edit, Trash2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { format } from 'date-fns';
import { Separator } from '@/components/ui/separator';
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
import { Progress } from '@/components/ui/progress';
import EditTaskDialog from '@/components/tasks/edit-task-dialog';
import LogWorkDialog from '@/components/tasks/log-work-dialog';
import { useAuth } from '@/firebase';

export default function TaskPage() {
  const params = useParams<{ projectId: string; taskId: string }>();
  const { projectId, taskId } = params;
  
  const { projects, isLoading, updateProject } = useProjects();
  const { profile } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [workScope, setWorkScope] = useState<WorkScope | null>(null);
  const [task, setTask] = useState<Task | null>(null);

  const [isEditTaskDialogOpen, setIsEditTaskDialogOpen] = useState(false);
  const [isLogWorkDialogOpen, setIsLogWorkDialogOpen] = useState(false);
  const [logToEdit, setLogToEdit] = useState<WorkLog | null>(null);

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
    const originalTask = workScope.tasks.find(t => t.id === updatedTask.id);

    const workProgressChanged = originalTask && (updatedTask.loggedHours !== originalTask.loggedHours || updatedTask.quantityDone !== originalTask.quantityDone);
    
    if (updatedTask.workLogs && updatedTask.workLogs.length === 0) {
        taskWithStatusCheck.status = 'To-do';
        taskWithStatusCheck.startDate = null;
    }
    else if (workProgressChanged) {
        if (taskWithStatusCheck.quantity != null && (taskWithStatusCheck.quantityDone ?? 0) >= taskWithStatusCheck.quantity) {
            taskWithStatusCheck.status = 'Done';
        } else {
            taskWithStatusCheck.status = 'In Progress';
        }
    } 
    else {
        if (taskWithStatusCheck.workLogs && taskWithStatusCheck.workLogs.length > 0 && taskWithStatusCheck.status === 'To-do') {
            taskWithStatusCheck.status = 'In Progress';
        }
        else if (taskWithStatusCheck.quantity != null && (taskWithStatusCheck.quantityDone ?? 0) >= taskWithStatusCheck.quantity) {
            taskWithStatusCheck.status = 'Done';
        }
    }
    
    const newTasks = workScope.tasks.map(t => t.id === taskWithStatusCheck.id ? taskWithStatusCheck : t);
    const newWorkScope = { ...workScope, tasks: newTasks };
    const newWorkScopes = project.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    const updatedProject = { ...project, workScopes: newWorkScopes, updatedAt: new Date().toISOString() };
    updateProject(updatedProject);
    setTask(taskWithStatusCheck); // update local state
  };

  const handleDeleteLog = (taskToUpdate: Task, logId: string) => {
    const newLogs = (taskToUpdate.workLogs || []).filter(l => l.id !== logId);
    const totalLoggedHours = newLogs.reduce((acc, l) => acc + l.hours, 0);
    const totalQuantityDone = newLogs.reduce((acc, l) => acc + (l.quantityDone || 0), 0);
    
    const earliestLog = newLogs.length > 0 
        ? newLogs.slice().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0] 
        : null;
    
    const updatedTask = {
        ...taskToUpdate,
        workLogs: newLogs,
        loggedHours: totalLoggedHours,
        quantityDone: totalQuantityDone,
        updatedAt: new Date().toISOString(),
        startDate: earliestLog ? earliestLog.date : null,
    };

    handleTaskPropertyUpdate(updatedTask);
  };

  const currentUserProjectRole = (Array.isArray(project?.members) ? project.members : []).find(m => m.uid === profile?.uid)?.role;
  const canEdit = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';

  if (isLoading) {
    return <Skeleton className="h-full w-full" />
  }

  if (!project || !workScope || !task) {
      return <div>Task not found.</div>
  }
  
  const totalEstimatedHours = (task.hoursPerQty || 0) * (task.quantity || 0);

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
                        <div className="space-y-1">
                            <div className="flex items-center justify-between">
                                <p className="text-sm text-muted-foreground">Logged Hours:</p>
                                <p className="font-bold text-sm text-foreground">{task.loggedHours.toFixed(2)} / {totalEstimatedHours.toFixed(2)}</p>
                            </div>
                             <Progress value={totalEstimatedHours > 0 ? (task.loggedHours / totalEstimatedHours) * 100 : 0} className="h-2" />
                        </div>
                        {task.quantity != null && (
                            <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm text-muted-foreground">Quantity Done:</p>
                                    <p className="font-bold text-sm text-foreground">{task.quantityDone || 0} / {task.quantity}</p>
                                </div>
                                <Progress value={task.quantity > 0 ? ((task.quantityDone || 0) / task.quantity) * 100 : 0} className="h-2" />
                            </div>
                        )}
                    </div>
                </div>

                <div>
                    <div className="flex justify-between items-center mb-2">
                        <h3 className="text-lg font-medium">Work History</h3>
                        {canEdit && (
                          <Button onClick={() => { setLogToEdit(null); setIsLogWorkDialogOpen(true); }}>
                            Log Work
                          </Button>
                        )}
                    </div>
                    {task.workLogs && task.workLogs.length > 0 ? (
                      <div className="max-h-60 overflow-y-auto space-y-2 rounded-md bg-background p-2 border">
                          {task.workLogs.slice().reverse().map(log => (
                              <div key={log.id} className="text-xs p-2 bg-muted/50 rounded-md border group flex items-center justify-between">
                                  <div className="flex-grow">
                                      <div className="flex justify-between items-center font-medium">
                                          <span>{format(new Date(log.date), 'MMM dd, yyyy')}</span>
                                          <span>{log.hours.toFixed(2)} hrs</span>
                                      </div>
                                      <div className="flex justify-between text-muted-foreground">
                                          <span>{log.timeIn} - {log.timeOut}</span>
                                          {log.quantityDone != null && <span>Qty: {log.quantityDone}</span>}
                                      </div>
                                      <div className="text-muted-foreground mt-1">
                                          Logged by: <span className="font-medium text-foreground">{(log.users || []).map(u => u.displayName).join(', ')}</span>
                                      </div>
                                      {log.description && (
                                        <p className="text-foreground mt-1 whitespace-pre-wrap">{log.description}</p>
                                      )}
                                  </div>
                                  {canEdit && (
                                    <div className="flex items-center ml-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setLogToEdit(log); setIsLogWorkDialogOpen(true); }}>
                                          <Edit className="h-3 w-3" />
                                        </Button>
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive">
                                                    <Trash2 className="h-3 w-3" />
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                    This action cannot be undone. This will permanently delete this work log.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => handleDeleteLog(task, log.id)}>Delete</AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                  )}
                              </div>
                          ))}
                      </div>
                    ) : (
                      <div className="text-center text-sm text-muted-foreground py-4 border rounded-md border-dashed">
                        No work has been logged for this task yet.
                      </div>
                    )}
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

      <LogWorkDialog
        open={isLogWorkDialogOpen}
        onOpenChange={setIsLogWorkDialogOpen}
        project={project}
        workScope={workScope}
        task={task}
        logToEdit={logToEdit}
      />
    </>
  );
}
