'use client';

import React, { useMemo, useEffect } from 'react';
import { useProjects } from '@/context/projects-context';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import Link from 'next/link';
import { Progress } from '@/components/ui/progress';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '@/firebase';
import { useRouter } from 'next/navigation';
import type { Project } from '@/lib/types';

export default function ReportsPage() {
    const { projects, isLoading: isProjectsLoading } = useProjects();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
            router.push('/dashboard');
        }
    }, [profile, isAuthLoading, router]);

    const isLoading = isProjectsLoading || isAuthLoading;
    const isAllowed = profile?.role === 'admin' || profile?.role === 'manager';
    
    const allTasks = useMemo(() => {
        return projects.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []);
    }, [projects]);
    
    const overdueTasks = useMemo(() => {
        const now = new Date();
        return allTasks.filter(t => new Date(t.dueDate) < now && t.status !== 'Done');
    }, [allTasks]);

    const projectsByCategory = useMemo(() => {
      if (!projects) return {};
      return projects.reduce((acc, project) => {
          const category = project.category || 'Uncategorized';
          if (!acc[category]) {
              acc[category] = [];
          }
          acc[category].push(project);
          return acc;
      }, {} as Record<string, Project[]>);
    }, [projects]);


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
                                    <TableCell colSpan={5} className="text-center h-24">No projects to report.</TableCell>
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
