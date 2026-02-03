'use client';

import { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { WorkScope } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, PlusCircle, Check, ChevronsUpDown } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';


export default function NewWorkScopePage() {
  const router = useRouter();
  const params = useParams<{ projectId: string }>();
  const { projectId } = params;
  
  const { projects, updateProject, isLoading } = useProjects();
  const project = projects.find(p => p.id === projectId);
  const { toast } = useToast();
  
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  
  const [showAddScopeNameDialog, setShowAddScopeNameDialog] = useState(false);
  const [newScopeName, setNewScopeName] = useState('');
  const [openPopover, setOpenPopover] = useState(false);

  const allWorkScopeNames = useMemo(() => {
    if (!projects) return [];
    const names = projects.flatMap(p => p.workScopes?.map(ws => ws.name) || []);
    return [...new Set(names)];
  }, [projects]);
  
  const handleAdd = () => {
    if (name && project) {
      const newWorkScope: WorkScope = {
        id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        name,
        description,
        tasks: [],
      };
      const updatedWorkScopes = [...(project.workScopes || []), newWorkScope];
      updateProject({ ...project, workScopes: updatedWorkScopes });
      toast({
        title: "Work Scope Added",
        description: "The new work scope has been added to the project."
      })
      router.push(`/projects/${projectId}`);
    }
  };
  
  const handleAddNewScopeName = () => {
    if (newScopeName.trim()) {
      setName(newScopeName.trim());
      setShowAddScopeNameDialog(false);
      setNewScopeName('');
    }
  };

  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/projects/${projectId}`}>
                <ArrowLeft />
                Back to Project
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Create New Work Scope</CardTitle>
                <CardDescription>Add a new work scope to your project.</CardDescription>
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
                                        aria-expanded={openPopover}
                                        className={cn("w-full justify-between", !name && "text-muted-foreground")}
                                    >
                                        {name
                                            ? allWorkScopeNames.find(scopeName => scopeName === name)
                                            : "Select scope name..."}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command>
                                        <CommandInput placeholder="Search scope names..." />
                                        <CommandList>
                                            <CommandEmpty>No scope name found.</CommandEmpty>
                                            <CommandGroup>
                                                {allWorkScopeNames.map(scopeName => (
                                                <CommandItem
                                                    key={scopeName}
                                                    value={scopeName}
                                                    onSelect={(currentValue) => {
                                                        setName(currentValue === name ? "" : currentValue)
                                                        setOpenPopover(false)
                                                    }}
                                                >
                                                    <Check
                                                        className={cn(
                                                            "mr-2 h-4 w-4",
                                                            name === scopeName ? "opacity-100" : "opacity-0"
                                                        )}
                                                    />
                                                    {scopeName}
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
                    <div className="flex justify-end pt-4">
                        <Button onClick={handleAdd} disabled={!name}>Create Work Scope</Button>
                    </div>
                </div>
            </CardContent>
        </Card>
    </div>
  );
}
