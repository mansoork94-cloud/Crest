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
import { useProjects } from '@/context/projects-context';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Loader2, Trash2, GripVertical } from 'lucide-react';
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
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];

const taskSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, 'Task name is required.'),
  priority: z.enum(priorities),
  dueDate: z.string().min(1, 'Due date is required.'),
  minutesPerQty: z.coerce.number().min(0, 'Must be a non-negative number.'),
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
        <TableRow ref={setNodeRef} style={style} className={cn(isDragging && "bg-muted shadow-lg")}>
            <TableCell className="w-[40px] px-2">
                <Button variant="ghost" size="icon" className="h-8 w-8 cursor-grab active:cursor-grabbing" {...attributes} {...listeners}>
                    <GripVertical className="h-4 w-4 text-muted-foreground" />
                </Button>
            </TableCell>
            <TableCell>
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
                                    className={cn("w-full lg:w-[200px] justify-between h-10", !taskField.value && "text-muted-foreground")}
                                >
                                    <span className="truncate">{taskField.value || "Select task"}</span>
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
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
                        <Select onValueChange={field.onChange} value={field.value} defaultValue={field.value}>
                            <FormControl><SelectTrigger className="w-full lg:w-28 h-10"><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent>{priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.dueDate`} render={({ field }) => (<FormItem><FormControl><Input type="date" {...field} className="w-full lg:w-36 h-10" /></FormControl><FormMessage /></FormItem>)} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.minutesPerQty`} render={({ field }) => (<FormItem><FormControl><Input type="number" min="0" {...field} className="w-full lg:w-24 h-10" /></FormControl><FormMessage /></FormItem>)} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.quantity`} render={({ field }) => (<FormItem><FormControl><Input type="number" min="0" {...field} value={field.value ?? ''} className="w-full lg:w-24 h-10" /></FormControl><FormMessage /></FormItem>)} />
            </TableCell>
            <TableCell className="w-[50px] text-right">
                <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)} disabled={!canRemove}>
                    <Trash2 className="h-4 w-4 text-destructive" />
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

  async function onSubmit(values: z.infer<typeof workScopeSchema>) {
    if (!project) return;

    await new Promise(resolve => setTimeout(resolve, 800));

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

    const updatedWorkScopes = [...(project.workScopes || []), newWorkScope];
    updateProject({ ...project, workScopes: updatedWorkScopes, updatedAt: new Date().toISOString() });
    
    toast({
      title: 'Work Scope Created',
      description: `The work scope "${values.name}" with ${values.tasks.length} task(s) has been added.`,
    });
    form.reset({}, { keepValues: true });
    router.back();
  }

  const handleAddNewScopeName = async () => {
    if (!firestore || !newScopeName.trim()) return;

    try {
        await addDoc(collection(firestore, 'workScopeTemplates'), {
            name: newScopeName.trim(),
            description: '',
            createdAt: new Date().toISOString(),
        });
        form.setValue('name', newScopeName.trim());
        toast({ title: 'Work scope name added' });
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
    
    setShowAddScopeNameDialog(false);
    setNewScopeName('');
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


  if (isLoading) return <div className="p-12 text-center"><Loader2 className="animate-spin h-8 w-8 mx-auto" /></div>;
  if (!project) return <div>Project not found.</div>;

  return (
    <>
    <Form {...form}>
        <Button variant="ghost" onClick={() => router.back()} className="mb-6">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
        </Button>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="font-headline text-2xl">Create New Work Scope</CardTitle>
                    <CardDescription>Define a new scope of work and its initial tasks for the project "{project.name}".</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Work Scope Name</FormLabel>
                                <div className="flex items-center gap-2">
                                    <Popover open={openPopover} onOpenChange={setOpenPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value || "Select a scope name"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" onCloseAutoFocus={(e) => e.preventDefault()}>
                                            <Command>
                                                <CommandInput placeholder="Search scope name..." />
                                                <CommandList>
                                                    <CommandEmpty>No scope name found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {workScopeTemplates?.map(template => (
                                                            <CommandItem
                                                                key={template.id}
                                                                value={template.name}
                                                                onSelect={() => {
                                                                    form.setValue("name", template.name);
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
                                                                <Check className={cn("mr-2 h-4 w-4", template.name === field.value ? "opacity-100" : "opacity-0")} />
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
                                            <Button variant="outline" size="icon" type="button" className="h-10 w-10 shrink-0"><PlusCircle className="h-4 w-4" /></Button>
                                        </DialogTrigger>
                                        <DialogContent>
                                            <DialogHeader>
                                                <DialogTitle>Add New Scope Name</DialogTitle>
                                                <DialogDescription>Enter the name for a new reusable work scope.</DialogDescription>
                                            </DialogHeader>
                                            <Input value={newScopeName} onChange={(e) => setNewScopeName(e.target.value)} placeholder="New Scope Name" />
                                            <DialogFooter>
                                                <DialogClose asChild>
                                                    <Button variant="outline" onClick={() => setNewScopeName('')}>Cancel</Button>
                                                </DialogClose>
                                                <Button onClick={handleAddNewScopeName}>Add</Button>
                                            </DialogFooter>
                                        </DialogContent>
                                    </Dialog>
                                </div>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="description"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Description</FormLabel>
                            <FormControl>
                                <Textarea placeholder="Describe this scope of work..." {...field} value={field.value || ''}/>
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Tasks</CardTitle>
                    <CardDescription>Drag and drop tasks to reorder them.</CardDescription>
                </CardHeader>
                <CardContent>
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
                                        <TableHead>Quantity</TableHead>
                                        <TableHead className="w-[50px]"></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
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
                     <div className="flex items-center gap-2 mt-4">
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
                                <Button variant="outline" size="sm" type="button" disabled={!workScopeName}><PlusCircle className="mr-2 h-4 w-4"/> New Template</Button>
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
                </CardContent>
            </Card>
            
            <div className="flex justify-end pt-4">
                <Button type="submit" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Create Work Scope
                </Button>
            </div>
        </form>
    </Form>
    </>
  );
}
