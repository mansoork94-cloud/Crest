'use client';

import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { AMC, PPMVisit } from '@/lib/types';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';

type ScheduledVisit = PPMVisit & {
    amcId: string;
    clientName: string;
};

export default function SchedulePage() {
    const firestore = useFirestore();

    const amcCollection = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'amcs');
    }, [firestore]);

    const { data: amcs, isLoading } = useCollection<AMC>(amcCollection);

    const allVisits = useMemo(() => {
        if (!amcs) return [];
        const visits: ScheduledVisit[] = [];
        amcs.forEach(amc => {
            if (amc.ppmVisits) {
                amc.ppmVisits.forEach(visit => {
                    if (visit.status === 'Scheduled') {
                        visits.push({
                            ...visit,
                            amcId: amc.id,
                            clientName: amc.clientName,
                        });
                    }
                });
            }
        });
        // Sort by scheduled date
        return visits.sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
    }, [amcs]);

    if (isLoading) {
        return (
            <div>
                <h1 className="text-3xl font-headline font-bold mb-6">Schedule</h1>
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
            <h1 className="text-3xl font-headline font-bold mb-6">PPM Schedule</h1>
            <Card>
                <CardHeader>
                    <CardTitle>Upcoming Scheduled Visits</CardTitle>
                    <CardDescription>A list of all scheduled PPM visits across all contracts.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Scheduled Date</TableHead>
                                <TableHead>Client</TableHead>
                                <TableHead>Contract</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {allVisits.length > 0 ? (
                                allVisits.map(visit => (
                                    <TableRow key={visit.id}>
                                        <TableCell>{visit.scheduledDate ? format(new Date(visit.scheduledDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                                        <TableCell>{visit.clientName}</TableCell>
                                        <TableCell>
                                            <Link href={`/amc/${visit.amcId}`} className="text-primary hover:underline">
                                                View AMC
                                            </Link>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                                        No upcoming scheduled visits found.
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
