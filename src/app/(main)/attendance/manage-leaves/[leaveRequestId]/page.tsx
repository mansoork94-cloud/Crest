'use client';

import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { LeaveRequest, LeaveRequestStatus, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { format, formatDistanceToNow, differenceInDays } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { sendNotification } from '@/app/notifications/actions';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import Link from 'next/link';

const statusColors: Record<LeaveRequestStatus, string> = {
    Pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Approved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Rejected: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};

export default function LeaveRequestDetailsPage() {
    const params = useParams<{ leaveRequestId: string }>();
    const { leaveRequestId } = params;
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const { profile, isLoading: isAuthLoading } = useAuth();

    const requestRef = useMemoFirebase(() => (
        firestore ? doc(firestore, 'leave-requests', leaveRequestId) : null
    ), [firestore, leaveRequestId]);
    const { data: request, isLoading: isRequestLoading } = useDoc<LeaveRequest>(requestRef);

    const userRef = useMemoFirebase(() => (
        firestore && request?.userId ? doc(firestore, 'users', request.userId) : null
    ), [firestore, request?.userId]);
    const { data: requestUser, isLoading: isUserLoading } = useDoc<UserProfile>(userRef);

    const isLoading = isAuthLoading || isRequestLoading || isUserLoading;

    if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
        router.push('/dashboard');
        return null;
    }

    const handleStatusChange = (newStatus: LeaveRequestStatus) => {
        if (!firestore || !request) return;
        const requestRef = doc(firestore, 'leave-requests', request.id);
        updateDocumentNonBlocking(requestRef, { status: newStatus });
        toast({ title: "Status Updated", description: `Leave request has been ${newStatus.toLowerCase()}.` });

        sendNotification(request.userId, {
            title: `Leave Request ${newStatus}`,
            body: `Your leave request from ${format(new Date(request.startDate), 'PPP')} to ${format(new Date(request.endDate), 'PPP')} has been ${newStatus.toLowerCase()}.`,
            url: '/attendance'
        });
        
        if (newStatus === 'Approved' || newStatus === 'Rejected') {
            router.push('/attendance/manage-leaves');
        }
    };
    
    if (isLoading) {
        return (
             <div>
                <Button variant="ghost" asChild className="mb-6">
                    <Link href="/attendance/manage-leaves">
                        <ArrowLeft />
                        Back to Leave Requests
                    </Link>
                </Button>
                <Skeleton className="h-96 w-full" />
            </div>
        );
    }

    if (!request) {
        return <div>Leave request not found.</div>;
    }

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/attendance/manage-leaves">
                    <ArrowLeft />
                    Back to Leave Requests
                </Link>
            </Button>
            <Card>
                <CardHeader>
                    <div className="flex items-start justify-between">
                         <div>
                            <CardTitle className="font-headline text-2xl">Leave Request</CardTitle>
                            <CardDescription>
                                Submitted {formatDistanceToNow(new Date(request.requestedAt), { addSuffix: true })}
                            </CardDescription>
                         </div>
                         <Badge className={statusColors[request.status]}>{request.status}</Badge>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center gap-4 mb-6">
                        <Avatar className="h-16 w-16">
                            <AvatarImage src={requestUser?.photoURL || undefined} alt={request.userName} />
                            <AvatarFallback>{request.userName.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div>
                            <p className="font-semibold text-lg">{request.userName}</p>
                            <p className="text-sm text-muted-foreground">{requestUser?.email}</p>
                        </div>
                    </div>
                    
                    <Separator className="my-4" />
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div>
                            <p className="font-medium">Leave Dates</p>
                            <p>{format(new Date(request.startDate), 'PPP')} - {format(new Date(request.endDate), 'PPP')}</p>
                        </div>
                        <div>
                            <p className="font-medium">Total Days</p>
                            <p>{differenceInDays(new Date(request.endDate), new Date(request.startDate)) + 1} days</p>
                        </div>
                    </div>

                    <Separator className="my-4" />
                    
                    <div>
                        <p className="font-medium">Reason</p>
                        <p className="text-muted-foreground whitespace-pre-wrap mt-1">{request.reason}</p>
                    </div>
                </CardContent>
                {request.status === 'Pending' && (
                    <CardFooter className="flex justify-end gap-2">
                        <Button variant="destructive" onClick={() => handleStatusChange('Rejected')}>Reject</Button>
                        <Button onClick={() => handleStatusChange('Approved')}>Approve</Button>
                    </CardFooter>
                )}
            </Card>
        </div>
    );
}
