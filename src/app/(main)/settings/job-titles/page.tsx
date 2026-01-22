'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useFirestore, useUser, useDoc, useCollection, useMemoFirebase, deleteDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { JobTitleDoc, UserProfile } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { PlusCircle, MoreHorizontal, Edit, Trash2, ArrowLeft } from 'lucide-react';
import AddJobTitleDialog from '@/components/job-titles/add-job-title-dialog';
import EditJobTitleDialog from '@/components/job-titles/edit-job-title-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';

export default function JobTitlesPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [jobTitleToEdit, setJobTitleToEdit] = useState<JobTitleDoc | null>(null);
  const { toast } = useToast();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<UserProfile>(userProfileRef);
  const isAdmin = userProfile?.role === 'admin';

  const jobTitlesCollection = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return collection(firestore, 'jobTitles');
  }, [firestore, isAdmin]);
  const { data: jobTitles, isLoading: isJobTitlesLoading } = useCollection<JobTitleDoc>(jobTitlesCollection);

  const isLoading = isUserLoading || (isAdmin && isJobTitlesLoading);

  const handleDelete = (jobTitle: JobTitleDoc) => {
    if (!firestore) return;
    const docRef = doc(firestore, 'jobTitles', jobTitle.id);
    deleteDocumentNonBlocking(docRef);
    toast({
      variant: 'destructive',
      title: 'Job Title Deleted',
      description: `The job title "${jobTitle.name}" has been deleted.`,
    });
  };

  if (!isAdmin && !isLoading) {
    return (
        <div className="flex flex-col items-center justify-center h-full text-center">
            <h2 className="text-2xl font-bold">Access Denied</h2>
            <p className="text-muted-foreground">You do not have permission to view this page.</p>
            <Button asChild className="mt-4">
                <Link href="/dashboard">Go to Dashboard</Link>
            </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <Button variant="ghost" asChild>
            <Link href="/settings">
                <ArrowLeft />
                Back to Settings
            </Link>
        </Button>
      </div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Manage Job Titles</h1>
        {isAdmin && (
            <Button onClick={() => setShowAddDialog(true)}>
                <PlusCircle />
                Add New Job Title
            </Button>
        )}
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>Job Title List</CardTitle>
          <CardDescription>Add, edit, or delete job titles available for employees.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobTitles && jobTitles.length > 0 ? (
                  jobTitles.map(jobTitle => (
                    <TableRow key={jobTitle.id}>
                      <TableCell className="font-medium">{jobTitle.name}</TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setJobTitleToEdit(jobTitle)}>
                              <Edit className="mr-2 h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive focus:text-destructive">
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Delete
                                </DropdownMenuItem>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This will permanently delete the job title "{jobTitle.name}". This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDelete(jobTitle)}>
                                    Delete
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center">
                      {isAdmin ? 'No job titles found.' : 'You do not have permission to view job titles.'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      {isAdmin && (
        <AddJobTitleDialog 
            open={showAddDialog} 
            onOpenChange={setShowAddDialog}
        />
      )}

      {jobTitleToEdit && (
        <EditJobTitleDialog
            open={!!jobTitleToEdit}
            onOpenChange={() => setJobTitleToEdit(null)}
            jobTitle={jobTitleToEdit}
        />
      )}
    </div>
  );
}
