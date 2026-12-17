
'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import type { Project, LoggedTask, UserProfile, GroupWorkLog, WorkLog, Task } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useAuth } from '@/firebase/auth/auth-provider';
import { collection } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { PlusCircle, Trash2, ChevronDown, Loader2, StickyNote, Lock, ArrowLeft, CheckSquare, Sparkles, Check, X, ListChecks, Folder, FolderPlus, Send, Clock } from 'lucide-react';
import { Popover, PopoverTrigger } from '@/components/ui/popover';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Checkbox } from '@/components/ui/checkbox';
import { formatDurationHHMM, cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface GroupTaskFormProps {
  project: Project;
  groupWorkLog?: GroupWorkLog; // For editing
  initialDate?: string;
  isEmbedded?: boolean;
  initialUserIds?: string[];
  onSave?: (updatedProject: Project) => Promise<void>;
  onCancel?: () => void;
}

type LoggedTaskEntry = Partial<LoggedTask> & { localId: string; isOriginal?: boolean };

export default function GroupTaskForm({ project, groupWorkLog, initialDate, isEmbedded = false, initialUserIds, onSave, onCancel }: GroupTaskFormProps) {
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
  const [quickPickScopeId, setQuickPickScopeId] = useState<string>('');
  const [quickPickSearch, setQuickPickSearch] = useState('');
  const [quickPickTaskIds, setQuickPickTaskIds] = useState<string[]>([]);
  const [openAddScopePopover, setOpenAddScopePopover] = useState(false);

  const { data: allUsers } = useCollection<UserProfile>('users');

  const staffUsers = useMemo(() => {
    return (allUsers || []).filter(user => {
      if (user.status === 'inactive' || user.status === 'disabled') return false;
      const normalizedRole = (user.role || '').toLowerCase().replace(/[-_]+/g, ' ').trim();
      return normalizedRole === 'project staff';
    });
  }, [allUsers]);

  const filteredUsers = useMemo(() => {
    const search = userSearch.trim().toLowerCase();
    if (!search) return staffUsers;
    return staffUsers.filter(user => {
      const displayName = (user.displayName || '').toLowerCase();
      const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim().toLowerCase();
      const email = (user.email || '').toLowerCase();
      return displayName.includes(search) || fullName.includes(search) || email.includes(search);
    });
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

  const safeWorkScopes = useMemo(() => getSafeWorkScopes(project?.workScopes), [project?.workScopes]);

  const allProjectTasks = useMemo(() => {
    return safeWorkScopes.flatMap(ws => {
      const tasks = Array.isArray(ws?.tasks) ? ws.tasks : [];
      return tasks.map((t: any) => ({ ...t, workScopeId: ws?.id }));
    });
  }, [safeWorkScopes]);

  const getTaskRemainingQty = (task: any, excludeLocalId?: string, taskList: LoggedTaskEntry[] = loggedTasks) => {
    if (!task) return 0;
    const otherInForm = taskList
      .filter(t => t.localId !== excludeLocalId && t.taskId === task.id && t.logStatus === 'Complete')
      .reduce((sum, t) => sum + (Number(t.quantityDone) || 0), 0);
    const doneOutside = (task.workLogs || [])
      .filter((wl: any) => wl.groupWorkLogId !== groupWorkLog?.id && wl.logStatus === 'Complete')
      .reduce((acc: number, log: any) => acc + (log.quantityDone || 0), 0);
    return Math.max(0, (task.quantity || 0) - doneOutside - otherInForm);
  };

  const scopeSummaries = useMemo(() => {
    const selectedIds = new Set(
      loggedTasks.filter(lt => !lt.showAgainInList && lt.taskId).map(lt => lt.taskId)
    );
    return safeWorkScopes.map(ws => {
      const tasks = Array.isArray(ws?.tasks) ? ws.tasks : [];
      const openTasks = tasks.filter((t: any) => t.status !== 'Done' && !selectedIds.has(t.id));
      return {
        id: ws.id,
        name: ws.name,
        openCount: openTasks.length,
        openTasks,
      };
    });
  }, [safeWorkScopes, loggedTasks]);

  const quickPickScope = useMemo(
    () => (quickPickScopeId === 'ALL' ? null : scopeSummaries.find(s => s.id === quickPickScopeId) || null),
    [scopeSummaries, quickPickScopeId]
  );

  const allOpenTasksWithScope = useMemo(() => {
    return scopeSummaries.flatMap(s =>
      s.openTasks.map((t: any) => ({ ...t, workScopeId: s.id, workScopeName: s.name }))
    );
  }, [scopeSummaries]);

  const filteredQuickPickTasks = useMemo(() => {
    if (!quickPickScopeId) return [];
    const base =
      quickPickScopeId === 'ALL'
        ? allOpenTasksWithScope
        : (quickPickScope?.openTasks || []).map((t: any) => ({
            ...t,
            workScopeId: quickPickScope!.id,
            workScopeName: quickPickScope!.name,
          }));
    const q = quickPickSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t: any) =>
        String(t.name || '').toLowerCase().includes(q) ||
        String(t.workScopeName || '').toLowerCase().includes(q)
    );
  }, [quickPickScopeId, quickPickScope, allOpenTasksWithScope, quickPickSearch]);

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
        const pickedTask = allProjectTasks.find(t => t.id === value);
        const autoQty = pickedTask ? getTaskRemainingQty(pickedTask, localId, newTasks) : 0;
        const autoScopeId = pickedTask?.workScopeId || updatedEntry.workScopeId || '';
        updatedEntry = { ...updatedEntry, workScopeId: autoScopeId, taskId: value, quantityDone: autoQty, logStatus: 'Complete', showAgainInList: false, hasNote: false, note: '' };
      } else if (field === 'workScopeId') {
        updatedEntry = { ...updatedEntry, workScopeId: value, taskId: '', quantityDone: 0, logStatus: 'Complete', showAgainInList: false, hasNote: false, note: '' };
      } else {
        let processedValue = value;

        if (field === 'quantityDone') {
          if (value === '' || value === null || value === undefined) {
            processedValue = 0;
          } else {
            processedValue = Math.max(0, Number(value) || 0);
          }
          
          const selectedTask = allProjectTasks.find(t => t.id === updatedEntry.taskId);
          if (selectedTask && selectedTask.quantity != null && updatedEntry.logStatus === 'Complete') {
            const otherEntriesInFormTotal = newTasks
                .filter(t => t.localId !== localId && t.taskId === selectedTask.id && t.logStatus === 'Complete')
                .reduce((sum, t) => sum + (Number(t.quantityDone) || 0), 0);

            const quantityDoneOutsideThisLog = (selectedTask.workLogs || [])
                .filter((wl: any) => wl.groupWorkLogId !== groupWorkLog?.id && wl.logStatus === 'Complete')
                .reduce((acc: number, log: any) => acc + (log.quantityDone || 0), 0);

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
                    .filter((wl: any) => wl.groupWorkLogId !== groupWorkLog?.id && wl.logStatus === 'Complete')
                    .reduce((acc: number, log: any) => acc + (Number(log.quantityDone) || 0), 0);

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

  const groupedTaskSections = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, LoggedTaskEntry[]>();
    for (const row of loggedTasks) {
      const key = row.workScopeId || '__unassigned__';
      if (!map.has(key)) {
        order.push(key);
        map.set(key, []);
      }
      map.get(key)!.push(row);
    }
    return order.map(key => {
      const scopeId = key === '__unassigned__' ? '' : key;
      const scopeObj = scopeId ? safeWorkScopes.find(ws => ws.id === scopeId) : null;
      return {
        key,
        scopeId,
        scopeName: scopeObj?.name || 'Select Scope',
        rows: map.get(key) || [],
      };
    });
  }, [loggedTasks, safeWorkScopes]);

  const activeScopeIds = useMemo(
    () => new Set(loggedTasks.map(t => t.workScopeId).filter(Boolean) as string[]),
    [loggedTasks]
  );

  const handleAddTaskToScope = (scopeId: string) => {
    setLoggedTasks(currentTasks => [
      ...currentTasks,
      {
        taskId: '',
        workScopeId: scopeId,
        quantityDone: 0,
        localId: `lt-${Date.now()}-${Math.random()}`,
        isOriginal: false,
        logStatus: 'Complete',
        showAgainInList: false,
        hasNote: false,
        note: '',
      },
    ]);
  };

  const handleAddScopeGroup = (scopeId: string) => {
    setLoggedTasks(currentTasks => {
      const cleaned = currentTasks.filter(t => t.taskId || t.workScopeId || t.isOriginal);
      return [
        ...cleaned,
        {
          taskId: '',
          workScopeId: scopeId,
          quantityDone: 0,
          localId: `lt-${Date.now()}-${Math.random()}`,
          isOriginal: false,
          logStatus: 'Complete',
          showAgainInList: false,
          hasNote: false,
          note: '',
        },
      ];
    });
    setOpenAddScopePopover(false);
  };

  const handleChangeScopeGroup = (oldScopeId: string, newScopeId: string) => {
    setLoggedTasks(currentTasks =>
      currentTasks.map(row => {
        if ((row.workScopeId || '') !== oldScopeId) return row;
        if (row.isOriginal && !isSystemManager) return row;
        return {
          ...row,
          workScopeId: newScopeId,
          taskId: '',
          quantityDone: 0,
          logStatus: 'Complete',
          showAgainInList: false,
          hasNote: false,
          note: '',
        };
      })
    );
  };

  const handleRemoveScopeGroup = (scopeId: string) => {
    setLoggedTasks(currentTasks => {
      const remaining = currentTasks.filter(row => {
        if ((row.workScopeId || '') !== scopeId) return true;
        return Boolean(row.isOriginal && !isSystemManager);
      });
      if (remaining.length === 0) {
        return [
          {
            taskId: '',
            workScopeId: '',
            quantityDone: 0,
            localId: `lt-${Date.now()}-${Math.random()}`,
            isOriginal: false,
            logStatus: 'Complete',
            showAgainInList: false,
            hasNote: false,
            note: '',
          },
        ];
      }
      return remaining;
    });
  };

  const handleAddLoggedTask = () => {
    setLoggedTasks(currentTasks => {
      const lastScopeId = [...currentTasks].reverse().find(t => t.workScopeId)?.workScopeId || '';
      return [
        ...currentTasks,
        { taskId: '', workScopeId: lastScopeId, quantityDone: 0, localId: `lt-${Date.now()}-${Math.random()}`, isOriginal: false, logStatus: 'Complete', showAgainInList: false, hasNote: false, note: '' }
      ];
    });
  };

  const handleBulkAddTasksFromScope = (scopeId: string, taskIdsToAdd: string[]) => {
    if (taskIdsToAdd.length === 0) return;

    setLoggedTasks(currentTasks => {
      // Remove empty placeholder rows before appending bulk-selected tasks
      const cleaned = currentTasks.filter(t => t.taskId || t.isOriginal);
      const next = [...cleaned];
      taskIdsToAdd.forEach((tid, idx) => {
        const taskObj = allProjectTasks.find(t => t.id === tid);
        if (!taskObj) return;
        const resolvedScopeId = scopeId === 'ALL' ? taskObj.workScopeId : scopeId;
        const remain = getTaskRemainingQty(taskObj, undefined, next);
        next.push({
          taskId: tid,
          workScopeId: resolvedScopeId,
          quantityDone: remain,
          localId: `lt-${Date.now()}-${idx}-${Math.random()}`,
          isOriginal: false,
          logStatus: 'Complete',
          showAgainInList: false,
          hasNote: false,
          note: '',
        });
      });
      return next.length > 0 ? next : currentTasks;
    });

    // Keep the Quick Pick panel open so the user doesn't have to re-select a scope
    setQuickPickTaskIds([]);
    setQuickPickSearch('');
  };

  const handleFillAllRemaining = () => {
    setLoggedTasks(currentTasks => {
      const next = [...currentTasks];
      for (let i = 0; i < next.length; i++) {
        const row = next[i];
        if (!row.taskId || (row.isOriginal && !isSystemManager)) continue;
        const taskObj = allProjectTasks.find(t => t.id === row.taskId);
        if (!taskObj) continue;
        const remain = getTaskRemainingQty(taskObj, row.localId, next);
        next[i] = { ...row, quantityDone: remain, logStatus: 'Complete' };
      }
      return next;
    });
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
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="grid gap-1">
              <Label htmlFor="date" className="text-[11px] font-semibold text-[#2e5b3e]">Date</Label>
              <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} disabled={isGlobalDisabled} className="h-10 rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus-visible:ring-[#2e5b3e] text-xs font-medium px-3" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="timeIn" className="text-[11px] font-semibold text-[#2e5b3e]">Time In</Label>
              <Input id="timeIn" type="time" value={timeIn} onChange={e => setTimeIn(e.target.value)} disabled={isGlobalDisabled} className="h-10 rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus-visible:ring-[#2e5b3e] text-xs font-medium px-3" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="timeOut" className="text-[11px] font-semibold text-[#2e5b3e]">Time Out</Label>
              <Input id="timeOut" type="time" value={timeOut} onChange={e => setTimeOut(e.target.value)} disabled={isGlobalDisabled} className="h-10 rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus-visible:ring-[#2e5b3e] text-xs font-medium px-3" />
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#edf6f0] text-[#1d442d] text-xs font-semibold">
            <Clock className="h-3.5 w-3.5 text-[#2e5b3e]" />
            Duration: {formatDurationHHMM(hours)} hrs
          </div>
        </div>

        <div className="grid gap-1.5">
            <Label className="text-[11px] font-semibold text-muted-foreground">Technical Staff</Label>
            <Popover onOpenChange={(open) => { if (!open) setUserSearch(''); }}>
                <PopoverTrigger asChild>
                    <Button variant="outline" className="min-h-9 h-auto py-1.5 rounded-lg border-border/80 text-xs w-full justify-between font-normal text-muted-foreground hover:bg-background px-3" disabled={isGlobalDisabled}>
                        <div className="flex flex-wrap items-center gap-1.5 text-left">
                            {selectedUserIds.length > 0 ? (
                                selectedUserIds.map(uid => {
                                    const u = (allUsers || []).find(user => (user.uid || user.id) === uid);
                                    const label = u ? (u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email) : uid;
                                    return (
                                        <Badge key={uid} variant="secondary" className="text-[11px] font-semibold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80 px-2 py-0.5 rounded-md flex items-center gap-1">
                                            {label}
                                            {!isGlobalDisabled && (
                                                <span
                                                    role="button"
                                                    tabIndex={0}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setSelectedUserIds(prev => prev.filter(id => id !== uid));
                                                    }}
                                                    className="hover:text-rose-600 ml-0.5"
                                                >
                                                    <X className="h-3 w-3" />
                                                </span>
                                            )}
                                        </Badge>
                                    );
                                })
                            ) : (
                                <span>Select technical staff</span>
                            )}
                        </div>
                        <ChevronDown className="h-3.5 w-3.5 opacity-50 shrink-0 ml-2" />
                    </Button>
                </PopoverTrigger>
                <PopoverPrimitive.Content
                    align="start"
                    sideOffset={4}
                    className="z-50 w-[var(--radix-popover-trigger-width)] p-0 rounded-2xl border bg-popover text-popover-foreground shadow-lg outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
                >
                    <div className="p-2 border-b border-gray-100">
                        <Input
                            placeholder="Search project staff..."
                            value={userSearch}
                            onChange={(e) => setUserSearch(e.target.value)}
                            onKeyDown={(e) => e.stopPropagation()}
                            className="h-9 rounded-xl text-xs bg-[#f8fbf9] border-emerald-200/80 focus-visible:ring-[#2e5b3e]"
                        />
                    </div>
                    <div
                        className="max-h-56 overflow-y-auto overscroll-contain p-1.5 space-y-0.5"
                        onWheel={(e) => e.stopPropagation()}
                        onTouchMove={(e) => e.stopPropagation()}
                    >
                        {filteredUsers.map(user => {
                            const userId = user.uid || (user as any).id;
                            const isChecked = selectedUserIds.includes(userId);
                            const inputId = `user-${userId}-${project.id}`;
                            return (
                                <label
                                    key={userId}
                                    htmlFor={inputId}
                                    className={cn(
                                        "flex items-center gap-2.5 px-2.5 py-2 rounded-lg border border-transparent cursor-pointer select-none transition-colors hover:bg-emerald-100 hover:border-emerald-300/80 hover:text-[#1d442d]",
                                        isChecked && "bg-emerald-50 border-emerald-200/80 text-[#1d442d] font-semibold"
                                    )}
                                >
                                    <Checkbox
                                        id={inputId}
                                        checked={isChecked}
                                        onCheckedChange={(checked) => {
                                            if (isGlobalDisabled) return;
                                            return checked
                                                ? setSelectedUserIds(prev => Array.from(new Set([...prev, userId])))
                                                : setSelectedUserIds(prev => prev.filter(id => id !== userId));
                                        }}
                                        disabled={isGlobalDisabled}
                                    />
                                    <span className="text-xs flex-1 truncate">
                                        {user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email}
                                    </span>
                                </label>
                            );
                        })}
                        {filteredUsers.length === 0 && (
                            <p className="text-xs text-muted-foreground text-center py-4 italic">
                                {staffUsers.length === 0
                                    ? 'No project staff users found.'
                                    : 'No matching project staff found.'}
                            </p>
                        )}
                    </div>
                </PopoverPrimitive.Content>
            </Popover>
        </div>

        <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <Label className="text-xs font-bold text-foreground uppercase tracking-wider">Tasks</Label>
                    <Badge variant="outline" className="text-[10px] font-bold bg-emerald-50/70 text-[#2e5b3e] border-emerald-200/80">
                        {loggedTasks.filter(t => t.taskId).length} added
                    </Badge>
                </div>
                {loggedTasks.some(t => t.taskId) && !isGlobalDisabled && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleFillAllRemaining}
                        className="h-7 px-2.5 text-[11px] font-semibold rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 gap-1"
                    >
                        <Sparkles className="h-3 w-3 text-[#52ab76]" />
                        Fill All Remaining Qty
                    </Button>
                )}
            </div>

            {/* Fast Multi-Select Scope Bar */}
            {!isGlobalDisabled && scopeSummaries.some(s => s.openCount > 0) && (
                <div className="rounded-xl border border-emerald-200/70 bg-[#f6fbf8] p-2.5 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-1 mr-1">
                            <ListChecks className="h-3.5 w-3.5 text-[#52ab76]" />
                            Quick Pick:
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                setQuickPickScopeId(quickPickScopeId === 'ALL' ? '' : 'ALL');
                                setQuickPickTaskIds([]);
                                setQuickPickSearch('');
                            }}
                            className={cn(
                                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all",
                                quickPickScopeId === 'ALL'
                                    ? "bg-[#2e5b3e] text-white border-[#2e5b3e] shadow-xs"
                                    : "bg-white text-gray-700 border-gray-200 hover:bg-emerald-50 hover:border-emerald-400 hover:text-[#1d442d]"
                            )}
                        >
                            <span>All Scopes</span>
                            <span className={cn("text-[10px] px-1.5 py-0.2 rounded-full", quickPickScopeId === 'ALL' ? "bg-white/20 text-white" : "bg-emerald-50 text-[#2e5b3e]")}>
                                {allOpenTasksWithScope.length}
                            </span>
                        </button>
                        {scopeSummaries.filter(s => s.openCount > 0).map(scope => {
                            const active = quickPickScopeId === scope.id;
                            return (
                                <button
                                    key={scope.id}
                                    type="button"
                                    onClick={() => {
                                        if (active) {
                                            setQuickPickScopeId('');
                                            setQuickPickTaskIds([]);
                                            setQuickPickSearch('');
                                        } else {
                                            setQuickPickScopeId(scope.id);
                                            setQuickPickTaskIds([]);
                                            setQuickPickSearch('');
                                        }
                                    }}
                                    className={cn(
                                        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all",
                                        active
                                            ? "bg-[#2e5b3e] text-white border-[#2e5b3e] shadow-xs"
                                            : "bg-white text-gray-700 border-gray-200 hover:bg-emerald-50 hover:border-emerald-400 hover:text-[#1d442d]"
                                    )}
                                >
                                    <span>{scope.name}</span>
                                    <span className={cn("text-[10px] px-1.5 py-0.2 rounded-full", active ? "bg-white/20 text-white" : "bg-emerald-50 text-[#2e5b3e]")}>
                                        {scope.openCount}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {(quickPickScope || quickPickScopeId === 'ALL') && filteredQuickPickTasks.length >= 0 && (
                        <div className="rounded-xl bg-white border border-emerald-100 p-2.5 space-y-2 shadow-2xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <Input
                                    placeholder={quickPickScope ? `Search ${quickPickScope.name} tasks...` : 'Search tasks across all scopes...'}
                                    value={quickPickSearch}
                                    onChange={(e) => setQuickPickSearch(e.target.value)}
                                    className="h-7 text-xs rounded-lg max-w-xs"
                                />
                                <div className="flex items-center gap-1.5">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            const allIds: string[] = filteredQuickPickTasks.map((t: any) => String(t.id));
                                            const allChecked = allIds.length > 0 && allIds.every((id: string) => quickPickTaskIds.includes(id));
                                            setQuickPickTaskIds(allChecked ? [] : allIds);
                                        }}
                                        className="h-7 px-2.5 text-[11px] font-semibold rounded-lg"
                                    >
                                        <CheckSquare className="h-3 w-3 mr-1 text-[#52ab76]" />
                                        {filteredQuickPickTasks.length > 0 && filteredQuickPickTasks.every((t: any) => quickPickTaskIds.includes(t.id))
                                            ? 'Unselect All'
                                            : `Select All (${filteredQuickPickTasks.length})`}
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={quickPickTaskIds.length === 0}
                                        onClick={() => handleBulkAddTasksFromScope(quickPickScopeId || 'ALL', quickPickTaskIds)}
                                        className="h-7 px-3 text-[11px] font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white"
                                    >
                                        <Check className="h-3 w-3 mr-1" />
                                        Add Selected ({quickPickTaskIds.length})
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setQuickPickScopeId('');
                                            setQuickPickTaskIds([]);
                                        }}
                                        className="h-7 w-7 p-0 text-gray-400 hover:text-gray-600"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto pr-1">
                                {filteredQuickPickTasks.map((task: any) => {
                                    const checked = quickPickTaskIds.includes(task.id);
                                    const rem = getTaskRemainingQty(task);
                                    return (
                                        <div
                                            key={task.id}
                                            onClick={() => {
                                                setQuickPickTaskIds(prev =>
                                                    prev.includes(task.id) ? prev.filter(id => id !== task.id) : [...prev, task.id]
                                                );
                                            }}
                                            className={cn(
                                                "flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer transition-all text-xs",
                                                checked
                                                    ? "bg-emerald-50 border-emerald-400 text-[#1d442d] font-semibold"
                                                    : "bg-white border-gray-100 hover:bg-emerald-50/80 hover:border-emerald-300 hover:text-[#1d442d] text-gray-700"
                                            )}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <Checkbox checked={checked} className="pointer-events-none shrink-0" />
                                                <div className="min-w-0">
                                                    <div className="truncate leading-tight">{task.name}</div>
                                                    {quickPickScopeId === 'ALL' && task.workScopeName && (
                                                        <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-700/70 truncate">
                                                            {task.workScopeName}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100/70 text-[#2e5b3e] shrink-0">
                                                Rem: {rem}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            )}
            
            {/* Grouped Scope Cards (Scope is selected ONCE per card, not repeated on every row) */}
            <div className="space-y-3">
              {groupedTaskSections.map((section) => {
                const sectionQtyTotal = section.rows.reduce((sum, r) => sum + (Number(r.quantityDone) || 0), 0);
                const sectionTaskCount = section.rows.filter(r => r.taskId).length;
                const hasLockedRows = section.rows.some(r => r.isOriginal && !isSystemManager);
                const canRemoveSection = !hasLockedRows && (groupedTaskSections.length > 1 || Boolean(section.scopeId));
                const scopeSummary = section.scopeId ? scopeSummaries.find(s => s.id === section.scopeId) : null;
                const remainingInScope = scopeSummary?.openCount || 0;

                return (
                  <div
                    key={section.key}
                    className="rounded-xl border border-emerald-200/80 bg-white dark:bg-card shadow-2xs overflow-hidden"
                  >
                    {/* Scope Card Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/90 px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div className="p-1.5 rounded-lg bg-[#2e5b3e] text-white shrink-0">
                          <Folder className="h-3.5 w-3.5" />
                        </div>
                        {hasLockedRows ? (
                          <span className="text-xs font-extrabold text-[#1d442d] dark:text-emerald-200 tracking-wide truncate">
                            {section.scopeName}
                          </span>
                        ) : (
                          <Select
                            value={section.scopeId}
                            onValueChange={(val) => handleChangeScopeGroup(section.scopeId, val)}
                          >
                            <SelectTrigger className="h-8 w-auto min-w-[200px] max-w-[320px] rounded-lg bg-white border-emerald-300/80 text-xs font-extrabold text-[#1d442d] px-2.5 shadow-2xs">
                              <SelectValue placeholder="Choose Scope..." />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              {safeWorkScopes.map(ws => (
                                <SelectItem
                                  key={ws.id}
                                  value={ws.id}
                                  className="text-xs font-semibold rounded-lg cursor-pointer transition-colors hover:bg-emerald-50 hover:text-[#1d442d] focus:bg-emerald-100/90 focus:text-[#1d442d] data-[highlighted]:bg-emerald-100/90 data-[highlighted]:text-[#1d442d]"
                                  disabled={ws.id !== section.scopeId && activeScopeIds.has(ws.id)}
                                >
                                  {ws.name}
                                  {ws.id !== section.scopeId && activeScopeIds.has(ws.id) ? ' (added below)' : ''}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                        <Badge variant="outline" className="text-[10px] font-bold bg-white/90 text-[#2e5b3e] border-emerald-200/90 shrink-0">
                          {sectionTaskCount} {sectionTaskCount === 1 ? 'task' : 'tasks'}
                          {sectionQtyTotal > 0 ? ` • ${sectionQtyTotal} qty` : ''}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {!isGlobalDisabled && section.scopeId && remainingInScope > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              handleBulkAddTasksFromScope(
                                section.scopeId,
                                (scopeSummary?.openTasks || []).map((t: any) => String(t.id))
                              )
                            }
                            className="h-7 px-2.5 text-[11px] font-bold rounded-lg bg-white border-emerald-300 text-[#2e5b3e] hover:bg-emerald-50 gap-1"
                          >
                            <CheckSquare className="h-3 w-3 text-[#52ab76]" />
                            Add All ({remainingInScope})
                          </Button>
                        )}
                        {!isGlobalDisabled && section.scopeId && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleAddTaskToScope(section.scopeId)}
                            className="h-7 px-2.5 text-[11px] font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white gap-1"
                          >
                            <PlusCircle className="h-3 w-3" />
                            Add Task
                          </Button>
                        )}
                        {!isGlobalDisabled && canRemoveSection && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleRemoveScopeGroup(section.scopeId)}
                            title="Remove entire scope group"
                            className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Column Header inside Scope Card (No redundant SCOPE column!) */}
                    <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700/80 dark:text-emerald-400 bg-[#f8fbf9] border-b border-gray-100">
                      <div className="flex-1">TASK</div>
                      <div className="w-16 text-center">TOTAL</div>
                      <div className="w-16 text-center">REMAIN</div>
                      <div className="w-16 text-center">QTY DONE</div>
                      <div className="w-28 text-center">LOG STATUS</div>
                      <div className="w-14 text-center">REPEAT</div>
                      <div className="w-14 text-center">NOTE</div>
                      <div className="w-8"></div>
                    </div>

                    {/* Task Rows inside this Scope */}
                    <div className="divide-y divide-gray-100/90 p-2 lg:p-0 lg:px-2">
                      {section.rows.map((loggedTask) => {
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

                        const availableTasksForScope = section.scopeId
                          ? (safeWorkScopes.find(ws => ws.id === section.scopeId)?.tasks || [])
                              .filter((task: any) => !otherSelectedTaskIds.has(task.id) && task.status !== 'Done')
                              .map((task: any) => ({ ...task, workScopeName: section.scopeName }))
                          : safeWorkScopes.flatMap(ws =>
                              (Array.isArray(ws?.tasks) ? ws.tasks : [])
                                .filter((task: any) => !otherSelectedTaskIds.has(task.id) && task.status !== 'Done')
                                .map((task: any) => ({ ...task, workScopeName: ws.name }))
                            );

                        return (
                          <div
                            key={loggedTask.localId}
                            className={cn(
                              "flex flex-col gap-1.5 py-2 px-1 transition-colors",
                              isRowDisabled ? "opacity-75" : ""
                            )}
                          >
                            <div className="flex flex-col lg:flex-row lg:items-center gap-2">
                              <div className="grid gap-1 flex-1 relative">
                                <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Task</Label>
                                <Select
                                  value={loggedTask.taskId}
                                  onValueChange={value => handleLoggedTaskChange(loggedTask.localId, 'taskId', value)}
                                  disabled={isRowDisabled}
                                >
                                  <SelectTrigger className="h-8 rounded-lg bg-background border-border/80 text-xs px-2.5">
                                    <SelectValue
                                      placeholder={
                                        section.scopeId
                                          ? `Select task in ${section.scopeName}...`
                                          : 'Pick any task (auto-fills scope)'
                                      }
                                    />
                                  </SelectTrigger>
                                  <SelectContent className="rounded-xl">
                                    {availableTasksForScope.map((task: any) => (
                                      <SelectItem key={task.id} value={task.id} className="text-xs rounded-lg cursor-pointer transition-colors hover:bg-emerald-50 hover:text-[#1d442d] focus:bg-emerald-100/90 focus:text-[#1d442d] data-[highlighted]:bg-emerald-100/90 data-[highlighted]:text-[#1d442d]">
                                        {!section.scopeId && task.workScopeName ? `[${task.workScopeName}] ` : ''}
                                        {task.name}
                                      </SelectItem>
                                    ))}
                                    {loggedTask.taskId && !availableTasksForScope.find((t: any) => t.id === loggedTask.taskId) && (
                                      <SelectItem key={loggedTask.taskId} value={loggedTask.taskId} className="text-xs rounded-lg cursor-pointer transition-colors hover:bg-emerald-50 hover:text-[#1d442d] focus:bg-emerald-100/90 focus:text-[#1d442d] data-[highlighted]:bg-emerald-100/90 data-[highlighted]:text-[#1d442d]">
                                        {allProjectTasks.find(t => t.id === loggedTask.taskId)?.name || 'Selected Task'}
                                      </SelectItem>
                                    )}
                                  </SelectContent>
                                </Select>
                                {isRowDisabled && <Lock className="absolute -left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground hidden lg:block" />}
                              </div>

                              <div className="grid grid-cols-3 lg:contents gap-2">
                                <div className="grid gap-1">
                                  <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground text-center">Total</Label>
                                  <Input value={selectedTask?.quantity ?? ''} disabled className="w-full lg:w-16 text-center h-8 rounded-lg bg-muted/40 text-xs font-semibold px-1" />
                                </div>

                                <div className="grid gap-1">
                                  <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground text-center">Remain</Label>
                                  <button
                                    type="button"
                                    disabled={!loggedTask.taskId || isRowDisabled}
                                    onClick={() => handleLoggedTaskChange(loggedTask.localId, 'quantityDone', Math.max(0, remainingQty))}
                                    title="Click to fill remaining quantity"
                                    className="w-full lg:w-16 text-center h-8 rounded-lg font-bold text-primary bg-primary/10 hover:bg-primary/20 border border-primary/20 text-xs px-1 transition-colors disabled:opacity-60 cursor-pointer"
                                  >
                                    {remainingQty < 0 ? 0 : remainingQty}
                                  </button>
                                </div>

                                <div className="grid gap-1">
                                  <Label className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground text-center">Qty Done</Label>
                                  <Input
                                    type="number"
                                    placeholder="0"
                                    min="0"
                                    value={loggedTask.quantityDone === 0 ? '' : (loggedTask.quantityDone ?? '')}
                                    onFocus={e => e.currentTarget.select()}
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
                                    <SelectItem value="Complete" className="text-xs rounded-lg cursor-pointer transition-colors hover:bg-emerald-50 hover:text-[#1d442d] focus:bg-emerald-100/90 focus:text-[#1d442d] data-[highlighted]:bg-emerald-100/90 data-[highlighted]:text-[#1d442d]">Complete</SelectItem>
                                    <SelectItem value="Incomplete" className="text-xs rounded-lg cursor-pointer transition-colors hover:bg-emerald-50 hover:text-[#1d442d] focus:bg-emerald-100/90 focus:text-[#1d442d] data-[highlighted]:bg-emerald-100/90 data-[highlighted]:text-[#1d442d]">Incomplete</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>

                              <div className="flex flex-row lg:flex-col items-center justify-center lg:w-14 gap-0.5 mt-1 lg:mt-0">
                                <Label htmlFor={`repeat-${loggedTask.localId}`} className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Repeat</Label>
                                <Checkbox
                                  id={`repeat-${loggedTask.localId}`}
                                  checked={!!loggedTask.showAgainInList}
                                  onCheckedChange={(checked) => handleLoggedTaskChange(loggedTask.localId, 'showAgainInList', !!checked)}
                                  disabled={!loggedTask.taskId || isRowDisabled}
                                />
                              </div>

                              <div className="flex flex-row lg:flex-col items-center justify-center lg:w-14 gap-0.5 mt-1 lg:mt-0">
                                <Label htmlFor={`note-toggle-${loggedTask.localId}`} className="lg:hidden text-[10px] uppercase font-bold text-muted-foreground">Note</Label>
                                <Checkbox
                                  id={`note-toggle-${loggedTask.localId}`}
                                  checked={!!loggedTask.hasNote}
                                  onCheckedChange={(checked) => handleLoggedTaskChange(loggedTask.localId, 'hasNote', !!checked)}
                                  disabled={!loggedTask.taskId || isRowDisabled}
                                />
                              </div>

                              <div className="flex justify-end lg:w-8">
                                {canDeleteThisRow && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleRemoveLoggedTask(loggedTask.localId)}
                                    disabled={loggedTasks.length <= 1}
                                    className="h-8 w-8 text-destructive hover:bg-destructive/10 rounded-lg"
                                  >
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
                    </div>

                    {/* Quick footer button inside each Scope Card */}
                    {!isGlobalDisabled && section.scopeId && (
                      <div className="bg-[#fafcfb] border-t border-gray-100 px-3 py-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddTaskToScope(section.scopeId)}
                          className="w-full py-1 text-[11px] font-bold text-[#2e5b3e] hover:text-[#1d442d] flex items-center justify-center gap-1 rounded-md hover:bg-emerald-50/80 transition-colors"
                        >
                          <PlusCircle className="h-3 w-3 text-[#52ab76]" />
                          Add Another Task in {section.scopeName}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom "+ Add Scope" Action (Replaces flat "+ Add Another Task Row") */}
            {!isGlobalDisabled && (
              <div className="flex items-center gap-2">
                <Popover open={openAddScopePopover} onOpenChange={setOpenAddScopePopover}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full h-10 rounded-xl border border-dashed border-emerald-600/50 text-emerald-800 dark:text-emerald-300 bg-emerald-50/30 hover:bg-emerald-50/80 text-xs font-bold gap-1.5 flex items-center justify-center transition-colors"
                    >
                      <FolderPlus className="h-4 w-4 text-emerald-600" />
                      Add Scope
                      <ChevronDown className="h-3.5 w-3.5 opacity-60 ml-0.5" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverPrimitive.Content
                    align="center"
                    side="top"
                    sideOffset={6}
                    className="z-50 w-[320px] p-1.5 rounded-xl border bg-popover text-popover-foreground shadow-lg outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
                  >
                    <div className="px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground border-b border-gray-100 mb-1">
                      Select a Scope to Add
                    </div>
                    <div
                      className="max-h-60 overflow-y-auto overscroll-contain space-y-0.5"
                      onWheel={(e) => e.stopPropagation()}
                      onTouchMove={(e) => e.stopPropagation()}
                    >
                      {safeWorkScopes.map(ws => {
                        const alreadyAdded = activeScopeIds.has(ws.id);
                        const summary = scopeSummaries.find(s => s.id === ws.id);
                        const openCount = summary?.openCount || 0;
                        return (
                          <button
                            key={ws.id}
                            type="button"
                            onClick={() => handleAddScopeGroup(ws.id)}
                            className={cn(
                              "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer transition-colors",
                              alreadyAdded
                                ? "text-gray-600 hover:bg-emerald-50/80 hover:text-[#1d442d]"
                                : "text-gray-800 font-semibold hover:bg-emerald-100/80 hover:text-[#1d442d]"
                            )}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Folder className={cn("h-3.5 w-3.5 shrink-0", alreadyAdded ? "text-gray-400" : "text-[#52ab76]")} />
                              <span className="truncate">{ws.name}</span>
                            </div>
                            <span className={cn(
                              "text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0",
                              openCount > 0 ? "bg-emerald-100 text-[#2e5b3e]" : "bg-gray-100 text-gray-500"
                            )}>
                              {alreadyAdded ? '+1 row' : openCount > 0 ? `${openCount} open` : 'Done'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </PopoverPrimitive.Content>
                </Popover>
              </div>
            )}
        </div>
    </div>
  );

    const canSubmit = !isExistingLog || isSystemManager || (loggedTasks.some(lt => !lt.isOriginal));

    if (isEmbedded) {
        return (
            <div className="space-y-5">
                {formFields}
                {canSubmit && (
                    <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 sticky bottom-0 bg-white pb-1">
                        {onCancel && (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={onCancel}
                              disabled={isSaving}
                              className="rounded-xl px-6 h-10 border-gray-200 text-gray-700 hover:bg-gray-50 font-bold text-xs"
                            >
                                Cancel
                            </Button>
                        )}
                        <Button 
                          type="button"
                          onClick={handleSubmit} 
                          disabled={isSaving}
                          className="rounded-xl px-7 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm transition-all gap-1.5"
                        >
                            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                            {isSaving ? 'Saving...' : (groupWorkLog ? 'Update Log' : 'Create Log')}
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
