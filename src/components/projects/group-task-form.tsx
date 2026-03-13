'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import type { Project, LoggedTask, UserProfile, GroupWorkLog, WorkLog, LoggedTaskStatus, Task } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useAuth } from '@/firebase/auth/auth-provider';
import { collection } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, PlusCircle, Trash2, ChevronDown, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { formatDurationHHMM } from '@/lib/utils';

interface GroupTaskFormProps {
  project: Project;
  groupWorkLog?: GroupWorkLog; // For editing
  initialDate?: string;
  isEmbedded?: boolean;
  initialUserIds?: string[];
}

type LoggedTaskEntry = Partial<LoggedTask> & { localId: string };

const logStatusOptions = [
    { label: 'Complete', value: 'Complete' },
    { label: 'Incomplete', value: 'Incomplete' }
];

export default function GroupTaskForm({ project, groupWorkLog, initialDate, isEmbedded = false, initialUserIds }: GroupTaskFormProps) {
  const { updateProject } = useProjects();
  const firestore = useFirestore();
  const { profile } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [date, setDate] = useState(initialDate || groupWorkLog?.date || new Date().toISOString().split('T')[0]);
  const [timeIn, setTimeIn] = useState(groupWorkLog?.timeIn || '09:00');
  const [timeOut, setTimeOut] = useState(groupWorkLog?.timeOut || '17:00');
  
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>(() => {
    if (initialUserIds && initialUserIds.length > 0) return initialUserIds;
    if (groupWorkLog) return groupWorkLog.users.map(u => u.uid);
    return profile ? [profile.uid] : [];
  });
  
  const [loggedTasks, setLoggedTasks] = useState<LoggedTaskEntry[]>(
    groupWorkLog?.loggedTasks.map(t => ({ ...t, localId: `lt-${Math.random()}`, logStatus: t.logStatus || 'Complete' })) || 
    [{ taskId: '', workScopeId: '', quantityDone: 0, localId: `lt-${Math.random()}`, logStatus: 'Complete' }]
  );
  
  const [userSearch, setUserSearch] = useState('');
  const [openComboboxId, setOpenComboboxId] = useState<string | null>(null);

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers } = useCollection<UserProfile>(usersQuery);

  const staffAndUsers = useMemo(() => (allUsers || []).filter(user =>
    user.role === 'staff' || user.role === 'user' || user.role === 'admin' || user.role === 'manager'
  ), [allUsers]);

  const filteredUsers = useMemo(() => staffAndUsers.filter(user =>
    (user.displayName || user.email).toLowerCase().includes(userSearch.toLowerCase())
  ), [staffAndUsers, userSearch]);
  
  const allProjectTasks = useMemo(() => project.workScopes.flatMap(ws => ws.tasks.map(t => ({...t, workScopeId: ws.id}))), [project.workScopes]);

  const calculateHours = (start: string, end: string) => {
    if (!start || !end) return 0;
    
    const [startH, startM] = start.split(':').map(Number);
    const [endH, endM] = end.split(':').map(Number);
    
    let startMinutes = startH * 60 + startM;
    let endMinutes = endH * 60 + endM;
    
    // If end time is earlier than or equal to start time, assume it's the next day
    if (endMinutes <= startMinutes) {
      endMinutes += 24 * 60;
    }
    
    const diffHours = (endMinutes - startMinutes) / 60;
    return parseFloat(diffHours.toFixed(2));
  };
  const hours = calculateHours(timeIn, timeOut);

  const handleLoggedTaskChange = (localId: string, field: keyof LoggedTaskEntry, value: any) => {
    const taskIndex = loggedTasks.findIndex(t => t.localId === localId);
    if (taskIndex === -1) return;

    let newValue = value;

    if (field === 'quantityDone' || field === 'logStatus') {
      // Ensure quantityDone is never less than 0
      const numericValue = field === 'quantityDone' ? Math.max(0, Number(value)) : (loggedTasks[taskIndex].quantityDone || 0);
      const newStatus = field === 'logStatus' ? value : (loggedTasks[taskIndex].logStatus || 'Complete');
      const currentEntry = loggedTasks[taskIndex];
      const selectedTaskFromProject = allProjectTasks.find(t => t.id === currentEntry.taskId);
      
      if (selectedTaskFromProject && selectedTaskFromProject.quantity != null && newStatus === 'Complete') {
          const otherEntriesInFormTotal = loggedTasks
              .filter(t => t.localId !== localId && t.taskId === selectedTaskFromProject.id && t.logStatus === 'Complete')
              .reduce((sum, t) => sum + (Number(t.quantityDone) || 0), 0);

          const quantityDoneOutsideThisLog = (selectedTaskFromProject.workLogs || [])
              .filter(wl => wl.groupWorkLogId !== groupWorkLog?.id && wl.logStatus === 'Complete')
              .reduce((acc, log) => acc + (log.quantityDone || 0), 0);

          const maxForThisInput = (selectedTaskFromProject.quantity || 0) - quantityDoneOutsideThisLog - otherEntriesInFormTotal;

          if (numericValue > maxForThisInput) {
              toast({
                  variant: 'destructive',
                  title: 'Quantity Exceeded',
                  description: `Total completed quantity for this task cannot exceed the total quantity.`,
              });
              newValue = Math.max(0, maxForThisInput);
          } else {
              newValue = numericValue;
          }
      } else if (field === 'quantityDone') {
          newValue = numericValue;
      } else {
          newValue = newStatus;
      }
    }

    setLoggedTasks(currentTasks => {
      const newTasks = [...currentTasks];
      const tIndex = newTasks.findIndex(t => t.localId === localId);
      if (tIndex > -1) {
          let updatedTaskInForm = { ...newTasks[tIndex] };
          
          if (field === 'taskId') {
             updatedTaskInForm = {...updatedTaskInForm, taskId: value, quantityDone: 0, logStatus: 'Complete'}
          } else if (field === 'workScopeId') {
            updatedTaskInForm = {...updatedTaskInForm, workScopeId: value, taskId: '', quantityDone: 0, logStatus: 'Complete'}
          } else {
            updatedTaskInForm = {...updatedTaskInForm, [field]: newValue};
          }
          
          newTasks[tIndex] = updatedTaskInForm;
      }
      return newTasks;
    });
  };

  const handleAddLoggedTask = () => {
    setLoggedTasks(currentTasks => [
      ...currentTasks, 
      { taskId: '', workScopeId: '', quantityDone: 0, localId: `lt-${Date.now()}-${Math.random()}`, logStatus: 'Complete' }
    ]);
  };
  
  const handleRemoveLoggedTask = (localId: string) => {
    if (loggedTasks.length > 1) {
      setLoggedTasks(currentTasks => currentTasks.filter(t => t.localId !== localId));
    }
  };

  const handleSubmit = () => {
    if (loggedTasks.some(lt => !lt.taskId || !lt.workScopeId || lt.quantityDone == null)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill all fields for each task.' });
      return;
    }

    const users = (allUsers || []).filter(u => selectedUserIds.includes(u.uid)).map(u => ({ uid: u.uid, displayName: u.displayName || u.email }));
    if (users.length === 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select at least one user.' });
      return;
    }

    const finalLoggedTasks = loggedTasks.filter(lt => lt.taskId).map(lt => ({ 
        taskId: lt.taskId!, 
        workScopeId: lt.workScopeId!, 
        quantityDone: Number(lt.quantityDone) || 0,
        logStatus: lt.logStatus || 'Complete'
    }) as LoggedTask);

    const updatedProject = { ...project };
    const groupLogId = groupWorkLog?.id || `gwl-${Date.now()}`;

    // Revert old log if editing by removing all associated individual work logs
    if (groupWorkLog) {
      updatedProject.workScopes.forEach(ws => {
        ws.tasks.forEach(task => {
          task.workLogs = (task.workLogs || []).filter(wl => wl.groupWorkLogId !== groupWorkLog.id);
        });
      });
    }

    // Apply new quantities and create new work logs
    finalLoggedTasks.forEach(loggedTask => {
        const workScope = updatedProject.workScopes.find(ws => ws.id === loggedTask.workScopeId);
        const task = workScope?.tasks.find(t => t.id === loggedTask.taskId);

        if (task) {
            const newWorkLog: WorkLog = {
                id: `wl-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
                groupWorkLogId: groupLogId,
                date,
                timeIn,
                timeOut,
                hours,
                quantityDone: loggedTask.quantityDone,
                logStatus: loggedTask.logStatus,
                users,
                description: `From group log on ${date}`,
            };

            if (!task.workLogs) task.workLogs = [];
            task.workLogs.push(newWorkLog);
            
            // Recalculate totals for the task
            task.loggedHours = task.workLogs.reduce((acc, log) => acc + (Number(log.hours) || 0), 0);
            
            // Quantity Done ONLY counts "Complete" work logs
            task.quantityDone = task.workLogs
                .filter(log => log.logStatus === 'Complete')
                .reduce((acc, log) => acc + (Number(log.quantityDone) || 0), 0);

            // Update task status
            if (!task.startDate && task.workLogs.length > 0) {
                task.startDate = date;
            }
            if (task.quantity != null && task.quantityDone >= task.quantity) {
                task.status = 'Done';
            } else if (task.quantityDone > 0 && task.status === 'To-do') {
                task.status = 'In Progress';
            } else if (task.workLogs.length > 0 && task.status === 'To-do') {
                // If there are logs (even incomplete ones), it's in progress
                task.status = 'In Progress';
            }
        }
    });
    
    const newOrUpdatedLog: GroupWorkLog = { 
      id: groupLogId, 
      date, 
      timeIn, 
      timeOut, 
      hours, 
      users, 
      loggedTasks: finalLoggedTasks 
    };

    if (groupWorkLog) {
      updatedProject.groupWorkLogs = (updatedProject.groupWorkLogs || []).map(log => log.id === newOrUpdatedLog.id ? newOrUpdatedLog : log);
    } else {
      updatedProject.groupWorkLogs = [...(updatedProject.groupWorkLogs || []), newOrUpdatedLog];
    }
    
    updateProject(updatedProject);
    toast({ title: groupWorkLog ? 'Daily Log Updated' : 'Daily Log Created' });
    if (!isEmbedded) {
        router.push(`/projects/${project.id}`);
    } else {
        toast({ title: 'Success', description: `Work logged for ${project.name}`});
    }
  };


  const formFields = (
    <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="date">Date</Label>
            <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="timeIn">Time In</Label>
            <Input id="timeIn" type="time" value={timeIn} onChange={e => setTimeIn(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="timeOut">Time Out</Label>
            <Input id="timeOut" type="time" value={timeOut} onChange={e => setTimeOut(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Total Hours</Label>
            <Input value={formatDurationHHMM(hours)} disabled className="font-bold" />
          </div>
        </div>

        <div className="grid gap-2">
            <Label>Users</Label>
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-between">
                        <span>
                            {selectedUserIds.length > 0
                                ? `${selectedUserIds.length} user(s) selected`
                                : 'Select users'}
                        </span>
                        <ChevronDown className="h-4 w-4 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                    <div className="p-2">
                        <Input
                            placeholder="Search users..."
                            value={userSearch}
                            onChange={(e) => setUserSearch(e.target.value)}
                        />
                    </div>
                    <ScrollArea className="h-48">
                        <div className="p-2 space-y-2">
                            {filteredUsers.map(user => (
                                <div key={user.uid} className="flex items-center space-x-2">
                                    <Checkbox
                                        id={`user-${user.uid}-${project.id}`}
                                        checked={selectedUserIds.includes(user.uid)}
                                        onCheckedChange={(checked) => {
                                            return checked
                                                ? setSelectedUserIds([...selectedUserIds, user.uid])
                                                : setSelectedUserIds(selectedUserIds.filter(id => id !== user.uid));
                                        }}
                                    />
                                    <Label
                                        htmlFor={`user-${user.uid}-${project.id}`}
                                        className="font-normal cursor-pointer"
                                    >
                                        {user.displayName || user.email}
                                    </Label>
                                </div>
                            ))}
                        </div>
                    </ScrollArea>
                </PopoverContent>
            </Popover>
        </div>

        <div className="space-y-4">
            <Label>Tasks</Label>
            {loggedTasks.map((loggedTask) => {
                const selectedTask = allProjectTasks.find(t => t.id === loggedTask.taskId);
                
                // Calculate remaining quantity reactive to other rows in the same form
                const otherEntriesInFormTotal = loggedTasks
                    .filter(t => t.localId !== loggedTask.localId && t.taskId === loggedTask.taskId && t.logStatus === 'Complete')
                    .reduce((sum, t) => sum + (Number(t.quantityDone) || 0), 0);

                const remainingQty = selectedTask?.quantity != null && selectedTask?.quantityDone != null
                    ? selectedTask.quantity - selectedTask.quantityDone - otherEntriesInFormTotal
                    : (selectedTask?.quantity || 0) - otherEntriesInFormTotal;

                // Tasks already selected in other rows
                const otherSelectedTaskIds = new Set(
                    loggedTasks
                        .filter(lt => lt.localId !== loggedTask.localId)
                        .map(lt => lt.taskId)
                        .filter(Boolean)
                );

                const availableTasksForScope = (project.workScopes.find(ws => ws.id === loggedTask.workScopeId)?.tasks || [])
                    .filter(task => !otherSelectedTaskIds.has(task.id) && task.status !== 'Done');

                return (
                    <div key={loggedTask.localId} className="flex items-end gap-2 p-4 border rounded-lg bg-muted/50">
                        <div className="grid gap-2 flex-1">
                            <Label htmlFor={`scope-select-${loggedTask.localId}`}>Scope</Label>
                            <Select
                                value={loggedTask.workScopeId}
                                onValueChange={value => handleLoggedTaskChange(loggedTask.localId, 'workScopeId', value)}
                            >
                                <SelectTrigger id={`scope-select-${loggedTask.localId}`}>
                                    <SelectValue placeholder="Select a scope" />
                                </SelectTrigger>
                                <SelectContent>
                                    {project.workScopes.map(ws => (
                                        <SelectItem key={ws.id} value={ws.id}>{ws.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2 flex-1">
                            <Label htmlFor={`task-select-${loggedTask.localId}`}>Task</Label>
                            <Select
                                value={loggedTask.taskId}
                                onValueChange={value => handleLoggedTaskChange(loggedTask.localId, 'taskId', value)}
                                disabled={!loggedTask.workScopeId}
                            >
                                <SelectTrigger id={`task-select-${loggedTask.localId}`}>
                                    <SelectValue placeholder="Select a task" />
                                </SelectTrigger>
                                <SelectContent>
                                    {availableTasksForScope.map(task => (
                                      <SelectItem key={task.id} value={task.id}>{task.name}</SelectItem>
                                    ))}
                                    {loggedTask.taskId && !availableTasksForScope.find(t => t.id === loggedTask.taskId) && (
                                        // Include the currently selected task if it was filtered out by availableTasksForScope
                                        <SelectItem key={loggedTask.taskId} value={loggedTask.taskId}>
                                            {allProjectTasks.find(t => t.id === loggedTask.taskId)?.name || 'Selected Task'}
                                        </SelectItem>
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                        
                        <div className="grid gap-2">
                            <Label>Total Qty</Label>
                            <Input
                                value={selectedTask?.quantity ?? ''}
                                disabled
                                className="w-24"
                            />
                        </div>

                         <div className="grid gap-2">
                            <Label>Qty Remain</Label>
                            <Input
                                value={remainingQty < 0 ? 0 : remainingQty}
                                disabled
                                className="w-24 font-semibold text-primary"
                            />
                        </div>

                        <div className="grid gap-2">
                            <Label htmlFor={`quantity-${loggedTask.localId}`}>Qty Done</Label>
                            <Input
                                id={`quantity-${loggedTask.localId}`}
                                type="number"
                                placeholder="0"
                                min="0"
                                value={loggedTask.quantityDone ?? ''}
                                onChange={e => handleLoggedTaskChange(loggedTask.localId, 'quantityDone', e.target.value)}
                                className="w-24"
                                disabled={!loggedTask.taskId}
                            />
                        </div>
                        
                         <div className="grid gap-2">
                            <Label>Status</Label>
                             <Popover open={openComboboxId === loggedTask.localId} onOpenChange={(open) => setOpenComboboxId(open ? loggedTask.localId : null)}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        className="w-32 justify-between"
                                        disabled={!loggedTask.taskId}
                                    >
                                        {loggedTask.logStatus || 'Select...'}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-32 p-0">
                                    <Command>
                                        <CommandList>
                                            <CommandGroup>
                                                {logStatusOptions.map((option) => (
                                                    <CommandItem
                                                        key={option.value}
                                                        onSelect={() => {
                                                            handleLoggedTaskChange(loggedTask.localId, 'logStatus', option.value as LoggedTaskStatus);
                                                            setOpenComboboxId(null);
                                                        }}
                                                    >
                                                        {option.label}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>

                        <Button variant="ghost" size="icon" onClick={() => handleRemoveLoggedTask(loggedTask.localId)} disabled={loggedTasks.length <= 1}>
                            <Trash2 className="text-destructive" />
                        </Button>
                    </div>
                );
            })}
             <Button variant="outline" onClick={handleAddLoggedTask} className="w-full">
                <PlusCircle />
                Add Another Task
            </Button>
        </div>
      </div>
  );

    if (isEmbedded) {
        return (
            <div className="space-y-6">
                {formFields}
                <div className="flex justify-end">
                    <Button onClick={handleSubmit}>{groupWorkLog ? 'Save Changes' : 'Save'}</Button>
                </div>
            </div>
        );
    }
  
    return (
        <div>
            {!isEmbedded && (
                <Button variant="ghost" asChild className="mb-6">
                    <Link href={`/projects/${project.id}`}>
                        <ArrowLeft />
                        Back to {project.name}
                    </Link>
                </Button>
            )}
            <Card>
                <CardHeader>
                <CardTitle className="font-headline text-2xl">{groupWorkLog ? 'Edit Daily Task Log' : 'Log Daily Task'}</CardTitle>
                <CardDescription>Log daily work for multiple tasks and users.</CardDescription>
                </CardHeader>
                <CardContent>
                {formFields}
                </CardContent>
                <CardFooter className="justify-end pt-6">
                    <Button onClick={handleSubmit}>{groupWorkLog ? 'Save Changes' : 'Save'}</Button>
                </CardFooter>
            </Card>
        </div>
    );
}
