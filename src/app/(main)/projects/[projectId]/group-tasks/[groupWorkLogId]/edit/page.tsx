'use client';

import { useState, useEffect } from 'react';
import { useProjects } from '@/context/projects-context';
import type { Task, Project, GroupWorkLog, LoggedTask, UserProfile } from '@/lib/types';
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

type LogEntry = {
    taskScopeId: string;
    quantityDone: string;
};

export default function EditGroupTaskPage() {
  const params = useParams<{ projectId: string, groupWorkLogId: string }>();
  const { projectId, groupWorkLogId } = params;
  const router = useRouter();

  const { projects, isLoading: isProjectsLoading, updateProject } = useProjects();
  const { user } = useAuth();
  const { toast } = useToast();
  const firestore = useFirestore();

  const [project, setProject] = useState<Project | null>(null);
  const [logToEdit, setLogToEdit] = useState<GroupWorkLog | null>(null);
  
  const [logDate, setLogDate] = useState('');
  const [timeIn, setTimeIn] = useState('');
  const [timeOut, setTimeOut] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [logEntries, setLogEntries] = useState<LogEntry[]>([{ taskScopeId: '', quantityDone: '' }]);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  useEffect(() => {
      if (projects.length > 0 && projectId) {
          const currentProject = projects.find(p => p.id === projectId);
          setProject(currentProject || null);
          if (currentProject && groupWorkLogId) {
            const currentLog = currentProject.groupWorkLogs?.find(gl => gl.id === groupWorkLogId);
            setLogToEdit(currentLog || null);
          }
      }
  }, [projects, projectId, groupWorkLogId]);
  
  useEffect(() => {
      if (logToEdit) {
          setLogDate(logToEdit.date);
          setTimeIn(logToEdit.timeIn);
          setTimeOut(logToEdit.timeOut);
          setSelectedUserIds(logToEdit.users.map(u => u.uid));
          setLogEntries(logToEdit.loggedTasks.map(lt => ({
              taskScopeId: `${lt.workScopeId}|${lt.taskId}`,
              quantityDone: lt.quantityDone?.toString() || ''
          })));
      }
  }, [logToEdit]);

  const handleEntryChange = (index: number, field: keyof LogEntry, value: string) => {
    const newEntries = [...logEntries];
    newEntries[index] = { ...newEntries[index], [field]: value };
    setLogEntries(newEntries);
  };

  const handleAddEntry = () => {
    setLogEntries(prev => [...prev, { taskScopeId: '', quantityDone: '' }]);
  };

  const handleRemoveEntry = (index: number) => {
    setLogEntries(prev => prev.filter((_, i) => i !== index));
  };
  
  const getTaskFromEntry = (project: Project, entry: LogEntry) => {
    if (!entry.taskScopeId) return null;
    const [scopeId, taskId] = entry.taskScopeId.split('|');
    const workScope = project.workScopes.find(ws => ws.id === scopeId);
    return workScope?.tasks.find(t => t.id === taskId);
  }

  const handleSubmit = async () => {
    if (!user || !project || !logToEdit) return;
    if (!logDate || !timeIn || !timeOut || selectedUserIds.length === 0) {
        toast({ variant: 'destructive', title: 'Missing Fields' });
        return;
    }
    const timeInDate = new Date(`${logDate}T${timeIn}`);
    const timeOutDate = new Date(`${logDate}T${timeOut}`);
    if (isNaN(timeInDate.getTime()) || isNaN(timeOutDate.getTime()) || timeOutDate <= timeInDate) {
        toast({ variant: 'destructive', title: 'Invalid Time' });
        return;
    }
    
    const validEntries = logEntries.filter(entry => entry.taskScopeId);
    if(validEntries.length === 0) {
        toast({ variant: 'destructive', title: 'No Tasks Selected' });
        return;
    }

    let tempProjectState = { ...project };

    // Revert old quantities
    for (const oldLoggedTask of logToEdit.loggedTasks) {
        const { taskId, workScopeId, quantityDone } = oldLoggedTask;
        if (!quantityDone || quantityDone <= 0) continue;
        const ws = tempProjectState.workScopes.find(ws => ws.id === workScopeId);
        const task = ws?.tasks.find(t => t.id === taskId);
        if (ws && task) {
            const newQuantityDone = (task.quantityDone ?? 0) - quantityDone;
            const updatedTask = { ...task, quantityDone: newQuantityDone < 0 ? 0 : newQuantityDone };
            const newTasks = ws.tasks.map(t => t.id === taskId ? updatedTask : t);
            tempProjectState = { ...tempProjectState, workScopes: tempProjectState.workScopes.map(scope => scope.id === workScopeId ? {...scope, tasks: newTasks} : scope)};
        }
    }
    
    // Validate and apply new quantities
    for (const entry of validEntries) {
        const [scopeId, taskId] = entry.taskScopeId.split('|');
        const quantityDone = entry.quantityDone ? parseInt(entry.quantityDone, 10) : 0;
        if (quantityDone <= 0) continue;
        
        const ws = tempProjectState.workScopes.find(ws => ws.id === scopeId);
        const task = ws?.tasks.find(t => t.id === taskId);

        if (ws && task) {
            if (task.quantity != null && ((task.quantityDone ?? 0) + quantityDone > task.quantity)) {
                toast({ variant: 'destructive', title: 'Quantity Exceeded', description: `Update for "${task.name}" exceeds total quantity.` });
                // Note: Not reverting the reverted quantities. This is a simplification.
                return;
            }
            const updatedTask = { ...task, quantityDone: (task.quantityDone ?? 0) + quantityDone };
            
            if (updatedTask.quantity != null && updatedTask.quantityDone >= updatedTask.quantity) {
                updatedTask.status = 'Done';
            } else if (updatedTask.status === 'To-do') {
                updatedTask.status = 'In Progress';
                if (!updatedTask.startDate) updatedTask.startDate = logDate;
            }
            
            const newTasks = ws.tasks.map(t => t.id === taskId ? updatedTask : t);
            tempProjectState = { ...tempProjectState, workScopes: tempProjectState.workScopes.map(scope => scope.id === scopeId ? {...scope, tasks: newTasks} : scope)};
        }
    }

    const workLogUsers = (allUsers || []).filter(u => selectedUserIds.includes(u.uid)).map(u => ({ uid: u.uid, displayName: u.displayName || u.email || '' }));
    const hours = (timeOutDate.getTime() - timeInDate.getTime()) / 1000 / 60 / 60;
    
    const updatedGroupLog: GroupWorkLog = {
        ...logToEdit,
        date: logDate,
        timeIn,
        timeOut,
        hours,
        users: workLogUsers,
        loggedTasks: validEntries.map(entry => ({
            taskId: entry.taskScopeId.split('|')[1],
            workScopeId: entry.taskScopeId.split('|')[0],
            quantityDone: entry.quantityDone ? parseInt(entry.quantityDone, 10) : null,
        }))
    };
    
    const finalProjectState = {
        ...tempProjectState,
        groupWorkLogs: tempProjectState.groupWorkLogs?.map(gl => gl.id === groupWorkLogId ? updatedGroupLog : gl) || [],
        updatedAt: new Date().toISOString()
    };

    updateProject(finalProjectState);
    toast({ title: 'Group Task Updated', description: `The group work log has been updated.` });
    router.push(`/projects/${projectId}`);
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
                <CardTitle className="font-headline text-2xl">Edit Group Task</CardTitle>
                <CardDescription>
                    Update the details for the group log from {logToEdit?.date}.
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
                    <div className="p-4 border rounded-lg">
                        <Label className="font-semibold">Logged Tasks</Label>
                        <div className="space-y-4 mt-2">
                            {logEntries.map((entry, index) => {
                                const activeTask = getTaskFromEntry(project, entry);
                                return (
                                    <div key={index} className="flex gap-4 items-center">
                                        <div className="flex-grow grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="grid gap-2">
                                                <Label htmlFor={`task-select-${index}`} className="sr-only">Task</Label>
                                                <Select value={entry.taskScopeId} onValueChange={(value) => handleEntryChange(index, 'taskScopeId', value)}>
                                                    <SelectTrigger id={`task-select-${index}`}><SelectValue placeholder="Select a scope / task" /></SelectTrigger>
                                                    <SelectContent>{(project.workScopes || []).map(scope => (<SelectGroup key={scope.id}><SelectLabel>{scope.name}</SelectLabel>{(scope.tasks || []).map(t => (<SelectItem key={t.id} value={`${scope.id}|${t.id}`}>{t.name}</SelectItem>))}</SelectGroup>))}</SelectContent>
                                                </Select>
                                            </div>
                                            {activeTask && activeTask.quantity != null && (
                                                <div className="grid gap-2">
                                                    <Label htmlFor={`quantity-done-${index}`} className="sr-only">Quantity Done</Label>
                                                    <Input id={`quantity-done-${index}`} type="number" placeholder="Quantity" value={entry.quantityDone} onChange={e => handleEntryChange(index, 'quantityDone', e.target.value)} />
                                                </div>
                                            )}
                                        </div>
                                        {logEntries.length > 1 && (
                                            <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleRemoveEntry(index)}>
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                        <div className="mt-4">
                            <Button variant="outline" onClick={handleAddEntry}><Plus className="mr-2 h-4 w-4" /> Add Task</Button>
                        </div>
                    </div>
                </div>
                <div className="flex justify-end pt-6">
                    <Button onClick={handleSubmit} disabled={logEntries.every(e => !e.taskScopeId)}>Update Group Task</Button>
                </div>
            </CardContent>
        </Card>
    </div>
  );
}
