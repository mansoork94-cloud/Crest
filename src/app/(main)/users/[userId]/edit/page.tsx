'use client';

import { useEffect, useState, ChangeEvent, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, updateDoc, collection } from 'firebase/firestore';
import type { UserProfile, UserRole, UserStatus, UserGender, UserJobType, UserJobTitle, Client, Project, ProjectMember } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useProjects } from '@/context/projects-context';
import { MultiSelect } from '@/components/ui/multi-select';

const roles: UserRole[] = ['admin', 'manager', 'staff', 'user', 'client'];
const statuses: UserStatus[] = ['active', 'disabled'];
const genders: UserGender[] = ['Male', 'Female', 'Other', 'Prefer not to say'];
const jobTypes: UserJobType[] = ['Full-time', 'Part-time', 'Contract'];
const jobTitles: UserJobTitle[] = ['Project Manager', 'Engineer', 'Designer', 'Technician', 'Accountant', 'Supervisor'];

export default function EditUserPage() {
  const { profile: currentUserProfile, isLoading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ userId: string }>();
  const userId = params.userId;
  const { toast } = useToast();

  const { projects, isLoading: isProjectsLoading, updateProject } = useProjects();
  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !userId) return null;
    return doc(firestore, 'users', userId);
  }, [firestore, userId]);
  const { data: userToEdit, isLoading: isUserLoading } = useDoc<UserProfile>(userDocRef);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [staffId, setStaffId] = useState('');
  const [emiratesId, setEmiratesId] = useState('');
  const [jobTitle, setJobTitle] = useState<UserJobTitle | ''>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<UserGender | ''>('');
  const [jobType, setJobType] = useState<UserJobType | ''>('');
  const [joinDate, setJoinDate] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [status, setStatus] = useState<UserStatus>('active');
  const [clientId, setClientId] = useState('');
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [accessProject, setAccessProject] = useState(false);

  useEffect(() => {
    if (userToEdit) {
      setFirstName(userToEdit.firstName || '');
      setLastName(userToEdit.lastName || '');
      setPhotoURL(userToEdit.photoURL || '');
      setPhoneNumber(userToEdit.phoneNumber || '');
      setStaffId(userToEdit.staffId || '');
      setEmiratesId(userToEdit.emiratesId || '');
      setJobTitle(userToEdit.jobTitle || '');
      setDateOfBirth(userToEdit.dateOfBirth || '');
      setGender(userToEdit.gender || '');
      setJobType(userToEdit.jobType || '');
      setJoinDate(userToEdit.joinDate || '');
      setRole(userToEdit.role);
      setStatus(userToEdit.status);
      setClientId(userToEdit.clientId || '');
      setProjectIds(userToEdit.projectIds || []);
    }
  }, [userToEdit]);

  useEffect(() => {
    if (userToEdit && projects.length > 0 && userToEdit.role === 'client' && userToEdit.projectIds && userToEdit.projectIds.length > 0) {
      const hasAccess = userToEdit.projectIds.some(pId => {
        const project = projects.find(p => p.id === pId);
        return project?.members.some(m => m.uid === userToEdit.uid);
      });
      setAccessProject(hasAccess);
    } else {
      setAccessProject(false);
    }
  }, [userToEdit, projects]);
  
  useEffect(() => {
    if (!isAuthLoading && currentUserProfile?.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [currentUserProfile, isAuthLoading, router]);
  
  const availableProjects = useMemo(() => {
    if (!clientId) return [];
    return projects.filter(p => p.clientId === clientId);
  }, [projects, clientId]);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 250 * 1024) { // 250KB limit
        toast({
          variant: 'destructive',
          title: 'Image too large',
          description: 'Please upload an image smaller than 250KB.',
        });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setPhotoURL(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };
  
  const handleRoleChange = (value: UserRole) => {
    setRole(value);
    if (value !== 'client') {
        setClientId('');
        setProjectIds([]);
    }
  };

  const handleClientChange = (value: string) => {
      setClientId(value);
      setProjectIds([]); // Reset project selection when client changes
  };

  const handleSaveChanges = async () => {
    if (!userDocRef || !userToEdit) return;
    setIsSaving(true);
    try {
      const displayName = `${firstName} ${lastName}`.trim();
      const dataToUpdate = {
        firstName,
        lastName,
        displayName,
        photoURL,
        phoneNumber,
        staffId,
        emiratesId,
        jobTitle: jobTitle || null,
        dateOfBirth,
        gender: gender || null,
        jobType: jobType || null,
        joinDate,
        role,
        status,
        clientId: role === 'client' ? clientId : '',
        projectIds: role === 'client' && clientId ? projectIds : [],
      };
      await updateDoc(userDocRef, dataToUpdate);

      const oldProjectIds = userToEdit.projectIds || [];
      // If role is client and access is granted, new projects are the selected ones. Otherwise, it's an empty array.
      const targetProjectIds = (role === 'client' && accessProject) ? projectIds : [];

      const projectsToAdd = targetProjectIds.filter(id => !oldProjectIds.includes(id));
      const projectsToRemove = oldProjectIds.filter(id => !targetProjectIds.includes(id));
      
      // Add user to new projects
      for (const projectId of projectsToAdd) {
        const projectToUpdate = projects.find(p => p.id === projectId);
        if (projectToUpdate && !projectToUpdate.members.some(m => m.uid === userToEdit.uid)) {
          const newMember: ProjectMember = { uid: userToEdit.uid, email: userToEdit.email, displayName: displayName, role: 'viewer' };
          updateProject({ ...projectToUpdate, members: [...projectToUpdate.members, newMember] });
        }
      }

      // Remove user from old projects
      for (const projectId of projectsToRemove) {
        const projectToUpdate = projects.find(p => p.id === projectId);
        const memberInfo = projectToUpdate?.members.find(m => m.uid === userToEdit.uid);
        if (projectToUpdate && memberInfo && memberInfo.role === 'viewer') {
          const updatedMembers = projectToUpdate.members.filter(m => m.uid !== userToEdit.uid);
          updateProject({ ...projectToUpdate, members: updatedMembers });
        }
      }

      toast({
        title: 'User Updated',
        description: 'The user details have been successfully saved.',
      });
      router.push('/users');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: error.message,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const isLoading = isAuthLoading || isUserLoading || isClientsLoading || isProjectsLoading;

  if (isLoading || currentUserProfile?.role !== 'admin') {
    return (
        <div>
            <Skeleton className="h-8 w-36 mb-6" />
            <Card>
            <CardHeader>
                <Skeleton className="h-7 w-48" />
                <Skeleton className="h-4 w-64 mt-2" />
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
                <Skeleton className="h-24 w-24 rounded-full mx-auto" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
            </CardContent>
            </Card>
        </div>
    );
  }

  if (!userToEdit) {
    return <div>User not found.</div>;
  }

  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/users">
                <ArrowLeft />
                Back to Users
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Edit User</CardTitle>
                <CardDescription>
                    Update details for {userToEdit.email}.
                </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
                 <div className="flex flex-col items-center gap-4 mb-6">
                    <Avatar className="h-24 w-24">
                        <AvatarImage src={photoURL || undefined} alt={userToEdit.displayName || ''} />
                        <AvatarFallback>{firstName?.charAt(0) || userToEdit.email.charAt(0)}</AvatarFallback>
                    </Avatar>
                    <Button variant="outline" type="button" onClick={() => document.getElementById('photo-upload')?.click()}>
                        Upload Photo
                    </Button>
                    <input 
                        id="photo-upload"
                        type="file"
                        accept="image/png, image/jpeg, image/gif"
                        className="hidden"
                        onChange={handlePhotoUpload}
                    />
                    <p className="text-xs text-muted-foreground">Max file size: 250KB</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="grid gap-2">
                        <Label htmlFor="firstName">First name</Label>
                        <Input 
                            id="firstName" 
                            value={firstName} 
                            onChange={(e) => setFirstName(e.target.value)}
                        />
                    </div>
                     <div className="grid gap-2">
                        <Label htmlFor="lastName">Last name</Label>
                        <Input 
                            id="lastName" 
                            value={lastName} 
                            onChange={(e) => setLastName(e.target.value)}
                        />
                    </div>
                     <div className="grid gap-2">
                        <Label htmlFor="dateOfBirth">Date of Birth</Label>
                        <Input 
                            id="dateOfBirth" 
                            type="date"
                            value={dateOfBirth} 
                            onChange={(e) => setDateOfBirth(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="gender">Gender</Label>
                        <Select value={gender || ''} onValueChange={(value: UserGender) => setGender(value)}>
                            <SelectTrigger id="gender">
                                <SelectValue placeholder="Select a gender" />
                            </SelectTrigger>
                            <SelectContent>
                                {genders.map(g => (
                                    <SelectItem key={g} value={g} className="capitalize">{g}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="grid gap-2">
                        <Label htmlFor="jobTitle">Job Title</Label>
                        <Select value={jobTitle || ''} onValueChange={(value: UserJobTitle) => setJobTitle(value)}>
                            <SelectTrigger id="jobTitle">
                                <SelectValue placeholder="Select a job title" />
                            </SelectTrigger>
                            <SelectContent>
                                {jobTitles.map(jt => (
                                    <SelectItem key={jt} value={jt} className="capitalize">{jt}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="jobType">Job Type</Label>
                        <Select value={jobType || ''} onValueChange={(value: UserJobType) => setJobType(value)}>
                            <SelectTrigger id="jobType">
                                <SelectValue placeholder="Select a job type" />
                            </SelectTrigger>
                            <SelectContent>
                                {jobTypes.map(jt => (
                                    <SelectItem key={jt} value={jt} className="capitalize">{jt}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="joinDate">Join Date</Label>
                        <Input 
                            id="joinDate" 
                            type="date"
                            value={joinDate} 
                            onChange={(e) => setJoinDate(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="phoneNumber">Phone Number</Label>
                        <Input 
                            id="phoneNumber" 
                            type="tel"
                            value={phoneNumber} 
                            onChange={(e) => setPhoneNumber(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="staffId">Staff ID</Label>
                        <Input 
                            id="staffId" 
                            value={staffId} 
                            onChange={(e) => setStaffId(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="emiratesId">Emirates ID</Label>
                        <Input 
                            id="emiratesId" 
                            value={emiratesId} 
                            onChange={(e) => setEmiratesId(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="role">Role</Label>
                        <Select value={role} onValueChange={(value: UserRole) => handleRoleChange(value)}>
                            <SelectTrigger id="role">
                                <SelectValue placeholder="Select a role" />
                            </SelectTrigger>
                            <SelectContent>
                                {roles.map(r => (
                                    <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    
                    {role === 'client' && (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="client">Client</Label>
                                <Select value={clientId} onValueChange={handleClientChange} disabled={isClientsLoading}>
                                    <SelectTrigger id="client">
                                        <SelectValue placeholder="Select a client" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {clients?.map(c => (
                                            <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            
                            {clientId && (
                                <div className="grid gap-2 md:col-span-2">
                                    <Label htmlFor="project">Projects</Label>
                                    <MultiSelect
                                        options={availableProjects.map(p => ({ label: p.name, value: p.id }))}
                                        selected={projectIds}
                                        onChange={setProjectIds}
                                        placeholder={availableProjects.length > 0 ? "Select projects..." : "No projects for this client"}
                                        className="w-full"
                                        disabled={availableProjects.length === 0}
                                    />
                                </div>
                            )}

                            {projectIds.length > 0 && (
                                <div className="flex items-center space-x-2 pt-2 md:col-span-2">
                                    <Switch
                                        id="access-project"
                                        checked={accessProject}
                                        onCheckedChange={setAccessProject}
                                    />
                                    <Label htmlFor="access-project">Allow user to view selected project(s)</Label>
                                </div>
                            )}
                        </>
                    )}

                    <div className="grid gap-2">
                        <Label>Status</Label>
                        <div className="flex items-center space-x-2 pt-2">
                            <Switch
                                id="status-switch"
                                checked={status === 'active'}
                                onCheckedChange={(checked) => setStatus(checked ? 'active' : 'disabled')}
                            />
                            <Label htmlFor="status-switch" className="capitalize">
                                {status}
                            </Label>
                        </div>
                    </div>
                </div>
            </CardContent>
            <CardFooter>
                 <Button onClick={handleSaveChanges} disabled={isSaving}>
                    {isSaving ? 'Saving...' : 'Save Changes'}
                </Button>
            </CardFooter>
        </Card>
    </div>
  );
}
