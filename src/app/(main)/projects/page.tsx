'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { PlusCircle, ArrowRight } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import AddProjectDialog from '@/components/projects/add-project-dialog';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import type { UserProfile } from '@/lib/types';
import { doc } from 'firebase/firestore';


export default function ProjectsPage() {
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const [showAddProjectDialog, setShowAddProjectDialog] = useState(false);

  const { user } = useUser();
  const firestore = useFirestore();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<UserProfile>(userProfileRef);

  const isAdmin = userProfile?.role === 'admin';
  const isLoading = isProjectsLoading || isUserLoading;

  if (isLoading) {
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
            {isAdmin ? "No Projects Yet" : "Welcome to Daylight"}
          </h3>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? "Get started by creating your first project." : "You currently don't have any projects assigned to you."}
          </p>
          {isAdmin && (
            <>
                <Button className="mt-4" onClick={() => setShowAddProjectDialog(true)}>
                    <PlusCircle />
                    Create Project
                </Button>
                <AddProjectDialog 
                    open={showAddProjectDialog} 
                    onOpenChange={setShowAddProjectDialog}
                />
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Projects</h1>
        {isAdmin && (
          <>
            <Button onClick={() => setShowAddProjectDialog(true)}>
              <PlusCircle />
              Create Project
            </Button>
            <AddProjectDialog 
              open={showAddProjectDialog} 
              onOpenChange={setShowAddProjectDialog}
            />
          </>
        )}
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
                                <Button asChild variant="outline" size="sm">
                                    <Link href={`/projects/${project.id}`}>
                                        View <ArrowRight className="ml-2 h-4 w-4" />
                                    </Link>
                                </Button>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
