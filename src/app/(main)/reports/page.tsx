'use client';

import { useProjects } from '@/context/projects-context';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import Link from 'next/link';
import { Progress } from '@/components/ui/progress';
import { AlertTriangle } from 'lucide-react';
import type { Task, WorkLog } from '@/lib/types';


const RADIAN = Math.PI / 180;
const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, index, name }: any) => {
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);

  if (percent * 100 < 5) return null;

  return (
    <text x={x} y={y} fill="white" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central">
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
};


export default function ReportsPage() {
    const { projects, isLoading } = useProjects();

    const allTasks = useMemo(() => {
        return projects.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []);
    }, [projects]);
    
    const overdueTasks = useMemo(() => {
        const now = new Date();
        return allTasks.filter(t => new Date(t.dueDate) < now && t.status !== 'Done');
    }, [allTasks]);

    const dailyWorkLogs = useMemo(() => {
        const todayStr = format(new Date(), 'yyyy-MM-dd');
        const logs: (WorkLog & { taskName: string; projectName: string; projectId: string; workScopeId: string, taskId: string })[] = [];

        projects.forEach(project => {
            (project.workScopes || []).forEach(ws => {
                (ws.tasks || []).forEach(task => {
                    (task.workLogs || []).forEach(log => {
                        if (log.date === todayStr) {
                            logs.push({
                                ...log,
                                taskName: task.name,
                                projectName: project.name,
                                projectId: project.id,
                                workScopeId: ws.id,
                                taskId: task.id
                            });
                        }
                    });
                });
            });
        });
        return logs;
    }, [projects]);

    const taskStatusData = useMemo(() => {
        const statuses: { [key in Task['status']]: number } = { 'To-do': 0, 'In Progress': 0, 'Done': 0 };
        allTasks.forEach(task => {
        statuses[task.status]++;
        });
        return [
            { name: 'To-do', value: statuses['To-do'] },
            { name: 'In Progress', value: statuses['In Progress'] },
            { name: 'Done', value: statuses['Done'] },
        ].filter(d => d.value > 0);
    }, [allTasks]);

    const taskPriorityData = useMemo(() => {
        const priorities: { [key in Task['priority']]: number } = { 'Low': 0, 'Medium': 0, 'High': 0 };
        allTasks.forEach(task => {
        priorities[task.priority]++;
        });
        return [
            { name: 'Low', value: priorities['Low'] },
            { name: 'Medium', value: priorities['Medium'] },
            { name: 'High', value: priorities['High'] },
        ].filter(d => d.value > 0);
    }, [allTasks]);

    const projectSummaryData = useMemo(() => {
      return projects.map(project => {
          const tasks = project.workScopes?.flatMap(ws => ws.tasks) || [];
          const totalTasks = tasks.length;
          const completedTasks = tasks.filter(t => t.status === 'Done').length;
          const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
          const totalLoggedHours = tasks.reduce((acc, t) => acc + t.loggedHours, 0);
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

    const statusColors = {
        'To-do': 'hsl(var(--muted-foreground) / 0.7)',
        'In Progress': 'hsl(var(--chart-4))',
        'Done': 'hsl(var(--chart-1))',
    };

    const priorityColors = {
        'Low': 'hsl(var(--chart-2))',
        'Medium': 'hsl(var(--chart-4))',
        'High': 'hsl(var(--destructive))',
    };
    
    const totalTasks = allTasks.length;
    const totalCompletedTasks = allTasks.filter(t => t.status === 'Done').length;
    const totalLoggedHours = allTasks.reduce((acc, t) => acc + t.loggedHours, 0);

    if (isLoading) {
        return (
        <div>
            <h1 className="text-3xl font-headline font-bold mb-6">Reports</h1>
            <div className="space-y-6">
                <Skeleton className="h-48 w-full" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Skeleton className="h-72 w-full" />
                    <Skeleton className="h-72 w-full" />
                </div>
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

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                 <Card>
                    <CardHeader>
                        <CardTitle>Tasks by Status</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="w-full h-72">
                            <ResponsiveContainer>
                                <PieChart>
                                <Pie
                                    data={taskStatusData}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={false}
                                    label={renderCustomizedLabel}
                                    outerRadius={100}
                                    fill="#8884d8"
                                    dataKey="value"
                                >
                                    {taskStatusData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={statusColors[entry.name as keyof typeof statusColors]} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    contentStyle={{
                                        background: "hsl(var(--card))",
                                        border: "1px solid hsl(var(--border))",
                                        borderRadius: "var(--radius)",
                                    }}
                                />
                                <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Tasks by Priority</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="w-full h-72">
                            <ResponsiveContainer>
                                <PieChart>
                                <Pie
                                    data={taskPriorityData}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={false}
                                    label={renderCustomizedLabel}
                                    outerRadius={100}
                                    fill="#8884d8"
                                    dataKey="value"
                                >
                                    {taskPriorityData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={priorityColors[entry.name as keyof typeof priorityColors]} />
                                    ))}
                                </Pie>
                                 <Tooltip
                                    contentStyle={{
                                        background: "hsl(var(--card))",
                                        border: "1px solid hsl(var(--border))",
                                        borderRadius: "var(--radius)",
                                    }}
                                />
                                <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                </Card>
            </div>
            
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
                    <CardTitle>Daily Work Log ({format(new Date(), 'MMM dd, yyyy')})</CardTitle>
                    <CardDescription>A summary of all work logged today across all projects.</CardDescription>
                </CardHeader>
                <CardContent>
                    {dailyWorkLogs.length > 0 ? (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Project</TableHead>
                                    <TableHead>Task</TableHead>
                                    <TableHead>Employees</TableHead>
                                    <TableHead>Time</TableHead>
                                    <TableHead className="text-right">Hours</TableHead>
                                    <TableHead className="text-right">Qty Done</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {dailyWorkLogs.map((log) => (
                                    <TableRow key={log.id}>
                                        <TableCell className="font-medium">
                                            <Link href={`/projects/${log.projectId}`} className="hover:underline">{log.projectName}</Link>
                                        </TableCell>
                                        <TableCell>
                                             <Link href={`/projects/${log.projectId}/work-scopes/${log.workScopeId}/tasks/${log.taskId}`} className="hover:underline">
                                                {log.taskName}
                                            </Link>
                                        </TableCell>
                                        <TableCell>{(log.employees || []).map(e => e.name).join(', ')}</TableCell>
                                        <TableCell>{log.timeIn} - {log.timeOut}</TableCell>
                                        <TableCell className="text-right">{log.hours.toFixed(2)}</TableCell>
                                        <TableCell className="text-right">{log.quantityDone ?? '-'}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    ) : (
                        <p className="text-muted-foreground text-center py-4">No work has been logged today.</p>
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
