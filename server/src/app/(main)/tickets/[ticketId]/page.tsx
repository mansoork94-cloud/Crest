
'use client';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking, addDocumentNonBlocking } from '@/firebase';
import { doc, collection, query, orderBy } from 'firebase/firestore';
import type { Ticket, TicketComment, TicketStatus, TicketPriority, UserProfile, Client } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Send, Edit, Phone, LifeBuoy, CheckCircle2, AlertCircle, Users, MessageSquare } from 'lucide-react';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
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
import { useProjects } from '@/context/projects-context';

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
    const { projects } = useProjects();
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
    
    const staffUsers = useMemo(() => {
        if (!allUsers) return [];
        return allUsers.filter(u => {
            const roleLower = (u.role || '').toLowerCase();
            const nameLower = (u.displayName || '').toLowerCase();
            const emailLower = (u.email || '').toLowerCase();
            const isAdmin = roleLower === 'admin' || roleLower === 'administrator' || nameLower.includes('admin') || emailLower.includes('admin');
            const isClient = roleLower === 'client';
            return !isAdmin && !isClient && u.status !== 'inactive';
        });
    }, [allUsers]);

    const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
    const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

    const staffOptions = useMemo(() => {
        if (!staffUsers) return [];

        const currentProject = projects?.find(p => p.id === ticket?.projectId);
        const rawProjMembers = Array.isArray(currentProject?.members) 
          ? currentProject.members 
          : (typeof currentProject?.members === 'string' ? (() => { try { return JSON.parse(currentProject.members); } catch { return []; } })() : []);
        
        const projMemberUids = new Set(rawProjMembers.map((m: any) => m.uid || m.id));

        const projectStaff = staffUsers.filter(u => projMemberUids.has(u.uid || (u as any).id));
        const otherStaff = staffUsers.filter(u => !projMemberUids.has(u.uid || (u as any).id));

        const orderedUsers = projectStaff.length > 0 ? [...projectStaff, ...otherStaff] : staffUsers;

        return orderedUsers.map(user => {
            const isProjMember = projMemberUids.has(user.uid || (user as any).id);
            return {
                value: user.uid || (user as any).id,
                label: `${user.displayName || user.email}${isProjMember ? ' (Project Team)' : ''}`,
            };
        });
    }, [staffUsers, projects, ticket?.projectId]);

    const client = useMemo(() => {
      if (!ticket || !clients) return null;
      return clients.find(c => c.id === ticket.clientId);
    }, [ticket, clients]);

    const canManageTicket = useMemo(() => {
        if (!profile) return false;
        const roleLower = (profile.role || '').toLowerCase();
        return roleLower !== 'client';
    }, [profile]);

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
        if (!ticketId) return;
        const targetRef = ticketRef || (firestore ? doc(firestore, 'tickets', ticketId) : `tickets/${ticketId}`);
        
        let updateData: any = { 
            [field]: value, 
            updatedAt: new Date().toISOString(),
            updatedByUid: profile?.uid || '',
            updatedByName: profile?.displayName || profile?.email || 'User',
        };

        if (field === 'assignedToUids') {
            const newIds = (value as string[]) || [];
            const assignedTo = (allUsers || [])
                .filter(u => newIds.includes(u.uid || (u as any).id))
                .map(u => ({ 
                    uid: u.uid || (u as any).id, 
                    displayName: u.displayName || u.email || 'Staff Member' 
                }));
            updateData.assignedTo = assignedTo;
            updateData.assignedToUids = newIds;
            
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

        updateDocumentNonBlocking(targetRef, updateData);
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
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-24 w-full rounded-2xl" />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <Skeleton className="h-20 rounded-xl" />
                    <Skeleton className="h-20 rounded-xl" />
                    <Skeleton className="h-20 rounded-xl" />
                    <Skeleton className="h-20 rounded-xl" />
                </div>
                <div className="grid md:grid-cols-3 gap-6">
                    <div className="md:col-span-2 space-y-6">
                         <Skeleton className="h-64 w-full rounded-xl" />
                         <Skeleton className="h-48 w-full rounded-xl" />
                    </div>
                    <div className="space-y-6">
                        <Skeleton className="h-96 w-full rounded-xl" />
                    </div>
                </div>
            </div>
        );
    }
    
    if (!ticket) {
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <PageHeroBanner
                    title="Ticket Not Found"
                    subtitle="The requested support ticket could not be located."
                    icon={<LifeBuoy className="h-5 w-5" />}
                    actions={
                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                        >
                            <Link href="/tickets">
                                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                                Back to Tickets
                            </Link>
                        </Button>
                    }
                />
                <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-12 text-center text-xs text-gray-500">
                    Ticket not found.
                </Card>
            </div>
        );
    }

    if (profile?.role === 'client' && profile?.clientId !== ticket.clientId) {
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <PageHeroBanner
                    title="Access Restricted"
                    subtitle="You do not have permission to view this ticket."
                    icon={<LifeBuoy className="h-5 w-5" />}
                    actions={
                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                        >
                            <Link href="/tickets">
                                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                                Back to Tickets
                            </Link>
                        </Button>
                    }
                />
                <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-12 text-center text-xs text-gray-500">
                    You do not have permission to view this ticket.
                </Card>
            </div>
        );
    }

    const assignedCount = Array.isArray(ticket.assignedTo) ? ticket.assignedTo.length : 0;

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title={ticket.title}
                subtitle={`Submitted by ${ticket.submittedByName} • ${formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}`}
                badge={ticket.status}
                icon={<LifeBuoy className="h-5 w-5" />}
                actions={
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                    >
                        <Link href="/tickets">
                            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                            Back to Tickets
                        </Link>
                    </Button>
                }
            />

            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Status"
                    value={ticket.status}
                    icon={<CheckCircle2 className="h-4.5 w-4.5" />}
                    valueClassName="text-[#2e5b3e]"
                />
                <MatrixKpiCard
                    label="Priority"
                    value={ticket.priority}
                    icon={<AlertCircle className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-amber-50 text-amber-600"
                />
                <MatrixKpiCard
                    label="Assigned Staff"
                    value={assignedCount}
                    icon={<Users className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-blue-50 text-blue-600"
                />
                <MatrixKpiCard
                    label="Comments"
                    value={comments?.length || 0}
                    icon={<MessageSquare className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-indigo-50 text-indigo-600"
                />
            </MatrixKpiGrid>

            <div className="grid md:grid-cols-3 gap-6">
                <div className="md:col-span-2 space-y-5">
                    <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
                            <div className="flex justify-between items-start gap-3">
                                <div>
                                    <CardTitle className="text-base font-bold text-gray-900">Issue Description</CardTitle>
                                    <CardDescription className="text-xs text-gray-500 mt-0.5">
                                        Submitted by {ticket.submittedByName} about {formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}
                                    </CardDescription>
                                </div>
                                <Badge className={statusColors[ticket.status]}>{ticket.status}</Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 sm:p-6">
                            <p className="whitespace-pre-wrap text-sm text-gray-800 leading-relaxed">{ticket.description}</p>
                        </CardContent>
                        {isClientSubmitter && ticket.status === 'Resolved' && (
                            <CardFooter className="bg-[#fafcfb] border-t border-gray-100 py-3.5 px-5 sm:px-6 flex justify-end gap-2">
                                <Button variant="outline" size="sm" onClick={handleClientReopen} className="rounded-lg text-xs">Re-open Ticket</Button>
                                <Button size="sm" onClick={handleClientConfirmClose} className="rounded-lg text-xs bg-[#52ab76] hover:bg-[#439663] text-white">Confirm and Close</Button>
                            </CardFooter>
                        )}
                    </Card>

                     <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
                            <CardTitle className="text-base font-bold text-gray-900">Conversation</CardTitle>
                        </CardHeader>
                        <CardContent className="p-5 sm:p-6 space-y-6">
                            {comments && comments.map(comment => (
                                <div key={comment.id} className="flex gap-3">
                                    <Avatar>
                                        <AvatarImage src={allUsers?.find(u => u.uid === comment.authorUid)?.photoURL || undefined} />
                                        <AvatarFallback>{(comment.authorName || 'U').charAt(0).toUpperCase()}</AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1">
                                        <div className="flex justify-between items-center">
                                            <p className="font-semibold">{comment.authorName || 'User'}</p>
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

                <div className="space-y-5">
                     <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5"><CardTitle className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">Details</CardTitle></CardHeader>
                        <CardContent className="p-5 space-y-4 text-sm">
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
                         <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5"><CardTitle className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">Manage Ticket</CardTitle></CardHeader>
                            <CardContent className="p-5 space-y-4">
                                <div className="grid gap-2">
                                    <Label>Scheduled Date</Label>
                                    <Input 
                                        type="date"
                                        value={ticket.scheduledDate ? (ticket.scheduledDate.includes('T') ? ticket.scheduledDate.split('T')[0] : ticket.scheduledDate) : ''} 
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
                                        selected={ticket.assignedToUids || (Array.isArray(ticket.assignedTo) ? ticket.assignedTo.map((a: any) => typeof a === 'string' ? a : a?.uid).filter(Boolean) : [])}
                                        onChange={(newIds) => handleTicketUpdate('assignedToUids', newIds)}
                                        placeholder="Unassigned"
                                    />
                                </div>
                            </CardContent>
                         </Card>
                     )}
                      {Array.isArray(ticket.assignedTo) && ticket.assignedTo.length > 0 && (
                          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5"><CardTitle className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">Assigned To</CardTitle></CardHeader>
                            <CardContent className="p-5 space-y-4">
                                {ticket.assignedTo.map((assignee: any) => {
                                    const uUid = typeof assignee === 'string' ? assignee : assignee?.uid;
                                    const dName = typeof assignee === 'string' ? assignee : (assignee?.displayName || assignee?.email);
                                    const user = allUsers?.find(u => u.uid === uUid);
                                    return (
                                        <div key={uUid || dName} className="flex flex-col border-b last:border-0 pb-2 last:pb-0">
                                            <p className="font-medium">{dName}</p>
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
