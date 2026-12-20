'use client';

import { useState, useEffect, useMemo } from 'react';
import type { SiteVisit, SiteVisitMember, UserProfile, SiteVisitRole } from '@/lib/types';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { apiUpdateDoc } from '@/lib/api-mutations';
import { collection } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Trash2, UserPlus, Check, ChevronsUpDown, Users } from 'lucide-react';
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

  const normalizeMembers = (raw: any): SiteVisitMember[] => {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: SiteVisitMember[] = [];
    for (const m of raw) {
      const uid = String(m?.uid || m?.userId || m?.id || '').trim();
      if (!uid || seen.has(uid)) continue;
      seen.add(uid);
      out.push({
        uid,
        displayName: m?.displayName || 'No Name',
        role: (m?.role || 'viewer') as SiteVisitRole,
      });
    }
    return out;
  };

  const [members, setMembers] = useState<SiteVisitMember[]>(() => normalizeMembers(siteVisit.members));
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<SiteVisitRole>('viewer');
  const [memberToRemove, setMemberToRemove] = useState<SiteVisitMember | null>(null);
  const [openUserPopover, setOpenUserPopover] = useState(false);
  const [includeAllActiveUsers, setIncludeAllActiveUsers] = useState(false);

  useEffect(() => {
    setMembers(normalizeMembers(siteVisit.members));
  }, [siteVisit.members]);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const currentUserSiteVisitRole = members.find((m) => m.uid === currentUser?.uid)?.role;
  const canManageMembers =
    currentUserSiteVisitRole === 'owner' || currentUser?.role === 'admin' || currentUser?.role === 'manager';

  const potentialNewMembers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(
      (user) =>
        user.status === 'active' &&
        (includeAllActiveUsers ? user.role !== 'client' : user.role === 'project staff') &&
        !members.some((member) => member.uid === user.uid)
    );
  }, [allUsers, members, includeAllActiveUsers]);

  const updateSiteVisitMembers = async (updatedMembers: SiteVisitMember[], successMsg?: string) => {
    const prevMembers = members;
    setMembers(updatedMembers);
    try {
      const memberUids = updatedMembers.map((m) => m.uid);
      await apiUpdateDoc(`site-visits/${siteVisit.id}`, { members: updatedMembers, memberUids });
      if (successMsg) {
        toast({ title: 'Members Updated', description: successMsg });
      }
    } catch (err: any) {
      setMembers(prevMembers);
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: err?.message || 'Could not update assigned members.',
      });
    }
  };

  const handleAddMember = async () => {
    if (!newMemberId) {
      toast({ variant: 'destructive', title: 'Please select a user to add.' });
      return;
    }
    const userToAdd = allUsers?.find((u) => u.uid === newMemberId);
    if (!userToAdd) return;

    const newMember: SiteVisitMember = {
      uid: userToAdd.uid,
      displayName: userToAdd.displayName || userToAdd.email,
      role: newMemberRole,
    };

    const updatedMembers = [...members, newMember];
    setNewMemberId('');
    setNewMemberRole('viewer');
    await updateSiteVisitMembers(updatedMembers, `Added ${newMember.displayName} to site visit.`);
  };

  const handleRemoveMember = async (target?: SiteVisitMember | null) => {
    const toRemove = target || memberToRemove;
    if (!toRemove) return;

    const isAdminOrManager = currentUser?.role === 'admin' || currentUser?.role === 'manager';
    if (!isAdminOrManager && toRemove.uid === currentUser?.uid) {
      toast({ variant: 'destructive', title: "You can't remove yourself." });
      setMemberToRemove(null);
      return;
    }

    const owners = members.filter((m) => m.role === 'owner');
    if (toRemove.role === 'owner' && owners.length <= 1 && !isAdminOrManager) {
      toast({
        variant: 'destructive',
        title: 'Action not allowed',
        description: 'A site visit must have at least one owner.',
      });
      setMemberToRemove(null);
      return;
    }

    const updatedMembers = members.filter((m) => m.uid !== toRemove.uid);
    setMemberToRemove(null);
    await updateSiteVisitMembers(updatedMembers, `Removed ${toRemove.displayName} from site visit.`);
  };

  const handleRoleChange = async (uid: string, role: SiteVisitRole) => {
    const member = members.find((m) => m.uid === uid);
    if (member?.role === 'owner' && role !== 'owner') {
      const owners = members.filter((m) => m.role === 'owner');
      if (owners.length <= 1 && currentUser?.role !== 'admin' && currentUser?.role !== 'manager') {
        toast({
          variant: 'destructive',
          title: 'Action not allowed',
          description: 'A site visit must have at least one owner.',
        });
        return;
      }
    }

    const updatedMembers = members.map((m) => (m.uid === uid ? { ...m, role } : m));
    await updateSiteVisitMembers(updatedMembers);
  };

  return (
    <>
      <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76] shrink-0">
                <Users className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <CardTitle className="text-sm font-bold text-gray-900">Assign Members</CardTitle>
                <CardDescription className="text-[11px] text-gray-500">
                  Manage team access for this site visit.
                </CardDescription>
              </div>
            </div>
            <Badge
              variant="secondary"
              className="h-5 px-2 text-[10px] font-bold rounded-full bg-emerald-50 text-[#2e5b3e]"
            >
              {members.length}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-4 space-y-3">
          {canManageMembers && (
            <div className="space-y-2 p-2.5 rounded-xl bg-gray-50/80 border border-gray-100">
              <div className="flex items-center justify-between gap-2 px-0.5 pb-1">
                <Label
                  htmlFor="sv-all-active-users"
                  className="text-[11px] font-semibold text-gray-600 cursor-pointer select-none"
                >
                  All Active Users
                </Label>
                <Switch
                  id="sv-all-active-users"
                  checked={includeAllActiveUsers}
                  onCheckedChange={(checked) => {
                    setIncludeAllActiveUsers(checked);
                    setNewMemberId('');
                  }}
                  className="scale-90 data-[state=checked]:bg-[#52ab76]"
                />
              </div>

              <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    className={cn(
                      'w-full justify-between h-8 px-2.5 text-xs rounded-lg bg-white border-gray-200 font-normal',
                      !newMemberId && 'text-gray-400'
                    )}
                    disabled={isUsersLoading}
                  >
                    <span className="truncate">
                      {newMemberId
                        ? allUsers?.find((user) => user.uid === newMemberId)?.displayName ||
                          allUsers?.find((user) => user.uid === newMemberId)?.email
                        : 'Select staff to add...'}
                    </span>
                    <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                  <Command>
                    <CommandInput placeholder="Search staff..." className="h-8 text-xs" />
                    <CommandList>
                      <CommandEmpty className="py-2 text-center text-xs text-gray-500">
                        No user found.
                      </CommandEmpty>
                      <CommandGroup>
                        {potentialNewMembers.map((user) => (
                          <CommandItem
                            key={user.uid}
                            value={user.displayName || user.email || ''}
                            className="text-xs rounded-lg cursor-pointer"
                            onSelect={() => {
                              setNewMemberId(user.uid);
                              setOpenUserPopover(false);
                            }}
                          >
                            <Check
                              className={cn(
                                'mr-2 h-3.5 w-3.5 text-[#52ab76]',
                                newMemberId === user.uid ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            <span className="truncate flex-1">{user.displayName || user.email}</span>
                            {includeAllActiveUsers && user.role && (
                              <span className="ml-2 text-[10px] text-gray-400 capitalize shrink-0">
                                {user.role}
                              </span>
                            )}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>

              <div className="flex items-center gap-2">
                <Select value={newMemberRole} onValueChange={(value: SiteVisitRole) => setNewMemberRole(value)}>
                  <SelectTrigger className="h-8 text-xs rounded-lg bg-white border-gray-200 flex-1 capitalize">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {siteVisitRoles.map((role) => (
                      <SelectItem key={role} value={role} className="text-xs capitalize">
                        {role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleAddMember}
                  disabled={!newMemberId}
                  className="h-8 px-3 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shrink-0"
                >
                  <UserPlus className="h-3.5 w-3.5 mr-1" /> Add
                </Button>
              </div>
            </div>
          )}

          {members.length === 0 ? (
            <p className="text-xs text-center text-gray-400 py-4">No members assigned yet.</p>
          ) : (
            <div className="divide-y divide-gray-100 rounded-xl border border-gray-100 overflow-hidden">
              {members.map((member, idx) => {
                const userProfile = allUsers?.find((u) => u.uid === member.uid);
                return (
                  <div
                    key={member.uid || `member-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-white hover:bg-gray-50/60 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <Avatar className="h-7 w-7 border border-emerald-100 shrink-0">
                        <AvatarImage src={userProfile?.photoURL || undefined} className="object-cover" />
                        <AvatarFallback className="text-[11px] font-bold bg-emerald-50 text-[#2e5b3e]">
                          {member.displayName?.charAt(0)?.toUpperCase() || '?'}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-xs font-semibold text-gray-800 truncate">
                        {member.displayName || 'No Name'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Select
                        value={member.role}
                        onValueChange={(value: SiteVisitRole) => handleRoleChange(member.uid, value)}
                        disabled={!canManageMembers}
                      >
                        <SelectTrigger className="h-7 w-[88px] px-2 text-[11px] rounded-md border-gray-200 capitalize">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {siteVisitRoles.map((role) => (
                            <SelectItem key={role} value={role} className="text-xs capitalize">
                              {role}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      {canManageMembers && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setMemberToRemove(member)}
                          className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                          title={`Remove ${member.displayName}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={!!memberToRemove}
        onOpenChange={(open) => {
          if (!open) setMemberToRemove(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Member?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove &quot;{memberToRemove?.displayName}&quot; from this site visit.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => handleRemoveMember(memberToRemove)}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
