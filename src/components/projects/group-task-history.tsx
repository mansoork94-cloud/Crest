'use client';

import { useState } from 'react';
import type { Project, GroupWorkLog, Task } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import { MoreHorizontal, Edit, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/firebase';


interface GroupTaskHistoryProps {
  project: Project;
}

export default function GroupTaskHistory({ project }: GroupTaskHistoryProps) {
  const { updateProject } = useProjects();
  const { profile } = useAuth();
  const { toast } = useToast();
  const [logToDelete, setLogToDelete] = useState<GroupWorkLog | null>(null);

  const currentUserProjectRole = project.members.find(m => m.uid === profile?.uid)?.role;
  const canEdit = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';

  const handleDelete = () => {
    if (!logToDelete) return;

    let tempProjectState = { ...project };

    // Revert quantities on tasks
    for (const loggedTask of logToDelete.loggedTasks) {
      const { taskId, workScopeId, quantityDone } = loggedTask;
      if (!quantityDone || quantityDone <= 0) continue;
      
      const ws = tempProjectState.workScopes.find(ws => ws.id === workScopeId);
      const task = ws?.tasks.find(t => t.id === taskId);
      
      if (ws && task) {
        const newQuantityDone = (task.quantityDone ?? 0) - quantityDone;
        const updatedTask: Task = { ...task, quantityDone: newQuantityDone < 0 ? 0 : newQuantityDone };

        // Basic status reversion
        if (updatedTask.status === 'Done' && (updatedTask.quantity != null && updatedTask.quantityDone < updatedTask.quantity)) {
          updatedTask.status = 'In Progress';
        }

        const newTasks = ws.tasks.map(t => t.id === taskId ? updatedTask : t);
        tempProjectState = { ...tempProjectState, workScopes: tempProjectState.workScopes.map(scope => scope.id === workScopeId ? {...scope, tasks: newTasks} : scope)};
      }
    }

    // Remove the group log
    const updatedGroupLogs = (tempProjectState.groupWorkLogs || []).filter(gl => gl.id !== logToDelete.id);
    const finalProjectState = { ...tempProjectState, groupWorkLogs: updatedGroupLogs, updatedAt: new Date().toISOString() };
    
    updateProject(finalProjectState);
    toast({ title: 'Group Log Deleted', description: 'The work log has been removed.' });
    setLogToDelete(null);
  };
  
  if (!project.groupWorkLogs || project.groupWorkLogs.length === 0) {
    return <p className="text-sm text-muted-foreground text-center py-4">No group tasks have been logged yet.</p>;
  }

  return (
    <>
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Users</TableHead>
              <TableHead>Tasks</TableHead>
              <TableHead className="text-right">Hours</TableHead>
              {canEdit && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {project.groupWorkLogs.slice().reverse().map(log => (
              <TableRow key={log.id}>
                <TableCell className="font-medium">{format(new Date(log.date), 'MMM dd, yyyy')}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {log.users.map(u => u.displayName).join(', ')}
                </TableCell>
                <TableCell>
                    {log.loggedTasks.map((lt, index) => {
                        const task = project.workScopes.flatMap(ws => ws.tasks).find(t => t.id === lt.taskId);
                        return task ? <Badge key={index} variant="secondary" className="mr-1 mb-1">{task.name}</Badge> : null;
                    })}
                </TableCell>
                <TableCell className="text-right">{log.hours.toFixed(2)}</TableCell>
                {canEdit && (
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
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
            ))}
          </TableBody>
        </Table>
      </div>

      <AlertDialog open={!!logToDelete} onOpenChange={() => setLogToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action will permanently delete this group work log. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
