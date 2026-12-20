'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';

import { isAssignedToRecord } from '@/lib/access-filter';
import { ModuleRemindButton } from '@/components/reminders/module-remind-button';

import { useState, useMemo, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { 
  Plus, 
  Trash2, 
  Search, 
  ArrowUp, 
  ArrowDown, 
  Columns, 
  ClipboardList, 
  CheckCircle2, 
  Clock, 
  ListTodo, 
  AlertCircle, 
  Building2, 
  FolderKanban, 
  Users, 
  Tag, 
  Activity,
  RotateCcw
} from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const priorityBadgeStyles: Record<TaskPriority, string> = {
  High: 'bg-rose-50 text-rose-800 border-rose-200/80',
  Medium: 'bg-amber-50 text-amber-800 border-amber-200/80',
  Low: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
};

const statusBadgeStyles: Record<TaskStatus | 'Deleted', string> = {
  'Done': 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  'In Progress': 'bg-amber-50 text-amber-800 border-amber-200/80',
  'To-do': 'bg-blue-50 text-blue-700 border-blue-200/80',
  'Deleted': 'bg-rose-50 text-rose-700 border-rose-200/80',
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

  const DEFAULT_COLUMNS = {
    client: false,
    project: false,
    members: false,
    taskDate: true,
    dueDate: true,
    createdAt: true,
    priority: true,
    status: true,
  };

  const [columnVisibility, setColumnVisibility] = useState(DEFAULT_COLUMNS);

  useEffect(() => {
    if (!profile?.uid) return;
    const savedFromDb = profile.dashboardSettings?.generalTaskColumns;
    if (savedFromDb && typeof savedFromDb === 'object') {
      setColumnVisibility({ ...DEFAULT_COLUMNS, ...savedFromDb });
      return;
    }
    try {
      const localRaw = localStorage.getItem(`crest_general_task_cols_${profile.uid}`);
      if (localRaw) {
        const parsed = JSON.parse(localRaw);
        if (parsed && typeof parsed === 'object') {
          setColumnVisibility({ ...DEFAULT_COLUMNS, ...parsed });
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setColumnVisibility(DEFAULT_COLUMNS);
  }, [profile?.uid, profile?.dashboardSettings?.generalTaskColumns]);

  const handleColumnVisibilityChange = (key: keyof typeof columnVisibility, value: boolean) => {
    if (!profile || !firestore) return;

    const newVisibility = {
      ...columnVisibility,
      [key]: value,
    };
    setColumnVisibility(newVisibility);

    try {
      localStorage.setItem(`crest_general_task_cols_${profile.uid}`, JSON.stringify(newVisibility));
    } catch {
      // ignore storage errors
    }

    const userDocRef = doc(firestore, 'users', profile.uid);
    updateDocumentNonBlocking(userDocRef, {
      dashboardSettings: {
        ...(profile.dashboardSettings || {}),
        generalTaskColumns: newVisibility,
      },
    });
  };

  const generalTasksCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'generalTasks');
  }, [firestore]);

  const { data: tasks, isLoading: isTasksLoading } = useCollection<GeneralTask>(generalTasksCollection);
  
  const visibleTasks = useMemo(() => {
    if (!tasks || !profile) return [];
    return tasks.filter(task => isAssignedToRecord(task, profile));
  }, [tasks, profile]);

  const filteredTasks = useMemo(() => {
    if (!visibleTasks) return [];
    if (!searchTerm) return visibleTasks;

    const lower = searchTerm.toLowerCase();

    return visibleTasks.filter(task => {
      return (
        task.title?.toLowerCase().includes(lower) ||
        task.description?.toLowerCase().includes(lower) ||
        task.members?.map(u => u.displayName).join(', ').toLowerCase().includes(lower) ||
        (task.clientName || '').toLowerCase().includes(lower) ||
        (task.projectName || '').toLowerCase().includes(lower) ||
        (task.status || '').toLowerCase().includes(lower) ||
        (task.priority || '').toLowerCase().includes(lower)
      );
    });
  }, [visibleTasks, searchTerm]);
  
  const sortedTasks = useMemo(() => {
    let items = [...filteredTasks];
    if (sortConfig !== null) {
      items.sort((a, b) => {
        let aValue: any, bValue: any;
        if (sortConfig.key === 'members') {
          aValue = a.members?.map(u => u.displayName).join(', ') || '';
          bValue = b.members?.map(u => u.displayName).join(', ') || '';
        } else {
          aValue = (a as any)[sortConfig.key] || '';
          bValue = (b as any)[sortConfig.key] || '';
        }
        
        if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      });
    }
    return items;
  }, [filteredTasks, sortConfig]);

  const { activeTasks, todoTasks, inProgressTasks, doneTasks, deletedTasks, nonDeletedTasks, highPriorityTasks } = useMemo(() => {
    const active: GeneralTask[] = [];
    const todo: GeneralTask[] = [];
    const inProgress: GeneralTask[] = [];
    const done: GeneralTask[] = [];
    const deleted: GeneralTask[] = [];
    const nonDeleted: GeneralTask[] = [];
    const high: GeneralTask[] = [];

    sortedTasks.forEach(task => {
      if (task.status === 'Deleted') {
        deleted.push(task);
        return;
      }
      nonDeleted.push(task);
      if (task.priority === 'High') {
        high.push(task);
      }
      if (task.status === 'Done') {
        done.push(task);
      } else if (task.status === 'In Progress') {
        inProgress.push(task);
        active.push(task);
      } else { // 'To-do'
        todo.push(task);
        active.push(task);
      }
    });

    return { 
      activeTasks: active, 
      todoTasks: todo, 
      inProgressTasks: inProgress, 
      doneTasks: done,
      deletedTasks: deleted,
      nonDeletedTasks: nonDeleted,
      highPriorityTasks: high,
    };
  }, [sortedTasks]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending' 
      ? <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" /> 
      : <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />;
  };

  const isLoading = isTasksLoading || isAuthLoading;
  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'project staff' || profile?.role === 'office-staff' || profile?.role === 'sales', [profile]);
  const canBatchManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);
  const canCreate = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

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

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-44 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const renderTaskTable = (taskList: GeneralTask[]) => {
    const allInTabSelected = taskList.length > 0 && taskList.every(t => selectedTaskIds.includes(t.id));
    const isTabIndeterminate = taskList.some(t => selectedTaskIds.includes(t.id)) && !allInTabSelected;

    let colSpan = 2; // Title + Status
    if (canBatchManage) colSpan++;
    if (columnVisibility.client) colSpan++;
    if (columnVisibility.project) colSpan++;
    if (columnVisibility.members) colSpan++;
    if (columnVisibility.taskDate) colSpan++;
    if (columnVisibility.dueDate) colSpan++;
    if (columnVisibility.createdAt) colSpan++;
    if (columnVisibility.priority) colSpan++;

    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              {canBatchManage && (
                <TableHead className="w-[45px] py-2.5 pl-4 h-9">
                  <Checkbox
                    checked={allInTabSelected ? true : isTabIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAllInTab(taskList)}
                    aria-label="Select all tasks in this tab"
                    className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                  />
                </TableHead>
              )}
              <TableHead className="py-2.5 pl-4 h-9">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => requestSort('title')} 
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Task Subject
                  {getSortIndicator('title')}
                </Button>
              </TableHead>

              {columnVisibility.client && (
                <TableHead className="py-2.5 hidden sm:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('clientName')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Client
                    {getSortIndicator('clientName')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.project && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('projectName')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Project
                    {getSortIndicator('projectName')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.members && (
                <TableHead className="py-2.5 hidden lg:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('members')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Assigned Members
                    {getSortIndicator('members')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.taskDate && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('taskDate')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Task Date
                    {getSortIndicator('taskDate')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.dueDate && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('dueDate')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Due Date
                    {getSortIndicator('dueDate')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.createdAt && (
                <TableHead className="py-2.5 hidden xl:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('createdAt')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Created At
                    {getSortIndicator('createdAt')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.priority && (
                <TableHead className="py-2.5 hidden sm:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('priority')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Priority
                    {getSortIndicator('priority')}
                  </Button>
                </TableHead>
              )}

              <TableHead className="py-2.5 pr-5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider text-right h-9">
                Status
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {taskList.length > 0 ? (
              taskList.map(task => {
                const membersList = Array.isArray(task.members) ? task.members : [];
                const canAccess = canManage || isAssignedToRecord(task, profile);
                const isSelected = selectedTaskIds.includes(task.id);
                const initial = task.title ? task.title.charAt(0).toUpperCase() : 'G';

                const membersStr = membersList.length > 0
                  ? membersList.map(u => u.displayName).filter(Boolean).join(', ')
                  : '';

                return (
                  <TableRow 
                    key={task.id} 
                    data-state={isSelected ? "selected" : undefined}
                    onClick={() => canAccess && router.push(`/general-tasks/${task.id}/edit`)}
                    className={`border-b border-gray-100/80 group transition-colors ${canAccess ? 'cursor-pointer hover:bg-[#f8fbf9]' : ''}`}
                  >
                    {canBatchManage && (
                      <TableCell className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(checked) => handleSelect(task.id, !!checked)}
                          aria-label={`Select task ${task.title}`}
                          className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                        />
                      </TableCell>
                    )}

                    <TableCell className="py-3 pl-4">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                          {initial}
                        </div>
                        <div>
                          <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors block">
                            {task.title}
                          </span>
                          <span className="text-[10px] text-gray-400 sm:hidden block truncate max-w-[180px]">
                            {task.clientName || 'General'}
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    {columnVisibility.client && (
                      <TableCell className="py-3 hidden sm:table-cell text-xs font-semibold text-gray-800">
                        {task.clientName ? (
                          <div className="flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                            <span className="truncate max-w-[160px]">{task.clientName}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                    )}

                    {columnVisibility.project && (
                      <TableCell className="py-3 hidden md:table-cell text-xs text-gray-700 font-medium">
                        {task.projectName ? (
                          <div className="flex items-center gap-1.5">
                            <FolderKanban className="h-3.5 w-3.5 text-[#52ab76] shrink-0" />
                            <span className="truncate max-w-[160px]">{task.projectName}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                    )}

                    {columnVisibility.members && (
                      <TableCell className="py-3 hidden lg:table-cell text-xs text-gray-700 font-medium max-w-xs truncate">
                        {membersStr ? (
                          <div className="flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 text-[#52ab76] shrink-0" />
                            <span className="truncate">{membersStr}</span>
                          </div>
                        ) : (
                          <span className="italic text-gray-400 text-xs">Unassigned</span>
                        )}
                      </TableCell>
                    )}

                    {columnVisibility.taskDate && (
                      <TableCell className="py-3 hidden md:table-cell text-xs text-gray-600 font-medium">
                        {task.taskDate ? format(new Date(task.taskDate), 'MMM dd, yyyy') : 'N/A'}
                      </TableCell>
                    )}

                    {columnVisibility.dueDate && (
                      <TableCell className="py-3 hidden md:table-cell text-xs text-gray-600 font-medium">
                        {task.dueDate ? format(new Date(task.dueDate), 'MMM dd, yyyy') : 'N/A'}
                      </TableCell>
                    )}

                    {columnVisibility.createdAt && (
                      <TableCell className="py-3 hidden xl:table-cell text-xs text-gray-500 font-medium">
                        {task.createdAt ? format(new Date(task.createdAt), 'MMM dd, yyyy') : 'N/A'}
                      </TableCell>
                    )}

                    {columnVisibility.priority && (
                      <TableCell className="py-3 hidden sm:table-cell">
                        <Badge variant="outline" className={`text-[10px] font-semibold border px-2.5 py-0.5 rounded-full ${priorityBadgeStyles[task.priority] || 'bg-gray-50 text-gray-700 border-gray-200'}`}>
                          {task.priority} Priority
                        </Badge>
                      </TableCell>
                    )}

                    <TableCell className="py-3 pr-5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Badge variant="outline" className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${statusBadgeStyles[task.status] || 'bg-gray-100 text-gray-800'}`}>
                          {task.status === 'Done' && <CheckCircle2 className="h-3 w-3" />}
                          {task.status === 'In Progress' && <Clock className="h-3 w-3" />}
                          {task.status === 'To-do' && <ListTodo className="h-3 w-3" />}
                          {task.status === 'Deleted' && <Trash2 className="h-3 w-3" />}
                          {task.status}
                        </Badge>
                        {task.status === 'Deleted' && canBatchManage && firestore && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateDocumentNonBlocking(doc(firestore, 'generalTasks', task.id), { status: 'To-do' });
                              toast({ title: 'Task Restored', description: `"${task.title}" moved back to To-do.` });
                            }}
                            className="h-7 px-2 text-[11px] font-semibold rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 gap-1"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restore
                          </Button>
                        )}
                        {canBatchManage &&
                          !['done', 'completed', 'cancelled', 'closed', 'deleted'].includes(
                            String(task.status || '').toLowerCase()
                          ) && <ModuleRemindButton module="generalTasks" itemId={task.id} compact />}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-center py-10">
                  <div className="flex flex-col items-center justify-center space-y-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                      <ClipboardList className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-gray-900">No general tasks found</p>
                      <p className="text-xs text-gray-500">
                        {searchTerm ? 'No tasks match your search criteria.' : 'No general tasks have been created yet.'}
                      </p>
                    </div>
                    {canCreate && !searchTerm && (
                      <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                        <Link href="/general-tasks/new">
                          <Plus className="mr-1 h-3.5 w-3.5" /> Create Task
                        </Link>
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    );
  };

  const numSelected = selectedTaskIds.length;

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <PageHeroBanner
        title="General Tasks"
        subtitle="Manage, assign, and track general operational tasks and deliverables across teams."
        badge={`${visibleTasks.length} Total`}
        icon={<ListTodo className="h-5 w-5" />}
        actions={
          <>
            {canBatchManage &&
              visibleTasks.some(
                (t) => !['done', 'completed', 'cancelled', 'closed'].includes(String(t.status || '').toLowerCase())
              ) && (
                <ModuleRemindButton
                  module="generalTasks"
                  pendingCount={
                    visibleTasks.filter(
                      (t) => !['done', 'completed', 'cancelled', 'closed'].includes(String(t.status || '').toLowerCase())
                    ).length
                  }
                />
              )}
            {canCreate && (
              <Button asChild className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all">
                <Link href="/general-tasks/new">
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Create General Task
                </Link>
              </Button>
            )}
          </>
        }
      />

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active Tasks</p>
              <p className="text-xl font-bold text-gray-900">{activeTasks.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <ListTodo className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">In Progress</p>
              <p className="text-xl font-bold text-amber-700">{inProgressTasks.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <Activity className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Completed Tasks</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{doneTasks.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">High Priority</p>
              <p className="text-xl font-bold text-rose-700">{highPriorityTasks.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
              <AlertCircle className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Batch Actions Bar (Admin/Manager) */}
      {canBatchManage && numSelected > 0 && (
        <div className="flex items-center justify-between bg-emerald-50/80 border border-emerald-200/80 px-4 py-2.5 rounded-xl shadow-2xs">
          <div className="flex items-center gap-2">
            <Badge className="bg-[#52ab76] text-white font-bold rounded-md px-2 py-0.5 text-xs">
              {numSelected} Selected
            </Badge>
            <span className="text-xs font-semibold text-[#2e5b3e]">
              task{numSelected > 1 ? 's' : ''} selected for batch management
            </span>
          </div>
          <Button 
            variant="destructive" 
            size="sm" 
            onClick={() => setShowBatchDeleteConfirm(true)}
            className="h-8 text-xs font-bold rounded-lg px-3 gap-1.5 shadow-2xs"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Selected
          </Button>
        </div>
      )}

      {/* Main Table Card */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs defaultValue="active">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto overflow-x-auto justify-start">
                <TabsTrigger value="active" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <ListTodo className="h-3.5 w-3.5" />
                  Active
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {activeTasks.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="todo" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <ClipboardList className="h-3.5 w-3.5" />
                  To-do
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-blue-50 text-blue-700">
                    {todoTasks.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="inProgress" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Clock className="h-3.5 w-3.5" />
                  In Progress
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-amber-50 text-amber-700">
                    {inProgressTasks.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="done" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Done
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {doneTasks.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="all" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Tag className="h-3.5 w-3.5" />
                  All
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-gray-100 text-gray-700">
                    {nonDeletedTasks.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="deleted" className="data-[state=active]:bg-white data-[state=active]:text-rose-700 data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Trash2 className="h-3.5 w-3.5" />
                  Deleted
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-rose-50 text-rose-700">
                    {deletedTasks.length}
                  </Badge>
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    placeholder="Search by title, client, member..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                  />
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9 rounded-lg text-xs gap-1.5 border-gray-200 font-medium shrink-0">
                      <Columns className="h-3.5 w-3.5" /> Columns
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="rounded-xl">
                    <DropdownMenuLabel className="text-xs font-bold">Toggle columns</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {Object.keys(columnVisibility).map((key) => (
                      <DropdownMenuCheckboxItem
                        key={key}
                        className="capitalize text-xs rounded-lg"
                        checked={(columnVisibility as any)[key]}
                        onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                      >
                        {key === 'taskDate' ? 'Task Date' : key === 'dueDate' ? 'Due Date' : key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="active" className="m-0">
              {renderTaskTable(activeTasks)}
            </TabsContent>

            <TabsContent value="todo" className="m-0">
              {renderTaskTable(todoTasks)}
            </TabsContent>

            <TabsContent value="inProgress" className="m-0">
              {renderTaskTable(inProgressTasks)}
            </TabsContent>

            <TabsContent value="done" className="m-0">
              {renderTaskTable(doneTasks)}
            </TabsContent>

            <TabsContent value="all" className="m-0">
              {renderTaskTable(nonDeletedTasks)}
            </TabsContent>

            <TabsContent value="deleted" className="m-0">
              {renderTaskTable(deletedTasks)}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      {/* Batch Delete Confirmation Modal */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-gray-900">Confirm Batch Delete</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-500">
              Are you sure you want to permanently delete {numSelected} selected task{numSelected > 1 ? 's' : ''}? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg text-xs font-semibold">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white">
              Delete Tasks
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
