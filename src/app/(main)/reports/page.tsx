'use client';

import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { User, Building, FileText, Wrench, Users as UsersIcon } from 'lucide-react';
import Link from 'next/link';

const reportTypes = [
  {
    title: 'Report by Client',
    description: 'View project and AMC summaries for each client.',
    icon: Building,
    href: '/reports/by-client',
  },
  {
    title: 'Report by Staff User',
    description: 'Analyze workload and task completion for each staff member.',
    icon: User,
    href: '/reports/by-staff',
  },
  {
    title: 'Report by User',
    description: 'View a detailed report of all activities for a specific user.',
    icon: UsersIcon,
    href: '/reports/by-user',
  },
  {
    title: 'Project Reports',
    description: 'General reports on project status, progress, and overdue tasks.',
    icon: FileText,
    href: '/reports/projects',
  },
  {
    title: 'AMC Reports',
    description: 'View reports related to Annual Maintenance Contracts.',
    icon: Wrench,
    href: '/reports/amc',
  },
];

export default function ReportsPage() {
    return (
        <div>
            <h1 className="text-3xl font-headline font-bold mb-6">Reports</h1>
            <div className="grid gap-6 md:grid-cols-2">
                {reportTypes.map((report) => (
                    <Link href={report.href} key={report.title} className="block">
                        <Card className="hover:bg-muted/50 transition-colors h-full">
                            <CardHeader className="flex flex-row items-center gap-4">
                                <report.icon className="h-8 w-8 text-muted-foreground" />
                                <div>
                                    <CardTitle>{report.title}</CardTitle>
                                    <CardDescription>{report.description}</CardDescription>
                                </div>
                            </CardHeader>
                        </Card>
                    </Link>
                ))}
            </div>
        </div>
    );
}
