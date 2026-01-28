'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';

interface CreateScheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function CreateScheduleDialog({ open, onOpenChange }: CreateScheduleDialogProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { projects, isLoading } = useProjects();
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const firestore = useFirestore();
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  useEffect(() => {
    if (open) {
      setDate(new Date().toISOString().split('T')[0]);
      setSelectedUserIds([]);
    }
  }, [open]);

  const selectableProjects = useMemo(() => {
    return projects.filter(project =>
        project.workScopes.some(ws =>
            ws.tasks.some(t => t.status !== 'Done')
        )
    );
  }, [projects]);

  const userOptions: OptionType[] = useMemo(() => {
    return (allUsers || [])
      .filter(user => user.status === 'active')
      .map(user => ({
        value: user.uid,
        label: user.displayName || user.email,
      }));
  }, [allUsers]);

  const handleContinue = () => {
    if (selectableProjects.length === 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'No projects with remaining work found.' });
      return;
    }
    if (!date) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a date.' });
      return;
    }
    if (selectedUserIds.length === 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select at least one user.' });
      return;
    }
    
    const projectIds = selectableProjects.map(p => p.id);

    const query = new URLSearchParams({
        date,
        projectIds: projectIds.join(','),
        userIds: selectedUserIds.join(','),
    });

    router.push(`/group-tasks-entry?${query.toString()}`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Schedule Entry</DialogTitle>
          <DialogDescription>Select a date and users to log daily work. This will apply to all projects with tasks that are not yet "Done".</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="date">Date</Label>
            <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="users">Users</Label>
            {isUsersLoading ? <p>Loading users...</p> : (
                 <MultiSelect
                    options={userOptions}
                    selected={selectedUserIds}
                    onChange={setSelectedUserIds}
                    placeholder="Select users..."
                    className="w-full"
                />
            )}
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleContinue} disabled={!date || selectedUserIds.length === 0 || isLoading}>Continue</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
