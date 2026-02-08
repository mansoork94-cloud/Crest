'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { LeaveRequest, LeaveRequestStatus } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from "@/components/ui/badge";
import { useToast } from '@/hooks/use-toast';
import { sendNotification } from '@/app/notifications/actions';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const statusColors: Record<LeaveRequestStatus, string> = {
    Pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Approved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Rejected: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};
const leaveStatuses: LeaveRequestStatus[] = ['Pending', 'Approved', 'Rejected'];

export default function ManageLeavesPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const router = useRouter();
    const { profile, isLoading: isAuthLoading } = useAuth();

    const leaveRequestsCollection = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'leave-requests');
    }, [firestore]);
    const { data: leaveRequests, isLoading: isLeavesLoading } = useCollection<LeaveRequest>(leaveRequestsCollection);
    
    const isLoading = isAuthLoading || isLeavesLoading;

    const sortedLeaveRequests = useMemo(() => {
        if (!leaveRequests) return [];
        return [...leaveRequests].sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
    }, [leaveRequests]);
    
    if (profile && profile.role !== 'admin' && profile.role !== 'manager') {
        router.push('/dashboard');
        return null;
    }

    const handleStatusChange = (requestId: string, userId: string, newStatus: LeaveRequestStatus) => {
        if (!firestore) return;
        const requestRef = doc(firestore, 'leave-requests', requestId);
        updateDocumentNonBlocking(requestRef, { status: newStatus });
        toast({ title: "Status Updated", description: `Leave request has been ${newStatus.toLowerCase()}.`});
        
        sendNotification(userId, {
            title: `Leave Request ${newStatus}`,
            body: `Your leave request has been ${newStatus.toLowerCase()}.`,
            url: '/attendance'
        });
    }

    if (isLoading) {
        return <Skeleton className="h-screen w-full" />;
    }

    return (
        <div>
            <h1 className="text-3xl font-headline font-bold mb-6">Manage Leave Requests</h1>
            <Card>
                <CardHeader>
                    <CardTitle>All Leave Requests</CardTitle>
                    <CardDescription>Review and approve or reject leave requests from users.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>User</TableHead>
                                <TableHead>Leave Dates</TableHead>
                                <TableHead>Reason</TableHead>
                                <TableHead>Requested On</TableHead>
                                <TableHead>Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortedLeaveRequests.length > 0 ? (
                                sortedLeaveRequests.map(req => (
                                    <TableRow key={req.id}>
                                        <TableCell>{req.userName}</TableCell>
                                        <TableCell>{format(new Date(req.startDate), 'PPP')} - {format(new Date(req.endDate), 'PPP')}</TableCell>
                                        <TableCell>{req.reason}</TableCell>
                                        <TableCell>{format(new Date(req.requestedAt), 'PPP')}</TableCell>
                                        <TableCell>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="outline" className="w-[120px] justify-start">
                                                        <Badge className={statusColors[req.status]}>{req.status}</Badge>
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent>
                                                    {leaveStatuses.map(s => (
                                                        <DropdownMenuItem key={s} onSelect={() => handleStatusChange(req.id, req.userId, s)}>
                                                            <Badge className={statusColors[s]}>{s}</Badge>
                                                        </DropdownMenuItem>
                                                    ))}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24">No leave requests found.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    )
}
