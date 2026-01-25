'use client';

import type { Task } from '@/lib/types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import Link from 'next/link';

const priorityStyles = {
  High: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border-red-200 dark:border-red-500/50',
  Medium: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300 border-yellow-200 dark:border-yellow-500/50',
  Low: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300 border-green-200 dark:border-green-500/50',
};

const statusStyles = {
  'Done': 'bg-primary/10 text-primary border-primary/20',
  'In Progress': 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 border-blue-200 dark:border-blue-500/50',
  'To-do': 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-500/50',
};

interface TaskListProps {
  tasks: Task[];
  projectId: string;
  workScopeId: string;
}

export default function TaskList({ tasks, projectId, workScopeId }: TaskListProps) {
  
  return (
    <>
      <div className="rounded-lg border bg-card text-card-foreground shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[35%]">Task</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Start Date</TableHead>
              <TableHead>Due Date</TableHead>
              <TableHead className="text-center">Qty</TableHead>
              <TableHead className="text-right">Hours</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tasks.map((task) => (
              <TableRow key={task.id} className="group">
                <TableCell className="font-medium">
                   <Link href={`/projects/${projectId}/work-scopes/${workScopeId}/tasks/${task.id}`} className="hover:underline">
                        {task.name}
                    </Link>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={cn('font-semibold', statusStyles[task.status])}>
                    {task.status}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={cn('font-semibold', priorityStyles[task.priority])}>
                    {task.priority}
                  </Badge>
                </TableCell>
                <TableCell>
                  {task.startDate ? format(new Date(task.startDate), 'MMM dd, yyyy') : '-'}
                </TableCell>
                <TableCell>{format(new Date(task.dueDate), 'MMM dd, yyyy')}</TableCell>
                <TableCell className="text-center">
                  {task.quantity ? `${task.quantityDone || 0} / ${task.quantity}` : (task.quantityDone || '-')}
                </TableCell>
                <TableCell className="text-right">
                  {task.loggedHours.toFixed(1)} / {(task.hoursPerQty * (task.quantity || 0)).toFixed(1)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
