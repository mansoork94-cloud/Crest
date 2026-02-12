
'use client';

import { useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PlusCircle, Trash2, Edit, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, writeBatch, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import type { WorkScopeTemplate } from '@/lib/types';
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
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function ManageWorkScopesPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [templateToEdit, setTemplateToEdit] = useState<WorkScopeTemplate | null>(null);
  const [templateToDelete, setTemplateToDelete] = useState<WorkScopeTemplate | null>(null);
  
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const workScopeTemplatesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'workScopeTemplates');
  }, [firestore]);

  const { data: templates, isLoading } = useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);

  const handleAddTemplate = async () => {
    if (!firestore || !name.trim()) {
      toast({ variant: 'destructive', title: 'Name is required' });
      return;
    }
    try {
      await addDoc(collection(firestore, 'workScopeTemplates'), { name, description });
      toast({ title: 'Template Added' });
      setShowAddDialog(false);
      setName('');
      setDescription('');
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  const handleEditTemplate = async () => {
    if (!firestore || !templateToEdit || !name.trim()) {
      toast({ variant: 'destructive', title: 'Name is required' });
      return;
    }
    try {
      const templateRef = doc(firestore, 'workScopeTemplates', templateToEdit.id);
      await updateDoc(templateRef, { name, description });
      toast({ title: 'Template Updated' });
      setTemplateToEdit(null);
      setName('');
      setDescription('');
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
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
  
  const openEditDialog = (template: WorkScopeTemplate) => {
    setTemplateToEdit(template);
    setName(template.name);
    setDescription(template.description || '');
  }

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
            <CardDescription>Manage reusable work scope templates.</CardDescription>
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
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates && templates.length > 0 ? (
                templates.map(template => (
                  <TableRow key={template.id}>
                    <TableCell className="font-medium">{template.name}</TableCell>
                    <TableCell>{template.description || 'N/A'}</TableCell>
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
                  <TableCell colSpan={3} className="text-center h-24">
                    No work scope templates found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContentComponent>
          <DialogHeaderComponent>
            <DialogTitleComponent>Add New Work Scope Template</DialogTitleComponent>
          </DialogHeaderComponent>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="template-name">Template Name</Label>
              <Input id="template-name" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="template-desc">Default Description (Optional)</Label>
              <Input id="template-desc" value={description} onChange={e => setDescription(e.target.value)} />
            </div>
          </div>
          <DialogFooterComponent>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={handleAddTemplate}>Add Template</Button>
          </DialogFooterComponent>
        </DialogContentComponent>
      </Dialog>
      
      <Dialog open={!!templateToEdit} onOpenChange={(isOpen) => {
          if (!isOpen) {
            setTemplateToEdit(null);
            setName('');
            setDescription('');
          }
      }}>
        <DialogContentComponent>
          <DialogHeaderComponent>
            <DialogTitleComponent>Edit Work Scope Template</DialogTitleComponent>
          </DialogHeaderComponent>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="edit-template-name">Template Name</Label>
              <Input id="edit-template-name" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-template-desc">Default Description (Optional)</Label>
              <Input id="edit-template-desc" value={description} onChange={e => setDescription(e.target.value)} />
            </div>
          </div>
          <DialogFooterComponent>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button onClick={handleEditTemplate}>Save Changes</Button>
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
