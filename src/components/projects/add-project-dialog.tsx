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
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useUser, useDoc } from '@/firebase';
import type { UserProfile, UserRole, Client } from '@/lib/types';
import { collection, doc } from 'firebase/firestore';
import { ScrollArea } from '../ui/scroll-area';
import { Checkbox } from '../ui/checkbox';
import { Avatar, AvatarFallback } from '../ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { PlusCircle } from 'lucide-react';
import AddClientDialog from '../clients/add-client-dialog';

interface AddProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function getInitials(firstName?: string, lastName?: string) {
    const first = firstName?.[0] || '';
    const last = lastName?.[0] || '';
    return `${first}${last}`.toUpperCase();
}

export default function AddProjectDialog({ open, onOpenChange }: AddProjectDialogProps) {
  const { addProject } = useProjects();
  const { user } = useUser();
  const firestore = useFirestore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile } = useDoc<UserProfile>(userProfileRef);
  const isAdmin = userProfile?.role === 'admin';

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading: usersIsLoading } = useCollection<UserProfile>(usersCollection);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return collection(firestore, 'clients');
  }, [firestore, isAdmin]);
  const { data: clients, isLoading: clientsIsLoading } = useCollection<Client>(clientsCollection);
  
  const availableUsers = users?.filter(u => u.id !== user?.uid);

  useEffect(() => {
    if (!open) {
      setName('');
      setDescription('');
      setCategory('');
      setSelectedMemberIds([]);
      setSelectedClientId('');
    }
  }, [open]);
  
  const handleMemberSelect = (userId: string, isSelected: boolean) => {
    setSelectedMemberIds(prev => 
      isSelected ? [...prev, userId] : prev.filter(id => id !== userId)
    );
  };

  const handleSelectAll = (isSelected: boolean) => {
    if (isSelected) {
        const allUserIds = availableUsers?.map(u => u.id) || [];
        setSelectedMemberIds(allUserIds);
    } else {
        setSelectedMemberIds([]);
    }
  };

  const handleAddProject = () => {
    if (name && user && selectedClientId && category) {
        const members: Record<string, UserRole> = {
            [user.uid]: 'owner',
        };
        selectedMemberIds.forEach(id => {
            members[id] = 'viewer';
        });

        const selectedClient = clients?.find(c => c.id === selectedClientId);
        if (!selectedClient) return;

      const projectData = {
        name,
        description,
        category,
        members,
        clientId: selectedClient.id,
        clientName: selectedClient.name,
      };

      addProject(projectData);
      onOpenChange(false);
    }
  };
  
  const allSelected = availableUsers ? selectedMemberIds.length === availableUsers.length && availableUsers.length > 0 : false;
  const isIndeterminate = availableUsers ? selectedMemberIds.length > 0 && selectedMemberIds.length < availableUsers.length : false;


  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl">Create New Project</DialogTitle>
          </DialogHeader>
          <div className="grid gap-6 py-6">
            <div className="grid gap-2">
              <Label htmlFor="project-name">Project Name</Label>
              <Input id="project-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Marketing Campaign" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="project-category">Project Category</Label>
              <Input id="project-category" value={category} onChange={e => setCategory(e.target.value)} placeholder="e.g. Web Development" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="project-description">Description</Label>
              <Textarea id="project-description" placeholder="Describe your new project..." value={description} onChange={e => setDescription(e.target.value)} />
            </div>
            {isAdmin && (
              <div className="grid gap-2">
                <Label htmlFor="client-select">Assign Client</Label>
                <div className="flex items-center gap-2">
                  <Select value={selectedClientId} onValueChange={setSelectedClientId}>
                    <SelectTrigger id="client-select" className="flex-1">
                      <SelectValue placeholder="Select a client" />
                    </SelectTrigger>
                    <SelectContent>
                      {clientsIsLoading ? (
                        <SelectItem value="loading" disabled>Loading clients...</SelectItem>
                      ) : (
                        <>
                          {clients?.map(client => (
                            <SelectItem key={client.id} value={client.id}>
                              {client.name}
                            </SelectItem>
                          ))}
                        </>
                      )}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="icon" onClick={() => setShowAddClientDialog(true)}>
                    <PlusCircle className="h-4 w-4" />
                    <span className="sr-only">Add new client</span>
                  </Button>
                </div>
              </div>
            )}
            <div className="grid gap-2">
              <Label>Assign Members</Label>
              <div className="flex items-center gap-3 rounded-md p-2 border-b">
                <Checkbox
                    id="select-all-members"
                    checked={allSelected || isIndeterminate ? isIndeterminate ? 'indeterminate' : true : false}
                    onCheckedChange={(checked) => handleSelectAll(!!checked)}
                />
                <Label htmlFor="select-all-members" className="font-semibold cursor-pointer">Select All</Label>
              </div>
              <ScrollArea className="h-48 rounded-md border p-2">
                {usersIsLoading && <p>Loading users...</p>}
                <div className="space-y-2">
                  {availableUsers?.map(u => (
                    <div key={u.id} className="flex items-center gap-3 rounded-md p-2 hover:bg-muted/50">
                      <Checkbox
                        id={`user-${u.id}`}
                        checked={selectedMemberIds.includes(u.id)}
                        onCheckedChange={(checked) => handleMemberSelect(u.id, !!checked)}
                      />
                      <Avatar className="h-8 w-8">
                        <AvatarFallback>{getInitials(u.firstName, u.lastName)}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1">
                        <Label htmlFor={`user-${u.id}`} className="font-normal cursor-pointer">
                          <p className="font-semibold text-sm">{u.firstName} {u.lastName}</p>
                          <p className="text-xs text-muted-foreground">{u.email}</p>
                        </Label>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button onClick={handleAddProject} disabled={!name || !selectedClientId || !category}>Create Project</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {isAdmin && (
        <AddClientDialog 
          open={showAddClientDialog} 
          onOpenChange={setShowAddClientDialog}
        />
      )}
    </>
  );
}
