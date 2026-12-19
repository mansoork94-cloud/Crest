'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useState, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Plus,
  Trash2,
  Edit,
  ArrowLeft,
  Loader2,
  Wrench,
  ClipboardList,
  Search,
  X,
  Clock,
  Layers,
  GripVertical,
} from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import type { WorkScopeTemplate, TaskTemplate } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const workScopeTemplateSchema = z.object({
  name: z.string().min(1, 'Scope name is required'),
  description: z.string().optional(),
});

const taskTemplateSchema = z.object({
  name: z.string().min(1, 'Task name is required'),
  workScopeTemplateName: z.string().min(1, 'Work scope is required'),
  defaultMinutesPerQty: z.coerce.number().min(0, 'Must be 0 or greater').optional(),
});

const ALL_SCOPES_KEY = '__ALL__';

function SortableTaskTemplateRow({
  task,
  index,
  canDrag,
  showScopeColumn,
  onSelectScope,
  onEdit,
  onDelete,
}: {
  task: TaskTemplate;
  index: number;
  canDrag: boolean;
  showScopeColumn: boolean;
  onSelectScope: (scopeName: string) => void;
  onEdit: (task: TaskTemplate) => void;
  onDelete: (task: TaskTemplate) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: !canDrag,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : 0,
    position: 'relative' as const,
  };

  return (
    <TableRow
      ref={setNodeRef}
      style={style}
      className={cn(
        'hover:bg-emerald-50/40 transition-colors group',
        isDragging && 'bg-emerald-50 shadow-md opacity-95'
      )}
    >
      {canDrag && (
        <TableCell className="py-2.5 pl-3 pr-1 w-10">
          <div className="flex items-center gap-1">
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="p-1 rounded-md text-gray-400 hover:text-[#1d442d] hover:bg-emerald-100/70 cursor-grab active:cursor-grabbing touch-none"
              title="Drag to reorder"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
            <span className="text-[10px] font-bold text-gray-400 w-4 text-center">{index + 1}</span>
          </div>
        </TableCell>
      )}
      <TableCell className={cn('py-2.5 text-xs font-semibold text-gray-900', !canDrag && 'pl-4')}>
        {task.name}
      </TableCell>
      {showScopeColumn && (
        <TableCell className="py-2.5">
          <button
            type="button"
            onClick={() => onSelectScope(task.workScopeTemplateName)}
            className="inline-flex items-center rounded-full bg-emerald-50 hover:bg-emerald-100 text-[#2e5b3e] border border-emerald-200/70 px-2.5 py-0.5 text-[10px] font-bold transition-colors"
          >
            {task.workScopeTemplateName || 'Unassigned'}
          </button>
        </TableCell>
      )}
      <TableCell className="py-2.5 text-xs text-gray-600 font-medium whitespace-nowrap">
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3 w-3 text-gray-400" />
          {task.defaultMinutesPerQty || 0} min
        </span>
      </TableCell>
      <TableCell className="py-2.5 pr-4 text-right whitespace-nowrap">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onEdit(task)}
          className="h-7 w-7 rounded-lg text-gray-500 hover:text-[#1d442d] hover:bg-emerald-50"
          title="Edit task"
        >
          <Edit className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onDelete(task)}
          className="h-7 w-7 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
          title="Delete task"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </TableCell>
    </TableRow>
  );
}

export default function ManageWorkScopesAndTasksPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  // Selection & search state
  const [selectedScopeName, setSelectedScopeName] = useState<string>(ALL_SCOPES_KEY);
  const [scopeSearch, setScopeSearch] = useState('');
  const [taskSearch, setTaskSearch] = useState('');

  // Scope modal state (shared for Add & Edit)
  const [scopeDialogOpen, setScopeDialogOpen] = useState(false);
  const [editingScope, setEditingScope] = useState<WorkScopeTemplate | null>(null);
  const [scopeToDelete, setScopeToDelete] = useState<WorkScopeTemplate | null>(null);
  const [isDeletingScope, setIsDeletingScope] = useState(false);

  // Task modal state (shared for Add & Edit)
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskTemplate | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<TaskTemplate | null>(null);
  const [isDeletingTask, setIsDeletingTask] = useState(false);
  const [optimisticOrderByScope, setOptimisticOrderByScope] = useState<Record<string, string[]>>({});
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Collections
  const workScopeTemplatesCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'workScopeTemplates') : null),
    [firestore]
  );
  const { data: scopeTemplates, isLoading: isScopesLoading } =
    useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);

  const taskTemplatesCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'taskTemplates') : null),
    [firestore]
  );
  const { data: taskTemplates, isLoading: isTasksLoading } =
    useCollection<TaskTemplate>(taskTemplatesCollection);

  const isLoading = isScopesLoading || isTasksLoading;

  // Derived counts & sorted lists
  const taskCountByScope = useMemo(() => {
    const counts = new Map<string, number>();
    (taskTemplates || []).forEach((t) => {
      const key = (t.workScopeTemplateName || '').trim();
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [taskTemplates]);

  const sortedScopes = useMemo(() => {
    const list = [...(scopeTemplates || [])].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
    );
    if (!scopeSearch.trim()) return list;
    const q = scopeSearch.trim().toLowerCase();
    return list.filter(
      (s) =>
        (s.name || '').toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
    );
  }, [scopeTemplates, scopeSearch]);

  const canDragTasks = selectedScopeName !== ALL_SCOPES_KEY && !taskSearch.trim();

  const filteredTasks = useMemo(() => {
    let list = [...(taskTemplates || [])];
    if (selectedScopeName !== ALL_SCOPES_KEY) {
      list = list.filter((t) => (t.workScopeTemplateName || '').trim() === selectedScopeName);
    }
    if (taskSearch.trim()) {
      const q = taskSearch.trim().toLowerCase();
      list = list.filter(
        (t) =>
          (t.name || '').toLowerCase().includes(q) ||
          (t.workScopeTemplateName || '').toLowerCase().includes(q)
      );
    }

    const customIds = selectedScopeName !== ALL_SCOPES_KEY ? optimisticOrderByScope[selectedScopeName] : undefined;
    if (customIds && customIds.length > 0 && !taskSearch.trim()) {
      const idxMap = new Map(customIds.map((id, i) => [id, i]));
      return list.sort((a, b) => {
        const ai = idxMap.has(a.id) ? idxMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
        const bi = idxMap.has(b.id) ? idxMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
        if (ai !== bi) return ai - bi;
        return (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
      });
    }

    return list.sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (aTime !== bTime) return aTime - bTime;
      return (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
    });
  }, [taskTemplates, selectedScopeName, taskSearch, optimisticOrderByScope]);

  const handleTaskDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!firestore || !canDragTasks || !over || active.id === over.id) return;

    const oldIndex = filteredTasks.findIndex((t) => t.id === active.id);
    const newIndex = filteredTasks.findIndex((t) => t.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(filteredTasks, oldIndex, newIndex);
    const scopeKey = selectedScopeName;
    setOptimisticOrderByScope((prev) => ({
      ...prev,
      [scopeKey]: reordered.map((t) => t.id),
    }));

    setIsSavingOrder(true);
    try {
      // Persist order sequentially via createdAt so Create New Work Scope uses this exact order
      const baseMs = Date.now() - reordered.length * 1000;
      await Promise.all(
        reordered.map((t, idx) =>
          updateDoc(doc(firestore, 'taskTemplates', t.id), {
            createdAt: new Date(baseMs + idx * 1000).toISOString(),
          })
        )
      );
      toast({
        title: 'Task Order Saved',
        description: `Updated order for ${reordered.length} tasks in "${scopeKey}".`,
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Could Not Save Order',
        description: e?.message || 'Failed to update task order.',
      });
    } finally {
      setIsSavingOrder(false);
    }
  };

  const selectedScopeObj = useMemo(
    () => (scopeTemplates || []).find((s) => s.name === selectedScopeName) || null,
    [scopeTemplates, selectedScopeName]
  );

  // Forms
  const scopeForm = useForm<z.infer<typeof workScopeTemplateSchema>>({
    resolver: zodResolver(workScopeTemplateSchema),
    defaultValues: { name: '', description: '' },
  });

  const taskForm = useForm<z.infer<typeof taskTemplateSchema>>({
    resolver: zodResolver(taskTemplateSchema),
    defaultValues: { name: '', workScopeTemplateName: '', defaultMinutesPerQty: 0 },
  });

  useEffect(() => {
    if (scopeDialogOpen) {
      if (editingScope) {
        scopeForm.reset({
          name: editingScope.name || '',
          description: editingScope.description || '',
        });
      } else {
        scopeForm.reset({ name: '', description: '' });
      }
    }
  }, [scopeDialogOpen, editingScope, scopeForm]);

  useEffect(() => {
    if (taskDialogOpen) {
      if (editingTask) {
        taskForm.reset({
          name: editingTask.name || '',
          workScopeTemplateName: editingTask.workScopeTemplateName || '',
          defaultMinutesPerQty: editingTask.defaultMinutesPerQty ?? 0,
        });
      } else {
        taskForm.reset({
          name: '',
          workScopeTemplateName: selectedScopeName !== ALL_SCOPES_KEY ? selectedScopeName : '',
          defaultMinutesPerQty: 0,
        });
      }
    }
  }, [taskDialogOpen, editingTask, selectedScopeName, taskForm]);

  // Handlers: Scope
  const openAddScope = () => {
    setEditingScope(null);
    setScopeDialogOpen(true);
  };

  const openEditScope = (scope: WorkScopeTemplate) => {
    setEditingScope(scope);
    setScopeDialogOpen(true);
  };

  const handleScopeSubmit = async (values: z.infer<typeof workScopeTemplateSchema>) => {
    if (!firestore) return;
    const trimmedName = values.name.trim();
    const trimmedDesc = (values.description || '').trim();

    const duplicate = (scopeTemplates || []).some(
      (s) =>
        s.id !== editingScope?.id &&
        (s.name || '').trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Work Scope',
        description: `A work scope named "${trimmedName}" already exists.`,
      });
      return;
    }

    try {
      if (editingScope) {
        const oldName = editingScope.name;
        await updateDoc(doc(firestore, 'workScopeTemplates', editingScope.id), {
          name: trimmedName,
          description: trimmedDesc,
        });
        // Keep linked task templates synced if the scope was renamed
        if (oldName && oldName !== trimmedName) {
          const linkedTasks = (taskTemplates || []).filter(
            (t) => (t.workScopeTemplateName || '').trim() === oldName
          );
          await Promise.all(
            linkedTasks.map((t) =>
              updateDoc(doc(firestore, 'taskTemplates', t.id), {
                workScopeTemplateName: trimmedName,
              })
            )
          );
          if (selectedScopeName === oldName) {
            setSelectedScopeName(trimmedName);
          }
        }
        toast({ title: 'Work Scope Updated', description: `"${trimmedName}" saved.` });
      } else {
        await addDoc(collection(firestore, 'workScopeTemplates'), {
          name: trimmedName,
          description: trimmedDesc,
        });
        setSelectedScopeName(trimmedName);
        toast({ title: 'Work Scope Added', description: `"${trimmedName}" created.` });
      }
      setScopeDialogOpen(false);
      setEditingScope(null);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message || 'Failed to save work scope.' });
    }
  };

  const handleDeleteScope = async () => {
    if (!firestore || !scopeToDelete) return;
    setIsDeletingScope(true);
    try {
      await deleteDoc(doc(firestore, 'workScopeTemplates', scopeToDelete.id));
      if (selectedScopeName === scopeToDelete.name) {
        setSelectedScopeName(ALL_SCOPES_KEY);
      }
      toast({ title: 'Work Scope Deleted', description: `"${scopeToDelete.name}" removed.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsDeletingScope(false);
      setScopeToDelete(null);
    }
  };

  // Handlers: Task
  const openAddTask = () => {
    setEditingTask(null);
    setTaskDialogOpen(true);
  };

  const openEditTask = (task: TaskTemplate) => {
    setEditingTask(task);
    setTaskDialogOpen(true);
  };

  const handleTaskSubmit = async (values: z.infer<typeof taskTemplateSchema>) => {
    if (!firestore) return;
    const trimmedName = values.name.trim();
    const scopeName = values.workScopeTemplateName.trim();
    const mins = Number(values.defaultMinutesPerQty) || 0;

    try {
      if (editingTask) {
        await updateDoc(doc(firestore, 'taskTemplates', editingTask.id), {
          name: trimmedName,
          workScopeTemplateName: scopeName,
          defaultMinutesPerQty: mins,
        });
        toast({ title: 'Task Template Updated', description: `"${trimmedName}" saved.` });
      } else {
        await addDoc(collection(firestore, 'taskTemplates'), {
          name: trimmedName,
          workScopeTemplateName: scopeName,
          defaultMinutesPerQty: mins,
          createdAt: new Date().toISOString(),
        });
        setOptimisticOrderByScope((prev) => {
          const next = { ...prev };
          delete next[scopeName];
          return next;
        });
        toast({ title: 'Task Template Added', description: `"${trimmedName}" added to ${scopeName}.` });
      }
      setTaskDialogOpen(false);
      setEditingTask(null);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message || 'Failed to save task.' });
    }
  };

  const handleDeleteTask = async () => {
    if (!firestore || !taskToDelete) return;
    setIsDeletingTask(true);
    try {
      await deleteDoc(doc(firestore, 'taskTemplates', taskToDelete.id));
      toast({ title: 'Task Template Deleted', description: `"${taskToDelete.name}" removed.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsDeletingTask(false);
      setTaskToDelete(null);
    }
  };

  const allScopeNames = useMemo(
    () =>
      [...(scopeTemplates || [])]
        .map((s) => s.name)
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })),
    [scopeTemplates]
  );

  return (
    <div className="space-y-4 pb-10 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Work Scopes & Task Templates"
        subtitle="Select a work scope on the left to manage its pre-defined tasks and default durations on the right."
        badge={`${(scopeTemplates || []).length} Scopes • ${(taskTemplates || []).length} Tasks`}
        icon={<Wrench className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              asChild
              className="rounded-xl h-8 px-3 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
            >
              <Link href="/settings">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to Settings
              </Link>
            </Button>
            <Button
              type="button"
              onClick={openAddScope}
              className="rounded-xl h-8 px-3 text-xs font-bold bg-white/15 text-white border border-white/25 hover:bg-white/25 gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Scope
            </Button>
            <Button
              type="button"
              onClick={openAddTask}
              className="rounded-xl h-8 px-3.5 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Task
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Skeleton className="lg:col-span-4 h-[520px] rounded-xl" />
          <Skeleton className="lg:col-span-8 h-[520px] rounded-xl" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANEL: Work Scopes */}
          <Card className="lg:col-span-4 rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-[#edf6f0] text-[#2e5b3e]">
                    <Layers className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-gray-900">Work Scopes</CardTitle>
                    <CardDescription className="text-[11px] text-gray-500">
                      Click a scope to filter tasks
                    </CardDescription>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={openAddScope}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-bold bg-[#1d442d] hover:bg-[#163623] text-white gap-1"
                >
                  <Plus className="h-3 w-3" />
                  New
                </Button>
              </div>

              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-gray-400" />
                <Input
                  value={scopeSearch}
                  onChange={(e) => setScopeSearch(e.target.value)}
                  placeholder="Search work scopes..."
                  className="h-8 pl-8 text-xs rounded-lg bg-white border-gray-200"
                />
              </div>
            </CardHeader>

            <CardContent className="p-2 max-h-[620px] overflow-y-auto space-y-1">
              {/* All Tasks selector */}
              <button
                type="button"
                onClick={() => setSelectedScopeName(ALL_SCOPES_KEY)}
                className={cn(
                  'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors',
                  selectedScopeName === ALL_SCOPES_KEY
                    ? 'bg-[#1d442d] text-white shadow-xs'
                    : 'hover:bg-emerald-50/80 text-gray-800'
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ClipboardList
                    className={cn(
                      'h-3.5 w-3.5 shrink-0',
                      selectedScopeName === ALL_SCOPES_KEY ? 'text-emerald-200' : 'text-[#52ab76]'
                    )}
                  />
                  <span className="text-xs font-bold truncate">All Task Templates</span>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    'text-[10px] font-bold px-2 py-0 h-5 shrink-0 border-0',
                    selectedScopeName === ALL_SCOPES_KEY
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-50 text-[#2e5b3e]'
                  )}
                >
                  {(taskTemplates || []).length}
                </Badge>
              </button>

              {sortedScopes.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-400">No work scopes found.</div>
              ) : (
                sortedScopes.map((scope) => {
                  const isActive = selectedScopeName === scope.name;
                  const count = taskCountByScope.get((scope.name || '').trim()) || 0;
                  return (
                    <div
                      key={scope.id}
                      onClick={() => setSelectedScopeName(scope.name)}
                      className={cn(
                        'group flex items-center justify-between gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors border',
                        isActive
                          ? 'bg-[#edf6f0] border-emerald-300/80 text-[#1d442d]'
                          : 'bg-white border-transparent hover:bg-emerald-50/60 text-gray-800'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate">{scope.name}</div>
                        {scope.description && (
                          <div className="text-[10px] text-gray-500 truncate mt-0.5">
                            {scope.description}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px] font-bold px-1.5 py-0 h-5 border-0',
                            count === 0
                              ? 'bg-red-50 text-red-600'
                              : isActive
                                ? 'bg-[#1d442d] text-white'
                                : 'bg-gray-100 text-gray-600'
                          )}
                        >
                          {count}
                        </Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditScope(scope);
                          }}
                          className="h-6 w-6 rounded-md text-gray-500 hover:text-[#1d442d] hover:bg-white/80 opacity-70 group-hover:opacity-100"
                          title="Edit scope"
                        >
                          <Edit className="h-3 w-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            setScopeToDelete(scope);
                          }}
                          className="h-6 w-6 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 opacity-70 group-hover:opacity-100"
                          title="Delete scope"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* RIGHT PANEL: Task Templates */}
          <Card className="lg:col-span-8 rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle className="text-sm font-bold text-gray-900 truncate">
                      {selectedScopeName === ALL_SCOPES_KEY
                        ? 'All Task Templates'
                        : `${selectedScopeName} — Tasks`}
                    </CardTitle>
                    <Badge
                      variant="outline"
                      className="text-[10px] font-bold bg-[#edf6f0] text-[#2e5b3e] border-emerald-200"
                    >
                      {filteredTasks.length} Task{filteredTasks.length !== 1 ? 's' : ''}
                    </Badge>
                  </div>
                  {selectedScopeObj?.description ? (
                    <CardDescription className="text-[11px] text-gray-500 mt-0.5">
                      {selectedScopeObj.description}
                    </CardDescription>
                  ) : (
                    <CardDescription className="text-[11px] text-gray-500 mt-0.5">
                      {canDragTasks
                        ? isSavingOrder
                          ? 'Saving new task order...'
                          : 'Drag the handle on any row to arrange task order.'
                        : 'Select a specific work scope on the left to drag and reorder its tasks.'}
                    </CardDescription>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="relative w-48 sm:w-56">
                    <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-gray-400" />
                    <Input
                      value={taskSearch}
                      onChange={(e) => setTaskSearch(e.target.value)}
                      placeholder="Search tasks..."
                      className="h-8 pl-8 text-xs rounded-lg bg-white border-gray-200"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={openAddTask}
                    className="h-8 px-3 rounded-lg text-xs font-bold bg-[#1d442d] hover:bg-[#163623] text-white gap-1 shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Task
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="max-h-[620px] overflow-y-auto">
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleTaskDragEnd}
                >
                  <Table>
                    <TableHeader className="bg-[#edf6f0] sticky top-0 z-10 border-b border-emerald-100/80">
                      <TableRow className="hover:bg-transparent border-none">
                        {canDragTasks && (
                          <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-3 pr-1 w-14">
                            #
                          </TableHead>
                        )}
                        <TableHead
                          className={cn(
                            'text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9',
                            !canDragTasks && 'pl-4'
                          )}
                        >
                          Task Name
                        </TableHead>
                        {selectedScopeName === ALL_SCOPES_KEY && (
                          <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                            Work Scope
                          </TableHead>
                        )}
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 whitespace-nowrap">
                          Default Min/Qty
                        </TableHead>
                        <TableHead className="text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-4 w-24">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-gray-100">
                      {filteredTasks.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={
                              (canDragTasks ? 1 : 0) +
                              (selectedScopeName === ALL_SCOPES_KEY ? 4 : 3)
                            }
                            className="h-36 text-center text-xs text-gray-500"
                          >
                            <div className="flex flex-col items-center gap-2">
                              <span>
                                {selectedScopeName === ALL_SCOPES_KEY
                                  ? 'No task templates match your search.'
                                  : `No tasks yet under "${selectedScopeName}".`}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={openAddTask}
                                className="h-7 text-xs rounded-lg border-emerald-200 text-[#1d442d] hover:bg-emerald-50 gap-1"
                              >
                                <Plus className="h-3 w-3" />
                                Add Task
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : (
                        <SortableContext
                          items={filteredTasks.map((t) => t.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          {filteredTasks.map((task, index) => (
                            <SortableTaskTemplateRow
                              key={task.id}
                              task={task}
                              index={index}
                              canDrag={canDragTasks}
                              showScopeColumn={selectedScopeName === ALL_SCOPES_KEY}
                              onSelectScope={setSelectedScopeName}
                              onEdit={openEditTask}
                              onDelete={setTaskToDelete}
                            />
                          ))}
                        </SortableContext>
                      )}
                    </TableBody>
                  </Table>
                </DndContext>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* SUB-WINDOW: Add / Edit Work Scope */}
      <Dialog
        open={scopeDialogOpen}
        onOpenChange={(open) => {
          setScopeDialogOpen(open);
          if (!open) setEditingScope(null);
        }}
      >
        <DialogContent className="sm:max-w-lg p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]">
          <div className="shrink-0 bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
                <Wrench className="h-5 w-5" />
              </div>
              <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
                <DialogTitle className="text-base font-bold text-white leading-tight">
                  {editingScope ? 'Edit Work Scope' : 'Add New Work Scope'}
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                  {editingScope
                    ? 'Renaming updates all linked task templates automatically.'
                    : 'Create a reusable scope template for projects.'}
                </DialogDescription>
              </DialogHeader>
            </div>
            <button
              type="button"
              onClick={() => {
                setScopeDialogOpen(false);
                setEditingScope(null);
              }}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <Form {...scopeForm}>
            <form onSubmit={scopeForm.handleSubmit(handleScopeSubmit)} className="flex-1 overflow-y-auto px-5 py-4 bg-white space-y-4">
              <FormField
                control={scopeForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Work Scope Name *
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. CCTV, Access Control, Networking"
                        {...field}
                        className="rounded-xl bg-[#f8fbf9] border-emerald-200/80 h-10 text-xs"
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />
              <FormField
                control={scopeForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Description (Optional)
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Brief overview of this scope..."
                        {...field}
                        className="rounded-xl bg-[#f8fbf9] border-emerald-200/80 h-10 text-xs"
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 sticky bottom-0 bg-white">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setScopeDialogOpen(false);
                    setEditingScope(null);
                  }}
                  className="rounded-xl px-6 h-10 border-gray-200 text-gray-700 font-bold text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={scopeForm.formState.isSubmitting}
                  className="rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm"
                >
                  {scopeForm.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  {editingScope ? 'Save Changes' : 'Add Work Scope'}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* SUB-WINDOW: Add / Edit Task Template */}
      <Dialog
        open={taskDialogOpen}
        onOpenChange={(open) => {
          setTaskDialogOpen(open);
          if (!open) setEditingTask(null);
        }}
      >
        <DialogContent className="sm:max-w-lg p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]">
          <div className="shrink-0 bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
                <ClipboardList className="h-5 w-5" />
              </div>
              <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
                <DialogTitle className="text-base font-bold text-white leading-tight">
                  {editingTask ? 'Edit Task Template' : 'Add New Task Template'}
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                  Define task name, parent work scope, and default duration per quantity.
                </DialogDescription>
              </DialogHeader>
            </div>
            <button
              type="button"
              onClick={() => {
                setTaskDialogOpen(false);
                setEditingTask(null);
              }}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <Form {...taskForm}>
            <form onSubmit={taskForm.handleSubmit(handleTaskSubmit)} className="flex-1 overflow-y-auto px-5 py-4 bg-white space-y-4">
              <FormField
                control={taskForm.control}
                name="workScopeTemplateName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Work Scope *
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="rounded-xl bg-[#f8fbf9] border-emerald-200/80 h-10 text-xs">
                          <SelectValue placeholder="Select a work scope" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="rounded-xl max-h-64">
                        {allScopeNames.map((name) => (
                          <SelectItem key={name} value={name} className="text-xs">
                            {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <FormField
                control={taskForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Task Name *
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. HDD Installation, Camera Mounting"
                        {...field}
                        className="rounded-xl bg-[#f8fbf9] border-emerald-200/80 h-10 text-xs"
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <FormField
                control={taskForm.control}
                name="defaultMinutesPerQty"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Default Minutes per Quantity
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        placeholder="e.g. 15"
                        {...field}
                        className="rounded-xl bg-[#f8fbf9] border-emerald-200/80 h-10 text-xs"
                      />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 sticky bottom-0 bg-white">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setTaskDialogOpen(false);
                    setEditingTask(null);
                  }}
                  className="rounded-xl px-6 h-10 border-gray-200 text-gray-700 font-bold text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={taskForm.formState.isSubmitting}
                  className="rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm"
                >
                  {taskForm.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  {editingTask ? 'Save Changes' : 'Add Task'}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* DELETE SCOPE CONFIRMATION */}
      <AlertDialog open={Boolean(scopeToDelete)} onOpenChange={(open) => !open && setScopeToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Work Scope?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the work scope template &quot;{scopeToDelete?.name}&quot;. Existing projects will not be affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteScope}
              disabled={isDeletingScope}
              className={buttonVariants({ variant: 'destructive' })}
            >
              {isDeletingScope && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* DELETE TASK CONFIRMATION */}
      <AlertDialog open={Boolean(taskToDelete)} onOpenChange={(open) => !open && setTaskToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Task Template?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the task template &quot;{taskToDelete?.name}&quot;.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteTask}
              disabled={isDeletingTask}
              className={buttonVariants({ variant: 'destructive' })}
            >
              {isDeletingTask && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
