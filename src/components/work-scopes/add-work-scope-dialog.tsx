'use client';

import { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { WorkScope } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useToast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Check, ChevronsUpDown, PlusCircle, Edit } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription as AlertDialogDescriptionComponent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle as AlertDialogTitleComponent,
} from '@/components/ui/alert-dialog';

interface AddWorkScopeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddWorkScope: (workScopeData: Omit<WorkScope, 'id' | 'tasks'>) => void;
}

export default function AddWorkScopeDialog({ open, onOpenChange, onAddWorkScope }: AddWorkScopeDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const { projects, updateProject } = useProjects();
  const { toast } = useToast();

  const [openPopover, setOpenPopover] = useState(false);
  const [showAddScopeNameDialog, setShowAddScopeNameDialog] = useState(false);
  const [newScopeName, setNewScopeName] = useState('');
  const [scopeToEdit, setScopeToEdit] = useState<{oldName: string; newName: string} | null>(null);

  const allWorkScopeNames = useMemo(() => {
      if (!projects) return [];
      const names = projects.flatMap(p => p.workScopes?.map(ws => ws.name) || []);
      return [...new Set(names)];
  }, [projects]);

  useEffect(() => {
    if (!open) {
      setName('');
      setDescription('');
    }
  }, [open]);

  const handleAdd = () => {
    if (name) {
      onAddWorkScope({ name, description });
      onOpenChange(false);
    }
  };

  const handleAddNewScopeName = () => {
      if (newScopeName.trim()) {
        setName(newScopeName.trim());
        setShowAddScopeNameDialog(false);
        setNewScopeName('');
      }
  };

  const handleUpdateScopeName = () => {
      if (!scopeToEdit || scopeToEdit.newName.trim().length < 2) {
          toast({ variant: 'destructive', title: 'Invalid Name' });
          return;
      }
      
      projects.forEach(project => {
          let projectWasModified = false;
          const newWorkScopes = project.workScopes.map(ws => {
              if (ws.name === scopeToEdit.oldName) {
                  projectWasModified = true;
                  return { ...ws, name: scopeToEdit.newName.trim() };
              }
              return ws;
          });

          if (projectWasModified) {
              updateProject({ ...project, workScopes: newWorkScopes });
          }
      });
      
      toast({ title: 'Work Scope Name Updated' });
      if (name === scopeToEdit.oldName) {
        setName(scopeToEdit.newName.trim());
      }
      setScopeToEdit(null);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl">Create New Work Scope</DialogTitle>
          </DialogHeader>
          <div className="grid gap-6 py-6">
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
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                          <Command>
                              <CommandInput placeholder="Search scope name..." />
                              <CommandList>
                                  <CommandEmpty>No scope name found.</CommandEmpty>
                                  <CommandGroup>
                                      {allWorkScopeNames.map(scopeName => (
                                          <CommandItem
                                              key={scopeName}
                                              value={scopeName}
                                              onSelect={() => {
                                                  setName(scopeName)
                                                  setOpenPopover(false)
                                              }}
                                              className="flex items-center justify-between"
                                          >
                                            <div className="flex items-center">
                                              <Check className={cn("mr-2 h-4 w-4", scopeName === name ? "opacity-100" : "opacity-0")} />
                                              {scopeName}
                                            </div>
                                              <Button
                                                  variant="ghost"
                                                  size="icon"
                                                  type="button"
                                                  className="h-6 w-6 shrink-0"
                                                  onMouseDown={(e) => {
                                                      e.preventDefault();
                                                      e.stopPropagation();
                                                  }}
                                                  onClick={(e) => {
                                                      e.stopPropagation();
                                                      setScopeToEdit({ oldName: scopeName, newName: scopeName });
                                                      setOpenPopover(false);
                                                  }}
                                              >
                                                  <Edit className="h-3 w-3" />
                                              </Button>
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
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ws-description">Description</Label>
              <Textarea id="ws-description" placeholder="Describe this scope of work..." value={description} onChange={e => setDescription(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button onClick={handleAdd} disabled={!name}>Create Work Scope</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!scopeToEdit} onOpenChange={(isOpen) => !isOpen && setScopeToEdit(null)}>
          <AlertDialogContent>
              <AlertDialogHeader>
                  <AlertDialogTitleComponent>Edit Scope Name</AlertDialogTitleComponent>
                  <AlertDialogDescriptionComponent>
                      This will update the work scope name for all projects that use it.
                  </AlertDialogDescriptionComponent>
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
