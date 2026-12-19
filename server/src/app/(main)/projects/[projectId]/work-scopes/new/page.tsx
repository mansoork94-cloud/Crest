'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { apiAddDoc } from '@/lib/api-mutations';
import { useProjects } from '@/context/projects-context';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  ArrowLeft, 
  PlusCircle, 
  Check, 
  ChevronsUpDown, 
  Loader2, 
  Trash2, 
  GripVertical,
  FolderKanban,
  CheckSquare,
  Plus,
  Layers,
  Calendar,
  Clock,
  Package,
  FileText,
  Sparkles,
  Copy
} from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { TaskPriority, TaskStatus, WorkScope, WorkScopeTemplate, TaskTemplate } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, addDoc } from 'firebase/firestore';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

// Drag and Drop Imports
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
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
  priority: z.enum(priorities),
  dueDate: z.string().optional().default(''),
  minutesPerQty: z.coerce.number().min(0, 'Must be a non-negative number.').default(0),
  quantity: z.coerce.number().min(0).optional(),
  notes: z.string().optional(),
});

const workScopeSchema = z.object({
  name: z.string().min(1, 'Work scope name is required.'),
  description: z.string().optional(),
  tasks: z.array(taskSchema),
});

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

function SortableTaskRow({ id, index, form, remove, canRemove, taskTemplates, openTaskPopovers, setOpenTaskPopovers, handleTaskTemplateSelect }: SortableRowProps) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 1 : 0,
        position: 'relative' as const,
    };

    return (
        <TableRow ref={setNodeRef} style={style} className={cn("hover:bg-muted/30 transition-colors", isDragging && "bg-muted shadow-lg opacity-80")}>
            <TableCell className="w-[40px] px-2 text-center">
                <Button variant="ghost" size="icon" type="button" className="h-8 w-8 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground rounded-lg" {...attributes} {...listeners}>
                    <GripVertical className="h-4 w-4" />
                </Button>
            </TableCell>

            <TableCell className="py-2.5 min-w-[220px]">
                <FormField
                    control={form.control}
                    name={`tasks.${index}.name`}
                    render={({ field: taskField }) => (
                        <FormItem>
                          <Popover open={openTaskPopovers[index]} onOpenChange={(open) => setOpenTaskPopovers(prev => ({...prev, [index]: open}))}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className={cn("w-full justify-between h-9 text-xs font-semibold rounded-xl bg-background", !taskField.value && "text-muted-foreground")}
                                >
                                  <span className="truncate">{taskField.value || "Select task name"}</span>
                                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[240px] p-0 rounded-xl" align="start">
                              <Command>
                                <CommandInput placeholder="Search task name..." className="text-xs" />
                                <CommandList>
                                  <CommandEmpty className="p-2 text-xs text-center text-muted-foreground">
                                    No task template found.
                                  </CommandEmpty>
                                  <CommandGroup heading="Templates">
                                    {taskTemplates?.map(template => (
                                      <CommandItem
                                        key={template.id}
                                        value={template.name}
                                        onSelect={() => handleTaskTemplateSelect(index, template)}
                                        className="text-xs rounded-lg gap-2"
                                      >
                                        <Check className={cn("h-3.5 w-3.5 text-primary", template.name === taskField.value ? "opacity-100" : "opacity-0")} />
                                        <span>{template.name}</span>
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          <FormMessage className="text-[10px]" />
                        </FormItem>
                    )}
                />
            </TableCell>

            <TableCell className="py-2.5">
                <FormField control={form.control} name={`tasks.${index}.priority`} render={({ field }) => (
                    <FormItem>
                        <Select onValueChange={field.onChange} value={field.value} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger className="w-full lg:w-28 h-9 rounded-xl text-xs font-medium bg-background">
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent className="rounded-xl">
                              {priorities.map(p => (
                                <SelectItem key={p} value={p} className="text-xs rounded-lg">
                                  {p}
                                </SelectItem>
                              ))}
                            </SelectContent>
                        </Select>
                        <FormMessage className="text-[10px]" />
                    </FormItem>
                )} />
            </TableCell>

            <TableCell className="py-2.5">
                <FormField control={form.control} name={`tasks.${index}.dueDate`} render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input type="date" {...field} className="w-full lg:w-36 h-9 rounded-xl text-xs bg-background" />
                    </FormControl>
                    <FormMessage className="text-[10px]" />
                  </FormItem>
                )} />
            </TableCell>

            <TableCell className="py-2.5">
                <FormField control={form.control} name={`tasks.${index}.minutesPerQty`} render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input type="number" min="0" {...field} className="w-full lg:w-24 h-9 rounded-xl text-xs bg-background" />
                    </FormControl>
                    <FormMessage className="text-[10px]" />
                  </FormItem>
                )} />
            </TableCell>

            <TableCell className="py-2.5">
                <FormField control={form.control} name={`tasks.${index}.quantity`} render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input type="number" min="0" {...field} value={field.value ?? ''} className="w-full lg:w-24 h-9 rounded-xl text-xs bg-background" />
                    </FormControl>
                    <FormMessage className="text-[10px]" />
                  </FormItem>
                )} />
            </TableCell>

            <TableCell className="w-[50px] text-right py-2.5 pr-3">
                <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)} disabled={!canRemove} className="h-8 w-8 rounded-xl hover:bg-destructive/10 hover:text-destructive text-muted-foreground transition-all">
                    <Trash2 className="h-3.5 w-3.5" />
                </Button>
            </TableCell>
        </TableRow>
    );
}

export default function NewWorkScopePage() {
  const router = useRouter();
  const params = useParams<{ projectId: string }>();
  const { projectId } = params;
  
  const { projects, updateProject, isLoading } = useProjects();
  const project = projects.find(p => p.id === projectId);
  const { toast } = useToast();
  const firestore = useFirestore();

  const [openPopover, setOpenPopover] = useState(false);
  const [showAddScopeNameDialog, setShowAddScopeNameDialog] = useState(false);
  const [newScopeName, setNewScopeName] = useState('');
  const [openTaskPopovers, setOpenTaskPopovers] = useState<Record<number, boolean>>({});
  const [showAddTaskTemplateDialog, setShowAddTaskTemplateDialog] = useState(false);
  const [newTaskTemplateName, setNewTaskTemplateName] = useState('');
  const [newTaskTemplateMins, setNewTaskTemplateMins] = useState(0);
  const [bulkDueDate, setBulkDueDate] = useState('');
  const [newTemplateWorkScope, setNewTemplateWorkScope] = useState('');

  const workScopeTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'workScopeTemplates') : null), [firestore]);
  const { data: workScopeTemplates } = useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);

  const taskTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'taskTemplates') : null), [firestore]);
  const { data: taskTemplates } = useCollection<TaskTemplate>(taskTemplatesCollection);

  const form = useForm<z.infer<typeof workScopeSchema>>({
    resolver: zodResolver(workScopeSchema),
    defaultValues: {
      name: '',
      description: '',
      tasks: [],
    },
  });

  const { fields, append, remove, update, move } = useFieldArray({
    control: form.control,
    name: "tasks"
  });

  const workScopeName = form.watch('name');

  useEffect(() => {
    if(showAddTaskTemplateDialog) {
        setNewTemplateWorkScope(workScopeName);
    }
  }, [showAddTaskTemplateDialog, workScopeName]);

  const filteredTaskTemplates = useMemo(() => {
    if (!taskTemplates || !workScopeName) {
        return [];
    }
    return taskTemplates.filter(t => t.workScopeTemplateName === workScopeName);
  }, [taskTemplates, workScopeName]);

  useLeavePrompt(form.formState.isDirty);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
        const oldIndex = fields.findIndex((item) => item.id === active.id);
        const newIndex = fields.findIndex((item) => item.id === over.id);
        move(oldIndex, newIndex);
    }
  };

function getSafeWorkScopes(wsData: any): any[] {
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

  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(values: z.infer<typeof workScopeSchema>) {
    if (!project || isSubmitting) return;

    try {
      setIsSubmitting(true);

      const newWorkScope: WorkScope = {
        id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        name: values.name,
        description: values.description || '',
        tasks: values.tasks.map(taskData => ({
          id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
          status: 'To-do',
          quantityDone: 0,
          ...taskData,
          updatedAt: new Date().toISOString(),
        })),
      };

      const existingScopes = getSafeWorkScopes(project.workScopes);
      const updatedWorkScopes = [...existingScopes, newWorkScope];

      await updateProject({ 
        ...project, 
        workScopes: updatedWorkScopes, 
        updatedAt: new Date().toISOString() 
      });
      
      toast({
        title: 'Work Scope Created',
        description: `The work scope "${values.name}" with ${values.tasks.length} task(s) has been added.`,
      });
      form.reset({}, { keepValues: true });
      router.back();
    } catch (err: any) {
      console.error('Failed to create work scope:', err);
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err.message || 'Could not save work scope to database.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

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
    } catch (e: any) {
      console.log('Template save note:', e);
    } finally {
      form.setValue('name', trimmed, { shouldValidate: true, shouldDirty: true });
      setShowAddScopeNameDialog(false);
      setNewScopeName('');
    }
  };
  
  const handleTaskTemplateSelect = (index: number, template: TaskTemplate) => {
    update(index, {
      ...fields[index],
      name: template.name,
      minutesPerQty: template.defaultMinutesPerQty || 0,
    });
    setOpenTaskPopovers(prev => ({...prev, [index]: false}));
  };

  const handleAddNewTaskTemplate = async () => {
    const trimmedTask = newTaskTemplateName.trim();
    if (!trimmedTask) return;
    if (!newTemplateWorkScope) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a work scope for the template.' });
      return;
    }

    try {
      const newTemplate = { 
        name: trimmedTask, 
        defaultMinutesPerQty: newTaskTemplateMins, 
        workScopeTemplateName: newTemplateWorkScope 
      };
      await apiAddDoc('taskTemplates', newTemplate);
      
      const latestTaskIndex = fields.length - 1;
      if (latestTaskIndex >= 0 && form.getValues(`tasks.${latestTaskIndex}.name`) === '') {
        form.setValue(`tasks.${latestTaskIndex}.name`, newTemplate.name);
        form.setValue(`tasks.${latestTaskIndex}.minutesPerQty`, newTemplate.defaultMinutesPerQty);
      }

      toast({ title: 'Task template added.' });
    } catch (e: any) {
      console.log('Task template save note:', e);
    } finally {
      setShowAddTaskTemplateDialog(false);
      setNewTaskTemplateName('');
      setNewTaskTemplateMins(0);
      setNewTemplateWorkScope('');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }
  if (!project) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Create New Work Scope"
          subtitle="Project not found."
          icon={<FolderKanban className="h-5 w-5" />}
          actions={
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardContent className="p-6 text-center text-muted-foreground text-sm">Project not found.</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Create New Work Scope"
        subtitle={`Define a new scope of work and its initial tasks for ${project.name}.`}
        badge={project.name}
        icon={<FolderKanban className="h-5 w-5" />}
        actions={
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.back()}
            className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          {/* Card 1: Work Scope Profile */}
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
                  <FolderKanban className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">Work Scope Profile</CardTitle>
                  <CardDescription className="text-xs text-gray-500">
                    Select a template or define a new scope for project <strong className="text-gray-900">{project.name}</strong>.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-5">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel className="text-xs font-semibold text-foreground/90">Work Scope Name <span className="text-destructive">*</span></FormLabel>
                    <div className="flex items-center gap-2">
                      <Popover open={openPopover} onOpenChange={setOpenPopover}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              role="combobox"
                              className={cn("w-full justify-between h-10 px-3.5 rounded-xl text-xs font-medium bg-background border-border/70", !field.value && "text-muted-foreground")}
                            >
                              {field.value || "Select a scope name..."}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl" onCloseAutoFocus={(e) => e.preventDefault()}>
                          <Command>
                            <CommandInput 
                              placeholder="Search scope template or type custom name..." 
                              className="text-xs" 
                              value={newScopeName}
                              onValueChange={setNewScopeName}
                            />
                            <CommandList>
                              <CommandEmpty className="text-xs p-2 space-y-2">
                                <p className="text-muted-foreground">No template found.</p>
                                {newScopeName.trim() && (
                                  <Button 
                                    type="button"
                                    variant="outline" 
                                    size="sm" 
                                    className="w-full text-xs justify-start gap-1.5 text-primary font-semibold rounded-lg"
                                    onClick={() => {
                                      handleAddNewScopeName();
                                      setOpenPopover(false);
                                    }}
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    Use "{newScopeName.trim()}" as Scope Name
                                  </Button>
                                )}
                              </CommandEmpty>
                              <CommandGroup>
                                {workScopeTemplates?.map(template => (
                                  <CommandItem
                                    key={template.id}
                                    value={template.name}
                                    className="text-xs rounded-lg gap-2"
                                    onSelect={() => {
                                      form.setValue("name", template.name, { shouldValidate: true, shouldDirty: true });
                                      if (template.description) {
                                        form.setValue("description", template.description);
                                      }
                                      const associatedTasks = taskTemplates
                                        ?.filter(t => t.workScopeTemplateName === template.name)
                                        .map(tt => ({
                                          name: tt.name,
                                          priority: 'Medium' as TaskPriority,
                                          dueDate: '',
                                          minutesPerQty: tt.defaultMinutesPerQty || 0,
                                          quantity: undefined,
                                          notes: '',
                                        })) || [];
                                      
                                      form.setValue('tasks', associatedTasks);
                                      setOpenPopover(false);
                                    }}
                                  >
                                    <Check className={cn("h-3.5 w-3.5 text-primary", template.name === field.value ? "opacity-100" : "opacity-0")} />
                                    <span>{template.name}</span>
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>

                      <Dialog open={showAddScopeNameDialog} onOpenChange={setShowAddScopeNameDialog}>
                        <DialogTrigger asChild>
                          <Button variant="outline" size="icon" type="button" className="h-10 w-10 shrink-0 rounded-xl" title="Add New Scope Template">
                            <Plus className="h-4 w-4" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="rounded-2xl">
                          <DialogHeader>
                            <DialogTitle>Add New Scope Name</DialogTitle>
                            <DialogDescription className="text-xs">Enter the title for a reusable work scope template.</DialogDescription>
                          </DialogHeader>
                          <Input value={newScopeName} onChange={(e) => setNewScopeName(e.target.value)} placeholder="e.g. CCTV Camera Installation" className="rounded-xl text-xs" />
                          <DialogFooter>
                            <DialogClose asChild>
                              <Button variant="outline" onClick={() => setNewScopeName('')} className="rounded-xl text-xs">Cancel</Button>
                            </DialogClose>
                            <Button onClick={handleAddNewScopeName} className="rounded-xl text-xs">Add Scope Name</Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </div>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel className="text-xs font-semibold text-foreground/90">Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Describe this scope of work..." {...field} value={field.value || ''} className="rounded-xl text-xs min-h-[90px] bg-background border-border/70" />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Card 2: Tasks Matrix Table */}
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
                    <CheckSquare className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-bold text-gray-900">Tasks</CardTitle>
                    <CardDescription className="text-xs text-gray-500">
                      Drag and drop tasks using the handle to reorder execution priority.
                    </CardDescription>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2 py-1">
                    <span className="text-[11px] font-semibold text-gray-500 whitespace-nowrap pl-1">Due Date:</span>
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
                      onClick={() => {
                        const currentTasks = form.getValues('tasks') || [];
                        const dateToApply =
                          bulkDueDate ||
                          currentTasks.find((t) => Boolean(t?.dueDate))?.dueDate ||
                          '';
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
                      }}
                      className="h-7 px-2.5 rounded-lg text-[11px] font-bold border-emerald-200 bg-[#edf6f0] text-[#1d442d] hover:bg-emerald-100 gap-1"
                    >
                      <Copy className="h-3 w-3" />
                      Copy to All
                    </Button>
                  </div>

                  <Badge variant="outline" className="rounded-full px-3 py-0.5 text-xs font-semibold bg-white border-gray-200 text-gray-700">
                    {fields.length} Task{fields.length !== 1 ? 's' : ''}
                  </Badge>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-5 space-y-4">
              <div className="rounded-xl border border-gray-100 overflow-hidden shadow-none bg-white">
                <DndContext 
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <Table>
                    <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                      <TableRow className="hover:bg-transparent border-none">
                        <TableHead className="w-[40px] px-2 h-9"></TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Task Name</TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Priority</TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Due Date</TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Minutes/Qty</TableHead>
                        <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Quantity</TableHead>
                        <TableHead className="w-[50px] pr-3 h-9"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-border/40">
                      <SortableContext 
                        items={fields.map(f => f.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        {fields.map((field, index) => (
                          <SortableTaskRow 
                            key={field.id}
                            id={field.id}
                            index={index}
                            form={form}
                            remove={remove}
                            canRemove={fields.length > 1}
                            taskTemplates={filteredTaskTemplates}
                            openTaskPopovers={openTaskPopovers}
                            setOpenTaskPopovers={setOpenTaskPopovers}
                            handleTaskTemplateSelect={handleTaskTemplateSelect}
                          />
                        ))}
                      </SortableContext>
                    </TableBody>
                  </Table>
                </DndContext>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => append({ name: '', priority: 'Medium', dueDate: '', minutesPerQty: 0 })}
                  className="rounded-xl text-xs font-semibold gap-1.5 hover:bg-muted"
                >
                  <PlusCircle className="h-4 w-4 text-emerald-600" />
                  Add Task Row
                </Button>

                <Dialog open={showAddTaskTemplateDialog} onOpenChange={setShowAddTaskTemplateDialog}>
                  <DialogTrigger asChild>
                    <Button variant="outline" size="sm" type="button" disabled={!workScopeName} className="rounded-xl text-xs font-semibold gap-1.5 hover:bg-muted">
                      <PlusCircle className="h-4 w-4 text-emerald-600" />
                      Add Task
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="rounded-2xl">
                    <DialogHeader>
                      <DialogTitle>Add New Task</DialogTitle>
                      <DialogDescription className="text-xs">Create a new task name in the database and add it to scope "{workScopeName}".</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                      <div className="grid gap-2">
                        <Label className="text-xs font-semibold">Work Scope</Label>
                        <Select value={newTemplateWorkScope} onValueChange={setNewTemplateWorkScope}>
                          <SelectTrigger className="rounded-xl text-xs">
                            <SelectValue placeholder="Select a work scope" />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl text-xs">
                            {workScopeTemplates?.map(template => (
                              <SelectItem key={template.id} value={template.name} className="text-xs">{template.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2">
                        <Label className="text-xs font-semibold">Task Name</Label>
                        <Input value={newTaskTemplateName} onChange={(e) => setNewTaskTemplateName(e.target.value)} placeholder="e.g. Mount Bracket & Align Lens" className="rounded-xl text-xs" />
                      </div>
                      <div className="grid gap-2">
                        <Label className="text-xs font-semibold">Default Minutes per Quantity</Label>
                        <Input type="number" value={newTaskTemplateMins} onChange={(e) => setNewTaskTemplateMins(Number(e.target.value))} placeholder="e.g. 30" className="rounded-xl text-xs" />
                      </div>
                    </div>
                    <DialogFooter>
                      <DialogClose asChild><Button variant="outline" className="rounded-xl text-xs font-semibold">Cancel</Button></DialogClose>
                      <Button onClick={handleAddNewTaskTemplate} className="rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">Add Task</Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardContent>
          </Card>

          {/* Action Footer */}
          <div className="flex justify-end pt-2">
            <Button 
              type="submit" 
              disabled={form.formState.isSubmitting || isSubmitting}
              className="rounded-xl h-11 px-8 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20 transition-all hover:scale-[1.01] active:scale-[0.99]"
            >
              {(form.formState.isSubmitting || isSubmitting) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Work Scope
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
