'use client';

import type { Project, GroupWorkLog } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button, buttonVariants } from '@/components/ui/button';
import { Edit, Trash2, Columns } from 'lucide-react';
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
import Link from 'next/link';
import { Checkbox } from '../ui/checkbox';
import { useRouter } from 'next/navigation';
import { doc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface GroupTaskHistoryProps {
  project: Project;
  onUpdate?: (updatedProject: Project) => void;
}

export default function GroupTaskHistory({ project, onUpdate }: GroupTaskHistoryProps) {
  const { updateProject } = useProjects();
  const { profile } = useAuth();
  const firestore = useFirestore();
  const [logToDelete, setLogToDelete] = useState<GroupWorkLog | null>(null);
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

  const allProjectTasks = useMemo(() => 
    project.workScopes.flatMap(ws => 
      ws.tasks.map(t => ({...t, workScopeId: ws.id}))
    ), [project.workScopes]);

  const processDeletion = (projectObj: Project, logIds: Set<string>) => {
    // Deep clone to ensure immutability
    const updated: Project = JSON.parse(JSON.stringify(projectObj));
    
    updated.workScopes.forEach(ws => {
      ws.tasks.forEach(task => {
        const initialLogCount = (task.workLogs || []).length;
        // Filter out any work log entries associated with the deleted group logs
        const filteredWorkLogs = (task.workLogs || []).filter(wl => !wl.groupWorkLogId || !logIds.has(wl.groupWorkLogId));
        
        if (filteredWorkLogs.length !== initialLogCount) {
          task.workLogs = filteredWorkLogs;
          
          // Recalculate totals
          task.loggedHours = task.workLogs.reduce((acc, log) => acc + (Number(log.hours) || 0), 0);
          task.quantityDone = task.workLogs
            .filter(log => log.logStatus === 'Complete')
            .reduce((acc, log) => acc + (Number(log.quantityDone) || 0), 0);
          
          // Reset status if no logs remain
          if (task.workLogs.length === 0) {
            task.status = 'To-do';
            task.startDate = null;
          } else {
            if (task.quantity != null && task.quantityDone >= task.quantity) {
              task.status = 'Done';
            } else {
              task.status = 'In Progress';
            }
          }
        }
      });
    });

    updated.groupWorkLogs = (updated.groupWorkLogs || []).filter(log => !logIds.has(log.id));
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

  const groupWorkLogs = project.groupWorkLogs || [];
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
      checked ? [...prev, id] : prev.filter(id => id !== logId)
    );
  };

  const numSelected = selectedLogIds.length;

  if (groupWorkLogs.length === 0) return null;

  const projectUrlId = (project as any).parentProjectId || project.id;

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
                <CardTitle>Daily Task History</CardTitle>
                <CardDescription>Review and manage past daily work sessions.</CardDescription>
            </div>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="outline">
                    Columns <Columns className="ml-2 h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {Object.keys(columnVisibility).map((key) => (
                    <DropdownMenuCheckboxItem
                        key={key}
                        className="capitalize"
                        checked={columnVisibility[key as keyof typeof columnVisibility]}
                        onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)
                        }
                    >
                        {key.replace(/([A-Z])/g, ' $1')}
                    </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>
        <CardContent>
          {isAdminOrManager && selectedLogIds.length > 0 && (
            <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
              <span className="text-sm font-medium pl-2">{selectedLogIds.length} log(s) selected</span>
              <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
              </Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                 {isAdminOrManager && (
                  <TableHead className="w-[50px] px-4">
                    <Checkbox
                      checked={numSelected > 0 && numSelected === groupWorkLogs.length}
                      onCheckedChange={handleSelectAll}
                    />
                  </TableHead>
                )}
                <TableHead>Date</TableHead>
                {columnVisibility.time && <TableHead className="hidden md:table-cell">Time</TableHead>}
                {columnVisibility.hoursLogged && <TableHead>Hours Logged</TableHead>}
                {columnVisibility.totalHoursRequired && <TableHead className="hidden lg:table-cell">Hours Required</TableHead>}
                {columnVisibility.totalQtyDone && <TableHead className="hidden lg:table-cell">Total Qty Done</TableHead>}
                {columnVisibility.users && <TableHead className="hidden md:table-cell">Users</TableHead>}
                <TableHead>Logged Tasks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groupWorkLogs.map(log => {
                const totalHoursRequired = log.loggedTasks.reduce((acc, loggedTask) => {
                    const task = allProjectTasks.find(t => t.id === loggedTask.taskId);
                    if (task && task.minutesPerQty) {
                        return acc + (loggedTask.quantityDone * task.minutesPerQty) / 60;
                    }
                    return acc;
                }, 0);
                
                const totalQtyDone = log.loggedTasks
                    .filter(lt => lt.logStatus !== 'Incomplete')
                    .reduce((acc, loggedTask) => acc + (loggedTask.quantityDone || 0), 0);

                return (
                    <TableRow 
                        key={log.id} 
                        data-state={selectedLogIds.includes(log.id) ? "selected" : ""}
                        onClick={() => {
                            if (!canClickLog) return;
                            const siteQuery = (project as any).parentProjectId ? `?siteId=${project.id}` : '';
                            router.push(`/projects/${projectUrlId}/group-tasks/${log.id}/edit${siteQuery}`);
                        }}
                        className={canClickLog ? "cursor-pointer" : ""}
                    >
                        {isAdminOrManager && (
                          <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedLogIds.includes(log.id)}
                              onCheckedChange={(checked) => handleSelect(log.id, !!checked)}
                            />
                          </TableCell>
                        )}
                        <TableCell className="whitespace-nowrap">{format(new Date(log.date), 'MMM dd, yyyy')}</TableCell>
                        {columnVisibility.time && <TableCell className="hidden md:table-cell text-xs">{log.timeIn} - {log.timeOut}</TableCell>}
                        {columnVisibility.hoursLogged && <TableCell className="font-bold">{log.hours.toFixed(2)}</TableCell>}
                        {columnVisibility.totalHoursRequired && <TableCell className="hidden lg:table-cell text-muted-foreground">{totalHoursRequired.toFixed(2)}</TableCell>}
                        {columnVisibility.totalQtyDone && <TableCell className="hidden lg:table-cell font-medium">{totalQtyDone}</TableCell>}
                        {columnVisibility.users && <TableCell className="hidden md:table-cell text-xs">{log.users.map(u => u.displayName).join(', ')}</TableCell>}
                        <TableCell>
                          {log.loggedTasks.map((loggedTask, index) => {
                            const task = allProjectTasks.find(t => t.id === loggedTask.taskId);
                            return (
                                <div key={`${loggedTask.taskId}-${index}`} className="flex items-center gap-1.5 py-0.5">
                                    <span className={cn("text-xs", loggedTask.logStatus === 'Incomplete' && "text-muted-foreground line-through")}>
                                        {task?.name || 'Unknown'}
                                    </span>
                                    <Badge variant="secondary" className="h-4 text-[9px] font-black px-1 leading-none">{loggedTask.quantityDone}</Badge>
                                </div>
                            )
                          })}
                        </TableCell>
                    </TableRow>
                );
              })}
            </TableBody>
          </Table>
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
    </>
  );
}
