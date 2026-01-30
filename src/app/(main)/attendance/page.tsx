'use client';

import { useMemo, useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { useFirestore, useCollection, useMemoFirebase, useAuth, addDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import type { TimeAttendance, UserProfile } from '@/lib/types';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Clock4 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export default function AttendancePage() {
    const firestore = useFirestore();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const { toast } = useToast();
    const [now, setNow] = useState(new Date());

    // --- Logic for non-admin users ---
    const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  
    const myAttendanceQuery = useMemoFirebase(() => {
        if (!firestore || !profile || (profile.role !== 'staff' && profile.role !== 'user')) return null;
        return query(collection(firestore, 'timeAttendance'), where('userId', '==', profile.uid));
    }, [firestore, profile]);

    const { data: myAttendances, isLoading: isMyAttendancesLoading } = useCollection<TimeAttendance>(myAttendanceQuery);
    
    const latestAttendance = useMemo(() => {
        if (!myAttendances || myAttendances.length === 0) return null;
        const todayAttendance = myAttendances.filter(att => att.date === todayStr);
        if (todayAttendance.length === 0) return null;
        return [...todayAttendance].sort((a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime())[0];
    }, [myAttendances, todayStr]);

    const isCheckedIn = latestAttendance && !latestAttendance.checkOutTime;

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 1000); // update every second
        return () => clearInterval(timer);
    }, []);

    const handleCheckIn = () => {
        if (!firestore || !profile) return;
        if (!navigator.geolocation) {
            toast({
                variant: 'destructive',
                title: 'Geolocation not supported',
                description: 'Your browser does not support geolocation.',
            });
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                const newAttendance = {
                    userId: profile.uid,
                    checkInTime: new Date().toISOString(),
                    date: todayStr,
                    checkInLatitude: latitude,
                    checkInLongitude: longitude,
                };
                addDocumentNonBlocking(collection(firestore, 'timeAttendance'), newAttendance);
                toast({ title: "Checked In", description: `You checked in at ${format(new Date(), 'p')}`});
            },
            (error) => {
                toast({
                    variant: 'destructive',
                    title: 'Location Error',
                    description: `Could not get location: ${error.message}. Please check your browser permissions. Check-in aborted.`,
                });
            }
        );
    };

    const handleCheckOut = () => {
        if (!firestore || !latestAttendance) return;

        if (!navigator.geolocation) {
            toast({
                variant: 'destructive',
                title: 'Geolocation not supported',
                description: 'Your browser does not support geolocation.',
            });
            return;
        }
    
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                updateDocumentNonBlocking(doc(firestore, 'timeAttendance', latestAttendance.id), {
                    checkOutTime: new Date().toISOString(),
                    checkOutLatitude: latitude,
                    checkOutLongitude: longitude,
                });
                toast({ title: "Checked Out", description: `You checked out at ${format(new Date(), 'p')}`});
            },
            (error) => {
                 toast({
                    variant: 'destructive',
                    title: 'Location Error',
                    description: `Could not get location: ${error.message}. Please check your browser permissions. Check-out aborted.`,
                });
            }
        );
    };

    // --- Logic for admin/manager users ---
    const allAttendanceCollection = useMemoFirebase(() => {
        if (!firestore || !profile || (profile.role !== 'admin' && profile.role !== 'manager')) return null;
        return collection(firestore, 'timeAttendance');
    }, [firestore, profile]);
    const { data: allAttendances, isLoading: isAllAttendancesLoading } = useCollection<TimeAttendance>(allAttendanceCollection);

    const usersCollection = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'users');
    }, [firestore]);
    const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

    const isLoading = isAuthLoading || isMyAttendancesLoading || isAllAttendancesLoading || isUsersLoading;

    const enrichedAttendances = useMemo(() => {
        if (!allAttendances || !users) return [];
        return allAttendances.map(att => {
            const user = users.find(u => u.uid === att.userId);
            return {
                ...att,
                userName: user?.displayName || user?.email || 'Unknown User',
            };
        }).sort((a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime());
    }, [allAttendances, users]);
    
    const mySortedAttendances = useMemo(() => {
        if (!myAttendances) return [];
        return [...myAttendances].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [myAttendances]);

    if (isLoading) {
        return (
            <div>
                <h1 className="text-3xl font-headline font-bold mb-6">Attendance</h1>
                <Card>
                    <CardHeader><Skeleton className="h-7 w-48" /></CardHeader>
                    <CardContent className="space-y-4 pt-6"><Skeleton className="h-48 w-full" /></CardContent>
                </Card>
            </div>
        );
    }
    
    if (profile?.role === 'admin' || profile?.role === 'manager') {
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
                                    <TableHead>Check-in Location</TableHead>
                                    <TableHead>Check-out Time</TableHead>
                                    <TableHead>Check-out Location</TableHead>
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
                                                <TableCell>
                                                    {att.checkInLatitude && att.checkInLongitude ? (
                                                        <a href={`https://www.google.com/maps/search/?api=1&query=${att.checkInLatitude},${att.checkInLongitude}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                                            View Map
                                                        </a>
                                                    ) : 'N/A'}
                                                </TableCell>
                                                <TableCell>{att.checkOutTime ? format(new Date(att.checkOutTime), 'p') : 'Still checked in'}</TableCell>
                                                <TableCell>
                                                    {att.checkOutLatitude && att.checkOutLongitude ? (
                                                        <a href={`https://www.google.com/maps/search/?api=1&query=${att.checkOutLatitude},${att.checkOutLongitude}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                                            View Map
                                                        </a>
                                                    ) : 'N/A'}
                                                </TableCell>
                                                <TableCell>{duration}</TableCell>
                                            </TableRow>
                                        );
                                    })
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={7} className="text-center h-24">No attendance records found.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>
        );
    }
    
    return (
        <div>
            <h1 className="text-3xl font-headline font-bold mb-6">Attendance</h1>
            <Card className="mb-6">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Clock4 /> Time Attendance
                    </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center gap-4">
                    <div className="text-6xl font-bold font-mono">
                        {format(now, 'HH:mm:ss')}
                    </div>
                    <div className="text-lg text-muted-foreground">
                        {format(now, 'PPP')}
                    </div>
                    {isCheckedIn ? (
                    <div className="text-center">
                        <p>Checked in at {format(new Date(latestAttendance.checkInTime), 'p')}.</p>
                        <Button onClick={handleCheckOut} className="mt-4" size="lg">Check Out</Button>
                    </div>
                    ) : (
                    <div className="text-center">
                        <p>You are currently checked out.</p>
                        {latestAttendance && latestAttendance.checkOutTime && <p className="text-sm text-muted-foreground">Last check out: {format(new Date(latestAttendance.checkOutTime), 'p')}</p>}
                        <Button onClick={handleCheckIn} className="mt-4" size="lg">Check In</Button>
                    </div>
                    )}
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Your Attendance History</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Check-in Time</TableHead>
                                <TableHead>Check-out Time</TableHead>
                                <TableHead>Duration</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {mySortedAttendances.length > 0 ? (
                                mySortedAttendances.map(att => {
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
                                            <TableCell>{format(new Date(att.date), 'PPP')}</TableCell>
                                            <TableCell>{format(new Date(att.checkInTime), 'p')}</TableCell>
                                            <TableCell>{att.checkOutTime ? format(new Date(att.checkOutTime), 'p') : 'Still checked in'}</TableCell>
                                            <TableCell>{duration}</TableCell>
                                        </TableRow>
                                    );
                                })
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center h-24">No attendance records found.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
