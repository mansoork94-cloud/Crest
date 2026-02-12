'use client';

import { useState, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PlusCircle, Trash2, Edit, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import type { TaskTemplate, WorkScopeTemplate } from '@/lib/types';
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
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import React from 'react';

const taskTemplateSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  defaultMinutesPerQty: z.coerce.number().min(0).optional(),
  workScopeTemplateName: z.string().min(1, 'Work scope is required'),
});

export default function ManageTaskTemplatesPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [templateToEdit, setTemplateToEdit] = useState<TaskTemplate | null>(null);
  const [templateToDelete, setTemplateToDelete] = useState<TaskTemplate | null>(null);

  const workScopeTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'workScopeTemplates') : null), [firestore]);
  const { data: workScopeTemplates, isLoading: areScopesLoading } = useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);

  const taskTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'taskTemplates') : null), [firestore]);
  const { data: templates, isLoading } = useCollection<TaskTemplate>(taskTemplatesCollection);

  const form = useForm<z.infer<typeof taskTemplateSchema>>({
    resolver: zodResolver(taskTemplateSchema),
    defaultValues: { name: '', defaultMinutesPerQty: 0, workScopeTemplateName: '' }
  });

  useEffect(() => {
    if (templateToEdit) {
      form.reset({
        name: templateToEdit.name,
        defaultMinutesPerQty: templateToEdit.defaultMinutesPerQty || 0,
        workScopeTemplateName: templateToEdit.workScopeTemplateName || '',
      });
    } else {
      form.reset({ name: '', defaultMinutesPerQty: 0, workScopeTemplateName: '' });
    }
  }, [templateToEdit, form]);

  const handleFormSubmit = async (values: z.infer<typeof taskTemplateSchema>) => {
    if (!firestore) return;
    
    if (templateToEdit) {
      try {
        const templateRef = doc(firestore, 'taskTemplates', templateToEdit.id);
        await updateDoc(templateRef, values);
        toast({ title: 'Template Updated' });
      } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
      }
      setTemplateToEdit(null);
    } else {
       try {
        await addDoc(collection(firestore, 'taskTemplates'), values);
        toast({ title: 'Template Added' });
      } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
      }
      setShowAddDialog(false);
    }
    form.reset({ name: '', defaultMinutesPerQty: 0, workScopeTemplateName: '' });
  };
  
  const handleDeleteTemplate = async () => {
    if (!firestore || !templateToDelete) return;
    try {
      const templateRef = doc(firestore, 'taskTemplates', templateToDelete.id);
      await deleteDoc(templateRef);
      toast({ title: 'Template Deleted' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
    setTemplateToDelete(null);
  };
  
  const groupedTemplates = useMemo(() => {
    if (!templates) return {};
    return templates.reduce((acc, template) => {
      const scopeName = template.workScopeTemplateName || 'Uncategorized';
      if (!acc[scopeName]) {
        acc[scopeName] = [];
      }
      acc[scopeName].push(template);
      return acc;
    }, {} as Record<string, TaskTemplate[]>);
  }, [templates]);

  const renderFormContent = () => (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="workScopeTemplateName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Work Scope</FormLabel>
              <Select onValueChange={field.onChange} value={field.value} disabled={areScopesLoading}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder={areScopesLoading ? 'Loading scopes...' : 'Select a work scope'} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {workScopeTemplates?.map(template => (
                    <SelectItem key={template.id} value={template.name}>{template.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField control={form.control} name="name" render={({ field }) => (
          <FormItem>
            <FormLabel>Template Name</FormLabel>
            <FormControl><Input {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={form.control} name="defaultMinutesPerQty" render={({ field }) => (
          <FormItem>
            <FormLabel>Default Minutes/Qty (Optional)</FormLabel>
            <FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
      </form>
    </Form>
  );

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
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
            <CardTitle>Task Templates</CardTitle>
            <CardDescription>Manage reusable task templates.</CardDescription>
          </div>
          <Button onClick={() => { form.reset(); setShowAddDialog(true); }}>
            <PlusCircle className="mr-2 h-4 w-4" /> Add Template
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Task Name</TableHead>
                <TableHead>Default Mins/Qty</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groupedTemplates && Object.entries(groupedTemplates).length > 0 ? (
                Object.entries(groupedTemplates).sort(([scopeA], [scopeB]) => scopeA.localeCompare(scopeB)).map(([scopeName, templates]) => (
                  <React.Fragment key={scopeName}>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      <TableCell colSpan={3} className="font-semibold">{scopeName}</TableCell>
                    </TableRow>
                    {templates.map(template => (
                      <TableRow key={template.id}>
                        <TableCell className="font-medium pl-8">{template.name}</TableCell>
                        <TableCell>{template.defaultMinutesPerQty ?? 'N/A'}</TableCell>
                        <TableCell className="text-right">
                           <Button variant="ghost" size="icon" onClick={() => { setTemplateToEdit(template); }}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setTemplateToDelete(template)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </React.Fragment>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={3} className="text-center h-24">
                    No task templates found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Task Template</DialogTitle>
          </DialogHeader>
          {renderFormContent()}
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={form.handleSubmit(handleFormSubmit)}>Add Template</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <Dialog open={!!templateToEdit} onOpenChange={(isOpen) => !isOpen && setTemplateToEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Task Template</DialogTitle>
          </DialogHeader>
          {renderFormContent()}
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={form.handleSubmit(handleFormSubmit)}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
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
