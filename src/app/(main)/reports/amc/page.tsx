'use client';

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { PPMReport, AMC } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { useRouter } from 'next/navigation';

export default function AmcReportsPage() {
    const firestore = useFirestore();
    const router = useRouter();

    const reportsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'ppm-reports') : null), [firestore]);
    const { data: reports, isLoading: isReportsLoading } = useCollection<PPMReport>(reportsCollection);

    const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
    const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

    const isLoading = isReportsLoading || isAmcsLoading;

    const enrichedReports = useMemo(() => {
        if (!reports || !amcs) return [];

        return reports
            .map(report => {
                const amc = amcs.find(a => a.id === report.amcId);
                if (!amc) return null;

                const visit = amc.ppmVisits?.find(v => v.id === report.visitId);
                if (!visit) return null;

                return {
                    ...report,
                    amcName: amc.name,
                    clientName: amc.clientName,
                    visitDate: visit.scheduledDate,
                    technicians: visit.members?.map(m => m.displayName).join(', ') || 'N/A'
                };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null)
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }, [reports, amcs]);

    if (isLoading) {
        return (
            <div>
                <Skeleton className="h-8 w-36 mb-6" />
                <Card>
                    <CardHeader>
                        <Skeleton className="h-7 w-48" />
                        <Skeleton className="h-4 w-64 mt-2" />
                    </CardHeader>
                    <CardContent className="space-y-4 pt-6">
                        <Skeleton className="h-12 w-full" />
                        <Skeleton className="h-12 w-full" />
                        <Skeleton className="h-12 w-full" />
                    </CardContent>
                </Card>
            </div>
        );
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
                    <CardTitle>AMC Reports</CardTitle>
                    <CardDescription>A list of all generated PPM reports.</CardDescription>
                </CardHeader>
                <CardContent>
                   <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Report Date</TableHead>
                                <TableHead>AMC Name</TableHead>
                                <TableHead>Client Name</TableHead>
                                <TableHead>Visit Date</TableHead>
                                <TableHead>Technicians</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {enrichedReports.length > 0 ? (
                                enrichedReports.map(report => (
                                    <TableRow 
                                        key={report.id}
                                        onClick={() => router.push(`/amc/${report.amcId}/ppm/${report.visitId}/report/${report.id}`)}
                                        className="cursor-pointer"
                                    >
                                        <TableCell>{format(new Date(report.createdAt), 'PPP')}</TableCell>
                                        <TableCell className="font-medium">{report.amcName}</TableCell>
                                        <TableCell>{report.clientName}</TableCell>
                                        <TableCell>{format(new Date(report.visitDate), 'PPP')}</TableCell>
                                        <TableCell>{report.technicians}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24">No PPM reports found.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                   </Table>
                </CardContent>
            </Card>
        </div>
    );
}
