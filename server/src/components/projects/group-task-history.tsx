'use client';

import type { Project, GroupWorkLog } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button, buttonVariants } from '@/components/ui/button';
import { Edit, Trash2, Columns, Plus, Clock } from 'lucide-react';
import Link from 'next/link';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useState, useMemo } from 'react';
import { useProjects } from '@/context/projects-context';
import { format } from 'date-fns';
import { useAuth, useFirestore, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import { Checkbox } from '../ui/checkbox';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { DailyTaskEntryDialog } from '@/components/projects/daily-task-entry-dialog';

interface GroupTaskHistoryProps {
  project: Project;
  onUpdate?: (updatedProject: Project) => void;
  onAddDailyTask?: () => void;
}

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

export default function GroupTaskHistory({ project, onUpdate, onAddDailyTask }: GroupTaskHistoryProps) {
  const { updateProject } = useProjects();
  const { profile } = useAuth();
  const firestore = useFirestore();
  const [logToDelete, setLogToDelete] = useState<GroupWorkLog | null>(null);
  const [editingLog, setEditingLog] = useState<(GroupWorkLog & { siteId?: string; siteName?: string }) | null>(null);
  const [selectedLogIds, setSelectedLogIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const router = useRouter();

  const [columnVisibility, setColumnVisibility] = useState(
    profile?.dashboardSettings?.groupTaskHistoryColumns ?? {
        time: true,
        hoursLogged: true,
        totalHoursRequired: true,
        totalQtyDone: true,
        users: true,
    }
  );
  
  const handleColumnVisibilityChange = (key: keyof typeof columnVisibility, value: boolean) => {
    if (!profile || !firestore) return;

    const newVisibility = {
        ...columnVisibility,
        [key]: value,
    };
    setColumnVisibility(newVisibility);

    const userDocRef = doc(firestore, 'users', profile.uid);
    updateDocumentNonBlocking(userDocRef, {
        'dashboardSettings.groupTaskHistoryColumns': newVisibility,
    });
  };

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
    if (project?.allowMultipleSites) {
      return (project.projectSites || []).flatMap(site => {
        const rawScopes = getSafeWorkScopes(site.workScopes);
        return rawScopes.flatMap(ws => {
          const tasks = Array.isArray(ws?.tasks) ? ws.tasks : [];
          return tasks.map((t: any) => ({ ...t, workScopeId: ws?.id }));
        });
      });
    }
    const rawScopes = getSafeWorkScopes(project?.workScopes);
    return rawScopes.flatMap(ws => {
      const tasks = Array.isArray(ws?.tasks) ? ws.tasks : [];
      return tasks.map((t: any) => ({ ...t, workScopeId: ws?.id }));
    });
  }, [project?.workScopes, project?.projectSites, project?.allowMultipleSites]);

  const groupWorkLogs = useMemo(() => {
    // 1. Direct group work logs from both top-level project and all sub-sites
    let directLogs: any[] = parseSafeArray(project?.groupWorkLogs);
    if (project?.projectSites && Array.isArray(project.projectSites)) {
      const siteLogs = project.projectSites.flatMap(site => 
        parseSafeArray(site.groupWorkLogs).map(log => ({ ...log, siteName: site.name, siteId: site.id }))
      );
      const existingIds = new Set(directLogs.map(l => l.id));
      siteLogs.forEach(sLog => {
        if (!existingIds.has(sLog.id)) {
          directLogs.push(sLog);
        }
      });
    }

    // 2. Also extract workLogs attached to individual tasks
    const taskLogsMap = new Map<string, any>();
    allProjectTasks.forEach((task: any) => {
      const logs = parseSafeArray(task.workLogs);
      logs.forEach((wl: any) => {
        if (!wl) return;
        const userUids = parseSafeArray(wl.users).map((u: any) => u.uid).sort().join('-');
        const key = wl.groupWorkLogId || `${wl.date || 'no-date'}_${userUids}`;
        
        if (!taskLogsMap.has(key)) {
          taskLogsMap.set(key, {
            id: wl.groupWorkLogId || wl.id || `syn-${key}`,
            date: wl.date || new Date().toISOString().split('T')[0],
            timeIn: wl.timeIn || '09:00',
            timeOut: wl.timeOut || '17:00',
            hours: Number(wl.hours) || 0,
            users: parseSafeArray(wl.users),
            loggedTasks: [],
          });
        }
        
        const entry = taskLogsMap.get(key);
        if (!entry.loggedTasks.some((lt: any) => lt.taskId === task.id)) {
          entry.loggedTasks.push({
            taskId: task.id,
            workScopeId: task.workScopeId,
            quantityDone: Number(wl.quantityDone) || 0,
            logStatus: wl.logStatus || 'Complete',
            note: wl.description || '',
          });
        }
      });
    });

    const taskSynthesizedLogs = Array.from(taskLogsMap.values());
    const directIds = new Set(directLogs.map(l => l.id));
    const merged = [...directLogs];

    taskSynthesizedLogs.forEach(synLog => {
      if (!directIds.has(synLog.id)) {
        merged.push(synLog);
      }
    });

    return merged.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  }, [project?.groupWorkLogs, project?.projectSites, project?.allowMultipleSites, allProjectTasks]);

  const processDeletion = (projectObj: Project, logIds: Set<string>) => {
    const updated: Project = JSON.parse(JSON.stringify(projectObj));

    // 1. Remove from top-level groupWorkLogs
    updated.groupWorkLogs = (updated.groupWorkLogs || []).filter(log => !logIds.has(log.id));

    // 2. Remove work logs from top-level work scopes & tasks
    const topScopes = getSafeWorkScopes(updated.workScopes);
    topScopes.forEach((ws: any) => {
      const tasks = Array.isArray(ws?.tasks) ? ws.tasks : [];
      tasks.forEach((task: any) => {
        const filteredWorkLogs = (task.workLogs || []).filter((wl: any) => !wl.groupWorkLogId || !logIds.has(wl.groupWorkLogId));
        task.workLogs = filteredWorkLogs;
        task.loggedHours = task.workLogs.reduce((acc: number, log: any) => acc + (Number(log.hours) || 0), 0);
        task.quantityDone = task.workLogs
          .filter((log: any) => log.logStatus === 'Complete')
          .reduce((acc: number, log: any) => acc + (Number(log.quantityDone) || 0), 0);
      });
    });

    // 3. Remove from sub-sites groupWorkLogs & site tasks
    if (Array.isArray(updated.projectSites)) {
      updated.projectSites.forEach(site => {
        site.groupWorkLogs = (site.groupWorkLogs || []).filter(log => !logIds.has(log.id));
        const siteScopes = getSafeWorkScopes(site.workScopes);
        siteScopes.forEach((ws: any) => {
          const tasks = Array.isArray(ws?.tasks) ? ws.tasks : [];
          tasks.forEach((task: any) => {
            const filteredWorkLogs = (task.workLogs || []).filter((wl: any) => !wl.groupWorkLogId || !logIds.has(wl.groupWorkLogId));
            task.workLogs = filteredWorkLogs;
            task.loggedHours = task.workLogs.reduce((acc: number, log: any) => acc + (Number(log.hours) || 0), 0);
            task.quantityDone = task.workLogs
              .filter((log: any) => log.logStatus === 'Complete')
              .reduce((acc: number, log: any) => acc + (Number(log.quantityDone) || 0), 0);
          });
        });
      });
    }

    updated.updatedAt = new Date().toISOString();
    return updated;
  };

  const handleUpdate = onUpdate || updateProject;

  const handleDeleteLog = () => {
    if (!logToDelete) return;
    const updated = processDeletion(project, new Set([logToDelete.id]));
    handleUpdate(updated);
    setLogToDelete(null);
  };

  const handleBatchDelete = () => {
    if (selectedLogIds.length === 0) return;
    const updated = processDeletion(project, new Set(selectedLogIds));
    handleUpdate(updated);
    setSelectedLogIds([]);
    setShowBatchDeleteConfirm(false);
  };

  const isAdminOrManager = profile?.role === 'admin' || profile?.role === 'manager';
  const currentUserProjectRole = (Array.isArray(project.members) ? project.members : []).find(m => m.uid === profile?.uid)?.role;
  const canClickLog = isAdminOrManager || currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';
  
  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedLogIds(groupWorkLogs.map(l => l.id));
    } else {
      setSelectedLogIds([]);
    }
  };

  const handleSelect = (logId: string, checked: boolean) => {
    setSelectedLogIds(prev =>
      checked ? [...prev, logId] : prev.filter(id => id !== logId)
    );
  };

  const numSelected = selectedLogIds.length;
  const projectUrlId = (project as any).parentProjectId || project.id;

  const totalHoursWorkedSum = useMemo(() => {
    return groupWorkLogs.reduce((acc: number, log: any) => acc + (Number(log.hours) || 0), 0);
  }, [groupWorkLogs]);

  const columnLabels: Record<string, string> = {
    time: 'Time',
    hoursLogged: 'Hours Worked',
    totalHoursRequired: 'Hours Required',
    totalQtyDone: 'Total Qty Done',
    users: 'Users',
  };

  return (
    <>
      <Card className="rounded-xl border border-border/80 shadow-xs overflow-hidden bg-card">
        <CardHeader className="p-4 sm:p-5 pb-3 border-b border-border/40">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <CardTitle className="font-headline text-lg sm:text-xl font-bold text-foreground flex items-center gap-3">
                <span>Daily Task History</span>
                {groupWorkLogs.length > 0 && (
                  <Badge variant="secondary" className="bg-[#edf6f0] dark:bg-emerald-950/50 text-[#2e5b3e] dark:text-emerald-300 border border-[#d4ead9] dark:border-emerald-800/40 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                    Total Worked: {totalHoursWorkedSum.toFixed(2)} hrs
                  </Badge>
                )}
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                Review and manage past daily work sessions.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {groupWorkLogs.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="rounded-lg text-xs font-semibold h-8 px-3 gap-1.5 border-border/80">
                      Columns <Columns className="h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="rounded-xl">
                    <DropdownMenuLabel className="text-xs font-bold">Toggle columns</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {Object.keys(columnVisibility).map((key) => (
                      <DropdownMenuCheckboxItem
                        key={key}
                        className="capitalize text-xs"
                        checked={columnVisibility[key as keyof typeof columnVisibility]}
                        onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                      >
                        {columnLabels[key] || key.replace(/([A-Z])/g, ' $1')}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {groupWorkLogs.length === 0 ? (
            <div className="p-8 text-center">
              <div className="max-w-md mx-auto space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <Clock className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-foreground">No Daily Task Entries Yet</p>
                <p className="text-xs text-muted-foreground">Record daily progress, logged hours, and assigned technical staff for tasks in this project.</p>
                {onAddDailyTask ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={onAddDailyTask}
                    className="rounded-xl text-xs font-semibold h-9 px-5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm mt-2"
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Log First Daily Task
                  </Button>
                ) : (
                  <Button asChild size="sm" className="rounded-xl text-xs font-semibold h-9 px-5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm mt-2">
                    <Link href={`/projects/${projectUrlId}/group-tasks`}>
                      <Plus className="mr-1.5 h-3.5 w-3.5" /> Log First Daily Task
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              {isAdminOrManager && selectedLogIds.length > 0 && (
                <div className="flex items-center justify-between m-3 bg-muted p-2 rounded-xl border border-border/60">
                  <span className="text-xs font-semibold pl-2">{selectedLogIds.length} log(s) selected</span>
                  <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)} className="rounded-lg text-xs font-semibold h-8">
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Delete Selected
                  </Button>
                </div>
              )}
          <Table>
            <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/30">
              <TableRow className="hover:bg-transparent border-b border-border/50">
                 {isAdminOrManager && (
                  <TableHead className="w-[45px] px-3">
                    <Checkbox
                      checked={numSelected > 0 && numSelected === groupWorkLogs.length}
                      onCheckedChange={handleSelectAll}
                      className="border-emerald-600/70 data-[state=checked]:bg-emerald-600"
                    />
                  </TableHead>
                )}
                <TableHead className="font-bold text-slate-800 dark:text-slate-200 text-xs sm:text-sm">Date</TableHead>
                {columnVisibility.time && <TableHead className="hidden md:table-cell font-bold text-slate-800 dark:text-slate-200 text-xs sm:text-sm">Time</TableHead>}
                {columnVisibility.hoursLogged && <TableHead className="font-bold text-slate-800 dark:text-slate-200 text-xs sm:text-sm">Hours Worked</TableHead>}
                {columnVisibility.totalHoursRequired && <TableHead className="font-bold text-slate-800 dark:text-slate-200 text-xs sm:text-sm">Hours Required</TableHead>}
                {columnVisibility.totalQtyDone && <TableHead className="font-bold text-slate-800 dark:text-slate-200 text-xs sm:text-sm">Total Qty Done</TableHead>}
                {columnVisibility.users && <TableHead className="hidden md:table-cell font-bold text-slate-800 dark:text-slate-200 text-xs sm:text-sm">Users</TableHead>}
                <TableHead className="font-bold text-slate-800 dark:text-slate-200 text-xs sm:text-sm">Logged Tasks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groupWorkLogs.map((log: any) => {
                const parsedLoggedTasks = parseSafeArray(log.loggedTasks);
                const parsedUsers = parseSafeArray(log.users);

                const totalHoursRequired = parsedLoggedTasks.reduce((acc: number, loggedTask: any) => {
                    const task = allProjectTasks.find(t => t.id === loggedTask.taskId);
                    if (task && task.minutesPerQty) {
                        return acc + ((Number(loggedTask.quantityDone) || 0) * task.minutesPerQty) / 60;
                    }
                    return acc;
                }, 0);
                
                const displayHours = totalHoursRequired;

                const totalQtyDone = parsedLoggedTasks
                    .filter((lt: any) => lt.logStatus !== 'Incomplete')
                    .reduce((acc: number, loggedTask: any) => acc + (Number(loggedTask.quantityDone) || 0), 0);

                return (
                    <TableRow 
                        key={log.id} 
                        data-state={selectedLogIds.includes(log.id) ? "selected" : ""}
                        onClick={() => {
                            if (!canClickLog) return;
                            setEditingLog({
                              ...log,
                              loggedTasks: parsedLoggedTasks,
                              users: parsedUsers,
                            });
                        }}
                        className={cn("border-b border-border/40 hover:bg-muted/40 transition-colors", canClickLog && "cursor-pointer")}
                    >
                        {isAdminOrManager && (
                          <TableCell className="px-3" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedLogIds.includes(log.id)}
                              onCheckedChange={(checked) => handleSelect(log.id, !!checked)}
                              className="border-emerald-600/70 data-[state=checked]:bg-emerald-600"
                            />
                          </TableCell>
                        )}
                        <TableCell className="whitespace-nowrap font-medium text-xs sm:text-sm text-foreground">
                          {format(new Date(log.date), 'MMM dd, yyyy')}
                        </TableCell>
                        {columnVisibility.time && <TableCell className="hidden md:table-cell text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">{log.timeIn} - {log.timeOut}</TableCell>}
                        {columnVisibility.hoursLogged && (
                          <TableCell className="font-bold text-xs sm:text-sm text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {(Number(log.hours) || 0).toFixed(2)}
                          </TableCell>
                        )}
                        {columnVisibility.totalHoursRequired && (
                          <TableCell className="font-semibold text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {displayHours.toFixed(2)}
                          </TableCell>
                        )}
                        {columnVisibility.totalQtyDone && (
                          <TableCell className="font-bold text-xs sm:text-sm text-foreground">
                            {totalQtyDone}
                          </TableCell>
                        )}
                        {columnVisibility.users && (
                          <TableCell className="hidden md:table-cell text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                            {parsedUsers.map((u: any) => u.displayName || u.email || 'User').join(', ')}
                          </TableCell>
                        )}
                        <TableCell className="py-2.5">
                          <div className="space-y-1">
                            {parsedLoggedTasks.map((loggedTask: any, index: number) => {
                              const task = allProjectTasks.find(t => t.id === loggedTask.taskId);
                              return (
                                  <div key={`${loggedTask.taskId}-${index}`} className="flex items-center gap-2">
                                      <span className={cn("text-xs font-medium text-foreground", loggedTask.logStatus === 'Incomplete' && "text-muted-foreground line-through")}>
                                          {task?.name || 'Task'}
                                      </span>
                                      <span className="inline-flex items-center justify-center bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-full px-2 py-0.5 text-[11px] font-bold leading-none min-w-[20px]">
                                        {loggedTask.quantityDone}
                                      </span>
                                  </div>
                              )
                            })}
                          </div>
                        </TableCell>
                    </TableRow>
                );
              })}
            </TableBody>
          </Table>
          </>
          )}
        </CardContent>
      </Card>
      
      <AlertDialog open={!!logToDelete} onOpenChange={() => setLogToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the daily work log from {format(new Date(logToDelete?.date || Date.now()), 'MMM dd, yyyy')}.
              This will also reverse the quantity updates made to the tasks and adjust their status. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteLog} className={buttonVariants({ variant: "destructive" })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {numSelected} selected logs and reverse their quantity updates. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: "destructive" })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {(() => {
        const matchedSite =
          editingLog?.siteId && Array.isArray(project.projectSites)
            ? project.projectSites.find((s) => s.id === editingLog.siteId)
            : null;
        const dialogProject: Project | null = !editingLog
          ? null
          : matchedSite
            ? {
                ...project,
                workScopes: matchedSite.workScopes || [],
                groupWorkLogs: matchedSite.groupWorkLogs || [],
              }
            : project;

        return (
          <DailyTaskEntryDialog
            open={Boolean(editingLog)}
            onOpenChange={(open) => {
              if (!open) setEditingLog(null);
            }}
            project={dialogProject}
            groupWorkLog={editingLog || undefined}
            subtitle={matchedSite ? `${project.name} • ${matchedSite.name}` : project.name}
            onSave={async (updatedProject) => {
              if (matchedSite && Array.isArray(project.projectSites)) {
                const merged: Project = {
                  ...project,
                  projectSites: project.projectSites.map((s) =>
                    s.id === matchedSite.id
                      ? {
                          ...s,
                          workScopes: updatedProject.workScopes,
                          groupWorkLogs: updatedProject.groupWorkLogs,
                        }
                      : s
                  ),
                  updatedAt: new Date().toISOString(),
                };
                await Promise.resolve(handleUpdate(merged));
              } else {
                await Promise.resolve(handleUpdate(updatedProject));
              }
              setEditingLog(null);
            }}
          />
        );
      })()}
    </>
  );
}
