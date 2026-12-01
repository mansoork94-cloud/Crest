'use client';

import { useState, useEffect, useMemo } from 'react';
import type { SiteVisit, SiteVisitMember, UserProfile, SiteVisitRole } from '@/lib/types';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useCollection, useFirestore, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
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
    <div className="space-y-4">
      {canManageMembers && (
        <div className="flex items-center gap-2 p-3 rounded-lg border border-gray-100 bg-[#fafcfb]">
          <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    role="combobox"
                    type="button"
                    className={cn("flex-1 h-9 text-xs rounded-lg border-gray-200 bg-white justify-between hover:bg-gray-50 focus:ring-emerald-500", !newMemberId && "text-gray-400")}
                    disabled={isUsersLoading}
                >
                    {newMemberId
                        ? allUsers?.find((user) => user.uid === newMemberId)?.displayName || allUsers?.find((user) => user.uid === newMemberId)?.email
                        : "Select a staff member to add..."}
                    <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                <Command>
                    <CommandInput placeholder="Search users..." className="h-8 text-xs" />
                    <CommandList>
                        <CommandEmpty className="text-xs py-2 text-center text-gray-500">No user found.</CommandEmpty>
                        <CommandGroup>
                            {potentialNewMembers.map((user) => (
                                <CommandItem
                                    key={user.uid}
                                    value={user.displayName || user.email || ''}
                                    onSelect={() => {
                                        setNewMemberId(user.uid);
                                        setOpenUserPopover(false);
                                    }}
                                    className="text-xs"
                                >
                                    <Check
                                        className={cn(
                                            "mr-2 h-3.5 w-3.5 text-[#52ab76]",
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
            <SelectTrigger className="w-[120px] h-9 text-xs rounded-lg border-gray-200 bg-white capitalize">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {siteVisitRoles.map(role => (
                <SelectItem key={role} value={role} className="text-xs capitalize">{role}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" onClick={handleAddMember} disabled={!newMemberId} className="h-9 px-4 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white transition-colors gap-1.5 shrink-0">
            <UserPlus className="h-3.5 w-3.5" /> Add Member
          </Button>
        </div>
      )}

      <div className="rounded-lg border border-gray-200/80 overflow-hidden bg-white">
        <Table>
          <TableHeader className="bg-gray-50/80">
            <TableRow className="border-b border-gray-200/80 hover:bg-transparent">
              <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8">User</TableHead>
              <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8">Role</TableHead>
              {canManageMembers && <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8 text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canManageMembers ? 3 : 2} className="text-center py-4 text-xs text-gray-400">
                  No team members assigned.
                </TableCell>
              </TableRow>
            ) : (
              members.map(member => (
                <TableRow key={member.uid} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/50">
                  <TableCell className="py-2">
                    <div className="flex items-center gap-2">
                      <Avatar className="h-7 w-7 text-[10px] bg-emerald-100 text-[#2e5b3e]">
                        <AvatarFallback>
                          {member.displayName?.charAt(0) || '?'}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-medium text-xs text-gray-800">{member.displayName || 'No Name'}</span>
                    </div>
                  </TableCell>
                  <TableCell className="py-2">
                    <Select
                        value={member.role}
                        onValueChange={(value: SiteVisitRole) => handleRoleChange(member.uid, value)}
                        disabled={!canManageMembers || (member.uid === currentUser?.uid && currentUserSiteVisitRole === 'owner')}
                    >
                        <SelectTrigger className="w-[110px] h-7 text-xs rounded-md border-gray-200 bg-white capitalize">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {siteVisitRoles.map(role => (
                                <SelectItem key={role} value={role} className="text-xs capitalize">{role}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                  </TableCell>
                  {canManageMembers && (
                    <TableCell className="py-2 text-right">
                      <Button 
                        type="button"
                        variant="ghost" 
                        size="icon" 
                        onClick={() => setMemberToRemove(member)} 
                        disabled={member.uid === currentUser?.uid}
                        className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      
      <AlertDialog open={!!memberToRemove} onOpenChange={() => setMemberToRemove(null)}>
        <AlertDialogContent className="rounded-xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold">Remove Team Member?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-600">
              This will remove "{memberToRemove?.displayName}" from the site visit assignment.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 text-xs rounded-lg">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRemoveMember} className="h-8 text-xs rounded-lg bg-red-600 hover:bg-red-700 text-white">
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
