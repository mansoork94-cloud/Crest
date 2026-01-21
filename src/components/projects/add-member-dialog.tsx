'use client';

import { useState, useEffect } from 'react';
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
import type { Project, UserProfile } from '@/lib/types';
import { useFirestore } from '@/firebase';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useProjects } from '@/context/projects-context';
import { Avatar, AvatarFallback } from '../ui/avatar';

interface AddMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

function getInitials(firstName?: string, lastName?: string) {
    const first = firstName?.[0] || '';
    const last = lastName?.[0] || '';
    return `${first}${last}`.toUpperCase();
}

export default function AddMemberDialog({ open, onOpenChange, project }: AddMemberDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { updateProject } = useProjects();
  const [email, setEmail] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);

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
    onOpenChange(false);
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Add Member</DialogTitle>
          <DialogDescription>
            Enter the email of the user you want to add to "{project.name}".
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="flex items-center space-x-2">
            <div className="grid flex-1 gap-2">
              <Label htmlFor="email" className="sr-only">
                Email
              </Label>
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
                <h4 className="font-medium">Search Results</h4>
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
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
