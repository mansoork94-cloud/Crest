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
  name: z.string().min(1, 'Task name is required.'),
  priority: z.enum(priorities),
  dueDate: z.string().min(1, 'Due date is required.'),
  minutesPerQty: z.coerce.number().min(0, 'Must be a positive number.'),
  quantity: z.coerce.number().optional(),
  notes: z.string().optional(),
  status: z.enum(statuses).optional(),
  quantityDone: z.coerce.number().optional(),
  loggedHours: z.coerce.number().optional(),
  updatedAt: z.string().optional(),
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
            <TableCell>
                <FormField
                    control={form.control}
                    name={`tasks.${index}.name`}
                    render={({ field: taskField }) => (
                        <FormItem>
                            <Popover open={openTaskPopovers[index]} onOpenChange={(open) => !isRowDisabled && setOpenTaskPopovers(prev => ({...prev, [index]: open}))}>
                            <PopoverTrigger asChild>
                                <FormControl>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    className={cn("w-full lg:w-[200px] justify-between h-9", !taskField.value && "text-muted-foreground")}
                                    disabled={isRowDisabled}
                                >
                                    <span className="truncate">{taskField.value || "Select task"}</span>
                                    {!isRowDisabled && <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />}
                                </Button>
                                </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[200px] p-0">
                                <Command>
                                <CommandInput placeholder="Search task..." />
                                <CommandList>
                                    <CommandEmpty>No task template found.</CommandEmpty>
                                    <CommandGroup>
                                    {taskTemplates?.map(template => (
                                        <CommandItem
                                        key={template.id}
                                        value={template.name}
                                        onSelect={() => handleTaskTemplateSelect(index, template)}
                                        >
                                        <Check className={cn("mr-2 h-4 w-4", template.name === taskField.value ? "opacity-100" : "opacity-0")} />
                                        {template.name}
                                        </CommandItem>
                                    ))}
                                    </CommandGroup>
                                </CommandList>
                                </Command>
                            </PopoverContent>
                            </Popover>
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
  
  const isSystemManager = profile?.role === 'admin' || profile?.role === 'manager';
  const currentUserProjectRole = (Array.isArray(project.members) ? project.members : []).find(m => m.uid === profile?.uid)?.role;
  const isProjectStaff = currentUserProjectRole === 'owner' || currentUserProjectRole === 'editor';

  const canEditStructure = isSystemManager;
  const canAddTask = isSystemManager || isProjectStaff;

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
      if (!firestore || !newTaskTemplateName.trim()) return;
       if (!newTemplateWorkScope) {
        toast({ variant: 'destructive', title: 'Error', description: 'Please select a work scope for the template.' });
        return;
      }
      try {
        const newTemplate = { name: newTaskTemplateName.trim(), defaultMinutesPerQty: newTaskTemplateMins, workScopeTemplateName: newTemplateWorkScope };
        await addDoc(collection(firestore, 'taskTemplates'), newTemplate);
        
        const latestTaskIndex = fields.length - 1;
        if (latestTaskIndex >= 0 && form.getValues(`tasks.${latestTaskIndex}.name`) === '') {
            form.setValue(`tasks.${latestTaskIndex}.name`, newTemplate.name);
            form.setValue(`tasks.${latestTaskIndex}.minutesPerQty`, newTemplate.defaultMinutesPerQty);
        }

        toast({ title: 'Task template added.' });
        setShowAddTaskTemplateDialog(false);
        setNewTaskTemplateName('');
        setNewTaskTemplateMins(0);
        setNewTemplateWorkScope('');
      } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
      }
  };
  
  const onSubmit = async (values: z.infer<typeof workScopeSchema>) => {
    await new Promise(resolve => setTimeout(resolve, 800));

    const deletedTaskIds = workScope.tasks
      .filter(oldTask => !values.tasks.some(newTask => newTask.id === oldTask.id))
      .map(t => t.id);

    const updatedTasks = values.tasks.map(taskData => {
        const existingTask = workScope.tasks.find(t => t.id === taskData.id);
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

    const updatedWorkScopes = project.workScopes.map(ws => ws.id === workScope.id ? updatedWorkScope : ws);
    
    let updatedGroupWorkLogs = project.groupWorkLogs || [];
    if (deletedTaskIds.length > 0) {
      updatedGroupWorkLogs = updatedGroupWorkLogs.map(log => ({
        ...log,
        loggedTasks: log.loggedTasks.filter(lt => !deletedTaskIds.includes(lt.taskId))
      }));
    }

    const handleUpdate = onUpdate || updateProject;

    handleUpdate({ 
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
  };

  if (!project || !workScope) {
      return <Skeleton className="h-full w-full" />
  }

  return (
    <div className="flex flex-col h-full">
      <header className="bg-card border-b p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
            <Button variant="ghost" onClick={() => router.back()} className="mb-4">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
            </Button>
            <div className="flex flex-col sm:flex-row gap-4 justify-between items-start">
                <div>
                    <h1 className="text-3xl font-headline text-2xl font-bold text-foreground">{workScope.name}</h1>
                    <p className="mt-1 text-muted-foreground max-w-2xl">{workScope.description}</p>
                </div>
            </div>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-4 sm:p-6 bg-background/50">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <div className="max-w-7xl mx-auto">
                <div className="mb-6">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-2xl font-headline font-bold">Tasks</h2>
                        <CardDescription>
                            {canEditStructure ? "Drag and drop tasks to reorder them." : "Staff members can only add new tasks."}
                        </CardDescription>
                    </div>
                    <Card>
                      <CardContent className="p-0">
                         <div className="rounded-md border overflow-hidden">
                            <DndContext 
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragEnd={handleDragEnd}
                            >
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-[40px]"></TableHead>
                                            <TableHead>Task Name</TableHead>
                                            <TableHead>Priority</TableHead>
                                            <TableHead>Due Date</TableHead>
                                            <TableHead>Minutes/Qty</TableHead>
                                            <TableHead>Quantity (Target / Done)</TableHead>
                                            <TableHead className="w-[50px]"></TableHead>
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
                            <div className="flex items-center gap-2 mt-4 ml-4 pb-4">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => append({ name: '', priority: 'Medium', dueDate: '', minutesPerQty: 0 })}
                                >
                                    <PlusCircle className="mr-2 h-4 w-4" />
                                    Add Task Row
                                </Button>
                                <Dialog open={showAddTaskTemplateDialog} onOpenChange={setShowAddTaskTemplateDialog}>
                                    <DialogTrigger asChild>
                                        <Button variant="outline" size="sm" type="button" disabled={!workScope.name}><PlusCircle className="mr-2 h-4 w-4"/> New Template</Button>
                                    </DialogTrigger>
                                    <DialogContent>
                                        <DialogHeader>
                                            <DialogTitle>Add New Task Template</DialogTitle>
                                            <DialogDescription>Create a new reusable task template.</DialogDescription>
                                        </DialogHeader>
                                        <div className="space-y-4 py-2">
                                            <div className="grid gap-2">
                                                <Label>Work Scope</Label>
                                                <Select value={newTemplateWorkScope} onValueChange={setNewTemplateWorkScope}>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select a work scope" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {workScopeTemplates?.map(template => (
                                                            <SelectItem key={template.id} value={template.name}>{template.name}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                          <div className="grid gap-2">
                                            <Label>Task Name</Label>
                                            <Input value={newTaskTemplateName} onChange={(e) => setNewTaskTemplateName(e.target.value)} placeholder="e.g. Install Camera" />
                                          </div>
                                          <div className="grid gap-2">
                                            <Label>Default Minutes per Quantity</Label>
                                            <Input type="number" value={newTaskTemplateMins} onChange={(e) => setNewTaskTemplateMins(Number(e.target.value))} placeholder="e.g. 30" />
                                          </div>
                                        </div>
                                        <DialogFooter>
                                            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                                            <Button onClick={handleAddNewTaskTemplate}>Add Template</Button>
                                        </DialogFooter>
                                    </DialogContent>
                                </Dialog>
                            </div>
                        )}
                      </CardContent>
                    </Card>
                     {canAddTask && (
                      <div className="flex justify-end mt-6">
                        <Button type="submit" disabled={!form.formState.isDirty || form.formState.isSubmitting}>
                            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
                        </Button>
                      </div>
                    )}
                </div>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
}
