'use client';

import React, { useMemo, useState, useEffect, useCallback, Suspense } from 'react';
import { useRealtimeSubscription } from '@/lib/realtime-client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useFirestore,
  useCollection,
  useMemoFirebase,
  useAuth,
  addDocumentNonBlocking,
  updateDocumentNonBlocking,
} from '@/firebase';
import { collection, query, where, doc, writeBatch } from 'firebase/firestore';
import type {
  TimeAttendance,
  UserProfile,
  LeaveRequest,
  LeaveRequestStatus,
  AttendanceRequestType,
  Schedule,
} from '@/lib/types';
import { format, subDays, eachDayOfInterval, getDay } from 'date-fns';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Clock,
  LogIn,
  LogOut,
  Trash2,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  MapPin,
  FileText,
  Moon,
  BellRing,
  CheckCircle2,
  XCircle,
  Loader2,
  Users,
  Search,
  Download,
  PlusCircle,
  Send,
  History,
  BarChart3,
  Inbox,
  Edit3,
  AlertCircle,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn, formatTime12h } from '@/lib/utils';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';

const REQUEST_TYPES: AttendanceRequestType[] = [
  'Leave',
  'Missed Check-In',
  'Missed Check-Out',
  'Time Correction',
  'Off-Day Swap',
  'Overtime',
  'Half Day',
];

const LEAVE_TYPE_OPTIONS = [
  { value: 'Leave', label: 'Regular Leave / Off-Day' },
  { value: 'Day in Lieu', label: 'Day in Lieu (Comp-Off)' },
  { value: 'Advance Leave', label: 'Advance Leave' },
  { value: 'Annual Leave', label: 'Annual Leave' },
  { value: 'Sick Leave', label: 'Sick Leave' },
  { value: 'Emergency Leave', label: 'Emergency Leave' },
];

const statusColors: Record<LeaveRequestStatus, string> = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-800 border-rose-200',
};

const requestTypeColors = (type?: string) => {
  switch (type) {
    case 'Leave':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'Missed Check-In':
    case 'Missed Check-Out':
    case 'Time Correction':
      return 'bg-purple-50 text-purple-800 border-purple-200';
    case 'Off-Day Swap':
      return 'bg-cyan-50 text-cyan-800 border-cyan-200';
    case 'Overtime':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Half Day':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-200';
  }
};

function formatDurationMs(ms: number): string {
  if (ms <= 0 || isNaN(ms)) return '0h 00m';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

function formatDurationShort(checkIn?: string | null, checkOut?: string | null): string {
  if (!checkIn || !checkOut) return '—';
  const diff = new Date(checkOut).getTime() - new Date(checkIn).getTime();
  if (diff <= 0 || isNaN(diff)) return '—';
  const totalMin = Math.floor(diff / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function AttendancePageInner() {
  const firestore = useFirestore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();

  const [now, setNow] = useState(new Date());
  const [isClearing, setIsClearing] = useState(false);
  const [canCheckOut, setCanCheckOut] = useState(false);
  const [canCheckIn, setCanCheckIn] = useState(false);
  const [checkInAvailableTime, setCheckInAvailableTime] = useState<Date | null>(null);
  const [isPunching, setIsPunching] = useState(false);

  const isClient = profile?.role === 'client';
  const isAdmin = profile?.role === 'admin';
  const isManager = profile?.role === 'manager';
  const isOfficeStaff = profile?.role === 'office-staff';
  const isSystemAdmin = isAdmin || isManager;
  const isPrivileged = isSystemAdmin || isOfficeStaff;
  const canDoAttendance = useMemo(
    () => ['project staff', 'sales', 'manager', 'office-staff'].includes(profile?.role || ''),
    [profile]
  );

  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<string>(initialTab || (isPrivileged ? 'live' : 'my-logs'));

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    } else if (!isAuthLoading && profile) {
      setActiveTab(isPrivileged ? 'live' : 'my-logs');
    }
  }, [initialTab, isAuthLoading, profile, isPrivileged]);

  // Filters
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [selectedReportUserId, setSelectedReportUserId] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');
  const [expandedUsers, setExpandedUsers] = useState<string[]>([]);
  const [liveSearch, setLiveSearch] = useState('');

  // Requests state (via dedicated Push-enabled API)
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [isRequestsLoading, setIsRequestsLoading] = useState(true);
  const [publicHolidays, setPublicHolidays] = useState<Array<{ id: string; date: string; name: string; type: string }>>([]);
  const [reqStatusFilter, setReqStatusFilter] = useState<string>('all');
  const [reqTypeFilter, setReqTypeFilter] = useState<string>('all');
  const [reqSearch, setReqSearch] = useState('');

  // New Request Modal
  const [showNewRequestModal, setShowNewRequestModal] = useState(false);
  const [reqType, setReqType] = useState<AttendanceRequestType>('Leave');
  const [reqLeaveSubType, setReqLeaveSubType] = useState<string>('');
  const [reqStartDate, setReqStartDate] = useState(todayStr);
  const [reqEndDate, setReqEndDate] = useState(todayStr);
  const [reqTimeIn, setReqTimeIn] = useState('09:00');
  const [reqTimeOut, setReqTimeOut] = useState('18:00');
  const [reqSwapDate, setReqSwapDate] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [isSubmittingReq, setIsSubmittingReq] = useState(false);

  // Admin Review Modal
  const [reviewingReq, setReviewingReq] = useState<LeaveRequest | null>(null);
  const [reviewAction, setReviewAction] = useState<'Approved' | 'Rejected'>('Approved');
  const [reviewNote, setReviewNote] = useState('');
  const [isReviewing, setIsReviewing] = useState(false);

  // Admin Manual Punch / Regularize Modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualUserId, setManualUserId] = useState('');
  const [manualDate, setManualDate] = useState(todayStr);
  const [manualTimeIn, setManualTimeIn] = useState('09:00');
  const [manualTimeOut, setManualTimeOut] = useState('');
  const [manualAttId, setManualAttId] = useState<string | null>(null);
  const [isSavingManual, setIsSavingManual] = useState(false);
  const [remindingUid, setRemindingUid] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthLoading && isClient) {
      router.push('/dashboard');
    }
  }, [isAuthLoading, isClient, router]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadRequests = useCallback(async (silent = false) => {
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
  }, [profile]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const loadHolidays = useCallback(() => {
    if (!profile) return;
    fetch('/api/admin/holidays', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json && Array.isArray(json.holidays)) {
          setPublicHolidays(json.holidays);
        }
      })
      .catch(() => {});
  }, [profile]);

  useEffect(() => {
    loadHolidays();
  }, [loadHolidays]);

  useRealtimeSubscription(['attendanceRequests', 'leaveRequests'], () => {
    loadRequests(true);
  });

  useRealtimeSubscription(['holidays'], () => {
    loadHolidays();
  });

  // Firestore collections
  const myAttendanceQuery = useMemoFirebase(() => {
    if (!firestore || !profile || !canDoAttendance) return null;
    return query(collection(firestore, 'timeAttendance'), where('userId', '==', profile.uid));
  }, [firestore, profile, canDoAttendance]);
  const { data: myAttendances, isLoading: isMyAttendancesLoading } =
    useCollection<TimeAttendance>(myAttendanceQuery);

  const allAttendanceCollection = useMemoFirebase(() => {
    if (!firestore || !profile || !isPrivileged) return null;
    return collection(firestore, 'timeAttendance');
  }, [firestore, profile, isPrivileged]);
  const { data: allAttendances, isLoading: isAllAttendancesLoading } =
    useCollection<TimeAttendance>(allAttendanceCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const schedulesCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'schedules') : null),
    [firestore]
  );
  const { data: allSchedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

  const latestAttendance = useMemo(() => {
    if (!myAttendances || myAttendances.length === 0) return null;
    const todayAttendance = myAttendances.filter((att) => att.date === todayStr);
    if (todayAttendance.length === 0) return null;
    return [...todayAttendance].sort(
      (a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime()
    )[0];
  }, [myAttendances, todayStr]);

  const lastCheckoutRecord = useMemo(() => {
    if (!myAttendances || myAttendances.length === 0) return null;
    const recordsWithCheckout = myAttendances.filter((att) => att.checkOutTime);
    if (recordsWithCheckout.length === 0) return null;
    return recordsWithCheckout.sort(
      (a, b) => new Date(b.checkOutTime!).getTime() - new Date(a.checkOutTime!).getTime()
    )[0];
  }, [myAttendances]);

  const isCheckedIn = Boolean(latestAttendance && !latestAttendance.checkOutTime);

  const todayHolidayBlock = useMemo(() => {
    if (!profile?.uid) return null;
    const holiday = publicHolidays.find((h) => String(h.date || '').slice(0, 10) === todayStr);
    if (!holiday) return null;

    const todaySchedule = (allSchedules || []).find(
      (s) => String(s?.date || '').slice(0, 10) === todayStr
    );
    let isAssigned = false;
    if (todaySchedule) {
      const offSet = new Set<string>([
        ...((todaySchedule.offDayUids || []) as string[]),
        ...((todaySchedule.dayInLieuUids || []) as string[]),
      ]);
      if (!offSet.has(profile.uid)) {
        let parsed: any = (todaySchedule as any).assignments;
        if (typeof parsed === 'string') {
          try {
            parsed = JSON.parse(parsed);
          } catch {
            parsed = null;
          }
        }
        if (parsed && typeof parsed === 'object') {
          outer: for (const catMap of Object.values(parsed)) {
            if (!catMap || typeof catMap !== 'object') continue;
            for (const uids of Object.values(catMap as Record<string, any>)) {
              if (Array.isArray(uids) && uids.includes(profile.uid)) {
                isAssigned = true;
                break outer;
              }
            }
          }
        }
      }
    }

    if (isAssigned) return null;
    const hType = holiday.type || 'Public Holiday';
    const hName = holiday.name || 'Holiday';
    return {
      name: hName,
      type: hType,
      reason: `Check-in is not allowed on ${hType} (${hName}) because no schedule is assigned to you for today.`,
    };
  }, [publicHolidays, allSchedules, todayStr, profile?.uid]);

  useEffect(() => {
    if (!canDoAttendance) return;
    if (isCheckedIn && latestAttendance) {
      const checkInTime = new Date(latestAttendance.checkInTime);
      const oneHourLater = new Date(checkInTime.getTime() + 60 * 60 * 1000);
      setCanCheckOut(now >= oneHourLater);
    } else {
      setCanCheckOut(false);
    }

    if (!isCheckedIn) {
      if (lastCheckoutRecord && lastCheckoutRecord.checkOutTime) {
        const lastCheckoutTime = new Date(lastCheckoutRecord.checkOutTime);
        const fifteenMinutesLater = new Date(lastCheckoutTime.getTime() + 15 * 60 * 1000);
        setCheckInAvailableTime(fifteenMinutesLater);
        setCanCheckIn(now >= fifteenMinutesLater);
      } else {
        setCanCheckIn(true);
        setCheckInAvailableTime(null);
      }
    } else {
      setCanCheckIn(false);
    }
  }, [now, isCheckedIn, lastCheckoutRecord, latestAttendance, canDoAttendance]);

  const handleCheckIn = () => {
    if (!firestore || !profile || !canDoAttendance) return;
    if (todayHolidayBlock) {
      toast({
        variant: 'destructive',
        title: 'Check-In Not Allowed',
        description: todayHolidayBlock.reason,
      });
      return;
    }
    if (!navigator.geolocation) {
      toast({ variant: 'destructive', title: 'Geolocation Unsupported', description: 'Your browser does not support GPS.' });
      return;
    }
    if (!canCheckIn) {
      toast({
        variant: 'destructive',
        title: 'Cooldown Active',
        description: `You can check in again after ${checkInAvailableTime ? format(checkInAvailableTime, 'p') : 'shortly'}.`,
      });
      return;
    }
    setIsPunching(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          await addDocumentNonBlocking(collection(firestore, 'timeAttendance'), {
            userId: profile.uid,
            checkInTime: new Date().toISOString(),
            date: todayStr,
            checkInLatitude: latitude,
            checkInLongitude: longitude,
          });
          toast({ title: 'Checked In', description: `GPS check-in recorded at ${format(new Date(), 'p')}` });
        } catch (err: any) {
          toast({
            variant: 'destructive',
            title: 'Check-In Blocked',
            description: err?.message || 'Unable to check in right now.',
          });
        } finally {
          setIsPunching(false);
        }
      },
      (error) => {
        setIsPunching(false);
        toast({
          variant: 'destructive',
          title: 'Location Error',
          description: `Could not get location: ${error.message}. Please allow browser GPS.`,
        });
      }
    );
  };

  const handleCheckOut = () => {
    if (!firestore || !latestAttendance || !canDoAttendance) return;
    if (!canCheckOut) {
      const oneHourLater = new Date(new Date(latestAttendance.checkInTime).getTime() + 60 * 60 * 1000);
      toast({
        variant: 'destructive',
        title: 'Check-Out Locked',
        description: `Minimum 1 hour shift required. You can check out after ${format(oneHourLater, 'p')}.`,
      });
      return;
    }
    if (!navigator.geolocation) {
      toast({ variant: 'destructive', title: 'Geolocation Unsupported', description: 'Your browser does not support GPS.' });
      return;
    }
    setIsPunching(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        updateDocumentNonBlocking(doc(firestore, 'timeAttendance', latestAttendance.id), {
          checkOutTime: new Date().toISOString(),
          checkOutLatitude: latitude,
          checkOutLongitude: longitude,
        });
        setIsPunching(false);
        toast({ title: 'Checked Out', description: `GPS check-out recorded at ${format(new Date(), 'p')}` });
      },
      (error) => {
        setIsPunching(false);
        toast({
          variant: 'destructive',
          title: 'Location Error',
          description: `Could not get location: ${error.message}.`,
        });
      }
    );
  };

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
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not submit request.');

      toast({
        title: 'Request Sent to Admin',
        description: `${effectiveRequestType} request submitted. Push notification sent to ${json.notifiedAdmins ?? 0} admin/manager(s).`,
      });
      setShowNewRequestModal(false);
      setReqReason('');
      setReqLeaveSubType('');
      await loadRequests();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Submission Failed', description: err?.message });
    } finally {
      setIsSubmittingReq(false);
    }
  };

  const handleConfirmReview = async () => {
    if (!reviewingReq) return;
    setIsReviewing(true);
    try {
      const res = await fetch(`/api/attendance/requests/${encodeURIComponent(reviewingReq.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: reviewAction,
          adminNote: reviewNote.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Failed to update request.');

      toast({
        title: `Request ${reviewAction}`,
        description: json.attendanceSynced
          ? 'Approved, attendance log updated automatically, and push alert sent to staff.'
          : `${reviewingReq.userName} has been notified via push notification.`,
      });
      setReviewingReq(null);
      setReviewNote('');
      await loadRequests();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Action Failed', description: err?.message });
    } finally {
      setIsReviewing(false);
    }
  };

  const handleDeleteRequest = async (reqId: string) => {
    try {
      const res = await fetch(`/api/attendance/requests/${encodeURIComponent(reqId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'Could not delete request.');
      }
      toast({ title: 'Request Removed', description: 'The request has been deleted.' });
      await loadRequests();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err?.message });
    }
  };

  const handleSaveManualPunch = async () => {
    if (!manualUserId || !manualDate || !manualTimeIn) {
      toast({ variant: 'destructive', title: 'Missing Fields', description: 'Select staff, date, and check-in time.' });
      return;
    }
    setIsSavingManual(true);
    try {
      const res = await fetch('/api/attendance/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'manual-punch',
          attendanceId: manualAttId,
          userId: manualUserId,
          date: manualDate,
          checkInTime: manualTimeIn,
          checkOutTime: manualTimeOut || null,
          notifyStaff: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Failed to save attendance.');

      toast({
        title: 'Attendance Saved',
        description: 'Attendance log updated and push alert sent to the staff member.',
      });
      setShowManualModal(false);
      setManualAttId(null);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message });
    } finally {
      setIsSavingManual(false);
    }
  };

  const handleRemindCheckIn = async (userIds: string[], label: string) => {
    if (userIds.length === 0) return;
    setRemindingUid(label);
    try {
      const res = await fetch('/api/attendance/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'remind-checkin',
          userIds,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Failed to send reminder.');
      toast({
        title: 'Push Reminder Sent',
        description: `Check-in reminder delivered to ${json.remindedCount ?? userIds.length} staff member(s).`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Reminder Failed', description: err?.message });
    } finally {
      setRemindingUid(null);
    }
  };

  const handleClearAll = async () => {
    if (!firestore || !allAttendances || !isSystemAdmin) return;
    setIsClearing(true);
    const batch = writeBatch(firestore);
    allAttendances.forEach((att) => batch.delete(doc(firestore, 'timeAttendance', att.id)));
    try {
      await batch.commit();
      toast({ title: 'Records Cleared', description: 'All attendance logs deleted.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
      setIsClearing(false);
    }
  };

  // Tracked active staff
  const trackedStaff = useMemo(() => {
    const trackedRoles = ['project staff', 'sales', 'manager', 'office-staff'];
    return (users || [])
      .filter(
        (u) =>
          trackedRoles.includes(u.role) &&
          String(u.status || '').toLowerCase() === 'active' &&
          u.jobType !== 'Terminated' &&
          u.jobType !== 'Resigned'
      )
      .sort((a, b) => (a.displayName || a.email).localeCompare(b.displayName || b.email));
  }, [users]);

  const todaySchedule = useMemo(
    () => allSchedules?.find((s) => s.date === todayStr) || null,
    [allSchedules, todayStr]
  );

  const todayPunches = useMemo(() => {
    if (!allAttendances || !users) return [];
    const q = liveSearch.trim().toLowerCase();
    return allAttendances
      .filter((att) => att.date === todayStr)
      .map((att) => {
        const u = users.find((user) => user.uid === att.userId);
        return {
          ...att,
          userName: u?.displayName || u?.email || 'Unknown',
          photoURL: u?.photoURL || null,
          role: u?.role || '',
        };
      })
      .filter((r) => !q || r.userName.toLowerCase().includes(q))
      .sort((a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime());
  }, [allAttendances, users, todayStr, liveSearch]);

  const onShiftTodayCount = useMemo(
    () => todayPunches.filter((p) => !p.checkOutTime).length,
    [todayPunches]
  );
  const completedTodayCount = useMemo(
    () => todayPunches.filter((p) => !!p.checkOutTime).length,
    [todayPunches]
  );

  const notCheckedInStaff = useMemo(() => {
    const checkedInIds = new Set(todayPunches.map((p) => p.userId));
    const offIds = new Set([
      ...(todaySchedule?.offDayUids || []),
      ...(todaySchedule?.dayInLieuUids || []),
      ...(todaySchedule?.restDaySwapUids || []),
    ]);
    return trackedStaff.filter((u) => !checkedInIds.has(u.uid) && !offIds.has(u.uid));
  }, [trackedStaff, todayPunches, todaySchedule]);

  // Requests filtering
  const pendingRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'Pending').length,
    [requests]
  );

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

  // All history logs (date range)
  const historyLogs = useMemo(() => {
    if (!allAttendances || !users) return [];
    return allAttendances
      .filter((att) => (!startDate || att.date >= startDate) && (!endDate || att.date <= endDate))
      .map((att) => {
        const u = users.find((user) => user.uid === att.userId);
        return {
          ...att,
          userName: u?.displayName || u?.email || 'Unknown',
          role: u?.role || '',
        };
      })
      .sort((a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime());
  }, [allAttendances, users, startDate, endDate]);

  // Matrix Report Data
  const attendanceReportData = useMemo(() => {
    if (!users || !allAttendances || !startDate || !endDate) return [];
    const targetUsers = trackedStaff.filter(
      (u) => selectedReportUserId === 'all' || u.uid === selectedReportUserId
    );
    const [sy, sm, sd] = startDate.split('-').map(Number);
    const [ey, em, ed] = endDate.split('-').map(Number);
    if (!sy || !ey) return [];
    const sDate = new Date(sy, sm - 1, sd);
    const eDate = new Date(ey, em - 1, ed);
    if (eDate < sDate) return [];
    const daysInRange = eachDayOfInterval({ start: sDate, end: eDate });

    return targetUsers
      .map((user) => {
        const userLogs = allAttendances
          .filter((att) => att.userId === user.uid && att.date >= startDate && att.date <= endDate)
          .sort((a, b) => b.date.localeCompare(a.date));

        const totalHours = userLogs.reduce((acc, log) => {
          if (log.checkInTime && log.checkOutTime) {
            return acc + (new Date(log.checkOutTime).getTime() - new Date(log.checkInTime).getTime()) / 3600000;
          }
          return acc;
        }, 0);

        const dailyLogs = daysInRange
          .map((day) => {
            const dayStr = format(day, 'yyyy-MM-dd');
            const logsForDay = userLogs.filter((l) => l.date === dayStr);
            const isSunday = getDay(day) === 0;
            const daySchedule = allSchedules?.find((s) => s.date === dayStr);
            if (logsForDay.length > 0) {
              return logsForDay.map((log) => ({ ...log, status: 'Present' as const }));
            }
            if (daySchedule?.restDaySwapUids?.includes(user.uid)) {
              return [{ id: `swap-${user.uid}-${dayStr}`, date: dayStr, status: 'Rest Day Swap' as const, checkInTime: null, checkOutTime: null }];
            }
            if (daySchedule?.dayInLieuUids?.includes(user.uid)) {
              return [{ id: `lieu-${user.uid}-${dayStr}`, date: dayStr, status: 'Day in Lieu' as const, checkInTime: null, checkOutTime: null }];
            }
            if (daySchedule?.offDayUids?.includes(user.uid)) {
              return [{ id: `off-${user.uid}-${dayStr}`, date: dayStr, status: 'Off Day' as const, checkInTime: null, checkOutTime: null }];
            }
            if (isSunday) {
              return [{ id: `wknd-${user.uid}-${dayStr}`, date: dayStr, status: 'Weekend' as const, checkInTime: null, checkOutTime: null }];
            }
            return [{ id: `abs-${user.uid}-${dayStr}`, date: dayStr, status: 'Absent' as const, checkInTime: null, checkOutTime: null }];
          })
          .flat();

        const filteredLogs =
          selectedStatusFilter === 'all'
            ? dailyLogs
            : dailyLogs.filter((l) => l.status === selectedStatusFilter);

        if (selectedStatusFilter !== 'all' && filteredLogs.length === 0) return null;

        return {
          userId: user.uid,
          userName: user.displayName || user.email,
          role: user.role,
          daysPresent: new Set(userLogs.map((l) => l.date)).size,
          daysAbsent: dailyLogs.filter((l) => l.status === 'Absent').length,
          daysOff: dailyLogs.filter((l) => l.status === 'Off Day').length,
          daysInLieu: dailyLogs.filter((l) => l.status === 'Day in Lieu').length,
          daysRestDaySwap: dailyLogs.filter((l) => l.status === 'Rest Day Swap').length,
          totalHours,
          logs: filteredLogs.sort((a, b) => b.date.localeCompare(a.date)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [users, trackedStaff, allAttendances, allSchedules, startDate, endDate, selectedReportUserId, selectedStatusFilter]);

  const handleExportCsv = () => {
    const header = ['Staff', 'Role', 'Days Present', 'Days Absent', 'Off Days', 'Day in Lieu', 'Rest Swaps', 'Total Hours'];
    const rows = attendanceReportData.map((r) => [
      `"${r.userName}"`,
      r.role,
      r.daysPresent,
      r.daysAbsent,
      r.daysOff,
      r.daysInLieu,
      r.daysRestDaySwap,
      r.totalHours.toFixed(2),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CREST-Attendance-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Personal stats
  const mySortedAttendances = useMemo(() => {
    if (!myAttendances) return [];
    return [...myAttendances].sort(
      (a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime()
    );
  }, [myAttendances]);

  const myThisMonthStats = useMemo(() => {
    const prefix = format(new Date(), 'yyyy-MM');
    const monthLogs = mySortedAttendances.filter((a) => a.date?.startsWith(prefix));
    const days = new Set(monthLogs.map((a) => a.date)).size;
    const hours = monthLogs.reduce((acc, l) => {
      if (l.checkInTime && l.checkOutTime) {
        return acc + (new Date(l.checkOutTime).getTime() - new Date(l.checkInTime).getTime()) / 3600000;
      }
      return acc;
    }, 0);
    return { days, hours };
  }, [mySortedAttendances]);

  const isLoading =
    isAuthLoading || isMyAttendancesLoading || isAllAttendancesLoading || isUsersLoading || isSchedulesLoading;

  if (isLoading || isClient) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
        <Skeleton className="h-36 w-full rounded-2xl" />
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
      {/* Executive Header */}
      <PageHeroBanner
        title="Attendance & Staff Requests"
        subtitle={
          isPrivileged
            ? 'Monitor live shifts, approve leave & attendance corrections, and send instant push alerts.'
            : 'Clock in/out with GPS, track your hours, and submit leave or attendance requests to Admin.'
        }
        badge={
          isPrivileged && pendingRequestsCount > 0
            ? `${pendingRequestsCount} Pending Approval`
            : undefined
        }
        icon={<Clock className="h-5 w-5" />}
        actions={
          <>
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
              Submit Request to Admin
            </Button>
            {isPrivileged && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setManualAttId(null);
                  setManualDate(todayStr);
                  setManualTimeIn('09:00');
                  setManualTimeOut('');
                  setShowManualModal(true);
                }}
                className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20"
              >
                <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                Manual Punch
              </Button>
            )}
          </>
        }
      />

      {/* Live Personal Check-In Hero Card (for check-in eligible users) */}
      {canDoAttendance && (
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardContent className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className={cn(
                  'h-14 w-14 rounded-2xl flex items-center justify-center shrink-0',
                  isCheckedIn ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                )}
              >
                <Clock className="h-7 w-7" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-2xl font-black tracking-tight text-gray-900">
                    {format(now, 'hh:mm:ss a')}
                  </span>
                  <Badge
                    className={cn(
                      'text-xs font-bold',
                      isCheckedIn
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-700'
                    )}
                  >
                    {isCheckedIn ? 'ON SHIFT' : 'OFF SHIFT'}
                  </Badge>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {format(now, 'EEEE, dd MMMM yyyy')}
                  {isCheckedIn && latestAttendance && (
                    <span className="ml-2 font-semibold text-emerald-700">
                      • In since {format(new Date(latestAttendance.checkInTime), 'p')} (
                      {formatDurationMs(now.getTime() - new Date(latestAttendance.checkInTime).getTime())})
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div className="hidden sm:flex items-center gap-4 px-4 py-2 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <div>
                  <p className="text-[10px] uppercase font-bold text-gray-400">This Month</p>
                  <p className="font-bold text-gray-800">{myThisMonthStats.days} days</p>
                </div>
                <div className="h-6 w-px bg-gray-200" />
                <div>
                  <p className="text-[10px] uppercase font-bold text-gray-400">Logged Hrs</p>
                  <p className="font-bold text-[#2e5b3e]">{myThisMonthStats.hours.toFixed(1)}h</p>
                </div>
              </div>

              {isCheckedIn ? (
                <Button
                  size="lg"
                  variant="destructive"
                  onClick={handleCheckOut}
                  disabled={isPunching}
                  className="rounded-xl font-bold h-11 px-6"
                >
                  {isPunching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogOut className="mr-2 h-4 w-4" />}
                  Check Out (GPS)
                </Button>
              ) : (
                <div className="flex flex-col items-end gap-1.5">
                  <Button
                    size="lg"
                    onClick={handleCheckIn}
                    disabled={isPunching || Boolean(todayHolidayBlock)}
                    className="rounded-xl font-bold h-11 px-6 bg-[#2e5b3e] hover:bg-[#244931] disabled:opacity-50"
                  >
                    {isPunching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2 h-4 w-4" />}
                    {todayHolidayBlock ? 'Check-In Disabled (Holiday)' : 'Check In (GPS)'}
                  </Button>
                  {todayHolidayBlock && (
                    <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                      {todayHolidayBlock.type}: {todayHolidayBlock.name} — No schedule assigned today
                    </span>
                  )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Admin KPI Strip */}
      {isPrivileged && (
        <MatrixKpiGrid className="grid-cols-2 lg:grid-cols-4">
          <MatrixKpiCard
            label="On Shift Now"
            value={onShiftTodayCount}
            valueClassName="text-emerald-700"
            iconBgClassName="bg-emerald-50 text-emerald-600"
            icon={<Users className="h-4.5 w-4.5" />}
          />

          <MatrixKpiCard
            label="Completed Today"
            value={completedTodayCount}
            valueClassName="text-blue-700"
            iconBgClassName="bg-blue-50 text-blue-600"
            icon={<CheckCircle2 className="h-4.5 w-4.5" />}
          />

          <div
            role="button"
            tabIndex={0}
            onClick={() => setActiveTab('requests')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setActiveTab('requests');
              }
            }}
            className="cursor-pointer"
          >
            <MatrixKpiCard
              label="Pending Requests"
              value={pendingRequestsCount}
              valueClassName="text-amber-700"
              iconBgClassName="bg-amber-100 text-amber-700"
              cardClassName="border-amber-200/80 bg-amber-50/30 hover:border-amber-400"
              icon={<Inbox className="h-4.5 w-4.5" />}
            />
          </div>

          <MatrixKpiCard
            label="Not Checked In"
            value={notCheckedInStaff.length}
            valueClassName="text-rose-700"
            iconBgClassName="bg-rose-50 text-rose-600"
            icon={<AlertCircle className="h-4.5 w-4.5" />}
          />
        </MatrixKpiGrid>
      )}

      {/* Main Role-Aware Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-gray-100/70 p-1 rounded-xl border border-gray-200/50 h-auto flex flex-wrap justify-start gap-1">
          {isPrivileged && (
            <TabsTrigger value="live" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 py-2 gap-1.5 transition-all">
              <Clock className="h-3.5 w-3.5" />
              Live Today ({todayPunches.length})
            </TabsTrigger>
          )}
          <TabsTrigger value="requests" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 py-2 gap-1.5 transition-all">
            <Inbox className="h-3.5 w-3.5" />
            {isPrivileged ? 'Staff Requests' : 'My Requests'}
            {pendingRequestsCount > 0 && (
              <Badge className="ml-1 bg-amber-400 text-slate-950 text-[10px] px-1.5 py-0">
                {pendingRequestsCount}
              </Badge>
            )}
          </TabsTrigger>
          {isPrivileged && (
            <>
              <TabsTrigger value="report" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 py-2 gap-1.5 transition-all">
                <BarChart3 className="h-3.5 w-3.5" />
                Matrix Report
              </TabsTrigger>
              <TabsTrigger value="history" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 py-2 gap-1.5 transition-all">
                <History className="h-3.5 w-3.5" />
                All Logs
              </TabsTrigger>
            </>
          )}
          {canDoAttendance && (
            <TabsTrigger value="my-logs" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 py-2 gap-1.5 transition-all">
              <FileText className="h-3.5 w-3.5" />
              My Attendance
            </TabsTrigger>
          )}
        </TabsList>

        {/* TAB: LIVE TODAY (Admin/Manager/Office-Staff) */}
        {isPrivileged && (
          <TabsContent value="live" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Card className="lg:col-span-2 rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-bold">Today&apos;s Live Check-Ins ({todayStr})</CardTitle>
                    <CardDescription className="text-xs">Real-time staff attendance & GPS locations.</CardDescription>
                  </div>
                  <div className="relative w-full sm:w-52">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                    <Input
                      placeholder="Search staff..."
                      value={liveSearch}
                      onChange={(e) => setLiveSearch(e.target.value)}
                      className="pl-8 h-8 text-xs bg-white rounded-lg"
                    />
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                      <TableRow className="hover:bg-transparent border-none">
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Staff</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Check In</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Check Out</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Duration</TableHead>
                        <TableHead className="text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-4">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {todayPunches.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-10 text-xs text-gray-500">
                            No check-ins recorded yet today.
                          </TableCell>
                        </TableRow>
                      ) : (
                        todayPunches.map((att) => (
                          <TableRow key={att.id}>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Avatar className="h-7 w-7">
                                  <AvatarImage src={att.photoURL || undefined} />
                                  <AvatarFallback className="text-[10px] bg-emerald-50 text-[#2e5b3e]">
                                    {att.userName.slice(0, 2).toUpperCase()}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <p className="text-xs font-bold text-gray-900">{att.userName}</p>
                                  <p className="text-[10px] text-gray-500 capitalize">{att.role}</p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="text-xs font-semibold text-gray-800">
                              <div className="flex items-center gap-1.5">
                                {format(new Date(att.checkInTime), 'p')}
                                {att.checkInLatitude && att.checkInLongitude && (
                                  <a
                                    href={`https://maps.google.com/?q=${att.checkInLatitude},${att.checkInLongitude}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-emerald-600 hover:text-emerald-800"
                                    title="View Check-In GPS"
                                  >
                                    <MapPin className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              {att.checkOutTime ? (
                                <span className="font-semibold text-gray-700">
                                  {format(new Date(att.checkOutTime), 'p')}
                                </span>
                              ) : (
                                <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200 text-[10px]">
                                  On Shift
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-gray-600 font-medium">
                              {att.checkOutTime
                                ? formatDurationShort(att.checkInTime, att.checkOutTime)
                                : formatDurationShort(att.checkInTime, now.toISOString())}
                            </TableCell>
                            <TableCell className="text-right pr-4">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => {
                                  setManualAttId(att.id);
                                  setManualUserId(att.userId);
                                  setManualDate(att.date);
                                  setManualTimeIn(format(new Date(att.checkInTime), 'HH:mm'));
                                  setManualTimeOut(
                                    att.checkOutTime ? format(new Date(att.checkOutTime), 'HH:mm') : ''
                                  );
                                  setShowManualModal(true);
                                }}
                              >
                                <Edit3 className="h-3 w-3 mr-1" /> Edit
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              {/* Not Checked In Yet Panel with Push Reminder */}
              <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-row items-center justify-between space-y-0">
                  <div>
                    <CardTitle className="text-sm font-bold text-rose-900">
                      Not Checked In ({notCheckedInStaff.length})
                    </CardTitle>
                    <CardDescription className="text-[11px] text-rose-700/80">
                      Excludes staff scheduled off today.
                    </CardDescription>
                  </div>
                  {notCheckedInStaff.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7.5 text-[11px] font-bold border-rose-200 bg-white text-rose-800 hover:bg-rose-100"
                      disabled={remindingUid === 'ALL'}
                      onClick={() =>
                        handleRemindCheckIn(
                          notCheckedInStaff.map((u) => u.uid),
                          'ALL'
                        )
                      }
                    >
                      {remindingUid === 'ALL' ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                      ) : (
                        <BellRing className="h-3 w-3 mr-1" />
                      )}
                      Remind All
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="p-3 space-y-2 max-h-[420px] overflow-y-auto">
                  {notCheckedInStaff.length === 0 ? (
                    <p className="text-xs text-emerald-700 font-medium text-center py-8">
                      Everyone scheduled today has checked in!
                    </p>
                  ) : (
                    notCheckedInStaff.map((u) => (
                      <div
                        key={u.uid}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg border border-gray-100 hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-800 truncate">{u.displayName || u.email}</p>
                          <p className="text-[10px] text-gray-500 capitalize">{u.role}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-amber-600 hover:bg-amber-50"
                            title="Send Check-In Push Reminder"
                            disabled={remindingUid === u.uid}
                            onClick={() => handleRemindCheckIn([u.uid], u.uid)}
                          >
                            {remindingUid === u.uid ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <BellRing className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[10px] px-2"
                            onClick={() => {
                              setManualAttId(null);
                              setManualUserId(u.uid);
                              setManualDate(todayStr);
                              setManualTimeIn('09:00');
                              setManualTimeOut('');
                              setShowManualModal(true);
                            }}
                          >
                            Punch
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        )}

        {/* TAB: STAFF REQUESTS (Unified for Admin Approvals + Staff Self-Service) */}
        <TabsContent value="requests" className="space-y-4">
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">
                    {isPrivileged ? 'Staff Attendance & Leave Requests' : 'My Submitted Requests'}
                  </CardTitle>
                  <CardDescription className="text-xs text-gray-500">
                    Leave, Missed Punch, Time Corrections, Off-Day Swaps & Overtime — with automatic Push Notifications.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative w-44">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                    <Input
                      placeholder="Search..."
                      value={reqSearch}
                      onChange={(e) => setReqSearch(e.target.value)}
                      className="pl-8 h-8 text-xs bg-white rounded-lg"
                    />
                  </div>
                  <Select value={reqStatusFilter} onValueChange={setReqStatusFilter}>
                    <SelectTrigger className="w-28 h-8 text-xs rounded-lg bg-white">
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
                    <SelectTrigger className="w-36 h-8 text-xs rounded-lg bg-white">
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
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isRequestsLoading ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-14 w-full rounded-lg" />
                  ))}
                </div>
              ) : filteredRequests.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Inbox className="h-10 w-10 text-gray-300 mx-auto" />
                  <p className="text-sm font-bold text-gray-700">No requests found</p>
                  <p className="text-xs text-gray-500">
                    Click &ldquo;Submit Request to Admin&rdquo; to request leave, time correction, or overtime.
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                    <TableRow className="hover:bg-transparent border-none">
                      {isPrivileged && <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Staff</TableHead>}
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Type</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Date / Time Details</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Reason & Notes</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Status</TableHead>
                      <TableHead className="text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRequests.map((req) => (
                      <TableRow key={req.id} className="hover:bg-slate-50/60">
                        {isPrivileged && (
                          <TableCell className="font-bold text-xs text-gray-900">{req.userName}</TableCell>
                        )}
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn('text-[11px] font-bold', requestTypeColors(req.requestType))}
                          >
                            {req.requestType || 'Leave'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-semibold text-gray-800">
                            {req.startDate === req.endDate
                              ? req.startDate
                              : `${req.startDate} → ${req.endDate}`}
                          </p>
                          {(req.requestedTimeIn || req.requestedTimeOut) && (
                            <p className="text-[11px] text-purple-700 font-medium">
                              Time: {req.requestedTimeIn ? formatTime12h(req.requestedTimeIn) : '—'} –{' '}
                              {req.requestedTimeOut ? formatTime12h(req.requestedTimeOut) : '—'}
                            </p>
                          )}
                          {req.swapWithDate && (
                            <p className="text-[11px] text-cyan-700 font-medium">
                              Swap with: {req.swapWithDate}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-xs max-w-xs">
                          <p className="text-gray-700 line-clamp-2">{req.reason}</p>
                          {req.adminNote && (
                            <p className="text-[11px] text-emerald-800 bg-emerald-50/80 px-2 py-0.5 rounded mt-1 inline-block">
                              Admin: {req.adminNote}
                            </p>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn('text-[11px] font-bold', statusColors[req.status])}
                          >
                            {req.status}
                          </Badge>
                          {req.reviewedByName && (
                            <p className="text-[10px] text-gray-400 mt-0.5">by {req.reviewedByName}</p>
                          )}
                        </TableCell>
                        <TableCell className="text-right pr-5">
                          <div className="flex items-center justify-end gap-1.5">
                            {isPrivileged && req.status === 'Pending' && (
                              <>
                                <Button
                                  size="sm"
                                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                                  onClick={() => {
                                    setReviewingReq(req);
                                    setReviewAction('Approved');
                                    setReviewNote('');
                                  }}
                                >
                                  <CheckCircle2 className="h-3 w-3 mr-1" /> Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs border-rose-200 text-rose-700 hover:bg-rose-50"
                                  onClick={() => {
                                    setReviewingReq(req);
                                    setReviewAction('Rejected');
                                    setReviewNote('');
                                  }}
                                >
                                  <XCircle className="h-3 w-3 mr-1" /> Reject
                                </Button>
                              </>
                            )}
                            {(isPrivileged || (req.userId === profile?.uid && req.status === 'Pending')) && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-gray-400 hover:text-rose-600"
                                title="Delete Request"
                                onClick={() => handleDeleteRequest(req.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB: MATRIX REPORT (Admin/Manager/Office-Staff) */}
        {isPrivileged && (
          <TabsContent value="report" className="space-y-4">
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-bold">Attendance Matrix & Hours Report</CardTitle>
                  <CardDescription className="text-xs">
                    Includes Present, Absent, Off Days, Day in Lieu, and Rest Day Swaps from Daily Schedules.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-8 w-36 text-xs bg-white"
                  />
                  <span className="text-xs text-gray-400">to</span>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-8 w-36 text-xs bg-white"
                  />
                  <Select value={selectedReportUserId} onValueChange={setSelectedReportUserId}>
                    <SelectTrigger className="h-8 w-40 text-xs bg-white">
                      <SelectValue placeholder="All Staff" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Staff</SelectItem>
                      {trackedStaff.map((u) => (
                        <SelectItem key={u.uid} value={u.uid}>
                          {u.displayName || u.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedStatusFilter} onValueChange={setSelectedStatusFilter}>
                    <SelectTrigger className="h-8 w-36 text-xs bg-white">
                      <SelectValue placeholder="All Statuses" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Statuses</SelectItem>
                      <SelectItem value="Present">Present</SelectItem>
                      <SelectItem value="Absent">Absent</SelectItem>
                      <SelectItem value="Off Day">Off Day</SelectItem>
                      <SelectItem value="Day in Lieu">Day in Lieu</SelectItem>
                      <SelectItem value="Rest Day Swap">Rest Day Swap</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button size="sm" variant="outline" className="h-8 text-xs font-bold" onClick={handleExportCsv}>
                    <Download className="h-3.5 w-3.5 mr-1" /> Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                    <TableRow className="hover:bg-transparent border-none">
                      <TableHead className="w-8 h-9"></TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Staff Member</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Present</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Absent</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Off / Swap / Lieu</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-right pr-5">Total Hours</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendanceReportData.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-10 text-xs text-gray-500">
                          No attendance data for the selected filters.
                        </TableCell>
                      </TableRow>
                    ) : (
                      attendanceReportData.map((row) => {
                        const isExpanded = expandedUsers.includes(row.userId);
                        return (
                          <React.Fragment key={row.userId}>
                            <TableRow
                              className="cursor-pointer hover:bg-emerald-50/20"
                              onClick={() =>
                                setExpandedUsers((prev) =>
                                  prev.includes(row.userId)
                                    ? prev.filter((id) => id !== row.userId)
                                    : [...prev, row.userId]
                                )
                              }
                            >
                              <TableCell className="pl-4">
                                {isExpanded ? (
                                  <ChevronDown className="h-4 w-4 text-gray-400" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 text-gray-400" />
                                )}
                              </TableCell>
                              <TableCell>
                                <p className="text-xs font-bold text-gray-900">{row.userName}</p>
                                <p className="text-[10px] text-gray-500 capitalize">{row.role}</p>
                              </TableCell>
                              <TableCell className="text-center">
                                <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200 text-xs">
                                  {row.daysPresent}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-center">
                                <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 text-xs">
                                  {row.daysAbsent}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-center text-xs text-gray-600">
                                {row.daysOff + row.daysInLieu + row.daysRestDaySwap}
                              </TableCell>
                              <TableCell className="text-right pr-5 text-xs font-bold text-[#2e5b3e]">
                                {row.totalHours.toFixed(1)} hrs
                              </TableCell>
                            </TableRow>
                            {isExpanded && (
                              <TableRow className="bg-slate-50/70">
                                <TableCell colSpan={6} className="p-3">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                                    {row.logs.slice(0, 32).map((l: any) => (
                                      <div
                                        key={l.id}
                                        className="flex items-center justify-between bg-white border border-gray-100 rounded-lg px-2.5 py-1.5 text-xs"
                                      >
                                        <span className="font-semibold text-gray-700">{l.date}</span>
                                        <Badge
                                          variant="outline"
                                          className={cn(
                                            'text-[10px]',
                                            l.status === 'Present'
                                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                              : l.status === 'Absent'
                                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                                              : 'bg-amber-50 text-amber-800 border-amber-200'
                                          )}
                                        >
                                          {l.status === 'Present' && l.checkInTime
                                            ? `${format(new Date(l.checkInTime), 'p')}`
                                            : l.status}
                                        </Badge>
                                      </div>
                                    ))}
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* TAB: ALL LOGS HISTORY (Admin/Manager/Office-Staff) */}
        {isPrivileged && (
          <TabsContent value="history" className="space-y-4">
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-bold">Raw Attendance Logs</CardTitle>
                  <CardDescription className="text-xs">Showing {historyLogs.length} logs in selected date range.</CardDescription>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-8 w-36 text-xs bg-white" />
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-8 w-36 text-xs bg-white" />
                  {isSystemAdmin && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="destructive" size="sm" className="h-8 text-xs" disabled={isClearing}>
                          <Trash2 className="h-3.5 w-3.5 mr-1" /> Clear All
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Clear All Attendance Records?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This permanently deletes every attendance record in the database.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={handleClearAll} className={buttonVariants({ variant: 'destructive' })}>
                            Delete All
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                    <TableRow className="hover:bg-transparent border-none">
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Date</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Staff</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Check In</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Check Out</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Duration</TableHead>
                      <TableHead className="text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-4">Edit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historyLogs.slice(0, 100).map((att) => (
                      <TableRow key={att.id}>
                        <TableCell className="text-xs font-semibold">{att.date}</TableCell>
                        <TableCell className="text-xs font-bold text-gray-900">{att.userName}</TableCell>
                        <TableCell className="text-xs">{format(new Date(att.checkInTime), 'p')}</TableCell>
                        <TableCell className="text-xs">
                          {att.checkOutTime ? format(new Date(att.checkOutTime), 'p') : 'Active'}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-[#2e5b3e]">
                          {formatDurationShort(att.checkInTime, att.checkOutTime)}
                        </TableCell>
                        <TableCell className="text-right pr-4">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs"
                            onClick={() => {
                              setManualAttId(att.id);
                              setManualUserId(att.userId);
                              setManualDate(att.date);
                              setManualTimeIn(format(new Date(att.checkInTime), 'HH:mm'));
                              setManualTimeOut(att.checkOutTime ? format(new Date(att.checkOutTime), 'HH:mm') : '');
                              setShowManualModal(true);
                            }}
                          >
                            <Edit3 className="h-3 w-3" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* TAB: MY ATTENDANCE LOGS */}
        {canDoAttendance && (
          <TabsContent value="my-logs">
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base font-bold">My Attendance History</CardTitle>
                  <CardDescription className="text-xs">
                    Forgot to check in or out? Click &ldquo;Fix Punch&rdquo; to send a correction request to Admin.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                    <TableRow className="hover:bg-transparent border-none">
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Date</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Check In</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Check Out</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Duration</TableHead>
                      <TableHead className="text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-4">Request Correction</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mySortedAttendances.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-10 text-xs text-gray-500">
                          No personal attendance records yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      mySortedAttendances.slice(0, 40).map((att) => (
                        <TableRow key={att.id}>
                          <TableCell className="text-xs font-bold text-gray-900">{att.date}</TableCell>
                          <TableCell className="text-xs">{format(new Date(att.checkInTime), 'p')}</TableCell>
                          <TableCell className="text-xs">
                            {att.checkOutTime ? (
                              format(new Date(att.checkOutTime), 'p')
                            ) : (
                              <Badge className="bg-amber-50 text-amber-800 border-amber-200 text-[10px]">
                                Open Shift
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-xs font-semibold text-[#2e5b3e]">
                            {formatDurationShort(att.checkInTime, att.checkOutTime)}
                          </TableCell>
                          <TableCell className="text-right pr-4">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => {
                                setReqType(att.checkOutTime ? 'Time Correction' : 'Missed Check-Out');
                                setReqStartDate(att.date);
                                setReqEndDate(att.date);
                                setReqTimeIn(format(new Date(att.checkInTime), 'HH:mm'));
                                setReqTimeOut(att.checkOutTime ? format(new Date(att.checkOutTime), 'HH:mm') : '18:00');
                                setShowNewRequestModal(true);
                              }}
                            >
                              Fix Punch
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* MODAL 1: STAFF-TO-ADMIN REQUEST MODAL */}
      <Dialog open={showNewRequestModal} onOpenChange={setShowNewRequestModal}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Submit Attendance / Leave Request</DialogTitle>
            <DialogDescription>
              Admins & Managers will receive an instant push notification to review your request.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Request Type</Label>
              <Select value={reqType} onValueChange={(v) => setReqType(v as AttendanceRequestType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REQUEST_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {reqType === 'Leave' && (
              <div className="space-y-1.5">
                <Label>Leave Type *</Label>
                <Select value={reqLeaveSubType} onValueChange={setReqLeaveSubType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select Leave Type..." />
                  </SelectTrigger>
                  <SelectContent>
                    {LEAVE_TYPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{reqType === 'Leave' ? 'Start Date' : 'Date'}</Label>
                <Input type="date" value={reqStartDate} onChange={(e) => setReqStartDate(e.target.value)} />
              </div>

              {reqType === 'Leave' && (
                <div className="space-y-1.5">
                  <Label>End Date</Label>
                  <Input type="date" value={reqEndDate} onChange={(e) => setReqEndDate(e.target.value)} />
                </div>
              )}

              {reqType === 'Off-Day Swap' && (
                <div className="space-y-1.5">
                  <Label>Swap With Date</Label>
                  <Input type="date" value={reqSwapDate} onChange={(e) => setReqSwapDate(e.target.value)} />
                </div>
              )}

              {['Missed Check-In', 'Time Correction', 'Overtime'].includes(reqType) && (
                <div className="space-y-1.5">
                  <Label>Check-In / Start Time</Label>
                  <Input type="time" value={reqTimeIn} onChange={(e) => setReqTimeIn(e.target.value)} />
                </div>
              )}

              {['Missed Check-Out', 'Time Correction', 'Overtime'].includes(reqType) && (
                <div className="space-y-1.5">
                  <Label>Check-Out / End Time</Label>
                  <Input type="time" value={reqTimeOut} onChange={(e) => setReqTimeOut(e.target.value)} />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Reason / Details</Label>
              <Textarea
                rows={3}
                placeholder="Explain your request clearly for Admin approval..."
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewRequestModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmitRequest}
              disabled={isSubmittingReq}
              className="bg-[#2e5b3e] hover:bg-[#244931]"
            >
              {isSubmittingReq ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Send Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: ADMIN APPROVE / REJECT MODAL */}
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
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg">
                  Approving this will automatically create/update the staff member&apos;s attendance record and send a push notification.
                </p>
              )}
            <div className="space-y-1.5">
              <Label>Admin Note (Optional)</Label>
              <Textarea
                rows={2}
                placeholder="Add a short note for the staff member..."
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
              onClick={handleConfirmReview}
              disabled={isReviewing}
              className={
                reviewAction === 'Approved'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }
            >
              {isReviewing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm {reviewAction}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: ADMIN MANUAL PUNCH / REGULARIZE */}
      <Dialog open={showManualModal} onOpenChange={setShowManualModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{manualAttId ? 'Edit Attendance Record' : 'Manual Attendance Entry'}</DialogTitle>
            <DialogDescription>
              Record or fix a staff member&apos;s shift. They will receive a push notification automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Staff Member</Label>
              <Select value={manualUserId} onValueChange={setManualUserId} disabled={!!manualAttId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select staff member" />
                </SelectTrigger>
                <SelectContent>
                  {trackedStaff.map((u) => (
                    <SelectItem key={u.uid} value={u.uid}>
                      {u.displayName || u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Input type="date" value={manualDate} onChange={(e) => setManualDate(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Check-In Time</Label>
                <Input type="time" value={manualTimeIn} onChange={(e) => setManualTimeIn(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Check-Out Time (Optional)</Label>
                <Input type="time" value={manualTimeOut} onChange={(e) => setManualTimeOut(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowManualModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveManualPunch}
              disabled={isSavingManual}
              className="bg-[#2e5b3e] hover:bg-[#244931]"
            >
              {isSavingManual && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Attendance
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function AttendancePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <AttendancePageInner />
    </Suspense>
  );
}
