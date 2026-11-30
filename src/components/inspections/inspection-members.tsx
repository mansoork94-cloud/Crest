'use client';

import { useState, useEffect, useMemo } from 'react';
import type { Inspection, InspectionMember, UserProfile, InspectionRole } from '@/lib/types';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useCollection, useFirestore, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Trash2, UserPlus, Check, ChevronsUpDown, MoreHorizontal, ClipboardCheck, ShieldCheck, Eye } from 'lucide-react';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface InspectionMembersProps {
  inspection: Inspection;
}

const inspectionRoles: InspectionRole[] = ['owner', 'editor', 'viewer'];

const roleMeta: Record<InspectionRole, { label: string; color: string }> = {
  owner: { label: 'Audit Lead', color: 'bg-emerald-50 text-[#2e5b3e] border-emerald-200' },
  editor: { label: 'Assessor', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  viewer: { label: 'Assistant', color: 'bg-gray-100 text-gray-700 border-gray-200' },
};

export default function InspectionMembers({ inspection }: InspectionMembersProps) {
  const firestore = useFirestore();
  const { profile: currentUser } = useAuth();
  const { toast } = useToast();

  const [members, setMembers] = useState<InspectionMember[]>(Array.isArray(inspection.inspectors) ? inspection.inspectors : []);
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<InspectionRole>('viewer');
  const [memberToRemove, setMemberToRemove] = useState<InspectionMember | null>(null);
  const [openUserPopover, setOpenUserPopover] = useState(false);

  useEffect(() => {
    setMembers(Array.isArray(inspection.inspectors) ? inspection.inspectors : []);
  }, [inspection.inspectors]);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const currentUserRole = members.find(m => m.uid === currentUser?.uid)?.role;
  const canManageMembers = currentUserRole === 'owner' || currentUser?.role === 'admin' || currentUser?.role === 'manager';

  const potentialNewMembers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => 
        user.status === 'active' &&
        user.role === 'project staff' &&
        !members.some(member => member.uid === user.uid)
    );
  }, [allUsers, members]);

  const updateInspectionMembers = (updatedMembers: InspectionMember[]) => {
      if (!firestore) return;
      const inspectionRef = doc(firestore, 'inspections', inspection.id);
      const inspectorUids = updatedMembers.map(m => m.uid);
      updateDocumentNonBlocking(inspectionRef, { inspectors: updatedMembers, inspectorUids });
      setMembers(updatedMembers);
  }

  const handleAddMember = () => {
    if (!newMemberId) return;
    const userToAdd = allUsers?.find(u => u.uid === newMemberId);
    if (!userToAdd) return;

    const newMember: InspectionMember = {
      uid: userToAdd.uid,
      displayName: userToAdd.displayName || userToAdd.email,
      role: newMemberRole,
    };
    
    const updatedMembers = [...members, newMember];
    updateInspectionMembers(updatedMembers);
    setNewMemberId('');
    setNewMemberRole('viewer');
    toast({ title: "Personnel Assigned" });
  };

  const handleRemoveMember = () => {
    if (!memberToRemove) return;
    if (memberToRemove.uid === currentUser?.uid) return;

    const owners = members.filter(m => m.role === 'owner');
    if (memberToRemove.role === 'owner' && owners.length <= 1) {
      toast({
        variant: 'destructive',
        title: 'Action blocked',
        description: 'At least one lead is required.',
      });
      setMemberToRemove(null);
      return;
    }

    const updatedMembers = members.filter(m => m.uid !== memberToRemove.uid);
    updateInspectionMembers(updatedMembers);
    setMemberToRemove(null);
  };
  
  const handleRoleChange = (uid: string, role: InspectionRole) => {
    const member = members.find(m => m.uid === uid);
    if (member?.role === 'owner' && role !== 'owner') {
        const owners = members.filter(m => m.role === 'owner');
        if (owners.length <= 1) {
            toast({
                variant: 'destructive',
                title: 'Action blocked',
                description: 'At least one lead is required.',
            });
            return;
        }
    }
    const updatedMembers = members.map(m => (m.uid === uid ? { ...m, role } : m));
    updateInspectionMembers(updatedMembers);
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
                    {newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName : "Select inspector to add..."}
                    <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <Command>
                    <CommandInput placeholder="Search personnel..." className="h-8 text-xs" />
                    <CommandList>
                        <CommandEmpty className="text-xs py-2 text-center text-gray-500">No personnel found.</CommandEmpty>
                        <CommandGroup>
                            {potentialNewMembers.map(user => (
                                <CommandItem key={user.uid} onSelect={() => { setNewMemberId(user.uid); setOpenUserPopover(false); }} className="text-xs">
                                    <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", newMemberId === user.uid ? "opacity-100" : "opacity-0")} />
                                    {user.displayName || user.email}
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
          </Popover>

          <Select value={newMemberRole} onValueChange={(v: InspectionRole) => setNewMemberRole(v)}>
            <SelectTrigger className="w-[120px] h-9 text-xs rounded-lg border-gray-200 bg-white capitalize">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {inspectionRoles.map(role => (
                <SelectItem key={role} value={role} className="text-xs capitalize">{role}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button type="button" onClick={handleAddMember} disabled={!newMemberId} className="h-9 px-4 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white transition-colors gap-1.5 shrink-0">
            <UserPlus className="h-3.5 w-3.5" /> Add Inspector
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
                  No inspectors assigned yet.
                </TableCell>
              </TableRow>
            ) : (
              members.map(member => {
                const role = roleMeta[member.role] || roleMeta.viewer;
                const isUser = allUsers?.find(u => u.uid === member.uid);

                return (
                  <TableRow key={member.uid} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/50">
                    <TableCell className="py-2">
                      <div className="flex items-center gap-2">
                        <Avatar className="h-7 w-7 text-[10px] bg-emerald-100 text-[#2e5b3e]">
                          <AvatarImage src={isUser?.photoURL || undefined} />
                          <AvatarFallback>{member.displayName?.charAt(0) || '?'}</AvatarFallback>
                        </Avatar>
                        <span className="font-medium text-xs text-gray-800">{member.displayName}</span>
                      </div>
                    </TableCell>
                    <TableCell className="py-2">
                      <Select
                        value={member.role}
                        onValueChange={(value: InspectionRole) => handleRoleChange(member.uid, value)}
                        disabled={!canManageMembers || member.uid === currentUser?.uid}
                      >
                        <SelectTrigger className="w-[110px] h-7 text-xs rounded-md border-gray-200 bg-white capitalize">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {inspectionRoles.map(r => (
                            <SelectItem key={r} value={r} className="text-xs capitalize">{r}</SelectItem>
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
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      
      <AlertDialog open={!!memberToRemove} onOpenChange={(open) => { if (!open) setMemberToRemove(null); }}>
        <AlertDialogContent className="rounded-xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold">Remove Personnel?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-600">
              This will remove "{memberToRemove?.displayName}" from this inspection task.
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
