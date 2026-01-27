'use client';

import { useProjects } from '@/context/projects-context';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import type { Task, ProjectMember, UserProfile } from '@/lib/types';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';


type UpcomingTask = Task & {
    projectName: string;
    projectId: string;
    workScopeId: string;
    assignedDesigners: ProjectMember[];
};

export default function SchedulePage() {
    const { projects, isLoading: isProjectsLoading } = useProjects();
    const firestore = useFirestore();

    const usersCollection = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'users');
    }, [firestore]);
    const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

    const isLoading = isProjectsLoading || isUsersLoading;

    const designerSchedule = useMemo(() => {
        if (isLoading || !projects || !allUsers) return [];

        const designers = allUsers.filter(u => u.jobTitle === 'Designer');
        const designerIds = new Set(designers.map(d => d.uid));

        const upcomingTasks: UpcomingTask[] = [];

        projects.forEach(project => {
            const projectDesigners = project.members.filter(m => designerIds.has(m.uid));

            if (projectDesigners.length > 0) {
                project.workScopes?.forEach(ws => {
                    ws.tasks?.forEach(task => {
                        if (task.status !== 'Done') {
                            upcomingTasks.push({
                                ...task,
                                projectName: project.name,
                                projectId: project.id,
                                workScopeId: ws.id,
                                assignedDesigners: projectDesigners,
                            });
                        }
                    });
                });
            }
        });

        // Sort by due date, soonest first
        return upcomingTasks.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    }, [projects, allUsers, isLoading]);

    if (isLoading) {
        return (
            <div>
                <h1 className="text-3xl font-headline font-bold mb-6">Design Work Schedule</h1>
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
            <h1 className="text-3xl font-headline font-bold mb-6">Design Work Schedule</h1>
            <Card>
                <CardHeader>
                    <CardTitle>Upcoming Tasks for Designers</CardTitle>
                    <CardDescription>A schedule of upcoming tasks for designing staff based on project due dates.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Due Date</TableHead>
                                <TableHead>Task</TableHead>
                                <TableHead>Project</TableHead>
                                <TableHead>Assigned Designers</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {designerSchedule.length > 0 ? (
                                designerSchedule.map(task => (
                                    <TableRow key={task.id}>
                                        <TableCell>{task.dueDate ? format(new Date(task.dueDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                                        <TableCell>
                                            <Link href={`/projects/${task.projectId}/work-scopes/${task.workScopeId}/tasks/${task.id}`} className="text-primary hover:underline">
                                                {task.name}
                                            </Link>
                                        </TableCell>
                                        <TableCell>
                                            <Link href={`/projects/${task.projectId}`} className="text-primary hover:underline">
                                                {task.projectName}
                                            </Link>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center space-x-2">
                                                <TooltipProvider>
                                                    {task.assignedDesigners.map(designer => (
                                                        <Tooltip key={designer.uid}>
                                                            <TooltipTrigger>
                                                                <Avatar className="h-8 w-8">
                                                                    <AvatarFallback>
                                                                        {designer.displayName?.charAt(0) || designer.email.charAt(0)}
                                                                    </AvatarFallback>
                                                                </Avatar>
                                                            </TooltipTrigger>
                                                            <TooltipContent>
                                                                <p>{designer.displayName || designer.email}</p>
                                                            </TooltipContent>
                                                        </Tooltip>
                                                    ))}
                                                </TooltipProvider>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center text-muted-foreground h-24">
                                        No upcoming tasks for designers.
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
