'use client';

import { useState, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PlusCircle, Trash2, Edit, ArrowLeft, Check, ChevronsUpDown } from 'lucide-react';
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import type { WorkScopeTemplate, TaskTemplate } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import {
  Dialog,
  DialogContent as DialogContentComponent,
  DialogHeader as DialogHeaderComponent,
  DialogTitle as DialogTitleComponent,
  DialogFooter as DialogFooterComponent,
  DialogClose,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';


const taskTemplateSchema = z.object({
  name: z.string().min(1, 'Required'),
  minutesPerQty: z.coerce.number().min(0),
});

const workScopeTemplateSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
  tasks: z.array(taskTemplateSchema).optional(),
});

export default function ManageWorkScopesPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [templateToEdit, setTemplateToEdit] = useState<WorkScopeTemplate | null>(null);
  const [templateToDelete, setTemplateToDelete] = useState<WorkScopeTemplate | null>(null);
  const [openTaskPopovers, setOpenTaskPopovers] = useState<Record<number, boolean>>({});

  const workScopeTemplatesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'workScopeTemplates');
  }, [firestore]);

  const { data: templates, isLoading } = useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);

  const taskTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'taskTemplates') : null), [firestore]);
  const { data: taskTemplates } = useCollection<TaskTemplate>(taskTemplatesCollection);

  const form = useForm<z.infer<typeof workScopeTemplateSchema>>({
    resolver: zodResolver(workScopeTemplateSchema),
    defaultValues: { name: '', description: '', tasks: [] }
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "tasks"
  });

  useEffect(() => {
    if (templateToEdit) {
      form.reset({
        name: templateToEdit.name,
        description: templateToEdit.description || '',
        tasks: templateToEdit.tasks || [],
      });
    } else {
      form.reset({ name: '', description: '', tasks: [] });
    }
  }, [templateToEdit, form]);

  const handleOpenAddDialog = () => {
    form.reset({ name: '', description: '', tasks: [{ name: '', minutesPerQty: 0}] });
    setShowAddDialog(true);
  }
  
  const openEditDialog = (template: WorkScopeTemplate) => {
    setTemplateToEdit(template);
  }

  const handleFormSubmit = async (values: z.infer<typeof workScopeTemplateSchema>) => {
    if (!firestore) return;
    
    if (templateToEdit) {
      // Editing
      try {
        const templateRef = doc(firestore, 'workScopeTemplates', templateToEdit.id);
        await updateDoc(templateRef, values);
        toast({ title: 'Template Updated' });
      } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
      }
      setTemplateToEdit(null);
    } else {
      // Adding
       try {
        await addDoc(collection(firestore, 'workScopeTemplates'), values);
        toast({ title: 'Template Added' });
      } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
      }
      setShowAddDialog(false);
    }
    form.reset({ name: '', description: '', tasks: [] });
  };
  
  const handleDeleteTemplate = async () => {
    if (!firestore || !templateToDelete) return;
    try {
      const templateRef = doc(firestore, 'workScopeTemplates', templateToDelete.id);
      await deleteDoc(templateRef);
      toast({ title: 'Template Deleted' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
    setTemplateToDelete(null);
  };

  const renderFormContent = () => (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-4">
        <FormField control={form.control} name="name" render={({ field }) => (
          <FormItem>
            <FormLabel>Template Name</FormLabel>
            <FormControl><Input {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={form.control} name="description" render={({ field }) => (
          <FormItem>
            <FormLabel>Default Description (Optional)</FormLabel>
            <FormControl><Input {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />

        <Card className="pt-4">
          <CardHeader className="p-4">
            <CardTitle className="text-base">Task Templates</CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <div className="space-y-2">
              {fields.map((field, index) => (
                <div key={field.id} className="flex items-end gap-2">
                  <FormField
                    control={form.control}
                    name={`tasks.${index}.name`}
                    render={({ field: taskField }) => (
                        <FormItem className="flex-1">
                            {index === 0 && <FormLabel>Task Name</FormLabel>}
                            <Popover open={openTaskPopovers[index]} onOpenChange={(open) => setOpenTaskPopovers(prev => ({...prev, [index]: open}))}>
                            <PopoverTrigger asChild>
                                <FormControl>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    className={cn("w-full justify-between", !taskField.value && "text-muted-foreground")}
                                >
                                    {taskField.value || "Select task"}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                                </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                <Command>
                                <CommandInput placeholder="Search task..." />
                                <CommandList>
                                    <CommandEmpty>No task template found.</CommandEmpty>
                                    <CommandGroup>
                                    {taskTemplates?.map(template => (
                                        <CommandItem
                                        key={template.id}
                                        value={template.name}
                                        onSelect={() => {
                                            form.setValue(`tasks.${index}.name`, template.name);
                                            if (template.defaultMinutesPerQty) {
                                            form.setValue(`tasks.${index}.minutesPerQty`, template.defaultMinutesPerQty);
                                            }
                                            setOpenTaskPopovers(prev => ({...prev, [index]: false}));
                                        }}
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
                  <FormField control={form.control} name={`tasks.${index}.minutesPerQty`} render={({ field }) => (
                    <FormItem>
                      {index === 0 && <FormLabel>Mins/Qty</FormLabel>}
                      <FormControl><Input type="number" {...field} className="w-24" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)} disabled={fields.length <= 1}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => append({ name: '', minutesPerQty: 0 })}
            >
              <PlusCircle className="mr-2 h-4 w-4" /> Add Task
            </Button>
          </CardContent>
        </Card>
      </form>
    </Form>
  );

  if (isLoading) {
    return (
      <div>
        <Skeleton className="h-8 w-36 mb-6" />
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-48 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/settings">
          <ArrowLeft />
          Back to Settings
        </Link>
      </Button>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Work Scope Templates</CardTitle>
            <CardDescription>Manage reusable work scope templates and their default tasks.</CardDescription>
          </div>
          <Button onClick={handleOpenAddDialog}>
            <PlusCircle className="mr-2 h-4 w-4" /> Add Template
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Tasks</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates && templates.length > 0 ? (
                templates.map(template => (
                  <TableRow key={template.id}>
                    <TableCell className="font-medium">{template.name}</TableCell>
                    <TableCell>{template.description || 'N/A'}</TableCell>
                    <TableCell>{template.tasks?.length || 0}</TableCell>
                    <TableCell className="text-right">
                       <Button variant="ghost" size="icon" onClick={() => openEditDialog(template)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setTemplateToDelete(template)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="text-center h-24">
                    No work scope templates found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContentComponent className="sm:max-w-xl">
          <DialogHeaderComponent>
            <DialogTitleComponent>Add New Work Scope Template</DialogTitleComponent>
          </DialogHeaderComponent>
          {renderFormContent()}
          <DialogFooterComponent>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={form.handleSubmit(handleFormSubmit)}>Add Template</Button>
          </DialogFooterComponent>
        </DialogContentComponent>
      </Dialog>
      
      <Dialog open={!!templateToEdit} onOpenChange={(isOpen) => !isOpen && setTemplateToEdit(null)}>
        <DialogContentComponent className="sm:max-w-xl">
          <DialogHeaderComponent>
            <DialogTitleComponent>Edit Work Scope Template</DialogTitleComponent>
          </DialogHeaderComponent>
          {renderFormContent()}
          <DialogFooterComponent>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={form.handleSubmit(handleFormSubmit)}>Save Changes</Button>
          </DialogFooterComponent>
        </DialogContentComponent>
      </Dialog>
      
      <AlertDialog open={!!templateToDelete} onOpenChange={() => setTemplateToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the template "{templateToDelete?.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteTemplate} className={buttonVariants({ variant: "destructive" })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
