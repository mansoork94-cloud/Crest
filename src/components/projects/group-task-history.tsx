'use client';

import type { Project, GroupWorkLog } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { MoreHorizontal, Edit, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { useAuth } from '@/firebase';
import Link from 'next/link';

interface GroupTaskHistoryProps {
  project: Project;
}

export default function GroupTaskHistory({ project }: GroupTaskHistoryProps) {
  const { updateProject } = useProjects();
  const { profile } = useAuth();
  const [logToDelete, setLogToDelete] = useState<GroupWorkLog | null>(null);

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

  const groupWorkLogs = project.groupWorkLogs || [];
  const currentUserProjectRole = (Array.isArray(project.members) ? project.members : []).find(m => m.uid === profile?.uid)?.role;
  const canManage = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';
  
  if (groupWorkLogs.length === 0) {
    return null; // Don't render anything if there's no history
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Group Task History</CardTitle>
          <CardDescription>Review and manage past group work sessions.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Hours Logged</TableHead>
                <TableHead>Total Hours Required</TableHead>
                <TableHead>Users</TableHead>
                <TableHead>Tasks Logged</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {groupWorkLogs.map(log => {
                const totalHoursRequired = log.loggedTasks.reduce((acc, loggedTask) => {
                    const task = allProjectTasks.find(t => t.id === loggedTask.taskId);
                    if (task && task.hoursPerQty) {
                        return acc + (loggedTask.quantityDone * task.hoursPerQty);
                    }
                    return acc;
                }, 0);

                return (
                    <TableRow key={log.id}>
                        <TableCell>{format(new Date(log.date), 'MMM dd, yyyy')}</TableCell>
                        <TableCell>{log.timeIn} - {log.timeOut}</TableCell>
                        <TableCell>{log.hours.toFixed(2)}</TableCell>
                        <TableCell>{totalHoursRequired.toFixed(2)}</TableCell>
                        <TableCell>{log.users.map(u => u.displayName).join(', ')}</TableCell>
                        <TableCell>{log.loggedTasks.length}</TableCell>
                        {canManage && (
                        <TableCell className="text-right">
                            <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon">
                                <MoreHorizontal />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                <Link href={`/projects/${project.id}/group-tasks/${log.id}/edit`}>
                                    <Edit className="mr-2 h-4 w-4" />
                                    Edit
                                </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => setLogToDelete(log)} className="text-destructive focus:text-destructive">
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                            </DropdownMenu>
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
              This will permanently delete the group work log from {format(new Date(logToDelete?.date || Date.now()), 'MMM dd, yyyy')}.
              This will also reverse the quantity updates made to the tasks. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteLog}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
