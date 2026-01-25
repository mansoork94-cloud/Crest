'use client';

import type { Task, TaskPriority, TaskStatus, WorkLog } from '@/lib/types';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Separator } from '../ui/separator';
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
import { Edit, Trash2 } from 'lucide-react';

interface TaskDetailsProps {
    task: Task | null;
    onOpenChange: (isOpen: boolean) => void;
    onUpdateTask: (task: Task) => void;
    onDeleteTask: (taskId: string) => void;
    onEditLog: (task: Task, log: WorkLog) => void;
    onDeleteLog: (task: Task, logId: string) => void;
}

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];

export default function TaskDetails({ task, onOpenChange, onUpdateTask, onDeleteTask, onEditLog, onDeleteLog }: TaskDetailsProps) {
    const [editedTask, setEditedTask] = useState<Task | null>(null);

    useEffect(() => {
        setEditedTask(task);
    }, [task]);
    
    const handleSaveChanges = () => {
        if (editedTask) {
            onUpdateTask({ ...editedTask, updatedAt: new Date().toISOString() });
            onOpenChange(false);
        }
    }

    const handleDelete = () => {
        if (task) {
            onDeleteTask(task.id);
            onOpenChange(false);
        }
    };

    if (!task || !editedTask) return null;

    return (
        <Sheet open={!!task} onOpenChange={onOpenChange}>
            <SheetContent className="sm:max-w-lg w-full overflow-y-auto">
                {editedTask && (
                    <>
                        <SheetHeader>
                            <SheetTitle className="font-headline text-2xl">{editedTask.name}</SheetTitle>
                            <SheetDescription>
                                View, edit, or delete the task details.
                            </SheetDescription>
                        </SheetHeader>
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
                                <div className="rounded-lg border bg-muted/50 p-4 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm text-muted-foreground">Logged Hours:</p>
                                        <p className="font-bold text-foreground">{editedTask.loggedHours.toFixed(2)} / {editedTask.estimatedHours}</p>
                                    </div>
                                    {editedTask.quantity != null && (
                                        <div className="flex items-center justify-between">
                                            <p className="text-sm text-muted-foreground">Quantity Done:</p>
                                            <p className="font-bold text-foreground">{editedTask.quantityDone || 0} / {editedTask.quantity}</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {editedTask.workLogs && editedTask.workLogs.length > 0 && (
                                <div>
                                    <h3 className="text-lg font-medium mb-2">Work History</h3>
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
                                                        Logged by: <span className="font-medium text-foreground">{(log.employeeNames || []).join(', ')}</span>
                                                    </div>
                                                </div>
                                                <div className="flex items-center ml-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onEditLog(editedTask, log)}>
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
                                                                <AlertDialogAction onClick={() => onDeleteLog(editedTask, log.id)}>Delete</AlertDialogAction>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="flex justify-between">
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
                                    <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
                                </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                            <Button onClick={handleSaveChanges}>Save Changes</Button>
                        </div>
                    </>
                )}
            </SheetContent>
        </Sheet>
    );
}
