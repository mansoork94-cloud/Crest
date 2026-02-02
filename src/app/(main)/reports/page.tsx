'use client';

import React, { useMemo, useEffect, useState } from 'react';
import { useProjects } from '@/context/projects-context';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import Link from 'next/link';
import { Progress } from '@/components/ui/progress';
import { AlertTriangle } from 'lucide-react';
import { useAuth, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { useRouter } from 'next/navigation';
import type { Project, Client, UserProfile } from '@/lib/types';
import { collection } from 'firebase/firestore';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function ReportsPage() {
    const { projects, isLoading: isProjectsLoading } = useProjects();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const router = useRouter();
    const firestore = useFirestore();

    const [selectedClient, setSelectedClient] = useState<string>('all');
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    const [selectedUser, setSelectedUser] = useState<string>('all');
    const [startDate, setStartDate] = useState<string>('');
    const [endDate, setEndDate] = useState<string>('');
    
    const clientsCollectionRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'clients');
    }, [firestore]);
    const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollectionRef);

    const usersCollectionRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'users');
    }, [firestore]);
    const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollectionRef);

    useEffect(() => {
        if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
            router.push('/dashboard');
        }
    }, [profile, isAuthLoading, router]);

    const isLoading = isProjectsLoading || isAuthLoading || isClientsLoading || isUsersLoading;
    const isAllowed = profile?.role === 'admin' || profile?.role === 'manager';
    
    const categoryOptions: {label: string, value: string}[] = useMemo(() => {
        if (!projects) return [];
        const categories = [...new Set(projects.map(p => p.category).filter(Boolean))];
        return categories.map(c => ({ value: c, label: c }));
    }, [projects]);

    const filteredProjects = useMemo(() => {
        return projects.filter(project => {
            const clientMatch = selectedClient === 'all' || project.clientId === selectedClient;
            const categoryMatch = selectedCategory === 'all' || project.category === selectedCategory;
            const userMatch = selectedUser === 'all' || (project.memberUids && project.memberUids.includes(selectedUser));
            
            if (!clientMatch || !categoryMatch || !userMatch) return false;

            if (startDate && endDate) {
                const start = new Date(startDate);
                const end = new Date(endDate);
                end.setDate(end.getDate() + 1); // Make it exclusive of the next day's start

                const hasTaskInRange = (project.workScopes || []).some(ws => 
                    (ws.tasks || []).some(task => {
                        const dueDate = new Date(task.dueDate);
                        return dueDate >= start && dueDate < end;
                    })
                );
                if (!hasTaskInRange) {
                    return false;
                }
            }
            
            return true;
        });
    }, [projects, selectedClient, selectedCategory, selectedUser, startDate, endDate]);

    const allTasks = useMemo(() => {
        return filteredProjects.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []);
    }, [filteredProjects]);
    
    const overdueTasks = useMemo(() => {
        const now = new Date();
        return allTasks.filter(t => new Date(t.dueDate) < now && t.status !== 'Done');
    }, [allTasks]);

    const projectsByCategory = useMemo(() => {
      if (!filteredProjects) return {};
      return filteredProjects.reduce((acc, project) => {
          const category = project.category || 'Uncategorized';
          if (!acc[category]) {
              acc[category] = [];
          }
          acc[category].push(project);
          return acc;
      }, {} as Record<string, Project[]>);
    }, [filteredProjects]);


    if (isLoading || !isAllowed) {
        return (
        <div>
            <h1 className="text-3xl font-headline font-bold mb-6">Reports</h1>
            <div className="space-y-6">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-96 w-full" />
            </div>
        </div>
        );
    }
    
    if (projects.length === 0) {
        return (
             <div>
                <h1 className="text-3xl font-headline font-bold mb-6">Reports</h1>
                <Card>
                    <CardHeader>
                    <CardTitle>No Data Available</CardTitle>
                    <CardDescription>
                        There is no project data to generate reports from.
                    </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <p className="text-muted-foreground">
                            Create a project and add some tasks to see your reports.
                        </p>
                    </CardContent>
                </Card>
            </div>
        )
    }

    return (
        <div>
        <h1 className="text-3xl font-headline font-bold mb-6">Reports</h1>

        <Card className="mb-8">
            <CardHeader>
                <CardTitle>Report Filters</CardTitle>
                <CardDescription>Filter the reports by client, user, category, and date range.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid md:grid-cols-3 gap-4">
                    <div className="grid gap-2">
                        <Label>Client</Label>
                        <Select value={selectedClient} onValueChange={setSelectedClient} disabled={isClientsLoading}>
                            <SelectTrigger>
                                <SelectValue placeholder="All Clients" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Clients</SelectItem>
                                {clients?.map(client => (
                                    <SelectItem key={client.id} value={client.id}>{client.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label>User</Label>
                        <Select value={selectedUser} onValueChange={setSelectedUser} disabled={isUsersLoading}>
                            <SelectTrigger>
                                <SelectValue placeholder="All Users" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Users</SelectItem>
                                {users?.map(user => (
                                    <SelectItem key={user.id} value={user.id}>{user.displayName || user.email}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label>Category</Label>
                        <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                            <SelectTrigger>
                                <SelectValue placeholder="All Categories" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Categories</SelectItem>
                                {categoryOptions.map(option => (
                                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                <div className="grid md:grid-cols-3 gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="start-date">Start Date</Label>
                        <Input
                            id="start-date"
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="end-date">End Date</Label>
                        <Input
                            id="end-date"
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            min={startDate}
                            disabled={!startDate}
                        />
                    </div>
                </div>
            </CardContent>
        </Card>
        
        <div className="space-y-8">
            <Card>
                <CardHeader>
                    <CardTitle>Project Summary</CardTitle>
                    <CardDescription>A breakdown of progress for each project, grouped by category.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Project</TableHead>
                                <TableHead>Client</TableHead>
                                <TableHead>Progress</TableHead>
                                <TableHead>Total Hours</TableHead>
                                <TableHead className="text-right">Overdue</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {Object.entries(projectsByCategory).length > 0 ? (
                                Object.entries(projectsByCategory).map(([category, categoryProjects]) => (
                                    <React.Fragment key={category}>
                                        <TableRow className="bg-muted/50 hover:bg-muted/50">
                                            <TableCell colSpan={5} className="font-semibold">
                                                {category}
                                            </TableCell>
                                        </TableRow>
                                        {categoryProjects.map(project => {
                                            const tasks = project.workScopes?.flatMap(ws => ws.tasks) || [];
                                            const totalTasks = tasks.length;
                                            const completedTasks = tasks.filter(t => t.status === 'Done').length;
                                            const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
                                            const overdueCount = tasks.filter(t => new Date(t.dueDate) < new Date() && t.status !== 'Done').length;
                                            const totalHours = (project.groupWorkLogs || []).reduce((acc, log) => acc + log.hours, 0);

                                            return (
                                                <TableRow key={project.id}>
                                                    <TableCell className="font-medium">
                                                        <Link href={`/projects/${project.id}`} className="hover:underline">{project.name}</Link>
                                                    </TableCell>
                                                    <TableCell>{project.clientName}</TableCell>
                                                    <TableCell>
                                                        <div className="flex items-center gap-2">
                                                            <Progress value={completionPercentage} className="h-2 w-24" />
                                                            <span>{completionPercentage.toFixed(0)}%</span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>{totalHours.toFixed(2)}</TableCell>
                                                    <TableCell className="text-right">{overdueCount}</TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </React.Fragment>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24">No projects match the current filters.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {overdueTasks.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-destructive flex items-center gap-2"><AlertTriangle /> Overdue Tasks</CardTitle>
                        <CardDescription>These tasks are past their due date and are not yet completed.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Task</TableHead>
                                    <TableHead>Project</TableHead>
                                    <TableHead>Due Date</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {overdueTasks.map(task => {
                                    const project = projects.find(p => p.workScopes?.some(ws => ws.tasks.some(t => t.id === task.id)));
                                    const workScope = project?.workScopes.find(ws => ws.tasks.some(t => t.id === task.id));
                                    return (
                                        <TableRow key={task.id}>
                                            <TableCell className="font-medium">
                                                {project && workScope && (
                                                    <Link href={`/projects/${project.id}/work-scopes/${workScope.id}/tasks/${task.id}`} className="hover:underline">
                                                        {task.name}
                                                    </Link>
                                                )}
                                            </TableCell>
                                            <TableCell>{project?.name}</TableCell>
                                            <TableCell>{format(new Date(task.dueDate), 'MMM dd, yyyy')}</TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            )}
        </div>
    </div>
    );
}
