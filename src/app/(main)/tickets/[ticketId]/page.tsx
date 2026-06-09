
'use client';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking, addDocumentNonBlocking } from '@/firebase';
import { doc, collection, query, orderBy } from 'firebase/firestore';
import type { Ticket, TicketComment, TicketStatus, TicketPriority, UserProfile, Client } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Send, Edit, Phone } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Textarea } from '@/components/ui/textarea';
import { useState, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { sendNotification } from '@/app/notifications/actions';
import { cn } from '@/lib/utils';
import { MultiSelect } from '@/components/ui/multi-select';

const statusColors: Record<TicketStatus, string> = {
    Open: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Resolved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Closed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

const ticketPriorities: TicketPriority[] = ['Low', 'Medium', 'High', 'Urgent'];
const staffTicketStatuses: TicketStatus[] = ['Open', 'In Progress', 'Resolved'];

export default function TicketDetailsPage() {
    const firestore = useFirestore();
    const params = useParams<{ ticketId: string }>();
    const ticketId = params.ticketId;
    const { profile, isLoading: isAuthLoading } = useAuth();
    const { toast } = useToast();
    const [newComment, setNewComment] = useState('');

    const ticketRef = useMemoFirebase(() => {
        if (!firestore || !ticketId) return null;
        return doc(firestore, 'tickets', ticketId);
    }, [firestore, ticketId]);
    const { data: ticket, isLoading: isTicketLoading } = useDoc<Ticket>(ticketRef);

    const commentsQuery = useMemoFirebase(() => {
        if (!ticketRef) return null;
        return query(collection(ticketRef, 'comments'), orderBy('createdAt', 'asc'));
    }, [ticketRef]);
    const { data: comments, isLoading: isCommentsLoading } = useCollection<TicketComment>(commentsQuery);

    const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
    const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);
    const staffUsers = useMemo(() => allUsers?.filter(u => u.role === 'staff' || u.role === 'manager' || u.role === 'admin'), [allUsers]);

    const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
    const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

    const staffOptions = useMemo(() => {
        return (staffUsers || []).map(user => ({
            value: user.uid,
            label: user.displayName || user.email,
        }));
    }, [staffUsers]);

    const client = useMemo(() => {
      if (!ticket || !clients) return null;
      return clients.find(c => c.id === ticket.clientId);
    }, [ticket, clients]);

    const canManageTicket = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'staff', [profile]);
    const isClientSubmitter = useMemo(() => ticket && profile?.uid === ticket.submittedByUid, [ticket, profile]);

    const handleAddComment = () => {
        if (!newComment.trim() || !ticketRef || !profile) return;
        const commentsCollectionRef = collection(ticketRef, 'comments');
        const commentData = {
            comment: newComment,
            authorUid: profile.uid,
            authorName: profile.displayName || profile.email,
            createdAt: new Date().toISOString(),
        };
        addDocumentNonBlocking(commentsCollectionRef, commentData);
        updateDocumentNonBlocking(ticketRef, { updatedAt: new Date().toISOString() });
        setNewComment('');
        toast({ title: 'Comment Added' });
    };

    const handleTicketUpdate = (field: string, value: any) => {
        if (!ticketRef || !canManageTicket || !profile) return;
        
        let updateData: any = { 
            [field]: value, 
            updatedAt: new Date().toISOString(),
            updatedByUid: profile.uid,
            updatedByName: profile.displayName || profile.email,
        };

        if (field === 'assignedToUids') {
            const newIds = value as string[];
            const assignedTo = staffUsers?.filter(u => newIds.includes(u.uid)).map(u => ({ uid: u.uid, displayName: u.displayName || u.email }));
            updateData.assignedTo = assignedTo;
            
            // Notify newly assigned users
            const oldIds = ticket?.assignedToUids || [];
            const freshIds = newIds.filter(id => !oldIds.includes(id));
            freshIds.forEach(uid => {
                sendNotification(uid, {
                    title: "New Ticket Assigned",
                    body: `You have been assigned to: "${ticket?.title}"`,
                    url: `/tickets/${ticket?.id}`
                });
            });
        }

        updateDocumentNonBlocking(ticketRef, updateData);
        toast({ title: 'Ticket Updated' });
    };

    const handleClientConfirmClose = () => {
        if (!ticketRef || !isClientSubmitter || !profile) return;
        updateDocumentNonBlocking(ticketRef, { 
            status: 'Closed', 
            updatedAt: new Date().toISOString(),
            updatedByUid: profile.uid,
            updatedByName: profile.displayName || profile.email,
        });
        toast({ title: 'Ticket Closed', description: 'Thank you for your feedback.' });
    };

    const handleClientReopen = () => {
        if (!ticketRef || !isClientSubmitter || !profile) return;
        updateDocumentNonBlocking(ticketRef, { 
            status: 'Open', 
            updatedAt: new Date().toISOString(),
            updatedByUid: profile.uid,
            updatedByName: profile.displayName || profile.email,
        });
        toast({ title: 'Ticket Re-opened', description: 'The support team has been notified.' });
    };

    const isLoading = isTicketLoading || isCommentsLoading || isAuthLoading || isUsersLoading || isClientsLoading;

    if (isLoading) {
        return (
            <div>
                <Skeleton className="h-8 w-36 mb-6" />
                <div className="grid md:grid-cols-3 gap-6">
                    <div className="md:col-span-2 space-y-6">
                         <Skeleton className="h-64 w-full" />
                         <Skeleton className="h-48 w-full" />
                    </div>
                    <div className="space-y-6">
                        <Skeleton className="h-96 w-full" />
                    </div>
                </div>
            </div>
        );
    }
    
    if (!ticket) {
        return <div>Ticket not found.</div>;
    }

    if (profile?.role === 'client' && profile?.clientId !== ticket.clientId) {
        return <div>You do not have permission to view this ticket.</div>
    }

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/tickets">
                    <ArrowLeft />
                    Back to Tickets
                </Link>
            </Button>
            <div className="grid md:grid-cols-3 gap-8">
                <div className="md:col-span-2 space-y-6">
                    <Card>
                        <CardHeader>
                            <div className="flex justify-between items-start">
                                <div>
                                    <Badge className={statusColors[ticket.status]}>{ticket.status}</Badge>
                                    <CardTitle className="font-headline text-2xl mt-2">{ticket.title}</CardTitle>
                                    <CardDescription>
                                        Submitted by {ticket.submittedByName} about {formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <p className="whitespace-pre-wrap">{ticket.description}</p>
                        </CardContent>
                        {isClientSubmitter && ticket.status === 'Resolved' && (
                            <CardFooter className="flex justify-end gap-2">
                                <Button variant="outline" onClick={handleClientReopen}>Re-open Ticket</Button>
                                <Button onClick={handleClientConfirmClose}>Confirm and Close</Button>
                            </CardFooter>
                        )}
                    </Card>

                     <Card>
                        <CardHeader><CardTitle>Conversation</CardTitle></CardHeader>
                        <CardContent className="space-y-6">
                            {comments && comments.map(comment => (
                                <div key={comment.id} className="flex gap-3">
                                    <Avatar>
                                        <AvatarImage src={allUsers?.find(u => u.uid === comment.authorUid)?.photoURL || undefined} />
                                        <AvatarFallback>{comment.authorName.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1">
                                        <div className="flex justify-between items-center">
                                            <p className="font-semibold">{comment.authorName}</p>
                                            <p className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}</p>
                                        </div>
                                        <div className="p-3 bg-muted/50 rounded-lg mt-1">
                                            <p className="text-sm whitespace-pre-wrap">{comment.comment}</p>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {comments?.length === 0 && <p className="text-center text-muted-foreground py-4">No comments yet.</p>}
                        </CardContent>
                        <CardContent>
                            <div className="relative">
                                <Textarea 
                                    placeholder="Type your comment..."
                                    value={newComment}
                                    onChange={e => setNewComment(e.target.value)}
                                    rows={4}
                                    className="pr-12"
                                />
                                <Button size="icon" className="absolute bottom-2 right-2 h-8 w-8" onClick={handleAddComment} disabled={!newComment.trim()}>
                                    <Send className="h-4 w-4" />
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-6">
                     <Card>
                        <CardHeader><CardTitle>Details</CardTitle></CardHeader>
                        <CardContent className="space-y-4 text-sm">
                             <div><span className="font-semibold">Client Name: </span>{client?.name || 'N/A'}</div>
                             <div><span className="font-semibold">Project: </span>{ticket.projectName || 'N/A'}</div>
                             <div><span className="font-semibold">Created: </span>{format(new Date(ticket.createdAt), 'MMM dd, yyyy p')}</div>
                             <div><span className="font-semibold">Last Update: </span>{format(new Date(ticket.updatedAt), 'MMM dd, yyyy p')}</div>
                             {ticket.scheduledDate && (
                                <div className={cn(
                                    "p-2 rounded-md",
                                    isClientSubmitter && "bg-primary/10 border border-primary/20"
                                )}>
                                    <span className="font-semibold">Scheduled Date: </span>
                                    <span className={cn(isClientSubmitter && "font-bold text-primary")}>
                                        {format(new Date(ticket.scheduledDate), 'PPP')}
                                    </span>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                     {canManageTicket && (
                         <Card>
                            <CardHeader><CardTitle>Manage Ticket</CardTitle></CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid gap-2">
                                    <Label>Scheduled Date</Label>
                                    <Input 
                                        type="date"
                                        value={ticket.scheduledDate || ''} 
                                        onChange={(e) => handleTicketUpdate('scheduledDate', e.target.value)}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label>Status</Label>
                                    <Select 
                                        value={ticket.status} 
                                        onValueChange={(value: TicketStatus) => handleTicketUpdate('status', value)}
                                        disabled={ticket.status === 'Closed'}
                                    >
                                        <SelectTrigger><SelectValue/></SelectTrigger>
                                        <SelectContent>
                                            {ticket.status === 'Closed' ? (
                                                <SelectItem value="Closed">Closed</SelectItem>
                                            ) : (
                                                staffTicketStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)
                                            )}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label>Priority</Label>
                                    <Select value={ticket.priority} onValueChange={(value: TicketPriority) => handleTicketUpdate('priority', value)}>
                                        <SelectTrigger><SelectValue/></SelectTrigger>
                                        <SelectContent>
                                            {ticketPriorities.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label>Assign To</Label>
                                    <MultiSelect
                                        options={staffOptions}
                                        selected={ticket.assignedToUids || []}
                                        onChange={(newIds) => handleTicketUpdate('assignedToUids', newIds)}
                                        placeholder="Unassigned"
                                    />
                                </div>
                            </CardContent>
                         </Card>
                     )}
                     {ticket.assignedTo && ticket.assignedTo.length > 0 && (
                          <Card>
                            <CardHeader><CardTitle>Assigned To</CardTitle></CardHeader>
                            <CardContent className="space-y-4">
                                {ticket.assignedTo.map(assignee => {
                                    const user = allUsers?.find(u => u.uid === assignee.uid);
                                    return (
                                        <div key={assignee.uid} className="flex flex-col border-b last:border-0 pb-2 last:pb-0">
                                            <p className="font-medium">{assignee.displayName}</p>
                                            {user?.phoneNumber && (
                                                <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                                                  <Phone className="h-4 w-4" />
                                                  <a href={`tel:${user.phoneNumber}`}>{user.phoneNumber}</a>
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}
                            </CardContent>
                          </Card>
                     )}
                </div>
            </div>
        </div>
    )
}
