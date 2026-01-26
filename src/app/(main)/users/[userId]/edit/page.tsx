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
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useEffect } from 'react';
import type { UserProfile, UserSystemRole } from '@/lib/types';
import { ArrowLeft } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';


const userSchema = z.object({
  firstName: z.string().min(1, 'First name is required.'),
  lastName: z.string().min(1, 'Last name is required.'),
  email: z.string().email(),
  role: z.enum(['admin', 'manager', 'staff', 'user']),
  status: z.enum(['active', 'disabled']),
});

export default function EditUserPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ userId: string }>();
  const userId = params.userId;
  const { toast } = useToast();

  const userRef = useMemoFirebase(() => {
    if (!firestore || !userId) return null;
    return doc(firestore, 'users', userId);
  }, [firestore, userId]);
  const { data: user, isLoading: isLoadingUser } = useDoc<UserProfile>(userRef);

  const form = useForm<z.infer<typeof userSchema>>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      role: 'staff',
      status: 'active',
    },
  });

  useEffect(() => {
    if (user) {
        form.reset({
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            role: user.role || 'staff',
            status: user.status,
        });
    }
  }, [user, form]);

  function onSubmit(values: z.infer<typeof userSchema>) {
    if (!firestore || !user) return;
    const userDocRef = doc(firestore, 'users', user.id);
    
    updateDocumentNonBlocking(userDocRef, values);
    
    toast({
      title: 'User Updated',
      description: 'The user details have been saved.',
    });
    router.push('/users');
  }

  if (isLoadingUser) {
    return <div><Skeleton className="h-full w-full" /></div>
  }

  if (!user) {
    return <div>User not found.</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
            <Link href="/users">
                <ArrowLeft />
                <span className="sr-only">Back to Users</span>
            </Link>
        </Button>
        <div>
            <h1 className="text-2xl font-bold font-headline">Edit User</h1>
            <p className="text-muted-foreground">Update details for {user.email}.</p>
        </div>
      </div>

      <Card>
        <CardHeader>
            <CardTitle>User Profile</CardTitle>
            <CardDescription>
                Modify the user's role and personal information.
            </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                        <Input disabled {...field} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <FormField
                        control={form.control}
                        name="role"
                        render={({ field }) => (
                            <FormItem>
                            <FormLabel>Role</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select a role" />
                                </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    <SelectItem value="admin">Admin</SelectItem>
                                    <SelectItem value="manager">Manager</SelectItem>
                                    <SelectItem value="staff">Staff</SelectItem>
                                    <SelectItem value="user">User</SelectItem>
                                </SelectContent>
                            </Select>
                            <FormMessage />
                            </FormItem>
                        )}
                    />
                     <FormField
                        control={form.control}
                        name="status"
                        render={({ field }) => (
                            <FormItem className="flex flex-col">
                                <FormLabel>Status</FormLabel>
                                <div className="flex items-center space-x-2 mt-2">
                                     <Switch
                                        id="status-switch"
                                        checked={field.value === 'active'}
                                        onCheckedChange={(checked) => field.onChange(checked ? 'active' : 'disabled')}
                                    />
                                    <Label htmlFor="status-switch" className="capitalize">
                                        {field.value}
                                    </Label>
                                </div>
                                <FormMessage />
                            </FormItem>
                        )}
                        />
                </div>
                
                <div className="flex justify-end pt-4">
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                    </Button>
                </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
