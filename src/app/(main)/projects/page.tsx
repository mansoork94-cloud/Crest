'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { PlusCircle, Search, Columns, ArrowUp, ArrowDown, FolderKanban, CheckCircle2, FileCheck } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth, useCollection, useValue, useFirestore, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { collection, doc } from 'firebase/firestore';
import type { ProjectHandover, UserProfile, Project } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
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
    createdAt: true,
    startDate: true,
    workScopes: false,
    tasks: true,
  });

  useEffect(() => {
    if (profile?.dashboardSettings?.projectColumns) {
      setColumnVisibility(profile.dashboardSettings.projectColumns);
    }
  }, [profile]);

  const handleColumnVisibilityChange = (key: keyof typeof columnVisibility, value: boolean) => {
    if (!profile || !firestore) return;

    const newVisibility = {
        ...columnVisibility,
        [key]: value,
    };
    setColumnVisibility(newVisibility);

    const userDocRef = doc(firestore, 'users', profile.uid);
    updateDocumentNonBlocking(userDocRef, {
        'dashboardSettings.projectColumns': newVisibility,
    });
  };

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

  const isAdmin = profile?.role === 'admin';
  const isManager = profile?.role === 'manager';
  const isOfficeStaff = profile?.role === 'office-staff';
  const isSystemManager = isAdmin || isManager || isOfficeStaff;
  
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

  const { activeProjects, accomplishedProjects, handoverProjects } = useMemo(() => {
    const active: Project[] = [];
    const accomplished: Project[] = [];
    const handover: Project[] = [];

    sortedProjects.forEach(project => {
      let isAccomplishedByProgress = false;
      
      if (!project.allowMultipleSites) {
        const allTasks = project.workScopes.flatMap(ws => ws.tasks || []);
        if (allTasks.length > 0) {
            const totalQty = allTasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
            const doneQty = allTasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
            if (totalQty > 0) {
                if ((doneQty / totalQty) * 100 >= 100) isAccomplishedByProgress = true;
            } else {
                if (allTasks.every(t => t.status === 'Done')) isAccomplishedByProgress = true;
            }
        }
      } else {
        const sites = project.projectSites || [];
        if (sites.length > 0) {
            const siteProgresses = sites.map(s => {
                const tasks = (s.workScopes || []).flatMap(ws => ws.tasks || []);
                const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                const doneQty = tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
                if (totalQty > 0) return (doneQty / totalQty) * 100;
                return tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
            });
            const avgProgress = siteProgresses.reduce((acc, val) => acc + val, 0) / siteProgresses.length;
            if (avgProgress >= 100) isAccomplishedByProgress = true;
        }
      }
      
      const handoverActive = allHandovers?.some(h => h.projectId === project.id && (h.status === 'pending' || h.status === 'accepted' || h.status === 'acknowledged'));

      if (handoverActive) {
        handover.push(project);
      } else if (isAccomplishedByProgress) {
        accomplished.push(project);
      } else {
        active.push(project);
      }
    });

    return { activeProjects: active, accomplishedProjects: accomplished, handoverProjects: handover };
  }, [sortedProjects, allHandovers]);

  const isLoading = isProjectsLoading || isAuthLoading || isHandoversLoading || isAllUsersLoading;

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

  const renderProjectTable = (projectList: Project[]) => {
    let colSpan = 2; // Always includes Name and Progress
    if (isSystemManager && columnVisibility.members) colSpan++;
    if (columnVisibility.category) colSpan++;
    if (isSystemManager && columnVisibility.client) colSpan++;
    if (isSystemManager && columnVisibility.createdAt) colSpan++;
    if (isSystemManager && columnVisibility.startDate) colSpan++;
    if (isSystemManager && columnVisibility.workScopes) colSpan++;
    if (isSystemManager && columnVisibility.tasks) colSpan++;

    return (
    <Table>
        <TableHeader>
            <TableRow>
            <TableHead>
                <Button variant="ghost" onClick={() => requestSort('name')} className="-ml-4 hover:bg-transparent font-bold">
                    Name
                    {getSortIndicator('name')}
                </Button>
            </TableHead>
            {isSystemManager && columnVisibility.members && <TableHead className="hidden md:table-cell font-bold">Technical Team</TableHead>}
            {columnVisibility.category && (
                <TableHead className="hidden md:table-cell">
                    <Button variant="ghost" onClick={() => requestSort('category')} className="-ml-4 hover:bg-transparent font-bold">
                        Category
                        {getSortIndicator('category')}
                    </Button>
                </TableHead>
            )}
            {isSystemManager && columnVisibility.client && (
                <TableHead>
                    <Button variant="ghost" onClick={() => requestSort('clientName')} className="-ml-4 hover:bg-transparent font-bold">
                        Client
                        {getSortIndicator('clientName')}
                    </Button>
                </TableHead>
            )}
            {isSystemManager && columnVisibility.createdAt && (
                <TableHead className="hidden md:table-cell font-bold">
                    <Button variant="ghost" onClick={() => requestSort('createdAt')} className="-ml-4 hover:bg-transparent font-bold">
                        Created At
                        {getSortIndicator('createdAt')}
                    </Button>
                </TableHead>
            )}
            {isSystemManager && columnVisibility.startDate && (
                <TableHead className="hidden md:table-cell font-bold">
                    <Button variant="ghost" onClick={() => requestSort('startDate')} className="-ml-4 hover:bg-transparent font-bold">
                        Start Date
                        {getSortIndicator('startDate')}
                    </Button>
                </TableHead>
            )}
            {isSystemManager && columnVisibility.workScopes && <TableHead className="hidden lg:table-cell font-bold">Work Scopes</TableHead>}
            {isSystemManager && columnVisibility.tasks && <TableHead className="hidden lg:table-cell font-bold">Tasks</TableHead>}
            <TableHead className="font-bold">Progress</TableHead>
            </TableRow>
        </TableHeader>
        <TableBody>
            {projectList.length > 0 ? projectList.map(project => {
                const techMembers = (project.members || []).filter(m => {
                  const userProfile = allUsers?.find(u => u.uid === m.uid);
                  return userProfile?.role !== 'client';
                });
                
                let completionPercentage = 0;
                let totalTasksCount = 0;
                let totalScopesCount = 0;

                if (!project.allowMultipleSites) {
                    const allTasks = project.workScopes.flatMap(ws => ws.tasks || []);
                    totalTasksCount = allTasks.length;
                    totalScopesCount = project.workScopes.length;
                    const totalQty = allTasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                    const doneQty = allTasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
                    if (totalQty > 0) {
                        completionPercentage = (doneQty / totalQty) * 100;
                    } else {
                        completionPercentage = allTasks.length > 0 && allTasks.every(t => t.status === 'Done') ? 100 : 0;
                    }
                } else {
                    const sites = project.projectSites || [];
                    totalScopesCount = sites.reduce((acc, s) => acc + (s.workScopes?.length || 0), 0);
                    totalTasksCount = sites.reduce((acc, s) => acc + (s.workScopes?.flatMap(ws => ws.tasks || []).length || 0), 0);
                    
                    if (sites.length > 0) {
                        const siteProgresses = sites.map(s => {
                            const tasks = (s.workScopes || []).flatMap(ws => ws.tasks || []);
                            const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                            const doneQty = tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
                            if (totalQty > 0) return (doneQty / totalQty) * 100;
                            return tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
                        });
                        completionPercentage = siteProgresses.reduce((acc, val) => acc + val, 0) / siteProgresses.length;
                    }
                }

                return (
                    <TableRow 
                        key={project.id}
                        onClick={() => router.push(`/projects/${project.id}`)}
                        className="cursor-pointer"
                    >
                        <TableCell className="font-medium">
                            {project.name}
                        </TableCell>
                        {isSystemManager && columnVisibility.members && (
                          <TableCell className="text-sm text-muted-foreground max-w-xs truncate hidden md:table-cell">
                              {techMembers.length > 0 ? techMembers.map(m => m.displayName).join(', ') : 'Unassigned'}
                          </TableCell>
                        )}
                        {columnVisibility.category && <TableCell className="hidden md:table-cell">{project.category}</TableCell>}
                        {isSystemManager && columnVisibility.client && <TableCell>{project.clientName || 'N/A'}</TableCell>}
                        {isSystemManager && columnVisibility.createdAt && <TableCell className="hidden md:table-cell">{project.createdAt ? format(new Date(project.createdAt), 'MMM dd, yyyy') : 'N/A'}</TableCell>}
                        {isSystemManager && columnVisibility.startDate && <TableCell className="hidden md:table-cell">{project.startDate ? format(new Date(project.startDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>}
                        {isSystemManager && columnVisibility.workScopes && 
                          <TableCell className="text-sm text-muted-foreground max-w-xs truncate hidden lg:table-cell">
                              {totalScopesCount > 0 ? `${totalScopesCount} scopes` : 'No scopes'}
                          </TableCell>
                        }
                        {isSystemManager && columnVisibility.tasks && 
                          <TableCell className="hidden lg:table-cell">
                              {totalTasksCount}
                          </TableCell>
                        }
                        <TableCell>
                          <div className="flex items-center gap-2">
                              <Progress value={completionPercentage} className="h-2 w-24" />
                              <span className="text-xs font-semibold">{completionPercentage.toFixed(0)}%</span>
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

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Projects</h1>
        {isSystemManager && (
          <Button asChild>
            <Link href="/projects/new">
              <PlusCircle />
              Create Project
            </Link>
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Project Matrix</CardTitle>
              <CardDescription>{isClient ? 'Overview of your registered projects and their real-time progress.' : 'Manage and monitor technical project delivery.'}</CardDescription>
            </div>
            {isSystemManager && (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="outline">
                            <Columns className="mr-2 h-4 w-4" /> Columns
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
                                    handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)
                                }
                            >
                                {key.replace(/([A-Z])/g, ' $1')}
                            </DropdownMenuCheckboxItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between py-4">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search projects..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>
          <Tabs defaultValue="active">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
                <TabsList className="grid w-full grid-cols-3 max-w-[600px] bg-muted p-1">
                    <TabsTrigger 
                        value="active" 
                        className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                    >
                        <FolderKanban className="h-4 w-4" />
                        Active
                        <Badge variant="secondary" className="ml-1 h-5 px-1.5 bg-background/20 text-inherit border-none">{activeProjects.length}</Badge>
                    </TabsTrigger>
                    <TabsTrigger 
                        value="accomplished" 
                        className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                    >
                        <CheckCircle2 className="h-4 w-4" />
                        Accomplished
                        <Badge variant="secondary" className="ml-1 h-5 px-1.5 bg-background/20 text-inherit border-none">{accomplishedProjects.length}</Badge>
                    </TabsTrigger>
                    <TabsTrigger 
                        value="handover" 
                        className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                    >
                        <FileCheck className="h-4 w-4" />
                        {isClient ? 'Delivered' : 'Handover'}
                        <Badge variant="secondary" className="ml-1 h-5 px-1.5 bg-background/20 text-inherit border-none">{handoverProjects.length}</Badge>
                    </TabsTrigger>
                </TabsList>
            </div>
            <TabsContent value="active">
              <div className="mt-4 rounded-md border overflow-hidden">
                {renderProjectTable(activeProjects)}
              </div>
            </TabsContent>
            <TabsContent value="accomplished">
              <div className="mt-4 rounded-md border overflow-hidden">
                {renderProjectTable(accomplishedProjects)}
              </div>
            </TabsContent>
            <TabsContent value="handover">
              <div className="mt-4 rounded-md border overflow-hidden">
                {renderProjectTable(handoverProjects)}
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
