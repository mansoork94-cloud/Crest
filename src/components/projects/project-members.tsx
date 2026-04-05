'use client';

import { useState, useEffect, useMemo } from 'react';
import type { Project, ProjectMember, UserProfile, ProjectRole } from '@/lib/types';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Trash2, UserPlus, Check, ChevronsUpDown } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';


interface ProjectMembersProps {
  project: Project;
}

const projectRoles: ProjectRole[] = ['owner', 'editor', 'viewer'];

export default function ProjectMembers({ project }: ProjectMembersProps) {
  const { updateProject } = useProjects();
  const { profile: currentUser } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [members, setMembers] = useState<ProjectMember[]>(Array.isArray(project.members) ? project.members : []);
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<ProjectRole>('viewer');
  const [memberToRemove, setMemberToRemove] = useState<ProjectMember | null>(null);
  const [openUserPopover, setOpenUserPopover] = useState(false);

  useEffect(() => {
    setMembers(Array.isArray(project.members) ? project.members : []);
  }, [project.members]);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const currentUserProjectRole = members.find(m => m.uid === currentUser?.uid)?.role;
  const canManageMembers = currentUserProjectRole === 'owner' || currentUser?.role === 'admin' || currentUser?.role === 'manager';

  const potentialNewMembers = allUsers?.filter(user => 
    user.status === 'active' &&
    !['admin', 'client', 'sales'].includes(user.role) &&
    !members.some(member => member.uid === user.uid)
  ) || [];

  // Filter out client users from the display
  const displayMembers = useMemo(() => {
    return members.filter(m => {
      const userProfile = allUsers?.find(u => u.uid === m.uid);
      return userProfile?.role !== 'client';
    });
  }, [members, allUsers]);

  const handleAddMember = () => {
    if (!newMemberId) {
        toast({ variant: 'destructive', title: 'Please select a user to add.' });
        return;
    }
    const userToAdd = allUsers?.find(u => u.uid === newMemberId);
    if (!userToAdd) return;

    const newMember: ProjectMember = {
      uid: userToAdd.uid,
      email: userToAdd.email,
      displayName: userToAdd.displayName,
      role: newMemberRole,
    };
    
    const updatedMembers = [...members, newMember];
    updateProject({ ...project, members: updatedMembers, memberUids: updatedMembers.map(m => m.uid) });
    setMembers(updatedMembers);
    setNewMemberId('');
    setNewMemberRole('viewer');
  };

  const handleRemoveMember = () => {
    if (!memberToRemove) return;
    
    if (memberToRemove.uid === currentUser?.uid) {
        toast({ variant: 'destructive', title: "You can't remove yourself."});
        setMemberToRemove(null);
        return;
    }

    const owners = members.filter(m => m.role === 'owner');
    if (memberToRemove.role === 'owner' && owners.length <= 1) {
      toast({
        variant: 'destructive',
        title: 'Action not allowed',
        description: 'A project must have at least one owner.',
      });
      setMemberToRemove(null);
      return;
    }

    const updatedMembers = members.filter(m => m.uid !== memberToRemove.uid);
    updateProject({ ...project, members: updatedMembers, memberUids: updatedMembers.map(m => m.uid) });
    setMembers(updatedMembers);
    setMemberToRemove(null);
  };
  
  const handleRoleChange = (uid: string, role: ProjectRole) => {
    // Prevent owner from demoting themselves if they are the only owner
    const member = members.find(m => m.uid === uid);
    if (member?.role === 'owner' && role !== 'owner') {
        const owners = members.filter(m => m.role === 'owner');
        if (owners.length <= 1) {
            toast({
                variant: 'destructive',
                title: 'Action not allowed',
                description: 'A project must have at least one owner.',
            });
            return;
        }
    }

    const updatedMembers = members.map(m => (m.uid === uid ? { ...m, role } : m));
    updateProject({ ...project, members: updatedMembers, memberUids: updatedMembers.map(m => m.uid) });
    setMembers(updatedMembers);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Project Members</CardTitle>
          <CardDescription>Manage internal staff and team members assigned to this project.</CardDescription>
        </CardHeader>
        <CardContent>
          {canManageMembers && (
            <div className="flex gap-2 mb-4 p-4 border rounded-lg bg-muted/50">
              <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        role="combobox"
                        type="button"
                        className={cn("flex-1 justify-between", !newMemberId && "text-muted-foreground")}
                        disabled={isUsersLoading}
                    >
                        {newMemberId
                            ? allUsers?.find((user) => user.uid === newMemberId)?.displayName || allUsers?.find((user) => user.uid === newMemberId)?.email
                            : "Select a user to add"}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                    <Command>
                        <CommandInput placeholder="Search users..." />
                        <CommandList>
                            <CommandEmpty>No user found.</CommandEmpty>
                            <CommandGroup>
                                {potentialNewMembers.map((user) => (
                                    <CommandItem
                                        key={user.uid}
                                        value={user.displayName || user.email || ''}
                                        onSelect={() => {
                                            setNewMemberId(user.uid);
                                            setOpenUserPopover(false);
                                        }}
                                    >
                                        <Check
                                            className={cn(
                                                "mr-2 h-4 w-4",
                                                newMemberId === user.uid ? "opacity-100" : "opacity-0"
                                            )}
                                        />
                                        {user.displayName || user.email}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
              </Popover>
              <Select value={newMemberRole} onValueChange={(value: ProjectRole) => setNewMemberRole(value)}>
                <SelectTrigger className="w-[120px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {projectRoles.map(role => (
                    <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" onClick={handleAddMember} disabled={!newMemberId}>
                <UserPlus /> Add Member
              </Button>
            </div>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Role</TableHead>
                {canManageMembers && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayMembers.map(member => (
                <TableRow key={member.uid}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarImage src={allUsers?.find(u => u.uid === member.uid)?.photoURL || undefined} />
                        <AvatarFallback>
                          {member.displayName?.charAt(0) || member.email.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">{member.displayName || 'No Name'}</p>
                        <p className="text-sm text-muted-foreground">{member.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                     <Select
                        value={member.role}
                        onValueChange={(value: ProjectRole) => handleRoleChange(member.uid, value)}
                        disabled={!canManageMembers || (member.uid === currentUser?.uid && currentUserProjectRole === 'owner')}
                    >
                        <SelectTrigger className="w-[120px]">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {projectRoles.map(role => (
                                <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                  </TableCell>
                  {canManageMembers && (
                    <TableCell className="text-right">
                       <Button 
                          type="button"
                          variant="ghost" 
                          size="icon" 
                          onClick={() => setMemberToRemove(member)} 
                          disabled={member.uid === currentUser?.uid}
                          className="text-destructive hover:text-destructive"
                        >
                            <Trash2 />
                        </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {displayMembers.length === 0 && !isUsersLoading && (
                <TableRow>
                  <TableCell colSpan={canManageMembers ? 3 : 2} className="text-center h-24 text-muted-foreground">
                    No internal members assigned yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <AlertDialog open={!!memberToRemove} onOpenChange={() => setMemberToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove "{memberToRemove?.displayName || memberToRemove?.email}" from the project staff list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRemoveMember}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
