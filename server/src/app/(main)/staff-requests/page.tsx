'use client';

import React, { useCallback, useEffect, useMemo, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { format } from 'date-fns';
import { collection } from 'firebase/firestore';
import {
  ArrowLeftRight,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Clock,
  Inbox,
  Loader2,
  LogIn,
  LogOut,
  Search,
  Send,
  Timer,
  Trash2,
  Umbrella,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useRealtimeSubscription } from '@/lib/realtime-client';
import type { AttendanceRequestType, UserProfile } from '@/lib/types';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface StaffRequestRecord {
  id: string;
  userId: string;
  userName: string;
  requestType: AttendanceRequestType;
  startDate: string;
  endDate: string;
  requestedTimeIn?: string | null;
  requestedTimeOut?: string | null;
  swapWithDate?: string | null;
  attendanceId?: string | null;
  reason: string;
  status: string;
  reviewedByUid?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  adminNote?: string | null;
  requestedAt: string;
}

const REQUEST_TYPES: AttendanceRequestType[] = [
  'Leave',
  'Missed Check-In',
  'Missed Check-Out',
  'Time Correction',
  'Off-Day Swap',
  'Overtime',
  'Half Day',
];

const LEAVE_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: 'Leave', label: 'Regular Leave / Off-Day' },
  { value: 'Day in Lieu', label: 'Day in Lieu (Comp-Off)' },
  { value: 'Advance Leave', label: 'Advance Leave' },
  { value: 'Annual Leave', label: 'Annual Leave' },
  { value: 'Sick Leave', label: 'Sick Leave' },
  { value: 'Emergency Leave', label: 'Emergency Leave' },
];

const statusBadgeClass = (status: string) => {
  if (status === 'Approved') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (status === 'Rejected') return 'bg-rose-50 text-rose-700 border-rose-200';
  return 'bg-amber-50 text-amber-800 border-amber-200';
};

const requestTypeBadgeClass = (type?: string) => {
  switch (type) {
    case 'Missed Check-In':
    case 'Missed Check-Out':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    case 'Time Correction':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'Off-Day Swap':
      return 'bg-purple-50 text-purple-800 border-purple-200';
    case 'Overtime':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Half Day':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-200';
  }
};

function StaffRequestsPageInner() {
  const firestore = useFirestore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();

  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);

  const roleLower = String(profile?.role || '').trim().toLowerCase();
  const isClient = roleLower === 'client';
  const isPrivileged = ['admin', 'administrator', 'hr', 'manager', 'office-staff'].includes(roleLower);

  const [requests, setRequests] = useState<StaffRequestRecord[]>([]);
  const [isRequestsLoading, setIsRequestsLoading] = useState(true);
  const [reqStatusFilter, setReqStatusFilter] = useState<string>('all');
  const [reqTypeFilter, setReqTypeFilter] = useState<string>('all');
  const [reqSearch, setReqSearch] = useState<string>('');

  // Submit Request Modal State
  const [showNewRequestModal, setShowNewRequestModal] = useState(false);
  const [reqType, setReqType] = useState<AttendanceRequestType>('Leave');
  const [reqLeaveSubType, setReqLeaveSubType] = useState<string>('');
  const [reqStartDate, setReqStartDate] = useState<string>(todayStr);
  const [reqEndDate, setReqEndDate] = useState<string>(todayStr);
  const [reqTimeIn, setReqTimeIn] = useState<string>('09:00');
  const [reqTimeOut, setReqTimeOut] = useState<string>('18:00');
  const [reqSwapDate, setReqSwapDate] = useState<string>('');
  const [reqReason, setReqReason] = useState<string>('');
  const [reqTargetApproverUid, setReqTargetApproverUid] = useState<string>('ALL');
  const [isSubmittingReq, setIsSubmittingReq] = useState(false);

  // Admin Review Modal State
  const [reviewingReq, setReviewingReq] = useState<StaffRequestRecord | null>(null);
  const [reviewAction, setReviewAction] = useState<'Approved' | 'Rejected'>('Approved');
  const [reviewNote, setReviewNote] = useState('');
  const [isReviewing, setIsReviewing] = useState(false);

  const usersCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'users') : null),
    [firestore]
  );
  const { data: users } = useCollection<UserProfile>(usersCollection);

  const approverUsers = useMemo(() => {
    return (users || [])
      .filter((u) => {
        const r = String(u.role || '').toLowerCase();
        const st = String(u.status || '').toLowerCase();
        return (
          (r === 'admin' || r === 'administrator' || r === 'manager' || r === 'hr') &&
          st === 'active' &&
          u.uid !== profile?.uid
        );
      })
      .sort((a, b) => (a.displayName || a.email).localeCompare(b.displayName || b.email));
  }, [users, profile?.uid]);

  useEffect(() => {
    if (!isAuthLoading && isClient) {
      router.push('/dashboard');
    }
  }, [isAuthLoading, isClient, router]);

  // Support deep-link pre-fill (e.g. from Attendance "Fix Punch")
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      const t = searchParams.get('type') as AttendanceRequestType | null;
      const d = searchParams.get('date');
      const tin = searchParams.get('in');
      const tout = searchParams.get('out');
      if (t && REQUEST_TYPES.includes(t)) setReqType(t);
      if (d) {
        setReqStartDate(d);
        setReqEndDate(d);
      }
      if (tin) setReqTimeIn(tin);
      if (tout) setReqTimeOut(tout);
      setShowNewRequestModal(true);
    }
  }, [searchParams]);

  const loadRequests = useCallback(
    async (silent = false) => {
      if (!profile) return;
      if (!silent) setIsRequestsLoading(true);
      try {
        const res = await fetch('/api/attendance/requests?scope=auto', { cache: 'no-store' });
        const json = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(json.data)) {
          setRequests(json.data);
        }
      } catch {
        // ignore
      } finally {
        if (!silent) setIsRequestsLoading(false);
      }
    },
    [profile]
  );

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useRealtimeSubscription(['attendanceRequests', 'leaveRequests'], () => {
    loadRequests(true);
  });

  const handleSubmitRequest = async () => {
    if (reqType === 'Leave' && !reqLeaveSubType) {
      toast({
        variant: 'destructive',
        title: 'Leave Type Required',
        description: 'Please select a Leave Type before submitting.',
      });
      return;
    }
    if (!reqStartDate || reqReason.trim().length < 3) {
      toast({
        variant: 'destructive',
        title: 'Incomplete Form',
        description: 'Please select date(s) and enter a clear reason.',
      });
      return;
    }
    setIsSubmittingReq(true);
    try {
      const needsIn = ['Missed Check-In', 'Time Correction', 'Overtime'].includes(reqType);
      const needsOut = ['Missed Check-Out', 'Time Correction', 'Overtime'].includes(reqType);
      const isMultiDay = reqType === 'Leave';
      const effectiveRequestType = reqType === 'Leave' ? reqLeaveSubType : reqType;

      const res = await fetch('/api/attendance/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: effectiveRequestType,
          startDate: reqStartDate,
          endDate: isMultiDay ? reqEndDate || reqStartDate : reqStartDate,
          requestedTimeIn: needsIn ? reqTimeIn : null,
          requestedTimeOut: needsOut ? reqTimeOut : null,
          swapWithDate: reqType === 'Off-Day Swap' ? reqSwapDate || null : null,
          reason: reqReason.trim(),
          targetApproverUid: reqTargetApproverUid !== 'ALL' ? reqTargetApproverUid : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not submit request.');

      toast({
        title: 'Request Submitted',
        description: `${effectiveRequestType} request submitted. Notification sent to ${json.notifiedAdmins ?? 0} approver(s).`,
      });
      setShowNewRequestModal(false);
      setReqReason('');
      setReqLeaveSubType('');
      setReqTargetApproverUid('ALL');
      await loadRequests(true);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Submission Failed', description: err?.message });
    } finally {
      setIsSubmittingReq(false);
    }
  };

  const handleReviewSubmit = async () => {
    if (!reviewingReq) return;
    setIsReviewing(true);
    try {
      const res = await fetch(`/api/attendance/requests/${reviewingReq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: reviewAction, adminNote: reviewNote.trim() || null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Review failed.');

      toast({
        title: `Request ${reviewAction}`,
        description: json.attendanceSynced
          ? `${reviewingReq.userName}'s request was ${reviewAction.toLowerCase()} and attendance log updated automatically.`
          : `${reviewingReq.userName}'s request was ${reviewAction.toLowerCase()}.`,
      });
      setReviewingReq(null);
      setReviewNote('');
      await loadRequests(true);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Action Failed', description: err?.message });
    } finally {
      setIsReviewing(false);
    }
  };

  const handleDeleteRequest = async (id: string) => {
    try {
      const res = await fetch(`/api/attendance/requests/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error || 'Delete failed.');
      }
      toast({ title: 'Request Deleted' });
      await loadRequests(true);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err?.message });
    }
  };

  const pendingCount = useMemo(() => requests.filter((r) => r.status === 'Pending').length, [requests]);
  const approvedCount = useMemo(() => requests.filter((r) => r.status === 'Approved').length, [requests]);
  const rejectedCount = useMemo(() => requests.filter((r) => r.status === 'Rejected').length, [requests]);

  const filteredRequests = useMemo(() => {
    const q = reqSearch.trim().toLowerCase();
    return requests.filter((r) => {
      if (reqStatusFilter !== 'all' && r.status !== reqStatusFilter) return false;
      if (reqTypeFilter !== 'all' && (r.requestType || 'Leave') !== reqTypeFilter) return false;
      if (q) {
        const hay = `${r.userName} ${r.requestType || 'Leave'} ${r.reason} ${r.startDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, reqStatusFilter, reqTypeFilter, reqSearch]);

  if (isAuthLoading || isClient) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Staff Requests"
        subtitle={
          isPrivileged
            ? 'Review, approve, or reject leave, punch correction, off-day swap, and overtime requests.'
            : 'Submit leave, missed punch, time correction, swap, or overtime requests and track approval status.'
        }
        badge={pendingCount > 0 ? `${pendingCount} Pending` : undefined}
        icon={<ClipboardList className="h-5 w-5" />}
        actions={
          <Button
            size="sm"
            onClick={() => {
              setReqType('Leave');
              setReqStartDate(todayStr);
              setReqEndDate(todayStr);
              setShowNewRequestModal(true);
            }}
            className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all"
          >
            <CalendarPlus className="mr-1.5 h-3.5 w-3.5" />
            Submit Request
          </Button>
        }
      />

      <MatrixKpiGrid className="grid-cols-2 lg:grid-cols-4">
        <MatrixKpiCard
          label="Total Requests"
          value={requests.length}
          valueClassName="text-slate-900"
          iconBgClassName="bg-slate-100 text-slate-700"
          icon={<Inbox className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Pending"
          value={pendingCount}
          valueClassName="text-amber-700"
          iconBgClassName="bg-amber-50 text-amber-600"
          icon={<Clock className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Approved"
          value={approvedCount}
          valueClassName="text-emerald-700"
          iconBgClassName="bg-emerald-50 text-emerald-600"
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Rejected"
          value={rejectedCount}
          valueClassName="text-rose-700"
          iconBgClassName="bg-rose-50 text-rose-600"
          icon={<XCircle className="h-4.5 w-4.5" />}
        />
      </MatrixKpiGrid>

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold">
              {isPrivileged ? 'All Staff Requests & Approvals' : 'My Submitted Requests'}
            </CardTitle>
            <CardDescription className="text-xs">
              {isPrivileged
                ? 'Approving missed punch or time correction requests updates the attendance log automatically.'
                : 'Track live status updates and reviewer notes on your submitted requests.'}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2.5" />
              <Input
                value={reqSearch}
                onChange={(e) => setReqSearch(e.target.value)}
                placeholder="Search requests..."
                className="h-8 pl-8 text-xs w-44 bg-white"
              />
            </div>
            <Select value={reqStatusFilter} onValueChange={setReqStatusFilter}>
              <SelectTrigger className="h-8 w-32 text-xs bg-white">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Approved">Approved</SelectItem>
                <SelectItem value="Rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <Select value={reqTypeFilter} onValueChange={setReqTypeFilter}>
              <SelectTrigger className="h-8 w-40 text-xs bg-white">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                {REQUEST_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isRequestsLoading ? (
            <div className="p-6 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                <TableRow className="hover:bg-transparent border-none">
                  {isPrivileged && (
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                      Staff
                    </TableHead>
                  )}
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                    Type
                  </TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                    Date(s) &amp; Time
                  </TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                    Reason
                  </TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                    Status
                  </TableHead>
                  <TableHead className="text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-4">
                    Action
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRequests.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={isPrivileged ? 6 : 5} className="text-center py-12 text-xs text-gray-500">
                      No requests found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRequests.map((req) => (
                    <TableRow key={req.id}>
                      {isPrivileged && (
                        <TableCell className="text-xs font-bold text-gray-900">{req.userName}</TableCell>
                      )}
                      <TableCell>
                        <Badge variant="outline" className={cn('text-[10px] font-bold', requestTypeBadgeClass(req.requestType))}>
                          {req.requestType || 'Leave'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-gray-700">
                        <div className="font-semibold">
                          {req.startDate === req.endDate ? req.startDate : `${req.startDate} → ${req.endDate}`}
                        </div>
                        {(req.requestedTimeIn || req.requestedTimeOut) && (
                          <div className="text-[11px] text-gray-500">
                            {req.requestedTimeIn || '--:--'} - {req.requestedTimeOut || '--:--'}
                          </div>
                        )}
                        {req.swapWithDate && (
                          <div className="text-[11px] text-purple-700">Swap with: {req.swapWithDate}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-gray-600 max-w-xs">
                        <p className="line-clamp-2">{req.reason}</p>
                        {req.adminNote && (
                          <p className="text-[11px] text-[#2e5b3e] font-medium mt-0.5">
                            Note: {req.adminNote}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={cn('text-[10px] font-bold', statusBadgeClass(req.status))}>
                          {req.status}
                        </Badge>
                        {req.reviewedByName && (
                          <p className="text-[10px] text-gray-400 mt-0.5">by {req.reviewedByName}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-right pr-4">
                        <div className="inline-flex items-center justify-end gap-1">
                          {isPrivileged && req.status === 'Pending' && (
                            <>
                              <Button
                                size="sm"
                                className="h-7 px-2.5 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                                onClick={() => {
                                  setReviewingReq(req);
                                  setReviewAction('Approved');
                                  setReviewNote('');
                                }}
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-[11px] font-bold border-rose-200 text-rose-700 hover:bg-rose-50"
                                onClick={() => {
                                  setReviewingReq(req);
                                  setReviewAction('Rejected');
                                  setReviewNote('');
                                }}
                              >
                                Reject
                              </Button>
                            </>
                          )}
                          {(isPrivileged || (req.userId === profile?.uid && req.status === 'Pending')) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-rose-600 hover:bg-rose-50"
                              onClick={() => handleDeleteRequest(req.id)}
                              title="Delete request"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* SUBMIT REQUEST MODAL (Mobile Design Pattern) */}
      <Dialog open={showNewRequestModal} onOpenChange={setShowNewRequestModal}>
        <DialogContent className="sm:max-w-lg p-0 overflow-hidden rounded-2xl border-0 shadow-2xl [&>button]:hidden">
          <div className="bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
                <Send className="h-4.5 w-4.5" />
              </div>
              <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
                <DialogTitle className="text-base font-bold text-white leading-tight">
                  Submit Request
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                  Leave, punch correction, swap or overtime
                </DialogDescription>
              </DialogHeader>
            </div>
            <button
              type="button"
              onClick={() => setShowNewRequestModal(false)}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="px-5 py-4 space-y-4 max-h-[75vh] overflow-y-auto bg-white">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Send Request To
              </Label>
              <Select value={reqTargetApproverUid} onValueChange={setReqTargetApproverUid}>
                <SelectTrigger className="h-10 rounded-xl border-emerald-200/80 bg-white text-xs font-semibold text-slate-800">
                  <SelectValue placeholder="All Admins & Managers" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Admins &amp; Managers</SelectItem>
                  {approverUsers.map((u) => {
                    const roleText =
                      String(u.role || '').toLowerCase() === 'hr'
                        ? 'HR'
                        : String(u.role || '').replace(/\b\w/g, (c) => c.toUpperCase());
                    return (
                      <SelectItem key={u.uid} value={u.uid}>
                        {u.displayName || u.email} ({roleText})
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Request Type
              </Label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { type: 'Leave' as AttendanceRequestType, icon: Umbrella },
                    { type: 'Missed Check-In' as AttendanceRequestType, icon: LogIn },
                    { type: 'Missed Check-Out' as AttendanceRequestType, icon: LogOut },
                    { type: 'Time Correction' as AttendanceRequestType, icon: Clock },
                    { type: 'Off-Day Swap' as AttendanceRequestType, icon: ArrowLeftRight },
                    { type: 'Overtime' as AttendanceRequestType, icon: Timer },
                    { type: 'Half Day' as AttendanceRequestType, icon: CalendarDays },
                  ] as const
                ).map(({ type, icon: IconComp }) => {
                  const active = reqType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setReqType(type)}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all',
                        active
                          ? 'bg-[#244e34] text-white border-[#244e34] shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40'
                      )}
                    >
                      <IconComp className={cn('h-3.5 w-3.5', active ? 'text-white' : 'text-[#244e34]')} />
                      {type}
                    </button>
                  );
                })}
              </div>
            </div>

            {reqType === 'Leave' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                    Leave Type *
                  </Label>
                  <span className="text-[11px] font-semibold text-amber-600">Select one option</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {LEAVE_TYPE_OPTIONS.map((opt) => {
                    const selected = reqLeaveSubType === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setReqLeaveSubType(opt.value)}
                        className={cn(
                          'flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-xs font-medium transition-all',
                          selected
                            ? 'border-[#244e34] bg-emerald-50/70 text-[#1d442d] font-bold shadow-2xs'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-200 hover:bg-slate-50/70'
                        )}
                      >
                        <span
                          className={cn(
                            'h-4 w-4 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                            selected ? 'border-[#244e34] bg-[#244e34]' : 'border-slate-300 bg-slate-100'
                          )}
                        >
                          {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-600">
                  {reqType === 'Leave' ? 'Start Date' : 'Date'}
                </Label>
                <Input
                  type="date"
                  value={reqStartDate}
                  onChange={(e) => {
                    setReqStartDate(e.target.value);
                    if (reqEndDate && e.target.value > reqEndDate) {
                      setReqEndDate(e.target.value);
                    }
                  }}
                  className="h-10 rounded-xl border-emerald-200/80 text-xs font-semibold"
                />
              </div>

              {reqType === 'Leave' && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">End Date</Label>
                  <Input
                    type="date"
                    value={reqEndDate}
                    min={reqStartDate}
                    onChange={(e) => setReqEndDate(e.target.value)}
                    className="h-10 rounded-xl border-emerald-200/80 text-xs font-semibold"
                  />
                </div>
              )}

              {reqType === 'Off-Day Swap' && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Swap With Date</Label>
                  <Input
                    type="date"
                    value={reqSwapDate}
                    onChange={(e) => setReqSwapDate(e.target.value)}
                    className="h-10 rounded-xl border-emerald-200/80 text-xs font-semibold"
                  />
                </div>
              )}

              {['Missed Check-In', 'Time Correction', 'Overtime'].includes(reqType) && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Check-In / Start Time</Label>
                  <Input
                    type="time"
                    value={reqTimeIn}
                    onChange={(e) => setReqTimeIn(e.target.value)}
                    className="h-10 rounded-xl border-emerald-200/80 text-xs font-semibold"
                  />
                </div>
              )}

              {['Missed Check-Out', 'Time Correction', 'Overtime'].includes(reqType) && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Check-Out / End Time</Label>
                  <Input
                    type="time"
                    value={reqTimeOut}
                    onChange={(e) => setReqTimeOut(e.target.value)}
                    className="h-10 rounded-xl border-emerald-200/80 text-xs font-semibold"
                  />
                </div>
              )}
            </div>

            {reqType === 'Leave' && reqStartDate && (
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200/70 px-3 py-1.5 text-xs font-bold text-[#244e34]">
                  <CalendarCheck className="h-3.5 w-3.5" />
                  {(() => {
                    const s = new Date(reqStartDate).getTime();
                    const e = new Date(reqEndDate || reqStartDate).getTime();
                    const days = !Number.isNaN(s) && !Number.isNaN(e) && e >= s ? Math.floor((e - s) / 86400000) + 1 : 1;
                    return `Duration: ${days} ${days === 1 ? 'Day' : 'Days'}`;
                  })()}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Reason / Details *
              </Label>
              <Textarea
                rows={3}
                placeholder="Write a short reason (min 3 characters)..."
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                className="rounded-xl border-slate-200 focus:border-emerald-400 text-xs resize-none"
              />
            </div>
          </div>

          <div className="px-5 py-3.5 bg-white border-t border-slate-100 grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowNewRequestModal(false)}
              className="h-11 rounded-xl font-semibold text-slate-700 border-slate-200 hover:bg-slate-50"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSubmitRequest}
              disabled={
                isSubmittingReq ||
                reqReason.trim().length < 3 ||
                (reqType === 'Leave' && !reqLeaveSubType)
              }
              className="h-11 rounded-xl font-bold bg-[#244e34] hover:bg-[#1b3c27] text-white disabled:bg-slate-200 disabled:text-slate-400"
            >
              {isSubmittingReq ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Send Request
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* APPROVE / REJECT REVIEW MODAL */}
      <Dialog open={!!reviewingReq} onOpenChange={(o) => !o && setReviewingReq(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewAction === 'Approved' ? 'Approve Request' : 'Reject Request'}
            </DialogTitle>
            <DialogDescription>
              {reviewingReq?.userName} — <strong>{reviewingReq?.requestType || 'Leave'}</strong> (
              {reviewingReq?.startDate})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs text-gray-700">
              {reviewingReq?.reason}
            </div>
            {reviewAction === 'Approved' &&
              ['Missed Check-In', 'Missed Check-Out', 'Time Correction'].includes(
                reviewingReq?.requestType || ''
              ) && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  Approving this request will automatically update the employee&apos;s attendance record with the requested times.
                </div>
              )}
            <div className="space-y-1.5">
              <Label>Reviewer Note (optional)</Label>
              <Textarea
                rows={2}
                placeholder="Add a note for the staff member..."
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewingReq(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleReviewSubmit}
              disabled={isReviewing}
              className={
                reviewAction === 'Approved'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }
            >
              {isReviewing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm {reviewAction}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function StaffRequestsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      }
    >
      <StaffRequestsPageInner />
    </Suspense>
  );
}
