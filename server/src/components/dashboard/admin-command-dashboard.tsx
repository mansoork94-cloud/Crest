'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { format, addDays, startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  CalendarCheck,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FolderKanban,
  LifeBuoy,
  Loader2,
  Megaphone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import AdminHandoverNotification from '@/components/dashboard/admin-handover-notification';
import {
  GiveLeaveDialog,
  LeaveHistoryPanel,
  type GiveLeavePrefill,
} from '@/components/schedule/staff-leave-manager';
import type { PublicHolidayItem } from '@/components/schedule/holiday-work-panel';
import type {
  AMC,
  CompanyProfile,
  GeneralTask,
  Inspection,
  LeaveRequest,
  ProjectHandover,
  Schedule,
  SiteVisit,
  Ticket,
  TimeAttendance,
  Troubleshooting,
  UserProfile,
} from '@/lib/types';

interface AdminMobileSummaryData {
  date: string;
  todayScheduleConfigured: boolean;
  liveAttendance: Array<{
    id: string;
    userId: string;
    userName: string;
    checkInTime: string;
    checkOutTime?: string | null;
  }>;
  notCheckedIn: Array<{
    uid: string;
    displayName: string;
    role?: string;
    photoURL?: string | null;
  }>;
  users: Array<{ id: string; status: string; role: string }>;
  clients: Array<{ id: string; name: string }>;
  enquiries: Array<{ id: string; status: string }>;
}

interface PendingRequestItem {
  id: string;
  userId: string;
  userName: string;
  requestType: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: string;
}

interface AnnouncementBrief {
  id: string;
  title: string;
  message: string;
  priority: string;
  targetRoles: string[];
  createdByName: string;
  createdAt: string;
}

interface AssetVerifAudit {
  window?: {
    month: string;
    deadlineDate: string;
    isVerificationWindow: boolean;
  };
  staffSummary?: Array<{
    userId: string;
    userName: string;
    total: number;
    verified: number;
    pending: number;
    issuesCount: number;
  }>;
}

export interface AdminCommandDashboardProps {
  profile: UserProfile;
  companyProfile: CompanyProfile | null | undefined;
  allUsers: UserProfile[];
  schedules: Schedule[];
  activeProjectsList: Array<{
    id: string;
    name: string;
    clientName?: string;
    progress: number;
  }>;
  allProjectsCount: number;
  troubleshootings: Troubleshooting[];
  generalTasks: GeneralTask[];
  inspections: Inspection[];
  siteVisits: SiteVisit[];
  tickets: Ticket[];
  amcs: AMC[];
  handovers: ProjectHandover[];
  staffPerformance: Array<{
    uid: string;
    name: string;
    photoURL?: string | null;
    role?: string;
    monthlyPoints: number;
    totalPoints: number;
  }>;
}

function formatElapsedCompact(isoCheckIn: string, nowMs: number): string {
  const start = Date.parse(isoCheckIn);
  if (Number.isNaN(start)) return '--:--';
  const diffSec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function AdminCommandDashboard({
  profile,
  companyProfile,
  allUsers,
  schedules,
  activeProjectsList,
  allProjectsCount,
  troubleshootings,
  generalTasks,
  inspections,
  siteVisits,
  tickets,
  amcs,
  handovers,
  staffPerformance,
}: AdminCommandDashboardProps) {
  const { toast } = useToast();
  const firestore = useFirestore();

  const leaveRequestsCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'leave-requests') : null),
    [firestore]
  );
  const { data: leaveRequests } = useCollection<LeaveRequest>(leaveRequestsCollection);

  const attendanceCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'timeAttendance') : null),
    [firestore]
  );
  const { data: attendances } = useCollection<TimeAttendance>(attendanceCollection);

  const [publicHolidays, setPublicHolidays] = useState<PublicHolidayItem[]>([]);
  const [showGiveLeaveDialog, setShowGiveLeaveDialog] = useState(false);
  const [giveLeavePrefill, setGiveLeavePrefill] = useState<GiveLeavePrefill | null>(null);

  const activeStaffForLeave = useMemo(() => {
    return (allUsers || [])
      .filter((u) => {
        const status = String(u.status || '').toLowerCase();
        const role = String(u.role || '').toLowerCase();
        const jobType = String(u.jobType || '').toLowerCase();
        return status === 'active' && role !== 'client' && jobType !== 'resigned' && jobType !== 'terminated';
      })
      .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  }, [allUsers]);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [liveSummary, setLiveSummary] = useState<AdminMobileSummaryData | null>(null);
  const [pendingRequests, setPendingRequests] = useState<PendingRequestItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementBrief[]>([]);
  const [assetAudit, setAssetAudit] = useState<AssetVerifAudit | null>(null);
  const [specialDay, setSpecialDay] = useState<{ title: string; emoji: string; badge: string; message: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isReminding, setIsReminding] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // Live clock tick every 30s for on-shift durations
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const loadLiveTelemetry = useCallback(async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const [sumRes, reqRes, annRes, assetRes, dailyRes, holRes] = await Promise.all([
        fetch('/api/admin/mobile-summary').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/attendance/requests?scope=all&status=Pending').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/announcements?limit=4').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/assets/verification?scope=all').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/schedule/my-daily').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/admin/holidays').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (sumRes) setLiveSummary(sumRes);
      if (reqRes && Array.isArray(reqRes.data)) setPendingRequests(reqRes.data);
      if (annRes && Array.isArray(annRes.announcements)) setAnnouncements(annRes.announcements);
      if (assetRes) setAssetAudit(assetRes);
      if (dailyRes?.specialDay?.title) setSpecialDay(dailyRes.specialDay);
      if (holRes && Array.isArray(holRes.holidays)) setPublicHolidays(holRes.holidays);
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadLiveTelemetry(true);
  }, [loadLiveTelemetry]);

  const handleRemindNotCheckedIn = async () => {
    const uids = (liveSummary?.notCheckedIn || []).map((u) => u.uid).filter(Boolean);
    if (uids.length === 0) return;
    setIsReminding(true);
    try {
      const res = await fetch('/api/attendance/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remind-checkin', userIds: uids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not send reminders.');
      toast({
        title: 'Check-In Reminders Sent',
        description: `Push notification sent to ${json.remindedCount ?? uids.length} staff member(s).`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Reminder Failed', description: err?.message });
    } finally {
      setIsReminding(false);
    }
  };

  const handleQuickReview = async (reqId: string, status: 'Approved' | 'Rejected') => {
    setReviewingId(reqId);
    try {
      const res = await fetch(`/api/attendance/requests/${encodeURIComponent(reqId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Failed to update request.');
      toast({
        title: `Request ${status}`,
        description: 'Staff member has been notified via push notification.',
      });
      setPendingRequests((prev) => prev.filter((r) => r.id !== reqId));
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Review Failed', description: err?.message });
    } finally {
      setReviewingId(null);
    }
  };

  // --- Computed Operational Intelligence ---
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
  const firstName = (profile.displayName || profile.firstName || 'Admin').split(' ')[0];

  const onShiftList = useMemo(
    () => (liveSummary?.liveAttendance || []).filter((a) => !a.checkOutTime),
    [liveSummary]
  );
  const notCheckedInList = useMemo(() => liveSummary?.notCheckedIn || [], [liveSummary]);
  const totalTrackableStaff = Math.max(1, onShiftList.length + notCheckedInList.length);
  const readinessPct = Math.min(100, Math.round((onShiftList.length / totalTrackableStaff) * 100));

  const openTs = useMemo(
    () => troubleshootings.filter((t) => !['resolved', 'cancelled', 'closed'].includes(String(t.status || '').toLowerCase())),
    [troubleshootings]
  );
  const highPriorityTs = useMemo(
    () => openTs.filter((t) => String((t as any).priority || '').toLowerCase() === 'high'),
    [openTs]
  );

  const openTasks = useMemo(
    () => generalTasks.filter((t) => !['done', 'completed', 'cancelled', 'closed'].includes(String(t.status || '').toLowerCase())),
    [generalTasks]
  );
  const overdueTasks = useMemo(
    () => openTasks.filter((t) => t.dueDate && String(t.dueDate).slice(0, 10) < todayStr),
    [openTasks, todayStr]
  );

  const openTickets = useMemo(
    () => tickets.filter((t) => !['resolved', 'closed'].includes(String(t.status || '').toLowerCase())),
    [tickets]
  );
  const openInspections = useMemo(
    () => inspections.filter((i) => !['completed', 'cancelled'].includes(String(i.status || '').toLowerCase())),
    [inspections]
  );
  const openSiteVisits = useMemo(
    () => siteVisits.filter((v) => !['completed', 'cancelled'].includes(String(v.status || '').toLowerCase())),
    [siteVisits]
  );

  const avgProjectProgress = useMemo(() => {
    if (activeProjectsList.length === 0) return 100;
    const sum = activeProjectsList.reduce((acc, p) => acc + (p.progress || 0), 0);
    return Math.round(sum / activeProjectsList.length);
  }, [activeProjectsList]);

  // Upcoming 7-day field radar (PPMs, Inspections, Site Visits)
  const upcoming7DayItems = useMemo(() => {
    const start = startOfDay(new Date());
    const end = endOfDay(addDays(start, 7));
    const list: Array<{
      id: string;
      date: string;
      type: 'PPM' | 'Inspection' | 'Site Visit';
      title: string;
      subtitle: string;
      href: string;
    }> = [];

    (amcs || []).forEach((amc) => {
      (amc.ppmVisits || []).forEach((v) => {
        if (!v.scheduledDate || String(v.status || '').toLowerCase() === 'completed') return;
        const d = new Date(`${String(v.scheduledDate).slice(0, 10)}T00:00:00`);
        if (!isNaN(d.getTime()) && isWithinInterval(d, { start, end })) {
          list.push({
            id: `ppm-${amc.id}-${v.id}`,
            date: String(v.scheduledDate).slice(0, 10),
            type: 'PPM',
            title: `${amc.clientName || 'Client'} — PPM Visit`,
            subtitle: v.status || 'Scheduled',
            href: `/amc/${amc.id}`,
          });
        }
      });
    });

    openInspections.forEach((ins) => {
      if (!ins.date) return;
      const d = new Date(`${String(ins.date).slice(0, 10)}T00:00:00`);
      if (!isNaN(d.getTime()) && isWithinInterval(d, { start, end })) {
        list.push({
          id: `insp-${ins.id}`,
          date: String(ins.date).slice(0, 10),
          type: 'Inspection',
          title: ins.title,
          subtitle: ins.siteName || 'Inspection',
          href: `/inspection/${ins.id}/edit`,
        });
      }
    });

    openSiteVisits.forEach((sv) => {
      if (!sv.date) return;
      const d = new Date(`${String(sv.date).slice(0, 10)}T00:00:00`);
      if (!isNaN(d.getTime()) && isWithinInterval(d, { start, end })) {
        list.push({
          id: `sv-${sv.id}`,
          date: String(sv.date).slice(0, 10),
          type: 'Site Visit',
          title: sv.title,
          subtitle: sv.clientName || 'Site Visit',
          href: `/site-visit/${sv.id}/edit`,
        });
      }
    });

    return list.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
  }, [amcs, openInspections, openSiteVisits]);

  // Pending asset verification staff
  const pendingAssetStaffCount = useMemo(
    () => (assetAudit?.staffSummary || []).filter((s) => s.pending > 0).length,
    [assetAudit]
  );

  // Operations Health Score (0-100)
  const opsHealthScore = useMemo(() => {
    let score = 100;
    if (liveSummary && !liveSummary.todayScheduleConfigured) score -= 12;
    if (notCheckedInList.length > 0) score -= Math.min(20, notCheckedInList.length * 4);
    if (overdueTasks.length > 0) score -= Math.min(20, overdueTasks.length * 3);
    if (highPriorityTs.length > 0) score -= Math.min(15, highPriorityTs.length * 5);
    if (pendingRequests.length > 3) score -= 8;
    return Math.max(35, score);
  }, [liveSummary, notCheckedInList.length, overdueTasks.length, highPriorityTs.length, pendingRequests.length]);

  // Workload Chart Data
  const workloadChartData = useMemo(
    () => [
      {
        module: 'Projects',
        Active: activeProjectsList.length,
        Completed: Math.max(0, allProjectsCount - activeProjectsList.length),
      },
      {
        module: 'Trouble',
        Active: openTs.length,
        Completed: Math.max(0, troubleshootings.length - openTs.length),
      },
      {
        module: 'Tasks',
        Active: openTasks.length,
        Completed: Math.max(0, generalTasks.length - openTasks.length),
      },
      {
        module: 'Inspect',
        Active: openInspections.length,
        Completed: Math.max(0, inspections.length - openInspections.length),
      },
      {
        module: 'Visits',
        Active: openSiteVisits.length,
        Completed: Math.max(0, siteVisits.length - openSiteVisits.length),
      },
      {
        module: 'Tickets',
        Active: openTickets.length,
        Completed: Math.max(0, tickets.length - openTickets.length),
      },
    ],
    [
      activeProjectsList.length,
      allProjectsCount,
      openTs.length,
      troubleshootings.length,
      openTasks.length,
      generalTasks.length,
      openInspections.length,
      inspections.length,
      openSiteVisits.length,
      siteVisits.length,
      openTickets.length,
      tickets.length,
    ]
  );

  const acceptedHandovers = useMemo(
    () => (handovers || []).filter((h) => h.status === 'accepted'),
    [handovers]
  );

  return (
    <div className="space-y-5 pb-12 max-w-[1440px] mx-auto p-3 sm:p-5" suppressHydrationWarning>
      {/* 1. EXECUTIVE FOREST-GREEN COMMAND HERO */}
      <div className="rounded-2xl bg-gradient-to-r from-[#173824] via-[#224d33] to-[#2e5b3e] text-white p-5 sm:p-6 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/15 border border-white/20 text-emerald-100">
                <Sparkles className="h-3 w-3 text-amber-300" />
                {companyProfile?.name || 'CREST'} Command Center
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border',
                  opsHealthScore >= 85
                    ? 'bg-emerald-400/20 border-emerald-300/40 text-emerald-100'
                    : opsHealthScore >= 65
                      ? 'bg-amber-400/20 border-amber-300/40 text-amber-100'
                      : 'bg-rose-400/20 border-rose-300/40 text-rose-100'
                )}
              >
                <Activity className="h-3 w-3" />
                Ops Health: {opsHealthScore}%
              </span>
              {specialDay && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400/25 border border-amber-300/40 text-amber-100">
                  {specialDay.emoji} {specialDay.title}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {greeting}, {firstName}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/90">
              {format(new Date(), 'EEEE, dd MMMM yyyy')} • Live workforce telemetry, risk alerts, and company-wide operations.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              onClick={() => loadLiveTelemetry(false)}
              disabled={isRefreshing}
              className="rounded-xl h-9 px-3 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20"
            >
              <RefreshCw className={cn('h-3.5 w-3.5 mr-1.5', isRefreshing && 'animate-spin')} />
              Refresh
            </Button>
            <Button
              asChild
              size="sm"
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-amber-950 shadow-xs"
            >
              <Link href="/announcements">
                <Megaphone className="h-3.5 w-3.5 mr-1.5" />
                Announce
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="rounded-xl h-9 px-4 text-xs font-bold bg-white text-[#173824] hover:bg-emerald-50 shadow-xs"
            >
              <Link href="/schedule/new">
                <CalendarPlus className="h-3.5 w-3.5 mr-1.5" />
                Create Day Plan
              </Link>
            </Button>
          </div>
        </div>

        {/* Quick Command Links Strip */}
        <div className="mt-4 pt-3.5 border-t border-white/15 flex flex-wrap items-center gap-2">
          {[
            { href: '/schedule', label: 'Daily Dispatch', icon: CalendarCheck },
            { href: '/attendance', label: 'Live Attendance', icon: Clock },
            { href: '/reports', label: 'Executive Reports', icon: BarChart3 },
            { href: '/reports/by-staff', label: 'Staff Points Audit', icon: Trophy },
            { href: '/tools-and-assets', label: 'Tools & Asset Audit', icon: ShieldCheck },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-emerald-50 transition-colors"
            >
              <item.icon className="h-3.5 w-3.5 text-emerald-200" />
              {item.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Handover Alert if present */}
      {acceptedHandovers.length > 0 && (
        <AdminHandoverNotification handovers={acceptedHandovers} />
      )}

      {/* 2. SMART INTELLIGENCE & BOTTLENECK ALERTS STRIP */}
      {(
        (liveSummary && !liveSummary.todayScheduleConfigured) ||
        notCheckedInList.length > 0 ||
        pendingRequests.length > 0 ||
        overdueTasks.length > 0 ||
        (assetAudit?.window?.isVerificationWindow && pendingAssetStaffCount > 0)
      ) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {liveSummary && !liveSummary.todayScheduleConfigured && (
            <Link
              href={`/schedule/new?date=${todayStr}`}
              className="flex items-center justify-between gap-2 p-3 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100/80 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-amber-950 truncate">Today&apos;s Plan Not Saved</p>
                  <p className="text-[11px] text-amber-800 truncate">Click to configure schedule</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-amber-700 shrink-0" />
            </Link>
          )}

          {notCheckedInList.length > 0 && (
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl border border-rose-200 bg-rose-50">
              <div className="flex items-center gap-2.5 min-w-0">
                <Clock className="h-4 w-4 text-rose-700 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-rose-950 truncate">
                    {notCheckedInList.length} Staff Not Checked In
                  </p>
                  <p className="text-[11px] text-rose-700 truncate">Send instant check-in alert</p>
                </div>
              </div>
              <Button
                size="sm"
                disabled={isReminding}
                onClick={handleRemindNotCheckedIn}
                className="h-7 px-2.5 text-[11px] font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white shrink-0"
              >
                {isReminding ? <Loader2 className="h-3 w-3 animate-spin" /> : <BellRing className="h-3 w-3 mr-1" />}
                Remind
              </Button>
            </div>
          )}

          {pendingRequests.length > 0 && (
            <Link
              href="/attendance?tab=requests"
              className="flex items-center justify-between gap-2 p-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100/80 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ClipboardList className="h-4 w-4 text-blue-700 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-blue-950 truncate">
                    {pendingRequests.length} Pending Leave/Time Req
                  </p>
                  <p className="text-[11px] text-blue-700 truncate">Awaiting your approval</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-blue-700 shrink-0" />
            </Link>
          )}

          {overdueTasks.length > 0 && (
            <Link
              href="/general-tasks"
              className="flex items-center justify-between gap-2 p-3 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100/80 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldAlert className="h-4 w-4 text-orange-700 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-orange-950 truncate">
                    {overdueTasks.length} Overdue Task(s)
                  </p>
                  <p className="text-[11px] text-orange-700 truncate">Past due date — review now</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-orange-700 shrink-0" />
            </Link>
          )}

          {assetAudit?.window?.isVerificationWindow && pendingAssetStaffCount > 0 && (
            <Link
              href="/tools-and-assets"
              className="flex items-center justify-between gap-2 p-3 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100/80 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="h-4 w-4 text-purple-700 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-purple-950 truncate">
                    Asset Audit: {pendingAssetStaffCount} Pending
                  </p>
                  <p className="text-[11px] text-purple-700 truncate">
                    Due before {assetAudit.window.deadlineDate}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-purple-700 shrink-0" />
            </Link>
          )}
        </div>
      )}

      {/* 3. EXECUTIVE 6-KPI PULSE ROW */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Link href="/attendance" className="block">
          <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-300 transition-colors bg-white h-full">
            <CardContent className="p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">On Shift Now</span>
                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#2e5b3e]">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-[#173824]">{onShiftList.length}</span>
                <span className="text-xs font-semibold text-gray-400">/ {totalTrackableStaff}</span>
              </div>
              <Progress value={readinessPct} className="h-1.5 bg-emerald-100" />
            </CardContent>
          </Card>
        </Link>

        <Link href="/projects" className="block">
          <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-300 transition-colors bg-white h-full">
            <CardContent className="p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Active Projects</span>
                <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                  <FolderKanban className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-black text-gray-900">{activeProjectsList.length}</p>
              <p className="text-[11px] font-semibold text-emerald-700">Avg {avgProjectProgress}% complete</p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/troubleshooting" className="block">
          <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-rose-300 transition-colors bg-white h-full">
            <CardContent className="p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Troubleshooting</span>
                <div className="p-1.5 rounded-lg bg-rose-50 text-rose-600">
                  <Wrench className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-black text-gray-900">{openTs.length}</p>
              <p className="text-[11px] font-semibold text-rose-600">
                {highPriorityTs.length > 0 ? `${highPriorityTs.length} High Priority` : 'No critical escalations'}
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/general-tasks" className="block">
          <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-amber-300 transition-colors bg-white h-full">
            <CardContent className="p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Open Tasks</span>
                <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
                  <ClipboardList className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-black text-gray-900">{openTasks.length}</p>
              <p className={cn('text-[11px] font-semibold', overdueTasks.length > 0 ? 'text-rose-600' : 'text-gray-500')}>
                {overdueTasks.length > 0 ? `${overdueTasks.length} overdue` : 'All on schedule'}
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/amc" className="block">
          <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-300 transition-colors bg-white h-full">
            <CardContent className="p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Active AMCs</span>
                <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                  <ShieldCheck className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-black text-gray-900">{amcs.length}</p>
              <p className="text-[11px] font-semibold text-indigo-700">
                {upcoming7DayItems.filter((i) => i.type === 'PPM').length} PPM in next 7d
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/tickets" className="block">
          <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-cyan-300 transition-colors bg-white h-full">
            <CardContent className="p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Open Tickets</span>
                <div className="p-1.5 rounded-lg bg-cyan-50 text-cyan-600">
                  <LifeBuoy className="h-4 w-4" />
                </div>
              </div>
              <p className="text-2xl font-black text-gray-900">{openTickets.length}</p>
              <p className="text-[11px] font-semibold text-gray-500">
                {liveSummary?.clients?.length || 0} enterprise clients
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* 4. MAIN INTELLIGENCE GRID: LIVE WORKFORCE PULSE + WORKLOAD DISTRIBUTION CHART */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Live Workforce & Instant Approvals (5 cols) */}
        <Card className="xl:col-span-5 rounded-2xl border border-gray-100 shadow-xs bg-white overflow-hidden flex flex-col">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Workforce &amp; Approvals
              </CardTitle>
              <CardDescription className="text-[11px]">
                Real-time check-ins ({readinessPct}% readiness) &amp; pending requests
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm" className="h-7 text-xs font-bold text-[#2e5b3e]">
              <Link href="/attendance">View All</Link>
            </Button>
          </CardHeader>

          <CardContent className="p-4 space-y-4 flex-1">
            {/* On Shift Now Pills */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                  On Shift Now ({onShiftList.length})
                </span>
              </div>
              {onShiftList.length === 0 ? (
                <p className="text-xs text-gray-400 italic">No staff currently checked in.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                  {onShiftList.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200/70"
                    >
                      <span className="text-xs font-bold text-gray-900 truncate">{att.userName}</span>
                      <span className="text-[10px] font-mono font-bold text-emerald-800 shrink-0 ml-1">
                        {formatElapsedCompact(att.checkInTime, nowMs)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Inline Pending Approvals */}
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                  Pending Approvals ({pendingRequests.length})
                </span>
              </div>
              {pendingRequests.length === 0 ? (
                <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50/50 rounded-xl p-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  All leave &amp; attendance requests are cleared.
                </div>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {pendingRequests.slice(0, 4).map((req) => (
                    <div
                      key={req.id}
                      className="p-2.5 rounded-xl border border-amber-200/70 bg-amber-50/40 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">
                          {req.userName} • <span className="text-[#2e5b3e]">{req.requestType}</span>
                        </p>
                        <p className="text-[11px] text-gray-500 truncate">
                          {req.startDate === req.endDate ? req.startDate : `${req.startDate} → ${req.endDate}`} — {req.reason}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="icon"
                          disabled={reviewingId === req.id}
                          onClick={() => handleQuickReview(req.id, 'Approved')}
                          className="h-7 w-7 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                          title="Approve"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          disabled={reviewingId === req.id}
                          onClick={() => handleQuickReview(req.id, 'Rejected')}
                          className="h-7 w-7 rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
                          title="Reject"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Operational Workload Chart (7 cols) */}
        <Card className="xl:col-span-7 rounded-2xl border border-gray-100 shadow-xs bg-white overflow-hidden">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#2e5b3e]" />
                Cross-Module Workload Intelligence
              </CardTitle>
              <CardDescription className="text-[11px]">
                Active backlog vs completed volume across all 6 operational streams
              </CardDescription>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="flex items-center gap-1.5 text-gray-600">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#2e5b3e]" /> Active
              </span>
              <span className="flex items-center gap-1.5 text-gray-600">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#a7d7ba]" /> Completed
              </span>
            </div>
          </CardHeader>
          <CardContent className="p-4 h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workloadChartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="module" tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #e2e8f0',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                />
                <Bar dataKey="Active" fill="#2e5b3e" radius={[6, 6, 0, 0]} maxBarSize={36} />
                <Bar dataKey="Completed" fill="#a7d7ba" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* 5. PROJECT DELIVERY HEALTH + MONTHLY STAFF LEADERBOARD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Project Delivery Health (7 cols) */}
        <Card className="lg:col-span-7 rounded-2xl border border-gray-100 shadow-xs bg-white overflow-hidden">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-[#2e5b3e]" />
                Project Delivery Health
              </CardTitle>
              <CardDescription className="text-[11px]">
                Live completion progress of active technical projects
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm" className="h-7 text-xs font-bold text-[#2e5b3e]">
              <Link href="/projects">All Projects</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {activeProjectsList.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-8">No active projects in progress.</p>
            ) : (
              activeProjectsList.slice(0, 6).map((proj) => {
                const pct = Math.round(proj.progress || 0);
                const statusBadge =
                  pct >= 80
                    ? { label: 'Near Finish', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                    : pct >= 35
                      ? { label: 'On Track', cls: 'bg-blue-50 text-blue-800 border-blue-200' }
                      : { label: 'Early / Focus', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
                return (
                  <Link
                    key={proj.id}
                    href={`/projects/${proj.id}`}
                    className="block p-3 rounded-xl border border-gray-100 hover:border-emerald-200 hover:bg-emerald-50/20 transition-all space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">{proj.name}</p>
                        <p className="text-[11px] text-gray-500 truncate">{proj.clientName || 'Internal Client'}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className={cn('text-[10px] font-bold', statusBadge.cls)}>
                          {statusBadge.label}
                        </Badge>
                        <span className="text-xs font-black text-[#173824] w-9 text-right">{pct}%</span>
                      </div>
                    </div>
                    <Progress value={pct} className="h-1.5 bg-slate-100" />
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Monthly Staff Performance Leaderboard (5 cols) */}
        <Card className="lg:col-span-5 rounded-2xl border border-gray-100 shadow-xs bg-white overflow-hidden">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" />
                Top Staff Leaderboard
              </CardTitle>
              <CardDescription className="text-[11px]">
                Schedule-aware monthly performance points
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm" className="h-7 text-xs font-bold text-[#2e5b3e]">
              <Link href="/reports/by-staff">Full Audit</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-4 space-y-2.5">
            {staffPerformance.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-8">No staff points recorded yet.</p>
            ) : (
              staffPerformance.slice(0, 6).map((st, idx) => (
                <div
                  key={st.uid}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-gray-100 bg-[#fafcfb]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0',
                        idx === 0
                          ? 'bg-amber-400 text-amber-950'
                          : idx === 1
                            ? 'bg-slate-300 text-slate-800'
                            : idx === 2
                              ? 'bg-orange-300 text-orange-950'
                              : 'bg-slate-100 text-slate-600'
                      )}
                    >
                      {idx + 1}
                    </span>
                    <Avatar className="h-8 w-8 border border-gray-200 shrink-0">
                      <AvatarImage src={st.photoURL || undefined} />
                      <AvatarFallback className="text-xs font-bold bg-emerald-50 text-[#2e5b3e]">
                        {st.name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-900 truncate">{st.name}</p>
                      <p className="text-[10px] text-gray-500 capitalize">{st.role || 'Staff'}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-black text-[#2e5b3e]">{st.monthlyPoints} pts</p>
                    <p className="text-[10px] text-gray-400">{st.totalPoints} total</p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* 6. 7-DAY FIELD RADAR + RECENT ANNOUNCEMENTS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Upcoming 7-Day Field Radar */}
        <Card className="lg:col-span-7 rounded-2xl border border-gray-100 shadow-xs bg-white overflow-hidden">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[#2e5b3e]" />
                7-Day Field Operations Radar
              </CardTitle>
              <CardDescription className="text-[11px]">
                Upcoming PPM visits, inspections, and site visits in the next 7 days
              </CardDescription>
            </div>
            <Badge variant="secondary" className="text-[10px] font-bold">
              {upcoming7DayItems.length} Upcoming
            </Badge>
          </CardHeader>
          <CardContent className="p-4">
            {upcoming7DayItems.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-6">No PPMs, inspections, or site visits due in the next 7 days.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {upcoming7DayItems.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10px] font-bold shrink-0',
                          item.type === 'PPM'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : item.type === 'Inspection'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        )}
                      >
                        {item.type}
                      </Badge>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">{item.title}</p>
                        <p className="text-[11px] text-gray-500 truncate">{item.subtitle}</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-gray-600 shrink-0">{item.date}</span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Broadcast Announcements */}
        <Card className="lg:col-span-5 rounded-2xl border border-gray-100 shadow-xs bg-white overflow-hidden">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-amber-600" />
                Recent Announcements
              </CardTitle>
              <CardDescription className="text-[11px]">
                Role-targeted company broadcasts
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm" className="h-7 text-xs font-bold text-[#2e5b3e]">
              <Link href="/announcements">Manage</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-4 space-y-2.5">
            {announcements.length === 0 ? (
              <div className="text-center py-6 space-y-2">
                <p className="text-xs text-gray-500">No announcements published yet.</p>
                <Button asChild size="sm" variant="outline" className="h-8 text-xs font-bold rounded-lg">
                  <Link href="/announcements">Publish First Broadcast</Link>
                </Button>
              </div>
            ) : (
              announcements.slice(0, 4).map((ann) => (
                <div key={ann.id} className="p-2.5 rounded-xl border border-gray-100 bg-[#fafcfb] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-gray-900 truncate">{ann.title}</p>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[9px] font-extrabold uppercase shrink-0',
                        ann.priority === 'urgent'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : ann.priority === 'important'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      )}
                    >
                      {ann.priority}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-gray-600 line-clamp-2">{ann.message}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
      {/* 7. STAFF LEAVE & TAKE-BACK HISTORY */}
      <LeaveHistoryPanel
        leaveRequests={leaveRequests || []}
        staffUsers={activeStaffForLeave}
        holidays={publicHolidays}
        schedules={schedules || []}
        attendances={attendances || []}
        selectedDate={todayStr}
        canEdit={true}
        onOpenGiveLeave={(prefill) => {
          setGiveLeavePrefill(prefill || { startDate: todayStr });
          setShowGiveLeaveDialog(true);
        }}
      />

      <GiveLeaveDialog
        open={showGiveLeaveDialog}
        onOpenChange={(open) => {
          setShowGiveLeaveDialog(open);
          if (!open) setGiveLeavePrefill(null);
        }}
        defaultDate={todayStr}
        staffUsers={activeStaffForLeave}
        leaveRequests={leaveRequests || []}
        holidays={publicHolidays}
        schedules={schedules || []}
        attendances={attendances || []}
        prefill={giveLeavePrefill}
      />
    </div>
  );
}
