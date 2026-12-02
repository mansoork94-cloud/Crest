'use client';

import { useState, useEffect, useMemo } from 'react';
import type { Project, ProjectMember, UserProfile, ProjectRole } from '@/lib/types';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useProjects } from '@/context/projects-context';
import { useCollection } from '@/firebase';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Trash2, UserPlus, Check, ChevronsUpDown, Crown, Eye, Users, Building, Building2, ShieldCheck, MoreHorizontal, UserCheck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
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
import { Separator } from '@/components/ui/separator';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ProjectMembersProps {
  project: Project;
}

const projectRoles: ProjectRole[] = ['lead', 'editor', 'viewer'];

const roleMeta: Record<ProjectRole, { label: string; icon: React.ReactNode; color: string }> = {
  owner: { label: 'Project Manager', icon: <Crown className="h-3 w-3" />, color: 'bg-primary/10 text-primary border-primary/20' },
  lead: { label: 'Project Lead', icon: <UserCheck className="h-3 w-3" />, color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  editor: { label: 'Field Lead', icon: <ShieldCheck className="h-3 w-3" />, color: 'bg-blue-50 text-blue-700 border-blue-200' },
  viewer: { label: 'Field Staff', icon: <Eye className="h-3 w-3" />, color: 'bg-muted text-muted-foreground border-muted' },
};

const parseMembers = (val: any): ProjectMember[] => {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

export default function ProjectMembers({ project }: ProjectMembersProps) {
  const { updateProject } = useProjects();
  const { profile: currentUser } = useAuth();
  const { toast } = useToast();

  const [members, setMembers] = useState<ProjectMember[]>(parseMembers(project.members));
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<ProjectRole>('viewer');
  const [openUserPopover, setOpenUserPopover] = useState(false);

  useEffect(() => {
    setMembers(parseMembers(project.members));
  }, [project.members]);

  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>('users');

  const currentUserId = currentUser?.uid || (currentUser as any)?.id;
  const currentUserProjectRole = members.find(m => (m.uid || (m as any).id) === currentUserId)?.role;
  const isClientUser = currentUser?.role === 'client';
  const isManagerOrAdmin = currentUser?.role === 'admin' || currentUser?.role === 'manager';
  const canManageMembers = !isClientUser && (currentUserProjectRole === 'owner' || isManagerOrAdmin);

  const potentialNewMembers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => {
      const uId = user.uid || (user as any).id;
      const isAlreadyMember = members.some(member => (member.uid || (member as any).id) === uId);
      const roleLower = (user.role || '').toLowerCase();
      const nameLower = (user.displayName || '').toLowerCase();
      const emailLower = (user.email || '').toLowerCase();
      const isAdmin = roleLower === 'admin' || roleLower === 'administrator' || nameLower.includes('admin') || emailLower.includes('admin');
      return !isAlreadyMember && user.status !== 'inactive' && !isAdmin;
    });
  }, [allUsers, members]);

  const { technicalTeam, stakeholders } = useMemo(() => {
    const tech: (ProjectMember & { photoURL?: string | null; roleInApp?: string })[] = [];
    const clients: (ProjectMember & { photoURL?: string | null })[] = [];

    members.forEach(m => {
      const mUid = m.uid || (m as any).id;
      const userProfile = allUsers?.find(u => (u.uid || (u as any).id) === mUid || u.email === m.email);
      const roleInAppLower = (userProfile?.role || (m as any).roleInApp || '').toLowerCase();
      const displayName = m.displayName || userProfile?.displayName || `${(userProfile as any)?.firstName || ''} ${(userProfile as any)?.lastName || ''}`.trim() || m.email;
      const displayNameLower = displayName.toLowerCase();
      const emailLower = (m.email || userProfile?.email || '').toLowerCase();

      // Exclude admin users from project team display
      if (
        roleInAppLower === 'admin' ||
        roleInAppLower === 'administrator' ||
        displayNameLower.includes('admin') ||
        emailLower.includes('admin')
      ) {
        return;
      }

      const enrichedMember = {
        ...m,
        uid: mUid,
        displayName: displayName,
        photoURL: userProfile?.photoURL || (m as any)?.photoURL,
        roleInApp: userProfile?.role || (m as any)?.roleInApp,
      };

      if (roleInAppLower === 'client') {
        clients.push(enrichedMember);
      } else {
        tech.push(enrichedMember);
      }
    });

    return { 
        technicalTeam: tech.sort((a, b) => {
            const roleOrder: Record<ProjectRole, number> = { owner: 0, lead: 1, editor: 2, viewer: 3 };
            return (roleOrder[a.role] ?? 99) - (roleOrder[b.role] ?? 99);
        }), 
        stakeholders: clients 
    };
  }, [members, allUsers]);

  const updateProjectMembers = (updatedMembers: ProjectMember[]) => {
      const memberUids = updatedMembers.map(m => m.uid || (m as any).id).filter(Boolean);
      updateProject({ ...project, members: updatedMembers, memberUids });
      setMembers(updatedMembers);
  };

  const handleAddMember = (memberIdOverride?: string) => {
    const targetId = typeof memberIdOverride === 'string' ? memberIdOverride : newMemberId;
    if (!targetId) return;

    const userToAdd = allUsers?.find(u => (u.uid || (u as any).id) === targetId);
    if (!userToAdd) return;

    const uId = userToAdd.uid || (userToAdd as any).id;
    const displayName = userToAdd.displayName || `${(userToAdd as any).firstName || ''} ${(userToAdd as any).lastName || ''}`.trim() || userToAdd.email;

    const newMember: ProjectMember = {
      uid: uId,
      email: userToAdd.email,
      displayName: displayName,
      role: newMemberRole,
    };
    
    const updatedMembers = [...members, newMember];
    updateProjectMembers(updatedMembers);
    setNewMemberId('');
    setNewMemberRole('viewer');
    setOpenUserPopover(false);
    toast({ title: "Member Added", description: `${displayName} assigned to project.` });
  };

  const handleRemoveMember = (member: ProjectMember) => {
    const mUid = member.uid || (member as any).id;
    if (mUid === currentUserId) {
        toast({ variant: 'destructive', title: "You can't remove yourself."});
        return;
    }

    const owners = members.filter(m => m.role === 'owner');
    if (member.role === 'owner' && owners.length <= 1) {
      toast({
        variant: 'destructive',
        title: 'Action blocked',
        description: 'Every project must have at least one Manager.',
      });
      return;
    }

    const updatedMembers = members.filter(m => (m.uid || (m as any).id) !== mUid);
    updateProjectMembers(updatedMembers);
    toast({ title: "Member Removed" });
  };
  
  const handleRoleChange = (uid: string, role: ProjectRole) => {
    const member = members.find(m => (m.uid || (m as any).id) === uid);
    if (member?.role === 'owner' && role !== 'owner') {
        const owners = members.filter(m => m.role === 'owner');
        if (owners.length <= 1) {
            toast({
                variant: 'destructive',
                title: 'Action blocked',
                description: 'Cannot demote the only remaining Manager.',
            });
            return;
        }
    }

    const updatedMembers = members.map(m => ((m.uid || (m as any).id) === uid ? { ...m, role } : m));
    updateProjectMembers(updatedMembers);
  };

  const renderMemberRow = (member: ProjectMember & { photoURL?: string | null; roleInApp?: string }) => {
    const mUid = member.uid || (member as any).id;
    const userProfile = allUsers?.find(u => (u.uid || (u as any).id) === mUid || u.email === member.email);
    const isClientMember = (member as any).roleInApp === 'client' || (userProfile?.role || '').toLowerCase() === 'client';
    
    const role = isClientMember 
      ? { label: 'Client User', icon: <Building2 className="h-3 w-3" />, color: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
      : (roleMeta[member.role] || roleMeta.viewer);

    return (
        <div key={mUid} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 group transition-colors">
            <Avatar className={cn(
                "border shrink-0 transition-all shadow-xs",
                member.role === 'lead' ? "h-12 w-12 border-indigo-300 ring-2 ring-indigo-500/20" : "h-10 w-10 border-border/60"
            )}>
                <AvatarImage src={member.photoURL || undefined} className="object-cover" />
                <AvatarFallback className="bg-primary/5 text-primary text-sm font-black">
                    {member.displayName?.charAt(0) || '?'}
                </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-foreground leading-tight truncate">{member.displayName}</p>
                <div className="flex items-center gap-2 mt-0.5">
                    <Badge variant="outline" className={cn("text-[9px] h-4 px-1.5 font-black uppercase tracking-tight gap-1 border-none", role.color)}>
                        {role.icon} {role.label}
                    </Badge>
                </div>
            </div>
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                {canManageMembers && mUid !== currentUserId && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            {!isClientMember && (
                              <>
                                <DropdownMenuLabel className="text-[10px] uppercase font-black opacity-50">Change Project Role</DropdownMenuLabel>
                                {projectRoles.map(r => (
                                    <DropdownMenuItem key={r} onClick={() => handleRoleChange(mUid, r)} className="capitalize gap-2 text-xs">
                                        {r === member.role && <Check className="h-3 w-3 text-primary" />}
                                        {roleMeta[r]?.label || r}
                                    </DropdownMenuItem>
                                ))}
                                <DropdownMenuSeparator />
                              </>
                            )}
                            <DropdownMenuItem 
                                onClick={() => handleRemoveMember(member)} 
                                className="text-destructive focus:text-destructive gap-2 text-xs"
                            >
                                <Trash2 className="h-3 w-3" /> Remove Member
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            </div>
        </div>
    );
  };

  return (
      <Card className="shadow-sm rounded-2xl border-border/80 overflow-hidden">
        <CardHeader className="py-4 px-6 border-b border-border/60 bg-muted/30">
          <div className="flex items-center justify-between">
            <CardTitle className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" /> Project Team
            </CardTitle>
            <Badge variant="outline" className="h-5 px-2 font-bold text-[10px] bg-background rounded-full">
                {technicalTeam.length + stakeholders.length} Active
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          {canManageMembers && (
            <div className="flex flex-col gap-2.5">
              <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        role="combobox"
                        type="button"
                        className={cn("w-full justify-between h-10 rounded-xl text-xs font-medium px-3.5", !newMemberId && "text-muted-foreground")}
                        disabled={isUsersLoading}
                    >
                        <span className="truncate">
                          {newMemberId
                              ? (() => {
                                  const u = allUsers?.find(user => (user.uid || (user as any).id) === newMemberId);
                                  return u?.displayName || `${(u as any)?.firstName || ''} ${(u as any)?.lastName || ''}`.trim() || u?.email || "Assign staff...";
                                })()
                              : "Assign staff..."}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[260px] p-0" align="start">
                    <Command>
                        <CommandInput placeholder="Search personnel..." />
                        <CommandList>
                            <CommandEmpty>No staff found.</CommandEmpty>
                            <CommandGroup>
                                {potentialNewMembers.map((user) => {
                                    const uId = user.uid || (user as any).id;
                                    const uName = user.displayName || `${(user as any).firstName || ''} ${(user as any).lastName || ''}`.trim() || user.email;
                                    return (
                                        <CommandItem
                                            key={uId}
                                            value={uName + ' ' + user.email}
                                            onSelect={() => {
                                                setNewMemberId(uId);
                                                setOpenUserPopover(false);
                                            }}
                                            className="gap-2"
                                        >
                                            <Avatar className="h-5 w-5">
                                                <AvatarImage src={user.photoURL || undefined} />
                                                <AvatarFallback className="text-[8px]">{uName.charAt(0)}</AvatarFallback>
                                            </Avatar>
                                            <span className="flex-1 truncate">{uName}</span>
                                            <Check className={cn("h-4 w-4 text-primary", newMemberId === uId ? "opacity-100" : "opacity-0")} />
                                        </CommandItem>
                                    );
                                })}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
              </Popover>

              <div className="flex items-center gap-2">
                <Select value={newMemberRole} onValueChange={(r) => setNewMemberRole(r as ProjectRole)}>
                  <SelectTrigger className="flex-1 h-10 rounded-xl text-xs">
                    <SelectValue placeholder="Role" />
                  </SelectTrigger>
                  <SelectContent align="end">
                    {projectRoles.map(r => (
                      <SelectItem key={r} value={r} className="text-xs capitalize">
                        {roleMeta[r]?.label || r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button onClick={() => handleAddMember()} disabled={!newMemberId} size="sm" className="h-10 px-5 rounded-xl shrink-0 bg-[#52ab76] hover:bg-[#449364] text-white flex items-center gap-1.5 font-semibold text-xs">
                  <UserPlus className="h-4 w-4" /> Add
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-6">
            <div className="space-y-2">
                <h4 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 px-1">
                    <Users className="h-3 w-3" /> Technical Operations
                </h4>
                <div className="space-y-1">
                    {technicalTeam.map(renderMemberRow)}
                    {technicalTeam.length === 0 && (
                        <p className="text-xs text-center py-6 text-muted-foreground italic border rounded-xl border-dashed">
                            No technical staff assigned.
                        </p>
                    )}
                </div>
            </div>

            {stakeholders.length > 0 && (
                <div className="space-y-2">
                    <Separator />
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 px-1 mt-4">
                        <Building className="h-3 w-3" /> Client Stakeholders
                    </h4>
                    <div className="space-y-1">
                        {stakeholders.map(renderMemberRow)}
                    </div>
                </div>
            )}
          </div>
        </CardContent>
      </Card>
  );
}
