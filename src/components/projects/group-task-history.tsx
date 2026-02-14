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

interface GroupTaskHistoryProps {
  project: Project;
}

export default function GroupTaskHistory({ project }: GroupTaskHistoryProps) {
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

  const handleDeleteLog = () => {
    if (!logToDelete) return;

    const updatedProject = { ...project };
    
    // Reverse quantity updates
    logToDelete.loggedTasks.forEach(loggedTask => {
        const workScope = updatedProject.workScopes.find(ws => ws.id === loggedTask.workScopeId);
        if (workScope) {
            const task = workScope.tasks.find(t => t.id === loggedTask.taskId);
            if (task) {
                task.quantityDone = (task.quantityDone || 0) - loggedTask.quantityDone;
                if (task.quantityDone < 0) task.quantityDone = 0; // Prevent negative quantity
            }
        }
    });

    // Remove the group log
    updatedProject.groupWorkLogs = (updatedProject.groupWorkLogs || []).filter(log => log.id !== logToDelete.id);
    
    updateProject(updatedProject);
    setLogToDelete(null);
  };

  const handleBatchDelete = () => {
    if (selectedLogIds.length === 0) return;

    const updatedProject = { ...project };
    const logsToDelete = (updatedProject.groupWorkLogs || []).filter(log => selectedLogIds.includes(log.id));

    // Reverse quantities for all deleted logs
    logsToDelete.forEach(log => {
        log.loggedTasks.forEach(loggedTask => {
            const workScope = updatedProject.workScopes.find(ws => ws.id === loggedTask.workScopeId);
            if (workScope) {
                const task = workScope.tasks.find(t => t.id === loggedTask.taskId);
                if (task) {
                    task.quantityDone = (task.quantityDone || 0) - loggedTask.quantityDone;
                    if (task.quantityDone < 0) task.quantityDone = 0;
                }
            }
        });
    });

    // Remove the selected logs
    updatedProject.groupWorkLogs = (updatedProject.groupWorkLogs || []).filter(log => !selectedLogIds.includes(log.id));

    updateProject(updatedProject);
    setSelectedLogIds([]);
    setShowBatchDeleteConfirm(false);
  };

  const groupWorkLogs = project.groupWorkLogs || [];
  const currentUserProjectRole = (Array.isArray(project.members) ? project.members : []).find(m => m.uid === profile?.uid)?.role;
  const canManage = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';
  const canDelete = currentUserProjectRole === 'owner';
  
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
  const allSelected = groupWorkLogs.length > 0 && numSelected === groupWorkLogs.length;
  const isIndeterminate = numSelected > 0 && numSelected < groupWorkLogs.length;

  if (groupWorkLogs.length === 0) {
    return null; // Don't render anything if there's no history
  }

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
          {canDelete && numSelected > 0 && (
            <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
              <span className="text-sm font-medium pl-2">{numSelected} log{numSelected > 1 ? 's' : ''} selected</span>
              <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
              </Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                 {canDelete && (
                  <TableHead className="w-[50px] px-4">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={handleSelectAll}
                      aria-label="Select all logs"
                    />
                  </TableHead>
                )}
                <TableHead>Date</TableHead>
                {columnVisibility.time && <TableHead>Time</TableHead>}
                {columnVisibility.hoursLogged && <TableHead>Hours Logged</TableHead>}
                {columnVisibility.totalHoursRequired && <TableHead>Total Hours Required</TableHead>}
                {columnVisibility.totalQtyDone && <TableHead>Total Qty Done</TableHead>}
                {columnVisibility.users && <TableHead>Users</TableHead>}
                <TableHead>Logged Tasks</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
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
                
                const totalQtyDone = log.loggedTasks.reduce((acc, loggedTask) => acc + (loggedTask.quantityDone || 0), 0);

                return (
                    <TableRow key={log.id} data-state={selectedLogIds.includes(log.id) ? "selected" : ""}>
                        {canDelete && (
                          <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedLogIds.includes(log.id)}
                              onCheckedChange={(checked) => handleSelect(log.id, !!checked)}
                              aria-label={`Select log from ${format(new Date(log.date), 'MMM dd, yyyy')}`}
                            />
                          </TableCell>
                        )}
                        <TableCell>{format(new Date(log.date), 'MMM dd, yyyy')}</TableCell>
                        {columnVisibility.time && <TableCell>{log.timeIn} - {log.timeOut}</TableCell>}
                        {columnVisibility.hoursLogged && <TableCell>{log.hours.toFixed(2)}</TableCell>}
                        {columnVisibility.totalHoursRequired && <TableCell>{totalHoursRequired.toFixed(2)}</TableCell>}
                        {columnVisibility.totalQtyDone && <TableCell>{totalQtyDone}</TableCell>}
                        {columnVisibility.users && <TableCell>{log.users.map(u => u.displayName).join(', ')}</TableCell>}
                        <TableCell>
                          {log.loggedTasks.map((loggedTask, index) => {
                            const task = allProjectTasks.find(t => t.id === loggedTask.taskId);
                            return (
                                <div key={`${loggedTask.taskId}-${index}`}>
                                    <Link href={`/projects/${project.id}/work-scopes/${loggedTask.workScopeId}/tasks/${loggedTask.taskId}`} className="text-xs hover:underline">
                                        {task?.name || 'Unknown Task'}
                                    </Link>
                                    <span className="text-xs text-muted-foreground">: {loggedTask.quantityDone}</span>
                                </div>
                            )
                          })}
                        </TableCell>
                         {canManage && (
                            <TableCell className="text-right">
                                <Button variant="ghost" size="icon" asChild>
                                    <Link href={`/projects/${project.id}/group-tasks/${log.id}/edit`}>
                                        <Edit className="h-4 w-4" />
                                    </Link>
                                </Button>
                            </TableCell>
                        )}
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
              This will also reverse the quantity updates made to the tasks. This action cannot be undone.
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
