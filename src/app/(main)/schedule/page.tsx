'use client';

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import type { Schedule } from '@/lib/types';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { PlusCircle } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';

export default function SchedulePage() {
    const firestore = useFirestore();

    const schedulesCollection = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'schedules');
    }, [firestore]);

    const { data: schedules, isLoading } = useCollection<Schedule>(schedulesCollection);

    const sortedSchedules = useMemo(() => {
        if (!schedules) return [];
        // Sort by date, most recent first
        return [...schedules].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [schedules]);

    if (isLoading) {
        return (
            <div>
                 <div className="flex justify-between items-center mb-6">
                    <h1 className="text-3xl font-headline font-bold">Schedule</h1>
                    <Skeleton className="h-10 w-44" />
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
                <h1 className="text-3xl font-headline font-bold">Schedule</h1>
                <Button asChild>
                  <Link href="/schedule/new">
                    <PlusCircle />
                    Create Schedule Entry
                  </Link>
                </Button>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Saved Schedules</CardTitle>
                    <CardDescription>A list of all saved daily schedules.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Created By</TableHead>
                                <TableHead>Created At</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortedSchedules.length > 0 ? (
                                sortedSchedules.map(schedule => (
                                    <TableRow key={schedule.id}>
                                        <TableCell>
                                            <Link href={`/schedule/new?date=${schedule.date}`} className="font-medium text-primary hover:underline">
                                                {format(new Date(schedule.date), 'PPP')}
                                            </Link>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Avatar className="h-8 w-8">
                                                    <AvatarFallback>
                                                        {schedule.createdBy.displayName?.charAt(0) || '?'}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <span>{schedule.createdBy.displayName}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>{format(new Date(schedule.createdAt), 'PP p')}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={3} className="text-center text-muted-foreground h-24">
                                        No schedules have been saved yet.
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
