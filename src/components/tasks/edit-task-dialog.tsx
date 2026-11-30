'use client';

import { useState, useEffect, useMemo } from 'react';
import { useProjects } from '@/context/projects-context';
import type { Task, Project, WorkScope, TaskPriority, TaskStatus, WorkLog } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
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

interface EditTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  workScope: WorkScope;
  task: Task;
}

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];

export default function EditTaskDialog({ open, onOpenChange, project, workScope, task }: EditTaskDialogProps) {
  const { updateProject } = useProjects();
  const { toast } = useToast();

  const [formData, setFormData] = useState<Partial<Task>>({});
  const initialWorkLogsJson = useMemo(() => JSON.stringify(task.workLogs || []), [task.workLogs]);
  
  const isDirty = useMemo(() => {
    if (!task) return false;
    const workLogsChanged = JSON.stringify(formData.workLogs || []) !== initialWorkLogsJson;
    return (
      formData.name !== task.name ||
      formData.status !== task.status ||
      formData.priority !== task.priority ||
      formData.dueDate !== task.dueDate ||
      (formData.minutesPerQty ?? '') !== (task.minutesPerQty ?? '') ||
      (formData.quantity ?? '') !== (task.quantity ?? '') ||
      (formData.notes ?? '') !== (task.notes || '') ||
      workLogsChanged
    );
  }, [formData, task, initialWorkLogsJson]);

  useLeavePrompt(isDirty && open);


  useEffect(() => {
    if (task && open) {
      setFormData(task);
    }
  }, [task, open]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    const numericFields = ['minutesPerQty', 'quantity'];
    setFormData(prev => ({ ...prev, [id]: numericFields.includes(id) ? (value === '' ? null : Math.max(0, Number(value))) : value }));
  };

  const handleSelectChange = (name: keyof Task, value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleWorkLogChange = (index: number, field: keyof WorkLog, value: any) => {
    const newWorkLogs = [...(formData.workLogs || [])];
    const newValue = (field === 'hours' || field === 'quantityDone') ? Math.max(0, Number(value)) : value;
    newWorkLogs[index] = { ...newWorkLogs[index], [field]: newValue };
    setFormData(prev => ({...prev, workLogs: newWorkLogs}));
  }

  const handleDeleteWorkLog = (index: number) => {
    const newWorkLogs = (formData.workLogs || []).filter((_, i) => i !== index);
    setFormData(prev => ({...prev, workLogs: newWorkLogs}));
  }

function getSafeWorkScopes(wsData: any): any[] {
  if (!wsData) return [];
  if (Array.isArray(wsData)) return wsData;
  if (typeof wsData === 'string') {
    try {
      const parsed = JSON.parse(wsData);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

  const [isSaving, setIsSaving] = useState(false);

  const handleSaveChanges = async () => {
    if (!project || !workScope || !task || isSaving) return;

    try {
      setIsSaving(true);
      let updatedTask = { ...task, ...formData, updatedAt: new Date().toISOString() };
      
      const totalLoggedHours = (updatedTask.workLogs || []).reduce((acc, log) => acc + (Number(log.hours) || 0), 0);
      
      const totalQuantityDone = (updatedTask.workLogs || [])
          .filter(log => log.logStatus === 'Complete')
          .reduce((acc, log) => acc + (Number(log.quantityDone) || 0), 0);
      
      updatedTask.loggedHours = totalLoggedHours;
      updatedTask.quantityDone = totalQuantityDone;
      
      if ((updatedTask.workLogs || []).length === 0) {
          updatedTask.status = 'To-do';
          updatedTask.startDate = null;
      } else if (updatedTask.quantity != null && updatedTask.quantityDone >= updatedTask.quantity) {
          updatedTask.status = 'Done';
      } else if ((updatedTask.workLogs || []).length > 0 && updatedTask.status === 'To-do') {
          updatedTask.status = 'In Progress';
          if (!updatedTask.startDate && updatedTask.workLogs && updatedTask.workLogs.length > 0) {
              const earliestDate = updatedTask.workLogs.map(log => new Date(log.date)).reduce((a, b) => a < b ? a : b);
              updatedTask.startDate = format(earliestDate, 'yyyy-MM-dd');
          }
      }

      // Sync groupWorkLogs if any work logs were removed
      const originalLogs = task.workLogs || [];
      const currentLogs = updatedTask.workLogs || [];
      const removedWorkLogs = originalLogs.filter(orig => !currentLogs.some(curr => curr.id === orig.id));

      let updatedGroupWorkLogs = getSafeWorkScopes(project.groupWorkLogs);

      if (removedWorkLogs.length > 0) {
        for (const remLog of removedWorkLogs) {
          if (!remLog.groupWorkLogId) continue;
          updatedGroupWorkLogs = updatedGroupWorkLogs.map(gl => {
            if (gl.id !== remLog.groupWorkLogId) return gl;
            const parsedLoggedTasks = getSafeWorkScopes(gl.loggedTasks);
            const filteredTasks = parsedLoggedTasks.filter((lt: any) => lt.taskId !== task.id);
            return { ...gl, loggedTasks: filteredTasks };
          }).filter(gl => getSafeWorkScopes(gl.loggedTasks).length > 0);
        }
      }

      let updatedProjectSites = project.projectSites ? [...project.projectSites] : undefined;
      if (updatedProjectSites && removedWorkLogs.length > 0) {
        updatedProjectSites = updatedProjectSites.map(site => {
          let siteLogs = getSafeWorkScopes(site.groupWorkLogs);
          for (const remLog of removedWorkLogs) {
            if (!remLog.groupWorkLogId) continue;
            siteLogs = siteLogs.map(gl => {
              if (gl.id !== remLog.groupWorkLogId) return gl;
              const parsedLoggedTasks = getSafeWorkScopes(gl.loggedTasks);
              const filteredTasks = parsedLoggedTasks.filter((lt: any) => lt.taskId !== task.id);
              return { ...gl, loggedTasks: filteredTasks };
            }).filter(gl => getSafeWorkScopes(gl.loggedTasks).length > 0);
          }
          return { ...site, groupWorkLogs: siteLogs };
        });
      }

      const newTasks = (workScope.tasks || []).map(t => t.id === updatedTask.id ? updatedTask : t);
      const newWorkScope = { ...workScope, tasks: newTasks };
      const existingScopes = getSafeWorkScopes(project.workScopes);
      const newWorkScopes = existingScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
      const updatedProject = {
        ...project,
        workScopes: newWorkScopes,
        groupWorkLogs: updatedGroupWorkLogs,
        ...(updatedProjectSites ? { projectSites: updatedProjectSites } : {}),
        updatedAt: new Date().toISOString()
      };
      
      await updateProject(updatedProject);
      toast({
        title: 'Task Updated',
        description: 'The task has been saved.',
      });
      onOpenChange(false);
    } catch (err: any) {
      console.error('Failed to update task:', err);
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message || 'Could not save task changes.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteTask = () => {
    if (!project || !workScope || !task) return;

    const updatedWorkScopes = project.workScopes.map(ws => {
      if (ws.id === workScope.id) {
        return {
          ...ws,
          tasks: ws.tasks.filter(t => t.id !== task.id)
        };
      }
      return ws;
    });

    // Cleanup Daily Logs
    const updatedGroupWorkLogs = (project.groupWorkLogs || []).map(log => ({
      ...log,
      loggedTasks: log.loggedTasks.filter(lt => lt.taskId !== task.id)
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
      description: `Task "${task.name}" has been removed.`,
    });
    onOpenChange(false);
  };

  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <div className="flex justify-between items-start mr-8">
            <div>
              <DialogTitle className="font-headline text-2xl">Edit Task</DialogTitle>
              <DialogDescription>
                Update details for {task.name}.
              </DialogDescription>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete the task "{task.name}" and remove it from all daily task logs.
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
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto p-1 pr-4">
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
                <Input id="minutesPerQty" type="number" min="0" value={formData.minutesPerQty ?? ''} onChange={handleInputChange} />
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

            <div className="space-y-4">
                <Label>Work Log Entries</Label>
                {(formData.workLogs || []).map((log, index) => (
                    <div key={index} className="flex items-end gap-2 p-3 border rounded-md">
                        <div className="grid gap-1 flex-1">
                            <Label htmlFor={`log-date-${index}`} className="text-xs">Date</Label>
                             <Input id={`log-date-${index}`} type="date" value={log.date} onChange={(e) => handleWorkLogChange(index, 'date', e.target.value)} />
                        </div>
                        <div className="grid gap-1">
                            <Label htmlFor={`log-hours-${index}`} className="text-xs">Hours</Label>
                            <Input id={`log-hours-${index}`} type="number" min="0" value={log.hours} className="w-20" onChange={(e) => handleWorkLogChange(index, 'hours', e.target.value)} />
                        </div>
                        <div className="grid gap-1">
                            <Label htmlFor={`log-qty-${index}`} className="text-xs">Qty Done</Label>
                            <Input id={`log-qty-${index}`} type="number" min="0" value={log.quantityDone ?? ''} className="w-20" onChange={(e) => handleWorkLogChange(index, 'quantityDone', e.target.value)} />
                        </div>
                        <div className="grid gap-1">
                            <Label className="text-xs">Status</Label>
                            <Select value={log.logStatus || 'Complete'} onValueChange={(v) => handleWorkLogChange(index, 'logStatus', v)}>
                                <SelectTrigger className="w-32 h-10"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Complete">Complete</SelectItem>
                                    <SelectItem value="Incomplete">Incomplete</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <Button type="button" variant="ghost" size="icon" onClick={() => handleDeleteWorkLog(index)}><Trash2 className="text-destructive h-4 w-4"/></Button>
                    </div>
                ))}
                {(!formData.workLogs || formData.workLogs.length === 0) && (
                    <p className="text-sm text-muted-foreground text-center py-2">No individual work logs for this task.</p>
                )}
            </div>
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleSaveChanges}>Save Changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
