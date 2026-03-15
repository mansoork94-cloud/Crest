'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, ArrowUp, ArrowDown, Columns, ClipboardList, CheckCircle2 } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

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
  const [activeTab, setActiveTab] = useState('open');
  
  type SortableKey = keyof Omit<GeneralTask, 'members'> | 'members';
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    client: true,
    project: true,
    members: true,
    taskDate: true,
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
            aValue = (a as any)[sortConfig.key] || '';
            bValue = (b as any)[sortConfig.key] || '';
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

  const { openTasks, doneTasks } = useMemo(() => {
    const open: GeneralTask[] = [];
    const done: GeneralTask[] = [];
    sortedTasks.forEach(task => {
      if (task.status === 'Done') {
        done.push(task);
      } else {
        open.push(task);
      }
    });
    return { openTasks: open, doneTasks: done };
  }, [sortedTasks]);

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

  const handleSelectAllInTab = (taskList: GeneralTask[]) => (checked: boolean | 'indeterminate') => {
    const ids = taskList.map(t => t.id);
    if (checked === true) {
      setSelectedTaskIds(prev => [...new Set([...prev, ...ids])]);
    } else {
      setSelectedTaskIds(prev => prev.filter(id => !ids.includes(id)));
    }
  };

  const handleSelect = (taskId: string, checked: boolean) => {
    setSelectedTaskIds(prev =>
      checked ? [...prev, taskId] : prev.filter(id => id !== taskId)
    );
  };

  const renderTaskTable = (taskList: GeneralTask[]) => {
    const allInTabSelected = taskList.length > 0 && taskList.every(t => selectedTaskIds.includes(t.id));
    const isTabIndeterminate = taskList.some(t => selectedTaskIds.includes(t.id)) && !allInTabSelected;
    const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
    const colSpan = (canBatchManage ? 1 : 0) + 1 + visibleColumnsCount;

    return (
      <Table>
        <TableHeader className="bg-primary/10">
          <TableRow>
            {canBatchManage && (
              <TableHead className="w-[50px] px-4">
                <Checkbox
                  checked={allInTabSelected ? true : isTabIndeterminate ? 'indeterminate' : false}
                  onCheckedChange={handleSelectAllInTab(taskList)}
                  aria-label="Select all tasks in this tab"
                />
              </TableHead>
            )}
            <TableHead className="font-bold"><Button variant="ghost" className="p-0 hover:bg-transparent font-bold" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
            {columnVisibility.client && <TableHead className="hidden lg:table-cell font-bold"><Button variant="ghost" className="p-0 hover:bg-transparent font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>}
            {columnVisibility.project && <TableHead className="hidden lg:table-cell font-bold"><Button variant="ghost" className="p-0 hover:bg-transparent font-bold" onClick={() => requestSort('projectName')}>Project {getSortIndicator('projectName')}</Button></TableHead>}
            {columnVisibility.members && <TableHead className="hidden md:table-cell font-bold"><Button variant="ghost" className="p-0 hover:bg-transparent font-bold" onClick={() => requestSort('members')}>Assign Members {getSortIndicator('members')}</Button></TableHead>}
            {columnVisibility.taskDate && <TableHead className="hidden md:table-cell font-bold"><Button variant="ghost" className="p-0 hover:bg-transparent font-bold" onClick={() => requestSort('taskDate')}>Task Date {getSortIndicator('taskDate')}</Button></TableHead>}
            {columnVisibility.dueDate && <TableHead className="hidden md:table-cell font-bold"><Button variant="ghost" className="p-0 hover:bg-transparent font-bold" onClick={() => requestSort('dueDate')}>Due Date {getSortIndicator('dueDate')}</Button></TableHead>}
            {columnVisibility.createdAt && <TableHead className="hidden xl:table-cell font-bold"><Button variant="ghost" className="p-0 hover:bg-transparent font-bold" onClick={() => requestSort('createdAt')}>Created At {getSortIndicator('createdAt')}</Button></TableHead>}
            {columnVisibility.priority && <TableHead className="hidden md:table-cell font-bold"><Button variant="ghost" className="p-0 hover:bg-transparent font-bold" onClick={() => requestSort('priority')}>Priority {getSortIndicator('priority')}</Button></TableHead>}
            {columnVisibility.status && <TableHead className="font-bold"><Button variant="ghost" className="p-0 hover:bg-transparent font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {taskList.length > 0 ? (
            taskList.map(task => {
              const currentUserTaskRole = task.members?.find(m => m.uid === profile?.uid)?.role;
              const isAssignedAssistant = task.assistanceUids?.includes(profile?.uid || '');
              const canAccess = canManage || currentUserTaskRole || isAssignedAssistant;
              return (
              <TableRow 
                key={task.id} 
                data-state={selectedTaskIds.includes(task.id) ? "selected" : ""}
                onClick={() => canAccess && router.push(`/general-tasks/${task.id}/edit`)}
                className={cn(canAccess ? "cursor-pointer hover:bg-primary/5 transition-colors" : "")}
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
                {columnVisibility.taskDate && <TableCell className="hidden md:table-cell">{task.taskDate ? format(new Date(task.taskDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>}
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
                {searchTerm ? 'No results found.' : 'No tasks in this category.'}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    );
  };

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

      {canBatchManage && selectedTaskIds.length > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{selectedTaskIds.length} task{selectedTaskIds.length > 1 ? 's' : ''} selected</span>
            <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
            </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Task Management</CardTitle>
          <CardDescription>
            Manage all general tasks not assigned to a project.
          </CardDescription>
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

              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
                    <TabsList className="grid w-full grid-cols-2 max-w-[400px] bg-muted p-1">
                        <TabsTrigger 
                            value="open" 
                            className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                        >
                            <ClipboardList className="h-4 w-4" />
                            Open
                            <Badge variant="secondary" className="ml-1 h-5 px-1.5 bg-background/20 text-inherit border-none">{openTasks.length}</Badge>
                        </TabsTrigger>
                        <TabsTrigger 
                            value="done" 
                            className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                        >
                            <CheckCircle2 className="h-4 w-4" />
                            Done
                            <Badge variant="secondary" className="ml-1 h-5 px-1.5 bg-background/20 text-inherit border-none">{doneTasks.length}</Badge>
                        </TabsTrigger>
                    </TabsList>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline">
                                <Columns className="mr-2 h-4 w-4" /> Columns
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {Object.keys(columnVisibility).map((key) => (
                                <DropdownMenuCheckboxItem
                                    key={key}
                                    className="capitalize"
                                    checked={(columnVisibility as any)[key]}
                                    onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                                >
                                    {key === 'taskDate' ? 'Task Date' : key === 'dueDate' ? 'Due Date' : key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                                </DropdownMenuCheckboxItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
                <TabsContent value="open" className="mt-0">
                  <div className="rounded-md border overflow-hidden">
                    {renderTaskTable(openTasks)}
                  </div>
                </TabsContent>
                <TabsContent value="done" className="mt-0">
                  <div className="rounded-md border overflow-hidden">
                    {renderTaskTable(doneTasks)}
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {selectedTaskIds.length} selected task(s). This action cannot be undone.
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
