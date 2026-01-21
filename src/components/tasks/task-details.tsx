'use client';

import type { Task, TaskPriority, TaskStatus } from '@/lib/types';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useState } from 'react';

interface TaskDetailsProps {
    task: Task | null;
    onOpenChange: (isOpen: boolean) => void;
    onUpdateTask: (task: Task) => void;
}

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];

export default function TaskDetails({ task, onOpenChange, onUpdateTask }: TaskDetailsProps) {
    const [editedTask, setEditedTask] = useState<Task | null>(task);
    const [hoursToAdd, setHoursToAdd] = useState('');

    if (!task) return null;

    if (editedTask?.id !== task.id) {
        setEditedTask(task);
        setHoursToAdd('');
    }
    
    const handleSaveChanges = () => {
        if (editedTask) {
            onUpdateTask({ ...editedTask, updatedAt: new Date().toISOString() });
            onOpenChange(false);
        }
    }
    
    const handleLogHours = () => {
        const hours = parseFloat(hoursToAdd);
        if (editedTask && !isNaN(hours) && hours > 0) {
            const updatedTask = { ...editedTask, loggedHours: editedTask.loggedHours + hours, updatedAt: new Date().toISOString() };
            setEditedTask(updatedTask);
            onUpdateTask(updatedTask);
            setHoursToAdd('');
        }
    }

    return (
        <Sheet open={!!task} onOpenChange={onOpenChange}>
            <SheetContent className="sm:max-w-lg w-full overflow-y-auto">
                {editedTask && (
                    <>
                        <SheetHeader>
                            <SheetTitle className="font-headline text-2xl">{editedTask.name}</SheetTitle>
                            <SheetDescription>
                                Edit task details and log your progress.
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
                            
                            <div className="grid gap-2">
                                <Label htmlFor="due-date">Due Date</Label>
                                <Input id="due-date" type="date" value={editedTask.dueDate} onChange={e => setEditedTask({...editedTask, dueDate: e.target.value})}/>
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

                            <div className="rounded-lg border bg-muted/50 p-4">
                                <p className="text-sm font-medium mb-2">Progress Log</p>
                                <div className="flex items-center justify-between mb-4">
                                    <p className="text-sm text-muted-foreground">Logged Hours: <span className="font-bold text-foreground">{editedTask.loggedHours.toFixed(1)}</span></p>
                                    <p className="text-sm text-muted-foreground">Est. Hours: <span className="font-bold text-foreground">{editedTask.estimatedHours}</span></p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Input type="number" placeholder="e.g. 2.5" value={hoursToAdd} onChange={(e) => setHoursToAdd(e.target.value)} />
                                    <Button onClick={handleLogHours}>Log Hours</Button>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <Button onClick={handleSaveChanges}>Save Changes</Button>
                        </div>
                    </>
                )}
            </SheetContent>
        </Sheet>
    );
}
