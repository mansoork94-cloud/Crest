'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PlusCircle, Trash2, Edit, ArrowLeft, Loader2 } from 'lucide-react';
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
  DialogContent as DialogContentComponent,
  DialogHeader as DialogHeaderComponent,
  DialogTitle as DialogTitleComponent,
  DialogFooter as DialogFooterComponent,
  DialogClose,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const taskTemplateSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  workScopeTemplateName: z.string().min(1, 'Work scope is required'),
  defaultMinutesPerQty: z.coerce.number().min(0).optional(),
});

export default function ManageTaskTemplatesPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [templateToEdit, setTemplateToEdit] = useState<TaskTemplate | null>(null);
  const [templateToDelete, setTemplateToDelete] = useState<TaskTemplate | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const taskTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'taskTemplates') : null), [firestore]);
  const { data: templates, isLoading: isTemplatesLoading } = useCollection<TaskTemplate>(taskTemplatesCollection);
  
  const workScopeTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'workScopeTemplates') : null), [firestore]);
  const { data: workScopeTemplates, isLoading: areWorkScopesLoading } = useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);


  const form = useForm<z.infer<typeof taskTemplateSchema>>({
    resolver: zodResolver(taskTemplateSchema),
    defaultValues: { name: '', workScopeTemplateName: '', defaultMinutesPerQty: 0 }
  });

  useEffect(() => {
    if (templateToEdit) {
      form.reset({
        name: templateToEdit.name,
        workScopeTemplateName: templateToEdit.workScopeTemplateName,
        defaultMinutesPerQty: templateToEdit.defaultMinutesPerQty || 0,
      });
    } else {
      form.reset({ name: '', workScopeTemplateName: '', defaultMinutesPerQty: 0 });
    }
  }, [templateToEdit, form]);

  const handleFormSubmit = async (values: z.infer<typeof taskTemplateSchema>) => {
    if (!firestore) return;
    
    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));

    if (templateToEdit) {
      // Editing
      try {
        const templateRef = doc(firestore, 'taskTemplates', templateToEdit.id);
        await updateDoc(templateRef, values);
        toast({ title: 'Template Updated' });
      } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
      }
      setTemplateToEdit(null);
    } else {
      // Adding
       try {
        await addDoc(collection(firestore, 'taskTemplates'), {
          ...values,
          createdAt: new Date().toISOString()
        });
        toast({ title: 'Template Added' });
      } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
      }
      setShowAddDialog(false);
    }
    form.reset({ name: '', workScopeTemplateName: '', defaultMinutesPerQty: 0 });
  };
  
  const handleDeleteTemplate = async () => {
    if (!firestore || !templateToDelete) return;
    setIsDeleting(true);
    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));
    try {
      const templateRef = doc(firestore, 'taskTemplates', templateToDelete.id);
      await deleteDoc(templateRef);
      toast({ title: 'Template Deleted' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
    setIsDeleting(false);
    setTemplateToDelete(null);
  };

  const renderFormContent = () => (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-4">
        <FormField
            control={form.control}
            name="workScopeTemplateName"
            render={({ field }) => (
                <FormItem>
                    <FormLabel>Work Scope</FormLabel>
                     <Select onValueChange={field.onChange} defaultValue={field.value} disabled={areWorkScopesLoading}>
                        <FormControl>
                            <SelectTrigger>
                                <SelectValue placeholder="Select a work scope" />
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
            <FormLabel>Default Minutes per Quantity (Optional)</FormLabel>
            <FormControl><Input type="number" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
      </form>
    </Form>
  );

  const isLoading = isTemplatesLoading || areWorkScopesLoading;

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
            <CardTitle>Task Templates</CardTitle>
            <CardDescription>Manage reusable task templates.</CardDescription>
          </div>
          <Button onClick={() => setShowAddDialog(true)}>
            <PlusCircle className="mr-2 h-4 w-4" /> Add Template
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Work Scope</TableHead>
                <TableHead>Default Mins/Qty</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates && templates.length > 0 ? (
                templates.map(template => (
                  <TableRow key={template.id}>
                    <TableCell className="font-medium">{template.name}</TableCell>
                    <TableCell>{template.workScopeTemplateName}</TableCell>
                    <TableCell>{template.defaultMinutesPerQty || 'N/A'}</TableCell>
                    <TableCell className="text-right">
                       <Button variant="ghost" size="icon" onClick={() => setTemplateToEdit(template)}>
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
                    No task templates found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContentComponent className="sm:max-w-md">
          <DialogHeaderComponent>
            <DialogTitleComponent>Add New Task Template</DialogTitleComponent>
          </DialogHeaderComponent>
          {renderFormContent()}
          <DialogFooterComponent>
            <DialogClose asChild><Button variant="outline" disabled={form.formState.isSubmitting}>Cancel</Button></DialogClose>
            <Button onClick={form.handleSubmit(handleFormSubmit)} disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {form.formState.isSubmitting ? 'Saving Progress...' : 'Add Template'}
            </Button>
          </DialogFooterComponent>
        </DialogContentComponent>
      </Dialog>
      
      <Dialog open={!!templateToEdit} onOpenChange={(isOpen) => !isOpen && setTemplateToEdit(null)}>
        <DialogContentComponent className="sm:max-w-md">
          <DialogHeaderComponent>
            <DialogTitleComponent>Edit Task Template</DialogTitleComponent>
          </DialogHeaderComponent>
          {renderFormContent()}
          <DialogFooterComponent>
            <DialogClose asChild><Button variant="outline" disabled={form.formState.isSubmitting}>Cancel</Button></DialogClose>
            <Button onClick={form.handleSubmit(handleFormSubmit)} disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
            </Button>
          </DialogFooterComponent>
        </DialogContentComponent>
      </Dialog>
      
      <AlertDialog open={!!templateToDelete} onOpenChange={() => !isDeleting && setTemplateToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the template "{templateToDelete?.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteTemplate} disabled={isDeleting} className={buttonVariants({ variant: "destructive" })}>
                {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
