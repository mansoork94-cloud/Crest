
'use client';

import { useState, useEffect, useMemo } from 'react';
import type { Troubleshooting, TroubleshootingMember, UserProfile, TroubleshootingRole } from '@/lib/types';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useCollection, useValue, useFirestore, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Trash2, UserPlus, Check, ChevronsUpDown, MoreHorizontal, UserCheck, ShieldCheck, Eye } from 'lucide-react';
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface TroubleshootingMembersProps {
  troubleshooting: Troubleshooting;
}

const troubleshootingRoles: TroubleshootingRole[] = ['owner', 'editor', 'viewer'];

const roleMeta: Record<TroubleshootingRole, { label: string; icon: React.ReactNode; color: string }> = {
  owner: { label: 'Technician Lead', icon: <UserCheck className="h-3 w-3" />, color: 'bg-primary/10 text-primary border-primary/20' },
  editor: { label: 'Field Tech', icon: <ShieldCheck className="h-3 w-3" />, color: 'bg-blue-50 text-blue-700 border-blue-200' },
  viewer: { label: 'Support Assistant', icon: <Eye className="h-3 w-3" />, color: 'bg-muted text-muted-foreground' },
};

export default function TroubleshootingMembers({ troubleshooting }: TroubleshootingMembersProps) {
  const firestore = useFirestore();
  const { profile: currentUser } = useAuth();
  const { toast } = useToast();

  const [members, setMembers] = useState<TroubleshootingMember[]>(Array.isArray(troubleshooting.members) ? troubleshooting.members : []);
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<TroubleshootingRole>('viewer');
  const [memberToRemove, setMemberToRemove] = useState<TroubleshootingMember | null>(null);
  const [openUserPopover, setOpenUserPopover] = useState(false);

  useEffect(() => {
    setMembers(Array.isArray(troubleshooting.members) ? troubleshooting.members : []);
  }, [troubleshooting.members]);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const currentUserRole = members.find(m => m.uid === currentUser?.uid)?.role;
  const canManageMembers = currentUserRole === 'owner' || currentUser?.role === 'admin' || currentUser?.role === 'manager';

  const potentialNewMembers = allUsers?.filter(user => 
    user.status === 'active' &&
    user.role === 'project staff' && 
    !members.some(member => member.uid === user.uid)
  ) || [];

  const updateTroubleshootingMembers = (updatedMembers: TroubleshootingMember[]) => {
      if (!firestore) return;
      const troubleshootingRef = doc(firestore, 'troubleshooting', troubleshooting.id);
      const memberUids = updatedMembers.map(m => m.uid);
      updateDocumentNonBlocking(troubleshootingRef, { members: updatedMembers, memberUids });
      setMembers(updatedMembers);
  }

  const handleAddMember = () => {
    if (!newMemberId) {
        toast({ variant: 'destructive', title: 'Please select a user to add.' });
        return;
    }
    const userToAdd = allUsers?.find(u => u.uid === newMemberId);
    if (!userToAdd) return;

    const newMember: TroubleshootingMember = {
      uid: userToAdd.uid,
      displayName: userToAdd.displayName || userToAdd.email,
      role: newMemberRole,
    };
    
    const updatedMembers = [...members, newMember];
    updateTroubleshootingMembers(updatedMembers);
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
        description: 'A session must have at least one owner.',
      });
      setMemberToRemove(null);
      return;
    }

    const updatedMembers = members.filter(m => m.uid !== memberToRemove.uid);
    updateTroubleshootingMembers(updatedMembers);
    setMemberToRemove(null);
  };
  
  const handleRoleChange = (uid: string, role: TroubleshootingRole) => {
    const member = members.find(m => m.uid === uid);
    if (member?.role === 'owner' && role !== 'owner') {
        const owners = members.filter(m => m.role === 'owner');
        if (owners.length <= 1) {
            toast({
                variant: 'destructive',
                title: 'Action not allowed',
                description: 'A session must have at least one owner.',
            });
            return;
        }
    }
    const updatedMembers = members.map(m => (m.uid === uid ? { ...m, role } : m));
    updateTroubleshootingMembers(updatedMembers);
  };

  return (
    <>
      <Card>
        <CardHeader className="pb-3 border-b bg-muted/5">
          <CardTitle className="text-sm font-black uppercase tracking-widest">Primary Technical Team</CardTitle>
        </CardHeader>
        <CardContent className="pt-6 space-y-6">
          {canManageMembers && (
            <div className="flex gap-2">
              <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        role="combobox"
                        className={cn("flex-1 justify-between text-xs", !newMemberId && "text-muted-foreground")}
                        disabled={isUsersLoading}
                    >
                        {newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName : "Assign technician..."}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                        <CommandInput placeholder="Search personnel..." />
                        <CommandList>
                            <CommandEmpty>No results found.</CommandEmpty>
                            <CommandGroup>
                                {potentialNewMembers.map(user => (
                                    <CommandItem key={user.uid} onSelect={() => { setNewMemberId(user.uid); setOpenUserPopover(false); }}>
                                        <Check className={cn("mr-2 h-4 w-4", newMemberId === user.uid ? "opacity-100" : "opacity-0")} />
                                        {user.displayName || user.email}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
              </Popover>
              <Button onClick={handleAddMember} disabled={!newMemberId} size="sm"><UserPlus className="h-4 w-4" /></Button>
            </div>
          )}

          <div className="space-y-2">
              {members.map(member => {
                  const role = roleMeta[member.role] || roleMeta.viewer;
                  const isUser = allUsers?.find(u => u.uid === member.uid);
                  return (
                      <div key={member.uid} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 group transition-colors">
                          <Avatar className="h-8 w-8">
                              <AvatarImage src={isUser?.photoURL || undefined} />
                              <AvatarFallback className="text-[10px]">{member.displayName?.charAt(0)}</AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold truncate">{member.displayName}</p>
                              <Badge variant="outline" className={cn("text-[8px] h-3.5 px-1.5 uppercase font-black border-none", role.color)}>
                                  {role.label}
                              </Badge>
                          </div>
                          {canManageMembers && member.uid !== currentUser?.uid && (
                              <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-7 w-7 opacity-0 group-hover:opacity-100"><MoreHorizontal className="h-4 w-4" /></Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                      {troubleshootingRoles.map(r => (
                                          <DropdownMenuItem key={r} onClick={() => handleRoleChange(member.uid, r)} className="capitalize text-xs gap-2">
                                              {r === member.role && <Check className="h-3 w-3 text-primary" />} {r}
                                          </DropdownMenuItem>
                                      ))}
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem
                                        onSelect={() => {
                                          setTimeout(() => setMemberToRemove(member), 0);
                                        }}
                                        className="text-destructive text-xs gap-2"
                                      >
                                          <Trash2 className="h-3 w-3" /> Remove Member
                                      </DropdownMenuItem>
                                  </DropdownMenuContent>
                              </DropdownMenu>
                          )}
                      </div>
                  );
              })}
          </div>
        </CardContent>
      </Card>
      
      <AlertDialog
        open={!!memberToRemove}
        onOpenChange={(open) => {
          if (!open) {
            setMemberToRemove(null);
            if (typeof document !== 'undefined') {
              document.body.style.pointerEvents = '';
            }
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Personnel?</AlertDialogTitle>
            <AlertDialogDescription>Remove "{memberToRemove?.displayName}" from this session assignment?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRemoveMember} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
