'use client';

import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useAuth, updateDocumentNonBlocking, addDocumentNonBlocking, useCollection } from '@/firebase';
import { doc, collection, query, orderBy } from 'firebase/firestore';
import type { PurchaseRequest, PurchaseRequestStatus, PurchaseRequestComment, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { 
  ArrowLeft, 
  Send, 
  Edit3, 
  ShoppingBag, 
  Calendar, 
  Clock, 
  Building2, 
  User, 
  MessageSquare,
  ShieldAlert,
  CheckCircle2
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useMemo, useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Textarea } from '@/components/ui/textarea';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';

const statusBadgeStyles: Record<PurchaseRequestStatus, string> = {
  Pending: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/60',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/60',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800/60',
  Ordered: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800/60',
  Completed: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700',
};

const staffTicketStatuses: PurchaseRequestStatus[] = ['Pending', 'Approved', 'Rejected', 'Ordered', 'Completed'];

export default function PurchaseRequestDetailsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ purchaseRequestId: string }>();
  const purchaseRequestId = params.purchaseRequestId;
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();
  const [newComment, setNewComment] = useState('');

  const requestRef = useMemoFirebase(() => {
    if (!firestore || !purchaseRequestId) return null;
    return doc(firestore, 'purchase-requests', purchaseRequestId);
  }, [firestore, purchaseRequestId]);
  const { data: request, isLoading: isRequestLoading } = useDoc<PurchaseRequest>(requestRef);

  const commentsQuery = useMemoFirebase(() => {
    if (!requestRef) return null;
    return query(collection(requestRef, 'comments'), orderBy('createdAt', 'asc'));
  }, [requestRef]);
  const { data: comments, isLoading: isCommentsLoading } = useCollection<PurchaseRequestComment>(commentsQuery);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const canManageRequest = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

  const canEditRequest = useMemo(() => {
    if (!profile || !request) return false;
    const isManagerOrAdmin = profile.role === 'admin' || profile.role === 'manager';
    const isOwner = profile.uid === request.requestedByUid;
    return (isManagerOrAdmin || isOwner) && request.status === 'Pending';
  }, [profile, request]);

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
    toast({ title: 'Comment Added', description: 'Your message has been posted.' });
  };

  const handleRequestUpdate = (field: keyof PurchaseRequest, value: string) => {
    if (!requestRef || !canManageRequest) return;
    
    const updateData = { [field]: value, updatedAt: new Date().toISOString() };
    updateDocumentNonBlocking(requestRef, updateData);
    toast({ 
      title: 'Status Updated', 
      description: `Request status modified to ${value}.` 
    });
  };

  const isLoading = isRequestLoading || isAuthLoading || isCommentsLoading || isUsersLoading;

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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Skeleton className="h-64 w-full rounded-xl" />
            <Skeleton className="h-80 w-full rounded-xl" />
          </div>
          <div className="space-y-6">
            <Skeleton className="h-60 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }
  
  if (!request) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Purchase Request Not Found"
          subtitle="The requested record does not exist or has been deleted."
          icon={<ShieldAlert className="h-5 w-5" />}
          actions={
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
            >
              <Link href="/purchase-request">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back to Purchase Requests
              </Link>
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-12 text-center space-y-3">
          <div className="p-3 rounded-2xl bg-muted inline-block text-muted-foreground">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h2 className="text-lg font-bold">Purchase Request Not Found</h2>
          <p className="text-xs text-muted-foreground">The requested record does not exist or has been deleted.</p>
        </Card>
      </div>
    );
  }

  if (!canManageRequest && profile?.uid !== request.requestedByUid) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Access Restricted"
          subtitle="You do not have permission to view this purchase request."
          icon={<ShieldAlert className="h-5 w-5" />}
          actions={
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
            >
              <Link href="/purchase-request">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back to Purchase Requests
              </Link>
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-12 text-center space-y-3">
          <div className="p-3 rounded-2xl bg-destructive/10 inline-block text-destructive">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h2 className="text-lg font-bold">Access Restricted</h2>
          <p className="text-xs text-muted-foreground">You do not have permission to view this purchase request.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={request.title}
        subtitle={`Submitted by ${request.requestedByName} • ${formatDistanceToNow(new Date(request.createdAt), { addSuffix: true })}`}
        badge={request.status}
        icon={<ShoppingBag className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.back()}
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back
            </Button>
            {canEditRequest && (
              <Button asChild className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all">
                <Link href={`/purchase-request/${purchaseRequestId}/edit`}>
                  <Edit3 className="mr-1.5 h-3.5 w-3.5" /> Edit Request
                </Link>
              </Button>
            )}
          </>
        }
      />

      <MatrixKpiGrid>
        <MatrixKpiCard
          label="Request Status"
          value={request.status}
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
          valueClassName="text-[#2e5b3e]"
        />
        <MatrixKpiCard
          label="Project Scope"
          value={request.projectName || 'General'}
          icon={<Building2 className="h-4.5 w-4.5" />}
          iconBgClassName="bg-blue-50 text-blue-600"
        />
        <MatrixKpiCard
          label="Requester"
          value={request.requestedByName || 'Staff'}
          icon={<User className="h-4.5 w-4.5" />}
          iconBgClassName="bg-indigo-50 text-indigo-600"
        />
        <MatrixKpiCard
          label="Activity Notes"
          value={comments?.length || 0}
          icon={<MessageSquare className="h-4.5 w-4.5" />}
          iconBgClassName="bg-amber-50 text-amber-600"
        />
      </MatrixKpiGrid>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Details & Discussion */}
        <div className="lg:col-span-2 space-y-5">
          {/* Requisition Description Card */}
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <ShoppingBag className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-bold text-gray-900">Description &amp; Requirements</CardTitle>
                    <CardDescription className="text-xs text-gray-500">Specifications and justification submitted for procurement.</CardDescription>
                  </div>
                </div>
                <Badge variant="outline" className={`rounded-full px-2.5 py-0.5 text-xs font-bold border ${statusBadgeStyles[request.status]}`}>
                  {request.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-5 sm:p-6">
              <div className="p-4 rounded-xl bg-gray-50/70 border border-gray-100 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap text-gray-800">
                {request.description}
              </div>
            </CardContent>
          </Card>

          {/* Conversation / Comments Card */}
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">Activity &amp; Communication</CardTitle>
                  <CardDescription className="text-xs text-gray-500">Audit notes, quotes, supplier details, and procurement thread.</CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-5">
              {comments && comments.length > 0 ? (
                <div className="space-y-4">
                  {comments.map(comment => {
                    const authorPhoto = allUsers?.find(u => u.uid === comment.authorUid)?.photoURL;
                    return (
                      <div key={comment.id} className="flex gap-3 items-start">
                        <Avatar className="h-8 w-8 mt-0.5 border border-border">
                          <AvatarImage src={authorPhoto || undefined} />
                          <AvatarFallback className="text-[11px] font-bold bg-[#edf6f0] text-[#2e5b3e]">
                            {(comment.authorName || 'U').charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 bg-muted/30 border border-border/60 rounded-xl p-3.5 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-foreground">{comment.authorName || 'User'}</span>
                            <span className="text-[10px] text-muted-foreground">
                              {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                            </span>
                          </div>
                          <p className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed">
                            {comment.comment}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-6 text-muted-foreground space-y-1">
                  <p className="text-xs font-medium">No activity notes recorded yet.</p>
                  <p className="text-[11px]">Post a message below to share updates or attach supplier clarifications.</p>
                </div>
              )}

              {/* Comment Input */}
              <div className="pt-2">
                <div className="relative">
                  <Textarea 
                    placeholder="Type an update or comment regarding this requisition..."
                    value={newComment}
                    onChange={e => setNewComment(e.target.value)}
                    rows={3}
                    className="rounded-xl pr-14 text-xs resize-none"
                  />
                  <Button 
                    size="sm" 
                    className="absolute bottom-2.5 right-2.5 h-7 px-2.5 rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white text-xs font-bold shadow-xs" 
                    onClick={handleAddComment} 
                    disabled={!newComment.trim()}
                  >
                    <Send className="h-3.5 w-3.5 mr-1" />
                    Send
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Metadata & Management */}
        <div className="space-y-5">
          {/* Status Management Card (For Managers/Admins) */}
          {canManageRequest && (
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5">
                <CardTitle className="text-xs uppercase tracking-wider font-bold text-[#2e5b3e]">
                  Approval Workflow
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Change Request Status</Label>
                  <Select 
                    value={request.status} 
                    onValueChange={(value: PurchaseRequestStatus) => handleRequestUpdate('status', value)}
                  >
                    <SelectTrigger className="rounded-xl h-10 text-xs font-medium">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {staffTicketStatuses.map(s => (
                        <SelectItem key={s} value={s} className="rounded-lg text-xs font-medium">
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-[11px] text-muted-foreground leading-normal">
                  Updating status notifies the requesting staff and records timestamp changes.
                </p>
              </CardContent>
            </Card>
          )}

          {/* Details Overview Card */}
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5">
              <CardTitle className="text-xs uppercase tracking-wider font-bold text-[#2e5b3e]">
                Requisition Metadata
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-3.5 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" /> Project
                </span>
                <span className="font-semibold text-foreground truncate max-w-[170px]">
                  {request.projectName || 'General / Unassigned'}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5" /> Requester
                </span>
                <span className="font-semibold text-foreground">
                  {request.requestedByName || 'Staff Member'}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" /> Created On
                </span>
                <span className="font-medium text-foreground">
                  {format(new Date(request.createdAt), 'MMM dd, yyyy')}
                </span>
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Last Modified
                </span>
                <span className="font-medium text-foreground">
                  {format(new Date(request.updatedAt), 'MMM dd, yyyy p')}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
