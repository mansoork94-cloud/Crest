'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import type { Task, WorkLog, Project, WorkScope, TaskPriority, TaskStatus } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import LogWorkDialog from '@/components/tasks/log-work-dialog';
import { useToast } from '@/hooks/use-toast';
import { Progress } from '@/components/ui/progress';

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];

export default function TaskPage() {
  const router = useRouter();
  const params = useParams<{ projectId: string; workScopeId: string; taskId: string }>();
  const { projectId, workScopeId, taskId } = params;
  
  const { projects, isLoading, updateProject } = useProjects();
  const { toast } = useToast();

  const [project, setProject] = useState<Project | null>(null);
  const [workScope, setWorkScope] = useState<WorkScope | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [editedTask, setEditedTask] = useState<Task | null>(null);

  const [isLogWorkDialogOpen, setIsLogWorkDialogOpen] = useState(false);
  const [logToEdit, setLogToEdit] = useState<WorkLog | null>(null);

  useEffect(() => {
    if (projects.length > 0) {
      const currentProject = projects.find(p => p.id === projectId);
      if (currentProject) {
        setProject(currentProject);
        const currentWorkScope = currentProject.workScopes.find(ws => ws.id === workScopeId);
        if (currentWorkScope) {
          setWorkScope(currentWorkScope);
          const currentTask = currentWorkScope.tasks.find(t => t.id === taskId);
          if (currentTask) {
            setTask(currentTask);
            setEditedTask(currentTask);
          }
        }
      }
    }
  }, [projects, projectId, workScopeId, taskId]);
  
  const handleTaskPropertyUpdate = (updatedTask: Task) => {
    if (!project || !workScope) return;
    
    const taskWithStatusCheck = { ...updatedTask };
    const originalTask = workScope.tasks.find(t => t.id === updatedTask.id);

    const workProgressChanged = originalTask && (updatedTask.loggedHours !== originalTask.loggedHours || updatedTask.quantityDone !== originalTask.quantityDone);
    
    if (updatedTask.workLogs && updatedTask.workLogs.length === 0) {
        taskWithStatusCheck.status = 'To-do';
        taskWithStatusCheck.startDate = undefined;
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
    setEditedTask(taskWithStatusCheck); // update local state
    setTask(taskWithStatusCheck); // update local state
  };

  const handleSaveChanges = () => {
    if (editedTask) {
      handleTaskPropertyUpdate({ ...editedTask, updatedAt: new Date().toISOString() });
      toast({
        title: "Task Updated",
        description: "The task has been saved."
      })
    }
  }

  const handleDeleteTask = () => {
    if (!project || !workScope || !task) return;
    const newTasks = workScope.tasks.filter(t => t.id !== task.id);
    const newWorkScope = { ...workScope, tasks: newTasks };
    const newWorkScopes = project.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    const updatedProject = { ...project, workScopes: newWorkScopes };
    updateProject(updatedProject);
    router.push(`/projects/${projectId}/work-scopes/${workScopeId}`);
  };

  const handleLogWork = (taskToUpdate: Task, newLogData: Omit<WorkLog, 'id'>) => {
    const newLog: WorkLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      ...newLogData,
    };
    const existingLogs = taskToUpdate.workLogs || [];
    
    const newQuantity = newLog.quantityDone || 0;
    const currentTotalQuantityDone = taskToUpdate.quantityDone || 0;

    if (taskToUpdate.quantity != null && newQuantity > 0 && (currentTotalQuantityDone + newQuantity > taskToUpdate.quantity)) {
        toast({
            variant: 'destructive',
            title: 'Quantity Exceeded',
            description: `Logging this amount would exceed the total quantity. You can log up to ${taskToUpdate.quantity - currentTotalQuantityDone} more.`,
        });
        return;
    }
    
    const allLogs = [...existingLogs, newLog];
    const totalLoggedHours = allLogs.reduce((acc, l) => acc + l.hours, 0);
    const totalQuantityDone = allLogs.reduce((acc, l) => acc + (l.quantityDone || 0), 0);

    const earliestNewLog = allLogs.slice().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0];

    const updatedTask: Task = {
        ...taskToUpdate,
        workLogs: allLogs,
        loggedHours: totalLoggedHours,
        quantityDone: totalQuantityDone,
        updatedAt: new Date().toISOString(),
        startDate: taskToUpdate.startDate || (earliestNewLog ? earliestNewLog.date : undefined),
    };

    handleTaskPropertyUpdate(updatedTask);
  };
  
  const handleUpdateLog = (taskToUpdate: Task, updatedLog: WorkLog) => {
    if (taskToUpdate.quantity != null && logToEdit) {
      const oldQuantityForLog = logToEdit.quantityDone || 0;
      const newQuantityForLog = updatedLog.quantityDone || 0;
      const currentTotalQuantityDone = taskToUpdate.quantityDone || 0;
      const newTotalQuantity = currentTotalQuantityDone - oldQuantityForLog + newQuantityForLog;

      if (newTotalQuantity > taskToUpdate.quantity) {
        toast({
          variant: 'destructive',
          title: 'Quantity Exceeded',
          description: `This update would exceed the total quantity. You can add up to ${taskToUpdate.quantity - (currentTotalQuantityDone - oldQuantityForLog)} more.`,
        });
        return;
      }
    }

    const newLogs = (taskToUpdate.workLogs || []).map(l => (l.id === updatedLog.id ? updatedLog : l));
    const totalLoggedHours = newLogs.reduce((acc, l) => acc + l.hours, 0);
    const totalQuantityDone = newLogs.reduce((acc, l) => acc + (l.quantityDone || 0), 0);

    const earliestLog = newLogs.length > 0 
        ? newLogs.slice().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0] 
        : null;

    const updatedTask: Task = {
        ...taskToUpdate,
        workLogs: newLogs,
        loggedHours: totalLoggedHours,
        quantityDone: totalQuantityDone,
        updatedAt: new Date().toISOString(),
        startDate: earliestLog ? earliestLog.date : undefined,
    };
    
    handleTaskPropertyUpdate(updatedTask);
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
        startDate: earliestLog ? earliestLog.date : undefined,
    };

    handleTaskPropertyUpdate(updatedTask);
  };

  if (isLoading) {
    return <Skeleton className="h-full w-full" />
  }

  if (!project || !workScope || !task || !editedTask) {
      return <div>Task not found.</div>
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
          <Link href={`/projects/${projectId}/work-scopes/${workScopeId}`}>
              <ArrowLeft />
              Back to {workScope.name}
          </Link>
      </Button>
      <Card>
          <CardHeader>
              <CardTitle className="font-headline text-2xl">{editedTask.name}</CardTitle>
              <CardDescription>
                  View, edit, or delete the task details.
              </CardDescription>
          </CardHeader>
          <CardContent>
              <div className="grid gap-6 py-6">
                <div className="grid gap-2">
                    <Label htmlFor="task-name">Task Name</Label>
                    <Input id="task-name" value={editedTask.name} onChange={e => setEditedTask({...editedTask, name: e.target.value})} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="status">Status</Label>
                        <Select value={editedTask.status} onValueChange={(value: TaskStatus) => setEditedTask({...editedTask, status: value})}>
                            <SelectTrigger id="status"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {statuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="priority">Priority</Label>
                          <Select value={editedTask.priority} onValueChange={(value: TaskPriority) => setEditedTask({...editedTask, priority: value})}>
                            <SelectTrigger id="priority"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="start-date">Start Date</Label>
                        <Input id="start-date" type="text" value={editedTask.startDate ? format(new Date(editedTask.startDate), 'MMM dd, yyyy') : 'Not started'} disabled />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="due-date">Due Date</Label>
                        <Input id="due-date" type="date" value={editedTask.dueDate} onChange={e => setEditedTask({...editedTask, dueDate: e.target.value})}/>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="estimated-hours">Estimated Hours</Label>
                        <Input id="estimated-hours" type="number" value={editedTask.estimatedHours} onChange={e => setEditedTask({...editedTask, estimatedHours: parseFloat(e.target.value)})}/>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="quantity">Quantity</Label>
                        <Input 
                            id="quantity" 
                            type="number" 
                            value={editedTask.quantity || ''} 
                            onChange={e => {
                                const qty = parseInt(e.target.value);
                                setEditedTask({...editedTask, quantity: isNaN(qty) ? undefined : qty});
                            }}
                            placeholder="e.g. 1"
                        />
                    </div>
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="notes">Notes</Label>
                    <Textarea id="notes" placeholder="Add any notes about this task..." value={editedTask.notes || ''} onChange={e => setEditedTask({...editedTask, notes: e.target.value})}/>
                </div>

                <Separator />
                
                <div>
                    <h3 className="text-lg font-medium mb-4">Progress Summary</h3>
                    <div className="rounded-lg border bg-muted/50 p-4 space-y-4">
                        <div className="space-y-1">
                            <div className="flex items-center justify-between">
                                <p className="text-sm text-muted-foreground">Logged Hours:</p>
                                <p className="font-bold text-sm text-foreground">{editedTask.loggedHours.toFixed(2)} / {editedTask.estimatedHours}</p>
                            </div>
                             <Progress value={editedTask.estimatedHours > 0 ? (editedTask.loggedHours / editedTask.estimatedHours) * 100 : 0} className="h-2" />
                        </div>
                        {editedTask.quantity != null && (
                            <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm text-muted-foreground">Quantity Done:</p>
                                    <p className="font-bold text-sm text-foreground">{editedTask.quantityDone || 0} / {editedTask.quantity}</p>
                                </div>
                                <Progress value={editedTask.quantity > 0 ? ((editedTask.quantityDone || 0) / editedTask.quantity) * 100 : 0} className="h-2" />
                            </div>
                        )}
                    </div>
                </div>

                <div>
                    <div className="flex justify-between items-center mb-2">
                        <h3 className="text-lg font-medium">Work History</h3>
                        <Button variant="outline" size="sm" onClick={() => setIsLogWorkDialogOpen(true)}>Log Work</Button>
                    </div>
                    {editedTask.workLogs && editedTask.workLogs.length > 0 ? (
                      <div className="max-h-60 overflow-y-auto space-y-2 rounded-md bg-background p-2 border">
                          {editedTask.workLogs.slice().reverse().map(log => (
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
                                          Logged by: <span className="font-medium text-foreground">{(log.employees || []).map(e => e.name).join(', ')}</span>
                                      </div>
                                  </div>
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
                                                  <AlertDialogAction onClick={() => handleDeleteLog(editedTask, log.id)}>Delete</AlertDialogAction>
                                              </AlertDialogFooter>
                                          </AlertDialogContent>
                                      </AlertDialog>
                                  </div>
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
              <div className="flex justify-between pt-4">
                  <AlertDialog>
                      <AlertDialogTrigger asChild>
                          <Button variant="destructive">
                              <Trash2 />
                              Delete Task
                          </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                      <AlertDialogHeader>
                          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                          <AlertDialogDescription>
                          This action cannot be undone. This will permanently delete the task "{task.name}" and all of its work logs.
                          </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={handleDeleteTask}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                      </AlertDialogContent>
                  </AlertDialog>
                  <Button onClick={handleSaveChanges}>Save Changes</Button>
              </div>
          </CardContent>
      </Card>
      
      <LogWorkDialog
        task={task}
        logToEdit={logToEdit ?? undefined}
        open={isLogWorkDialogOpen}
        onOpenChange={(isOpen) => {
            if (!isOpen) {
                setIsLogWorkDialogOpen(false);
                setLogToEdit(null);
            } else {
              setIsLogWorkDialogOpen(true);
            }
        }}
        onLogWork={handleLogWork}
        onUpdateLog={handleUpdateLog}
      />
    </>
  );
}
