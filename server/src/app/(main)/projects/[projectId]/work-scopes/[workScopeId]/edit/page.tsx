'use client';

import { useState, useEffect } from 'react';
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
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, PlusCircle, Trash2, Check, ChevronsUpDown, GripVertical, Loader2, Edit, FolderKanban, CheckSquare, Copy } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { TaskPriority, TaskStatus, WorkScope, WorkScopeTemplate } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, addDoc } from 'firebase/firestore';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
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
  dueDate: z.string().optional().default(''),
  minutesPerQty: z.coerce.number().min(0, 'Must be a non-negative number.').default(0),
  quantity: z.coerce.number().min(0).optional(),
  notes: z.string().optional(),
  status: z.enum(statuses).optional(),
  quantityDone: z.coerce.number().min(0).optional(),
  loggedHours: z.coerce.number().min(0).optional(),
  updatedAt: z.string().optional(),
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
}

function SortableTaskRow({ id, index, form, remove, canRemove }: SortableRowProps) {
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
                <FormField control={form.control} name={`tasks.${index}.name`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
            </TableCell>
            <TableCell>
                 <FormField control={form.control} name={`tasks.${index}.priority`} render={({ field }) => (
                    <FormItem>
                        <Select onValueChange={field.onChange} value={field.value} defaultValue={field.value}>
                            <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent>{priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.dueDate`} render={({ field }) => (<FormItem><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>)} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.minutesPerQty`} render={({ field }) => (<FormItem><FormControl><Input type="number" min="0" {...field} /></FormControl><FormMessage /></FormItem>)} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.quantity`} render={({ field }) => (<FormItem><FormControl><Input type="number" min="0" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
            </TableCell>
            <TableCell className="w-[50px] text-right">
                <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
            </TableCell>
        </TableRow>
    );
}

export default function EditWorkScopePage() {
  const router = useRouter();
  const params = useParams<{ projectId: string; workScopeId: string }>();
  const { projectId, workScopeId } = params;
  
  const { projects, updateProject, isLoading } = useProjects();
  const project = projects.find(p => p.id === projectId);
  const workScope = project?.workScopes.find(ws => ws.id === workScopeId);

  const { toast } = useToast();
  const firestore = useFirestore();

  const [openPopover, setOpenPopover] = useState(false);
  const [showAddScopeNameDialog, setShowAddScopeNameDialog] = useState(false);
  const [newScopeName, setNewScopeName] = useState('');

  const workScopeTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'workScopeTemplates') : null), [firestore]);
  const { data: workScopeTemplates } = useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);

  const form = useForm<z.infer<typeof workScopeSchema>>({
    resolver: zodResolver(workScopeSchema),
    defaultValues: {
      name: '',
      description: '',
      tasks: [],
    },
  });

  const { fields, append, remove, move } = useFieldArray({
    control: form.control,
    name: "tasks"
  });

  useEffect(() => {
    if (workScope) {
      form.reset({
        name: workScope.name,
        description: workScope.description,
        tasks: workScope.tasks.map(t => ({
          ...t,
          minutesPerQty: t.minutesPerQty || 0,
        })),
      });
    }
  }, [workScope, form]);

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
  const [bulkDueDate, setBulkDueDate] = useState('');

  async function onSubmit(values: z.infer<typeof workScopeSchema>) {
    if (!project || !workScope || isSubmitting) return;

    try {
      setIsSubmitting(true);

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
          } else {
              return {
                  id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
                  status: 'To-do' as TaskStatus,
                  quantityDone: 0,
                  ...taskData,
                  updatedAt: new Date().toISOString(),
              };
          }
      });

      const updatedWorkScope: WorkScope = {
        ...workScope,
        name: values.name,
        description: values.description || '',
        tasks: updatedTasks,
      };

      const existingScopes = getSafeWorkScopes(project.workScopes);
      const updatedWorkScopes = existingScopes.map(ws => ws.id === workScopeId ? updatedWorkScope : ws);
      
      let updatedGroupWorkLogs = project.groupWorkLogs || [];
      if (deletedTaskIds.length > 0) {
        updatedGroupWorkLogs = updatedGroupWorkLogs.map(log => ({
          ...log,
          loggedTasks: log.loggedTasks.filter(lt => !deletedTaskIds.includes(lt.taskId))
        }));
      }

      await updateProject({ 
        ...project, 
        workScopes: updatedWorkScopes, 
        groupWorkLogs: updatedGroupWorkLogs,
        updatedAt: new Date().toISOString() 
      });
      
      toast({
        title: 'Work Scope Updated',
        description: `The work scope "${values.name}" has been updated.`,
      });
      router.push(`/projects/${projectId}`);
    } catch (err: any) {
      console.error('Failed to update work scope:', err);
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err.message || 'Could not save work scope changes.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }
  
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
          title="Edit Work Scope"
          subtitle="Project not found."
          icon={<Edit className="h-5 w-5" />}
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
          <CardContent className="p-6 text-sm text-gray-600">Project not found.</CardContent>
        </Card>
      </div>
    );
  }
  if (!workScope) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Edit Work Scope"
          subtitle="Work scope not found."
          icon={<Edit className="h-5 w-5" />}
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
          <CardContent className="p-6 text-sm text-gray-600">Work scope not found.</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Edit Work Scope"
        subtitle={`Update details and task ordering for ${workScope.name} (${project.name}).`}
        badge={`${fields.length} Task${fields.length !== 1 ? 's' : ''}`}
        icon={<Edit className="h-5 w-5" />}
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
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
                            <FolderKanban className="h-4 w-4" />
                        </div>
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">Scope Configuration</CardTitle>
                            <CardDescription className="text-xs text-gray-500">Update details for {workScope.name}.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-4 sm:p-6 space-y-5">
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
                                                    className={cn("w-full justify-between h-10", !field.value && "text-muted-foreground")}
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
                                            <Button variant="outline" size="icon" type="button"><PlusCircle className="h-4 w-4" /></Button>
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
                                <Textarea placeholder="Describe this scope of work..." {...field} value={field.value ?? ''} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </CardContent>
            </Card>

            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
                                <CheckSquare className="h-4 w-4" />
                            </div>
                            <div>
                                <CardTitle className="text-base font-bold text-gray-900">Tasks</CardTitle>
                                <CardDescription className="text-xs text-gray-500">Add, edit, or remove tasks. Drag and drop to reorder.</CardDescription>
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
                <CardContent className="p-4 sm:p-5">
                    <div className="rounded-xl border border-gray-100 overflow-hidden bg-white">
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
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Quantity</TableHead>
                                        <TableHead className="w-[50px] h-9"></TableHead>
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
                    </div>
                </CardContent>
            </Card>
            
            <div className="flex justify-end pt-2">
                <Button type="submit" disabled={form.formState.isSubmitting || isSubmitting} className="rounded-xl h-10 px-6 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-sm">
                    {(form.formState.isSubmitting || isSubmitting) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save Changes
                </Button>
            </div>
        </form>
    </Form>
    </div>
  );
}
