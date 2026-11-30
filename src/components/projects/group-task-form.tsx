
'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import type { Project, LoggedTask, UserProfile, GroupWorkLog, WorkLog, Task } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useCollection, useValue, useFirestore, useMemoFirebase } from '@/firebase';
import { useAuth } from '@/firebase/auth/auth-provider';
import { collection } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { PlusCircle, Trash2, ChevronDown, Loader2, StickyNote, Lock, ArrowLeft } from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { formatDurationHHMM, cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface GroupTaskFormProps {
  project: Project;
  groupWorkLog?: GroupWorkLog; // For editing
  initialDate?: string;
  isEmbedded?: boolean;
  initialUserIds?: string[];
  onSave?: (updatedProject: Project) => Promise<void>;
}

type LoggedTaskEntry = Partial<LoggedTask> & { localId: string; isOriginal?: boolean };

export default function GroupTaskForm({ project, groupWorkLog, initialDate, isEmbedded = false, initialUserIds, onSave }: GroupTaskFormProps) {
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
    if (groupWorkLog) {
      const logUsers = Array.isArray(groupWorkLog.users) ? groupWorkLog.users : (typeof groupWorkLog.users === 'string' ? parseSafeArray(groupWorkLog.users) : []);
      return logUsers.map((u: any) => u.uid || u.id).filter(Boolean);
    }
    const currentUid = profile?.uid || (profile as any)?.id;
    const isCurrentAdmin = profile?.role === 'admin' || (profile?.role as string) === 'administrator';
    return (currentUid && !isCurrentAdmin) ? [currentUid] : [];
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

  const { data: allUsers } = useCollection<UserProfile>('users');

  const staffUsers = useMemo(() => (allUsers || []).filter(user => {
    if (user.status === 'inactive') return false;
    const roleLower = (user.role || '').toLowerCase();
    if (roleLower === 'admin' || roleLower === 'administrator') return false;
    return true;
  }), [allUsers]);

  const filteredUsers = useMemo(() => {
    if (!userSearch.trim()) return staffUsers;
    const search = userSearch.toLowerCase();
    return staffUsers.filter(user =>
      (user.displayName || `${user.firstName || ''} ${user.lastName || ''}`).toLowerCase().includes(search) ||
      (user.email || '').toLowerCase().includes(search)
    );
  }, [staffUsers, userSearch]);

function parseSafeArray(val: any): any[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function getSafeWorkScopes(wsData: any): any[] {
  if (!wsData) return [];
  if (Array.isArray(wsData)) return wsData;
  if (typeof wsData === 'string') {
    try {
      const parsed = JSON.parse(wsData);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

  const allProjectTasks = useMemo(() => {
    const rawScopes = getSafeWorkScopes(project?.workScopes);
    return rawScopes.flatMap(ws => {
      const tasks = Array.isArray(ws?.tasks) ? ws.tasks : [];
      return tasks.map((t: any) => ({ ...t, workScopeId: ws?.id }));
    });
  }, [project?.workScopes]);

  const isSystemManager = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);
  const isExistingLog = !!groupWorkLog;
  
  const isGlobalDisabled = isExistingLog && !isSystemManager;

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
    
    if (loggedTasks[taskIndex].isOriginal && !isSystemManager) return;

    setLoggedTasks(currentTasks => {
      const newTasks = [...currentTasks];
      let updatedEntry = { ...newTasks[taskIndex] };

      if (field === 'taskId') {
        updatedEntry = { ...updatedEntry, taskId: value, quantityDone: 0, logStatus: 'Complete', showAgainInList: false, hasNote: false, note: '' };
      } else if (field === 'workScopeId') {
        updatedEntry = { ...updatedEntry, workScopeId: value, taskId: '', quantityDone: 0, logStatus: 'Complete', showAgainInList: false, hasNote: false, note: '' };
      } else {
        let processedValue = value;

        if (field === 'quantityDone') {
          processedValue = Math.max(0, Number(value));
          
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
                setTimeout(() => {
                  toast({
                      variant: 'destructive',
                      title: 'Quantity Exceeded',
                      description: `Total completed quantity cannot exceed the total task quantity.`,
                  });
                }, 0);
                processedValue = Math.max(0, maxAllowed);
            }
          }
        }

        updatedEntry = { ...updatedEntry, [field]: processedValue };

        if (field === 'hasNote' && processedValue === false) {
            updatedEntry.note = '';
        }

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

    if (loggedTasks[taskIndex].isOriginal && !isSystemManager) return;

    if (loggedTasks.length > 1) {
      setLoggedTasks(currentTasks => currentTasks.filter(t => t.localId !== localId));
    }
  };

  const handleSubmit = async () => {
    if (isSaving || !profile) return;

    if (loggedTasks.some(lt => !lt.taskId || !lt.workScopeId || lt.quantityDone == null)) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill all fields for each task.' });
      return;
    }

    const users = (allUsers || [])
      .filter(u => selectedUserIds.includes(u.uid || u.id))
      .map(u => ({ 
        uid: u.uid || u.id, 
        displayName: u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email 
      }));

    if (users.length === 0 && selectedUserIds.length > 0) {
      // Fallback: If user objects aren't found in allUsers list, use selectedUserIds directly
      selectedUserIds.forEach(id => {
        users.push({ uid: id, displayName: profile?.displayName || profile?.email || 'User' });
      });
    }

    if (users.length === 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select at least one staff user.' });
      return;
    }

    const isDuplicate = (project.groupWorkLogs || []).some(log => {
        if (groupWorkLog && log.id === groupWorkLog.id) return false;
        const isSameDate = log.date === date;
        const logUsers = Array.isArray(log.users) ? log.users : (typeof log.users === 'string' ? parseSafeArray(log.users) : []);
        const existingUids = logUsers.map((u: any) => u.uid || u.id).sort().join(',');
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
    

    // Deep clone to avoid mutating context
    const updatedProject: Project = JSON.parse(JSON.stringify(project));
    const groupLogId = groupWorkLog?.id || `gwl-${Date.now()}`;

    // 1. If editing, remove old log entries from all tasks first
    updatedProject.workScopes.forEach(ws => {
      ws.tasks.forEach(task => {
        task.workLogs = (task.workLogs || []).filter(wl => wl.groupWorkLogId !== groupLogId);
      });
    });

    const finalLoggedTasks = loggedTasks.filter(lt => lt.taskId).map(lt => {
        const item: any = { 
            taskId: lt.taskId!, 
            workScopeId: lt.workScopeId!, 
            quantityDone: Number(lt.quantityDone) || 0,
            logStatus: lt.logStatus || 'Complete',
            showAgainInList: !!lt.showAgainInList,
        };
        if (lt.hasNote && lt.note) {
            item.note = lt.note;
        }
        return item;
    });

    // 2. Add new log entries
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
      loggedTasks: finalLoggedTasks,
      createdByUid: profile.uid
    };

    if (groupWorkLog) {
      updatedProject.groupWorkLogs = (updatedProject.groupWorkLogs || []).map(log => log.id === newOrUpdatedLog.id ? newOrUpdatedLog : log);
    } else {
      updatedProject.groupWorkLogs = [...(updatedProject.groupWorkLogs || []), newOrUpdatedLog];
    }
    
    try {
        if (onSave) {
            await onSave(updatedProject);
        } else {
            await updateProject(updatedProject);
        }

        toast({ title: groupWorkLog ? 'Daily Log Updated' : 'Daily Log Created' });
        
        if (!isEmbedded) {
            router.push(`/projects/${project.id}`);
        }
    } catch (error: any) {
        console.error("Save error:", error);
        toast({ 
            variant: 'destructive', 
            title: 'Save Failed', 
            description: error.message || "An unexpected error occurred while saving the log."
        });
    } finally {
        setIsSaving(false);
    }
  };

  const formFields = (
    <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="grid gap-1">
            <Label htmlFor="date" className="text-[11px] font-semibold text-muted-foreground">Date</Label>
            <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} disabled={isGlobalDisabled} className="h-9 rounded-lg bg-background border-border/80 text-xs px-2.5" />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="timeIn" className="text-[11px] font-semibold text-muted-foreground">Time In</Label>
            <Input id="timeIn" type="time" value={timeIn} onChange={e => setTimeIn(e.target.value)} disabled={isGlobalDisabled} className="h-9 rounded-lg bg-background border-border/80 text-xs px-2.5" />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="timeOut" className="text-[11px] font-semibold text-muted-foreground">Time Out</Label>
            <Input id="timeOut" type="time" value={timeOut} onChange={e => setTimeOut(e.target.value)} disabled={isGlobalDisabled} className="h-9 rounded-lg bg-background border-border/80 text-xs px-2.5" />
          </div>
          <div className="grid gap-1">
            <Label className="text-[11px] font-semibold text-muted-foreground">Total Hours</Label>
            <Input value={formatDurationHHMM(hours)} disabled className="h-9 rounded-lg bg-muted/40 border-border/80 font-bold text-xs text-center" />
          </div>
        </div>

        <div className="grid gap-1">
            <Label className="text-[11px] font-semibold text-muted-foreground">Technical Staff</Label>
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="outline" className="h-9 rounded-lg border-border/80 text-xs w-full justify-between font-normal text-muted-foreground hover:bg-background px-3" disabled={isGlobalDisabled}>
                        <span>
                            {selectedUserIds.length > 0
                                ? `${selectedUserIds.length} staff member(s) selected`
                                : 'Select technical staff'}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-2xl" align="start">
                    <div className="p-2">
                        <Input
                            placeholder="Search staff..."
                            value={userSearch}
                            onChange={(e) => setUserSearch(e.target.value)}
                            className="h-9 rounded-xl text-xs"
                        />
                    </div>
                    <ScrollArea className="h-48">
                        <div className="p-2 space-y-2">
                            {filteredUsers.map(user => {
                                const userId = user.uid || user.id;
                                const isChecked = selectedUserIds.includes(userId);
                                return (
                                    <div key={userId} className="flex items-center space-x-2">
                                        <Checkbox
                                            id={`user-${userId}-${project.id}`}
                                            checked={isChecked}
                                            onCheckedChange={(checked) => {
                                                if (isGlobalDisabled) return;
                                                return checked
                                                    ? setSelectedUserIds(prev => Array.from(new Set([...prev, userId])))
                                                    : setSelectedUserIds(prev => prev.filter(id => id !== userId));
                                            }}
                                            disabled={isGlobalDisabled}
                                        />
                                        <Label
                                            htmlFor={`user-${userId}-${project.id}`}
                                            className="font-normal text-xs cursor-pointer"
                                        >
                                            {user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email}
                                        </Label>
                                    </div>
                                );
                            })}
                            {filteredUsers.length === 0 && (
                                <p className="text-xs text-muted-foreground text-center py-4 italic">No technical staff found.</p>
                            )}
                        </div>
                    </ScrollArea>
                </PopoverContent>
            </Popover>
        </div>

        <div className="space-y-3 pt-1">
            <Label className="text-xs font-bold text-foreground uppercase tracking-wider">Tasks</Label>
            
            <div className="hidden lg:flex items-center gap-2 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-500 border-b border-border/40 mb-[-4px]">
                <div className="flex-1">SCOPE</div>
                <div className="flex-1">TASK</div>
                <div className="w-16 text-center">TOTAL</div>
                <div className="w-16 text-center">REMAIN</div>
                <div className="w-16 text-center">QTY DONE</div>
                <div className="w-28 text-center">LOG STATUS</div>
                <div className="w-16 text-center">REPEAT</div>
                <div className="w-16 text-center">ADD NOTE</div>
                <div className="w-8"></div>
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
                        .filter(lt => !lt.showAgainInList) 
                        .map(lt => lt.taskId)
                        .filter(Boolean)
                );

                const availableTasksForScope = (project.workScopes.find(ws => ws.id === loggedTask.workScopeId)?.tasks || [])
                    .filter(task => !otherSelectedTaskIds.has(task.id) && task.status !== 'Done');

                return (
                    <div key={loggedTask.localId} className={cn("flex flex-col gap-1.5 p-2 lg:p-1.5 border border-border/70 rounded-xl transition-colors", isRowDisabled ? "bg-muted opacity-80" : "bg-card hover:border-primary/40")}>
                        <div className="flex flex-col lg:flex-row lg:items-center gap-2">
                            <div className="grid gap-1 flex-1 relative">
                                <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Scope</Label>
                                <Select
                                    value={loggedTask.workScopeId}
                                    onValueChange={value => handleLoggedTaskChange(loggedTask.localId, 'workScopeId', value)}
                                    disabled={isRowDisabled}
                                >
                                    <SelectTrigger className="h-8 rounded-lg bg-background border-border/80 text-xs px-2.5">
                                        <SelectValue placeholder="Scope" />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl">
                                        {project.workScopes.map(ws => (
                                            <SelectItem key={ws.id} value={ws.id} className="text-xs">{ws.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {isRowDisabled && <Lock className="absolute -left-3 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground hidden lg:block" />}
                            </div>
                            <div className="grid gap-1 flex-1">
                                <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Task</Label>
                                <Select
                                    value={loggedTask.taskId}
                                    onValueChange={value => handleLoggedTaskChange(loggedTask.localId, 'taskId', value)}
                                    disabled={!loggedTask.workScopeId || isRowDisabled}
                                >
                                    <SelectTrigger className="h-8 rounded-lg bg-background border-border/80 text-xs px-2.5">
                                        <SelectValue placeholder="Task" />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl">
                                        {availableTasksForScope.map(task => (
                                        <SelectItem key={task.id} value={task.id} className="text-xs">{task.name}</SelectItem>
                                        ))}
                                        {loggedTask.taskId && !availableTasksForScope.find(t => t.id === loggedTask.taskId) && (
                                            <SelectItem key={loggedTask.taskId} value={loggedTask.taskId} className="text-xs">
                                                {allProjectTasks.find(t => t.id === loggedTask.taskId)?.name || 'Selected Task'}
                                            </SelectItem>
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>
                            
                            <div className="grid grid-cols-3 lg:contents gap-2">
                                <div className="grid gap-1">
                                    <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground text-center">Total</Label>
                                    <Input value={selectedTask?.quantity ?? ''} disabled className="w-full lg:w-16 text-center h-8 rounded-lg bg-muted/40 text-xs font-semibold px-1" />
                                </div>

                                <div className="grid gap-1">
                                    <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground text-center">Remain</Label>
                                    <Input value={remainingQty < 0 ? 0 : remainingQty} disabled className="w-full lg:w-16 text-center h-8 rounded-lg font-bold text-primary bg-primary/5 text-xs px-1" />
                                </div>

                                <div className="grid gap-1">
                                    <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground text-center">Qty Done</Label>
                                    <Input
                                        type="number"
                                        placeholder="0"
                                        min="0"
                                        value={loggedTask.quantityDone ?? ''}
                                        onChange={e => handleLoggedTaskChange(loggedTask.localId, 'quantityDone', e.target.value)}
                                        className="w-full lg:w-16 text-center h-8 rounded-lg bg-background border-border/80 text-xs font-bold px-1"
                                        disabled={!loggedTask.taskId || isRowDisabled}
                                    />
                                </div>
                            </div>

                            <div className="grid gap-1 lg:w-28">
                                <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Log Status</Label>
                                <Select
                                    value={loggedTask.logStatus || 'Complete'}
                                    onValueChange={value => handleLoggedTaskChange(loggedTask.localId, 'logStatus', value)}
                                    disabled={!loggedTask.taskId || isRowDisabled}
                                >
                                    <SelectTrigger className="h-8 rounded-lg bg-background border-border/80 text-xs px-2">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl">
                                        <SelectItem value="Complete" className="text-xs">Complete</SelectItem>
                                        <SelectItem value="Incomplete" className="text-xs">Incomplete</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            
                            <div className="flex flex-row lg:flex-col items-center justify-center lg:w-16 gap-0.5 mt-1 lg:mt-0">
                                <Label htmlFor={`repeat-${loggedTask.localId}`} className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Repeat</Label>
                                <Checkbox 
                                    id={`repeat-${loggedTask.localId}`}
                                    checked={!!loggedTask.showAgainInList}
                                    onCheckedChange={(checked) => handleLoggedTaskChange(loggedTask.localId, 'showAgainInList', !!checked)}
                                    disabled={!loggedTask.taskId || isRowDisabled}
                                />
                                <Label htmlFor={`repeat-${loggedTask.localId}`} className="hidden lg:block text-[8px] font-extrabold uppercase tracking-wider text-muted-foreground/70">REPEAT</Label>
                            </div>

                            <div className="flex flex-row lg:flex-col items-center justify-center lg:w-16 gap-0.5 mt-1 lg:mt-0">
                                <Label htmlFor={`note-toggle-${loggedTask.localId}`} className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Add Note</Label>
                                <Checkbox 
                                    id={`note-toggle-${loggedTask.localId}`}
                                    checked={!!loggedTask.hasNote}
                                    onCheckedChange={(checked) => handleLoggedTaskChange(loggedTask.localId, 'hasNote', !!checked)}
                                    disabled={!loggedTask.taskId || isRowDisabled}
                                />
                                <Label htmlFor={`note-toggle-${loggedTask.localId}`} className="hidden lg:block text-[8px] font-extrabold uppercase tracking-wider text-muted-foreground/70">ADD NOTE</Label>
                            </div>

                            <div className="flex justify-end lg:w-8">
                                {canDeleteThisRow && (
                                    <Button variant="ghost" size="icon" onClick={() => handleRemoveLoggedTask(loggedTask.localId)} disabled={loggedTasks.length <= 1} className="h-8 w-8 text-destructive hover:bg-destructive/10 rounded-lg">
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                )}
                            </div>
                        </div>

                        {loggedTask.hasNote && (
                            <div className="lg:px-1 animate-in fade-in slide-in-from-top-1 duration-200">
                                <div className="flex items-center gap-2 bg-background/60 p-2 rounded-lg border border-dashed border-primary/30">
                                    <StickyNote className="h-3.5 w-3.5 text-primary shrink-0" />
                                    <Input 
                                        placeholder="Add a specific note for this work entry..."
                                        value={loggedTask.note || ''}
                                        onChange={(e) => handleLoggedTaskChange(loggedTask.localId, 'note', e.target.value)}
                                        className="h-7 text-xs bg-transparent border-none focus-visible:ring-0 px-0"
                                        disabled={isRowDisabled}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                );
            })}
            
            <Button 
              variant="outline" 
              onClick={handleAddLoggedTask} 
              className="w-full h-9 rounded-lg border border-dashed border-emerald-600/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 text-xs font-bold gap-1.5 flex items-center justify-center transition-colors"
            >
                <PlusCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-500" />
                Add Another Task Row
            </Button>
        </div>
    </div>
  );

    const canSubmit = !isExistingLog || isSystemManager || (loggedTasks.some(lt => !lt.isOriginal));

    if (isEmbedded) {
        return (
            <div className="space-y-6">
                {formFields}
                {canSubmit && (
                    <div className="flex justify-end">
                        <Button 
                          onClick={handleSubmit} 
                          disabled={isSaving}
                          className="rounded-xl px-6 h-10 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md shadow-emerald-500/20 transition-all"
                        >
                            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSaving ? 'Saving Progress...' : (groupWorkLog ? 'Update Log' : 'Create Log')}
                        </Button>
                    </div>
                )}
            </div>
        );
    }
  
    return (
        <div className="max-w-7xl mx-auto space-y-4 p-3 sm:p-4">
            <div className="flex items-center justify-between">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => router.back()} 
                  className="rounded-lg text-xs font-semibold gap-1 hover:bg-muted h-7 px-2 text-foreground"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Dashboard
                </Button>
            </div>

            <div className="bg-card rounded-xl p-3.5 sm:p-4 border border-border/60 shadow-xs space-y-4">
                {formFields}

                {canSubmit && (
                    <div className="flex justify-end pt-3 border-t border-border/40">
                        <Button 
                          onClick={handleSubmit} 
                          disabled={isSaving}
                          className="rounded-lg px-6 h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all hover:scale-[1.01] active:scale-[0.99]"
                        >
                            {isSaving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                            {isSaving ? 'Saving Progress...' : (groupWorkLog ? 'Update Log' : 'Create Log')}
                        </Button>
                    </div>
                )}
            </div>
        </div>
    );
}
