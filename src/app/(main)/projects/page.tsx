'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { PlusCircle } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import AddProjectDialog from '@/components/projects/add-project-dialog';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/firebase';

export default function ProjectsPage() {
  const { projects, isLoading } = useProjects();
  const { profile } = useAuth();
  const [showAddProjectDialog, setShowAddProjectDialog] = useState(false);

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
      <>
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm m-6">
          <div className="flex flex-col items-center gap-1 text-center p-4">
            <h3 className="text-2xl font-bold tracking-tight font-headline">
              No Projects Yet
            </h3>
            <p className="text-sm text-muted-foreground">
              Get started by creating your first project.
            </p>
            {profile?.role === 'admin' && (
              <Button className="mt-4" onClick={() => setShowAddProjectDialog(true)}>
                  <PlusCircle />
                  Create Project
              </Button>
            )}
          </div>
        </div>
        {profile?.role === 'admin' && (
          <AddProjectDialog 
            open={showAddProjectDialog} 
            onOpenChange={setShowAddProjectDialog}
          />
        )}
      </>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Projects</h1>
        {profile?.role === 'admin' && (
          <Button onClick={() => setShowAddProjectDialog(true)}>
            <PlusCircle />
            Create Project
          </Button>
        )}
      </div>

      {profile?.role === 'admin' && (
        <AddProjectDialog 
          open={showAddProjectDialog} 
          onOpenChange={setShowAddProjectDialog}
        />
      )}

      <Card>
        <CardHeader>
            <CardTitle>Your Projects</CardTitle>
        </CardHeader>
        <CardContent>
            <Table>
                <TableHeader>
                    <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Project Owner</TableHead>
                    <TableHead>Members</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Work Scopes</TableHead>
                    <TableHead>Number of Tasks</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {projects.map(project => {
                        const owner = project.members.find(m => m.role === 'owner');
                        return (
                            <TableRow key={project.id}>
                                <TableCell className="font-medium">
                                    <Link href={`/projects/${project.id}`} className="hover:underline">
                                        {project.name}
                                    </Link>
                                </TableCell>
                                <TableCell>{owner?.displayName || 'N/A'}</TableCell>
                                <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                                    {(project.members || []).map(m => m.displayName).join(', ')}
                                </TableCell>
                                <TableCell>{project.category}</TableCell>
                                <TableCell>{project.clientName || 'N/A'}</TableCell>
                                <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                                    {project.workScopes && project.workScopes.length > 0 
                                    ? project.workScopes.map(ws => ws.name).join(', ') 
                                    : 'No scopes'}
                                </TableCell>
                                <TableCell>
                                    {(project.workScopes || []).reduce((acc, ws) => acc + (ws.tasks?.length || 0), 0)}
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
