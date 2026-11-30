'use client';

import { useState, useMemo, useEffect } from 'react';
import type { Project, ProjectMember, UserProfile } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useCollection } from '@/firebase';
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
  const { toast } = useToast();
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>('users');

  useEffect(() => {
    if (project && open) {
      const uids = (project.members || []).map(m => m.uid || (m as any).id).filter(Boolean);
      setSelectedMemberIds(uids);
    }
  }, [project, open]);

  const userOptions: OptionType[] = useMemo(() => {
    return (allUsers || [])
      .filter(user => {
        const roleLower = (user.role || '').toLowerCase();
        const nameLower = (user.displayName || '').toLowerCase();
        const emailLower = (user.email || '').toLowerCase();
        const isAdmin = roleLower === 'admin' || roleLower === 'administrator' || nameLower.includes('admin') || emailLower.includes('admin');
        return user.status !== 'inactive' && !isAdmin;
      })
      .map(user => {
        const uId = user.uid || (user as any).id;
        const uName = user.displayName || `${(user as any).firstName || ''} ${(user as any).lastName || ''}`.trim() || user.email;
        return {
          value: uId,
          label: uName,
        };
      });
  }, [allUsers]);

  const handleSave = () => {
    if (!project || !allUsers) return;
    
    const existingMembers = project.members || [];
    
    const newMembers = selectedMemberIds.map(uid => {
      const existingMember = existingMembers.find(m => (m.uid || (m as any).id) === uid);
      if (existingMember) return { ...existingMember, uid };

      const user = allUsers.find(u => (u.uid || (u as any).id) === uid);
      if (!user) return null;

      const uName = user.displayName || `${(user as any).firstName || ''} ${(user as any).lastName || ''}`.trim() || user.email;

      return {
        uid: user.uid || (user as any).id,
        email: user.email,
        displayName: uName,
        role: 'viewer' as const,
      };
    }).filter((m): m is ProjectMember => m !== null);

    const memberUids = newMembers.map(m => m.uid || (m as any).id).filter(Boolean);

    updateProject({ ...project, members: newMembers, memberUids });
    toast({ title: "Members Updated", description: `Updated members for project ${project.name}` });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign Users to "{project?.name}"</DialogTitle>
          <DialogDescription>Select the users that should be part of this project.</DialogDescription>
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
          <Button onClick={handleSave} className="bg-[#52ab76] hover:bg-[#449364] text-white">Save Changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}