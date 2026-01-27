'use client';

import { useState, useMemo } from 'react';
import { useProjects } from '@/context/projects-context';
import type { Project } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import GroupTaskForm from '@/components/projects/group-task-form';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function CreateSchedulePage() {
    const { projects, isLoading } = useProjects();
    const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

    const ongoingProjects = useMemo(() => {
        return projects.filter(project =>
            project.workScopes.some(ws =>
                ws.tasks.some(t => t.status === 'In Progress')
            )
        );
    }, [projects]);

    const selectedProject = projects.find(p => p.id === selectedProjectId);

    if (isLoading) {
        return (
            <div>
                <Skeleton className="h-8 w-36 mb-6" />
                <Card>
                    <CardHeader>
                        <Skeleton className="h-7 w-48" />
                        <Skeleton className="h-4 w-64 mt-2" />
                    </CardHeader>
                    <CardContent className="space-y-6 pt-6">
                        <Skeleton className="h-10 w-full" />
                    </CardContent>
                </Card>
            </div>
        );
    }
    
    if (selectedProject) {
        return <GroupTaskForm project={selectedProject} />;
    }

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/schedule">
                    <ArrowLeft />
                    Back to Schedule
                </Link>
            </Button>
            <Card className="max-w-2xl mx-auto">
                <CardHeader>
                    <CardTitle>Create Schedule</CardTitle>
                    <CardDescription>Select an ongoing project to log daily work for.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                         <Select onValueChange={setSelectedProjectId} disabled={ongoingProjects.length === 0}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select an ongoing project..." />
                            </SelectTrigger>
                            <SelectContent>
                                {ongoingProjects.length > 0 ? (
                                    ongoingProjects.map(project => (
                                        <SelectItem key={project.id} value={project.id}>
                                            {project.name}
                                        </SelectItem>
                                    ))
                                ) : (
                                    <div className="p-2 text-sm text-center text-muted-foreground">
                                        No ongoing projects found.
                                    </div>
                                )}
                            </SelectContent>
                        </Select>
                        <p className="text-sm text-muted-foreground">
                            You will be taken to the daily task logging form for the selected project.
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
