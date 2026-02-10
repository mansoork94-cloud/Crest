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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, InspectionStatus, SiteDetail, AMCType, AMC } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMemo, useState } from 'react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';


const inspectionSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  date: z.string().min(1, 'Date is required.'),
  inspectorUid: z.string().min(1, 'Please select an inspector.'),
  status: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled']),
  inspectionType: z.enum(['ADMCC', 'non ADMCC']).optional(),
});

const statuses: InspectionStatus[] = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
const inspectionTypes: AMCType[] = ['ADMCC', 'non ADMCC'];

export default function NewInspectionPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  
  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager')
  ), [allUsers]);

  const form = useForm<z.infer<typeof inspectionSchema>>({
    resolver: zodResolver(inspectionSchema),
    defaultValues: {
      title: '',
      date: new Date().toISOString().split('T')[0],
      inspectorUid: '',
      status: 'Scheduled',
      inspectionType: undefined,
    },
  });

  function onSubmit(values: z.infer<typeof inspectionSchema>) {
    if (!firestore || !profile) {
      toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in to create an inspection.' });
      return;
    }
    
    const inspector = staffUsers.find(u => u.uid === values.inspectorUid);
     if (!inspector) {
        toast({ variant: 'destructive', title: 'Error', description: 'Invalid inspector selected.' });
        return;
    }

    const inspectionsCollectionRef = collection(firestore, 'inspections');
    const now = new Date().toISOString();
    
    const newInspectionData = {
      ...values,
      items: [],
      siteId: values.title, // Using title as siteId for simplicity
      siteName: values.title,
      inspectorName: inspector.displayName || inspector.email,
      createdAt: now,
      updatedAt: now,
      summary: '',
    };
    
    addDocumentNonBlocking(inspectionsCollectionRef, newInspectionData);
    
    toast({
      title: 'Inspection Created',
      description: 'A new inspection has been successfully created.',
    });
    router.push('/inspection');
  }

  const isLoading = isAuthLoading || isUsersLoading;

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

  return (
    <>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/inspection">
                <ArrowLeft />
                Back to Inspections
            </Link>
        </Button>
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                    <CardHeader>
                        <div className="flex justify-between items-center">
                            <div>
                                <CardTitle className="font-headline text-2xl">New Inspection</CardTitle>
                                <CardDescription>
                                    Fill out the form to create a new inspection.
                                </CardDescription>
                            </div>
                             <FormField
                                control={form.control}
                                name="inspectionType"
                                render={({ field }) => (
                                <FormItem>
                                    <FormControl>
                                        <RadioGroup
                                            onValueChange={field.onChange}
                                            value={field.value}
                                            className="flex items-center space-x-4"
                                        >
                                            {inspectionTypes.map((type) => (
                                                <FormItem key={type} className="flex items-center space-x-2 space-y-0">
                                                    <FormControl>
                                                        <RadioGroupItem value={type} />
                                                    </FormControl>
                                                    <FormLabel className="font-normal">
                                                        {type}
                                                    </FormLabel>
                                                </FormItem>
                                            ))}
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-4">
                       <FormField
                            control={form.control}
                            name="title"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Inspection Site</FormLabel>
                                <FormControl>
                                    <Input placeholder="e.g., Quarterly Site Check or Contract Name" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <FormField
                                control={form.control}
                                name="inspectorUid"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Site attended by</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value} disabled={isUsersLoading}>
                                    <FormControl>
                                        <SelectTrigger>
                                        <SelectValue placeholder={isUsersLoading ? "Loading users..." : "Select an inspector"} />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {staffUsers.map(user => (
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
                                name="date"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Date</FormLabel>
                                    <FormControl>
                                        <Input type="date" {...field} />
                                    </FormControl>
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
                                        {statuses.map(s => (
                                            <SelectItem key={s} value={s}>{s}</SelectItem>
                                        ))}
                                    </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                    </CardContent>
                    <CardFooter className="justify-end">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Saving...' : 'Save Inspection'}
                        </Button>
                    </CardFooter>
                </Card>
            </form>
        </Form>
    </>
  );
}
