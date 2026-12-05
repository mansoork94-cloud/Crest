'use client';

import { useState, useEffect, useMemo } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Project, WorkScope, Task, TaskPriority, TaskStatus, TaskTemplate, WorkScopeTemplate } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useAuth, useCollection, useMemoFirebase, useFirestore } from '@/firebase';
import { collection, doc, addDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, PlusCircle, Trash2, Check, ChevronsUpDown, Loader2, GripVertical, Lock } from 'lucide-react';
import Link from 'next/link';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { apiAddDoc } from '@/lib/api-mutations';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { Layers } from 'lucide-react';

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

interface WorkScopeDashboardProps {
  project: Project;
  workScope: WorkScope;
  onUpdate?: (updatedProject: Project) => void;
}

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];

const taskSchema = z.object({
  id: z.string().optional(),
  name: z.any().optional(),
  priority: z.any().optional(),
  dueDate: z.any().optional(),
  minutesPerQty: z.any().optional(),
  quantity: z.any().optional(),
  notes: z.any().optional(),
  status: z.any().optional(),
  quantityDone: z.any().optional(),
  loggedHours: z.any().optional(),
  updatedAt: z.any().optional(),
  workLogs: z.any().optional(),
});

const workScopeSchema = z.object({
  tasks: z.array(taskSchema),
});

interface SortableRowProps {
    id: string;
    index: number;
    form: any;
    remove: (index: number) => void;
    canRemove: boolean;
    canManage: boolean;
    canEditStructure: boolean;
    isExistingTask: boolean;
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
    canManage, 
    canEditStructure,
    isExistingTask,
    taskTemplates, 
    openTaskPopovers, 
    setOpenTaskPopovers, 
    handleTaskTemplateSelect 
}: SortableRowProps) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id, disabled: !canEditStructure });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 1 : 0,
        position: 'relative' as const,
    };

    const isRowDisabled = !canEditStructure && isExistingTask;
    const canDeleteThisRow = canEditStructure || (!isExistingTask && canManage);
    const quantityDone = form.watch(`tasks.${index}.quantityDone`) || 0;

    return (
        <TableRow ref={setNodeRef} style={style} className={cn(isDragging && "bg-muted shadow-lg", isRowDisabled && "bg-muted/30 opacity-80")}>
            <TableCell className="w-[40px] px-2 text-center">
                {canEditStructure && (
                    <Button variant="ghost" size="icon" className="h-8 w-8 cursor-grab active:cursor-grabbing" {...attributes} {...listeners}>
                        <GripVertical className="h-4 w-4 text-muted-foreground" />
                    </Button>
                )}
                {isRowDisabled && <Lock className="h-3 w-3 text-muted-foreground mx-auto" />}
            </TableCell>
            <TableCell className="min-w-[220px]">
                <FormField
                    control={form.control}
                    name={`tasks.${index}.name`}
                    render={({ field: taskField }) => (
                        <FormItem>
                          {isExistingTask || isRowDisabled ? (
                            <div className="flex items-center justify-between gap-2 h-9 px-3 rounded-xl bg-muted/40 border border-border/60">
                              <span className="font-semibold text-xs text-foreground truncate">{taskField.value || "Task"}</span>
                              <Lock className="h-3.5 w-3.5 text-muted-foreground shrink-0 opacity-60" />
                            </div>
                          ) : (
                            <Popover open={openTaskPopovers[index]} onOpenChange={(open) => setOpenTaskPopovers(prev => ({...prev, [index]: open}))}>
                              <PopoverTrigger asChild>
                                <FormControl>
                                  <Button
                                    variant="outline"
                                    role="combobox"
                                    className={cn("w-full justify-between h-9 text-xs font-semibold rounded-xl bg-background", !taskField.value && "text-muted-foreground")}
                                  >
                                    <span className="truncate">{taskField.value || "Select task from droplist"}</span>
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                  </Button>
                                </FormControl>
                              </PopoverTrigger>
                              <PopoverContent className="w-[240px] p-0 rounded-xl" align="start">
                                <Command>
                                  <CommandInput placeholder="Search task name..." className="text-xs" />
                                  <CommandList>
                                    <CommandEmpty className="p-2.5 text-xs text-center space-y-2">
                                      <p className="text-muted-foreground text-[11px]">Task template not found.</p>
                                    </CommandEmpty>
                                    <CommandGroup heading="Task Templates">
                                      {taskTemplates?.map(template => (
                                        <CommandItem
                                          key={template.id}
                                          value={template.name}
                                          onSelect={() => handleTaskTemplateSelect(index, template)}
                                          className="text-xs rounded-lg"
                                        >
                                          <Check className={cn("mr-2 h-3.5 w-3.5 text-primary", template.name === taskField.value ? "opacity-100" : "opacity-0")} />
                                          {template.name}
                                        </CommandItem>
                                      ))}
                                    </CommandGroup>
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                          )}
                          <FormMessage />
                        </FormItem>
                    )}
                />
            </TableCell>
            <TableCell>
                 <FormField control={form.control} name={`tasks.${index}.priority`} render={({ field }) => (
                    <FormItem>
                        <Select onValueChange={field.onChange} value={field.value} disabled={isRowDisabled}>
                            <FormControl><SelectTrigger className="w-full lg:w-28 h-9"><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent>{priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.dueDate`} render={({ field }) => (<FormItem><FormControl><Input type="date" {...field} className="w-full lg:w-36 h-9" disabled={isRowDisabled} /></FormControl><FormMessage /></FormItem>)} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.minutesPerQty`} render={({ field }) => (<FormItem><FormControl><Input type="number" {...field} className="w-full lg:w-24 h-9" disabled={isRowDisabled} /></FormControl><FormMessage /></FormItem>)} />
            </TableCell>
            <TableCell>
                <div className="flex items-center gap-2">
                    <div className="grid gap-1 flex-1">
                         <Label className="text-[8px] uppercase font-black opacity-40 leading-none">Target</Label>
                         <FormField control={form.control} name={`tasks.${index}.quantity`} render={({ field }) => (
                            <Input type="number" {...field} value={field.value ?? ''} className="w-full lg:w-24 h-9 font-bold" disabled={isRowDisabled} />
                         )} />
                    </div>
                    <div className="grid gap-1 w-16">
                         <Label className="text-[8px] uppercase font-black text-primary leading-none">Done</Label>
                         <Input value={quantityDone} disabled className="h-9 font-black text-primary bg-primary/5 text-center" />
                    </div>
                </div>
            </TableCell>
            <TableCell className="w-[50px] text-right">
                {canDeleteThisRow && (
                    <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)} disabled={!canRemove} className="h-8 w-8">
                        <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                )}
            </TableCell>
        </TableRow>
    );
}

export default function WorkScopeDashboard({ project, workScope, onUpdate }: WorkScopeDashboardProps) {
  const router = useRouter();
  const { updateProject } = useProjects();
  const { toast } = useToast();
  const { profile } = useAuth();
  const firestore = useFirestore();

  const [openTaskPopovers, setOpenTaskPopovers] = useState<Record<number, boolean>>({});
  const [showAddTaskTemplateDialog, setShowAddTaskTemplateDialog] = useState(false);
  const [newTaskTemplateName, setNewTaskTemplateName] = useState('');
  const [newTaskTemplateMins, setNewTaskTemplateMins] = useState(0);
  const [newTemplateWorkScope, setNewTemplateWorkScope] = useState('');

  const taskTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'taskTemplates') : null), [firestore]);
  const { data: taskTemplates, isLoading: areTaskTemplatesLoading } = useCollection<TaskTemplate>(taskTemplatesCollection);

  const workScopeTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'workScopeTemplates') : null), [firestore]);
  const { data: workScopeTemplates } = useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);
  
  const form = useForm<z.infer<typeof workScopeSchema>>({
    resolver: zodResolver(workScopeSchema),
    defaultValues: {
      tasks: [],
    },
  });

  const { fields, append, remove, update, move } = useFieldArray({
    control: form.control,
    name: "tasks"
  });

  useEffect(() => {
    if(showAddTaskTemplateDialog) {
        setNewTemplateWorkScope(workScope.name);
    }
  }, [showAddTaskTemplateDialog, workScope.name]);

  useEffect(() => {
    if (workScope) {
      form.reset({
        tasks: workScope.tasks.map(t => ({
          ...t,
          minutesPerQty: t.minutesPerQty || 0,
        })),
      });
    }
  }, [workScope, form]);

  useLeavePrompt(form.formState.isDirty);
  
  function getSafeMembers(membersData: any): any[] {
    if (!membersData) return [];
    if (Array.isArray(membersData)) return membersData;
    if (typeof membersData === 'string') {
      try {
        const parsed = JSON.parse(membersData);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  }

  const isClient = profile?.role === 'client';
  const canEditStructure = !isClient;
  const canAddTask = !isClient;

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
        const oldIndex = fields.findIndex((item) => item.id === active.id);
        const newIndex = fields.findIndex((item) => item.id === over.id);
        
        move(oldIndex, newIndex);

        if (project && workScope) {
          try {
            const currentTasks = form.getValues('tasks') || [];
            const reorderedTasks = arrayMove(currentTasks, oldIndex, newIndex);

            const updatedWorkScope: WorkScope = {
              ...workScope,
              tasks: reorderedTasks.map(t => ({
                ...t,
                updatedAt: new Date().toISOString(),
              })),
            };

            const existingScopes = getSafeWorkScopes(project.workScopes);
            const updatedWorkScopes = existingScopes.map(ws => ws.id === workScope.id ? updatedWorkScope : ws);
            const handleUpdate = onUpdate || updateProject;

            await handleUpdate({
              ...project,
              workScopes: updatedWorkScopes,
              updatedAt: new Date().toISOString()
            });

            toast({
              title: 'Order Saved',
              description: 'Task arrangement saved to database.',
            });
          } catch (err: any) {
            console.error('Failed to auto-save task arrangement:', err);
          }
        }
    }
  };

  const filteredTaskTemplates = useMemo(() => {
    if (!taskTemplates || !workScope.name) {
        return [];
    }
    return taskTemplates.filter(t => t.workScopeTemplateName === workScope.name);
  }, [taskTemplates, workScope.name]);

  const handleTaskTemplateSelect = (index: number, template: TaskTemplate) => {
    update(index, {
        ...fields[index],
        name: template.name,
        minutesPerQty: template.defaultMinutesPerQty || 0,
    });
    setOpenTaskPopovers(prev => ({...prev, [index]: false}));
  };

  const handleAddNewTaskTemplate = async () => {
      const taskName = newTaskTemplateName.trim();
      if (!taskName) return;
      if (!newTemplateWorkScope) {
        toast({ variant: 'destructive', title: 'Error', description: 'Please select a work scope.' });
        return;
      }
      try {
        const newTemplate = { 
          name: taskName, 
          defaultMinutesPerQty: Number(newTaskTemplateMins) || 0, 
          workScopeTemplateName: newTemplateWorkScope 
        };
        
        await apiAddDoc('taskTemplates', newTemplate);
        
        // Append a new task row with the newly created task name pre-selected
        append({
          name: newTemplate.name,
          priority: 'Medium',
          dueDate: '',
          minutesPerQty: newTemplate.defaultMinutesPerQty,
          quantity: undefined,
        });

        toast({ title: 'Task Added to Database', description: `Task "${taskName}" created and added to table.` });
        setShowAddTaskTemplateDialog(false);
        setNewTaskTemplateName('');
        setNewTaskTemplateMins(0);
        setNewTemplateWorkScope('');
      } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message || 'Failed to add task.' });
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

  const onSubmit = async (values: z.infer<typeof workScopeSchema>) => {
    if (!project || !workScope || isSubmitting) return;

    try {
      setIsSubmitting(true);

      const validTasksInput = values.tasks.filter(t => t.name && t.name.trim().length > 0);

      const deletedTaskIds = (workScope.tasks || [])
        .filter(oldTask => !validTasksInput.some(newTask => newTask.id === oldTask.id))
        .map(t => t.id);

      const updatedTasks = validTasksInput.map(taskData => {
          const existingTask = (workScope.tasks || []).find(t => t.id === taskData.id);
          if (existingTask) {
              return {
                  ...existingTask,
                  ...taskData,
                  updatedAt: new Date().toISOString(),
              };
          }
          return {
              id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
              status: 'To-do' as TaskStatus,
              quantityDone: 0,
              ...taskData,
              updatedAt: new Date().toISOString(),
          };
      });

      const updatedWorkScope: WorkScope = {
        ...workScope,
        tasks: updatedTasks,
      };

      const existingScopes = getSafeWorkScopes(project.workScopes);
      const updatedWorkScopes = existingScopes.map(ws => ws.id === workScope.id ? updatedWorkScope : ws);
      
      let updatedGroupWorkLogs = project.groupWorkLogs || [];
      if (deletedTaskIds.length > 0) {
        updatedGroupWorkLogs = updatedGroupWorkLogs.map(log => ({
          ...log,
          loggedTasks: (log.loggedTasks || []).filter(lt => !deletedTaskIds.includes(lt.taskId))
        }));
      }

      const handleUpdate = onUpdate || updateProject;

      await handleUpdate({ 
        ...project, 
        workScopes: updatedWorkScopes, 
        groupWorkLogs: updatedGroupWorkLogs,
        updatedAt: new Date().toISOString() 
      });
      
      toast({
        title: 'Tasks Updated',
        description: `Tasks for "${workScope.name}" have been updated.`,
      });
      
      form.reset(values);
      router.push(`/projects/${project.id}`);
    } catch (err: any) {
      console.error('Failed to update scope tasks:', err);
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err?.message || 'Could not save work scope changes.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!project || !workScope) {
      return <Skeleton className="h-full w-full" />
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={workScope.name}
        subtitle={workScope.description || `Manage tasks, targets, and execution order for ${project.name}.`}
        badge={`${fields.length} Tasks`}
        icon={<Layers className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.back()}
            className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20 gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <CardTitle className="text-base font-bold text-gray-900">Tasks</CardTitle>
                <CardDescription className="text-xs">
                  {canEditStructure ? 'Drag and drop tasks to reorder them.' : 'Staff members can only add new tasks.'}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <Table>
                    <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                      <TableRow className="hover:bg-transparent border-none">
                        <TableHead className="w-[40px] h-9"></TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Task Name</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Priority</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Due Date</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Minutes/Qty</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Quantity (Target / Done)</TableHead>
                        <TableHead className="w-[50px] h-9"></TableHead>
                      </TableRow>
                    </TableHeader>
                                    <TableBody>
                                        <SortableContext 
                                            items={fields.map(f => f.id)}
                                            strategy={verticalListSortingStrategy}
                                        >
                                            {fields.map((field, index) => {
                                                const isExisting = workScope.tasks.some(t => t.id === field.id);
                                                return (
                                                    <SortableTaskRow 
                                                        key={field.id}
                                                        id={field.id}
                                                        index={index}
                                                        form={form}
                                                        remove={remove}
                                                        canRemove={fields.length > 1}
                                                        canManage={canAddTask}
                                                        canEditStructure={canEditStructure}
                                                        isExistingTask={isExisting}
                                                        taskTemplates={filteredTaskTemplates}
                                                        openTaskPopovers={openTaskPopovers}
                                                        setOpenTaskPopovers={setOpenTaskPopovers}
                                                        handleTaskTemplateSelect={handleTaskTemplateSelect}
                                                    />
                                                )
                                            })}
                                        </SortableContext>
                                    </TableBody>
                                </Table>
                            </DndContext>
                        </div>
                         {canAddTask && (
                             <div className="flex items-center gap-2.5 mt-4 ml-4 pb-4">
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
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            type="button"
                                            disabled={!workScope.name}
                                            className="rounded-xl text-xs font-semibold gap-1.5 hover:bg-muted"
                                        >
                                          <PlusCircle className="h-4 w-4 text-emerald-600"/>
                                          Add Task
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent className="rounded-2xl">
                                        <DialogHeader>
                                            <DialogTitle>Add New Task</DialogTitle>
                                            <DialogDescription className="text-xs">Create a new task name in the database and add it to scope "{workScope.name}".</DialogDescription>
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
                                            <Input value={newTaskTemplateName} onChange={(e) => setNewTaskTemplateName(e.target.value)} placeholder="e.g. Cable Termination & Testing" className="rounded-xl text-xs" />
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
                        )}
                    </CardContent>
                  </Card>
                    {canAddTask && (
                      <div className="flex justify-end">
                        <Button type="submit" disabled={form.formState.isSubmitting || isSubmitting} className="w-full sm:w-auto rounded-xl h-11 px-8 font-semibold bg-[#52ab76] hover:bg-[#439663] text-white shadow-sm">
                            {(form.formState.isSubmitting || isSubmitting) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {(form.formState.isSubmitting || isSubmitting) ? 'Saving Changes...' : 'Save Changes'}
                        </Button>
                      </div>
                    )}
          </form>
        </Form>
    </div>
  );
}
