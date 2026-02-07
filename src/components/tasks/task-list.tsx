'use client';

import type { Task } from '@/lib/types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Trash2, ArrowUp, ArrowDown, Columns } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { useRouter } from 'next/navigation';
import { Progress } from '../ui/progress';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";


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
  onDeleteTasks: (taskIds: string[]) => void;
  canManage: boolean;
}

export default function TaskList({ tasks, projectId, workScopeId, onDeleteTasks, canManage }: TaskListProps) {
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const router = useRouter();

  type SortableKey = keyof Task | 'progress';
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>(null);
  
  const [columnVisibility, setColumnVisibility] = useState({
    status: true,
    priority: true,
    progress: true,
    dueDate: true,
    loggedHours: false,
    quantity: true,
  });

  const sortedTasks = useMemo(() => {
    let sortableItems = [...tasks];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        let aValue, bValue;
        if (sortConfig.key === 'progress') {
            const quantityA = a.quantity || 0;
            const quantityDoneA = a.quantityDone || 0;
            aValue = quantityA > 0 ? (quantityDoneA / quantityA) * 100 : 0;
            
            const quantityB = b.quantity || 0;
            const quantityDoneB = b.quantityDone || 0;
            bValue = quantityB > 0 ? (quantityDoneB / quantityB) * 100 : 0;
        } else {
            aValue = a[sortConfig.key as keyof Task];
            bValue = b[sortConfig.key as keyof Task];
        }

        if (aValue === undefined || aValue === null) aValue = '';
        if (bValue === undefined || bValue === null) bValue = '';
        
        if (aValue < bValue) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableItems;
  }, [tasks, sortConfig]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
  }

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedTaskIds(sortedTasks.map(t => t.id));
    } else {
      setSelectedTaskIds([]);
    }
  };

  const handleSelect = (taskId: string, checked: boolean) => {
    setSelectedTaskIds(prev =>
      checked ? [...prev, taskId] : prev.filter(id => id !== taskId)
    );
  };
  
  const numSelected = selectedTaskIds.length;
  const allSelected = sortedTasks.length > 0 && numSelected === sortedTasks.length;
  const isIndeterminate = numSelected > 0 && numSelected < sortedTasks.length;
  
  const visibleColumns = Object.keys(columnVisibility).filter(key => columnVisibility[key as keyof typeof columnVisibility]);
  const colSpan = (canManage ? 2 : 1) + visibleColumns.length;

  return (
    <>
      <div className="flex items-center py-4">
        {canManage && numSelected > 0 && (
          <div className="flex items-center justify-between bg-muted p-2 rounded-md border w-full">
              <span className="text-sm font-medium pl-2">{numSelected} task{numSelected > 1 ? 's' : ''} selected</span>
              <AlertDialog>
                  <AlertDialogTrigger asChild>
                      <Button variant="destructive" size="sm">
                          <Trash2 className="mr-2 h-4 w-4" />
                          Delete Selected
                      </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                      <AlertDialogHeader>
                          <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                          <AlertDialogDescription>
                              This will permanently delete the {numSelected} selected tasks. This action cannot be undone.
                          </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => {
                              onDeleteTasks(selectedTaskIds);
                              setSelectedTaskIds([]);
                          }}>
                              Delete
                          </AlertDialogAction>
                      </AlertDialogFooter>
                  </AlertDialogContent>
              </AlertDialog>
          </div>
        )}
         <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="ml-auto">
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
                  onCheckedChange={(value) =>
                    setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                  }
                >
                  {key.replace(/([A-Z])/g, ' $1')}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
      </div>
      <div className="rounded-lg border bg-card text-card-foreground shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              {canManage && (
                <TableHead className="w-[50px] px-4">
                  <Checkbox
                      checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                      onCheckedChange={handleSelectAll}
                      aria-label="Select all"
                    />
                </TableHead>
              )}
              <TableHead className="w-[35%]"><Button variant="ghost" onClick={() => requestSort('name')}>Task {getSortIndicator('name')}</Button></TableHead>
              {columnVisibility.status && <TableHead><Button variant="ghost" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>}
              {columnVisibility.priority && <TableHead><Button variant="ghost" onClick={() => requestSort('priority')}>Priority {getSortIndicator('priority')}</Button></TableHead>}
              {columnVisibility.progress && <TableHead><Button variant="ghost" onClick={() => requestSort('progress')}>Progress {getSortIndicator('progress')}</Button></TableHead>}
              {columnVisibility.dueDate && <TableHead><Button variant="ghost" onClick={() => requestSort('dueDate')}>Due Date {getSortIndicator('dueDate')}</Button></TableHead>}
              {columnVisibility.loggedHours && <TableHead><Button variant="ghost" onClick={() => requestSort('loggedHours')}>Logged Hrs {getSortIndicator('loggedHours')}</Button></TableHead>}
              {columnVisibility.quantity && <TableHead className="text-right"><Button variant="ghost" onClick={() => requestSort('quantity')}>Qty {getSortIndicator('quantity')}</Button></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedTasks.map((task) => {
              const quantityPercentage = task.quantity && task.quantity > 0 ? ((task.quantityDone || 0) / task.quantity) * 100 : 0;
              return (
              <TableRow 
                key={task.id}
                data-state={selectedTaskIds.includes(task.id) ? "selected" : ""}
                onClick={() => router.push(`/projects/${projectId}/work-scopes/${workScopeId}/tasks/${task.id}`)}
                className="cursor-pointer"
              >
                 {canManage && (
                    <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selectedTaskIds.includes(task.id)}
                      onCheckedChange={(checked) => handleSelect(task.id, !!checked)}
                      aria-label={`Select task "${task.name}"`}
                    />
                  </TableCell>
                 )}
                <TableCell className="font-medium">
                  {task.name}
                </TableCell>
                {columnVisibility.status && 
                  <TableCell>
                    <Badge variant="outline" className={cn('font-semibold', statusStyles[task.status])}>
                      {task.status}
                    </Badge>
                  </TableCell>
                }
                {columnVisibility.priority &&
                  <TableCell>
                    <Badge variant="outline" className={cn('font-semibold', priorityStyles[task.priority])}>
                      {task.priority}
                    </Badge>
                  </TableCell>
                }
                {columnVisibility.progress &&
                  <TableCell>
                    {task.quantity && task.quantity > 0 ? (
                      <div className="flex items-center gap-2">
                        <Progress value={quantityPercentage} className="h-2 w-20" />
                        <span className="text-xs text-muted-foreground">{quantityPercentage.toFixed(0)}%</span>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">N/A</span>
                    )}
                  </TableCell>
                }
                {columnVisibility.dueDate && <TableCell>{format(new Date(task.dueDate), 'MMM dd, yyyy')}</TableCell>}
                {columnVisibility.loggedHours && <TableCell>{task.loggedHours?.toFixed(2) ?? '0.00'}</TableCell>}
                {columnVisibility.quantity &&
                  <TableCell className="text-right">
                    {task.quantity ? `${task.quantityDone || 0} / ${task.quantity}` : (task.quantityDone || '-')}
                  </TableCell>
                }
              </TableRow>
            )})}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
