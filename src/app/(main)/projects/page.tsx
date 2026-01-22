'use client';

import { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { PlusCircle, ArrowRight, MoreHorizontal, Edit, Trash2 } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import AddProjectDialog from '@/components/projects/add-project-dialog';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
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
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { Project, Client, UserProfile } from '@/lib/types';
import EditProjectDialog from '@/components/projects/edit-project-dialog';
import { useUser, useDoc, useCollection, useMemoFirebase, useFirestore } from '@/firebase';
import { collection, doc } from 'firebase/firestore';


export default function ProjectsPage() {
  const { projects, isLoading, deleteProject } = useProjects();
  const [showAddProjectDialog, setShowAddProjectDialog] = useState(false);
  const [projectToEdit, setProjectToEdit] = useState<Project | null>(null);

  const { user } = useUser();
  const firestore = useFirestore();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<UserProfile>(userProfileRef);
  const isAdmin = userProfile?.role === 'admin';

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return collection(firestore, 'clients');
  }, [firestore, isAdmin]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const clientMap = useMemo(() => {
    if (!clients) return {};
    return clients.reduce((acc, client) => {
      acc[client.id] = client.name;
      return acc;
    }, {} as Record<string, string>);
  }, [clients]);

  if (isLoading || isUserLoading || (isAdmin && isClientsLoading)) {
    return (
      <div>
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

  if (projects.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm m-6">
        <div className="flex flex-col items-center gap-1 text-center p-4">
          <h3 className="text-2xl font-bold tracking-tight font-headline">
            Welcome to Daylight
          </h3>
          <p className="text-sm text-muted-foreground">
            Get started by creating your first project.
          </p>
          <Button className="mt-4" onClick={() => setShowAddProjectDialog(true)}>
            <PlusCircle />
            Create Project
          </Button>
          <AddProjectDialog 
            open={showAddProjectDialog} 
            onOpenChange={setShowAddProjectDialog}
          />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Projects</h1>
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
            <CardTitle>Your Projects</CardTitle>
        </CardHeader>
        <CardContent>
            <Table>
                <TableHeader>
                    <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {projects.map(project => (
                        <TableRow key={project.id}>
                            <TableCell className="font-medium">{project.name}</TableCell>
                            <TableCell>{project.clientId && isAdmin ? (clientMap[project.clientId] || '...') : 'N/A'}</TableCell>
                            <TableCell>{project.category}</TableCell>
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
                                                        This will permanently delete the project "{project.name}". This action cannot be undone.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => deleteProject(project.id)}>
                                                        Delete
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
      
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
