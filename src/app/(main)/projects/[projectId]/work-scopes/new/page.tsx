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
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, PlusCircle, Trash2, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { TaskPriority, TaskStatus, WorkScope, WorkScopeTemplate, TaskTemplate } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useFirestore, useCollection, useMemoFirebase, addDocumentNonBlocking } from '@/firebase';
import { collection, addDoc } from 'firebase/firestore';
import { Label } from '@/components/ui/label';

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];

const taskSchema = z.object({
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

  const { fields, append, remove, update } = useFieldArray({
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

  async function onSubmit(values: z.infer<typeof workScopeSchema>) {
    if (!project) return;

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
    router.push(`/projects/${projectId}`);
  }

  const handleAddNewScopeName = async () => {
    if (!firestore || !newScopeName.trim()) return;

    try {
        await addDocumentNonBlocking(collection(firestore, 'workScopeTemplates'), {
            name: newScopeName.trim(),
            description: '',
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


  if (isLoading) return <div>Loading...</div>;
  if (!project) return <div>Project not found.</div>;

  return (
    <>
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/projects/${projectId}`}>
                <ArrowLeft />
                Back to {project.name}
            </Link>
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
                                                    className={cn("w-full justify-between", !field.value && "text-muted-foreground")}
                                                >
                                                    {field.value || "Select a scope name"}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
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
                    <CardDescription>Add tasks that belong to this work scope.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Task Name</TableHead>
                                    <TableHead>Priority</TableHead>
                                    <TableHead>Due Date</TableHead>
                                    <TableHead>Minutes/Qty</TableHead>
                                    <TableHead>Quantity</TableHead>
                                    <TableHead className="w-[50px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {fields.map((field, index) => (
                                    <TableRow key={field.id}>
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
                                                                className={cn("w-[200px] justify-between", !taskField.value && "text-muted-foreground")}
                                                            >
                                                                {taskField.value || "Select task"}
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
                                                                {filteredTaskTemplates?.map(template => (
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
                                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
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
                                        <TableCell>
                                            <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)} disabled={fields.length <= 1}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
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
                                    <Input type="number" min="0" value={newTaskTemplateMins} onChange={(e) => setNewTaskTemplateMins(Number(e.target.value))} placeholder="e.g. 30" />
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
            
            <div className="flex justify-end">
                <Button type="submit" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting ? 'Creating...' : 'Create Work Scope'}
                </Button>
            </div>
        </form>
    </Form>
    </>
  );
}
