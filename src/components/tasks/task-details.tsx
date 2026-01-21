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
import { Edit, Trash2 } from 'lucide-react';

interface TaskDetailsProps {
    task: Task | null;
    onOpenChange: (isOpen: boolean) => void;
    onUpdateTask: (task: Task) => void;
}

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];

export default function TaskDetails({ task, onOpenChange, onUpdateTask }: TaskDetailsProps) {
    const [editedTask, setEditedTask] = useState<Task | null>(null);
    const [editingWorkLog, setEditingWorkLog] = useState<WorkLog | null>(null);
    const [newWorkLog, setNewWorkLog] = useState({
        date: new Date().toISOString().split('T')[0],
        timeIn: '',
        timeOut: '',
        quantityDone: '',
    });

    useEffect(() => {
        setEditedTask(task);
        setEditingWorkLog(null); // Reset editing state when task changes
    }, [task]);

    useEffect(() => {
        if (editingWorkLog) {
            setNewWorkLog({
                date: editingWorkLog.date,
                timeIn: editingWorkLog.timeIn,
                timeOut: editingWorkLog.timeOut,
                quantityDone: editingWorkLog.quantityDone?.toString() || '',
            });
        } else {
            setNewWorkLog({
                date: new Date().toISOString().split('T')[0],
                timeIn: '',
                timeOut: '',
                quantityDone: '',
            });
        }
    }, [editingWorkLog]);
    
    const handleSaveChanges = () => {
        if (editedTask) {
            onUpdateTask({ ...editedTask, updatedAt: new Date().toISOString() });
            onOpenChange(false);
        }
    }
    
    const handleLogWork = () => {
        if (!editedTask || !newWorkLog.date || !newWorkLog.timeIn || !newWorkLog.timeOut) {
            // TODO: show a toast for validation error
            return;
        }

        const timeInDate = new Date(`${newWorkLog.date}T${newWorkLog.timeIn}`);
        const timeOutDate = new Date(`${newWorkLog.date}T${newWorkLog.timeOut}`);

        if (timeOutDate <= timeInDate) {
            // TODO: show error
            return;
        }

        const hours = (timeOutDate.getTime() - timeInDate.getTime()) / 1000 / 60 / 60;

        const log: WorkLog = {
            id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
            date: newWorkLog.date,
            timeIn: newWorkLog.timeIn,
            timeOut: newWorkLog.timeOut,
            hours: hours,
            quantityDone: newWorkLog.quantityDone ? parseInt(newWorkLog.quantityDone, 10) : undefined,
        };

        const existingLogs = editedTask.workLogs || [];
        const newLogs = [...existingLogs, log];
        const totalLoggedHours = newLogs.reduce((acc, l) => acc + l.hours, 0);
        const totalQuantityDone = newLogs.reduce((acc, l) => acc + (l.quantityDone || 0), 0);

        const updatedTask = {
            ...editedTask,
            workLogs: newLogs,
            loggedHours: totalLoggedHours,
            quantityDone: totalQuantityDone,
            updatedAt: new Date().toISOString(),
        };
        
        setEditedTask(updatedTask);
        onUpdateTask(updatedTask);

        setNewWorkLog({
            date: new Date().toISOString().split('T')[0],
            timeIn: '',
            timeOut: '',
            quantityDone: '',
        });
    }

    const handleUpdateLog = () => {
        if (!editedTask || !editingWorkLog || !newWorkLog.date || !newWorkLog.timeIn || !newWorkLog.timeOut) {
            // TODO: show a toast for validation error
            return;
        }

        const timeInDate = new Date(`${newWorkLog.date}T${newWorkLog.timeIn}`);
        const timeOutDate = new Date(`${newWorkLog.date}T${newWorkLog.timeOut}`);

        if (timeOutDate <= timeInDate) {
            // TODO: show error
            return;
        }

        const hours = (timeOutDate.getTime() - timeInDate.getTime()) / 1000 / 60 / 60;

        const updatedLog: WorkLog = {
            ...editingWorkLog,
            date: newWorkLog.date,
            timeIn: newWorkLog.timeIn,
            timeOut: newWorkLog.timeOut,
            hours: hours,
            quantityDone: newWorkLog.quantityDone ? parseInt(newWorkLog.quantityDone, 10) : undefined,
        };

        const newLogs = editedTask.workLogs!.map(log => log.id === editingWorkLog.id ? updatedLog : log);
        const totalLoggedHours = newLogs.reduce((acc, l) => acc + l.hours, 0);
        const totalQuantityDone = newLogs.reduce((acc, l) => acc + (l.quantityDone || 0), 0);

        const updatedTask = {
            ...editedTask,
            workLogs: newLogs,
            loggedHours: totalLoggedHours,
            quantityDone: totalQuantityDone,
            updatedAt: new Date().toISOString(),
        };
        
        setEditedTask(updatedTask);
        onUpdateTask(updatedTask);
        setEditingWorkLog(null);
    }

    const handleDeleteLog = (logId: string) => {
        if (!editedTask) return;

        const newLogs = editedTask.workLogs?.filter(log => log.id !== logId) || [];
        const totalLoggedHours = newLogs.reduce((acc, l) => acc + l.hours, 0);
        const totalQuantityDone = newLogs.reduce((acc, l) => acc + (l.quantityDone || 0), 0);

        const updatedTask = {
            ...editedTask,
            workLogs: newLogs,
            loggedHours: totalLoggedHours,
            quantityDone: totalQuantityDone,
            updatedAt: new Date().toISOString(),
        };
        
        setEditedTask(updatedTask);
        onUpdateTask(updatedTask);
    };

    if (!task || !editedTask) return null;

    return (
        <Sheet open={!!task} onOpenChange={(isOpen) => { onOpenChange(isOpen); if (!isOpen) setEditingWorkLog(null); }}>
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

                            <div className="rounded-lg border bg-muted/50 p-4 space-y-4">
                                <div>
                                    <p className="text-sm font-medium mb-2">Progress Log</p>
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm text-muted-foreground">Logged Hours: <span className="font-bold text-foreground">{editedTask.loggedHours.toFixed(1)}</span></p>
                                        <p className="text-sm text-muted-foreground">Est. Hours: <span className="font-bold text-foreground">{editedTask.estimatedHours}</span></p>
                                    </div>
                                    {editedTask.quantity != null && (
                                        <div className="flex items-center justify-between mt-1">
                                            <p className="text-sm text-muted-foreground">Quantity Done: <span className="font-bold text-foreground">{editedTask.quantityDone || 0}</span></p>
                                            <p className="text-sm text-muted-foreground">Total Qty: <span className="font-bold text-foreground">{editedTask.quantity}</span></p>
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <Label className="text-xs">{editingWorkLog ? 'Edit work log' : 'Log new work'}</Label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Input type="date" value={newWorkLog.date} onChange={e => setNewWorkLog({...newWorkLog, date: e.target.value})} />
                                        <Input type="number" placeholder="Qty done" value={newWorkLog.quantityDone} onChange={e => setNewWorkLog({...newWorkLog, quantityDone: e.target.value})} />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Input type="time" aria-label="Time in" value={newWorkLog.timeIn} onChange={e => setNewWorkLog({...newWorkLog, timeIn: e.target.value})} />
                                        <Input type="time" aria-label="Time out" value={newWorkLog.timeOut} onChange={e => setNewWorkLog({...newWorkLog, timeOut: e.target.value})} />
                                    </div>
                                    {editingWorkLog ? (
                                        <div className="flex gap-2">
                                            <Button onClick={handleUpdateLog} className="w-full" size="sm">Update Log</Button>
                                            <Button onClick={() => setEditingWorkLog(null)} className="w-full" size="sm" variant="outline">Cancel</Button>
                                        </div>
                                    ) : (
                                        <Button onClick={handleLogWork} className="w-full" size="sm">Log Work</Button>
                                    )}
                                </div>

                                {editedTask.workLogs && editedTask.workLogs.length > 0 && (
                                    <div className="space-y-2">
                                        <Label className="text-xs">History</Label>
                                        <div className="max-h-40 overflow-y-auto space-y-2 rounded-md bg-background p-2 border">
                                            {editedTask.workLogs.slice().reverse().map(log => (
                                                <div key={log.id} className="text-xs p-2 bg-muted/50 rounded-md border">
                                                    <div className="flex justify-between items-center font-medium">
                                                        <span>{format(new Date(log.date), 'MMM dd, yyyy')}</span>
                                                        <div className="flex items-center gap-1">
                                                            <span>{log.hours.toFixed(2)} hrs</span>
                                                            <Button disabled={!!editingWorkLog} variant="ghost" size="icon" className="h-5 w-5" onClick={() => setEditingWorkLog(log)}>
                                                                <Edit className="h-3 w-3" />
                                                            </Button>
                                                            <Button disabled={!!editingWorkLog} variant="ghost" size="icon" className="h-5 w-5 text-destructive/70 hover:text-destructive" onClick={() => handleDeleteLog(log.id)}>
                                                                <Trash2 className="h-3 w-3" />
                                                            </Button>
                                                        </div>
                                                    </div>
                                                    <div className="flex justify-between text-muted-foreground">
                                                        <span>{log.timeIn} - {log.timeOut}</span>
                                                        {log.quantityDone != null && <span>Qty: {log.quantityDone}</span>}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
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
