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
import { useFirestore, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { JobTitleDoc } from '@/lib/types';

interface EditJobTitleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobTitle: JobTitleDoc;
}

export default function EditJobTitleDialog({ open, onOpenChange, jobTitle }: EditJobTitleDialogProps) {
  const [name, setName] = useState('');
  const firestore = useFirestore();

  useEffect(() => {
    if (jobTitle && open) {
      setName(jobTitle.name);
    }
  }, [jobTitle, open]);

  const handleSaveChanges = () => {
    if (!firestore || !name) return;

    const docRef = doc(firestore, 'jobTitles', jobTitle.id);
    updateDocumentNonBlocking(docRef, { name });

    onOpenChange(false);
    window.location.reload();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Job Title</DialogTitle>
          <DialogDescription>
            Update the name for this job title.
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
          <Button onClick={handleSaveChanges} disabled={!name}>Save Changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
