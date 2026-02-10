'use client';

import { useForm, useFieldArray } from 'react-hook-form';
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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, InspectionStatus, SiteDetail, InspectionItemStatus } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useMemo } from 'react';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';

const inspectionCategories = {
  'Cameras': [
    'Check camera is online',
    'Check camera view/focus',
    'Clean camera lens and housing',
    'Check for physical damage or corrosion',
    'Check camera wiring and connections',
    'The camera lens is clear and clean',
    'The number of cameras matches the number approved',
    'Field of view of the cameras are adjusted correctly',
    'There is no obstacle to the cameras’ field of view',
  ],
  'Storage And Accessibility': [
    'The recording status is up and running',
    'Check hard disk status',
    'Check time and date settings',
    'Check for physical damage',
    'Clean NVR/DVR unit',
  ],
  'System & Software': [
    'Check remote viewing access',
    'Check for software/firmware updates',
    'Backup system configuration',
  ],
};

const inspectionItemSchema = z.object({
  id: z.string(),
  category: z.string(),
  item: z.string(),
  status: z.enum(['OK', 'Needs Repair', 'Needs Replacement', 'N/A']),
  comment: z.string().optional(),
});

const inspectionSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  siteId: z.string().min(1, 'Please select a site.'),
  date: z.string().min(1, 'Date is required.'),
  inspectorUid: z.string().min(1, 'Please select an inspector.'),
  status: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled']),
  summary: z.string().optional(),
  items: z.array(inspectionItemSchema),
});

const statuses: InspectionStatus[] = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
const itemStatuses: InspectionItemStatus[] = ['OK', 'Needs Repair', 'Needs Replacement', 'N/A'];

export default function NewInspectionPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();

  const sitesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
  const { data: sites, isLoading: areSitesLoading } = useCollection<SiteDetail>(sitesCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager')
  ), [allUsers]);

  const form = useForm<z.infer<typeof inspectionSchema>>({
    resolver: zodResolver(inspectionSchema),
    defaultValues: {
      title: '',
      siteId: '',
      date: new Date().toISOString().split('T')[0],
      inspectorUid: '',
      status: 'Scheduled',
      summary: '',
      items: Object.entries(inspectionCategories).flatMap(([category, items]) =>
        items.map(item => ({
          id: `item-${category.replace(/\s/g, '-')}-${item.replace(/\s/g, '-')}`,
          category,
          item,
          status: 'N/A' as const,
          comment: '',
        }))
      ),
    },
  });

  const { fields } = useFieldArray({
    control: form.control,
    name: 'items',
  });

  useLeavePrompt(form.formState.isDirty);

  const groupedItems = useMemo(() => {
    return fields.reduce((acc, field, index) => {
      const category = field.category;
      if (!acc[category]) {
        acc[category] = [];
      }
      acc[category].push({ ...field, originalIndex: index });
      return acc;
    }, {} as Record<string, (typeof fields[0] & { originalIndex: number })[]>);
  }, [fields]);

  function onSubmit(values: z.infer<typeof inspectionSchema>) {
    if (!firestore || !profile) {
      toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in to create an inspection.' });
      return;
    }
    
    const selectedSite = sites?.find(s => s.id === values.siteId);
    if (!selectedSite) {
        toast({ variant: 'destructive', title: 'Error', description: 'Invalid site selected.' });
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
      siteName: selectedSite.name,
      inspectorName: inspector.displayName || inspector.email,
      createdAt: now,
      updatedAt: now,
    };
    
    addDocumentNonBlocking(inspectionsCollectionRef, newInspectionData);
    
    toast({
      title: 'Inspection Created',
      description: 'A new inspection has been successfully created.',
    });
    form.reset({}, { keepValues: true });
    router.push('/inspection');
  }

  const isLoading = isAuthLoading || isUsersLoading || areSitesLoading;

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
                        <CardTitle className="font-headline text-2xl">New Inspection</CardTitle>
                        <CardDescription>
                            Fill out the form to create a new inspection.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-4">
                        <FormField
                            control={form.control}
                            name="title"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Title</FormLabel>
                                <FormControl>
                                    <Input placeholder="e.g., Quarterly Site Check" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                             <FormField
                                control={form.control}
                                name="siteId"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Site</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value} disabled={areSitesLoading}>
                                    <FormControl>
                                        <SelectTrigger>
                                        <SelectValue placeholder={areSitesLoading ? "Loading sites..." : "Select a site"} />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {sites?.map(site => (
                                            <SelectItem key={site.id} value={site.id}>{site.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="inspectorUid"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Inspector</FormLabel>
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
                </Card>

                 {Object.entries(groupedItems).map(([category, items]) => (
                    <Card key={category}>
                        <CardHeader>
                            <CardTitle>{category}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table>
                            <TableBody>
                                {items.map((field) => (
                                <TableRow key={field.id}>
                                    <TableCell className="font-medium w-1/3">{field.item}</TableCell>
                                    <TableCell>
                                    <FormField
                                        control={form.control}
                                        name={`items.${field.originalIndex}.status`}
                                        render={({ field: selectField }) => (
                                            <Select onValueChange={selectField.onChange} defaultValue={selectField.value}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    {itemStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        )}
                                        />
                                    </TableCell>
                                    <TableCell>
                                    <FormField
                                        control={form.control}
                                        name={`items.${field.originalIndex}.comment`}
                                        render={({ field: inputField }) => (
                                            <Input {...inputField} placeholder="Add a comment..."/>
                                        )}
                                    />
                                    </TableCell>
                                </TableRow>
                                ))}
                            </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                ))}
                <Card>
                    <CardHeader>
                        <CardTitle>Summary</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <FormField
                            control={form.control}
                            name="summary"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Overall Summary & Recommendations</FormLabel>
                                <FormControl>
                                    <Textarea {...field} rows={5} placeholder="Provide a summary of the inspection and any recommendations..." />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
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
