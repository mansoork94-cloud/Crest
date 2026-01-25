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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogDescription,
} from '@/components/ui/dialog';
import { useFirestore, setDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase';
import { firebaseConfig } from '@/firebase/config';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { doc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useEffect } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { Employee } from '@/lib/types';

const convertSchema = z.object({
  email: z.string().email({ message: 'A valid email is required to create a user.' }),
  password: z.string().min(6, { message: 'Password must be at least 6 characters.' }),
  role: z.enum(['admin', 'manager', 'user']),
});

interface ConvertToUserDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    employee: Employee;
}

export default function ConvertToUserDialog({ open, onOpenChange, employee }: ConvertToUserDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();

  const form = useForm<z.infer<typeof convertSchema>>({
    resolver: zodResolver(convertSchema),
    defaultValues: {
      email: '',
      password: '',
      role: 'user',
    },
  });
  
  useEffect(() => {
    if (employee && open) {
      form.reset({
        email: employee.email || '',
        password: '',
        role: 'user',
      });
    }
  }, [employee, open, form]);

  async function onSubmit(values: z.infer<typeof convertSchema>) {
    if (!firestore) return;

    if (!values.email) {
        toast({
            variant: 'destructive',
            title: 'Email is required',
            description: 'Please provide an email for the new user account.',
        });
        return;
    }

    const appName = `convertUser-${Date.now()}`;
    const tempApp = initializeApp(firebaseConfig, appName);
    const tempAuth = getAuth(tempApp);
    
    try {
      const userCredential = await createUserWithEmailAndPassword(tempAuth, values.email, values.password);
      const newUser = userCredential.user;

      const userDocRef = doc(firestore, 'users', newUser.uid);
      const nameParts = employee.name.split(' ');
      const firstName = nameParts[0] || '';
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';
      
      const profileData = {
        id: newUser.uid,
        email: values.email,
        firstName: firstName,
        lastName: lastName,
        role: values.role,
        status: 'active',
      };
      setDocumentNonBlocking(userDocRef, profileData, { merge: false });
      
      const newEmployeeDocRef = doc(firestore, 'employees', newUser.uid);
      const newEmployeeData = {
        ...employee,
        id: newUser.uid,
        email: values.email,
      };
      setDocumentNonBlocking(newEmployeeDocRef, newEmployeeData, { merge: false });

      const oldEmployeeDocRef = doc(firestore, 'employees', employee.id);
      deleteDocumentNonBlocking(oldEmployeeDocRef);

      toast({
        title: 'Employee Converted to User',
        description: `${values.email} can now sign in.`,
      });
      onOpenChange(false);
      window.location.reload();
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
        title: 'Conversion Failed',
        description: description,
      });
    } finally {
        await deleteApp(tempApp);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Convert to User</DialogTitle>
          <DialogDescription>Create a user account for {employee.name}. This will allow them to log in.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                        <Input placeholder="user@example.com" {...field} />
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
                        <FormLabel>Set Password</FormLabel>
                        <FormControl>
                        <Input type="password" placeholder="••••••••" {...field} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="role"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Role</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                            <SelectTrigger>
                                <SelectValue placeholder="Select a role" />
                            </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                            <SelectItem value="user">User</SelectItem>
                            <SelectItem value="manager">Manager</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                            </SelectContent>
                        </Select>
                        <FormMessage />
                        </FormItem>
                    )}
                />
                <DialogFooter className="pt-4">
                    <DialogClose asChild>
                        <Button variant="outline">Cancel</Button>
                    </DialogClose>
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting ? 'Converting...' : 'Create User Account'}
                    </Button>
                </DialogFooter>
            </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
