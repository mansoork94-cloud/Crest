'use client';

import { useState, useEffect, useMemo } from 'react';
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
import { Label } from '@/components/ui/label';
import type { Project, UserProfile, ProjectRole } from '@/lib/types';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useProjects } from '@/context/projects-context';
import { Avatar, AvatarFallback } from '../ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Trash2 } from 'lucide-react';
import { ScrollArea } from '../ui/scroll-area';

interface ManageMembersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

function getInitials(firstName?: string, lastName?: string) {
    const first = firstName?.[0] || '';
    const last = lastName?.[0] || '';
    return `${first}${last}`.toUpperCase();
}

const roles: ProjectRole[] = ['owner', 'editor', 'viewer'];

export default function ManageMembersDialog({ open, onOpenChange, project }: ManageMembersDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { updateProject } = useProjects();
  
  const usersCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);

  const { data: allUsers, isLoading } = useCollection<UserProfile>(usersCollectionRef);

  const handleAddMember = (user: UserProfile) => {
    if (project.members[user.id]) {
      toast({
        title: 'User already a member',
        description: `${user.email} is already in this project.`,
      });
      return;
    }
    
    const updatedMembers = {
      ...project.members,
      [user.id]: 'viewer' as const,
    };

    updateProject({ ...project, members: updatedMembers });

    toast({
      title: 'Member Added',
      description: `${user.email} has been added to the project as a viewer.`,
    });
  };
  
  const handleRoleChange = (userId: string, newRole: ProjectRole) => {
    const owners = Object.values(project.members).filter(role => role === 'owner').length;
    if (project.members[userId] === 'owner' && owners <= 1 && newRole !== 'owner') {
        toast({
            variant: 'destructive',
            title: 'Cannot change role',
            description: 'The project must have at least one owner.',
        });
        return;
    }

    const updatedMembers = { ...project.members, [userId]: newRole };
    updateProject({ ...project, members: updatedMembers });
    toast({
      title: 'Role Updated',
      description: `User's role has been changed to ${newRole}.`,
    });
  };

  const handleRemoveMember = (userId: string) => {
    if (project.members[userId] === 'owner') {
        const owners = Object.values(project.members).filter(role => role === 'owner').length;
        if (owners <= 1) {
            toast({
                variant: 'destructive',
                title: 'Cannot remove owner',
                description: 'The project must have at least one owner.',
            });
            return;
        }
    }
    const { [userId]: removed, ...rest } = project.members;
    updateProject({ ...project, members: rest });
    toast({
        title: 'Member Removed',
        description: 'The user has been removed from the project.',
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Manage Members</DialogTitle>
          <DialogDescription>
            Add new members or manage existing ones for "{project.name}".
          </DialogDescription>
        </DialogHeader>
        
        <div className="py-4 space-y-6">
            <div>
                <Label className="text-base font-medium mb-3">All Users</Label>
                <ScrollArea className="h-72 rounded-md border mt-2">
                    <div className="p-2 space-y-2">
                        {isLoading && <p className="text-muted-foreground text-center p-4">Loading users...</p>}
                        {allUsers && allUsers.map(user => {
                            const userRole = project.members[user.id];
                            const isMember = !!userRole;

                            return (
                                <div key={user.id} className="flex items-center justify-between p-1">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-8 w-8">
                                            <AvatarFallback>{getInitials(user.firstName, user.lastName)}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <p className="font-semibold text-sm">{user.firstName} {user.lastName}</p>
                                            <p className="text-xs text-muted-foreground">{user.email}</p>
                                        </div>
                                    </div>
                                    {isMember ? (
                                        <div className="flex items-center gap-2">
                                            <Select value={userRole} onValueChange={(role: ProjectRole) => handleRoleChange(user.id, role)}>
                                                <SelectTrigger className="w-[110px] h-8">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {roles.map(r => <SelectItem key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                            <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive h-8 w-8" onClick={() => handleRemoveMember(user.id)}>
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    ) : (
                                        <Button size="sm" variant="outline" onClick={() => handleAddMember(user)}>
                                            Add
                                        </Button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </ScrollArea>
            </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Done</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
