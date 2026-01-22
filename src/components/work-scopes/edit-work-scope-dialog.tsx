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
import type { WorkScope } from '@/lib/types';

interface EditWorkScopeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workScope: WorkScope;
  onUpdateWorkScope: (workScope: WorkScope) => void;
}

export default function EditWorkScopeDialog({ open, onOpenChange, workScope, onUpdateWorkScope }: EditWorkScopeDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (workScope && open) {
      setName(workScope.name);
      setDescription(workScope.description);
    }
  }, [workScope, open]);

  const handleSaveChanges = () => {
    if (name) {
        onUpdateWorkScope({ ...workScope, name, description });
        onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Edit Work Scope</DialogTitle>
        </DialogHeader>
        <div className="grid gap-6 py-6">
          <div className="grid gap-2">
            <Label htmlFor="ws-name">Work Scope Name</Label>
            <Input id="ws-name" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ws-description">Description</Label>
            <Textarea id="ws-description" value={description} onChange={e => setDescription(e.target.value)} />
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
