'use client';

import { useState, useEffect, useMemo } from 'react';
import type { Appointment, AppointmentMember, UserProfile, AppointmentRole } from '@/lib/types';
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

interface AppointmentMembersProps {
  appointment: Appointment;
}

const appointmentRoles: AppointmentRole[] = ['owner', 'editor', 'viewer'];

const roleMeta: Record<AppointmentRole, { label: string; icon: React.ReactNode; color: string }> = {
  owner: { label: 'Organizer', icon: <UserCheck className="h-3 w-3" />, color: 'bg-primary/10 text-primary border-primary/20' },
  editor: { label: 'Contributor', icon: <ShieldCheck className="h-3 w-3" />, color: 'bg-blue-50 text-blue-700 border-blue-200' },
  viewer: { label: 'Attendee', icon: <Eye className="h-3 w-3" />, color: 'bg-muted text-muted-foreground' },
};

export default function AppointmentMembers({ appointment }: AppointmentMembersProps) {
  const firestore = useFirestore();
  const { profile: currentUser } = useAuth();
  const { toast } = useToast();

  const [members, setMembers] = useState<AppointmentMember[]>(Array.isArray(appointment.members) ? appointment.members : []);
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<AppointmentRole>('viewer');
  const [memberToRemove, setMemberToRemove] = useState<AppointmentMember | null>(null);
  const [openUserPopover, setOpenUserPopover] = useState(false);

  useEffect(() => {
    setMembers(Array.isArray(appointment.members) ? appointment.members : []);
  }, [appointment.members]);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const currentUserRole = members.find(m => m.uid === currentUser?.uid)?.role;
  const canManageMembers = currentUserRole === 'owner' || currentUser?.role === 'admin' || currentUser?.role === 'manager';

  const potentialNewMembers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => 
        user.status === 'active' &&
        user.role !== 'client' &&
        !members.some(member => member.uid === user.uid)
    );
  }, [allUsers, members]);

  const updateAppointmentMembers = (updatedMembers: AppointmentMember[]) => {
      if (!firestore) return;
      const appointmentRef = doc(firestore, 'appointments', appointment.id);
      const memberUids = updatedMembers.map(m => m.uid);
      updateDocumentNonBlocking(appointmentRef, { members: updatedMembers, memberUids });
      setMembers(updatedMembers);
  }

  const handleAddMember = () => {
    if (!newMemberId) return;
    const userToAdd = allUsers?.find(u => u.uid === newMemberId);
    if (!userToAdd) return;

    const newMember: AppointmentMember = {
      uid: userToAdd.uid,
      displayName: userToAdd.displayName || userToAdd.email,
      role: newMemberRole,
    };
    
    const updatedMembers = [...members, newMember];
    updateAppointmentMembers(updatedMembers);
    setNewMemberId('');
    setNewMemberRole('viewer');
    toast({ title: "Member Added" });
  };

  const handleRemoveMember = () => {
    if (!memberToRemove) return;
    if (memberToRemove.uid === currentUser?.uid) return;

    const owners = members.filter(m => m.role === 'owner');
    if (memberToRemove.role === 'owner' && owners.length <= 1) {
      toast({
        variant: 'destructive',
        title: 'Action blocked',
        description: 'At least one owner is required.',
      });
      setMemberToRemove(null);
      return;
    }

    const updatedMembers = members.filter(m => m.uid !== memberToRemove.uid);
    updateAppointmentMembers(updatedMembers);
    setMemberToRemove(null);
  };
  
  const handleRoleChange = (uid: string, role: AppointmentRole) => {
    const member = members.find(m => m.uid === uid);
    if (member?.role === 'owner' && role !== 'owner') {
        const owners = members.filter(m => m.role === 'owner');
        if (owners.length <= 1) {
            toast({
                variant: 'destructive',
                title: 'Action blocked',
                description: 'At least one owner is required.',
            });
            return;
        }
    }
    const updatedMembers = members.map(m => (m.uid === uid ? { ...m, role } : m));
    updateAppointmentMembers(updatedMembers);
  };

  return (
    <>
      <Card>
        <CardHeader className="pb-3 border-b bg-muted/5">
          <CardTitle className="text-sm font-black uppercase tracking-widest">Appointment Team</CardTitle>
        </CardHeader>
        <CardContent className="pt-6 space-y-6">
          {canManageMembers && (
            <div className="flex gap-2">
              <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("flex-1 justify-between text-xs", !newMemberId && "text-muted-foreground")} disabled={isUsersLoading}>
                        {newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName : "Add staff member..."}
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
                                      {appointmentRoles.map(r => (
                                          <DropdownMenuItem key={r} onClick={() => handleRoleChange(member.uid, r)} className="capitalize text-xs gap-2">
                                              {r === member.role && <Check className="h-3 w-3 text-primary" />} {r}
                                          </DropdownMenuItem>
                                      ))}
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem onClick={() => setMemberToRemove(member)} className="text-destructive text-xs gap-2">
                                          <Trash2 className="h-3 w-3" /> Remove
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
      
      <AlertDialog open={!!memberToRemove} onOpenChange={(open) => { if (!open) setMemberToRemove(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Attendee?</AlertDialogTitle>
            <AlertDialogDescription>Remove "{memberToRemove?.displayName}" from the appointment team?</AlertDialogDescription>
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