'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import type { Task, Project, WorkScope, TaskPriority, TaskStatus } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Trash2, Loader2, Edit } from 'lucide-react';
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
  const params = useParams<{ projectId: string; taskId: string }>();
  const { projectId, taskId } = params;

  const { projects, isLoading, updateProject } = useProjects();
  const { toast } = useToast();
  const { profile } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [workScope, setWorkScope] = useState<WorkScope | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  
  const [formData, setFormData] = useState<Partial<Task>>({});

  useEffect(() => {
    if (projects.length > 0) {
      const currentProject = projects.find(p => p.id === projectId);
      if (currentProject) {
        setProject(currentProject);
        // Find the workscope containing the task
        const currentWorkScope = currentProject.workScopes.find(ws => ws.tasks.some(t => t.id === taskId));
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
  }, [projects, projectId, taskId]);

  useEffect(() => {
    if (project && profile) {
        const isManagerOrAdmin = profile.role === 'admin' || profile.role === 'manager';
        if (!isManagerOrAdmin) {
            toast({
                variant: 'destructive',
                title: 'Permission Denied',
                description: 'You do not have permission to edit task definitions. Please contact a manager.'
            });
            router.back();
        }
    }
  }, [project, profile, router, toast]);

  const handleTaskPropertyUpdate = async () => {
    if (!project || !workScope || !task) return;

    setIsSaving(true);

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
    setIsSaving(false);
    router.back();
  };

  const handleDeleteTask = () => {
    if (!project || !workScope || !task) return;

    const updatedWorkScopes = project.workScopes.map(ws => {
      if (ws.id === workScope.id) {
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
    router.back();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    const numericFields = ['minutesPerQty', 'quantity'];
    setFormData(prev => ({ ...prev, [id]: numericFields.includes(id) ? (value === '' ? null : Number(value)) : value }));
  };

  const handleSelectChange = (name: keyof Task, value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };


  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  const isManagerOrAdmin = profile?.role === 'admin' || profile?.role === 'manager';

  if (!project || !workScope || !task || !isManagerOrAdmin) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Edit Task Definition"
          subtitle="Access denied or task not found."
          icon={<Edit className="h-5 w-5" />}
          actions={
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardContent className="p-6 text-sm text-gray-600">Access denied.</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Edit Task Definition"
        subtitle={`${project.name} • ${workScope.name}`}
        badge={task.name}
        icon={<Edit className="h-5 w-5" />}
        actions={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  className="rounded-xl px-3.5 h-9 text-xs font-bold bg-rose-500/90 hover:bg-rose-600 text-white border border-rose-400/40 shadow-xs gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Task
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete the task &quot;{task.name}&quot; and remove it from all daily task logs. This action cannot be undone.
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
          </>
        }
      />
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <Edit className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-gray-900">Task Configuration</CardTitle>
              <CardDescription className="text-xs text-gray-500">
                Update fundamental details for {task.name}.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          <div className="grid gap-5">
            <div className="grid gap-2">
              <Label htmlFor="name" className="text-xs font-semibold text-gray-700">Task Name</Label>
              <Input id="name" value={formData.name || ''} onChange={handleInputChange} className="rounded-xl h-10" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="status" className="text-xs font-semibold text-gray-700">Status</Label>
                <Select value={formData.status} onValueChange={(v: TaskStatus) => handleSelectChange('status', v)}>
                  <SelectTrigger id="status" className="rounded-xl h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {statuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="priority" className="text-xs font-semibold text-gray-700">Priority</Label>
                <Select value={formData.priority} onValueChange={(v: TaskPriority) => handleSelectChange('priority', v)}>
                  <SelectTrigger id="priority" className="rounded-xl h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="dueDate" className="text-xs font-semibold text-gray-700">Due Date</Label>
              <Input id="dueDate" type="date" value={formData.dueDate || ''} onChange={handleInputChange} className="rounded-xl h-10" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="minutesPerQty" className="text-xs font-semibold text-gray-700">Minutes/Qty</Label>
                <Input id="minutesPerQty" type="number" value={formData.minutesPerQty || ''} onChange={handleInputChange} className="rounded-xl h-10" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="quantity" className="text-xs font-semibold text-gray-700">Quantity</Label>
                <Input 
                  id="quantity" 
                  type="number" 
                  value={formData.quantity || ''} 
                  placeholder="e.g. 1"
                  onChange={handleInputChange}
                  className="rounded-xl h-10"
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="notes" className="text-xs font-semibold text-gray-700">Notes</Label>
              <Textarea id="notes" placeholder="Add any notes about this task..." value={formData.notes || ''} onChange={handleInputChange} className="rounded-xl min-h-[100px]" />
            </div>
          </div>
        </CardContent>
        <CardFooter className="bg-[#fafcfb] border-t border-gray-100 py-3.5 px-4 sm:px-5 flex items-center justify-between">
          <Button type="button" variant="ghost" onClick={() => router.back()} className="rounded-xl text-xs font-semibold text-gray-600 hover:text-gray-900">
            Cancel
          </Button>
          <Button onClick={handleTaskPropertyUpdate} disabled={isSaving} className="rounded-xl px-6 h-10 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-sm">
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Changes
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
