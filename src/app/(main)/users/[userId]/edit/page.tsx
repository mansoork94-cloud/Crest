'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { UserProfile } from '@/lib/types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { updateDocumentNonBlocking, useFirestore, useDoc, useMemoFirebase, useAuth } from '@/firebase';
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
import { ArrowLeft } from 'lucide-react';

const userSchema = z.object({
  firstName: z.string().min(1, 'First name is required.'),
  lastName: z.string().min(1, 'Last name is required.'),
});

export default function EditUserPage() {
  const firestore = useFirestore();
  const auth = useAuth();
  const router = useRouter();
  const params = useParams<{ userId: string }>();
  const userId = params.userId;
  const { toast } = useToast();

  const userRef = useMemoFirebase(() => {
    if (!firestore || !userId) return null;
    return doc(firestore, 'users', userId);
  }, [firestore, userId]);
  const { data: user, isLoading } = useDoc<UserProfile>(userRef);
  
  const form = useForm<z.infer<typeof userSchema>>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
    },
  });

  useEffect(() => {
    if (user) {
      form.reset({
        firstName: user.firstName || '',
        lastName: user.lastName || '',
      });
    }
  }, [user, form]);

  function onSubmit(values: z.infer<typeof userSchema>) {
    if (!firestore || !user) return;
    const userDocRef = doc(firestore, 'users', user.id);
    updateDocumentNonBlocking(userDocRef, { 
        firstName: values.firstName,
        lastName: values.lastName,
    });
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
                        <Button variant="outline" onClick={handlePasswordReset}>
                            Send Reset Email
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    </div>
  );
}
