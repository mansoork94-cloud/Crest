'use client';

import { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { PlusCircle } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import AddProjectDialog from '@/components/projects/add-project-dialog';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { collection } from 'firebase/firestore';
import type { ProjectHandover, UserProfile } from '@/lib/types';

export default function ProjectsPage() {
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [showAddProjectDialog, setShowAddProjectDialog] = useState(false);
  const firestore = useFirestore();

  const handoversCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'handovers');
  }, [firestore]);
  const { data: allHandovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversCollection);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isAllUsersLoading } = useCollection<UserProfile>(usersCollection);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  const isClient = useMemo(() => profile?.role === 'client', [profile]);

  const { activeProjects, accomplishedProjects } = useMemo(() => {
    const active: typeof projects = [];
    const accomplished: typeof projects = [];

    projects.forEach(project => {
      const allTasks = (project.workScopes || []).flatMap(ws => ws.tasks || []);
      let isAccomplishedByProgress = false;
      
      if (allTasks.length > 0) {
        const totalProjectQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
        
        if (totalProjectQuantity > 0) {
          const totalProjectQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
          const completionPercentage = (totalProjectQuantityDone / totalProjectQuantity) * 100;
          if (completionPercentage >= 100) {
              isAccomplishedByProgress = true;
          }
        } else {
          if (allTasks.every(t => t.status === 'Done')) {
              isAccomplishedByProgress = true;
          }
        }
      }
      
      const handoverAccepted = allHandovers?.some(h => h.projectId === project.id && (h.status === 'accepted' || h.status === 'acknowledged'));

      if (isAccomplishedByProgress && handoverAccepted) {
        accomplished.push(project);
      } else {
        active.push(project);
      }
    });

    return { activeProjects: active, accomplishedProjects: accomplished };
  }, [projects, allHandovers]);

  const isLoading = isProjectsLoading || isAuthLoading || isHandoversLoading || isAllUsersLoading;

  if (isLoading) {
    return (
      <div>
        <div className="flex justify-between items-center mb-6">
          <Skeleton className="h-9 w-48" />
          {profile?.role === 'admin' && <Skeleton className="h-10 w-36" />}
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
              {isClient ? 'You have not been assigned to any projects.' : 'Get started by creating your first project.'}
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

  const renderProjectTable = (projectList: typeof projects) => (
    <Table>
        <TableHeader>
            <TableRow>
            <TableHead>Name</TableHead>
            {isManagerOrAdmin && <TableHead>Members</TableHead>}
            <TableHead>Category</TableHead>
            {isManagerOrAdmin && <TableHead>Client</TableHead>}
            <TableHead>Work Scopes</TableHead>
            <TableHead>Number of Tasks</TableHead>
            <TableHead>Progress</TableHead>
            </TableRow>
        </TableHeader>
        <TableBody>
            {projectList.length > 0 ? projectList.map(project => {
                const otherMembers = (project.members || []).filter(m => {
                  const user = allUsers?.find(u => u.uid === m.uid);
                  return m.role !== 'owner' && user?.role !== 'admin';
                });
                const allTasks = (project.workScopes || []).flatMap(ws => ws.tasks || []);
                const totalTasks = allTasks.length;
                
                const totalProjectQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
                const totalProjectQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
                const completionPercentage = totalProjectQuantity > 0 ? (totalProjectQuantityDone / totalProjectQuantity) * 100 : 0;

                return (
                    <TableRow key={project.id}>
                        <TableCell className="font-medium">
                            <Link href={`/projects/${project.id}`} className="hover:underline">
                                {project.name}
                            </Link>
                        </TableCell>
                        {isManagerOrAdmin && (
                          <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                              {otherMembers.length > 0 ? otherMembers.map(m => m.displayName).join(', ') : 'No other members'}
                          </TableCell>
                        )}
                        <TableCell>{project.category}</TableCell>
                        {isManagerOrAdmin && <TableCell>{project.clientName || 'N/A'}</TableCell>}
                        <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                            {project.workScopes && project.workScopes.length > 0 
                            ? project.workScopes.map(ws => ws.name).join(', ') 
                            : 'No scopes'}
                        </TableCell>
                        <TableCell>
                            {totalTasks}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                              <Progress value={completionPercentage} className="h-2 w-24" />
                              <span>{completionPercentage.toFixed(0)}%</span>
                          </div>
                        </TableCell>
                    </TableRow>
                );
            }) : (
              <TableRow>
                <TableCell colSpan={isManagerOrAdmin ? 7 : 5} className="h-24 text-center">
                  No projects found.
                </TableCell>
              </TableRow>
            )}
        </TableBody>
    </Table>
  );

  if (isClient) {
    return (
      <div>
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-headline font-bold">Projects</h1>
        </div>
        <Card>
          <CardContent className="p-0">
            {renderProjectTable(projects)}
          </CardContent>
        </Card>
      </div>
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
      
      <Tabs defaultValue="active">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="active">Active Projects</TabsTrigger>
          <TabsTrigger value="accomplished">Accomplished Projects</TabsTrigger>
        </TabsList>
        <TabsContent value="active">
            <Card>
                <CardContent className="p-0">
                    {renderProjectTable(activeProjects)}
                </CardContent>
            </Card>
        </TabsContent>
        <TabsContent value="accomplished">
            <Card>
                <CardContent className="p-0">
                    {renderProjectTable(accomplishedProjects)}
                </CardContent>
            </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
