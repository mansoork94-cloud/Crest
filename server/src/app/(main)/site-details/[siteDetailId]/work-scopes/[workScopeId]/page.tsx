
'use client';

import { useState, useMemo, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth, useCollection } from '@/firebase';
import { doc, collection, addDoc } from 'firebase/firestore';
import type { SiteDetail, WorkScope, Task, TaskPriority, TaskStatus, TaskTemplate, WorkScopeTemplate } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowLeft, PlusCircle, Trash2, Check, ChevronsUpDown, Loader2, GripVertical, Lock, Layers } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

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
  minutesPerQty: z.coerce.number().min(0, 'Must be positive.'),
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
    id, index, form, remove, canRemove, canManage, canEditStructure, isExistingTask,
    taskTemplates, openTaskPopovers, setOpenTaskPopovers, handleTaskTemplateSelect 
}: SortableRowProps) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !canEditStructure });
    const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 1 : 0, position: 'relative' as const };
    const isRowDisabled = !canEditStructure && isExistingTask;
    const canDeleteThisRow = canEditStructure || (!isExistingTask && canManage);

    return (
        <TableRow ref={setNodeRef} style={style} className={cn(isDragging && "bg-muted shadow-lg", isRowDisabled && "bg-muted/30 opacity-80")}>
            <TableCell className="w-[40px] px-2">
                {canEditStructure && <Button variant="ghost" size="icon" className="h-8 w-8 cursor-grab" {...attributes} {...listeners}><GripVertical className="h-4 w-4" /></Button>}
                {isRowDisabled && <Lock className="h-3 w-3 text-muted-foreground mx-auto" />}
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.name`} render={({ field: taskField }) => (
                    <FormItem>
                        <Popover open={openTaskPopovers[index]} onOpenChange={(open) => !isRowDisabled && setOpenTaskPopovers(prev => ({...prev, [index]: open}))}>
                            <PopoverTrigger asChild>
                                <Button variant="outline" className={cn("w-full lg:w-[200px] justify-between h-9", !taskField.value && "text-muted-foreground")} disabled={isRowDisabled}>
                                    <span className="truncate">{taskField.value || "Select task"}</span>
                                    {!isRowDisabled && <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[200px] p-0">
                                <Command><CommandInput placeholder="Search..." /><CommandList><CommandEmpty>No results.</CommandEmpty><CommandGroup>
                                    {taskTemplates?.map(t => <CommandItem key={t.id} value={t.name} onSelect={() => handleTaskTemplateSelect(index, t)}><Check className={cn("mr-2 h-4 w-4", t.name === taskField.value ? "opacity-100" : "opacity-0")} />{t.name}</CommandItem>)}
                                </CommandGroup></CommandList></Command>
                            </PopoverContent>
                        </Popover>
                    </FormItem>
                )} />
            </TableCell>
            <TableCell>
                 <FormField control={form.control} name={`tasks.${index}.priority`} render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value} disabled={isRowDisabled}>
                        <FormControl><SelectTrigger className="w-full lg:w-28 h-9"><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>{priorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                    </Select>
                )} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.dueDate`} render={({ field }) => (<Input type="date" {...field} className="w-full lg:w-36 h-9" disabled={isRowDisabled} />)} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.minutesPerQty`} render={({ field }) => (<Input type="number" {...field} className="w-full lg:w-24 h-9" disabled={isRowDisabled} />)} />
            </TableCell>
            <TableCell>
                <FormField control={form.control} name={`tasks.${index}.quantity`} render={({ field }) => (<Input type="number" {...field} value={field.value ?? ''} className="w-full lg:w-24 h-9" disabled={isRowDisabled} />)} />
            </TableCell>
            <TableCell className="text-right">
                {canDeleteThisRow && <Button variant="ghost" size="icon" onClick={() => remove(index)} disabled={!canRemove} className="h-8 w-8"><Trash2 className="h-4 w-4 text-destructive" /></Button>}
            </TableCell>
        </TableRow>
    );
}

export default function SiteWorkScopeDashboard() {
  const params = useParams<{ siteDetailId: string; workScopeId: string }>();
  const { siteDetailId, workScopeId } = params;
  const router = useRouter();
  const { profile } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();

  const siteDetailRef = useMemoFirebase(() => (firestore ? doc(firestore, 'siteDetails', siteDetailId) : null), [firestore, siteDetailId]);
  const { data: siteDetail, isLoading: isSiteLoading } = useDoc<SiteDetail>(siteDetailRef);

  const workScope = useMemo(() => siteDetail?.workScopes?.find(ws => ws.id === workScopeId), [siteDetail, workScopeId]);

  const taskTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'taskTemplates') : null), [firestore]);
  const { data: taskTemplates } = useCollection<TaskTemplate>(taskTemplatesCollection);

  const [openTaskPopovers, setOpenTaskPopovers] = useState<Record<number, boolean>>({});

  const form = useForm<z.infer<typeof workScopeSchema>>({
    resolver: zodResolver(workScopeSchema),
    defaultValues: { tasks: [] },
  });

  const { fields, append, remove, update, move } = useFieldArray({ control: form.control, name: "tasks" });

  useEffect(() => {
    if (workScope) {
      form.reset({ tasks: workScope.tasks.map(t => ({ ...t, minutesPerQty: t.minutesPerQty || 0 })) });
    }
  }, [workScope, form]);

  useLeavePrompt(form.formState.isDirty);
  
  const canEditStructure = profile?.role === 'admin' || profile?.role === 'manager';
  const canAddTask = canEditStructure || profile?.role === 'staff';

  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
        const oldIndex = fields.findIndex((item) => item.id === active.id);
        const newIndex = fields.findIndex((item) => item.id === over.id);
        move(oldIndex, newIndex);
    }
  };

  const filteredTaskTemplates = useMemo(() => taskTemplates?.filter(t => t.workScopeTemplateName === workScope?.name) || [], [taskTemplates, workScope]);

  const onSubmit = async (values: z.infer<typeof workScopeSchema>) => {
    if (!siteDetail || !workScope) return;
    const deletedTaskIds = workScope.tasks.filter(ot => !values.tasks.some(nt => nt.id === ot.id)).map(t => t.id);
    const updatedTasks = values.tasks.map(tData => {
        const existing = workScope.tasks.find(t => t.id === tData.id);
        if (existing) return { ...existing, ...tData, updatedAt: new Date().toISOString() };
        return { id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`, status: 'To-do' as TaskStatus, quantityDone: 0, ...tData, updatedAt: new Date().toISOString() };
    });

    const updatedWorkScope = { ...workScope, tasks: updatedTasks };
    const updatedWorkScopes = siteDetail.workScopes!.map(ws => ws.id === workScopeId ? updatedWorkScope : ws);
    
    let updatedGroupWorkLogs = siteDetail.groupWorkLogs || [];
    if (deletedTaskIds.length > 0) {
      updatedGroupWorkLogs = updatedGroupWorkLogs.map(log => ({ ...log, loggedTasks: log.loggedTasks.filter(lt => !deletedTaskIds.includes(lt.taskId)) }));
    }

    updateDocumentNonBlocking(siteDetailRef!, { workScopes: updatedWorkScopes, groupWorkLogs: updatedGroupWorkLogs });
    toast({ title: 'Site Tasks Updated' });
    form.reset(values);
    router.push(`/site-details/${siteDetailId}?tab=work-scopes`);
  };

  if (isSiteLoading || !siteDetail || !workScope) {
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
        title={workScope.name}
        subtitle={workScope.description || `Manage deliverables and task targets for ${siteDetail.name}.`}
        badge={`${fields.length} Deliverable${fields.length === 1 ? '' : 's'}`}
        icon={<Layers className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            onClick={() => router.back()}
            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {siteDetail.name}
          </Button>
        }
      />

      <Form {...form}><form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-row items-center justify-between">
                  <div>
                      <CardTitle className="text-base font-bold text-gray-900">Deliverables</CardTitle>
                      <CardDescription className="text-xs text-gray-500">Drag to reorder tasks or update quantities and target dates.</CardDescription>
                  </div>
                  {canAddTask && (
                      <Button type="button" variant="outline" size="sm" className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 hover:text-[#52ab76] rounded-lg" onClick={() => append({ name: '', priority: 'Medium', dueDate: '', minutesPerQty: 0, quantity: 1 })}>
                          <PlusCircle className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" /> Add Task
                      </Button>
                  )}
              </CardHeader>
              <CardContent className="p-0">
                  <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                      <Table>
                          <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                              <TableRow className="hover:bg-transparent border-none">
                                  <TableHead className="w-[40px] text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9"></TableHead>
                                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Task Deliverable</TableHead>
                                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Priority</TableHead>
                                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Due Date</TableHead>
                                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Mins/Qty</TableHead>
                                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Qty</TableHead>
                                  <TableHead className="w-[50px] text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9"></TableHead>
                              </TableRow>
                          </TableHeader>
                          <TableBody><SortableContext items={fields.map(f => f.id)} strategy={verticalListSortingStrategy}>
                              {fields.map((field, index) => {
                                  const isExisting = workScope.tasks.some(t => t.id === field.id);
                                  return <SortableTaskRow key={field.id} id={field.id} index={index} form={form} remove={remove} canRemove={fields.length > 1} canManage={canAddTask} canEditStructure={canEditStructure} isExistingTask={isExisting} taskTemplates={filteredTaskTemplates} openTaskPopovers={openTaskPopovers} setOpenTaskPopovers={setOpenTaskPopovers} handleTaskTemplateSelect={(idx, t) => { update(idx, { ...fields[idx], name: t.name, minutesPerQty: t.defaultMinutesPerQty || 0 }); setOpenTaskPopovers(prev => ({...prev, [idx]: false})); }} />
                              })}
                          </SortableContext></TableBody>
                      </Table>
                  </DndContext>
              </CardContent>
          </Card>
          {canAddTask && <div className="flex justify-end"><Button type="submit" disabled={!form.formState.isDirty} className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg h-9 px-6 text-xs font-bold shadow-xs transition-colors"><Loader2 className={cn("mr-2 h-4 w-4 animate-spin hidden", form.formState.isSubmitting && "block")} />Save Changes</Button></div>}
      </form></Form>
    </div>
  );
}
