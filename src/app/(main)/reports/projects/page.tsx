'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useRouter } from 'next/navigation';

export default function ProjectReportsPage() {
    const { projects, isLoading } = useProjects();
    const [selectedProjectId, setSelectedProjectId] = useState<string>('');
    const router = useRouter();

    const handleViewReport = () => {
        if (selectedProjectId) {
            router.push(`/reports/projects/${selectedProjectId}`);
        }
    }

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/reports">
                    <ArrowLeft />
                    Back to Reports
                </Link>
            </Button>
            <Card>
                <CardHeader>
                    <CardTitle>Project Reports</CardTitle>
                    <CardDescription>Select a project to view its detailed report.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-start gap-4">
                    <Select value={selectedProjectId} onValueChange={setSelectedProjectId} disabled={isLoading}>
                        <SelectTrigger className="w-full max-w-sm">
                            <SelectValue placeholder={isLoading ? 'Loading projects...' : 'Select a project'} />
                        </SelectTrigger>
                        <SelectContent>
                            {projects.map(project => (
                                <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button onClick={handleViewReport} disabled={!selectedProjectId}>
                        <FileText className="mr-2 h-4 w-4" />
                        Generate Report
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}
