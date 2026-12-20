'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { collection } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { apiAddDoc } from '@/lib/api-mutations';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type {
  Project,
  TaskPriority,
  TaskTemplate,
  WorkScope,
  WorkScopeTemplate,
} from '@/lib/types';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Check,
  ChevronsUpDown,
  Copy,
  FolderKanban,
  GripVertical,
  Loader2,
  Plus,
  PlusCircle,
  Search,
  Trash2,
  X,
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

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];

const taskSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, 'Task name is required.'),
  priority: z.enum(['Low', 'Medium', 'High']).default('Medium'),
  dueDate: z.string().optional().default(''),
  minutesPerQty: z.coerce.number().min(0).default(0),
  quantity: z.coerce.number().min(0).optional(),
  notes: z.string().optional(),
  status: z.string().optional(),
  quantityDone: z.number().optional(),
  loggedHours: z.number().optional(),
  workLogs: z.any().optional(),
  startDate: z.string().optional().nullable(),
});

const workScopeSchema = z.object({
  name: z.string().min(1, 'Work scope name is required.'),
  description: z.string().optional(),
  tasks: z.array(taskSchema),
});

function getSafeWorkScopes(wsData: any): WorkScope[] {
  if (!wsData) return [];
  if (Array.isArray(wsData)) return wsData;
  if (typeof wsData === 'string') {
    try {
      const parsed = JSON.parse(wsData);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

interface SortableRowProps {
  id: string;
  index: number;
  form: any;
  remove: (index: number) => void;
  canRemove: boolean;
  taskTemplates: TaskTemplate[];
  openTaskPopovers: Record<number, boolean>;
  setOpenTaskPopovers: React.Dispatch<React.SetStateAction<Record<number, boolean>>>;
  handleTaskTemplateSelect: (index: number, template: TaskTemplate) => void;
}

function SortableTaskRow({
  id,
  index,
  form,
  remove,
  canRemove,
  taskTemplates,
  openTaskPopovers,
  setOpenTaskPopovers,
  handleTaskTemplateSelect,
}: SortableRowProps) {
  const [taskSearch, setTaskSearch] = useState('');
  const rowDropdownRef = useRef<HTMLDivElement>(null);
  const isOpen = Boolean(openTaskPopovers[index]);

  const filteredTemplates = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    if (!q) return taskTemplates || [];
    return (taskTemplates || []).filter((t) => (t.name || '').toLowerCase().includes(q));
  }, [taskTemplates, taskSearch]);

  useEffect(() => {
    if (!isOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (rowDropdownRef.current && !rowDropdownRef.current.contains(e.target as Node)) {
        setOpenTaskPopovers((prev) => ({ ...prev, [index]: false }));
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [isOpen, index, setOpenTaskPopovers]);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : isOpen ? 30 : 0,
    position: 'relative' as const,
  };

  return (
    <TableRow
      ref={setNodeRef}
      style={style}
      className={cn(isDragging && 'bg-emerald-50/70 shadow-md', 'hover:bg-muted/30 transition-colors')}
    >
      <TableCell className="w-[36px] px-2 py-2">
        <Button
          variant="ghost"
          size="icon"
          type="button"
          className="h-7 w-7 cursor-grab active:cursor-grabbing hover:bg-muted"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </TableCell>
      <TableCell className="py-2 min-w-[200px]">
        <FormField
          control={form.control}
          name={`tasks.${index}.name`}
          render={({ field: taskField }) => (
            <FormItem>
              <div ref={rowDropdownRef} className="relative">
                <FormControl>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    onClick={() => {
                      setTaskSearch('');
                      setOpenTaskPopovers((prev) => ({ ...prev, [index]: !prev[index] }));
                    }}
                    className={cn(
                      'w-full justify-between h-8 text-xs font-medium rounded-lg bg-white border-emerald-200/80',
                      !taskField.value && 'text-muted-foreground'
                    )}
                  >
                    <span className="truncate">{taskField.value || 'Select task...'}</span>
                    <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
                  </Button>
                </FormControl>

                {isOpen && (
                  <div className="absolute left-0 top-full mt-1 z-50 w-[260px] rounded-xl border border-emerald-200 bg-white shadow-xl overflow-hidden">
                    <div className="flex items-center border-b border-gray-100 px-2.5 py-1.5 bg-[#f8fbf9]">
                      <Search className="mr-2 h-3.5 w-3.5 text-gray-400 shrink-0" />
                      <input
                        type="text"
                        autoFocus
                        value={taskSearch}
                        onChange={(e) => setTaskSearch(e.target.value)}
                        placeholder="Search task name..."
                        className="w-full bg-transparent text-xs outline-none placeholder:text-gray-400"
                      />
                    </div>
                    <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
                      {filteredTemplates.length === 0 ? (
                        <div className="py-3 text-center text-xs text-gray-400">
                          No task template found.
                        </div>
                      ) : (
                        filteredTemplates.map((template) => (
                          <button
                            key={template.id}
                            type="button"
                            onClick={() => handleTaskTemplateSelect(index, template)}
                            className={cn(
                              'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors hover:bg-emerald-100 hover:text-[#1d442d]',
                              template.name === taskField.value && 'bg-emerald-50 font-semibold text-[#1d442d]'
                            )}
                          >
                            <Check
                              className={cn(
                                'h-3.5 w-3.5 text-[#52ab76] shrink-0',
                                template.name === taskField.value ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            <span className="truncate">{template.name}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
              <FormMessage className="text-[10px]" />
            </FormItem>
          )}
        />
      </TableCell>
      <TableCell className="py-2">
        <FormField
          control={form.control}
          name={`tasks.${index}.priority`}
          render={({ field }) => (
            <FormItem>
              <Select onValueChange={field.onChange} value={field.value || 'Medium'}>
                <FormControl>
                  <SelectTrigger className="w-[95px] h-8 rounded-lg text-xs font-medium bg-white border-emerald-200/80">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent className="rounded-xl">
                  {priorities.map((p) => (
                    <SelectItem key={p} value={p} className="text-xs">
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormItem>
          )}
        />
      </TableCell>
      <TableCell className="py-2">
        <FormField
          control={form.control}
          name={`tasks.${index}.dueDate`}
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <Input
                  type="date"
                  {...field}
                  value={field.value ?? ''}
                  className="w-[132px] h-8 rounded-lg text-xs bg-white border-emerald-200/80"
                />
              </FormControl>
            </FormItem>
          )}
        />
      </TableCell>
      <TableCell className="py-2">
        <FormField
          control={form.control}
          name={`tasks.${index}.minutesPerQty`}
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <Input
                  type="number"
                  min="0"
                  {...field}
                  className="w-[78px] h-8 rounded-lg text-xs bg-white border-emerald-200/80"
                />
              </FormControl>
            </FormItem>
          )}
        />
      </TableCell>
      <TableCell className="py-2">
        <FormField
          control={form.control}
          name={`tasks.${index}.quantity`}
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <Input
                  type="number"
                  min="0"
                  {...field}
                  value={field.value ?? ''}
                  className="w-[78px] h-8 rounded-lg text-xs bg-white border-emerald-200/80"
                />
              </FormControl>
            </FormItem>
          )}
        />
      </TableCell>
      <TableCell className="w-[44px] text-right py-2 pr-2">
        <Button
          variant="ghost"
          size="icon"
          type="button"
          onClick={() => remove(index)}
          disabled={!canRemove}
          className="h-7 w-7 rounded-lg hover:bg-destructive/10 hover:text-destructive text-muted-foreground"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </TableCell>
    </TableRow>
  );
}

interface WorkScopeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  siteId?: string;
  editingWorkScope?: WorkScope | null;
  onSaved?: () => void;
}

export function WorkScopeFormDialog({
  open,
  onOpenChange,
  project,
  siteId,
  editingWorkScope,
  onSaved,
}: WorkScopeFormDialogProps) {
  const firestore = useFirestore();
  const { updateProject } = useProjects();
  const { toast } = useToast();

  const isEditMode = Boolean(editingWorkScope);

  const [openScopePopover, setOpenScopePopover] = useState(false);
  const [scopeSearch, setScopeSearch] = useState('');
  const scopeDropdownRef = useRef<HTMLDivElement>(null);
  const [openTaskPopovers, setOpenTaskPopovers] = useState<Record<number, boolean>>({});
  const [bulkDueDate, setBulkDueDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Quick-add scope template sub-dialog
  const [showAddScopeNameDialog, setShowAddScopeNameDialog] = useState(false);
  const [newScopeName, setNewScopeName] = useState('');

  // Quick-add task template sub-dialog
  const [showAddTaskTemplateDialog, setShowAddTaskTemplateDialog] = useState(false);
  const [newTaskTemplateName, setNewTaskTemplateName] = useState('');
  const [newTaskTemplateMins, setNewTaskTemplateMins] = useState(0);

  const workScopeTemplatesCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'workScopeTemplates') : null),
    [firestore]
  );
  const { data: workScopeTemplates } = useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);

  const taskTemplatesCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'taskTemplates') : null),
    [firestore]
  );
  const { data: taskTemplates } = useCollection<TaskTemplate>(taskTemplatesCollection);

  const form = useForm<z.infer<typeof workScopeSchema>>({
    resolver: zodResolver(workScopeSchema),
    defaultValues: { name: '', description: '', tasks: [] },
  });

  const { fields, append, remove, replace, move } = useFieldArray({
    control: form.control,
    name: 'tasks',
  });

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (!open) return;
    setBulkDueDate('');
    if (editingWorkScope) {
      form.reset({
        name: editingWorkScope.name || '',
        description: editingWorkScope.description || '',
        tasks: (Array.isArray(editingWorkScope.tasks) ? editingWorkScope.tasks : []).map((t) => ({
          id: t.id,
          name: t.name || '',
          priority:
            t.priority === 'Low' || t.priority === 'Medium' || t.priority === 'High'
              ? t.priority
              : 'Medium',
          dueDate: t.dueDate ? String(t.dueDate).slice(0, 10) : '',
          minutesPerQty: t.minutesPerQty ?? 0,
          quantity: t.quantity ?? undefined,
          notes: t.notes || '',
          status: t.status || 'To-do',
          quantityDone: t.quantityDone ?? 0,
          loggedHours: t.loggedHours ?? 0,
          workLogs: t.workLogs,
          startDate: t.startDate ?? null,
        })),
      });
    } else {
      form.reset({ name: '', description: '', tasks: [] });
    }
  }, [open, editingWorkScope, form]);

  const workScopeName = form.watch('name');

  const filteredScopeTemplates = useMemo(() => {
    const list = [...(workScopeTemplates || [])].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
    );
    const q = scopeSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((t) => (t.name || '').toLowerCase().includes(q));
  }, [workScopeTemplates, scopeSearch]);

  useEffect(() => {
    if (!openScopePopover) return;
    const onDocClick = (e: MouseEvent) => {
      if (scopeDropdownRef.current && !scopeDropdownRef.current.contains(e.target as Node)) {
        setOpenScopePopover(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openScopePopover]);

  const filteredTaskTemplates = useMemo(() => {
    if (!taskTemplates) return [];
    if (!workScopeName) return taskTemplates;
    const matched = taskTemplates.filter((t) => t.workScopeTemplateName === workScopeName);
    return matched.length > 0 ? matched : taskTemplates;
  }, [taskTemplates, workScopeName]);

  const handleSelectScopeTemplate = (template: WorkScopeTemplate) => {
    form.setValue('name', template.name, { shouldValidate: true, shouldDirty: true });
    if (template.description) {
      form.setValue('description', template.description, { shouldDirty: true });
    }
    if (!isEditMode && taskTemplates) {
      const associated = taskTemplates.filter((t) => t.workScopeTemplateName === template.name);
      replace(
        associated.map((t) => ({
          name: t.name,
          priority: 'Medium' as TaskPriority,
          dueDate: '',
          minutesPerQty: t.defaultMinutesPerQty || 0,
          quantity: undefined,
        }))
      );
    }
    setOpenScopePopover(false);
  };

  const handleTaskTemplateSelect = (index: number, template: TaskTemplate) => {
    form.setValue(`tasks.${index}.name`, template.name, { shouldValidate: true, shouldDirty: true });
    if (template.defaultMinutesPerQty) {
      form.setValue(`tasks.${index}.minutesPerQty`, template.defaultMinutesPerQty, {
        shouldDirty: true,
      });
    }
    setOpenTaskPopovers((prev) => ({ ...prev, [index]: false }));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = fields.findIndex((item) => item.id === active.id);
      const newIndex = fields.findIndex((item) => item.id === over.id);
      if (oldIndex >= 0 && newIndex >= 0) move(oldIndex, newIndex);
    }
  };

  const handleCopyDueDateToAll = () => {
    const currentTasks = form.getValues('tasks') || [];
    const dateToApply = bulkDueDate || currentTasks.find((t) => Boolean(t?.dueDate))?.dueDate || '';
    if (!dateToApply) {
      toast({
        variant: 'destructive',
        title: 'Select a Due Date',
        description: 'Pick a due date first to copy to all tasks in this scope.',
      });
      return;
    }
    setBulkDueDate(dateToApply);
    currentTasks.forEach((_, idx) => {
      form.setValue(`tasks.${idx}.dueDate`, dateToApply, { shouldDirty: true });
    });
    toast({
      title: 'Due Date Copied',
      description: `Applied ${dateToApply} to all ${currentTasks.length} task(s) in this scope.`,
    });
  };

  const handleAddNewScopeName = async () => {
    const trimmed = newScopeName.trim();
    if (!trimmed) return;
    try {
      await apiAddDoc('workScopeTemplates', {
        name: trimmed,
        description: '',
        createdAt: new Date().toISOString(),
      });
      toast({ title: 'Work scope name added' });
    } catch {
      // keep local value even if template write fails
    } finally {
      form.setValue('name', trimmed, { shouldValidate: true, shouldDirty: true });
      setShowAddScopeNameDialog(false);
      setNewScopeName('');
    }
  };

  const handleAddNewTaskTemplate = async () => {
    const trimmed = newTaskTemplateName.trim();
    if (!trimmed || !workScopeName) return;
    try {
      await apiAddDoc('taskTemplates', {
        name: trimmed,
        defaultMinutesPerQty: Number(newTaskTemplateMins) || 0,
        workScopeTemplateName: workScopeName,
        createdAt: new Date().toISOString(),
      });
      append({
        name: trimmed,
        priority: 'Medium',
        dueDate: bulkDueDate || '',
        minutesPerQty: Number(newTaskTemplateMins) || 0,
      });
      toast({ title: 'Task template added' });
    } catch {
      // noop
    } finally {
      setShowAddTaskTemplateDialog(false);
      setNewTaskTemplateName('');
      setNewTaskTemplateMins(0);
    }
  };

  const handleClose = () => {
    onOpenChange(false);
    setOpenScopePopover(false);
    setOpenTaskPopovers({});
  };

  const onSubmit = async (values: z.infer<typeof workScopeSchema>) => {
    if (!project || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const builtTasks = values.tasks.map((t) => ({
        id: t.id || `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        name: t.name,
        priority: (t.priority || 'Medium') as TaskPriority,
        dueDate: t.dueDate || '',
        minutesPerQty: Number(t.minutesPerQty) || 0,
        quantity: t.quantity,
        notes: t.notes || '',
        status: (t.status || 'To-do') as any,
        quantityDone: t.quantityDone ?? 0,
        loggedHours: t.loggedHours ?? 0,
        ...(t.workLogs ? { workLogs: t.workLogs } : {}),
        ...(t.startDate !== undefined ? { startDate: t.startDate } : {}),
        updatedAt: nowIso,
      }));

      if (siteId && Array.isArray(project.projectSites)) {
        const updatedSites = project.projectSites.map((site) => {
          if (site.id !== siteId) return site;
          const existing = getSafeWorkScopes(site.workScopes);
          const nextScopes = editingWorkScope
            ? existing.map((ws) =>
                ws.id === editingWorkScope.id
                  ? { ...ws, name: values.name, description: values.description || '', tasks: builtTasks }
                  : ws
              )
            : [
                ...existing,
                {
                  id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
                  name: values.name,
                  description: values.description || '',
                  tasks: builtTasks,
                },
              ];
          return { ...site, workScopes: nextScopes };
        });
        await updateProject({ ...project, projectSites: updatedSites, updatedAt: nowIso });
      } else {
        const existing = getSafeWorkScopes(project.workScopes);
        const nextScopes = editingWorkScope
          ? existing.map((ws) =>
              ws.id === editingWorkScope.id
                ? { ...ws, name: values.name, description: values.description || '', tasks: builtTasks }
                : ws
            )
          : [
              ...existing,
              {
                id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
                name: values.name,
                description: values.description || '',
                tasks: builtTasks,
              },
            ];
        await updateProject({ ...project, workScopes: nextScopes, updatedAt: nowIso });
      }

      toast({
        title: isEditMode ? 'Work Scope Updated' : 'Work Scope Created',
        description: `"${values.name}" with ${builtTasks.length} task(s) saved.`,
      });
      onSaved?.();
      handleClose();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err?.message || 'Could not save work scope.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
        <DialogContent className="sm:max-w-4xl p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]">
          {/* Forest-Green Gradient Header */}
          <div className="shrink-0 bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
                <FolderKanban className="h-5 w-5" />
              </div>
              <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
                <DialogTitle className="text-base font-bold text-white leading-tight">
                  {isEditMode
                    ? `Edit Work Scope — ${editingWorkScope?.name}`
                    : `Create New Work Scope`}
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                  {project.name} — Configure scope template, due dates, and deliverable tasks.
                </DialogDescription>
              </DialogHeader>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable White Body */}
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="flex-1 overflow-y-auto px-5 py-4 bg-white space-y-4"
            >
              {/* Scope Profile */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-6">
                      <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                        Work Scope Name *
                      </FormLabel>
                      <div className="flex items-center gap-1.5">
                        <div ref={scopeDropdownRef} className="relative flex-1">
                          <FormControl>
                            <Button
                              type="button"
                              variant="outline"
                              role="combobox"
                              onClick={() => {
                                setScopeSearch('');
                                setOpenScopePopover((prev) => !prev);
                              }}
                              className={cn(
                                'w-full justify-between h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 font-normal',
                                !field.value && 'text-muted-foreground'
                              )}
                            >
                              <span className="truncate">
                                {field.value || 'Select a scope name...'}
                              </span>
                              <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>

                          {openScopePopover && (
                            <div className="absolute left-0 top-full mt-1 z-50 w-full min-w-[280px] rounded-xl border border-emerald-200 bg-white shadow-xl overflow-hidden">
                              <div className="flex items-center border-b border-gray-100 px-3 py-2 bg-[#f8fbf9]">
                                <Search className="mr-2 h-3.5 w-3.5 text-gray-400 shrink-0" />
                                <input
                                  type="text"
                                  autoFocus
                                  value={scopeSearch}
                                  onChange={(e) => setScopeSearch(e.target.value)}
                                  placeholder="Search scope templates..."
                                  className="w-full bg-transparent text-xs outline-none placeholder:text-gray-400"
                                />
                              </div>
                              <div className="max-h-60 overflow-y-auto p-1 space-y-0.5">
                                {filteredScopeTemplates.length === 0 ? (
                                  <div className="py-3 text-center text-xs text-gray-400">
                                    No scope template found.
                                  </div>
                                ) : (
                                  filteredScopeTemplates.map((template) => (
                                    <button
                                      key={template.id}
                                      type="button"
                                      onClick={() => handleSelectScopeTemplate(template)}
                                      className={cn(
                                        'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors hover:bg-emerald-100 hover:text-[#1d442d]',
                                        template.name === field.value && 'bg-emerald-50 font-semibold text-[#1d442d]'
                                      )}
                                    >
                                      <Check
                                        className={cn(
                                          'h-3.5 w-3.5 text-[#52ab76] shrink-0',
                                          template.name === field.value ? 'opacity-100' : 'opacity-0'
                                        )}
                                      />
                                      <span className="truncate">{template.name}</span>
                                    </button>
                                  ))
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => setShowAddScopeNameDialog(true)}
                          className="h-9 w-9 shrink-0 rounded-xl border-emerald-200/80 hover:bg-emerald-50"
                          title="Add new scope template"
                        >
                          <Plus className="h-4 w-4 text-[#1d442d]" />
                        </Button>
                      </div>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-6">
                      <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                        Description (Optional)
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Describe this scope of work..."
                          {...field}
                          value={field.value || ''}
                          className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              {/* Tasks Section */}
              <div className="space-y-2.5 pt-2 border-t border-gray-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Tasks
                    </span>
                    <Badge
                      variant="outline"
                      className="rounded-full px-2.5 py-0 h-5 text-[10px] font-bold bg-[#edf6f0] text-[#2e5b3e] border-emerald-200"
                    >
                      {fields.length} Task{fields.length !== 1 ? 's' : ''}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-1.5 bg-[#f8fbf9] border border-emerald-200/80 rounded-xl px-2 py-1">
                    <span className="text-[11px] font-semibold text-gray-500 whitespace-nowrap pl-1">
                      Due Date:
                    </span>
                    <Input
                      type="date"
                      value={bulkDueDate}
                      onChange={(e) => setBulkDueDate(e.target.value)}
                      className="h-7 w-36 border-0 bg-transparent px-1 text-xs focus-visible:ring-0"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleCopyDueDateToAll}
                      className="h-7 px-2.5 rounded-lg text-[11px] font-bold border-emerald-200 bg-white text-[#1d442d] hover:bg-emerald-100 gap-1"
                    >
                      <Copy className="h-3 w-3" />
                      Copy to All
                    </Button>
                  </div>
                </div>

                <div className="rounded-xl border border-gray-100 overflow-hidden bg-white">
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                  >
                    <Table>
                      <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
                        <TableRow className="hover:bg-transparent border-none">
                          <TableHead className="w-[36px] px-2 h-8"></TableHead>
                          <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase tracking-wider h-8">
                            Task Name
                          </TableHead>
                          <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase tracking-wider h-8">
                            Priority
                          </TableHead>
                          <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase tracking-wider h-8">
                            Due Date
                          </TableHead>
                          <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase tracking-wider h-8">
                            Min/Qty
                          </TableHead>
                          <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase tracking-wider h-8">
                            Quantity
                          </TableHead>
                          <TableHead className="w-[44px] pr-2 h-8"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="divide-y divide-gray-100">
                        {fields.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={7} className="py-6 text-center text-xs text-gray-400">
                              Select a Work Scope template above or click Add Task Row below.
                            </TableCell>
                          </TableRow>
                        ) : (
                          <SortableContext
                            items={fields.map((f) => f.id)}
                            strategy={verticalListSortingStrategy}
                          >
                            {fields.map((field, index) => (
                              <SortableTaskRow
                                key={field.id}
                                id={field.id}
                                index={index}
                                form={form}
                                remove={remove}
                                canRemove={fields.length > 1 || isEditMode}
                                taskTemplates={filteredTaskTemplates}
                                openTaskPopovers={openTaskPopovers}
                                setOpenTaskPopovers={setOpenTaskPopovers}
                                handleTaskTemplateSelect={handleTaskTemplateSelect}
                              />
                            ))}
                          </SortableContext>
                        )}
                      </TableBody>
                    </Table>
                  </DndContext>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      append({
                        name: '',
                        priority: 'Medium',
                        dueDate: bulkDueDate || '',
                        minutesPerQty: 0,
                      })
                    }
                    className="h-8 rounded-xl text-xs font-semibold gap-1.5 border-emerald-200/80 hover:bg-emerald-50"
                  >
                    <PlusCircle className="h-3.5 w-3.5 text-[#1d442d]" />
                    Add Task Row
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!workScopeName}
                    onClick={() => setShowAddTaskTemplateDialog(true)}
                    className="h-8 rounded-xl text-xs font-semibold gap-1.5 border-emerald-200/80 hover:bg-emerald-50"
                  >
                    <PlusCircle className="h-3.5 w-3.5 text-[#1d442d]" />
                    Add New Task Template
                  </Button>
                </div>
              </div>

              {/* Sticky Bottom Footer */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 sticky bottom-0 bg-white">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClose}
                  className="rounded-xl px-6 h-10 border-gray-200 text-gray-700 font-bold text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm"
                >
                  {isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  {isEditMode ? 'Save Changes' : 'Create Work Scope'}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Quick-add Scope Template */}
      <Dialog open={showAddScopeNameDialog} onOpenChange={setShowAddScopeNameDialog}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Add New Scope Name</DialogTitle>
            <DialogDescription className="text-xs">
              Create a reusable work scope template name.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={newScopeName}
            onChange={(e) => setNewScopeName(e.target.value)}
            placeholder="e.g. CCTV Camera Installation"
            className="rounded-xl text-xs h-9"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setNewScopeName('');
                setShowAddScopeNameDialog(false);
              }}
              className="rounded-xl text-xs h-9"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleAddNewScopeName}
              className="rounded-xl text-xs h-9 bg-[#1d442d] hover:bg-[#163623] text-white"
            >
              Add Scope Name
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Quick-add Task Template */}
      <Dialog open={showAddTaskTemplateDialog} onOpenChange={setShowAddTaskTemplateDialog}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Add Task Template</DialogTitle>
            <DialogDescription className="text-xs">
              Add a new task under scope &quot;{workScopeName}&quot;.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Task Name</Label>
              <Input
                value={newTaskTemplateName}
                onChange={(e) => setNewTaskTemplateName(e.target.value)}
                placeholder="e.g. Mount Bracket & Align Lens"
                className="rounded-xl text-xs h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Default Minutes per Qty</Label>
              <Input
                type="number"
                min={0}
                value={newTaskTemplateMins}
                onChange={(e) => setNewTaskTemplateMins(Number(e.target.value))}
                className="rounded-xl text-xs h-9"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowAddTaskTemplateDialog(false)}
              className="rounded-xl text-xs h-9"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleAddNewTaskTemplate}
              className="rounded-xl text-xs h-9 bg-[#1d442d] hover:bg-[#163623] text-white"
            >
              Add Task
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
