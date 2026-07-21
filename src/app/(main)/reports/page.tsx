'use client';

import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { User, Building, FileText, Wrench, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/firebase';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';

const reportTypes = [
  {
    title: 'Report by Client',
    description: 'View project and AMC summaries for each client.',
    icon: Building,
    href: '/reports/by-client',
    roles: ['admin', 'manager', 'office-staff'],
  },
  {
    title: 'Report by Staff User',
    description: 'Analyze workload and task completion for each staff member.',
    icon: User,
    href: '/reports/by-staff',
    roles: ['admin', 'manager', 'office-staff'],
  },
  {
    title: 'Sales Activity',
    description: 'Monitor follow-ups, conversion rates, and sales interactions.',
    icon: TrendingUp,
    href: '/reports/sales',
    roles: ['admin', 'manager', 'sales'],
  },
  {
    title: 'Project Reports',
    description: 'General reports on project status, progress, and overdue tasks.',
    icon: FileText,
    href: '/reports/projects',
    roles: ['admin', 'manager', 'office-staff'],
  },
  {
    title: 'AMC Reports',
    description: 'View reports related to Annual Maintenance Contracts.',
    icon: Wrench,
    href: '/reports/amc',
    roles: ['admin', 'manager', 'office-staff'],
  },
];

export default function ReportsPage() {
    const { profile } = useAuth();

    const visibleReports = useMemo(() => {
        if (!profile) return [];
        return reportTypes.filter(report => report.roles.includes(profile.role));
    }, [profile]);

    return (
        <div>
            <h1 className="text-3xl font-headline font-bold mb-6">Reports</h1>
            <div className="grid gap-6 md:grid-cols-2">
                {visibleReports.map((report) => (
                    <Link href={report.href} key={report.title} className="block">
                        <Card className="hover:bg-muted/50 transition-colors h-full">
                            <CardHeader className="flex flex-row items-center gap-4">
                                <report.icon className="h-8 w-8 text-muted-foreground" />
                                {report.title === 'Sales Activity' && (
                                  <Badge variant="outline" className="text-[8px] h-4 uppercase font-black bg-primary/5 text-primary border-primary/20">
                                    Sales Only
                                  </Badge>
                                )}
                                <div>
                                    <CardTitle>{report.title}</CardTitle>
                                    <CardDescription>{report.description}</CardDescription>
                                </div>
                            </CardHeader>
                        </Card>
                    </Link>
                ))}
                {visibleReports.length === 0 && (
                    <p className="text-muted-foreground italic col-span-2 py-12 text-center">
                        No reports are currently available for your account level.
                    </p>
                )}
            </div>
        </div>
    );
}
