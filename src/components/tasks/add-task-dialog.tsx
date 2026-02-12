'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogTrigger,
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { Task, TaskPriority, TaskStatus, TaskTemplate } from '@/lib/types';
import { PlusCircle, Check, ChevronsUpDown } from 'lucide-react';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useCollection, useFirestore, useMemoFirebase, addDocumentNonBlocking } from '@/firebase';
import { collection } from 'firebase/firestore';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

interface AddTaskDialogProps {
  onAddTask: (task: Omit<Task, 'id' | 'quantityDone'>) => void;
}

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];

export default function AddTaskDialog({ onAddTask }: AddTaskDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [status, setStatus] = useState<TaskStatus>('To-do');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [dueDate, setDueDate] = useState('');
  const [minutesPerQty, setMinutesPerQty] = useState('');
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');

  const firestore = useFirestore();
  const { toast } = useToast();
  const [openTaskPopover, setOpenTaskPopover] = useState(false);
  const [showAddTaskTemplateDialog, setShowAddTaskTemplateDialog] = useState(false);
  const [newTaskTemplateName, setNewTaskTemplateName] = useState('');
  const [newTaskTemplateMins, setNewTaskTemplateMins] = useState('0');

  const taskTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'taskTemplates') : null), [firestore]);
  const { data: taskTemplates } = useCollection<TaskTemplate>(taskTemplatesCollection);

  const isDirty = !!name || !!status || !!priority || !!dueDate || !!minutesPerQty || !!quantity || !!notes;
  useLeavePrompt(isDirty && open);


  const resetForm = () => {
    setName('');
    setStatus('To-do');
    setPriority('Medium');
    setDueDate('');
    setMinutesPerQty('');
    setQuantity('');
    setNotes('');
  };

  useEffect(() => {
    if (!open) {
      resetForm();
    }
  }, [open]);

  const handleAddTask = () => {
    if (name && dueDate && minutesPerQty) {
      const qty = parseInt(quantity);
      onAddTask({
        name,
        status,
        priority,
        dueDate,
        minutesPerQty: parseFloat(minutesPerQty) || 0,
        quantity: isNaN(qty) ? null : qty,
        notes: notes || null,
      });
      setOpen(false);
    }
  };

  const handleAddNewTaskTemplate = async () => {
    if (!firestore || !newTaskTemplateName.trim()) return;
    try {
      await addDocumentNonBlocking(collection(firestore, 'taskTemplates'), {
        name: newTaskTemplateName.trim(),
        defaultMinutesPerQty: Number(newTaskTemplateMins),
      });
      toast({ title: 'Task template added' });
      setName(newTaskTemplateName.trim());
      if(Number(newTaskTemplateMins) > 0) setMinutesPerQty(newTaskTemplateMins);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
    setShowAddTaskTemplateDialog(false);
    setNewTaskTemplateName('');
    setNewTaskTemplateMins('0');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusCircle />
          Add Task
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Add New Task</DialogTitle>
        </DialogHeader>
        <div className="grid gap-6 py-6">
           <div className="grid gap-2">
            <Label htmlFor="task-name">Task Name</Label>
            <div className="flex items-center gap-2">
              <Popover open={openTaskPopover} onOpenChange={setOpenTaskPopover}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className={cn("w-full justify-between", !name && "text-muted-foreground")}
                  >
                    {name || "Select a task"}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                  <Command>
                    <CommandInput placeholder="Search task..." />
                    <CommandList>
                      <CommandEmpty>No task template found.</CommandEmpty>
                      <CommandGroup>
                        {taskTemplates?.map(template => (
                          <CommandItem
                            key={template.id}
                            value={template.name}
                            onSelect={() => {
                              setName(template.name);
                              if (template.defaultMinutesPerQty) {
                                setMinutesPerQty(String(template.defaultMinutesPerQty));
                              }
                              setOpenTaskPopover(false);
                            }}
                          >
                            <Check className={cn("mr-2 h-4 w-4", template.name === name ? "opacity-100" : "opacity-0")} />
                            {template.name}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <Dialog open={showAddTaskTemplateDialog} onOpenChange={setShowAddTaskTemplateDialog}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="icon" type="button"><PlusCircle className="h-4 w-4" /></Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add New Task Template</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4">
                    <Input value={newTaskTemplateName} onChange={(e) => setNewTaskTemplateName(e.target.value)} placeholder="Template Name" />
                    <Input type="number" value={newTaskTemplateMins} onChange={(e) => setNewTaskTemplateMins(e.target.value)} placeholder="Default Minutes/Qty" />
                  </div>
                  <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                    <Button onClick={handleAddNewTaskTemplate}>Add</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="status">Status</Label>
              <Select value={status} onValueChange={(value: TaskStatus) => setStatus(value)}>
                <SelectTrigger id="status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {statuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="priority">Priority</Label>
              <Select value={priority} onValueChange={(value: TaskPriority) => setPriority(value)}>
                <SelectTrigger id="priority"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <div className="grid gap-2">
            <Label htmlFor="due-date">Due Date</Label>
            <Input id="due-date" type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="minutes-per-qty">Minutes/Qty</Label>
              <Input id="minutes-per-qty" type="number" value={minutesPerQty} onChange={e => setMinutesPerQty(e.target.value)} placeholder="e.g. 60" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="quantity">Quantity</Label>
              <Input id="quantity" type="number" value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="e.g. 1" />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" placeholder="Add any notes about this task..." value={notes} onChange={e => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleAddTask} disabled={!name || !dueDate || !minutesPerQty}>Add Task</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
