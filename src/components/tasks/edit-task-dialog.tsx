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
    setFormData(prev => ({ ...prev, [id]: numericFields.includes(id) ? (value === '' ? null : Number(value)) : value }));
  };

  const handleSelectChange = (name: keyof Task, value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleWorkLogChange = (index: number, field: keyof WorkLog, value: any) => {
    const newWorkLogs = [...(formData.workLogs || [])];
    newWorkLogs[index] = { ...newWorkLogs[index], [field]: value };
    setFormData(prev => ({...prev, workLogs: newWorkLogs}));
  }

  const handleDeleteWorkLog = (index: number) => {
    const newWorkLogs = (formData.workLogs || []).filter((_, i) => i !== index);
    setFormData(prev => ({...prev, workLogs: newWorkLogs}));
  }

  const handleSaveChanges = () => {
    if (!project || !workScope || !task) return;

    let updatedTask = { ...task, ...formData, updatedAt: new Date().toISOString() };
    
    // Recalculate logged hours and quantity done from workLogs
    const totalLoggedHours = (updatedTask.workLogs || []).reduce((acc, log) => acc + (Number(log.hours) || 0), 0);
    
    // Quantity Done ONLY counts "Complete" work logs
    const totalQuantityDone = (updatedTask.workLogs || [])
        .filter(log => log.logStatus === 'Complete')
        .reduce((acc, log) => acc + (Number(log.quantityDone) || 0), 0);
    
    updatedTask.loggedHours = totalLoggedHours;
    updatedTask.quantityDone = totalQuantityDone;
    
    // Auto-update status logic
    if ((updatedTask.workLogs || []).length === 0) {
        updatedTask.status = 'To-do';
        updatedTask.startDate = null;
    } else if (updatedTask.quantity != null && updatedTask.quantityDone >= updatedTask.quantity) {
        updatedTask.status = 'Done';
    } else if ((updatedTask.workLogs || []).length > 0 && updatedTask.status === 'To-do') {
        updatedTask.status = 'In Progress';
        // Set start date to the earliest work log date if not already set
        if (!updatedTask.startDate && updatedTask.workLogs && updatedTask.workLogs.length > 0) {
            const earliestDate = updatedTask.workLogs.map(log => new Date(log.date)).reduce((a, b) => a < b ? a : b);
            updatedTask.startDate = format(earliestDate, 'yyyy-MM-dd');
        }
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
    onOpenChange(false);
  };

  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Edit Task</DialogTitle>
          <DialogDescription>
            Update details for {task.name}.
          </DialogDescription>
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
                <Input id="minutesPerQty" type="number" value={formData.minutesPerQty ?? ''} onChange={handleInputChange} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="quantity">Quantity</Label>
                <Input 
                    id="quantity" 
                    type="number" 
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
                            <Input id={`log-hours-${index}`} type="number" value={log.hours} className="w-20" onChange={(e) => handleWorkLogChange(index, 'hours', e.target.value)} />
                        </div>
                        <div className="grid gap-1">
                            <Label htmlFor={`log-qty-${index}`} className="text-xs">Qty Done</Label>
                            <Input id={`log-qty-${index}`} type="number" value={log.quantityDone ?? ''} className="w-20" onChange={(e) => handleWorkLogChange(index, 'quantityDone', e.target.value)} />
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
                        <Button variant="ghost" size="icon" onClick={() => handleDeleteWorkLog(index)}><Trash2 className="text-destructive h-4 w-4"/></Button>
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
