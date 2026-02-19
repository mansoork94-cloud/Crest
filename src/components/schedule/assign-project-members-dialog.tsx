
'use client';

import { useState, useMemo, useEffect } from 'react';
import type { Project, ProjectMember, UserProfile } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { MultiSelect, OptionType } from '@/components/ui/multi-select';

interface AssignProjectMembersDialogProps {
  project: Project | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AssignProjectMembersDialog({ project, open, onOpenChange }: AssignProjectMembersDialogProps) {
  const { updateProject } = useProjects();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  useEffect(() => {
    if (project && open) {
      setSelectedMemberIds((project.members || []).map(m => m.uid));
    }
  }, [project, open]);

  const userOptions: OptionType[] = useMemo(() => {
    return (allUsers || [])
      .filter(user => user.status === 'active' && user.role !== 'client') // Hide clients
      .map(user => ({
        value: user.uid,
        label: user.displayName || user.email,
      }));
  }, [allUsers]);

  const handleSave = () => {
    if (!project || !allUsers) return;
    
    const existingMembers = project.members || [];
    const ownerUIDs = existingMembers.filter(m => m.role === 'owner').map(m => m.uid);

    const finalSelectedIds = [...new Set([...selectedMemberIds, ...ownerUIDs])];

    if (ownerUIDs.some(uid => !selectedMemberIds.includes(uid))) {
        toast({ variant: 'destructive', title: "Owner cannot be unassigned."});
    }

    const newMembers = finalSelectedIds.map(uid => {
      const existingMember = existingMembers.find(m => m.uid === uid);
      if (existingMember) return existingMember;

      const user = allUsers.find(u => u.uid === uid);
      if (!user) return null; // Should not happen if everything is in sync

      return {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: 'viewer' as const, // New members are always viewers via this dialog
      };
    }).filter((m): m is ProjectMember => m !== null);

    updateProject({ ...project, members: newMembers, memberUids: newMembers.map(m => m.uid) });
    toast({ title: "Members Updated", description: `Updated members for project ${project.name}` });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign Users to "{project?.name}"</DialogTitle>
          <DialogDescription>Select the users that should be part of this project. Owners cannot be unassigned.</DialogDescription>
        </DialogHeader>
        <div className="py-4">
            {isUsersLoading ? <p>Loading users...</p> : (
                 <MultiSelect
                    options={userOptions}
                    selected={selectedMemberIds}
                    onChange={setSelectedMemberIds}
                    placeholder="Select users to assign..."
                    className="w-full"
                />
            )}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleSave}>Save Changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
