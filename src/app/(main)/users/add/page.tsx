'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, setDocumentNonBlocking, useCollection, useMemoFirebase } from '@/firebase';
import { firebaseConfig } from '@/firebase/config';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { collection, doc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlusCircle, User, ArrowLeft } from 'lucide-react';
import AddJobTitleDialog from '@/components/job-titles/add-job-title-dialog';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import type { UserProfile } from '@/lib/types';


const userSchema = z.object({
  firstName: z.string().min(1, 'First name is required.'),
  lastName: z.string().min(1, 'Last name is required.'),
  email: z.string().email({ message: 'Please enter a valid email address.' }),
  password: z.string().min(6, { message: 'Password must be at least 6 characters.' }),
  role: z.enum(['admin', 'member']),
  staffId: z.string().optional().or(z.literal('')),
  emiratesId: z.string().optional().or(z.literal('')),
  mobileNumber: z.string().optional().or(z.literal('')),
  jobTitle: z.string().optional().or(z.literal('')),
  dateOfBirth: z.string().optional().or(z.literal('')),
  photoUrl: z.string().optional(),
  joiningType: z.enum(['Permanent', 'Temporary']).optional().or(z.literal('')),
  joiningDate: z.string().optional().or(z.literal('')),
});


export default function AddUserPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showAddJobTitleDialog, setShowAddJobTitleDialog] = useState(false);

  const jobTitlesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'jobTitles');
  }, [firestore]);
  const { data: jobTitles, isLoading: isLoadingJobTitles } = useCollection<{name: string}>(jobTitlesCollection);

  const form = useForm<z.infer<typeof userSchema>>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      staffId: '',
      emiratesId: '',
      mobileNumber: '',
      email: '',
      jobTitle: '',
      dateOfBirth: '',
      photoUrl: '',
      password: '',
      role: 'member',
      joiningType: '',
      joiningDate: '',
    },
  });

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

  async function onSubmit(values: z.infer<typeof userSchema>) {
    if (!firestore) return;

    const appName = `addUser-${Date.now()}`;
    const tempApp = initializeApp(firebaseConfig, appName);
    const tempAuth = getAuth(tempApp);
    
    try {
      const userCredential = await createUserWithEmailAndPassword(tempAuth, values.email, values.password);
      const newUser = userCredential.user;

      const userDocRef = doc(firestore, 'users', newUser.uid);
      
      const profileData: UserProfile = {
        id: newUser.uid,
        email: values.email,
        firstName: values.firstName,
        lastName: values.lastName,
        role: values.role,
        status: 'active',
        staffId: values.staffId,
        emiratesId: values.emiratesId,
        mobileNumber: values.mobileNumber,
        jobTitle: values.jobTitle,
        dateOfBirth: values.dateOfBirth,
        photoUrl: values.photoUrl,
        joiningType: values.joiningType ? (values.joiningType as 'Permanent' | 'Temporary') : undefined,
        joiningDate: values.joiningDate,
      };
      setDocumentNonBlocking(userDocRef, profileData, { merge: false });

      toast({
        title: 'User Created',
        description: `${values.email} has been created and can now sign in.`,
      });
      router.push('/users');
    } catch (error: any) {
      let description = 'An unexpected error occurred.';
      if (error.code === 'auth/email-already-in-use') {
          description = 'This email is already in use by another account.';
      } else if (error.code === 'auth/invalid-email') {
          description = 'The email address is not valid.';
      } else if (error.code === 'auth/weak-password') {
          description = 'The password is not strong enough.';
      }
      toast({
        variant: 'destructive',
        title: 'User Creation Failed',
        description: description,
      });
    } finally {
        await deleteApp(tempApp);
    }
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/users">
            <ArrowLeft />
            Back to Users
        </Link>
      </Button>
      <Card>
        <CardHeader>
            <CardTitle className="font-headline text-2xl">Add New User</CardTitle>
            <CardDescription>Create a new user profile.</CardDescription>
        </CardHeader>
        <CardContent>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                    <div className="flex flex-col items-center gap-4">
                        <Avatar className="w-24 h-24">
                            <AvatarImage src={imagePreview ?? undefined} />
                            <AvatarFallback className="text-3xl">
                                <User />
                            </AvatarFallback>
                        </Avatar>
                        <Input id="picture" type="file" accept="image/*" onChange={handleImageChange} className="w-auto" />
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
                    <div className="grid grid-cols-3 gap-4">
                        <FormField
                            control={form.control}
                            name="joiningType"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>Joining Type</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select joining type" />
                                    </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                    <SelectItem value="Permanent">Permanent</SelectItem>
                                    <SelectItem value="Temporary">Temporary</SelectItem>
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="staffId"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Staff ID</FormLabel>
                                <FormControl>
                                <Input placeholder="e.g. 12345" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="joiningDate"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Joining Date</FormLabel>
                                <FormControl>
                                <Input type="date" {...field} />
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
                            <Input placeholder="john.doe@example.com" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="password"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Password</FormLabel>
                            <FormControl>
                            <Input type="password" placeholder="••••••••" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <div className="grid grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="mobileNumber"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Mobile Number</FormLabel>
                                <FormControl>
                                <Input placeholder="123-456-7890" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="dateOfBirth"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Date of Birth</FormLabel>
                                <FormControl>
                                <Input type="date" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="jobTitle"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Job Title</FormLabel>
                                    <div className="flex items-center gap-2">
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select a job title" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {isLoadingJobTitles ? (
                                                <SelectItem value="loading" disabled>Loading...</SelectItem>
                                                ) : (
                                                jobTitles?.map(jt => (
                                                    <SelectItem key={jt.id} value={jt.name}>{jt.name}</SelectItem>
                                                ))
                                                )}
                                            </SelectContent>
                                        </Select>
                                        <Button variant="outline" size="icon" type="button" onClick={() => setShowAddJobTitleDialog(true)}>
                                            <PlusCircle className="h-4 w-4" />
                                        </Button>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="role"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>User Type</FormLabel>
                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                    <FormControl>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select a role" />
                                    </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                    <SelectItem value="member">Member</SelectItem>
                                    <SelectItem value="admin">Admin</SelectItem>
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Creating...' : 'Create User'}
                        </Button>
                    </div>
                </form>
            </Form>
        </CardContent>
      </Card>
      <AddJobTitleDialog open={showAddJobTitleDialog} onOpenChange={setShowAddJobTitleDialog} />
    </>
  );
}
