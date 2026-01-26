'use client';

import { useState, useEffect, useMemo } from 'react';
import { useProjects } from '@/context/projects-context';
import type { Task, WorkLog, Project, WorkScope, UserProfile } from '@/lib/types';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';

type LogEntry = {
    taskScopeId: string;
    quantityDone: string;
    description: string;
};

export default function LogWorkPage() {
  const params = useParams<{ projectId: string }>();
  const { projectId } = params;
  const router = useRouter();

  const { projects, isLoading: isProjectsLoading, updateProject } = useProjects();
  const { user } = useAuth();
  const { toast } = useToast();
  const firestore = useFirestore();

  const [project, setProject] = useState<Project | null>(null);

  const [logDate, setLogDate] = useState(new Date().toISOString().split('T')[0]);
  const [timeIn, setTimeIn] = useState('');
  const [timeOut, setTimeOut] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [logEntries, setLogEntries] = useState<LogEntry[]>([{ taskScopeId: '', quantityDone: '', description: '' }]);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  useEffect(() => {
      if (projects.length > 0) {
          const currentProject = projects.find(p => p.id === projectId);
          setProject(currentProject || null);
      }
  }, [projects, projectId]);

  const handleEntryChange = (index: number, field: keyof LogEntry, value: string) => {
    const newEntries = [...logEntries];
    newEntries[index] = { ...newEntries[index], [field]: value };
    setLogEntries(newEntries);
  };

  const handleAddEntry = () => {
    setLogEntries(prev => [...prev, { taskScopeId: '', quantityDone: '', description: '' }]);
  };

  const handleRemoveEntry = (index: number) => {
    setLogEntries(prev => prev.filter((_, i) => i !== index));
  };
  
  const getTaskFromEntry = (project: Project, entry: LogEntry) => {
    if (!entry.taskScopeId) return { task: null, workScope: null };
    const [scopeId, taskId] = entry.taskScopeId.split('|');
    const workScope = project.workScopes.find(ws => ws.id === scopeId);
    const task = workScope?.tasks.find(t => t.id === taskId);
    return { task, workScope };
  }

  const handleTaskPropertyUpdate = (updatedTask: Task, owningWorkScope: WorkScope, currentProjectState: Project): Project => {
    const taskWithStatusCheck = { ...updatedTask };
    const originalTask = owningWorkScope.tasks.find(t => t.id === updatedTask.id);
    const workProgressChanged = originalTask && (updatedTask.loggedHours !== originalTask.loggedHours || updatedTask.quantityDone !== originalTask.quantityDone);
    
    if (updatedTask.workLogs && updatedTask.workLogs.length === 0) {
        taskWithStatusCheck.status = 'To-do';
        taskWithStatusCheck.startDate = null;
    } else if (workProgressChanged) {
        if (taskWithStatusCheck.quantity != null && (taskWithStatusCheck.quantityDone ?? 0) >= taskWithStatusCheck.quantity) {
            taskWithStatusCheck.status = 'Done';
        } else {
            taskWithStatusCheck.status = 'In Progress';
        }
    } else {
        if (taskWithStatusCheck.workLogs && taskWithStatusCheck.workLogs.length > 0 && taskWithStatusCheck.status === 'To-do') {
            taskWithStatusCheck.status = 'In Progress';
        } else if (taskWithStatusCheck.quantity != null && (taskWithStatusCheck.quantityDone ?? 0) >= taskWithStatusCheck.quantity) {
            taskWithStatusCheck.status = 'Done';
        }
    }

    const newTasks = owningWorkScope.tasks.map(t => t.id === taskWithStatusCheck.id ? taskWithStatusCheck : t);
    const newWorkScope = { ...owningWorkScope, tasks: newTasks };
    const newWorkScopes = currentProjectState.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    return { ...currentProjectState, workScopes: newWorkScopes, updatedAt: new Date().toISOString() };
  };
  
  const handleSubmit = async () => {
    if (!user) {
      toast({ variant: 'destructive', title: 'Not Authenticated' });
      return;
    }
    if (!project) {
        toast({ variant: 'destructive', title: 'Project not found.' });
        return;
    }
    if (!logDate || !timeIn || !timeOut) {
      toast({ variant: 'destructive', title: 'Missing Fields', description: 'Please fill out date, time in, and time out.' });
      return;
    }
    if (selectedUserIds.length === 0) {
        toast({ variant: 'destructive', title: 'User not selected', description: 'Please select at least one user for the work log.' });
        return;
    }
    const timeInDate = new Date(`${logDate}T${timeIn}`);
    const timeOutDate = new Date(`${logDate}T${timeOut}`);
    if (isNaN(timeInDate.getTime()) || isNaN(timeOutDate.getTime())) {
      toast({ variant: 'destructive', title: 'Invalid Date/Time', description: 'Please enter valid date and times.' });
      return;
    }
    if (timeOutDate <= timeInDate) {
      toast({ variant: 'destructive', title: 'Invalid Time', description: 'Time out must be after time in.' });
      return;
    }
    const workLogUsers = (allUsers || []).filter(u => selectedUserIds.includes(u.uid)).map(u => ({ uid: u.uid, displayName: u.displayName || u.email || '' }));
    if (workLogUsers.length !== selectedUserIds.length) {
        toast({ variant: 'destructive', title: 'Error', description: 'Some selected users could not be found.' });
        return;
    }

    let tempProjectState = { ...project };
    let successCount = 0;
    const hours = (timeOutDate.getTime() - timeInDate.getTime()) / 1000 / 60 / 60;
    
    const validEntries = logEntries.filter(entry => entry.taskScopeId);
    if(validEntries.length === 0) {
        toast({ variant: 'destructive', title: 'No Tasks', description: 'Please select at least one task to log work against.' });
        return;
    }

    for (const entry of validEntries) {
        const { task: taskToUpdate, workScope: owningWorkScope } = getTaskFromEntry(tempProjectState, entry);
        if (!owningWorkScope || !taskToUpdate) continue;
        
        const quantityDone = entry.quantityDone ? parseInt(entry.quantityDone, 10) : null;
        const newLog: WorkLog = {
            id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
            date: logDate, timeIn, timeOut, hours, quantityDone, description: entry.description, users: workLogUsers,
        };

        const currentTotalQuantityDone = taskToUpdate.quantityDone ?? 0;
        if (taskToUpdate.quantity != null && (quantityDone ?? 0) > 0 && (currentTotalQuantityDone + (quantityDone ?? 0) > taskToUpdate.quantity)) {
            toast({ variant: 'destructive', title: 'Quantity Exceeded', description: `Log for "${taskToUpdate.name}" exceeds total quantity.` });
            continue;
        }

        const allLogs = [...(taskToUpdate.workLogs || []), newLog];
        const totalLoggedHours = allLogs.reduce((acc, l) => acc + l.hours, 0);
        const totalQuantityDone = allLogs.reduce((acc, l) => acc + (l.quantityDone ?? 0), 0);
        const earliestNewLog = allLogs.slice().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0];
        const updatedTask: Task = {
            ...taskToUpdate,
            workLogs: allLogs, loggedHours: totalLoggedHours, quantityDone: totalQuantityDone, updatedAt: new Date().toISOString(),
            startDate: taskToUpdate.startDate || (earliestNewLog ? earliestNewLog.date : null),
        };

        tempProjectState = handleTaskPropertyUpdate(updatedTask, owningWorkScope, tempProjectState);
        successCount++;
    }

    if (successCount > 0) {
        updateProject(tempProjectState);
        toast({ title: 'Work Logged', description: `Work has been successfully logged for ${successCount} task(s).` });
        router.push(`/projects/${project.id}`);
    }
  };
  
  if (isProjectsLoading || !project) {
      return (
        <div>
            <Skeleton className="h-8 w-48 mb-6" />
            <Card>
                <CardHeader>
                    <Skeleton className="h-7 w-48" />
                    <Skeleton className="h-4 w-64 mt-2" />
                </CardHeader>
                <CardContent className="space-y-6 pt-6">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </CardContent>
            </Card>
        </div>
      )
  }

  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/projects/${projectId}`}>
                <ArrowLeft />
                Back to {project.name}
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Log Work</CardTitle>
                <CardDescription>
                    Select tasks in the "{project.name}" project to log your work.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-6 py-4">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                        <div className="grid gap-2"><Label htmlFor="log-date">Date</Label><Input id="log-date" type="date" value={logDate} onChange={e => setLogDate(e.target.value)} /></div>
                        <div className="grid gap-2"><Label htmlFor="time-in">Time In</Label><Input id="time-in" type="time" value={timeIn} onChange={e => setTimeIn(e.target.value)} /></div>
                        <div className="grid gap-2"><Label htmlFor="time-out">Time Out</Label><Input id="time-out" type="time" value={timeOut} onChange={e => setTimeOut(e.target.value)} /></div>
                        <div className="grid gap-2">
                            <Label>Users</Label>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="outline" className="w-full justify-start text-left font-normal bg-background">{selectedUserIds.length > 0 ? `${selectedUserIds.length} user(s) selected` : "Select users"}</Button></DropdownMenuTrigger>
                                <DropdownMenuContent className="w-[--radix-dropdown-menu-trigger-width]" align="start">
                                    <DropdownMenuLabel>Assign Users</DropdownMenuLabel><DropdownMenuSeparator />
                                    {isUsersLoading ? <DropdownMenuLabel>Loading...</DropdownMenuLabel> : (allUsers || []).filter(u => u.role === 'staff' || u.role === 'manager').map(member => (
                                        <DropdownMenuCheckboxItem key={member.uid} checked={selectedUserIds.includes(member.uid)} onCheckedChange={(checked) => setSelectedUserIds(prev => checked ? [...prev, member.uid] : prev.filter(id => id !== member.uid))}>{member.displayName || member.email}</DropdownMenuCheckboxItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                    <Separator />
                    <div className="space-y-4">
                        {logEntries.map((entry, index) => {
                            const { task: activeTask } = getTaskFromEntry(project, entry);
                            return (
                                <div key={index} className="p-4 border rounded-lg space-y-4 relative">
                                    {logEntries.length > 1 && <Button variant="ghost" size="icon" className="absolute top-1 right-1 h-7 w-7 text-destructive" onClick={() => handleRemoveEntry(index)}><Trash2 className="h-4 w-4" /></Button>}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="grid gap-2"><Label htmlFor={`task-select-${index}`}>Task</Label>
                                            <Select value={entry.taskScopeId} onValueChange={(value) => handleEntryChange(index, 'taskScopeId', value)}>
                                                <SelectTrigger id={`task-select-${index}`}><SelectValue placeholder="Select a scope / task" /></SelectTrigger>
                                                <SelectContent>{(project.workScopes || []).map(scope => (<SelectGroup key={scope.id}><SelectLabel>{scope.name}</SelectLabel>{(scope.tasks || []).map(t => (<SelectItem key={t.id} value={`${scope.id}|${t.id}`}>{t.name}</SelectItem>))}</SelectGroup>))}</SelectContent>
                                            </Select>
                                        </div>
                                        {activeTask && activeTask.quantity != null && (
                                            <div className="grid gap-2">
                                                <Label htmlFor={`quantity-done-${index}`}>Quantity Done</Label>
                                                <Input id={`quantity-done-${index}`} type="number" placeholder="e.g., 5" value={entry.quantityDone} onChange={e => handleEntryChange(index, 'quantityDone', e.target.value)} />
                                            </div>
                                        )}
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor={`description-${index}`}>Description (Optional)</Label>
                                        <Textarea id={`description-${index}`} placeholder="Describe the work done..." value={entry.description} onChange={e => handleEntryChange(index, 'description', e.target.value)} />
                                    </div>
                                </div>
                            );
                        })}
                        <Button variant="outline" onClick={handleAddEntry}><Plus className="mr-2 h-4 w-4" /> Add Task</Button>
                    </div>
                </div>
                <div className="flex justify-end pt-6">
                    <Button onClick={handleSubmit} disabled={logEntries.every(e => !e.taskScopeId)}>Log Work</Button>
                </div>
            </CardContent>
        </Card>
    </div>
  );
}
