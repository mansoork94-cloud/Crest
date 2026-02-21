'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, ArrowUp, ArrowDown, Columns } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { GeneralTask, TaskStatus, TaskPriority } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";
import { Checkbox } from '@/components/ui/checkbox';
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
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const priorityStyles: Record<TaskPriority, string> = {
  High: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
  Medium: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
  Low: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
};

const statusStyles: Record<TaskStatus, string> = {
  'Done': 'bg-primary/10 text-primary',
  'In Progress': 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
  'To-do': 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

export default function GeneralTasksPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  
  type SortableKey = keyof Omit<GeneralTask, 'members'> | 'members';
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    client: true,
    project: true,
    members: true,
    dueDate: true,
    createdAt: true,
    priority: true,
    status: true,
  });

  useEffect(() => {
    if (profile?.dashboardSettings?.generalTaskColumns) {
      setColumnVisibility(profile.dashboardSettings.generalTaskColumns);
    }
  }, [profile]);

  const handleColumnVisibilityChange = (key: keyof typeof columnVisibility, value: boolean) => {
    if (!profile || !firestore) return;

    const newVisibility = {
        ...columnVisibility,
        [key]: value,
    };
    setColumnVisibility(newVisibility);

    const userDocRef = doc(firestore, 'users', profile.uid);
    updateDocumentNonBlocking(userDocRef, {
        'dashboardSettings.generalTaskColumns': newVisibility,
    });
  };

  const generalTasksCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'generalTasks');
  }, [firestore]);

  const { data: tasks, isLoading: isTasksLoading } = useCollection<GeneralTask>(generalTasksCollection);
  
  const visibleTasks = useMemo(() => {
    if (!tasks || !profile) return [];
    if (profile.role === 'admin' || profile.role === 'manager') {
        return tasks;
    }
    return tasks.filter(task => {
        const isMember = task.memberUids?.includes(profile.uid);
        const isAssistant = task.assistanceUids?.includes(profile.uid);
        return isMember || isAssistant;
    });
  }, [tasks, profile]);

  const filteredTasks = useMemo(() => {
    if (!visibleTasks) return [];
    if (!searchTerm) return visibleTasks;

    const lowercasedFilter = searchTerm.toLowerCase();

    return visibleTasks.filter(task => {
      return (
        task.title?.toLowerCase().includes(lowercasedFilter) ||
        task.description?.toLowerCase().includes(lowercasedFilter) ||
        task.members?.map(u => u.displayName).join(', ').toLowerCase().includes(lowercasedFilter) ||
        (task.clientName || '').toLowerCase().includes(lowercasedFilter) ||
        (task.projectName || '').toLowerCase().includes(lowercasedFilter)
      );
    });
  }, [visibleTasks, searchTerm]);
  
  const sortedTasks = useMemo(() => {
    let sortableItems = [...filteredTasks];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        let aValue, bValue;
        if (sortConfig.key === 'members') {
          aValue = a.members?.map(u => u.displayName).join(', ') || '';
          bValue = b.members?.map(u => u.displayName).join(', ') || '';
        } else {
            aValue = a[sortConfig.key as keyof GeneralTask] || '';
            bValue = b[sortConfig.key as keyof GeneralTask] || '';
        }
        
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
  }, [filteredTasks, sortConfig]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) {
        return null;
    }
    return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
  }

  const isLoading = isTasksLoading || isAuthLoading;
  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'staff', [profile]);
  const canBatchManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);


  const handleBatchDelete = async () => {
    if (!firestore || selectedTaskIds.length === 0) return;

    const batch = writeBatch(firestore);
    selectedTaskIds.forEach(taskId => {
        const taskDocRef = doc(firestore, 'generalTasks', taskId);
        batch.delete(taskDocRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedTaskIds.length} task(s) have been deleted.`
        });
        setSelectedTaskIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Batch Delete Failed',
            description: error.message,
        });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedTaskIds(sortedTasks?.map(t => t.id) || []);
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
  const allSelected = sortedTasks && sortedTasks.length > 0 && numSelected === sortedTasks.length;
  const isIndeterminate = numSelected > 0 && numSelected < (sortedTasks?.length || 0);

  const visibleColumns = Object.keys(columnVisibility).filter(key => columnVisibility[key as keyof typeof columnVisibility]);
  const colSpan = (canBatchManage ? 1 : 0) + 1 + visibleColumns.length;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">General Tasks</h1>
        {canManage && (
          <Button asChild>
            <Link href="/general-tasks/new">
              <PlusCircle />
              Create General Task
            </Link>
          </Button>
        )}
      </div>

      {canBatchManage && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} task{numSelected > 1 ? 's' : ''} selected</span>
            <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
            </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Task Management</CardTitle>
              <CardDescription>
                Manage all general tasks not assigned to a project.
              </CardDescription>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <Columns className="mr-2 h-4 w-4" />
                  Columns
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
                    onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                  >
                    {key === 'dueDate' ? 'Due Date' : key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <>
              <div className="flex items-center py-4">
                  <div className="relative w-full max-w-sm">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                          placeholder="Search by title, assignee, client, project..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    {canBatchManage && (
                      <TableHead className="w-[50px] px-4">
                        <Checkbox
                          checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                          onCheckedChange={handleSelectAll}
                          aria-label="Select all tasks"
                        />
                      </TableHead>
                    )}
                    <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                    {columnVisibility.client && <TableHead className="hidden lg:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>}
                    {columnVisibility.project && <TableHead className="hidden lg:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('projectName')}>Project {getSortIndicator('projectName')}</Button></TableHead>}
                    {columnVisibility.members && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('members')}>Assign Members {getSortIndicator('members')}</Button></TableHead>}
                    {columnVisibility.dueDate && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('dueDate')}>Due Date {getSortIndicator('dueDate')}</Button></TableHead>}
                    {columnVisibility.createdAt && <TableHead className="hidden xl:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('createdAt')}>Created At {getSortIndicator('createdAt')}</Button></TableHead>}
                    {columnVisibility.priority && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('priority')}>Priority {getSortIndicator('priority')}</Button></TableHead>}
                    {columnVisibility.status && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedTasks && sortedTasks.length > 0 ? (
                    sortedTasks.map(task => {
                      const currentUserTaskRole = task.members?.find(m => m.uid === profile?.uid)?.role;
                      const isAssignedAssistant = task.assistanceUids?.includes(profile?.uid || '');
                      const canAccess = canManage || currentUserTaskRole || isAssignedAssistant;
                      return (
                      <TableRow 
                        key={task.id} 
                        data-state={selectedTaskIds.includes(task.id) ? "selected" : ""}
                        onClick={() => canAccess && router.push(`/general-tasks/${task.id}/edit`)}
                        className={canAccess ? "cursor-pointer" : ""}
                      >
                        {canBatchManage && (
                          <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedTaskIds.includes(task.id)}
                              onCheckedChange={(checked) => handleSelect(task.id, !!checked)}
                              aria-label={`Select task ${task.title}`}
                            />
                          </TableCell>
                        )}
                        <TableCell className="font-medium">{task.title}</TableCell>
                        {columnVisibility.client && <TableCell className="hidden lg:table-cell">{task.clientName || 'N/A'}</TableCell>}
                        {columnVisibility.project && <TableCell className="hidden lg:table-cell">{task.projectName || 'N/A'}</TableCell>}
                        {columnVisibility.members && <TableCell className="hidden md:table-cell">{task.members?.map(u => u.displayName).join(', ') || 'N/A'}</TableCell>}
                        {columnVisibility.dueDate && <TableCell className="hidden md:table-cell">{format(new Date(task.dueDate), 'MMM dd, yyyy')}</TableCell>}
                        {columnVisibility.createdAt && <TableCell className="hidden xl:table-cell">{task.createdAt ? format(new Date(task.createdAt), 'MMM dd, yyyy') : 'N/A'}</TableCell>}
                        {columnVisibility.priority && 
                          <TableCell className="hidden md:table-cell">
                            <Badge variant="outline" className={cn(priorityStyles[task.priority])}>{task.priority}</Badge>
                          </TableCell>
                        }
                        {columnVisibility.status && 
                          <TableCell>
                            <Badge variant="outline" className={cn(statusStyles[task.status])}>{task.status}</Badge>
                          </TableCell>
                        }
                      </TableRow>
                    )})
                  ) : (
                    <TableRow>
                      <TableCell colSpan={colSpan} className="text-center h-24">
                        {searchTerm ? 'No results found.' : 'No general tasks found.'}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {numSelected} selected task(s). This action cannot be undone.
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
    </div>
  );
}
