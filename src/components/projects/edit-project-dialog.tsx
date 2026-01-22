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

interface EditProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

export default function EditProjectDialog({ open, onOpenChange, project }: EditProjectDialogProps) {
  const { updateProject } = useProjects();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [workScope, setWorkScope] = useState('');

  useEffect(() => {
    if (project && open) {
      setName(project.name);
      setDescription(project.description);
      setWorkScope(project.workScope || '');
    }
  }, [project, open]);

  const handleSaveChanges = () => {
    if (name) {
      updateProject({ ...project, name, description, workScope });
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Edit Project</DialogTitle>
        </DialogHeader>
        <div className="grid gap-6 py-6">
          <div className="grid gap-2">
            <Label htmlFor="project-name">Project Name</Label>
            <Input id="project-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Marketing Campaign" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="project-description">Description</Label>
            <Textarea id="project-description" placeholder="Describe your project..." value={description} onChange={e => setDescription(e.target.value)} />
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
          <Button onClick={handleSaveChanges} disabled={!name}>Save Changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
