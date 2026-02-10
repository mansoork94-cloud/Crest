'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase, useCollection, useAuth } from '@/firebase';
import { doc, collection } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { GeneralTask, TaskPriority, TaskStatus, UserProfile } from '@/lib/types';
import { useEffect, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const generalTaskSchema = z.object({
  title: z.string().min(5, { message: 'Title must be at least 5 characters.' }),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  priority: z.enum(['Low', 'Medium', 'High']),
  status: z.enum(['To-do', 'In Progress', 'Done']),
  dueDate: z.string().min(1, { message: 'Due date is required.' }),
  assignedToUid: z.string().min(1, { message: 'Please assign the task to a user.' }),
});

const priorities: TaskPriority[] = ['Low', 'Medium', 'High'];
const statuses: TaskStatus[] = ['To-do', 'In Progress', 'Done'];


export default function EditGeneralTaskPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ taskId: string }>();
  const { taskId } = params;
  const { toast } = useToast();

  const taskRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'generalTasks', taskId);
  }, [firestore, taskId]);
  const { data: task, isLoading: isTaskLoading } = useDoc<GeneralTask>(taskRef);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffAndUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager')
  ), [allUsers]);

  const form = useForm<z.infer<typeof generalTaskSchema>>({
    resolver: zodResolver(generalTaskSchema),
    defaultValues: {},
  });
  
  useLeavePrompt(form.formState.isDirty);
  
  useEffect(() => {
      if (task) {
          form.reset({
            title: task.title,
            description: task.description,
            priority: task.priority,
            status: task.status,
            dueDate: task.dueDate,
            assignedToUid: task.assignedToUid
          });
      }
  }, [task, form]);

  function onSubmit(values: z.infer<typeof generalTaskSchema>) {
    if (!firestore || !taskRef) return;

    const assignedUser = staffAndUsers.find(u => u.uid === values.assignedToUid);
    if (!assignedUser) {
        toast({ variant: 'destructive', title: 'Error', description: 'Invalid user selected.' });
        return;
    }

    const dataToUpdate = {
        ...values,
        assignedToName: assignedUser.displayName || assignedUser.email,
        updatedAt: new Date().toISOString()
    };

    updateDocumentNonBlocking(taskRef, dataToUpdate);
    
    toast({
      title: 'Task Updated',
      description: `The task has been updated.`,
    });
    form.reset({}, { keepValues: true });
    router.push(`/general-tasks`);
  }

  const isLoading = isTaskLoading || isUsersLoading;

  if (isLoading) {
      return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/general-tasks">
                    <ArrowLeft />
                    Back to General Tasks
                </Link>
            </Button>
            <Card>
            <CardHeader>
                <Skeleton className="h-7 w-48" />
                <Skeleton className="h-4 w-64 mt-2" />
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-10 w-full" />
            </CardContent>
            </Card>
        </div>
      )
  }

  if (!task) {
      return <div>Task not found</div>
  }

  return (
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/general-tasks`}>
                <ArrowLeft />
                Back to General Tasks
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Edit General Task</CardTitle>
                <CardDescription>
                    Update details for {task.title}.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                     <FormField
                        control={form.control}
                        name="title"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Title</FormLabel>
                            <FormControl>
                                <Input placeholder="e.g., Organize office supplies" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="description"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Description</FormLabel>
                            <FormControl>
                                <Textarea placeholder="Please provide details about the task..." {...field} rows={6} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <FormField
                            control={form.control}
                            name="assignedToUid"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Assign To</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={isUsersLoading}>
                                <FormControl>
                                    <SelectTrigger>
                                    <SelectValue placeholder={isUsersLoading ? "Loading users..." : "Select a user"} />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    {staffAndUsers.map(user => (
                                        <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                    ))}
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
                            <FormItem>
                                <FormLabel>Status</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                    <SelectTrigger>
                                    <SelectValue />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    {statuses.map(p => (
                                        <SelectItem key={p} value={p}>{p}</SelectItem>
                                    ))}
                                </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="priority"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Priority</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                    <SelectTrigger>
                                    <SelectValue />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    {priorities.map(p => (
                                        <SelectItem key={p} value={p}>{p}</SelectItem>
                                    ))}
                                </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="dueDate"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Due Date</FormLabel>
                                <FormControl>
                                    <Input type="date" {...field} />
                                </FormControl>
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
            </CardContent>
        </Card>
    </Form>
  );
}
