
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
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Loader2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { TaskPriority, TaskStatus, WorkScope, TaskTemplate, WorkScopeTemplate } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];

const taskSchema = z.object({
  name: z.string().min(1, 'Task name is required.'),
  priority: z.enum(['Low', 'Medium', 'High']),
  dueDate: z.string().min(1, 'Due date is required.'),
  minutesPerQty: z.coerce.number().min(0, 'Must be non-negative.'),
  quantity: z.coerce.number().min(0).optional(),
});

const workScopeSchema = z.object({
  name: z.string().min(1, 'Work scope name is required.'),
  description: z.string().optional(),
  tasks: z.array(taskSchema),
});

export default function NewSiteWorkScopePage() {
  const router = useRouter();
  const { projectId, siteId } = useParams<{ projectId: string; siteId: string }>();
  const { projects, updateProject, isLoading } = useProjects();
  const project = projects.find(p => p.id === projectId);
  const site = project?.projectSites?.find(s => s.id === siteId);
  
  const firestore = useFirestore();
  const { toast } = useToast();

  const workScopeTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'workScopeTemplates') : null), [firestore]);
  const { data: workScopeTemplates } = useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);

  const taskTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'taskTemplates') : null), [firestore]);
  const { data: taskTemplates } = useCollection<TaskTemplate>(taskTemplatesCollection);

  const [openPopover, setOpenPopover] = useState(false);

  const form = useForm<z.infer<typeof workScopeSchema>>({
    resolver: zodResolver(workScopeSchema),
    defaultValues: { name: '', description: '', tasks: [] },
  });

  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: "tasks"
  });

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof workScopeSchema>) {
    if (!project || !site) return;

    const newWorkScope: WorkScope = {
      id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      name: values.name,
      description: values.description || '',
      tasks: values.tasks.map(t => ({
        id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        status: 'To-do',
        quantityDone: 0,
        ...t,
        updatedAt: new Date().toISOString(),
      })),
    };

    const updatedSite = {
      ...site,
      workScopes: [...(site.workScopes || []), newWorkScope]
    };
    
    const updatedSites = project.projectSites!.map(s => s.id === siteId ? updatedSite : s);

    updateProject({ ...project, projectSites: updatedSites, updatedAt: new Date().toISOString() });
    
    toast({ title: 'Work Scope Added', description: `Scope "${values.name}" created for site ${site.name}.` });
    form.reset();
    router.push(`/projects/${projectId}/sites/${siteId}`);
  }

  if (isLoading) return <Skeleton className="h-screen w-full" />;
  if (!project || !site) return <div>Site not found.</div>;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
        <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to {site.name}
        </Button>

        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle className="font-headline text-2xl">Add Work Scope to Site</CardTitle>
                        <CardDescription>Define individual deliverables for this project site.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Scope Template</FormLabel>
                                    <Popover open={openPopover} onOpenChange={setOpenPopover}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button variant="outline" role="combobox" className={cn("w-full justify-between", !field.value && "text-muted-foreground")}>
                                                    {field.value || "Select a predefined scope..."}
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search scope..." />
                                                <CommandList>
                                                    <CommandEmpty>No templates.</CommandEmpty>
                                                    <CommandGroup>
                                                        {workScopeTemplates?.map(t => (
                                                            <CommandItem
                                                                key={t.id}
                                                                value={t.name}
                                                                onSelect={() => {
                                                                    form.setValue("name", t.name);
                                                                    if (t.description) form.setValue("description", t.description);
                                                                    const associatedTasks = taskTemplates?.filter(tt => tt.workScopeTemplateName === t.name)
                                                                        .map(tt => ({ name: tt.name, priority: 'Medium' as const, dueDate: '', minutesPerQty: tt.defaultMinutesPerQty || 0 }));
                                                                    if (associatedTasks) form.setValue('tasks', associatedTasks);
                                                                    setOpenPopover(false);
                                                                }}
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", t.name === field.value ? "opacity-100" : "opacity-0")} />
                                                                {t.name}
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
                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Description</FormLabel>
                                <FormControl><Textarea placeholder="Scope details..." {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Scope Tasks</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Task Name</TableHead>
                                        <TableHead>Priority</TableHead>
                                        <TableHead>Due Date</TableHead>
                                        <TableHead>Mins/Qty</TableHead>
                                        <TableHead>Qty</TableHead>
                                        <TableHead className="w-[50px]"></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {fields.map((field, index) => (
                                        <TableRow key={field.id}>
                                            <TableCell>
                                                <FormField control={form.control} name={`tasks.${index}.name`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl></FormItem>)} />
                                            </TableCell>
                                            <TableCell>
                                                <FormField control={form.control} name={`tasks.${index}.priority`} render={({ field }) => (
                                                    <Select onValueChange={field.onChange} value={field.value}>
                                                        <FormControl><SelectTrigger className="w-24"><SelectValue /></SelectTrigger></FormControl>
                                                        <SelectContent>{priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                                                    </Select>
                                                )} />
                                            </TableCell>
                                            <TableCell>
                                                <FormField control={form.control} name={`tasks.${index}.dueDate`} render={({ field }) => (<FormItem><FormControl><Input type="date" {...field} /></FormControl></FormItem>)} />
                                            </TableCell>
                                            <TableCell>
                                                <FormField control={form.control} name={`tasks.${index}.minutesPerQty`} render={({ field }) => (<FormItem><FormControl><Input type="number" {...field} className="w-20" /></FormControl></FormItem>)} />
                                            </TableCell>
                                            <TableCell>
                                                <FormField control={form.control} name={`tasks.${index}.quantity`} render={({ field }) => (<FormItem><FormControl><Input type="number" {...field} className="w-20" /></FormControl></FormItem>)} />
                                            </TableCell>
                                            <TableCell>
                                                <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                        <Button type="button" variant="outline" className="mt-4" onClick={() => append({ name: '', priority: 'Medium', dueDate: '', minutesPerQty: 0, quantity: 1 })}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Add Task
                        </Button>
                    </CardContent>
                </Card>

                <div className="flex justify-end pt-4">
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : 'Create Work Scope'}
                    </Button>
                </div>
            </form>
        </Form>
    </div>
  );
}
