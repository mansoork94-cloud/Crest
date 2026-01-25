'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { UserProfile, Project, UserRole } from '@/lib/types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { updateDocumentNonBlocking, useFirestore, useDoc, useMemoFirebase, useAuth, useUser } from '@/firebase';
import { doc } from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useParams, useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { ArrowLeft, User } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useProjects } from '@/context/projects-context';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';

const userSchema = z.object({
  firstName: z.string().min(1, 'First name is required.'),
  lastName: z.string().min(1, 'Last name is required.'),
  email: z.string().email({ message: 'Please enter a valid email address.' }),
  photoUrl: z.string().optional(),
});


export default function EditUserPage() {
  const firestore = useFirestore();
  const auth = useAuth();
  const router = useRouter();
  const params = useParams<{ userId: string }>();
  const userId = params.userId;
  const { toast } = useToast();
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const { user: authUser } = useUser();
  const { projects, isLoading: isLoadingProjects, updateProject } = useProjects();
  
  const loggedInUserProfileRef = useMemoFirebase(() => {
    if (!firestore || !authUser) return null;
    return doc(firestore, 'users', authUser.uid);
  }, [firestore, authUser]);
  const { data: loggedInUserProfile, isLoading: isAuthUserLoading } = useDoc<UserProfile>(loggedInUserProfileRef);
  const isAdmin = loggedInUserProfile?.role === 'admin';


  const userRef = useMemoFirebase(() => {
    if (!firestore || !userId) return null;
    return doc(firestore, 'users', userId);
  }, [firestore, userId]);
  const { data: user, isLoading: isUserLoading } = useDoc<UserProfile>(userRef);
  
  const form = useForm<z.infer<typeof userSchema>>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      photoUrl: '',
    },
  });

  useEffect(() => {
    if (user) {
      form.reset({
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        email: user.email || '',
        photoUrl: user.photoUrl || '',
      });
      setImagePreview(user.photoUrl || null);
    }
  }, [user, form]);

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        setImagePreview(dataUrl);
        form.setValue('photoUrl', dataUrl);
      };
      reader.readAsDataURL(file);
    }
  };

  function onSubmit(values: z.infer<typeof userSchema>) {
    if (!firestore || !user) return;
    const userDocRef = doc(firestore, 'users', user.id);
    const dataToUpdate = {
        ...values,
    }
    updateDocumentNonBlocking(userDocRef, dataToUpdate);
    toast({
        title: 'User Updated',
        description: 'The user details have been saved.'
    });
    router.push('/users');
  }

  const handlePasswordReset = () => {
    if (!auth || !user?.email) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not send password reset email. User email not found.',
      });
      return;
    }

    sendPasswordResetEmail(auth, user.email)
      .then(() => {
        toast({
          title: 'Password Reset Email Sent',
          description: `An email has been sent to ${user.email} with instructions to reset the password.`,
        });
      })
      .catch((error) => {
        toast({
          variant: 'destructive',
          title: 'Error Sending Email',
          description: error.message || 'An unknown error occurred.',
        });
      });
  };

  const handleProjectAssignmentChange = (project: Project, isAssigned: boolean) => {
    if (!user) return;
    const updatedMembers = { ...project.members };

    if (isAssigned) {
        updatedMembers[user.id] = 'viewer'; // Default role
    } else {
        // Prevent removing the last owner
        if (updatedMembers[user.id] === 'owner' && Object.values(updatedMembers).filter(r => r === 'owner').length === 1) {
            toast({
                variant: 'destructive',
                title: 'Action Denied',
                description: 'Cannot remove the only owner of a project.',
            });
            return; // block the change
        }
        delete updatedMembers[user.id];
    }
    updateProject({ ...project, members: updatedMembers });
    toast({
        title: 'Project Assignment Updated',
        description: `${user.firstName} is ${isAssigned ? 'now a member of' : 'no longer a member of'} ${project.name}.`
    });
  };

  const handleRoleChange = (project: Project, newRole: UserRole) => {
      if (!user) return;
      const currentRole = project.members[user.id];
      if (currentRole === 'owner' && newRole !== 'owner') {
          const owners = Object.values(project.members).filter(r => r === 'owner').length;
          if (owners <= 1) {
              toast({
                  variant: 'destructive',
                  title: 'Action Denied',
                  description: 'The project must have at least one owner.',
              });
              return; // block the change
          }
      }
      const updatedMembers = { ...project.members, [user.id]: newRole };
      updateProject({ ...project, members: updatedMembers });
      toast({
          title: 'Role Updated',
          description: `${user.firstName}'s role in ${project.name} is now ${newRole}.`
      });
  };

  const isLoading = isUserLoading || isAuthUserLoading || isLoadingProjects;

  if (isLoading) {
      return <div><Skeleton className="h-full w-full"/></div>
  }

  if (!user) {
      return <div>User not found.</div>
  }

  return (
    <>
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/users">
                <ArrowLeft />
                Back to Users
            </Link>
        </Button>
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="font-headline text-2xl">Edit User</CardTitle>
                    <CardDescription>
                        Update the details for {user.email}.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                        <div className="flex flex-col items-center gap-4">
                            <Avatar className="w-24 h-24">
                                <AvatarImage src={imagePreview || user.photoUrl || undefined} />
                                <AvatarFallback className="text-3xl">
                                    <User />
                                </AvatarFallback>
                            </Avatar>
                            <Input id="picture-edit" type="file" accept="image/*" onChange={handleImageChange} className="w-auto" />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="firstName"
                                render={({ field }) => (
                                    <FormItem>
                                    <FormLabel>First Name</FormLabel>
                                    <FormControl>
                                        <Input placeholder="John" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="lastName"
                                render={({ field }) => (
                                    <FormItem>
                                    <FormLabel>Last Name</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Doe" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>
                        
                        <FormField
                            control={form.control}
                            name="email"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Email</FormLabel>
                                <FormControl>
                                <Input placeholder="john.doe@example.com" {...field} disabled />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        
                        <div className="flex justify-end pt-4">
                            <Button type="submit">Save Changes</Button>
                        </div>
                    </form>
                    </Form>
                </CardContent>
            </Card>

            {isAdmin && (
                <Card>
                    <CardHeader>
                        <CardTitle>Project Assignments</CardTitle>
                        <CardDescription>Assign or unassign this user from projects.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ScrollArea className="h-72 rounded-md border">
                            <div className="p-4 space-y-4">
                                {projects.length > 0 ? projects.map((project) => {
                                    const isMember = project.members[user.id] != null;
                                    return (
                                        <div key={project.id} className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <Checkbox
                                                    id={`project-${project.id}`}
                                                    checked={isMember}
                                                    onCheckedChange={(checked) => handleProjectAssignmentChange(project, !!checked)}
                                                />
                                                <Label htmlFor={`project-${project.id}`} className="font-medium cursor-pointer">
                                                    {project.name}
                                                </Label>
                                            </div>
                                            {isMember && (
                                                <Select
                                                    value={project.members[user.id]}
                                                    onValueChange={(role: UserRole) => handleRoleChange(project, role)}
                                                >
                                                    <SelectTrigger className="w-[120px]">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="viewer">Viewer</SelectItem>
                                                        <SelectItem value="editor">Editor</SelectItem>
                                                        <SelectItem value="owner">Owner</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            )}
                                        </div>
                                    )
                                }) : (
                                    <div className="text-center text-muted-foreground py-4">
                                        No projects available.
                                    </div>
                                )}
                            </div>
                        </ScrollArea>
                    </CardContent>
                </Card>
            )}

            <Card>
                <CardHeader>
                    <CardTitle>Security</CardTitle>
                    <CardDescription>Manage user account security settings.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-muted-foreground">Send a password reset email to the user.</p>
                        <Button variant="outline" onClick={handlePasswordReset} disabled={user.email?.includes('anon-')}>
                            Send Reset Email
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    </div>
    </>
  );
}
