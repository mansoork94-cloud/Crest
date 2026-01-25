'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { UserProfile } from '@/lib/types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { updateDocumentNonBlocking, useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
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
import { ArrowLeft, PlusCircle, User } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import AddJobTitleDialog from '@/components/job-titles/add-job-title-dialog';

const userSchema = z.object({
  firstName: z.string().min(1, 'First name is required.'),
  lastName: z.string().min(1, 'Last name is required.'),
  staffId: z.string().optional().or(z.literal('')),
  emiratesId: z.string().optional().or(z.literal('')),
  mobileNumber: z.string().min(10, { message: 'Mobile number must be at least 10 digits.' }).optional().or(z.literal('')),
  email: z.string().email({ message: 'Please enter a valid email address.' }),
  jobTitle: z.string().min(1, { message: 'Job title is required.' }),
  dateOfBirth: z.string().optional().or(z.literal('')),
  photoUrl: z.string().optional(),
  joiningType: z.enum(['Permanent', 'Temporary']).optional().or(z.literal('')),
});


export default function EditUserPage() {
  const firestore = useFirestore();
  const auth = useAuth();
  const router = useRouter();
  const params = useParams<{ userId: string }>();
  const userId = params.userId;
  const { toast } = useToast();
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showAddJobTitleDialog, setShowAddJobTitleDialog] = useState(false);


  const userRef = useMemoFirebase(() => {
    if (!firestore || !userId) return null;
    return doc(firestore, 'users', userId);
  }, [firestore, userId]);
  const { data: user, isLoading } = useDoc<UserProfile>(userRef);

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
      joiningType: '',
    },
  });

  useEffect(() => {
    if (user) {
      form.reset({
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        staffId: user.staffId || '',
        emiratesId: user.emiratesId || '',
        mobileNumber: user.mobileNumber || '',
        email: user.email || '',
        jobTitle: user.jobTitle || '',
        dateOfBirth: user.dateOfBirth || '',
        photoUrl: user.photoUrl || '',
        joiningType: user.joiningType || '',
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
        joiningType: values.joiningType ? (values.joiningType as 'Permanent' | 'Temporary') : undefined,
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

                        <div className="grid grid-cols-2 gap-4">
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
                                name="emiratesId"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Emirates ID</FormLabel>
                                    <FormControl>
                                    <Input placeholder="784-XXXX-XXXXXXX-X" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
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
                        </div>
                        
                        <div className="flex justify-end pt-4">
                            <Button type="submit">Save Changes</Button>
                        </div>
                    </form>
                    </Form>
                </CardContent>
            </Card>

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
    <AddJobTitleDialog open={showAddJobTitleDialog} onOpenChange={setShowAddJobTitleDialog} />
    </>
  );
}
