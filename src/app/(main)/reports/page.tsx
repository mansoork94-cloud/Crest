'use client';

import { useProjects } from '@/context/projects-context';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useMemo, useState } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import Link from 'next/link';
import { Progress } from '@/components/ui/progress';
import { AlertTriangle, Users } from 'lucide-react';
import type { Task, WorkLog, WorkLogUser } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';


export default function ReportsPage() {
    const { projects, isLoading } = useProjects();
    const [selectedProjectId, setSelectedProjectId] = useState<string>('all');

    const allTasks = useMemo(() => {
        return projects.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []);
    }, [projects]);
    
    const overdueTasks = useMemo(() => {
        const now = new Date();
        return allTasks.filter(t => new Date(t.dueDate) < now && t.status !== 'Done');
    }, [allTasks]);

    const dailyWorkLogs = useMemo(() => {
        const todayStr = format(new Date(), 'yyyy-MM-dd');
        type DailyLog = {
            id: string,
            isGroupLog: boolean,
            groupLogId?: string,
            date: string,
            timeIn: string,
            timeOut: string,
            hours: number,
            users: WorkLogUser[],
            taskName: string,
            projectName: string,
            projectId: string,
            workScopeId: string,
            workScopeName: string,
            taskId: string,
            quantityDone: number | null,
            qtyRemain: number | null,
        }
        const logs: DailyLog[] = [];

        const projectsToScan = selectedProjectId === 'all' 
            ? projects 
            : projects.filter(p => p.id === selectedProjectId);

        projectsToScan.forEach(project => {
            // Individual work logs
            (project.workScopes || []).forEach(ws => {
                (ws.tasks || []).forEach(task => {
                    (task.workLogs || []).forEach(log => {
                        if (log.date === todayStr) {
                            const qtyRemain = task.quantity != null ? task.quantity - (task.quantityDone || 0) : null;
                            logs.push({
                                ...log,
                                isGroupLog: false,
                                taskName: task.name,
                                projectName: project.name,
                                projectId: project.id,
                                workScopeId: ws.id,
                                workScopeName: ws.name,
                                taskId: task.id,
                                qtyRemain
                            });
                        }
                    });
                });
            });

            // Group work logs
            (project.groupWorkLogs || []).forEach(groupLog => {
                if (groupLog.date === todayStr) {
                    groupLog.loggedTasks.forEach(loggedTask => {
                        const workScope = project.workScopes.find(ws => ws.id === loggedTask.workScopeId);
                        const task = workScope?.tasks.find(t => t.id === loggedTask.taskId);

                        if (task && workScope) {
                             const qtyRemain = task.quantity != null ? task.quantity - (task.quantityDone || 0) : null;
                             logs.push({
                                id: `${groupLog.id}-${task.id}`,
                                isGroupLog: true,
                                groupLogId: groupLog.id,
                                date: groupLog.date,
                                timeIn: groupLog.timeIn,
                                timeOut: groupLog.timeOut,
                                hours: groupLog.hours,
                                users: groupLog.users,
                                taskName: task.name,
                                projectName: project.name,
                                projectId: project.id,
                                workScopeId: workScope.id,
                                workScopeName: workScope.name,
                                taskId: task.id,
                                quantityDone: loggedTask.quantityDone,
                                qtyRemain
                             });
                        }
                    });
                }
            });
        });

        // Sort logs by timeIn
        logs.sort((a, b) => a.timeIn.localeCompare(b.timeIn));

        return logs;
    }, [projects, selectedProjectId]);

    const projectSummaryData = useMemo(() => {
      return projects.map(project => {
          const tasks = project.workScopes?.flatMap(ws => ws.tasks) || [];
          const totalTasks = tasks.length;
          const completedTasks = tasks.filter(t => t.status === 'Done').length;
          const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
          
          const individualLoggedHours = tasks.reduce((acc, t) => acc + t.loggedHours, 0);
          const groupLoggedHours = (project.groupWorkLogs || []).reduce((acc, g) => acc + g.hours, 0);
          const totalLoggedHours = individualLoggedHours + groupLoggedHours;

          const overdueCount = tasks.filter(t => new Date(t.dueDate) < new Date() && t.status !== 'Done').length;

          return {
              id: project.id,
              name: project.name,
              clientName: project.clientName,
              totalTasks,
              completionPercentage,
              totalLoggedHours,
              overdueCount,
          };
      });
  }, [projects]);
    
    const totalTasks = allTasks.length;
    const totalCompletedTasks = allTasks.filter(t => t.status === 'Done').length;
    const totalIndividualLoggedHours = allTasks.reduce((acc, t) => acc + t.loggedHours, 0);
    const totalGroupLoggedHours = projects.reduce((acc, p) => acc + (p.groupWorkLogs || []).reduce((gAcc, g) => gAcc + g.hours, 0), 0);
    const totalLoggedHours = totalIndividualLoggedHours + totalGroupLoggedHours;


    if (isLoading) {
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
                            <p className="text-4xl font-bold">{totalLoggedHours.toFixed(1)}</p>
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
                                <TableHead className="text-right">Logged Hours</TableHead>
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
                                    <TableCell className="text-right">{project.totalLoggedHours.toFixed(1)}</TableCell>
                                    <TableCell className="text-right">{project.overdueCount}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <div className="flex justify-between items-center">
                        <div>
                            <CardTitle>Daily Work Log ({format(new Date(), 'MMM dd, yyyy')})</CardTitle>
                            <CardDescription>A summary of all work logged today.</CardDescription>
                        </div>
                        <div className="w-64">
                            <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Filter by project..." />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Projects</SelectItem>
                                    {projects.map(project => (
                                        <SelectItem key={project.id} value={project.id}>
                                            {project.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {dailyWorkLogs.length > 0 ? (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    {selectedProjectId === 'all' && <TableHead>Project</TableHead>}
                                    <TableHead>Scope</TableHead>
                                    <TableHead>Task</TableHead>
                                    <TableHead>Users</TableHead>
                                    <TableHead>Time</TableHead>
                                    <TableHead className="text-right">Hours</TableHead>
                                    <TableHead className="text-right">Qty Done</TableHead>
                                    <TableHead className="text-right">Qty Remain</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {dailyWorkLogs.map((log) => (
                                    <TableRow key={log.id}>
                                        {selectedProjectId === 'all' && (
                                            <TableCell className="font-medium">
                                                <Link href={`/projects/${log.projectId}`} className="hover:underline">{log.projectName}</Link>
                                            </TableCell>
                                        )}
                                        <TableCell>
                                            <Link href={`/projects/${log.projectId}/work-scopes/${log.workScopeId}`} className="hover:underline">
                                                {log.workScopeName}
                                            </Link>
                                        </TableCell>
                                        <TableCell>
                                             <Link href={`/projects/${log.projectId}/work-scopes/${log.workScopeId}/tasks/${log.taskId}`} className="hover:underline flex items-center gap-2">
                                                {log.taskName}
                                                {log.isGroupLog && <Badge variant="secondary" className="gap-1"><Users className="h-3 w-3"/> Group</Badge>}
                                            </Link>
                                        </TableCell>
                                        <TableCell>{(log.users || []).map(u => u.displayName).join(', ')}</TableCell>
                                        <TableCell>{log.timeIn} - {log.timeOut}</TableCell>
                                        <TableCell className="text-right">{log.hours.toFixed(2)}</TableCell>
                                        <TableCell className="text-right">{log.quantityDone ?? '-'}</TableCell>
                                        <TableCell className="text-right">{log.qtyRemain ?? '-'}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    ) : (
                         <p className="text-muted-foreground text-center py-4">
                            {selectedProjectId === 'all'
                                ? 'No work has been logged today.'
                                : 'No work has been logged for this project today.'}
                        </p>
                    )}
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
