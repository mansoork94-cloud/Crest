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
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useFirestore, addDocumentNonBlocking } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

interface AddJobTitleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onJobTitleAdded?: (name: string) => void;
}

export default function AddJobTitleDialog({ open, onOpenChange, onJobTitleAdded }: AddJobTitleDialogProps) {
  const [name, setName] = useState('');
  const firestore = useFirestore();
  const { toast } = useToast();

  useEffect(() => {
    if (!open) {
      setName('');
    }
  }, [open]);

  const handleAddJobTitle = () => {
    if (!firestore || !name) return;

    const jobTitlesRef = collection(firestore, 'jobTitles');
    addDocumentNonBlocking(jobTitlesRef, { name });

    toast({
      title: 'Job Title Added',
      description: `"${name}" has been added to the list of job titles.`,
    });

    onJobTitleAdded?.(name);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add New Job Title</DialogTitle>
          <DialogDescription>
            Enter the name of the new job title to make it available in the dropdown.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <Label htmlFor="job-title-name">Job Title Name</Label>
          <Input 
            id="job-title-name" 
            value={name} 
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Lead Designer"
          />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleAddJobTitle} disabled={!name}>Add Job Title</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
