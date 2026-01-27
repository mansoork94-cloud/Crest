'use client';

import { useProjects } from '@/context/projects-context';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import type { GroupWorkLog } from '@/lib/types';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

type WorkScheduleItem = GroupWorkLog & {
    projectName: string;
    projectId: string;
};

export default function WorkSchedulePage() {
    const { projects, isLoading } = useProjects();

    const workSchedule = useMemo(() => {
        if (isLoading || !projects) return [];

        const allLogs: WorkScheduleItem[] = [];

        projects.forEach(project => {
            project.groupWorkLogs?.forEach(log => {
                allLogs.push({
                    ...log,
                    projectName: project.name,
                    projectId: project.id,
                });
            });
        });

        // Sort by date, most recent first
        return allLogs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [projects, isLoading]);

    if (isLoading) {
        return (
            <div>
                <h1 className="text-3xl font-headline font-bold mb-6">Work Schedule</h1>
                <Card>
                    <CardHeader>
                        <Skeleton className="h-7 w-48" />
                        <Skeleton className="h-4 w-64 mt-2" />
                    </CardHeader>
                    <CardContent className="space-y-4 pt-6">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div>
            <h1 className="text-3xl font-headline font-bold mb-6">Work Schedule</h1>
            <Card>
                <CardHeader>
                    <CardTitle>Daily Work Logs</CardTitle>
                    <CardDescription>A complete log of all daily work sessions across all projects.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Project</TableHead>
                                <TableHead>Users</TableHead>
                                <TableHead>Time</TableHead>
                                <TableHead>Hours Logged</TableHead>
                                <TableHead>Tasks Logged</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {workSchedule.length > 0 ? (
                                workSchedule.map(log => (
                                    <TableRow key={log.id}>
                                        <TableCell>{log.date ? format(new Date(log.date), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                                        <TableCell>
                                            <Link href={`/projects/${log.projectId}`} className="text-primary hover:underline">
                                                {log.projectName}
                                            </Link>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center space-x-2">
                                                <TooltipProvider>
                                                    {log.users.map(user => (
                                                        <Tooltip key={user.uid}>
                                                            <TooltipTrigger>
                                                                <Avatar className="h-8 w-8">
                                                                    <AvatarFallback>
                                                                        {user.displayName?.charAt(0) || '?'}
                                                                    </AvatarFallback>
                                                                </Avatar>
                                                            </TooltipTrigger>
                                                            <TooltipContent>
                                                                <p>{user.displayName}</p>
                                                            </TooltipContent>
                                                        </Tooltip>
                                                    ))}
                                                </TooltipProvider>
                                            </div>
                                        </TableCell>
                                        <TableCell>{log.timeIn} - {log.timeOut}</TableCell>
                                        <TableCell>{log.hours.toFixed(2)}</TableCell>
                                        <TableCell>{log.loggedTasks.length}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center text-muted-foreground h-24">
                                        No work has been logged yet.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
