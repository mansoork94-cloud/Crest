'use client';

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { TimeAttendance, UserProfile } from '@/lib/types';
import { format } from 'date-fns';

export default function AttendancePage() {
    const firestore = useFirestore();

    const attendanceCollection = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'timeAttendance');
    }, [firestore]);
    const { data: attendances, isLoading: isAttendancesLoading } = useCollection<TimeAttendance>(attendanceCollection);

    const usersCollection = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'users');
    }, [firestore]);
    const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

    const isLoading = isAttendancesLoading || isUsersLoading;

    const enrichedAttendances = useMemo(() => {
        if (!attendances || !users) return [];
        return attendances.map(att => {
            const user = users.find(u => u.uid === att.userId);
            return {
                ...att,
                userName: user?.displayName || user?.email || 'Unknown User',
            };
        }).sort((a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime());
    }, [attendances, users]);

    if (isLoading) {
        return (
            <div>
                <h1 className="text-3xl font-headline font-bold mb-6">Attendance</h1>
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
            <h1 className="text-3xl font-headline font-bold mb-6">Attendance</h1>
            <Card>
                <CardHeader>
                    <CardTitle>Attendance Records</CardTitle>
                    <CardDescription>A log of all user check-ins and check-outs.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>User</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead>Check-in Time</TableHead>
                                <TableHead>Check-out Time</TableHead>
                                <TableHead>Duration</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {enrichedAttendances.length > 0 ? (
                                enrichedAttendances.map(att => {
                                    let duration = 'N/A';
                                    if (att.checkInTime && att.checkOutTime) {
                                        const checkIn = new Date(att.checkInTime);
                                        const checkOut = new Date(att.checkOutTime);
                                        const diffMs = checkOut.getTime() - checkIn.getTime();
                                        const hours = Math.floor(diffMs / 3600000);
                                        const minutes = Math.floor((diffMs % 3600000) / 60000);
                                        duration = `${hours}h ${minutes}m`;
                                    }

                                    return (
                                        <TableRow key={att.id}>
                                            <TableCell className="font-medium">{att.userName}</TableCell>
                                            <TableCell>{format(new Date(att.date), 'PPP')}</TableCell>
                                            <TableCell>{format(new Date(att.checkInTime), 'p')}</TableCell>
                                            <TableCell>{att.checkOutTime ? format(new Date(att.checkOutTime), 'p') : 'Still checked in'}</TableCell>
                                            <TableCell>{duration}</TableCell>
                                        </TableRow>
                                    );
                                })
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24">No attendance records found.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
