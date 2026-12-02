'use client';

import { useState, useEffect, useMemo } from 'react';
import type { GeneralTask, GeneralTaskMember, UserProfile, GeneralTaskRole } from '@/lib/types';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useCollection, useFirestore, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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


interface GeneralTaskMembersProps {
  task: GeneralTask;
}

const generalTaskRoles: GeneralTaskRole[] = ['owner', 'editor', 'viewer'];

export default function GeneralTaskMembers({ task }: GeneralTaskMembersProps) {
  const firestore = useFirestore();
  const { profile: currentUser } = useAuth();
  const { toast } = useToast();

  const normalizeMembers = (raw: any): GeneralTaskMember[] => {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: GeneralTaskMember[] = [];
    for (const m of raw) {
      const uid = String(m?.uid || m?.userId || m?.id || '').trim();
      if (!uid || seen.has(uid)) continue;
      seen.add(uid);
      out.push({
        uid,
        displayName: m?.displayName || 'No Name',
        role: (m?.role || 'viewer') as GeneralTaskRole,
      });
    }
    return out;
  };

  const [members, setMembers] = useState<GeneralTaskMember[]>(() => normalizeMembers(task.members));
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<GeneralTaskRole>('viewer');
  const [memberToRemove, setMemberToRemove] = useState<GeneralTaskMember | null>(null);
  const [openUserPopover, setOpenUserPopover] = useState(false);

  useEffect(() => {
    setMembers(normalizeMembers(task.members));
  }, [task.members]);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const currentUserTaskRole = members.find(m => m.uid === currentUser?.uid)?.role;
  const canManageMembers = currentUserTaskRole === 'owner' || currentUser?.role === 'admin' || currentUser?.role === 'manager';

  const potentialNewMembers = allUsers?.filter(user => 
    user.status === 'active' &&
    user.role === 'project staff' &&
    !members.some(member => member.uid === user.uid)
  ) || [];

  const updateTaskMembers = (updatedMembers: GeneralTaskMember[]) => {
      if (!firestore) return;
      const taskRef = doc(firestore, 'generalTasks', task.id);
      const memberUids = updatedMembers.map(m => m.uid);
      updateDocumentNonBlocking(taskRef, { members: updatedMembers, memberUids });
      setMembers(updatedMembers);
  }

  const handleAddMember = () => {
    if (!newMemberId) {
        toast({ variant: 'destructive', title: 'Please select a user to add.' });
        return;
    }
    const userToAdd = allUsers?.find(u => u.uid === newMemberId);
    if (!userToAdd) return;

    const newMember: GeneralTaskMember = {
      uid: userToAdd.uid,
      displayName: userToAdd.displayName || userToAdd.email,
      role: newMemberRole,
    };
    
    const updatedMembers = [...members, newMember];
    updateTaskMembers(updatedMembers);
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
        description: 'A task must have at least one owner.',
      });
      setMemberToRemove(null);
      return;
    }

    const updatedMembers = members.filter(m => m.uid !== memberToRemove.uid);
    updateTaskMembers(updatedMembers);
    setMemberToRemove(null);
  };
  
  const handleRoleChange = (uid: string, role: GeneralTaskRole) => {
    const member = members.find(m => m.uid === uid);
    if (member?.role === 'owner' && role !== 'owner') {
        const owners = members.filter(m => m.role === 'owner');
        if (owners.length <= 1) {
            toast({
                variant: 'destructive',
                title: 'Action not allowed',
                description: 'A task must have at least one owner.',
            });
            return;
        }
    }

    const updatedMembers = members.map(m => (m.uid === uid ? { ...m, role } : m));
    updateTaskMembers(updatedMembers);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-bold">Assign Members</CardTitle>
          <CardDescription>Manage who has primary access to this task.</CardDescription>
        </CardHeader>
        <CardContent>
          {canManageMembers && (
            <div className="flex gap-2 mb-4 p-4 border rounded-lg bg-muted/50">
              <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        role="combobox"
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
              <Select value={newMemberRole} onValueChange={(value: GeneralTaskRole) => setNewMemberRole(value)}>
                <SelectTrigger className="w-[120px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {generalTaskRoles.map(role => (
                    <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" onClick={handleAddMember} disabled={!newMemberId}>
                <UserPlus className="h-4 w-4 mr-2" /> Add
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
              {members.map((member, idx) => (
                <TableRow key={member.uid || `member-${idx}`}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarFallback>
                          {member.displayName?.charAt(0) || '?'}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">{member.displayName || 'No Name'}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                     <Select
                        value={member.role}
                        onValueChange={(value: GeneralTaskRole) => handleRoleChange(member.uid, value)}
                        disabled={!canManageMembers || (member.uid === currentUser?.uid && currentUserTaskRole === 'owner')}
                    >
                        <SelectTrigger className="w-[120px]">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {generalTaskRoles.map(role => (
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
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <AlertDialog open={!!memberToRemove} onOpenChange={() => setMemberToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove "{memberToRemove?.displayName}" from the task.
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
