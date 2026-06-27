'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import type { Project, LoggedTask, UserProfile, GroupWorkLog, WorkLog, LoggedTaskStatus, Task } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useCollection, useValue, useFirestore, useMemoFirebase } from '@/firebase';
import { useAuth } from '@/firebase/auth/auth-provider';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, PlusCircle, Trash2, ChevronDown, ChevronsUpDown, Loader2, StickyNote, Lock } from 'lucide-react';
import Link from 'next/link';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { formatDurationHHMM, cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface GroupTaskFormProps {
  project: Project;
  groupWorkLog?: GroupWorkLog; // For editing
  initialDate?: string;
  isEmbedded?: boolean;
  initialUserIds?: string[];
}

type LoggedTaskEntry = Partial<LoggedTask> & { localId: string; isOriginal?: boolean };

export default function GroupTaskForm({ project, groupWorkLog, initialDate, isEmbedded = false, initialUserIds }: GroupTaskFormProps) {
  const { updateProject } = useProjects();
  const firestore = useFirestore();
  const { profile } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [date, setDate] = useState(initialDate || groupWorkLog?.date || new Date().toISOString().split('T')[0]);
  const [timeIn, setTimeIn] = useState(groupWorkLog?.timeIn || '09:00');
  const [timeOut, setTimeOut] = useState(groupWorkLog?.timeOut || '17:00');
  const [isSaving, setIsSaving] = useState(false);
  
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>(() => {
    if (initialUserIds && initialUserIds.length > 0) return initialUserIds;
    if (groupWorkLog) return groupWorkLog.users.map(u => u.uid);
    return profile ? [profile.uid] : [];
  });
  
  const [loggedTasks, setLoggedTasks] = useState<LoggedTaskEntry[]>(
    groupWorkLog?.loggedTasks.map(t => ({ 
        ...t, 
        localId: `lt-${Math.random()}`, 
        isOriginal: true,
        logStatus: t.logStatus || 'Complete', 
        showAgainInList: !!t.showAgainInList, 
        hasNote: !!t.note, 
        note: t.note || '' 
    })) || 
    [{ taskId: '', workScopeId: '', quantityDone: 0, localId: `lt-${Math.random()}`, isOriginal: false, logStatus: 'Complete', showAgainInList: false, hasNote: false, note: '' }]
  );
  
  const [userSearch, setUserSearch] = useState('');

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

  const isSystemManager = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);
  const isExistingLog = !!groupWorkLog;
  const isAuditMode = isExistingLog;
  
  // Permission Logic:
  // - Global fields (Date, Time, Users) are read-only for staff on existing logs
  const isGlobalDisabled = isExistingLog && !isSystemManager;
  // - The "Save" button is hidden only if the user is staff AND they haven't added any new rows (handled in JSX)
  const hasAddedNewRows = loggedTasks.some(lt => !lt.isOriginal);

  const hours = useMemo(() => {
    if (!timeIn || !timeOut) return 0;
    const [startH, startM] = timeIn.split(':').map(Number);
    const [endH, endM] = timeOut.split(':').map(Number);
    let startMinutes = startH * 60 + startM;
    let endMinutes = endH * 60 + endM;
    if (endMinutes <= startMinutes) endMinutes += 24 * 60;
    return parseFloat(((endMinutes - startMinutes) / 60).toFixed(2));
  }, [timeIn, timeOut]);

  const handleLoggedTaskChange = (localId: string, field: keyof LoggedTaskEntry, value: any) => {
    const taskIndex = loggedTasks.findIndex(t => t.localId === localId);
    if (taskIndex === -1) return;
    
    // Safety check: Cannot edit original rows if not manager
    if (loggedTasks[taskIndex].isOriginal && !isSystemManager) return;

    setLoggedTasks(currentTasks => {
      const newTasks = [...currentTasks];
      let updatedEntry = { ...newTasks[taskIndex] };

      if (field === 'taskId') {
        updatedEntry = { ...updatedEntry, taskId: value, quantityDone: 0, logStatus: 'Complete', showAgainInList: false, hasNote: false, note: '' };
      } else if (field === 'workScopeId') {
        updatedEntry = { ...updatedEntry, workScopeId: value, taskId: '', quantityDone: 0, logStatus: 'Complete', showAgainInList: false, hasNote: false, note: '' };
      } else {
        // Handle specific fields with validation
        let processedValue = value;

        if (field === 'quantityDone') {
          processedValue = Math.max(0, Number(value));
          
          // Validation for max quantity only applies if status is Complete
          const selectedTask = allProjectTasks.find(t => t.id === updatedEntry.taskId);
          if (selectedTask && selectedTask.quantity != null && updatedEntry.logStatus === 'Complete') {
            const otherEntriesInFormTotal = newTasks
                .filter(t => t.localId !== localId && t.taskId === selectedTask.id && t.logStatus === 'Complete')
                .reduce((sum, t) => sum + (Number(t.quantityDone) || 0), 0);

            const quantityDoneOutsideThisLog = (selectedTask.workLogs || [])
                .filter(wl => wl.groupWorkLogId !== groupWorkLog?.id && wl.logStatus === 'Complete')
                .reduce((acc, log) => acc + (log.quantityDone || 0), 0);

            const maxAllowed = (selectedTask.quantity || 0) - quantityDoneOutsideThisLog - otherEntriesInFormTotal;
            
            if (processedValue > maxAllowed) {
                toast({
                    variant: 'destructive',
                    title: 'Quantity Exceeded',
                    description: `Total completed quantity cannot exceed the total task quantity.`,
                });
                processedValue = Math.max(0, maxAllowed);
            }
          }
        }

        updatedEntry = { ...updatedEntry, [field]: processedValue };

        // Reset note if hasNote is unchecked
        if (field === 'hasNote' && processedValue === false) {
            updatedEntry.note = '';
        }

        // Re-validate quantity if status switches to Complete
        if (field === 'logStatus' && processedValue === 'Complete') {
            const selectedTask = allProjectTasks.find(t => t.id === updatedEntry.taskId);
            if (selectedTask && selectedTask.quantity != null) {
                const otherEntriesInFormTotal = newTasks
                    .filter(t => t.localId !== localId && t.taskId === selectedTask.id && t.logStatus === 'Complete')
                    .reduce((sum, t) => sum + (Number(t.quantityDone) || 0), 0);

                const quantityDoneOutsideThisLog = (selectedTask.workLogs || [])
                    .filter(wl => wl.groupWorkLogId !== groupWorkLog?.id && wl.logStatus === 'Complete')
                    .reduce((acc, log) => acc + (Number(log.quantityDone) || 0), 0);

                const maxAllowed = (selectedTask.quantity || 0) - quantityDoneOutsideThisLog - otherEntriesInFormTotal;
                if ((updatedEntry.quantityDone || 0) > maxAllowed) {
                    updatedEntry.quantityDone = Math.max(0, maxAllowed);
                }
            }
        }
      }

      newTasks[taskIndex] = updatedEntry;
      return newTasks;
    });
  };

  const handleAddLoggedTask = () => {
    setLoggedTasks(currentTasks => [
      ...currentTasks, 
      { taskId: '', workScopeId: '', quantityDone: 0, localId: `lt-${Date.now()}-${Math.random()}`, isOriginal: false, logStatus: 'Complete', showAgainInList: false, hasNote: false, note: '' }
    ]);
  };
  
  const handleRemoveLoggedTask = (localId: string) => {
    const taskIndex = loggedTasks.findIndex(t => t.localId === localId);
    if (taskIndex === -1) return;

    // Safety check: Cannot remove original rows if not manager
    if (loggedTasks[taskIndex].isOriginal && !isSystemManager) return;

    if (loggedTasks.length > 1) {
      setLoggedTasks(currentTasks => currentTasks.filter(t => t.localId !== localId));
    }
  };

  const handleSubmit = async () => {
    if (loggedTasks.some(lt => !lt.taskId || !lt.workScopeId || lt.quantityDone == null)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill all fields for each task.' });
      return;
    }

    const users = (allUsers || []).filter(u => selectedUserIds.includes(u.uid)).map(u => ({ uid: u.uid, displayName: u.displayName || u.email }));
    if (users.length === 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select at least one user.' });
      return;
    }

    const isDuplicate = (project.groupWorkLogs || []).some(log => {
        if (groupWorkLog && log.id === groupWorkLog.id) return false;
        const isSameDate = log.date === date;
        const existingUids = log.users.map(u => u.uid).sort().join(',');
        const incomingUids = selectedUserIds.sort().join(',');
        return isSameDate && existingUids === incomingUids;
    });

    if (isDuplicate) {
        toast({
            variant: 'destructive',
            title: 'Duplicate Work Log',
            description: `A work log already exists for this team on ${date}.`,
        });
        return;
    }

    setIsSaving(true);
    await new Promise(resolve => setTimeout(resolve, 800));

    const finalLoggedTasks = loggedTasks.filter(lt => lt.taskId).map(lt => ({ 
        taskId: lt.taskId!, 
        workScopeId: lt.workScopeId!, 
        quantityDone: Number(lt.quantityDone) || 0,
        logStatus: lt.logStatus || 'Complete',
        showAgainInList: !!lt.showAgainInList,
        note: lt.hasNote ? lt.note : undefined,
    }) as LoggedTask);

    const updatedProject = { ...project };
    const groupLogId = groupWorkLog?.id || `gwl-${Date.now()}`;

    if (groupWorkLog) {
      updatedProject.workScopes.forEach(ws => {
        ws.tasks.forEach(task => {
          task.workLogs = (task.workLogs || []).filter(wl => wl.groupWorkLogId !== groupWorkLog.id);
        });
      });
    }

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
                description: loggedTask.note || `From group log on ${date}`,
            };

            if (!task.workLogs) task.workLogs = [];
            task.workLogs.push(newWorkLog);
            
            task.loggedHours = task.workLogs.reduce((acc, log) => acc + (Number(log.hours) || 0), 0);
            task.quantityDone = task.workLogs
                .filter(log => log.logStatus === 'Complete')
                .reduce((acc, log) => acc + (Number(log.quantityDone) || 0), 0);

            if (!task.startDate && task.workLogs.length > 0) {
                task.startDate = date;
            }
            if (task.quantity != null && task.quantityDone >= task.quantity) {
                task.status = 'Done';
            } else if (task.quantityDone > 0 && task.status === 'To-do') {
                task.status = 'In Progress';
            } else if (task.workLogs.length > 0 && task.status === 'To-do') {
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
    setIsSaving(false);
    
    if (isEmbedded) {
        toast({ title: 'Success', description: `Work logged for ${project.name}`});
    } else {
        router.push(`/projects/${project.id}`);
    }
  };

  const formFields = (
    <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="date">Date</Label>
            <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} disabled={isGlobalDisabled} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="timeIn">Time In</Label>
            <Input id="timeIn" type="time" value={timeIn} onChange={e => setTimeIn(e.target.value)} disabled={isGlobalDisabled} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="timeOut">Time Out</Label>
            <Input id="timeOut" type="time" value={timeOut} onChange={e => setTimeOut(e.target.value)} disabled={isGlobalDisabled} />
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
                    <Button variant="outline" className="w-full justify-between" disabled={isGlobalDisabled}>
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
                                            if (isGlobalDisabled) return;
                                            return checked
                                                ? setSelectedUserIds([...selectedUserIds, user.uid])
                                                : setSelectedUserIds(selectedUserIds.filter(id => id !== user.uid));
                                        }}
                                        disabled={isGlobalDisabled}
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
            
            <div className="hidden lg:flex items-center gap-2 px-4 py-2 text-sm font-black uppercase tracking-widest text-primary border-b mb-[-8px]">
                <div className="flex-1">Scope</div>
                <div className="flex-1">Task</div>
                <div className="w-20 px-2 text-center">Total</div>
                <div className="w-20 px-2 text-center">Remain</div>
                <div className="w-20 px-2 text-center">Qty Done</div>
                <div className="w-32 px-2 text-center">Log Status</div>
                <div className="w-20 px-2 text-center">Repeat</div>
                <div className="w-20 px-2 text-center">Add Note</div>
                <div className="w-10"></div>
            </div>

            {loggedTasks.map((loggedTask) => {
                const isRowOriginal = !!loggedTask.isOriginal;
                const isRowDisabled = isRowOriginal && !isSystemManager;
                const canDeleteThisRow = !isRowOriginal || isSystemManager;

                const selectedTask = allProjectTasks.find(t => t.id === loggedTask.taskId);
                const otherEntriesInFormTotal = loggedTasks
                    .filter(t => t.localId !== loggedTask.localId && t.taskId === loggedTask.taskId && t.logStatus === 'Complete')
                    .reduce((sum, t) => sum + (Number(t.quantityDone) || 0), 0);

                const remainingQty = selectedTask?.quantity != null && selectedTask?.quantityDone != null
                    ? selectedTask.quantity - selectedTask.quantityDone - otherEntriesInFormTotal
                    : (selectedTask?.quantity || 0) - otherEntriesInFormTotal;

                const otherSelectedTaskIds = new Set(
                    loggedTasks
                        .filter(lt => lt.localId !== loggedTask.localId)
                        .filter(lt => !lt.showAgainInList) // Do not filter out if Repeat is allowed
                        .map(lt => lt.taskId)
                        .filter(Boolean)
                );

                const availableTasksForScope = (project.workScopes.find(ws => ws.id === loggedTask.workScopeId)?.tasks || [])
                    .filter(task => !otherSelectedTaskIds.has(task.id) && task.status !== 'Done');

                return (
                    <div key={loggedTask.localId} className={cn("flex flex-col gap-2 p-4 lg:p-2 border rounded-lg", isRowDisabled ? "bg-muted opacity-80" : "bg-muted/50")}>
                        <div className="flex flex-col lg:flex-row lg:items-center gap-2">
                            <div className="grid gap-1.5 flex-1 relative">
                                <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Scope</Label>
                                <Select
                                    value={loggedTask.workScopeId}
                                    onValueChange={value => handleLoggedTaskChange(loggedTask.localId, 'workScopeId', value)}
                                    disabled={isRowDisabled}
                                >
                                    <SelectTrigger className="h-9">
                                        <SelectValue placeholder="Scope" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {project.workScopes.map(ws => (
                                            <SelectItem key={ws.id} value={ws.id}>{ws.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {isRowDisabled && <Lock className="absolute -left-3 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground hidden lg:block" />}
                            </div>
                            <div className="grid gap-1.5 flex-1">
                                <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Task</Label>
                                <Select
                                    value={loggedTask.taskId}
                                    onValueChange={value => handleLoggedTaskChange(loggedTask.localId, 'taskId', value)}
                                    disabled={!loggedTask.workScopeId || isRowDisabled}
                                >
                                    <SelectTrigger className="h-9">
                                        <SelectValue placeholder="Task" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {availableTasksForScope.map(task => (
                                        <SelectItem key={task.id} value={task.id}>{task.name}</SelectItem>
                                        ))}
                                        {loggedTask.taskId && !availableTasksForScope.find(t => t.id === loggedTask.taskId) && (
                                            <SelectItem key={loggedTask.taskId} value={loggedTask.taskId}>
                                                {allProjectTasks.find(t => t.id === loggedTask.taskId)?.name || 'Selected Task'}
                                            </SelectItem>
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>
                            
                            <div className="grid grid-cols-3 lg:contents gap-2">
                                <div className="grid gap-1.5">
                                    <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground text-center">Total</Label>
                                    <Input value={selectedTask?.quantity ?? ''} disabled className="w-full lg:w-20 text-center h-9 bg-muted/30" />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground text-center">Remain</Label>
                                    <Input value={remainingQty < 0 ? 0 : remainingQty} disabled className="w-full lg:w-20 text-center h-9 font-bold text-primary bg-primary/5" />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground text-center">Qty Done</Label>
                                    <Input
                                        type="number"
                                        placeholder="0"
                                        min="0"
                                        value={loggedTask.quantityDone ?? ''}
                                        onChange={e => handleLoggedTaskChange(loggedTask.localId, 'quantityDone', e.target.value)}
                                        className="w-full lg:w-20 text-center h-9"
                                        disabled={!loggedTask.taskId || isRowDisabled}
                                    />
                                </div>
                            </div>

                            <div className="grid gap-1.5 lg:w-32">
                                <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Log Status</Label>
                                <Select
                                    value={loggedTask.logStatus || 'Complete'}
                                    onValueChange={value => handleLoggedTaskChange(loggedTask.localId, 'logStatus', value)}
                                    disabled={!loggedTask.taskId || isRowDisabled}
                                >
                                    <SelectTrigger className="h-9">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Complete">Complete</SelectItem>
                                        <SelectItem value="Incomplete">Incomplete</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            
                            <div className="flex flex-row lg:flex-col items-center justify-center lg:w-20 gap-2 mt-2 lg:mt-0">
                                <Label htmlFor={`repeat-${loggedTask.localId}`} className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Repeat</Label>
                                <Checkbox 
                                    id={`repeat-${loggedTask.localId}`}
                                    checked={!!loggedTask.showAgainInList}
                                    onCheckedChange={(checked) => handleLoggedTaskChange(loggedTask.localId, 'showAgainInList', !!checked)}
                                    disabled={!loggedTask.taskId || isRowDisabled}
                                />
                                <Label htmlFor={`repeat-${loggedTask.localId}`} className="hidden lg:block text-[8px] font-black uppercase opacity-40">Repeat</Label>
                            </div>

                            <div className="flex flex-row lg:flex-col items-center justify-center lg:w-20 gap-2 mt-2 lg:mt-0">
                                <Label htmlFor={`note-toggle-${loggedTask.localId}`} className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Add Note</Label>
                                <Checkbox 
                                    id={`note-toggle-${loggedTask.localId}`}
                                    checked={!!loggedTask.hasNote}
                                    onCheckedChange={(checked) => handleLoggedTaskChange(loggedTask.localId, 'hasNote', !!checked)}
                                    disabled={!loggedTask.taskId || isRowDisabled}
                                />
                                <Label htmlFor={`note-toggle-${loggedTask.localId}`} className="hidden lg:block text-[8px] font-black uppercase opacity-40">Add Note</Label>
                            </div>

                            <div className="flex justify-end lg:w-10">
                                {canDeleteThisRow && (
                                    <Button variant="ghost" size="icon" onClick={() => handleRemoveLoggedTask(loggedTask.localId)} disabled={loggedTasks.length <= 1} className="h-9 w-9 text-destructive hover:bg-destructive/10">
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                )}
                            </div>
                        </div>

                        {loggedTask.hasNote && (
                            <div className="lg:px-2 animate-in fade-in slide-in-from-top-1 duration-200">
                                <div className="flex items-center gap-2 bg-background/50 p-2 rounded border border-dashed border-primary/20">
                                    <StickyNote className="h-3.5 w-3.5 text-primary shrink-0" />
                                    <Input 
                                        placeholder="Add a specific note for this work entry..."
                                        value={loggedTask.note || ''}
                                        onChange={(e) => handleLoggedTaskChange(loggedTask.localId, 'note', e.target.value)}
                                        className="h-8 text-xs bg-transparent border-none focus-visible:ring-0 px-0"
                                        disabled={isRowDisabled}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                );
            })}
            
            <Button variant="outline" onClick={handleAddLoggedTask} className="w-full h-10 border-dashed hover:border-primary hover:text-primary">
                <PlusCircle className="mr-2 h-4 w-4" />
                Add Another Task Row
            </Button>
        </div>
      </div>
  );

    const canSubmit = !isExistingLog || isSystemManager || hasAddedNewRows;

    if (isEmbedded) {
        return (
            <div className="space-y-6">
                {formFields}
                {canSubmit && (
                    <div className="flex justify-end">
                        <Button onClick={handleSubmit} disabled={isSaving}>
                            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSaving ? 'Saving Progress...' : (groupWorkLog ? 'Save Changes' : 'Save Daily Log')}
                        </Button>
                    </div>
                )}
            </div>
        );
    }
  
    return (
        <div>
            {!isEmbedded && (
                <Button variant="ghost" asChild className="mb-6">
                    <Link href={`/projects/${project.id}`}>
                        <ArrowLeft />
                        Back to Project Overview
                    </Link>
                </Button>
            )}
            <Card className="shadow-md">
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div>
                            <CardTitle className="font-headline text-2xl">{groupWorkLog ? 'Daily Task Log Audit' : 'Daily Task Logging'}</CardTitle>
                            <CardDescription>Consolidated work log for project members and task progress.</CardDescription>
                        </div>
                        {isAuditMode && (
                            <Badge variant="secondary" className="gap-1.5 h-6 uppercase font-black text-[10px] tracking-widest bg-muted border-none">
                                <Lock className="h-3 w-3" /> Audit Mode
                            </Badge>
                        )}
                    </div>
                </CardHeader>
                <CardContent>
                {formFields}
                </CardContent>
                {canSubmit && (
                    <CardFooter className="justify-end border-t pt-6 bg-muted/10">
                        <Button onClick={handleSubmit} size="lg" className="min-w-[120px]" disabled={isSaving}>
                            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSaving ? 'Saving Progress...' : (groupWorkLog ? 'Update Log' : 'Create Log')}
                        </Button>
                    </CardFooter>
                )}
            </Card>
        </div>
    );
}
