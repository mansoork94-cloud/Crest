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
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';

export default function LogWorkPage() {
  const params = useParams<{ projectId: string }>();
  const { projectId } = params;
  const router = useRouter();

  const { projects, isLoading: isProjectsLoading, updateProject } = useProjects();
  const { user } = useAuth();
  const { toast } = useToast();
  const firestore = useFirestore();

  const [project, setProject] = useState<Project | null>(null);

  const [selectedTaskAndScope, setSelectedTaskAndScope] = useState<string | undefined>();
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const [workLogData, setWorkLogData] = useState({
    date: new Date().toISOString().split('T')[0],
    timeIn: '',
    timeOut: '',
    quantityDone: '',
    description: '',
  });

  useEffect(() => {
      if (projects.length > 0) {
          const currentProject = projects.find(p => p.id === projectId);
          setProject(currentProject || null);
      }
  }, [projects, projectId]);

  const activeTask = useMemo(() => {
    if (selectedTaskAndScope && project) {
        const [scopeId, taskId] = selectedTaskAndScope.split('|');
        const owningWorkScope = project.workScopes.find(ws => ws.id === scopeId);
        return owningWorkScope?.tasks.find(t => t.id === taskId);
    }
    return null;
  }, [selectedTaskAndScope, project]);
  
  useEffect(() => {
    // When active task changes, reset form fields
    setWorkLogData({
        date: new Date().toISOString().split('T')[0],
        timeIn: '',
        timeOut: '',
        quantityDone: '',
        description: '',
    });
    setSelectedUserIds([]);
  }, [activeTask]);


  const handleTaskPropertyUpdate = (updatedTask: Task, owningWorkScope: WorkScope) => {
    if (!project) return;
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
    const newWorkScopes = project.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    const updatedProject = { ...project, workScopes: newWorkScopes, updatedAt: new Date().toISOString() };
    updateProject(updatedProject);
  };
  
  const handleLogWork = (taskToUpdate: Task, newLogData: Omit<WorkLog, 'id'>, owningWorkScope: WorkScope) => {
    const newLog: WorkLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      ...newLogData,
    };
    const existingLogs = taskToUpdate.workLogs || [];
    
    const newQuantity = newLog.quantityDone ?? 0;
    const currentTotalQuantityDone = taskToUpdate.quantityDone ?? 0;

    if (taskToUpdate.quantity != null && newQuantity > 0 && (currentTotalQuantityDone + newQuantity > taskToUpdate.quantity)) {
        toast({
            variant: 'destructive',
            title: 'Quantity Exceeded',
            description: `Logging this amount would exceed the total quantity. You can log up to ${taskToUpdate.quantity - currentTotalQuantityDone} more.`,
        });
        return;
    }
    
    const allLogs = [...existingLogs, newLog];
    const totalLoggedHours = allLogs.reduce((acc, l) => acc + l.hours, 0);
    const totalQuantityDone = allLogs.reduce((acc, l) => acc + (l.quantityDone ?? 0), 0);

    const earliestNewLog = allLogs.slice().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0];

    const updatedTask: Task = {
        ...taskToUpdate,
        workLogs: allLogs,
        loggedHours: totalLoggedHours,
        quantityDone: totalQuantityDone,
        updatedAt: new Date().toISOString(),
        startDate: taskToUpdate.startDate || (earliestNewLog ? earliestNewLog.date : null),
    };

    handleTaskPropertyUpdate(updatedTask, owningWorkScope);
    toast({
        title: 'Work Logged',
        description: `Work has been successfully logged for "${taskToUpdate.name}".`
    });
    router.push(`/projects/${project?.id}`);
  };
  
  const handleSubmit = () => {
    if (!user) {
      toast({ variant: 'destructive', title: 'Not Authenticated' });
      return;
    }

    if (!project) {
        toast({ variant: 'destructive', title: 'Project not found.' });
        return;
    }

    if (!selectedTaskAndScope) {
      toast({ variant: 'destructive', title: 'Task not selected', description: 'Please select a task to log work against.' });
      return;
    }

    const [scopeId, taskId] = selectedTaskAndScope.split('|');
    const owningWorkScope = project.workScopes.find(ws => ws.id === scopeId);
    const taskToUpdate = owningWorkScope?.tasks.find(t => t.id === taskId);

    if (!owningWorkScope || !taskToUpdate) {
        toast({ variant: 'destructive', title: 'Error', description: 'Selected task could not be found.' });
        return;
    }

    if (!workLogData.date || !workLogData.timeIn || !workLogData.timeOut) {
      toast({ variant: 'destructive', title: 'Missing Fields', description: 'Please fill out date, time in, and time out.' });
      return;
    }
    
    if (selectedUserIds.length === 0) {
        toast({ variant: 'destructive', title: 'User not selected', description: 'Please select at least one user for the work log.' });
        return;
    }
    
    const workLogUsers = (allUsers || [])
        .filter(u => selectedUserIds.includes(u.uid))
        .map(u => ({ uid: u.uid, displayName: u.displayName || u.email || '' }));

    if (workLogUsers.length !== selectedUserIds.length) {
        toast({ variant: 'destructive', title: 'Error', description: 'Some selected users could not be found.' });
        return;
    }

    const timeInDate = new Date(`${workLogData.date}T${workLogData.timeIn}`);
    const timeOutDate = new Date(`${workLogData.date}T${workLogData.timeOut}`);

    if (isNaN(timeInDate.getTime()) || isNaN(timeOutDate.getTime())) {
      toast({ variant: 'destructive', title: 'Invalid Date/Time', description: 'Please enter valid date and times.' });
      return;
    }

    if (timeOutDate <= timeInDate) {
      toast({ variant: 'destructive', title: 'Invalid Time', description: 'Time out must be after time in.' });
      return;
    }

    const hours = (timeOutDate.getTime() - timeInDate.getTime()) / 1000 / 60 / 60;
    const quantityDone = workLogData.quantityDone ? parseInt(workLogData.quantityDone, 10) : null;

    const newLog: Omit<WorkLog, 'id'> = {
        date: workLogData.date,
        timeIn: workLogData.timeIn,
        timeOut: workLogData.timeOut,
        hours,
        quantityDone,
        description: workLogData.description,
        users: workLogUsers,
    };
    handleLogWork(taskToUpdate, newLog, owningWorkScope);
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
                    Select a task in the "{project.name}" project to log your work.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4 py-2">
                    <div className="grid gap-2">
                        <span className="text-sm font-medium">Task</span>
                        <Select
                            value={selectedTaskAndScope}
                            onValueChange={setSelectedTaskAndScope}
                        >
                            <SelectTrigger id="task-select">
                                <SelectValue placeholder="Select a scope / task" />
                            </SelectTrigger>
                            <SelectContent>
                                {(project.workScopes || []).map(scope => (
                                    <SelectGroup key={scope.id}>
                                        <SelectLabel>{scope.name}</SelectLabel>
                                        {(scope.tasks || []).map(t => (
                                            <SelectItem key={t.id} value={`${scope.id}|${t.id}`}>
                                                {t.name}
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {activeTask && (
                        <div className="border rounded-lg p-4 space-y-4 bg-muted/50">
                             <h3 className="font-medium text-lg">Log for: {activeTask.name}</h3>
                             <Table>
                                <TableBody>
                                    <TableRow>
                                        <TableCell className="font-medium w-[150px]">Date</TableCell>
                                        <TableCell>
                                            <Input id="log-date" type="date" value={workLogData.date} onChange={e => setWorkLogData({ ...workLogData, date: e.target.value })} />
                                        </TableCell>
                                    </TableRow>
                                     <TableRow>
                                        <TableCell className="font-medium">Users</TableCell>
                                        <TableCell>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="outline" className="w-full justify-start text-left font-normal bg-background">
                                                        {selectedUserIds.length > 0
                                                        ? `${selectedUserIds.length} user(s) selected`
                                                        : "Select users"}
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent className="w-[--radix-dropdown-menu-trigger-width]" align="start">
                                                    <DropdownMenuLabel>Assign Users</DropdownMenuLabel>
                                                    <DropdownMenuSeparator />
                                                    {isUsersLoading ? (
                                                    <DropdownMenuLabel>Loading...</DropdownMenuLabel>
                                                    ) : (
                                                    (allUsers || [])
                                                        .filter(u => u.role === 'staff' || u.role === 'manager')
                                                        .map(member => (
                                                        <DropdownMenuCheckboxItem
                                                            key={member.uid}
                                                            checked={selectedUserIds.includes(member.uid)}
                                                            onCheckedChange={(checked) => {
                                                                if (checked) {
                                                                setSelectedUserIds((prev) => [...prev, member.uid]);
                                                                } else {
                                                                setSelectedUserIds((prev) =>
                                                                    prev.filter((id) => id !== member.uid)
                                                                );
                                                                }
                                                            }}
                                                        >
                                                            {member.displayName || member.email}
                                                        </DropdownMenuCheckboxItem>
                                                    ))
                                                    )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell className="font-medium">Time In</TableCell>
                                        <TableCell><Input id="time-in" type="time" value={workLogData.timeIn} onChange={e => setWorkLogData({ ...workLogData, timeIn: e.target.value })} /></TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell className="font-medium">Time Out</TableCell>
                                        <TableCell><Input id="time-out" type="time" value={workLogData.timeOut} onChange={e => setWorkLogData({ ...workLogData, timeOut: e.target.value })} /></TableCell>
                                    </TableRow>
                                    {activeTask.quantity != null && (
                                        <TableRow>
                                            <TableCell className="font-medium">Quantity Done</TableCell>
                                            <TableCell><Input id="quantity-done" type="number" placeholder="e.g., 5" value={workLogData.quantityDone} onChange={e => setWorkLogData({ ...workLogData, quantityDone: e.target.value })} /></TableCell>
                                        </TableRow>
                                    )}
                                    <TableRow>
                                        <TableCell className="font-medium align-top">Description</TableCell>
                                        <TableCell>
                                            <Textarea
                                                id="log-description"
                                                placeholder="Describe the work that was done..."
                                                value={workLogData.description}
                                                onChange={e => setWorkLogData({ ...workLogData, description: e.target.value })}
                                            />
                                        </TableCell>
                                    </TableRow>
                                </TableBody>
                             </Table>
                        </div>
                    )}
                </div>
                <div className="flex justify-end pt-6">
                    <Button onClick={handleSubmit} disabled={!activeTask}>Log Work</Button>
                </div>
            </CardContent>
        </Card>
    </div>
  );
}
