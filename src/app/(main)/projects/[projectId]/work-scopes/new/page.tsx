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
import { ArrowLeft, PlusCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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
                          <Select value={name} onValueChange={setName}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select an existing scope name" />
                            </SelectTrigger>
                            <SelectContent>
                                {allWorkScopeNames.map(scopeName => (
                                    <SelectItem key={scopeName} value={scopeName}>
                                        {scopeName}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>

                          <Dialog open={showAddScopeNameDialog} onOpenChange={setShowAddScopeNameDialog}>
                              <DialogTrigger asChild>
                                  <Button variant="outline" size="icon" type="button"><PlusCircle className="h-4 w-4" /></Button>
                              </DialogTrigger>
                              <DialogContent>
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
