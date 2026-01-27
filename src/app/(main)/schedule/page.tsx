'use client';

import { useProjects } from '@/context/projects-context';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import type { GroupWorkLog } from '@/lib/types';

type ScheduledWork = GroupWorkLog & {
    projectName: string;
    projectId: string;
};

export default function SchedulePage() {
    const { projects, isLoading } = useProjects();

    const allWorkLogs = useMemo(() => {
        if (!projects) return [];
        const logs: ScheduledWork[] = [];
        projects.forEach(project => {
            if (project.groupWorkLogs) {
                project.groupWorkLogs.forEach(log => {
                    logs.push({
                        ...log,
                        projectName: project.name,
                        projectId: project.id,
                    });
                });
            }
        });
        // Sort by date, most recent first
        return logs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [projects]);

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
                    <CardDescription>A list of all daily work logged across all projects.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Project</TableHead>
                                <TableHead>Users</TableHead>
                                <TableHead>Hours</TableHead>
                                <TableHead>Tasks</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {allWorkLogs.length > 0 ? (
                                allWorkLogs.map(log => (
                                    <TableRow key={log.id}>
                                        <TableCell>{log.date ? format(new Date(log.date), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                                        <TableCell>
                                            <Link href={`/projects/${log.projectId}`} className="text-primary hover:underline">
                                                {log.projectName}
                                            </Link>
                                        </TableCell>
                                        <TableCell>{log.users.map(u => u.displayName).join(', ')}</TableCell>
                                        <TableCell>{log.hours.toFixed(2)}</TableCell>
                                        <TableCell>{log.loggedTasks.length}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center text-muted-foreground">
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
