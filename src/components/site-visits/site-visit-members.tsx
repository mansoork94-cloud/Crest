'use client';

import { useState, useEffect, useMemo } from 'react';
import type { SiteVisit, SiteVisitMember, UserProfile, SiteVisitRole } from '@/lib/types';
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


interface SiteVisitMembersProps {
  siteVisit: SiteVisit;
}

const siteVisitRoles: SiteVisitRole[] = ['owner', 'editor', 'viewer'];

export default function SiteVisitMembers({ siteVisit }: SiteVisitMembersProps) {
  const firestore = useFirestore();
  const { profile: currentUser } = useAuth();
  const { toast } = useToast();

  const [members, setMembers] = useState<SiteVisitMember[]>(Array.isArray(siteVisit.members) ? siteVisit.members : []);
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<SiteVisitRole>('viewer');
  const [memberToRemove, setMemberToRemove] = useState<SiteVisitMember | null>(null);
  const [openUserPopover, setOpenUserPopover] = useState(false);

  useEffect(() => {
    setMembers(Array.isArray(siteVisit.members) ? siteVisit.members : []);
  }, [siteVisit.members]);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const currentUserSiteVisitRole = members.find(m => m.uid === currentUser?.uid)?.role;
  const canManageMembers = currentUserSiteVisitRole === 'owner' || currentUser?.role === 'admin' || currentUser?.role === 'manager';

  const potentialNewMembers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => 
        user.status === 'active' &&
        user.role === 'project staff' &&
        !members.some(member => member.uid === user.uid)
    );
  }, [allUsers, members]);

  const updateSiteVisitMembers = (updatedMembers: SiteVisitMember[]) => {
      if (!firestore) return;
      const siteVisitRef = doc(firestore, 'site-visits', siteVisit.id);
      const memberUids = updatedMembers.map(m => m.uid);
      updateDocumentNonBlocking(siteVisitRef, { members: updatedMembers, memberUids });
      setMembers(updatedMembers);
  }

  const handleAddMember = () => {
    if (!newMemberId) {
        toast({ variant: 'destructive', title: 'Please select a user to add.' });
        return;
    }
    const userToAdd = allUsers?.find(u => u.uid === newMemberId);
    if (!userToAdd) return;

    const newMember: SiteVisitMember = {
      uid: userToAdd.uid,
      displayName: userToAdd.displayName || userToAdd.email,
      role: newMemberRole,
    };
    
    const updatedMembers = [...members, newMember];
    updateSiteVisitMembers(updatedMembers);
    setNewMemberId('');
    setNewMemberRole('viewer');
    toast({ title: "Personnel Assigned" });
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
        description: 'A site visit must have at least one owner.',
      });
      setMemberToRemove(null);
      return;
    }

    const updatedMembers = members.filter(m => m.uid !== memberToRemove.uid);
    updateSiteVisitMembers(updatedMembers);
    setMemberToRemove(null);
  };
  
  const handleRoleChange = (uid: string, role: SiteVisitRole) => {
    // Prevent owner from demoting themselves if they are the only owner
    const member = members.find(m => m.uid === uid);
    if (member?.role === 'owner' && role !== 'owner') {
        const owners = members.filter(m => m.role === 'owner');
        if (owners.length <= 1) {
            toast({
                variant: 'destructive',
                title: 'Action not allowed',
                description: 'A site visit must have at least one owner.',
            });
            return;
        }
    }

    const updatedMembers = members.map(m => (m.uid === uid ? { ...m, role } : m));
    updateSiteVisitMembers(updatedMembers);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>Manage who has access to this site visit.</CardDescription>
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
                        className={cn("flex-1 justify-between h-9", !newMemberId && "text-muted-foreground")}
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
              <Select value={newMemberRole} onValueChange={(value: SiteVisitRole) => setNewMemberRole(value)}>
                <SelectTrigger className="w-[120px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {siteVisitRoles.map(role => (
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
              {members.map(member => (
                <TableRow key={member.uid}>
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
                        onValueChange={(value: SiteVisitRole) => handleRoleChange(member.uid, value)}
                        disabled={!canManageMembers || (member.uid === currentUser?.uid && currentUserSiteVisitRole === 'owner')}
                    >
                        <SelectTrigger className="w-[120px]">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {siteVisitRoles.map(role => (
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
              This will remove "{memberToRemove?.displayName}" from the site visit.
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
