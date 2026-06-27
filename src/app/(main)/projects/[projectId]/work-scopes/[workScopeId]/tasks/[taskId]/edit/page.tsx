'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import type { Task, Project, WorkScope, TaskPriority, TaskStatus } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/firebase';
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

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];

export default function EditTaskPage() {
  const router = useRouter();
  const params = useParams<{ projectId: string; workScopeId: string; taskId: string }>();
  const { projectId, workScopeId, taskId } = params;

  const { projects, isLoading, updateProject } = useProjects();
  const { toast } = useToast();
  const { profile } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [workScope, setWorkScope] = useState<WorkScope | null>(null);
  const [task, setTask] = useState<Task | null>(null);

  const [formData, setFormData] = useState<Partial<Task>>({});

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
            setFormData(currentTask);
          }
        }
      }
    }
  }, [projects, projectId, workScopeId, taskId]);

  useEffect(() => {
    if (project && profile) {
        const isManagerOrAdmin = profile.role === 'admin' || profile.role === 'manager';
        if (!isManagerOrAdmin) {
            toast({
                variant: 'destructive',
                title: 'Permission Denied',
                description: 'You do not have permission to edit task definitions. Please contact a manager.'
            });
            router.push(`/projects/${projectId}/work-scopes/${workScopeId}/tasks/${taskId}`);
        }
    }
  }, [project, profile, router, projectId, workScopeId, taskId, toast]);

  const handleTaskPropertyUpdate = () => {
    if (!project || !workScope || !task) return;

    const updatedTask = { ...task, ...formData, updatedAt: new Date().toISOString() };

    // Auto-update status logic
    if (updatedTask.quantity != null && (updatedTask.quantityDone ?? 0) >= updatedTask.quantity) {
        updatedTask.status = 'Done';
    } else if ((updatedTask.quantityDone ?? 0) > 0 && updatedTask.status === 'To-do') {
        updatedTask.status = 'In Progress';
    }

    const newTasks = workScope.tasks.map(t => t.id === updatedTask.id ? updatedTask : t);
    const newWorkScope = { ...workScope, tasks: newTasks };
    const newWorkScopes = project.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    const updatedProject = { ...project, workScopes: newWorkScopes, updatedAt: new Date().toISOString() };
    
    updateProject(updatedProject);
    toast({
      title: 'Task Updated',
      description: 'The task has been saved.',
    });
    router.push(`/projects/${projectId}/work-scopes/${workScopeId}/tasks/${taskId}`);
  };

  const handleDeleteTask = () => {
    if (!project || !workScope || !task) return;

    const updatedWorkScopes = project.workScopes.map(ws => {
      if (ws.id === workScopeId) {
        return {
          ...ws,
          tasks: ws.tasks.filter(t => t.id !== taskId)
        };
      }
      return ws;
    });

    // Cleanup Daily Logs
    const updatedGroupWorkLogs = (project.groupWorkLogs || []).map(log => ({
      ...log,
      loggedTasks: log.loggedTasks.filter(lt => lt.taskId !== taskId)
    }));

    const updatedProject = {
      ...project,
      workScopes: updatedWorkScopes,
      groupWorkLogs: updatedGroupWorkLogs,
      updatedAt: new Date().toISOString()
    };

    updateProject(updatedProject);
    toast({
      title: 'Task Deleted',
      description: `Task "${task.name}" and associated entries in daily logs have been removed.`,
    });
    router.push(`/projects/${projectId}/work-scopes/${workScopeId}`);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    const numericFields = ['minutesPerQty', 'quantity'];
    setFormData(prev => ({ ...prev, [id]: numericFields.includes(id) ? (value === '' ? null : Math.max(0, Number(value))) : value }));
  };

  const handleSelectChange = (name: keyof Task, value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };


  if (isLoading) {
    return <Skeleton className="h-full w-full" />
  }

  const isManagerOrAdmin = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

  if (!project || !workScope || !task || !isManagerOrAdmin) {
      return <div>Access denied.</div>
  }

  return (
    <>
      <div className="flex justify-between items-center mb-6">
        <Button variant="ghost" asChild>
            <Link href={`/projects/${projectId}/work-scopes/${workScopeId}/tasks/${taskId}`}>
                <ArrowLeft />
                Back to Task
            </Link>
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive">
              <Trash2 className="mr-2 h-4 w-4" />
              Delete Task
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete the task "{task.name}" from this work scope and remove it from all daily task logs. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDeleteTask} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <Card>
          <CardHeader>
              <CardTitle className="font-headline text-2xl">Edit Task Definition</CardTitle>
              <CardDescription>
                  Update fundamental details for {task.name}.
              </CardDescription>
          </CardHeader>
          <CardContent>
              <div className="grid gap-6 py-6">
                <div className="grid gap-2">
                    <Label htmlFor="name">Task Name</Label>
                    <Input id="name" value={formData.name || ''} onChange={handleInputChange} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="status">Status</Label>
                        <Select value={formData.status} onValueChange={(v: TaskStatus) => handleSelectChange('status', v)}>
                            <SelectTrigger id="status"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {statuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="priority">Priority</Label>
                          <Select value={formData.priority} onValueChange={(v: TaskPriority) => handleSelectChange('priority', v)}>
                            <SelectTrigger id="priority"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                
                <div className="grid gap-2">
                    <Label htmlFor="dueDate">Due Date</Label>
                    <Input id="dueDate" type="date" value={formData.dueDate || ''} onChange={handleInputChange} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="minutesPerQty">Minutes/Qty</Label>
                        <Input id="minutesPerQty" type="number" min="0" value={formData.minutesPerQty || ''} onChange={handleInputChange} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="quantity">Quantity</Label>
                        <Input 
                            id="quantity" 
                            type="number" 
                            min="0"
                            value={formData.quantity ?? ''} 
                            placeholder="e.g. 1"
                            onChange={handleInputChange}
                        />
                    </div>
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="notes">Notes</Label>
                    <Textarea id="notes" placeholder="Add any notes about this task..." value={formData.notes || ''} onChange={handleInputChange} />
                </div>
              </div>
              <div className="flex justify-end pt-4">
                <Button onClick={handleTaskPropertyUpdate}>Save Changes</Button>
              </div>
          </CardContent>
      </Card>
    </>
  );
}
