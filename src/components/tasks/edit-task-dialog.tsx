'use client';

import { useState, useEffect } from 'react';
import { useProjects } from '@/context/projects-context';
import type { Task, Project, WorkScope, TaskPriority, TaskStatus } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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

  useEffect(() => {
    if (task && open) {
      setFormData(task);
    }
  }, [task, open]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    const numericFields = ['hoursPerQty', 'quantity'];
    setFormData(prev => ({ ...prev, [id]: numericFields.includes(id) ? (value === '' ? null : Number(value)) : value }));
  };

  const handleSelectChange = (name: keyof Task, value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSaveChanges = () => {
    if (!project || !workScope || !task) return;

    const updatedTask = { ...task, ...formData, updatedAt: new Date().toISOString() };

    // Auto-update status logic
    if (updatedTask.workLogs && updatedTask.workLogs.length === 0) {
        updatedTask.status = 'To-do';
        updatedTask.startDate = null;
    } else if (updatedTask.quantity != null && (updatedTask.quantityDone ?? 0) >= updatedTask.quantity) {
        updatedTask.status = 'Done';
    } else if (updatedTask.workLogs && updatedTask.workLogs.length > 0 && updatedTask.status === 'To-do') {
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
    onOpenChange(false);
  };

  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Edit Task</DialogTitle>
          <DialogDescription>
            Update details for {task.name}.
          </DialogDescription>
        </DialogHeader>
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
              <Label htmlFor="hoursPerQty">Hours/Qty</Label>
              <Input id="hoursPerQty" type="number" value={formData.hoursPerQty ?? ''} onChange={handleInputChange} />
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
