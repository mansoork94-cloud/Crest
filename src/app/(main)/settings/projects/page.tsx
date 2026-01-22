'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { PlusCircle, ArrowRight, MoreHorizontal, Edit, Trash2, ArrowLeft } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import AddProjectDialog from '@/components/projects/add-project-dialog';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { Project } from '@/lib/types';
import EditProjectDialog from '@/components/projects/edit-project-dialog';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import type { UserProfile } from '@/lib/types';
import { doc } from 'firebase/firestore';


export default function ManageProjectsPage() {
  const { projects, isLoading: isProjectsLoading, deleteProject } = useProjects();
  const [showAddProjectDialog, setShowAddProjectDialog] = useState(false);
  const [projectToEdit, setProjectToEdit] = useState<Project | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);


  const firestore = useFirestore();
  const { user } = useUser();
  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<UserProfile>(userProfileRef);
  const isAdmin = userProfile?.role === 'admin';
  const isLoading = isProjectsLoading || isUserLoading;

  const handleDelete = () => {
    if (projectToDelete) {
        deleteProject(projectToDelete.id);
        window.location.reload();
    }
  };

  if (isLoading) {
    return (
      <div>
        <div className="mb-6">
            <Skeleton className="h-10 w-40" />
        </div>
        <div className="flex justify-between items-center mb-6">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-10 w-36" />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>
                <Skeleton className="h-7 w-36" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }
  
  if (!isAdmin) {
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
        <h1 className="text-3xl font-headline font-bold">Manage Projects</h1>
        <Button onClick={() => setShowAddProjectDialog(true)}>
          <PlusCircle />
          Create Project
        </Button>
        <AddProjectDialog
          open={showAddProjectDialog}
          onOpenChange={setShowAddProjectDialog}
        />
      </div>

      <Card>
        <CardHeader>
            <CardTitle>All Projects</CardTitle>
            <CardDescription>Create, edit, and delete projects from this panel.</CardDescription>
        </CardHeader>
        <CardContent>
            <Table>
                <TableHeader>
                    <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {projects.map(project => (
                        <TableRow key={project.id}>
                            <TableCell className="font-medium">
                                <Link href={`/projects/${project.id}`} className="hover:underline">
                                    {project.name}
                                </Link>
                            </TableCell>
                            <TableCell>{project.category}</TableCell>
                            <TableCell>{project.clientName || 'N/A'}</TableCell>
                            <TableCell className="text-sm text-muted-foreground max-w-xs truncate">{project.description}</TableCell>
                            <TableCell className="text-right">
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon">
                                            <MoreHorizontal />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem asChild>
                                            <Link href={`/projects/${project.id}`} className="w-full">
                                                <ArrowRight className="mr-2 h-4 w-4" />
                                                View Project
                                            </Link>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => setProjectToEdit(project)}>
                                            <Edit className="mr-2 h-4 w-4" />
                                            Edit
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setProjectToDelete(project)} className="text-destructive focus:text-destructive">
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            Delete
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </CardContent>
      </Card>

      <AlertDialog open={!!projectToDelete} onOpenChange={() => setProjectToDelete(null)}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                    This will permanently delete the project "{projectToDelete?.name}". This action cannot be undone.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete}>
                    Delete
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {projectToEdit && (
        <EditProjectDialog
            open={!!projectToEdit}
            onOpenChange={() => setProjectToEdit(null)}
            project={projectToEdit}
        />
      )}
    </div>
  );
}
