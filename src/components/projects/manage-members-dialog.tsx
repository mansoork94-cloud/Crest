'use client';

import { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Project, UserProfile, UserRole } from '@/lib/types';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, getDocs, limit, documentId } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useProjects } from '@/context/projects-context';
import { Avatar, AvatarFallback } from '../ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Trash2 } from 'lucide-react';
import { Separator } from '../ui/separator';

interface ManageMembersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

function getInitials(firstName?: string, lastName?: string) {
    const first = firstName?.[0] || '';
    const last = lastName?.[0] || '';
    return `${first}${last}`.toUpperCase();
}

const roles: UserRole[] = ['owner', 'editor', 'viewer'];

export default function ManageMembersDialog({ open, onOpenChange, project }: ManageMembersDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { updateProject } = useProjects();
  const [email, setEmail] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  
  const memberIds = useMemo(() => Object.keys(project.members), [project.members]);

  const usersQuery = useMemoFirebase(() => {
    if (!firestore || memberIds.length === 0) return null;
    return query(collection(firestore, 'users'), where(documentId(), 'in', memberIds));
  }, [firestore, memberIds]);

  const { data: members, isLoading } = useCollection<UserProfile>(usersQuery);

  const handleSearch = async () => {
    if (!email || !firestore) return;
    setIsSearching(true);
    setSearchResults([]);
    try {
      const usersRef = collection(firestore, 'users');
      const q = query(usersRef, where('email', '==', email.toLowerCase()), limit(10));
      const querySnapshot = await getDocs(q);
      const users: UserProfile[] = [];
      querySnapshot.forEach((doc) => {
        users.push({ id: doc.id, ...doc.data() } as UserProfile);
      });

      if (users.length === 0) {
        toast({
          variant: 'destructive',
          title: 'User not found',
          description: `No user with email "${email}" found.`,
        });
      }
      setSearchResults(users);

    } catch (error) {
      console.error("Error searching for user:", error);
      toast({
        variant: 'destructive',
        title: 'Search failed',
        description: 'An error occurred while searching for the user.',
      });
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddMember = (user: UserProfile) => {
    if (project.members[user.id]) {
      toast({
        title: 'User already a member',
        description: `${user.email} is already in this project.`,
      });
      return;
    }
    
    const updatedMembers = {
      ...project.members,
      [user.id]: 'viewer' as const,
    };

    updateProject({ ...project, members: updatedMembers });

    toast({
      title: 'Member Added',
      description: `${user.email} has been added to the project as a viewer.`,
    });
    
    setEmail('');
    setSearchResults([]);
    // Don't close dialog onOpenChange(false);
  };
  
  const handleRoleChange = (userId: string, newRole: UserRole) => {
    const owners = Object.values(project.members).filter(role => role === 'owner').length;
    if (project.members[userId] === 'owner' && owners <= 1) {
        toast({
            variant: 'destructive',
            title: 'Cannot change role',
            description: 'The project must have at least one owner.',
        });
        return;
    }

    const updatedMembers = { ...project.members, [userId]: newRole };
    updateProject({ ...project, members: updatedMembers });
    toast({
      title: 'Role Updated',
      description: `User's role has been changed to ${newRole}.`,
    });
  };

  const handleRemoveMember = (userId: string) => {
    if (project.members[userId] === 'owner') {
        const owners = Object.values(project.members).filter(role => role === 'owner').length;
        if (owners <= 1) {
            toast({
                variant: 'destructive',
                title: 'Cannot remove owner',
                description: 'The project must have at least one owner.',
            });
            return;
        }
    }
    const { [userId]: removed, ...rest } = project.members;
    updateProject({ ...project, members: rest });
    toast({
        title: 'Member Removed',
        description: 'The user has been removed from the project.',
    });
  };
  
  useEffect(() => {
    if (!open) {
      setEmail('');
      setSearchResults([]);
      setIsSearching(false);
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Manage Members</DialogTitle>
          <DialogDescription>
            Add new members or manage existing ones for "{project.name}".
          </DialogDescription>
        </DialogHeader>
        
        <div className="py-4 space-y-6">
            <div>
                <Label htmlFor="email" className="text-base font-medium">Add New Member</Label>
                <div className="flex items-center space-x-2 mt-2">
                    <div className="grid flex-1 gap-2">
                        <Input
                            id="email"
                            type="email"
                            placeholder="user@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                        />
                    </div>
                    <Button type="submit" onClick={handleSearch} disabled={isSearching || !email}>
                        {isSearching ? 'Searching...' : 'Search'}
                    </Button>
                </div>
                {searchResults.length > 0 && (
                    <div className="mt-4 space-y-2">
                        <div className="rounded-md border">
                            {searchResults.map(user => (
                                <div key={user.id} className="flex items-center justify-between p-2 border-b last:border-b-0">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-8 w-8">
                                            <AvatarFallback>{getInitials(user.firstName, user.lastName)}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <p className="font-semibold text-sm">{user.firstName} {user.lastName}</p>
                                            <p className="text-xs text-muted-foreground">{user.email}</p>
                                        </div>
                                    </div>
                                    <Button size="sm" onClick={() => handleAddMember(user)} disabled={!!project.members[user.id]}>
                                        {project.members[user.id] ? 'Member' : 'Add'}
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            <Separator />

            <div>
                <h3 className="text-base font-medium mb-3">Project Members</h3>
                <div className="space-y-2">
                    {isLoading && <p>Loading members...</p>}
                    {members && members.map(member => (
                        <div key={member.id} className="flex items-center justify-between">
                             <div className="flex items-center gap-3">
                                <Avatar className="h-8 w-8">
                                    <AvatarFallback>{getInitials(member.firstName, member.lastName)}</AvatarFallback>
                                </Avatar>
                                <div>
                                    <p className="font-semibold text-sm">{member.firstName} {member.lastName}</p>
                                    <p className="text-xs text-muted-foreground">{member.email}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <Select value={project.members[member.id]} onValueChange={(role: UserRole) => handleRoleChange(member.id, role)}>
                                    <SelectTrigger className="w-[110px]">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {roles.map(r => <SelectItem key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => handleRemoveMember(member.id)}>
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Done</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
