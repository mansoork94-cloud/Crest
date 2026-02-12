'use client';

import { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { WorkScope, Project, WorkScopeTemplate } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Check, ChevronsUpDown, PlusCircle, Edit } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent as DialogContentComponent,
  DialogHeader as DialogHeaderComponent,
  DialogTitle as DialogTitleComponent,
  DialogDescription as DialogDescriptionComponent,
  DialogFooter as DialogFooterComponent,
  DialogClose,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { addDoc, collection, doc, writeBatch } from 'firebase/firestore';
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


export default function EditWorkScopePage() {
  const router = useRouter();
  const params = useParams<{ projectId: string; workScopeId: string }>();
  const { projectId, workScopeId } = params;
  
  const { projects, isLoading, updateProject } = useProjects();
  const { toast } = useToast();
  const firestore = useFirestore();
  
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [project, setProject] = useState<Project | null>(null);
  const [workScope, setWorkScope] = useState<WorkScope | null>(null);
  const [openPopover, setOpenPopover] = useState(false);
  const [showAddScopeNameDialog, setShowAddScopeNameDialog] = useState(false);
  const [newScopeName, setNewScopeName] = useState('');
  const [scopeToEdit, setScopeToEdit] = useState<{oldName: string; newName: string} | null>(null);

  const workScopeTemplatesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'workScopeTemplates') : null), [firestore]);
  const { data: workScopeTemplates } = useCollection<WorkScopeTemplate>(workScopeTemplatesCollection);


  useEffect(() => {
    if (projects.length > 0) {
      const currentProject = projects.find(p => p.id === projectId);
      if (currentProject) {
        setProject(currentProject);
        const currentWorkScope = currentProject.workScopes.find(ws => ws.id === workScopeId);
        if (currentWorkScope) {
          setWorkScope(currentWorkScope);
          setName(currentWorkScope.name);
          setDescription(currentWorkScope.description);
        }
      }
    }
  }, [projects, projectId, workScopeId]);

  const handleSaveChanges = () => {
    if (name && project && workScope) {
      const updatedWorkScope = { ...workScope, name, description };
      const newWorkScopes = project.workScopes.map(ws => ws.id === updatedWorkScope.id ? updatedWorkScope : ws);
      const updatedProject = { ...project, workScopes: newWorkScopes };
      updateProject(updatedProject);
      toast({
        title: "Work Scope Updated",
        description: "The work scope has been saved."
      })
      router.push(`/projects/${projectId}`);
    }
  };
  
  const handleAddNewScopeName = async () => {
    if (!firestore || !newScopeName.trim()) return;

    try {
        await addDoc(collection(firestore, 'workScopeTemplates'), {
            name: newScopeName.trim(),
            description: '',
        });
        setName(newScopeName.trim());
        toast({ title: 'Work scope name added' });
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
    
    setShowAddScopeNameDialog(false);
    setNewScopeName('');
  };

  const handleUpdateScopeName = async () => {
    if (!firestore || !scopeToEdit || !projects || !workScopeTemplates) return;

    const newName = scopeToEdit.newName.trim();
    if (newName.length < 2) {
        toast({ variant: 'destructive', title: 'Invalid Name' });
        return;
    }

    const batch = writeBatch(firestore);

    // 1. Update the template
    const templateToUpdate = workScopeTemplates.find(t => t.name === scopeToEdit.oldName);
    if (templateToUpdate) {
      const templateRef = doc(firestore, 'workScopeTemplates', templateToUpdate.id);
      batch.update(templateRef, { name: newName });
    }

    // 2. Update all projects
    projects.forEach(project => {
        let projectWasModified = false;
        const newWorkScopes = project.workScopes.map(ws => {
            if (ws.name === scopeToEdit.oldName) {
                projectWasModified = true;
                return { ...ws, name: newName };
            }
            return ws;
        });

        if (projectWasModified) {
            const projectRef = doc(firestore, 'projects', project.id);
            batch.update(projectRef, { workScopes: newWorkScopes, updatedAt: new Date().toISOString() });
        }
    });

    try {
        await batch.commit();
        toast({ title: 'Work Scope Name Updated Globally' });
        if (name === scopeToEdit.oldName) {
            setName(newName);
        }
        setScopeToEdit(null);
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Update Failed', description: e.message });
    }
  };

  if (isLoading) {
      return <Skeleton className="h-full w-full" />
  }

  if (!project || !workScope) {
      return <div>Work scope not found.</div>
  }

  return (
    <>
      <div>
          <Button variant="ghost" asChild className="mb-6">
              <Link href={`/projects/${projectId}`}>
                  <ArrowLeft />
                  Back to {project.name}
              </Link>
          </Button>
          <Card>
              <CardHeader>
                  <CardTitle className="font-headline text-2xl">Edit Work Scope</CardTitle>
                  <CardDescription>Update details for {workScope.name}</CardDescription>
              </CardHeader>
              <CardContent>
                  <div className="space-y-4 py-4">
                      <div className="grid gap-2">
                        <Label htmlFor="ws-name">Work Scope Name</Label>
                        <div className="flex items-center gap-2">
                            <Popover open={openPopover} onOpenChange={setOpenPopover}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        className={cn("w-full justify-between", !name && "text-muted-foreground")}
                                    >
                                        {name || "Select a scope name"}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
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
                                                        onSelect={(currentValue) => {
                                                            setName(currentValue)
                                                            setOpenPopover(false)
                                                        }}
                                                    >
                                                        <Check className={cn("mr-2 h-4 w-4", template.name === name ? "opacity-100" : "opacity-0")} />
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
                                <DialogContentComponent>
                                    <DialogHeaderComponent>
                                        <DialogTitleComponent>Add New Scope Name</DialogTitleComponent>
                                        <DialogDescriptionComponent>Enter the name for a new reusable work scope.</DialogDescriptionComponent>
                                    </DialogHeaderComponent>
                                    <Input value={newScopeName} onChange={(e) => setNewScopeName(e.target.value)} placeholder="New Scope Name" />
                                    <DialogFooterComponent>
                                        <DialogClose asChild>
                                            <Button variant="outline" onClick={() => setNewScopeName('')}>Cancel</Button>
                                        </DialogClose>
                                        <Button onClick={handleAddNewScopeName}>Add</Button>
                                    </DialogFooterComponent>
                                </DialogContentComponent>
                            </Dialog>
                             <Button variant="outline" size="icon" type="button" onClick={() => setScopeToEdit({ oldName: name, newName: name })} disabled={!name}>
                                <Edit className="h-4 w-4" />
                            </Button>
                        </div>
                      </div>
                      <div className="grid gap-2">
                          <Label htmlFor="ws-description">Description</Label>
                          <Textarea id="ws-description" value={description} onChange={e => setDescription(e.target.value)} />
                      </div>
                      <div className="flex justify-end pt-4">
                          <Button onClick={handleSaveChanges} disabled={!name}>Save Changes</Button>
                      </div>
                  </div>
              </CardContent>
          </Card>
      </div>
       <AlertDialog open={!!scopeToEdit} onOpenChange={(isOpen) => !isOpen && setScopeToEdit(null)}>
          <AlertDialogContent>
              <AlertDialogHeader>
                  <AlertDialogTitle>Edit Scope Name</AlertDialogTitle>
                  <AlertDialogDescription>
                      This will update the work scope name for all projects that use it.
                  </AlertDialogDescription>
              </AlertDialogHeader>
              <Input
                  value={scopeToEdit?.newName || ''}
                  onChange={(e) => scopeToEdit && setScopeToEdit({ ...scopeToEdit, newName: e.target.value })}
                  placeholder="New Scope Name"
              />
              <AlertDialogFooter>
                  <AlertDialogCancel onClick={() => setScopeToEdit(null)}>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleUpdateScopeName}>Save</AlertDialogAction>
              </AlertDialogFooter>
          </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
