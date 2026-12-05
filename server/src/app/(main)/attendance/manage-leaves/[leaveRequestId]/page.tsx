
'use client';

import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth, useCollection, addDocumentNonBlocking } from '@/firebase';
import { doc, collection, query, orderBy } from 'firebase/firestore';
import type { LeaveRequest, LeaveRequestStatus, UserProfile, LeaveRequestComment } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Send, Loader2, CalendarDays } from 'lucide-react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { format, formatDistanceToNow, differenceInDays } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { sendNotification } from '@/app/notifications/actions';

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
    const [reason, setReason] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [newComment, setNewComment] = useState('');

    const requestRef = useMemoFirebase(() => (
        firestore ? doc(firestore, 'leave-requests', leaveRequestId) : null
    ), [firestore, leaveRequestId]);
    const { data: request, isLoading: isRequestLoading } = useDoc<LeaveRequest>(requestRef);

    useEffect(() => {
        if (!isAuthLoading && profile?.role === 'client') {
            router.push('/dashboard');
        }
    }, [profile, isAuthLoading, router]);

    const commentsQuery = useMemoFirebase(() => {
        if (!requestRef) return null;
        return query(collection(requestRef, 'comments'), orderBy('createdAt', 'asc'));
    }, [requestRef]);
    const { data: comments, isLoading: isCommentsLoading } = useCollection<LeaveRequestComment>(commentsQuery);

    const userRef = useMemoFirebase(() => (
        firestore && request?.userId ? doc(firestore, 'users', request.userId) : null
    ), [firestore, request?.userId]);
    const { data: requestUser, isLoading: isUserLoading } = useDoc<UserProfile>(userRef);

    const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
    const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

    const canManageRequest = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);
    const isOwner = useMemo(() => request?.userId === profile?.uid, [request, profile]);

    const canEditRequest = useMemo(() => {
        if (!request) return false;
        // Manager/admin can edit unless it's Rejected. Owner can edit only if it's Pending.
        if (canManageRequest && request.status !== 'Rejected') return true;
        if (isOwner && request.status === 'Pending') return true;
        return false;
    }, [request, isOwner, canManageRequest]);

    const canEditFormFields = useMemo(() => {
        if (!request) return false;
        if (request.status === 'Approved' || request.status === 'Rejected') return false;
        return isOwner || canManageRequest;
    }, [request, isOwner, canManageRequest]);

    useEffect(() => {
        if (request) {
            setStatus(request.status);
            setStartDate(request.startDate);
            setEndDate(request.endDate);
            setReason(request.reason);
        }
    }, [request]);
    
    const handleSaveChanges = async () => {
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
        
        const updates: any = {
            startDate,
            endDate,
            reason,
            updatedAt: new Date().toISOString(),
        };

        if (canManageRequest) {
            updates.status = status;
        }

        updateDocumentNonBlocking(requestRef, updates);
        toast({ title: "Request Updated", description: `Leave request has been updated.` });

        if (canManageRequest && status !== request.status) {
             sendNotification(request.userId, {
                title: `Leave Request ${status}`,
                body: `Your leave request from ${format(new Date(startDate), 'PPP')} to ${format(new Date(endDate), 'PPP')} has been ${status.toLowerCase()}.`,
                url: '/attendance'
            });
        }
        
        setIsSaving(false);
        router.push(canManageRequest ? '/attendance/manage-leaves' : '/attendance');
    };

    const handleAddComment = () => {
        if (!newComment.trim() || !requestRef || !profile) return;
        const commentsCollectionRef = collection(requestRef, 'comments');
        const commentData = {
            comment: newComment,
            authorUid: profile.uid,
            authorName: profile.displayName || profile.email,
            createdAt: new Date().toISOString(),
        };
        addDocumentNonBlocking(commentsCollectionRef, commentData);
        updateDocumentNonBlocking(requestRef, { updatedAt: new Date().toISOString() });
        setNewComment('');
        toast({ title: 'Comment Added' });
    };
    
    const isLoading = isAuthLoading || isRequestLoading || isUserLoading || isCommentsLoading || isUsersLoading;
    
    if (isLoading || profile?.role === 'client') {
        return (
             <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-28 w-full rounded-2xl" />
                <div className="grid md:grid-cols-3 gap-6">
                    <div className="md:col-span-2 space-y-6">
                        <Skeleton className="h-96 w-full rounded-xl" />
                        <Skeleton className="h-64 w-full rounded-xl" />
                    </div>
                    <div>
                        <Skeleton className="h-64 w-full rounded-xl" />
                    </div>
                </div>
            </div>
        );
    }

    if (!request) {
        return (
             <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <PageHeroBanner
                    title="Leave Request Not Found"
                    subtitle="The leave request you are looking for could not be found."
                    icon={<CalendarDays className="h-5 w-5" />}
                    actions={
                        <Button type="button" variant="outline" onClick={() => router.back()} className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20">
                            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                            Back
                        </Button>
                    }
                />
                <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                        <CardTitle>Not Found</CardTitle>
                        <CardDescription>The leave request you are looking for could not be found.</CardDescription>
                    </CardHeader>
                </Card>
            </div>
        )
    }

    if (!canManageRequest && !isOwner) {
         return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <PageHeroBanner
                    title="Access Denied"
                    subtitle="You do not have permission to view this leave request."
                    icon={<CalendarDays className="h-5 w-5" />}
                    actions={
                        <Button type="button" variant="outline" onClick={() => router.back()} className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20">
                            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                            Back
                        </Button>
                    }
                />
                <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                        <CardTitle>Access Denied</CardTitle>
                        <CardDescription>You do not have permission to view this page.</CardDescription>
                    </CardHeader>
                </Card>
            </div>
        );
    }

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title={`${request.userName}'s Leave Request`}
                subtitle={`${requestUser?.email ? `${requestUser.email} • ` : ''}Submitted ${formatDistanceToNow(new Date(request.requestedAt), { addSuffix: true })}`}
                badge={status}
                icon={<CalendarDays className="h-5 w-5" />}
                actions={
                    <Button type="button" variant="outline" onClick={() => router.back()} className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20">
                        <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                        Back
                    </Button>
                }
            />
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex items-start justify-between">
                        <div className="flex items-center gap-4">
                            <Avatar className="h-16 w-16">
                                <AvatarImage src={requestUser?.photoURL || undefined} alt={request.userName} />
                                <AvatarFallback>{request.userName.charAt(0)}</AvatarFallback>
                            </Avatar>
                            <div>
                                <CardTitle className="font-headline text-2xl">{request.userName}'s Leave Request</CardTitle>
                                <CardDescription className="text-sm">
                                    {requestUser?.email}
                                </CardDescription>
                                <CardDescription className="text-xs mt-1">
                                    Submitted {formatDistanceToNow(new Date(request.requestedAt), { addSuffix: true })}
                                    {request.updatedAt && request.updatedAt !== request.requestedAt && (
                                        <span> &middot; Updated {formatDistanceToNow(new Date(request.updatedAt), { addSuffix: true })}</span>
                                    )}
                                </CardDescription>
                            </div>
                        </div>
                        <Badge className={statusColors[status]}>{status}</Badge>
                    </div>
                </CardHeader>
                <div className="grid md:grid-cols-5 gap-0">
                    <CardContent className="md:col-span-3 pt-6">
                         <div className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="startDate">Start Date</Label>
                                    <Input id="startDate" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} disabled={!canEditFormFields} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="endDate">End Date</Label>
                                    <Input id="endDate" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} disabled={!canEditFormFields} />
                                </div>
                                {startDate && endDate && (
                                    <div className="sm:col-span-2">
                                        <Label>Total Days</Label>
                                        <p className="text-sm font-medium pt-2">{differenceInDays(new Date(endDate), new Date(startDate)) + 1} days</p>
                                    </div>
                                )}
                            </div>

                            <div className="grid gap-2">
                                <Label>Reason</Label>
                                <Textarea 
                                    value={reason} 
                                    onChange={(e) => setReason(e.target.value)} 
                                    disabled={!canEditFormFields}
                                    rows={4}
                                    className="whitespace-pre-wrap"
                                />
                            </div>

                            {canManageRequest && (
                                <div className="grid gap-2">
                                    <Label htmlFor="status">Status</Label>
                                    <Select value={status} onValueChange={(value: LeaveRequestStatus) => setStatus(value)} disabled={request.status === 'Rejected'}>
                                        <SelectTrigger id="status">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {leaveRequestStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                        </div>
                    </CardContent>
                    <CardContent className="md:col-span-2 pt-6 md:border-l">
                       <div className="space-y-4">
                            <h3 className="font-semibold">Conversation</h3>
                            <div className="space-y-6 max-h-96 overflow-y-auto pr-4">
                                {comments && comments.length > 0 ? comments.map(comment => (
                                    <div key={comment.id} className="flex gap-3">
                                        <Avatar className="h-9 w-9">
                                            <AvatarImage src={allUsers?.find(u => u.uid === comment.authorUid)?.photoURL || undefined} />
                                            <AvatarFallback>{comment.authorName.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <div className="flex-1">
                                            <div className="flex justify-between items-center">
                                                <p className="font-semibold text-sm">{comment.authorName}</p>
                                                <p className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}</p>
                                            </div>
                                            <div className="p-3 bg-muted/50 rounded-lg mt-1">
                                                <p className="text-sm whitespace-pre-wrap">{comment.comment}</p>
                                            </div>
                                        </div>
                                    </div>
                                )) : (
                                    <p className="text-center text-muted-foreground py-4 text-sm">No comments yet.</p>
                                )}
                            </div>
                             <div className="relative pt-4">
                                <Textarea 
                                    placeholder="Type your comment..."
                                    value={newComment}
                                    onChange={e => setNewComment(e.target.value)}
                                    rows={3}
                                    className="pr-12"
                                />
                                <Button size="icon" className="absolute bottom-2 right-2 h-8 w-8" onClick={handleAddComment} disabled={!newComment.trim()}>
                                    <Send className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </div>
                {canEditRequest && (
                    <CardFooter className="flex justify-end gap-2 border-t border-gray-100 bg-[#fafcfb] py-3.5 px-4 sm:px-5">
                        <Button onClick={handleSaveChanges} disabled={isSaving} className="bg-[#2e5b3e] hover:bg-[#234730]">
                            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSaving ? 'Saving Progress...' : 'Save Changes'}
                        </Button>
                    </CardFooter>
                )}
            </Card>
        </div>
    );
}
