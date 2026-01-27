'use client';

import { useProjects } from '@/context/projects-context';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useMemo, useEffect } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import Link from 'next/link';
import { Progress } from '@/components/ui/progress';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '@/firebase';
import { useRouter } from 'next/navigation';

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

    const projectSummaryData = useMemo(() => {
      return projects.map(project => {
          const tasks = project.workScopes?.flatMap(ws => ws.tasks) || [];
          const totalTasks = tasks.length;
          const completedTasks = tasks.filter(t => t.status === 'Done').length;
          const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
          const overdueCount = tasks.filter(t => new Date(t.dueDate) < new Date() && t.status !== 'Done').length;
          const totalHours = (project.groupWorkLogs || []).reduce((acc, log) => acc + log.hours, 0);

          return {
              id: project.id,
              name: project.name,
              clientName: project.clientName,
              totalTasks,
              completionPercentage,
              overdueCount,
              totalHours,
          };
      });
  }, [projects]);
    
    const totalTasks = allTasks.length;
    const totalCompletedTasks = allTasks.filter(t => t.status === 'Done').length;
    const totalHoursLogged = projects.reduce((acc, p) => acc + (p.groupWorkLogs || []).reduce((sum, log) => sum + log.hours, 0), 0);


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
                    <CardTitle>Overall Progress</CardTitle>
                    <CardDescription>A high-level overview of all your projects.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
                        <div>
                            <p className="text-4xl font-bold">{totalTasks}</p>
                            <p className="text-muted-foreground">Total Tasks</p>
                        </div>
                        <div>
                            <p className="text-4xl font-bold">{totalCompletedTasks}</p>
                            <p className="text-muted-foreground">Completed Tasks</p>
                        </div>
                        <div>
                            <p className="text-4xl font-bold">{totalHoursLogged.toFixed(2)}</p>
                            <p className="text-muted-foreground">Total Hours Logged</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Project Summary</CardTitle>
                    <CardDescription>A breakdown of progress for each project.</CardDescription>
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
                            {projectSummaryData.map((project) => (
                                <TableRow key={project.id}>
                                    <TableCell className="font-medium">
                                        <Link href={`/projects/${project.id}`} className="hover:underline">{project.name}</Link>
                                    </TableCell>
                                    <TableCell>{project.clientName}</TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <Progress value={project.completionPercentage} className="h-2 w-24" />
                                            <span>{project.completionPercentage.toFixed(0)}%</span>
                                        </div>
                                    </TableCell>
                                    <TableCell>{project.totalHours.toFixed(2)}</TableCell>
                                    <TableCell className="text-right">{project.overdueCount}</TableCell>
                                </TableRow>
                            ))}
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
