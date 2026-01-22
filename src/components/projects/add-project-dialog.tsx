'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Project } from '@/lib/types';
import { useProjects } from '@/context/projects-context';

interface AddProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AddProjectDialog({ open, onOpenChange }: AddProjectDialogProps) {
  const { addProject } = useProjects();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [workScope, setWorkScope] = useState('');

  useEffect(() => {
    if (!open) {
      setName('');
      setDescription('');
      setWorkScope('');
    }
  }, [open]);

  const handleAddProject = () => {
    if (name) {
      addProject({ name, description, workScope });
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Create New Project</DialogTitle>
        </DialogHeader>
        <div className="grid gap-6 py-6">
          <div className="grid gap-2">
            <Label htmlFor="project-name">Project Name</Label>
            <Input id="project-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Marketing Campaign" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="project-description">Description</Label>
            <Textarea id="project-description" placeholder="Describe your new project..." value={description} onChange={e => setDescription(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="project-work-scope">Work Scope</Label>
            <Textarea id="project-work-scope" placeholder="Define the scope of work..." value={workScope} onChange={e => setWorkScope(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleAddProject} disabled={!name}>Create Project</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
