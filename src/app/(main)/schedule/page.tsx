'use client';

import { useProjects } from '@/context/projects-context';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import type { Task, ProjectMember, Project } from '@/lib/types';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { UserPlus, PlusCircle } from 'lucide-react';
import AssignProjectMembersDialog from '@/components/schedule/assign-project-members-dialog';
import CreateScheduleDialog from '@/components/schedule/create-schedule-dialog';
import { useAuth } from '@/firebase';


type UpcomingTask = Task & {
    projectName: string;
    projectId: string;
    workScopeId: string;
    workScopeName: string;
    projectMembers: ProjectMember[];
};

export default function SchedulePage() {
    const { projects, isLoading } = useProjects();
    const { profile } = useAuth();
    const [editingProject, setEditingProject] = useState<Project | null>(null);
    const [showCreateScheduleDialog, setShowCreateScheduleDialog] = useState(false);

    const isManagerOrAdmin = useMemo(() => {
        if (!profile) return false;
        return profile.role === 'admin' || profile.role === 'manager';
    }, [profile]);

    const upcomingWork = useMemo(() => {
        if (isLoading || !projects) return [];

        const allUpcomingTasks: UpcomingTask[] = [];

        projects.forEach(project => {
            (project.workScopes || []).forEach(ws => {
                (ws.tasks || []).forEach(task => {
                    if (task.status === 'In Progress') {
                        allUpcomingTasks.push({
                            ...task,
                            projectName: project.name,
                            projectId: project.id,
                            workScopeId: ws.id,
                            workScopeName: ws.name,
                            projectMembers: project.members || [],
                        });
                    }
                });
            });
        });

        // Sort by due date, soonest first
        return allUpcomingTasks.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    }, [projects, isLoading]);

    if (isLoading) {
        return (
            <div>
                <div className="flex justify-between items-center mb-6">
                    <h1 className="text-3xl font-headline font-bold">Design Work Schedule</h1>
                    <Skeleton className="h-10 w-[180px]" />
                </div>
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
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-3xl font-headline font-bold">Design Work Schedule</h1>
                <Button onClick={() => setShowCreateScheduleDialog(true)}>
                    <PlusCircle />
                    Create Schedule
                </Button>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Ongoing Tasks</CardTitle>
                    <CardDescription>A schedule of all tasks currently in progress across all projects.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Due Date</TableHead>
                                <TableHead>Task</TableHead>
                                <TableHead>Work Scope</TableHead>
                                <TableHead>Project</TableHead>
                                <TableHead>Project Members</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {upcomingWork.length > 0 ? (
                                upcomingWork.map(task => {
                                    const project = projects.find(p => p.id === task.projectId);
                                    return (
                                        <TableRow key={task.id}>
                                            <TableCell>{task.dueDate ? format(new Date(task.dueDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                                            <TableCell>
                                                <Link href={`/projects/${task.projectId}/work-scopes/${task.workScopeId}/tasks/${task.id}`} className="text-primary hover:underline">
                                                    {task.name}
                                                </Link>
                                            </TableCell>
                                            <TableCell>
                                                <Link href={`/projects/${task.projectId}/work-scopes/${task.workScopeId}`} className="text-primary hover:underline">
                                                    {task.workScopeName}
                                                </Link>
                                            </TableCell>
                                            <TableCell>
                                                <Link href={`/projects/${task.projectId}`} className="text-primary hover:underline">
                                                    {task.projectName}
                                                </Link>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center -space-x-2">
                                                    <TooltipProvider>
                                                        {(task.projectMembers || []).slice(0, 3).map(member => (
                                                            <Tooltip key={member.uid}>
                                                                <TooltipTrigger>
                                                                    <Avatar className="h-8 w-8 border-2 border-background">
                                                                        <AvatarFallback>
                                                                            {member.displayName?.charAt(0) || member.email.charAt(0)}
                                                                        </AvatarFallback>
                                                                    </Avatar>
                                                                </TooltipTrigger>
                                                                <TooltipContent>
                                                                    <p>{member.displayName || member.email}</p>
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        ))}
                                                        {task.projectMembers.length > 3 && (
                                                            <Tooltip>
                                                                <TooltipTrigger>
                                                                    <Avatar className="h-8 w-8 border-2 border-background">
                                                                        <AvatarFallback>+{task.projectMembers.length - 3}</AvatarFallback>
                                                                    </Avatar>
                                                                </TooltipTrigger>
                                                                <TooltipContent>
                                                                    <p>{task.projectMembers.slice(3).map(m => m.displayName || m.email).join(', ')}</p>
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        )}
                                                    </TooltipProvider>
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {isManagerOrAdmin && (
                                                    <Button variant="ghost" size="icon" onClick={() => setEditingProject(project || null)}>
                                                        <UserPlus />
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center text-muted-foreground h-24">
                                        No tasks are currently in progress.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <AssignProjectMembersDialog
                project={editingProject}
                open={!!editingProject}
                onOpenChange={(isOpen) => { if (!isOpen) setEditingProject(null); }}
            />
            <CreateScheduleDialog
                open={showCreateScheduleDialog}
                onOpenChange={setShowCreateScheduleDialog}
            />
        </div>
    );
}
