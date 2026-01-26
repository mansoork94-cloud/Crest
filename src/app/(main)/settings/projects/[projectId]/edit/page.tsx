'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Project, UserProfile, ProjectRole, Client } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useUser, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PlusCircle, ArrowLeft } from 'lucide-react';
import AddClientDialog from '@/components/clients/add-client-dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useParams, useRouter } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';

function getInitials(firstName?: string, lastName?: string) {
    const first = firstName?.[0] || '';
    const last = lastName?.[0] || '';
    return `${first}${last}`.toUpperCase();
}


export default function EditProjectPage() {
  const { updateProject } = useProjects();
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  
  const projectRef = useMemoFirebase(() => {
      if (!firestore || !projectId) return null;
      return doc(firestore, 'projects', projectId);
  }, [firestore, projectId]);
  const { data: project, isLoading: isProjectLoading } = useDoc<Project>(projectRef);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<UserProfile>(userProfileRef);
  const isAdmin = userProfile?.role === 'admin';
  
  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return collection(firestore, 'clients');
  }, [firestore, isAdmin]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const isLoading = isProjectLoading || isUserLoading || isUsersLoading || isClientsLoading;

  useEffect(() => {
    if (project) {
      setName(project.name);
      setDescription(project.description);
      setCategory(project.category);
      setSelectedMemberIds(Object.keys(project.members));
      setSelectedClientId(project.clientId);
    }
  }, [project]);
  
  const handleMemberSelect = (userId: string, isSelected: boolean) => {
    setSelectedMemberIds(prev => 
      isSelected ? [...prev, userId] : prev.filter(id => id !== userId)
    );
  };

  const handleSelectAll = (isSelected: boolean) => {
    if (isSelected) {
        const allUserIds = users?.map(u => u.id) || [];
        setSelectedMemberIds(allUserIds);
    } else {
        setSelectedMemberIds([]);
    }
  };

  const handleSaveChanges = () => {
    if (name && selectedClientId && category && project) {
      const newMembers: Record<string, ProjectRole> = {};
      
      selectedMemberIds.forEach(id => {
        newMembers[id] = project.members[id] || 'viewer';
      });

      const owners = Object.values(newMembers).filter(role => role === 'owner').length;
      if (owners === 0) {
        toast({
          variant: 'destructive',
          title: 'Cannot Remove Owner',
          description: 'A project must have at least one owner.',
        });
        if (user && project.members[user.uid] === 'owner' && !newMembers[user.uid]) {
            newMembers[user.uid] = 'owner';
            setSelectedMemberIds(prev => [...prev, user.uid]);
        }
        return;
      }
      
      const selectedClient = clients?.find(c => c.id === selectedClientId);
      if (!selectedClient) return;


      updateProject({ 
        ...project, 
        name, 
        description, 
        category,
        members: newMembers,
        clientId: selectedClient.id,
        clientName: selectedClient.name,
      });

      toast({
        title: 'Project Updated',
        description: 'The project details have been saved.',
      });
      router.push('/settings/projects');
    }
  };
  
  const allSelected = users ? selectedMemberIds.length === users.length && users.length > 0 : false;
  const isIndeterminate = users ? selectedMemberIds.length > 0 && selectedMemberIds.length < users.length : false;

  if (isLoading) {
      return <Skeleton className="h-full w-full" />
  }

  if (!project) {
      return <div>Project not found</div>
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/settings/projects">
          <ArrowLeft />
          Back to Projects
        </Link>
      </Button>
      <Card>
        <CardHeader>
          <CardTitle className="font-headline text-2xl">Edit Project</CardTitle>
          <CardDescription>Update details for {project.name}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 py-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="grid gap-2">
                    <Label htmlFor="project-name-edit">Project Name</Label>
                    <Input id="project-name-edit" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Marketing Campaign" />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="project-category-edit">Project Category</Label>
                    <Input id="project-category-edit" value={category} onChange={e => setCategory(e.target.value)} placeholder="e.g. Web Development" />
                </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="project-description-edit">Description</Label>
              <Textarea id="project-description-edit" placeholder="Describe your project..." value={description} onChange={e => setDescription(e.target.value)} />
            </div>
            {isAdmin && (
              <div className="grid gap-2">
                <Label htmlFor="client-select-edit">Assign Client</Label>
                <div className="flex items-center gap-2">
                  <Select value={selectedClientId} onValueChange={setSelectedClientId}>
                    <SelectTrigger id="client-select-edit" className="flex-1">
                      <SelectValue placeholder="Select a client" />
                    </SelectTrigger>
                    <SelectContent>
                      {isClientsLoading ? (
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
                        id="edit-select-all-members"
                        checked={allSelected || isIndeterminate ? isIndeterminate ? 'indeterminate' : true : false}
                        onCheckedChange={(checked) => handleSelectAll(!!checked)}
                    />
                    <Label htmlFor="edit-select-all-members" className="font-semibold cursor-pointer">Select All</Label>
                </div>
              <ScrollArea className="h-48 rounded-md border p-2">
                {isUsersLoading && <p>Loading users...</p>}
                <div className="space-y-2">
                  {users?.map(u => (
                    <div key={u.id} className="flex items-center gap-3 rounded-md p-2 hover:bg-muted/50">
                      <Checkbox
                        id={`edit-user-${u.id}`}
                        checked={selectedMemberIds.includes(u.id)}
                        onCheckedChange={(checked) => handleMemberSelect(u.id, !!checked)}
                      />
                      <Avatar className="h-8 w-8">
                        <AvatarFallback>{getInitials(u.firstName, u.lastName)}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1">
                        <Label htmlFor={`edit-user-${u.id}`} className="font-normal cursor-pointer">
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
          <div className="flex justify-end pt-4">
            <Button onClick={handleSaveChanges} disabled={!name || !selectedClientId || !category}>Save Changes</Button>
          </div>
        </CardContent>
      </Card>
      {isAdmin && (
        <AddClientDialog 
          open={showAddClientDialog} 
          onOpenChange={setShowAddClientDialog}
        />
      )}
    </>
  );
}
