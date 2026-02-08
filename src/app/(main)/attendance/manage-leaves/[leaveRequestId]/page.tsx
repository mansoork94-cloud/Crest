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
import { useState, useEffect } from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const statusColors: Record<LeaveRequestStatus, string> = {
    Pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Approved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Rejected: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};
const leaveRequestStatuses: LeaveRequestStatus[] = ['Pending', 'Approved', 'Rejected'];

export default function LeaveRequestDetailsPage() {
    const params = useParams<{ leaveRequestId: string }>();
    const { leaveRequestId } = params;
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const { profile, isLoading: isAuthLoading } = useAuth();

    const [status, setStatus] = useState<LeaveRequestStatus>('Pending');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const requestRef = useMemoFirebase(() => (
        firestore ? doc(firestore, 'leave-requests', leaveRequestId) : null
    ), [firestore, leaveRequestId]);
    const { data: request, isLoading: isRequestLoading } = useDoc<LeaveRequest>(requestRef);

    const userRef = useMemoFirebase(() => (
        firestore && request?.userId ? doc(firestore, 'users', request.userId) : null
    ), [firestore, request?.userId]);
    const { data: requestUser, isLoading: isUserLoading } = useDoc<UserProfile>(userRef);

    useEffect(() => {
        if (request) {
            setStatus(request.status);
            setStartDate(request.startDate);
            setEndDate(request.endDate);
        }
    }, [request]);

    const isLoading = isAuthLoading || isRequestLoading || isUserLoading;

    if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
        router.push('/dashboard');
        return null;
    }

    const handleSaveChanges = () => {
        if (!firestore || !request) return;
        if (new Date(endDate) < new Date(startDate)) {
            toast({
                variant: 'destructive',
                title: 'Invalid Dates',
                description: 'End date cannot be before start date.',
            });
            return;
        }

        setIsSaving(true);
        const requestRef = doc(firestore, 'leave-requests', request.id);
        
        const updates = {
            status,
            startDate,
            endDate,
        };

        updateDocumentNonBlocking(requestRef, updates);
        toast({ title: "Request Updated", description: `Leave request has been updated.` });

        if (status !== request.status) {
             sendNotification(request.userId, {
                title: `Leave Request ${status}`,
                body: `Your leave request from ${format(new Date(startDate), 'PPP')} to ${format(new Date(endDate), 'PPP')} has been ${status.toLowerCase()}.`,
                url: '/attendance'
            });
        }
        
        router.push('/attendance/manage-leaves');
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
                         <Badge className={statusColors[status]}>{status}</Badge>
                    </div>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="flex items-center gap-4">
                        <Avatar className="h-16 w-16">
                            <AvatarImage src={requestUser?.photoURL || undefined} alt={request.userName} />
                            <AvatarFallback>{request.userName.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div>
                            <p className="font-semibold text-lg">{request.userName}</p>
                            <p className="text-sm text-muted-foreground">{requestUser?.email}</p>
                        </div>
                    </div>
                    
                    <Separator />
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="startDate">Start Date</Label>
                            <Input id="startDate" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="endDate">End Date</Label>
                            <Input id="endDate" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                        </div>
                         {startDate && endDate && (
                            <div>
                                <Label>Total Days</Label>
                                <p className="text-sm font-medium pt-2">{differenceInDays(new Date(endDate), new Date(startDate)) + 1} days</p>
                            </div>
                        )}
                    </div>

                    <div className="grid gap-2">
                        <Label>Reason</Label>
                        <p className="text-muted-foreground whitespace-pre-wrap border rounded-md p-3 bg-muted/50">{request.reason}</p>
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="status">Status</Label>
                        <Select value={status} onValueChange={(value: LeaveRequestStatus) => setStatus(value)}>
                            <SelectTrigger id="status">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {leaveRequestStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
                <CardFooter className="flex justify-end gap-2">
                    <Button onClick={handleSaveChanges} disabled={isSaving}>
                        {isSaving ? 'Saving...' : 'Save Changes'}
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}
