'use client';

import { useState, useEffect, useMemo } from 'react';
import type { Project, ProjectMember, UserProfile, ProjectRole } from '@/lib/types';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Trash2, UserPlus, Check, ChevronsUpDown, Crown, Shield, Eye, Users, Building, ShieldCheck } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';

interface ProjectMembersProps {
  project: Project;
}

const projectRoles: ProjectRole[] = ['owner', 'editor', 'viewer'];

const roleMeta: Record<ProjectRole, { label: string; icon: React.ReactNode; color: string }> = {
  owner: { label: 'Project Manager', icon: <Crown className="h-3 w-3" />, color: 'bg-primary/10 text-primary border-primary/20' },
  editor: { label: 'Field Lead', icon: <ShieldCheck className="h-3 w-3" />, color: 'bg-blue-50 text-blue-700 border-blue-200' },
  viewer: { label: 'Field Staff', icon: <Eye className="h-3 w-3" />, color: 'bg-muted text-muted-foreground' },
};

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
  const isManagerOrAdmin = currentUser?.role === 'admin' || currentUser?.role === 'manager';
  const canManageMembers = currentUserProjectRole === 'owner' || isManagerOrAdmin;

  const potentialNewMembers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => 
        user.status === 'active' &&
        user.role !== 'admin' &&
        !members.some(member => member.uid === user.uid)
    );
  }, [allUsers, members]);

  // Split members for organized view
  const { technicalTeam, stakeholders } = useMemo(() => {
    const tech: (ProjectMember & { photoURL?: string | null; roleInApp?: string })[] = [];
    const clients: (ProjectMember & { photoURL?: string | null })[] = [];

    members.forEach(m => {
      const userProfile = allUsers?.find(u => u.uid === m.uid);
      const enrichedMember = {
        ...m,
        photoURL: userProfile?.photoURL,
        roleInApp: userProfile?.role,
      };

      if (userProfile?.role === 'client') {
        clients.push(enrichedMember);
      } else {
        tech.push(enrichedMember);
      }
    });

    return { 
        technicalTeam: tech.sort((a, b) => (a.role === 'owner' ? -1 : 1)), 
        stakeholders: clients 
    };
  }, [members, allUsers]);

  const updateProjectMembers = (updatedMembers: ProjectMember[]) => {
      if (!firestore) return;
      const memberUids = updatedMembers.map(m => m.uid);
      updateProject({ ...project, members: updatedMembers, memberUids });
      setMembers(updatedMembers);
  }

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
    updateProjectMembers(updatedMembers);
    setNewMemberId('');
    setNewMemberRole('viewer');
    toast({ title: "Member Added", description: `${userToAdd.displayName || userToAdd.email} joined the project.` });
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
        title: 'Action blocked',
        description: 'Every project must have at least one Manager.',
      });
      setMemberToRemove(null);
      return;
    }

    const updatedMembers = members.filter(m => m.uid !== memberToRemove.uid);
    updateProjectMembers(updatedMembers);
    setMemberToRemove(null);
  };
  
  const handleRoleChange = (uid: string, role: ProjectRole) => {
    const member = members.find(m => m.uid === uid);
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

    const updatedMembers = members.map(m => (m.uid === uid ? { ...m, role } : m));
    updateProjectMembers(updatedMembers);
  };

  const renderMemberRow = (member: ProjectMember & { photoURL?: string | null }) => {
    const role = roleMeta[member.role] || roleMeta.viewer;
    return (
        <div key={member.uid} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 group">
            <Avatar className="h-9 w-9">
                <AvatarImage src={member.photoURL || undefined} className="object-cover" />
                <AvatarFallback className="bg-primary/5 text-primary text-xs font-bold">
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
                {canManageMembers && member.uid !== currentUser?.uid && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7"><ChevronsUpDown className="h-3 w-3" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel className="text-[10px] uppercase font-black opacity-50">Change Project Role</DropdownMenuLabel>
                            {projectRoles.map(r => (
                                <DropdownMenuItem key={r} onClick={() => handleRoleChange(member.uid, r)} className="capitalize gap-2 text-xs">
                                    {r === member.role && <Check className="h-3 w-3 text-primary" />}
                                    {r}
                                </DropdownMenuItem>
                            ))}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem 
                                onClick={() => setMemberToRemove(member)} 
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
  }

  return (
    <>
      <Card className="shadow-sm">
        <CardHeader className="pb-3 border-b bg-muted/5">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" /> Project Team
            </CardTitle>
            <Badge variant="outline" className="h-5 px-1.5 font-black text-[10px] bg-background">
                {members.length} Active
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-6 space-y-8">
          {/* ADD MEMBER ACTIONS */}
          {canManageMembers && (
            <div className="flex gap-2">
              <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        role="combobox"
                        type="button"
                        className={cn("flex-1 justify-between h-9 text-xs font-medium", !newMemberId && "text-muted-foreground")}
                        disabled={isUsersLoading}
                    >
                        {newMemberId
                            ? allUsers?.find((user) => user.uid === newMemberId)?.displayName || allUsers?.find((user) => user.uid === newMemberId)?.email
                            : "Assign staff..."}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                        <CommandInput placeholder="Search personnel..." />
                        <CommandList>
                            <CommandEmpty>No staff found.</CommandEmpty>
                            <CommandGroup>
                                {potentialNewMembers.map((user) => (
                                    <CommandItem
                                        key={user.uid}
                                        value={user.displayName || user.email || ''}
                                        onSelect={() => {
                                            setNewMemberId(user.uid);
                                            setOpenUserPopover(false);
                                        }}
                                        className="gap-2"
                                    >
                                        <Avatar className="h-5 w-5">
                                            <AvatarImage src={user.photoURL || undefined} />
                                            <AvatarFallback className="text-[8px]">{user.displayName?.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <span className="flex-1 truncate">{user.displayName || user.email}</span>
                                        <Check className={cn("h-4 w-4", newMemberId === user.uid ? "opacity-100" : "opacity-0")} />
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
              </Popover>
              <Button onClick={handleAddMember} disabled={!newMemberId} size="sm" className="h-9 px-3">
                <UserPlus className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* TEAM LISTS */}
          <div className="space-y-6">
            {/* Technical Team */}
            <div className="space-y-2">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2 px-2">
                    <Users className="h-3 w-3" /> Technical Operations
                </h4>
                <div className="space-y-1">
                    {technicalTeam.map(renderMemberRow)}
                    {technicalTeam.length === 0 && (
                        <p className="text-[10px] text-center py-6 text-muted-foreground italic border rounded-lg border-dashed">
                            No technical staff assigned.
                        </p>
                    )}
                </div>
            </div>

            {/* Stakeholders */}
            {stakeholders.length > 0 && (
                <div className="space-y-2">
                    <Separator />
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2 px-2 mt-4">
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
      
      <AlertDialog open={!!memberToRemove} onOpenChange={() => setMemberToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Team Member?</AlertDialogTitle>
            <AlertDialogDescription>
              This will revoke <strong>{memberToRemove?.displayName}</strong>'s access to this project. Their past work logs will remain intact for audit purposes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRemoveMember} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Confirm Removal
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
