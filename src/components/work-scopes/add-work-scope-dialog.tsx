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
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

interface AddWorkScopeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddWorkScope: (workScopeData: Omit<WorkScope, 'id' | 'tasks'>) => void;
}

export default function AddWorkScopeDialog({ open, onOpenChange, onAddWorkScope }: AddWorkScopeDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  
  const isDirty = !!name || !!description;
  useLeavePrompt(isDirty && open);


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

  return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl">Create New Work Scope</DialogTitle>
          </DialogHeader>
          <div className="grid gap-6 py-6">
            <div className="grid gap-2">
              <Label htmlFor="ws-name">Work Scope Name</Label>
              <Input id="ws-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Electrical Works"/>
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
  );
}
