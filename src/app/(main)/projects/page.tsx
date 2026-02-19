'use client';

import { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { PlusCircle, Search, Columns, ArrowUp, ArrowDown } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import AddProjectDialog from '@/components/projects/add-project-dialog';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { collection } from 'firebase/firestore';
import type { ProjectHandover, UserProfile, Project } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function ProjectsPage() {
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [showAddProjectDialog, setShowAddProjectDialog] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const firestore = useFirestore();
  const router = useRouter();

  type SortableKey = keyof Project;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    members: true,
    category: true,
    client: true,
    createdAt: false,
    startDate: true,
    workScopes: false,
    tasks: true,
  });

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

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
  };

  const filteredProjects = useMemo(() => {
    if (!searchTerm) return projects;
    const lowercasedFilter = searchTerm.toLowerCase();
    return projects.filter(project => 
        (project.name && project.name.toLowerCase().includes(lowercasedFilter)) ||
        (project.clientName && project.clientName.toLowerCase().includes(lowercasedFilter)) ||
        (project.category && project.category.toLowerCase().includes(lowercasedFilter))
    );
  }, [projects, searchTerm]);

  const sortedProjects = useMemo(() => {
    let sortableItems = [...filteredProjects];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        const aValue = a[sortConfig.key] || '';
        const bValue = b[sortConfig.key] || '';
        if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      });
    }
    return sortableItems;
  }, [filteredProjects, sortConfig]);

  const { activeProjects, accomplishedProjects } = useMemo(() => {
    const active: Project[] = [];
    const accomplished: Project[] = [];

    sortedProjects.forEach(project => {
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
  }, [sortedProjects, allHandovers]);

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

  if (projects.length === 0 && !searchTerm) {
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

  const renderProjectTable = (projectList: Project[]) => {
    let colSpan = 3;
    if (isManagerOrAdmin && columnVisibility.members) colSpan++;
    if (columnVisibility.category) colSpan++;
    if (isManagerOrAdmin && columnVisibility.client) colSpan++;
    if (columnVisibility.createdAt) colSpan++;
    if (columnVisibility.startDate) colSpan++;
    if (columnVisibility.workScopes) colSpan++;
    if (columnVisibility.tasks) colSpan++;

    return (
    <Table>
        <TableHeader>
            <TableRow>
            <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('name')}>Name {getSortIndicator('name')}</Button></TableHead>
            {isManagerOrAdmin && columnVisibility.members && <TableHead className="hidden md:table-cell">Staff Members</TableHead>}
            {columnVisibility.category && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('category')}>Category {getSortIndicator('category')}</Button></TableHead>}
            {isManagerOrAdmin && columnVisibility.client && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>}
            {columnVisibility.createdAt && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('createdAt')}>Created At {getSortIndicator('createdAt')}</Button></TableHead>}
            {columnVisibility.startDate && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('startDate')}>Start Date {getSortIndicator('startDate')}</Button></TableHead>}
            {columnVisibility.workScopes && <TableHead className="hidden lg:table-cell">Work Scopes</TableHead>}
            {columnVisibility.tasks && <TableHead className="hidden lg:table-cell">Tasks</TableHead>}
            <TableHead>Progress</TableHead>
            </TableRow>
        </TableHeader>
        <TableBody>
            {projectList.length > 0 ? projectList.map(project => {
                const staffMembers = (project.members || []).filter(m => {
                  const user = allUsers?.find(u => u.uid === m.uid);
                  return user?.role !== 'client' && m.role !== 'owner' && user?.role !== 'admin';
                });
                const allTasks = (project.workScopes || []).flatMap(ws => ws.tasks || []);
                const totalTasks = allTasks.length;
                
                const totalProjectQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
                const totalProjectQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
                const completionPercentage = totalProjectQuantity > 0 ? (totalProjectQuantityDone / totalProjectQuantity) * 100 : 0;

                return (
                    <TableRow 
                        key={project.id}
                        onClick={() => router.push(`/projects/${project.id}`)}
                        className="cursor-pointer"
                    >
                        <TableCell className="font-medium">
                            {project.name}
                        </TableCell>
                        {isManagerOrAdmin && columnVisibility.members && (
                          <TableCell className="text-sm text-muted-foreground max-w-xs truncate hidden md:table-cell">
                              {staffMembers.length > 0 ? staffMembers.map(m => m.displayName).join(', ') : 'No staff members'}
                          </TableCell>
                        )}
                        {columnVisibility.category && <TableCell className="hidden md:table-cell">{project.category}</TableCell>}
                        {isManagerOrAdmin && columnVisibility.client && <TableCell>{project.clientName || 'N/A'}</TableCell>}
                        {columnVisibility.createdAt && <TableCell className="hidden md:table-cell">{project.createdAt ? format(new Date(project.createdAt), 'MMM dd, yyyy') : 'N/A'}</TableCell>}
                        {columnVisibility.startDate && <TableCell className="hidden md:table-cell">{project.startDate ? format(new Date(project.startDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>}
                        {columnVisibility.workScopes && 
                          <TableCell className="text-sm text-muted-foreground max-w-xs truncate hidden lg:table-cell">
                              {project.workScopes && project.workScopes.length > 0 
                              ? project.workScopes.map(ws => ws.name).join(', ') 
                              : 'No scopes'}
                          </TableCell>
                        }
                        {columnVisibility.tasks && 
                          <TableCell className="hidden lg:table-cell">
                              {totalTasks}
                          </TableCell>
                        }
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
                <TableCell colSpan={colSpan} className="h-24 text-center">
                  No projects found.
                </TableCell>
              </TableRow>
            )}
        </TableBody>
    </Table>
  )};

  if (isClient) {
    return (
      <div>
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-headline font-bold">Projects</h1>
        </div>
        <Card>
           <CardHeader>
              <CardTitle>Your Projects</CardTitle>
              <CardDescription>View and search your assigned projects.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center py-4">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search projects..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-8"
                    />
                </div>
                 <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="ml-auto">
                        Columns <Columns className="ml-2 h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {Object.keys(columnVisibility).map((key) => (
                        <DropdownMenuCheckboxItem
                          key={key}
                          className="capitalize"
                          checked={columnVisibility[key as keyof typeof columnVisibility]}
                          onCheckedChange={(value) =>
                            setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                          }
                        >
                          {key.replace(/([A-Z])/g, ' $1')}
                        </DropdownMenuCheckboxItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
            </div>
            <div className="rounded-md border">
              {renderProjectTable(sortedProjects)}
            </div>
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
      
      <Card>
        <CardHeader>
          <CardTitle>Projects</CardTitle>
          <CardDescription>View, search, and manage projects.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center py-4">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, client, or category..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
             <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="ml-auto">
                    Columns <Columns className="ml-2 h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {Object.keys(columnVisibility).map((key) => (
                    <DropdownMenuCheckboxItem
                      key={key}
                      className="capitalize"
                      checked={columnVisibility[key as keyof typeof columnVisibility]}
                      onCheckedChange={(value) =>
                        setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                      }
                    >
                      {key.replace(/([A-Z])/g, ' $1')}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
          </div>
          <Tabs defaultValue="active">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="active">Active Projects</TabsTrigger>
              <TabsTrigger value="accomplished">Accomplished Projects</TabsTrigger>
            </TabsList>
            <TabsContent value="active">
              <div className="mt-4 rounded-md border">
                {renderProjectTable(activeProjects)}
              </div>
            </TabsContent>
            <TabsContent value="accomplished">
              <div className="mt-4 rounded-md border">
                {renderProjectTable(accomplishedProjects)}
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
