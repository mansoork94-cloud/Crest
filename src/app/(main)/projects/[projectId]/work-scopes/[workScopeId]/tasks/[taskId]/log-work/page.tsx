'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import type { Task, WorkLog, Project, WorkScope, UserProfile } from '@/lib/types';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export default function LogWorkPage() {
  const router = useRouter();
  const params = useParams<{ projectId: string; workScopeId: string, taskId: string }>();
  const searchParams = useSearchParams();
  const { projectId, workScopeId, taskId } = params;
  const logId = searchParams.get('edit');
  const isEditMode = !!logId;

  const { projects, isLoading: isProjectsLoading, updateProject } = useProjects();
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const firestore = useFirestore();

  const [project, setProject] = useState<Project | null>(null);
  const [workScope, setWorkScope] = useState<WorkScope | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [logToEdit, setLogToEdit] = useState<WorkLog | null>(null);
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
  });

  useEffect(() => {
    if (!isEditMode) {
        setSelectedUserIds([]);
    }
  }, [isEditMode]);

  useEffect(() => {
    if (projects.length > 0) {
      const currentProject = projects.find(p => p.id === projectId);
      if (currentProject) {
        setProject(currentProject);
        const currentWorkScope = currentProject.workScopes.find(ws => ws.id === workScopeId);
        if (currentWorkScope) {
          setWorkScope(currentWorkScope);
          const currentTask = currentWorkScope.tasks.find(t => t.id === taskId);
          if (currentTask) {
            setTask(currentTask);
            if (isEditMode) {
              const currentLog = currentTask.workLogs?.find(l => l.id === logId);
              if (currentLog) {
                setLogToEdit(currentLog);
                setWorkLogData({
                  date: currentLog.date,
                  timeIn: currentLog.timeIn,
                  timeOut: currentLog.timeOut,
                  quantityDone: currentLog.quantityDone?.toString() ?? '',
                });
                if (currentLog.users && currentLog.users.length > 0) {
                    setSelectedUserIds(currentLog.users.map(u => u.uid));
                }
              }
            }
          }
        }
      }
    }
  }, [projects, projectId, workScopeId, taskId, isEditMode, logId]);

  const handleTaskPropertyUpdate = (updatedTask: Task) => {
    if (!project || !workScope) return;

    // This logic is copied from the original TaskPage to keep status updates consistent
    const taskWithStatusCheck = { ...updatedTask };
    const originalTask = workScope.tasks.find(t => t.id === updatedTask.id);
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

    const newTasks = workScope.tasks.map(t => t.id === taskWithStatusCheck.id ? taskWithStatusCheck : t);
    const newWorkScope = { ...workScope, tasks: newTasks };
    const newWorkScopes = project.workScopes.map(ws => ws.id === newWorkScope.id ? newWorkScope : ws);
    const updatedProject = { ...project, workScopes: newWorkScopes, updatedAt: new Date().toISOString() };
    updateProject(updatedProject);
  };
  
  const handleLogWork = (taskToUpdate: Task, newLogData: Omit<WorkLog, 'id'>) => {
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

    handleTaskPropertyUpdate(updatedTask);
    router.back();
  };
  
  const handleUpdateLog = (taskToUpdate: Task, updatedLog: WorkLog) => {
    const existingLog = (taskToUpdate.workLogs || []).find(l => l.id === updatedLog.id);
    const oldQuantityForLog = existingLog?.quantityDone ?? 0;

    if (taskToUpdate.quantity != null) {
      const newQuantityForLog = updatedLog.quantityDone ?? 0;
      const currentTotalQuantityDone = taskToUpdate.quantityDone ?? 0;
      const newTotalQuantity = currentTotalQuantityDone - oldQuantityForLog + newQuantityForLog;

      if (newTotalQuantity > taskToUpdate.quantity) {
        toast({
          variant: 'destructive',
          title: 'Quantity Exceeded',
          description: `This update would exceed the total quantity. You can add up to ${taskToUpdate.quantity - (currentTotalQuantityDone - oldQuantityForLog)} more.`,
        });
        return;
      }
    }

    const newLogs = (taskToUpdate.workLogs || []).map(l => (l.id === updatedLog.id ? updatedLog : l));
    const totalLoggedHours = newLogs.reduce((acc, l) => acc + l.hours, 0);
    const totalQuantityDone = newLogs.reduce((acc, l) => acc + (l.quantityDone ?? 0), 0);

    const earliestLog = newLogs.length > 0 
        ? newLogs.slice().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0] 
        : null;

    const updatedTask: Task = {
        ...taskToUpdate,
        workLogs: newLogs,
        loggedHours: totalLoggedHours,
        quantityDone: totalQuantityDone,
        updatedAt: new Date().toISOString(),
        startDate: earliestLog ? earliestLog.date : null,
    };
    
    handleTaskPropertyUpdate(updatedTask);
    router.back();
  };

  const handleSubmit = () => {
    if (!task || !project) return;
    if (!user || !profile) {
      toast({ variant: 'destructive', title: 'Not Authenticated' });
      return;
    }
    if (!workLogData.date || !workLogData.timeIn || !workLogData.timeOut) {
      toast({ variant: 'destructive', title: 'Missing Fields' });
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

    if (timeOutDate <= timeInDate) {
      toast({ variant: 'destructive', title: 'Invalid Time' });
      return;
    }

    const hours = (timeOutDate.getTime() - timeInDate.getTime()) / 1000 / 60 / 60;
    const quantityDone = workLogData.quantityDone ? parseInt(workLogData.quantityDone, 10) : null;

    if (isEditMode && logToEdit) {
      handleUpdateLog(task, {
        id: logToEdit.id,
        date: workLogData.date,
        timeIn: workLogData.timeIn,
        timeOut: workLogData.timeOut,
        hours,
        quantityDone,
        users: workLogUsers,
      });
    } else {
        const newLog: Omit<WorkLog, 'id'> = {
            date: workLogData.date,
            timeIn: workLogData.timeIn,
            timeOut: workLogData.timeOut,
            hours,
            quantityDone,
            users: workLogUsers,
        };
        handleLogWork(task, newLog);
    }
  };

  const isLoading = isProjectsLoading || isUsersLoading;

  if (isLoading) {
    return <Skeleton className="h-full w-full" />
  }

  if (!task) {
    return <div>Task not found</div>
  }
  
  const backHref = `/projects/${projectId}/work-scopes/${workScopeId}/tasks/${taskId}`;

  return (
    <div>
      <Button variant="ghost" asChild className="mb-6">
        <Link href={backHref}>
          <ArrowLeft />
          Back to Task
        </Link>
      </Button>
      <Card>
        <CardHeader>
          <CardTitle className="font-headline text-2xl">{isEditMode ? 'Edit' : 'Log'} Work</CardTitle>
          <CardDescription>
            {isEditMode ? 'Editing log for' : 'Logging work for'}: {task.name}
          </CardDescription>
        </CardHeader>
        <CardContent>
            <div className="space-y-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="log-date">Date</Label>
                        <Input id="log-date" type="date" value={workLogData.date} onChange={e => setWorkLogData({ ...workLogData, date: e.target.value })} />
                    </div>
                    <div className="grid gap-2">
                        <Label>Users</Label>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                            <Button variant="outline" className="w-full justify-start text-left font-normal">
                                {selectedUserIds.length > 0
                                ? `${selectedUserIds.length} user(s) selected`
                                : "Select users"}
                            </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent className="w-[--radix-dropdown-menu-trigger-width]" align="start">
                            <DropdownMenuLabel>Assign Users</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {(allUsers || [])
                                .filter(u => u.role === 'staff' || u.role === 'manager')
                                .map(member => (
                                <DropdownMenuCheckboxItem
                                    key={member.uid}
                                    checked={selectedUserIds.includes(member.uid)}
                                    onCheckedChange={(checked) => {
                                        return checked
                                            ? setSelectedUserIds([...selectedUserIds, member.uid])
                                            : setSelectedUserIds(selectedUserIds.filter(id => id !== member.uid));
                                    }}
                                >
                                    {member.displayName || member.email}
                                </DropdownMenuCheckboxItem>
                            ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="time-in">Time In</Label>
                        <Input id="time-in" type="time" value={workLogData.timeIn} onChange={e => setWorkLogData({ ...workLogData, timeIn: e.target.value })} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="time-out">Time Out</Label>
                        <Input id="time-out" type="time" value={workLogData.timeOut} onChange={e => setWorkLogData({ ...workLogData, timeOut: e.target.value })} />
                    </div>
                </div>
                
                {task?.quantity != null && (
                <div className="grid gap-2">
                    <Label htmlFor="quantity-done">Quantity Done</Label>
                    <Input id="quantity-done" type="number" placeholder="e.g., 5" value={workLogData.quantityDone} onChange={e => setWorkLogData({ ...workLogData, quantityDone: e.target.value })} />
                </div>
                )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => router.back()}>Cancel</Button>
                <Button onClick={handleSubmit}>{isEditMode ? 'Update Log' : 'Log Work'}</Button>
            </div>
        </CardContent>
      </Card>
    </div>
  );
}
