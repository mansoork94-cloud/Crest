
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
import { useFirestore, useDoc, useMemoFirebase, useCollection, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, addDoc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown, Loader2, Trash2, Layers } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { SiteDetail, WorkScope, TaskPriority, TaskStatus, TaskTemplate, WorkScopeTemplate } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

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
  const params = useParams<{ siteDetailId: string }>();
  const { siteDetailId } = params;
  const firestore = useFirestore();
  const { toast } = useToast();

  const siteDetailRef = useMemoFirebase(() => (firestore ? doc(firestore, 'siteDetails', siteDetailId) : null), [firestore, siteDetailId]);
  const { data: siteDetail, isLoading: isSiteLoading } = useDoc<SiteDetail>(siteDetailRef);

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
    if (!firestore || !siteDetail) return;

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

    const updatedWorkScopes = [...(siteDetail.workScopes || []), newWorkScope];
    updateDocumentNonBlocking(siteDetailRef!, { workScopes: updatedWorkScopes });
    
    toast({ title: 'Work Scope Added', description: `Scope "${values.name}" created for site ${siteDetail.name}.` });
    form.reset();
    router.push(`/site-details/${siteDetailId}?tab=work-scopes`);
  }

  if (isSiteLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
            title="New Site Work Scope"
            subtitle={`Define deliverables and scope tasks for ${siteDetail?.name || 'this site'}.`}
            badge={`${fields.length} Task${fields.length === 1 ? '' : 's'}`}
            icon={<Layers className="h-5 w-5" />}
            actions={
                <Button
                    variant="outline"
                    onClick={() => router.back()}
                    className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5"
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
                        <CardTitle className="text-base font-bold text-gray-900">Scope Details</CardTitle>
                        <CardDescription className="text-xs text-gray-500">Define deliverables for {siteDetail?.name}.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5 p-5 sm:p-6">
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

                <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">Scope Tasks</CardTitle>
                            <CardDescription className="text-xs text-gray-500">Add and configure task deliverables for this work scope.</CardDescription>
                        </div>
                        <Button type="button" variant="outline" size="sm" className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 hover:text-[#52ab76] rounded-lg" onClick={() => append({ name: '', priority: 'Medium', dueDate: '', minutesPerQty: 0, quantity: 1 })}>
                            <PlusCircle className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" /> Add Task
                        </Button>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-5">
                        <div className="rounded-xl border border-gray-100 overflow-hidden">
                            <Table>
                                <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                    <TableRow className="hover:bg-transparent border-none">
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Task Name</TableHead>
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Priority</TableHead>
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Due Date</TableHead>
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Mins/Qty</TableHead>
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Qty</TableHead>
                                        <TableHead className="w-[50px] text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9"></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {fields.map((field, index) => (
                                        <TableRow key={field.id} className="hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80">
                                            <TableCell>
                                                <FormField control={form.control} name={`tasks.${index}.name`} render={({ field }) => (<FormItem><FormControl><Input {...field} className="h-9 text-xs rounded-lg border-gray-200 bg-white" /></FormControl></FormItem>)} />
                                            </TableCell>
                                            <TableCell>
                                                <FormField control={form.control} name={`tasks.${index}.priority`} render={({ field }) => (
                                                    <Select onValueChange={field.onChange} value={field.value}>
                                                        <FormControl><SelectTrigger className="h-9 text-xs rounded-lg border-gray-200 bg-white"><SelectValue /></SelectTrigger></FormControl>
                                                        <SelectContent className="text-xs rounded-xl">{priorities.map(p => <SelectItem key={p} value={p} className="text-xs">{p}</SelectItem>)}</SelectContent>
                                                    </Select>
                                                )} />
                                            </TableCell>
                                            <TableCell>
                                                <FormField control={form.control} name={`tasks.${index}.dueDate`} render={({ field }) => (<FormItem><FormControl><Input type="date" {...field} className="h-9 text-xs rounded-lg border-gray-200 bg-white" /></FormControl></FormItem>)} />
                                            </TableCell>
                                            <TableCell>
                                                <FormField control={form.control} name={`tasks.${index}.minutesPerQty`} render={({ field }) => (<FormItem><FormControl><Input type="number" {...field} className="w-20 h-9 text-xs rounded-lg border-gray-200 bg-white" /></FormControl></FormItem>)} />
                                            </TableCell>
                                            <TableCell>
                                                <FormField control={form.control} name={`tasks.${index}.quantity`} render={({ field }) => (<FormItem><FormControl><Input type="number" {...field} className="w-20 h-9 text-xs rounded-lg border-gray-200 bg-white" /></FormControl></FormItem>)} />
                                            </TableCell>
                                            <TableCell>
                                                <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)} className="h-8 w-8 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg"><Trash2 className="h-4 w-4" /></Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>

                <div className="flex justify-end pt-2">
                    <Button type="submit" disabled={form.formState.isSubmitting} className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg h-9 px-6 text-xs font-bold shadow-xs transition-colors">
                        {form.formState.isSubmitting ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : 'Create Work Scope'}
                    </Button>
                </div>
            </form>
        </Form>
    </div>
  );
}
