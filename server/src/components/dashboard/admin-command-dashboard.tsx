'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRealtimeSubscription } from '@/lib/realtime-client';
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
  MapPin,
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
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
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
import { HeroCompanyIdentity } from '@/components/dashboard/dashboard-company-info-card';
import { DashboardCheckInCard } from '@/components/dashboard/dashboard-checkin-card';
import { DashboardScheduleCard } from '@/components/dashboard/dashboard-schedule-card';
import { usePermissionMatrix } from '@/hooks/use-permission-matrix';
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
  adminNote?: string | null;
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
  allProjects?: any[];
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
  allProjects = [],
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
  const { getAccess, hasAccess } = usePermissionMatrix();

  const roleLower = String(profile?.role || '').trim().toLowerCase();
  const isAdminOrManager = roleLower === 'admin' || roleLower === 'administrator' || roleLower === 'manager';
  const isClient = roleLower === 'client';
  const canSeeProjects = hasAccess('projects');
  const canSeeTroubleshooting = hasAccess('troubleshooting');
  const canSeeTasks = hasAccess('general_tasks');
  const canSeeAmcField = hasAccess('amc_field');
  const canSeeSchedule = hasAccess('schedule');
  const canEditSchedule = getAccess('schedule') === 'full';
  const canSeeAttendance = hasAccess('attendance');
  const canSeeHrModule = hasAccess('hr_module');
  const canManageAttendance = getAccess('attendance') === 'full' || canSeeHrModule;
  const canSeeReports = hasAccess('reports');
  const canSeeTools = hasAccess('tools_assets');
  const canManageAssets = getAccess('tools_assets') === 'full';
  const canPublishAnnouncements = ['admin', 'administrator', 'manager', 'supervisor', 'hr'].includes(roleLower);
  const canSeeTickets = canSeeProjects || canSeeTroubleshooting || isClient;

  const leaveRequestsCollection = useMemoFirebase(
    () => (firestore && canManageAttendance ? collection(firestore, 'leave-requests') : null),
    [firestore, canManageAttendance]
  );
  const { data: leaveRequests } = useCollection<LeaveRequest>(leaveRequestsCollection);

  const attendanceCollection = useMemoFirebase(
    () => (firestore && canManageAttendance ? collection(firestore, 'timeAttendance') : null),
    [firestore, canManageAttendance]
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
  const [myRequests, setMyRequests] = useState<PendingRequestItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementBrief[]>([]);
  const [assetAudit, setAssetAudit] = useState<AssetVerifAudit | null>(null);
  const [specialDay, setSpecialDay] = useState<{ title: string; emoji: string; badge: string; message: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isReminding, setIsReminding] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [workloadChartMode, setWorkloadChartMode] = useState<'donut' | 'area'>('donut');
  const [projectChartMode, setProjectChartMode] = useState<'donut' | 'area'>('donut');
  const [pendingFilter, setPendingFilter] = useState<'all' | 'ticket' | 'amc' | 'ts' | 'task' | 'visit' | 'inspect'>('all');
  const [scheduleDate, setScheduleDate] = useState<string>(() => format(new Date(), 'yyyy-MM-dd'));
  const [scheduleJobFilter, setScheduleJobFilter] = useState<'all' | 'project' | 'ts' | 'task' | 'ppm' | 'visit' | 'inspect' | 'ticket'>('all');

  // Live clock tick every 30s for on-shift durations
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const loadLiveTelemetry = useCallback(async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const [sumRes, reqRes, myReqRes, annRes, assetRes, dailyRes, holRes] = await Promise.all([
        canManageAttendance
          ? fetch('/api/admin/mobile-summary', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
          : Promise.resolve(null),
        canManageAttendance
          ? fetch('/api/attendance/requests?scope=all&status=Pending', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
          : Promise.resolve(null),
        !canManageAttendance && !isClient
          ? fetch('/api/attendance/requests?scope=mine', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
          : Promise.resolve(null),
        !isClient
          ? fetch('/api/announcements?limit=4', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
          : Promise.resolve(null),
        canManageAssets
          ? fetch('/api/assets/verification?scope=all', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
          : Promise.resolve(null),
        !isClient
          ? fetch('/api/schedule/my-daily', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
          : Promise.resolve(null),
        canManageAttendance
          ? fetch('/api/admin/holidays', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (sumRes) setLiveSummary(sumRes);
      if (reqRes && Array.isArray(reqRes.data)) setPendingRequests(reqRes.data);
      if (myReqRes && Array.isArray(myReqRes.data)) setMyRequests(myReqRes.data);
      if (annRes && Array.isArray(annRes.announcements)) setAnnouncements(annRes.announcements);
      if (assetRes) setAssetAudit(assetRes);
      if (dailyRes?.specialDay?.title) setSpecialDay(dailyRes.specialDay);
      if (holRes && Array.isArray(holRes.holidays)) setPublicHolidays(holRes.holidays);
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  }, [canManageAttendance, canManageAssets, isClient]);

  useEffect(() => {
    loadLiveTelemetry(true);
  }, [loadLiveTelemetry]);

  useRealtimeSubscription(
    ['timeAttendance', 'attendanceRequests', 'leaveRequests', 'announcements', 'assetVerifications', 'schedules', 'holidays', 'users'],
    () => {
      loadLiveTelemetry(true);
    },
    350
  );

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
  const roleLabel = String(profile.role || 'Admin')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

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
    () => {
      const raw = [
        ...(canSeeProjects
          ? [
              {
                module: 'Projects',
                Active: activeProjectsList.length,
                Completed: Math.max(0, allProjectsCount - activeProjectsList.length),
                color: '#10b981',
              },
            ]
          : []),
        ...(canSeeTroubleshooting
          ? [
              {
                module: 'Trouble',
                Active: openTs.length,
                Completed: Math.max(0, troubleshootings.length - openTs.length),
                color: '#f43f5e',
              },
            ]
          : []),
        ...(canSeeTasks
          ? [
              {
                module: 'Tasks',
                Active: openTasks.length,
                Completed: Math.max(0, generalTasks.length - openTasks.length),
                color: '#f59e0b',
              },
            ]
          : []),
        ...(canSeeAmcField
          ? [
              {
                module: 'Inspect',
                Active: openInspections.length,
                Completed: Math.max(0, inspections.length - openInspections.length),
                color: '#6366f1',
              },
              {
                module: 'Visits',
                Active: openSiteVisits.length,
                Completed: Math.max(0, siteVisits.length - openSiteVisits.length),
                color: '#06b6d4',
              },
            ]
          : []),
        ...(canSeeTickets
          ? [
              {
                module: 'Tickets',
                Active: openTickets.length,
                Completed: Math.max(0, tickets.length - openTickets.length),
                color: '#8b5cf6',
              },
            ]
          : []),
      ];
      return raw.map((item) => {
        const total = item.Active + item.Completed;
        const pct = total > 0 ? Math.round((item.Completed / total) * 100) : 100;
        return { ...item, total, pct };
      });
    },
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
      canSeeProjects,
      canSeeTroubleshooting,
      canSeeTasks,
      canSeeAmcField,
      canSeeTickets,
    ]
  );

  const workloadTotals = useMemo(() => {
    const totalActive = workloadChartData.reduce((s, d) => s + d.Active, 0);
    const totalCompleted = workloadChartData.reduce((s, d) => s + d.Completed, 0);
    const total = totalActive + totalCompleted;
    const pct = total > 0 ? Math.round((totalCompleted / total) * 100) : 100;
    return { totalActive, totalCompleted, total, pct };
  }, [workloadChartData]);

  const acceptedHandovers = useMemo(
    () => (handovers || []).filter((h) => h.status === 'accepted'),
    [handovers]
  );

  // Unified Pending Work Queue (Tickets, AMC/PPM, Troubleshooting, General Tasks, Site Visits, Inspections)
  const pendingWorkItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'ticket' | 'amc' | 'ts' | 'task' | 'visit' | 'inspect';
      label: string;
      title: string;
      status: string;
      date?: string;
      href: string;
    }> = [];

    if (canSeeTickets) {
      for (const t of openTickets) {
        items.push({
          id: `t-${t.id}`,
          kind: 'ticket',
          label: 'Ticket',
          title: t.title || 'Support Ticket',
          status: t.status || 'Open',
          date: t.scheduledDate || '',
          href: `/tickets/${t.id}`,
        });
      }
    }
    if (canSeeAmcField) {
      for (const a of amcs) {
        const st = String(a.status || 'active').toLowerCase();
        if (st !== 'cancelled' && st !== 'expired' && st !== 'completed') {
          const pendingPpmCount = Array.isArray(a.ppmVisits)
            ? a.ppmVisits.filter((v: any) => !['completed', 'cancelled'].includes(String(v?.status || '').toLowerCase())).length
            : 0;
          items.push({
            id: `a-${a.id}`,
            kind: 'amc',
            label: 'AMC',
            title: a.name || a.clientName || 'AMC Contract',
            status: pendingPpmCount > 0 ? `${pendingPpmCount} PPM` : (a.status || 'Active'),
            date: a.endDate || '',
            href: `/amc/${a.id}`,
          });
        }
      }
    }
    if (canSeeTroubleshooting) {
      for (const ts of openTs) {
        items.push({
          id: `ts-${ts.id}`,
          kind: 'ts',
          label: 'TS',
          title: ts.title || 'Troubleshooting',
          status: ts.status || 'Pending',
          date: ts.date || '',
          href: `/troubleshooting/${ts.id}`,
        });
      }
    }
    if (canSeeTasks) {
      for (const gt of openTasks) {
        items.push({
          id: `gt-${gt.id}`,
          kind: 'task',
          label: 'Task',
          title: gt.title || 'General Task',
          status: gt.status || 'To-do',
          date: gt.dueDate || gt.taskDate || '',
          href: `/general-tasks/${gt.id}`,
        });
      }
    }
    if (canSeeAmcField) {
      for (const sv of openSiteVisits) {
        items.push({
          id: `sv-${sv.id}`,
          kind: 'visit',
          label: 'Visit',
          title: sv.title || sv.clientName || 'Site Visit',
          status: sv.status || 'Planned',
          date: sv.date || '',
          href: `/site-visit`,
        });
      }
      for (const ins of openInspections) {
        items.push({
          id: `in-${ins.id}`,
          kind: 'inspect',
          label: 'Inspect',
          title: ins.title || ins.siteName || 'Inspection',
          status: ins.status || 'Scheduled',
          date: ins.date || '',
          href: `/inspection/${ins.id}`,
        });
      }
    }
    return items;
  }, [
    canSeeTickets,
    canSeeAmcField,
    canSeeTroubleshooting,
    canSeeTasks,
    openTickets,
    amcs,
    openTs,
    openTasks,
    openSiteVisits,
    openInspections,
  ]);

  const filteredPendingWork = useMemo(
    () => (pendingFilter === 'all' ? pendingWorkItems : pendingWorkItems.filter((i) => i.kind === pendingFilter)),
    [pendingWorkItems, pendingFilter]
  );

  const showFieldKpis = canSeeAmcField && !canManageAttendance;

  // Admin / Manager Daily Scheduled Projects & All Assigned Jobs for `scheduleDate`
  const scheduledJobsForDay = useMemo(() => {
    if (!isAdminOrManager) return [];

    const parseJsonSafe = <T,>(val: any, fallback: T): T => {
      if (val === null || val === undefined) return fallback;
      if (typeof val === 'string') {
        try {
          return JSON.parse(val) as T;
        } catch {
          return fallback;
        }
      }
      return val as T;
    };

    const userNameById = new Map<string, string>();
    for (const u of allUsers || []) {
      const id = u.uid || (u as any).id;
      if (id) {
        userNameById.set(id, u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || id);
      }
    }

    const extractUids = (val: any): string[] => {
      const arr = parseJsonSafe<any[]>(val, []);
      if (!Array.isArray(arr)) return [];
      return arr
        .map((x) => (typeof x === 'string' ? x : x?.uid || x?.id || ''))
        .filter(Boolean);
    };

    const matchingSchedule = (schedules || []).find(
      (s: any) => String(s?.date || '').slice(0, 10) === scheduleDate
    );

    const assignments = parseJsonSafe<Record<string, Record<string, string[]>>>(matchingSchedule?.assignments, {});
    const times = parseJsonSafe<Record<string, Record<string, string>>>(matchingSchedule?.times, {});
    const notes = parseJsonSafe<Record<string, Record<string, string>>>(matchingSchedule?.notes, {});

    const sameDay = (v: any) => typeof v === 'string' && v.trim().startsWith(scheduleDate);

    const jobs: Array<{
      id: string;
      kind: 'project' | 'ts' | 'task' | 'ppm' | 'visit' | 'inspect' | 'ticket';
      badge: string;
      title: string;
      subtitle: string;
      staffNames: string[];
      time: string | null;
      note: string | null;
      status: string;
      href: string;
    }> = [];

    const resolveStaff = (categoryKey: string, itemId: string, fallbackUids: string[]): string[] => {
      const catMap = assignments?.[categoryKey] || {};
      const hasOverride = Object.prototype.hasOwnProperty.call(catMap, itemId);
      const uids = hasOverride
        ? (Array.isArray(catMap[itemId]) ? catMap[itemId] : [])
        : fallbackUids;
      return Array.from(new Set(uids))
        .map((uid) => userNameById.get(uid) || '')
        .filter(Boolean);
    };

    // 1. Projects & Multi-Site Projects assigned on scheduleDate
    const projectMap = new Map<string, any>();
    for (const p of allProjects || []) {
      if (p?.id) projectMap.set(p.id, p);
    }
    for (const p of activeProjectsList || []) {
      if (p?.id && !projectMap.has(p.id)) projectMap.set(p.id, p);
    }

    for (const [projId, rawUids] of Object.entries(assignments?.projects || {})) {
      const uids = Array.isArray(rawUids) ? rawUids : [];
      if (uids.length === 0) continue;
      const proj = projectMap.get(projId);
      jobs.push({
        id: `proj-${projId}`,
        kind: 'project',
        badge: 'Project',
        title: proj?.name || 'Project',
        subtitle: proj?.clientName || proj?.category || '',
        staffNames: Array.from(new Set(uids)).map((u) => userNameById.get(u) || '').filter(Boolean),
        time: times?.projects?.[projId] || null,
        note: notes?.projects?.[projId] || null,
        status: typeof proj?.progress === 'number' ? `${Math.round(proj.progress)}%` : 'Scheduled',
        href: `/projects/${projId}`,
      });
    }

    for (const [siteId, rawUids] of Object.entries(assignments?.projectSites || {})) {
      const uids = Array.isArray(rawUids) ? rawUids : [];
      if (uids.length === 0) continue;
      let parentProj: any = null;
      let matchedSite: any = null;
      for (const p of projectMap.values()) {
        const sites = parseJsonSafe<any[]>(p?.projectSites, []);
        const found = sites.find((s: any) => s?.id === siteId);
        if (found) {
          parentProj = p;
          matchedSite = found;
          break;
        }
      }
      jobs.push({
        id: `psite-${siteId}`,
        kind: 'project',
        badge: 'Project Site',
        title: parentProj ? `${parentProj.name} • ${matchedSite?.name || 'Site'}` : matchedSite?.name || 'Project Site',
        subtitle: parentProj?.clientName || '',
        staffNames: Array.from(new Set(uids)).map((u) => userNameById.get(u) || '').filter(Boolean),
        time: times?.projectSites?.[siteId] || null,
        note: notes?.projectSites?.[siteId] || null,
        status: 'Scheduled',
        href: parentProj ? `/projects/${parentProj.id}` : '/projects',
      });
    }

    // 2. Troubleshooting
    for (const ts of troubleshootings || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.troubleshootings || {}, ts.id);
      const isForDate = sameDay((ts as any).sessionDate) || sameDay(ts.date);
      if (!hasOverride && !isForDate) continue;
      const defaultUids = [
        ...extractUids((ts as any).memberUids),
        ...extractUids((ts as any).members),
        ...extractUids((ts as any).assistanceUids),
      ];
      const staffNames = resolveStaff('troubleshootings', ts.id, defaultUids);
      if (hasOverride && staffNames.length === 0) continue;
      jobs.push({
        id: `ts-${ts.id}`,
        kind: 'ts',
        badge: 'Troubleshooting',
        title: ts.title || 'Troubleshooting',
        subtitle: ts.clientName || '',
        staffNames,
        time: times?.troubleshootings?.[ts.id] || ts.timeIn || null,
        note: notes?.troubleshootings?.[ts.id] || null,
        status: ts.status || 'Pending',
        href: `/troubleshooting/${ts.id}`,
      });
    }

    // 3. General Tasks
    for (const gt of generalTasks || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.generalTasks || {}, gt.id);
      const isForDate = sameDay((gt as any).taskDate) || sameDay(gt.dueDate);
      if (!hasOverride && !isForDate) continue;
      const defaultUids = [
        ...extractUids((gt as any).memberUids),
        ...extractUids((gt as any).members),
        ...extractUids((gt as any).assistanceUids),
      ];
      const staffNames = resolveStaff('generalTasks', gt.id, defaultUids);
      if (hasOverride && staffNames.length === 0) continue;
      jobs.push({
        id: `gt-${gt.id}`,
        kind: 'task',
        badge: 'General Task',
        title: gt.title || 'General Task',
        subtitle: (gt as any).clientName || gt.priority || '',
        staffNames,
        time: times?.generalTasks?.[gt.id] || (gt as any).timeIn || null,
        note: notes?.generalTasks?.[gt.id] || null,
        status: gt.status || 'To-do',
        href: `/general-tasks/${gt.id}`,
      });
    }

    // 4. AMC PPM Visits
    for (const amc of amcs || []) {
      const visits = parseJsonSafe<any[]>(amc.ppmVisits, []);
      for (const v of visits) {
        if (!v?.id) continue;
        const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.ppmVisits || {}, v.id);
        const isForDate = sameDay(v.scheduledDate);
        if (!hasOverride && !isForDate) continue;
        const defaultUids = [...extractUids(v.members), ...extractUids(v.technicianUids)];
        const staffNames = resolveStaff('ppmVisits', v.id, defaultUids);
        if (hasOverride && staffNames.length === 0) continue;
        jobs.push({
          id: `ppm-${v.id}`,
          kind: 'ppm',
          badge: 'PPM Visit',
          title: amc.name || 'PPM Visit',
          subtitle: amc.clientName || '',
          staffNames,
          time: times?.ppmVisits?.[v.id] || null,
          note: notes?.ppmVisits?.[v.id] || null,
          status: v.status || 'Scheduled',
          href: `/amc/${amc.id}`,
        });
      }
    }

    // 5. Site Visits
    for (const sv of siteVisits || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.siteVisits || {}, sv.id);
      const isForDate = sameDay(sv.date);
      if (!hasOverride && !isForDate) continue;
      const defaultUids = [...extractUids((sv as any).memberUids), ...extractUids((sv as any).members)];
      const staffNames = resolveStaff('siteVisits', sv.id, defaultUids);
      if (hasOverride && staffNames.length === 0) continue;
      jobs.push({
        id: `sv-${sv.id}`,
        kind: 'visit',
        badge: 'Site Visit',
        title: sv.title || sv.clientName || 'Site Visit',
        subtitle: sv.clientName || '',
        staffNames,
        time: times?.siteVisits?.[sv.id] || sv.time || null,
        note: notes?.siteVisits?.[sv.id] || null,
        status: sv.status || 'Planned',
        href: '/site-visit',
      });
    }

    // 6. Inspections
    for (const insp of inspections || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.inspections || {}, insp.id);
      const isForDate = sameDay(insp.date);
      if (!hasOverride && !isForDate) continue;
      const defaultUids = [...extractUids((insp as any).inspectorUids), ...extractUids((insp as any).inspectors)];
      const staffNames = resolveStaff('inspections', insp.id, defaultUids);
      if (hasOverride && staffNames.length === 0) continue;
      jobs.push({
        id: `insp-${insp.id}`,
        kind: 'inspect',
        badge: 'Inspection',
        title: insp.title || insp.siteName || 'Inspection',
        subtitle: insp.siteName || '',
        staffNames,
        time: times?.inspections?.[insp.id] || null,
        note: notes?.inspections?.[insp.id] || null,
        status: insp.status || 'Scheduled',
        href: `/inspection/${insp.id}`,
      });
    }

    // 7. Tickets
    for (const t of tickets || []) {
      const hasOverride = Object.prototype.hasOwnProperty.call(assignments?.tickets || {}, t.id);
      const isForDate = sameDay(t.scheduledDate);
      if (!hasOverride && !isForDate) continue;
      const defaultUids = [...extractUids((t as any).assignedToUids), ...extractUids((t as any).assignedTo)];
      const staffNames = resolveStaff('tickets', t.id, defaultUids);
      if (hasOverride && staffNames.length === 0) continue;
      jobs.push({
        id: `tkt-${t.id}`,
        kind: 'ticket',
        badge: 'Ticket',
        title: t.title || 'Ticket',
        subtitle: t.clientName || '',
        staffNames,
        time: times?.tickets?.[t.id] || null,
        note: notes?.tickets?.[t.id] || null,
        status: t.status || 'Open',
        href: `/tickets/${t.id}`,
      });
    }

    return jobs;
  }, [
    isAdminOrManager,
    schedules,
    scheduleDate,
    allUsers,
    allProjects,
    activeProjectsList,
    troubleshootings,
    generalTasks,
    amcs,
    siteVisits,
    inspections,
    tickets,
  ]);

  const filteredScheduledJobs = useMemo(
    () =>
      scheduleJobFilter === 'all'
        ? scheduledJobsForDay
        : scheduledJobsForDay.filter((j) => j.kind === scheduleJobFilter),
    [scheduledJobsForDay, scheduleJobFilter]
  );

  const projectHealthChartData = useMemo(() => {
    const safeParse = <T,>(val: any, fallback: T): T => {
      if (val == null) return fallback;
      if (typeof val === 'string') {
        try { return JSON.parse(val) as T; } catch { return fallback; }
      }
      return val as T;
    };
    const palette = ['#10b981', '#e11d48', '#f59e0b', '#6366f1', '#06b6d4', '#8b5cf6', '#ec4899', '#14b8a6'];
    const todaySchedule = (schedules || []).find(
      (s: any) => String(s?.date || '').slice(0, 10) === todayStr
    );
    const todayAssignments = safeParse<Record<string, Record<string, string[]>>>(todaySchedule?.assignments, {});
    const scheduledProjIds = new Set<string>();
    const scheduledSiteIds = new Set<string>();
    for (const [pid, uids] of Object.entries(todayAssignments?.projects || {})) {
      if (Array.isArray(uids) && uids.length > 0) scheduledProjIds.add(String(pid));
    }
    for (const [sid, uids] of Object.entries(todayAssignments?.projectSites || {})) {
      if (Array.isArray(uids) && uids.length > 0) scheduledSiteIds.add(String(sid));
    }
    const projectSitesById = new Map<string, any[]>();
    for (const p of allProjects || []) {
      if (p?.id) projectSitesById.set(String(p.id), safeParse<any[]>(p.projectSites, []));
    }

    return activeProjectsList.slice(0, 8).map((proj, idx) => {
      const pct = Math.min(100, Math.max(0, Math.round(proj.progress || 0)));
      const sites = projectSitesById.get(String(proj.id)) || [];
      const isScheduledToday =
        scheduledProjIds.has(String(proj.id)) ||
        sites.some((s: any) => scheduledSiteIds.has(String(s?.id || '')));
      const shortName = proj.name.length > 12 ? `${proj.name.slice(0, 11)}…` : proj.name;
      return {
        id: proj.id,
        name: proj.name,
        shortName,
        pct,
        remaining: 100 - pct,
        pieWeight: Math.max(10, pct),
        color: palette[idx % palette.length],
        isScheduledToday,
      };
    });
  }, [activeProjectsList, allProjects, schedules, todayStr]);

  const thinScroll =
    '[&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-200 hover:[&::-webkit-scrollbar-thumb]:bg-slate-300';

  return (
    <div
      className="flex flex-col gap-2 p-2 sm:p-2.5 max-w-[1600px] mx-auto xl:h-[calc(100vh-4rem)] xl:overflow-hidden bg-[#f6f8f7]"
      suppressHydrationWarning
    >
      {/* 1. COMPACT EXECUTIVE FOREST-GREEN COMMAND HERO */}
      <div className="rounded-xl bg-gradient-to-r from-[#173824] via-[#224d33] to-[#2e5b3e] text-white px-3.5 py-2 shadow-sm shrink-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <HeroCompanyIdentity companyProfile={companyProfile} compact={true} />

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-1.5 mr-1 flex-wrap">
              <span className="text-xs font-extrabold text-white">
                {greeting}, {firstName}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-white/15 border border-white/25 text-emerald-50">
                <ShieldCheck className="h-2.5 w-2.5 text-emerald-200" />
                {roleLabel}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border',
                  opsHealthScore >= 85
                    ? 'bg-emerald-400/20 border-emerald-300/40 text-emerald-100'
                    : opsHealthScore >= 65
                      ? 'bg-amber-400/20 border-amber-300/40 text-amber-100'
                      : 'bg-rose-400/20 border-rose-300/40 text-rose-100'
                )}
              >
                <Activity className="h-2.5 w-2.5" />
                Ops {opsHealthScore}%
              </span>
              {specialDay && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400/25 border border-amber-300/40 text-amber-100">
                  {specialDay.emoji} {specialDay.title}
                </span>
              )}
            </div>

            <Button
              size="sm"
              onClick={() => loadLiveTelemetry(false)}
              disabled={isRefreshing}
              className="rounded-lg h-7 px-2.5 text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20"
            >
              <RefreshCw className={cn('h-3 w-3 mr-1', isRefreshing && 'animate-spin')} />
              Refresh
            </Button>
            {!isClient && (
              <Button
                asChild
                size="sm"
                className="rounded-lg h-7 px-2.5 text-[11px] font-bold bg-amber-400 hover:bg-amber-300 text-amber-950 shadow-xs"
              >
                <Link href="/announcements">
                  <Megaphone className="h-3 w-3 mr-1" />
                  {canPublishAnnouncements ? 'Announce' : 'Announcements'}
                </Link>
              </Button>
            )}
            {canEditSchedule && (
              <Button
                asChild
                size="sm"
                className="rounded-lg h-7 px-3 text-[11px] font-bold bg-white text-[#173824] hover:bg-emerald-50 shadow-xs"
              >
                <Link href="/schedule/new">
                  <CalendarPlus className="h-3 w-3 mr-1" />
                  Day Plan
                </Link>
              </Button>
            )}
          </div>
        </div>

        {/* Slim Quick Links + Inline Bottleneck Alert Chips */}
        <div className="mt-2 pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ...(canSeeSchedule ? [{ href: '/schedule', label: 'Dispatch', icon: CalendarCheck }] : []),
              ...(canSeeAttendance ? [{ href: '/attendance', label: 'Attendance', icon: Clock }] : []),
              ...(canSeeHrModule ? [{ href: '/payroll', label: 'HR & Payroll', icon: Users }] : []),
              ...(canSeeReports ? [{ href: '/reports', label: 'Reports', icon: BarChart3 }] : []),
              ...(canSeeReports ? [{ href: '/reports/by-staff', label: 'Staff Points', icon: Trophy }] : []),
              ...(canSeeTools ? [{ href: '/tools-and-assets', label: 'Assets', icon: ShieldCheck }] : []),
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-semibold text-emerald-50 transition-colors"
              >
                <item.icon className="h-3 w-3 text-emerald-200" />
                {item.label}
              </Link>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canEditSchedule && liveSummary && !liveSummary.todayScheduleConfigured && (
              <Link
                href={`/schedule/new?date=${todayStr}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/25 border border-amber-300/40 text-[10px] font-bold text-amber-100 hover:bg-amber-400/35"
              >
                <AlertTriangle className="h-3 w-3" />
                Plan Not Saved
              </Link>
            )}
            {canManageAttendance && notCheckedInList.length > 0 && (
              <span className="inline-flex items-center gap-1.5 pl-2 pr-1 py-0.5 rounded-md bg-rose-500/30 border border-rose-300/40 text-[10px] font-bold text-rose-50">
                <Clock className="h-3 w-3" />
                {notCheckedInList.length} Not In
                <button
                  type="button"
                  disabled={isReminding}
                  onClick={handleRemindNotCheckedIn}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-[9px] font-extrabold text-white"
                >
                  {isReminding ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <BellRing className="h-2.5 w-2.5" />}
                  Remind
                </button>
              </span>
            )}
            {canManageAttendance && pendingRequests.length > 0 && (
              <Link
                href="/staff-requests"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/30 border border-blue-300/40 text-[10px] font-bold text-blue-50 hover:bg-blue-500/40"
              >
                <ClipboardList className="h-3 w-3" />
                {pendingRequests.length} Pending Req
              </Link>
            )}
            {!canManageAttendance && !isClient && myRequests.filter((r) => r.status === 'Pending').length > 0 && (
              <Link
                href="/staff-requests"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/30 border border-blue-300/40 text-[10px] font-bold text-blue-50 hover:bg-blue-500/40"
              >
                <ClipboardList className="h-3 w-3" />
                {myRequests.filter((r) => r.status === 'Pending').length} My Pending Req
              </Link>
            )}
            {canSeeTasks && overdueTasks.length > 0 && (
              <Link
                href="/general-tasks"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-500/30 border border-orange-300/40 text-[10px] font-bold text-orange-50 hover:bg-orange-500/40"
              >
                <ShieldAlert className="h-3 w-3" />
                {overdueTasks.length} Overdue
              </Link>
            )}
            {canManageAssets && assetAudit?.window?.isVerificationWindow && pendingAssetStaffCount > 0 && (
              <Link
                href="/tools-and-assets"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/30 border border-purple-300/40 text-[10px] font-bold text-purple-50 hover:bg-purple-500/40"
              >
                <ShieldCheck className="h-3 w-3" />
                {pendingAssetStaffCount} Asset Audit
              </Link>
            )}
            <span className="text-[10px] text-emerald-100/80 font-medium hidden sm:inline">
              {format(new Date(), 'EEE, dd MMM yyyy')}
            </span>
          </div>
        </div>
      </div>

      {/* Quick Check-In / Check-Out Card for Sales, Supervisor, Project Staff, Storekeeper & Office Staff */}
      <div className="shrink-0">
        <DashboardCheckInCard />
      </div>

      {/* Handover Alert if present (Admin / Manager only) */}
      {isAdminOrManager && acceptedHandovers.length > 0 && (
        <div className="shrink-0">
          <AdminHandoverNotification handovers={acceptedHandovers} />
        </div>
      )}

      {/* 2. SLIM PERMISSION-DRIVEN KPI PULSE ROW */}
      <div className={cn('grid grid-cols-2 md:grid-cols-3 gap-2 shrink-0', showFieldKpis ? 'xl:grid-cols-7' : 'xl:grid-cols-6')}>
        {canManageAttendance && (
          <Link href="/attendance" className="block">
            <Card className="rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 transition-colors bg-white">
              <CardContent className="px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">On Shift Now</span>
                  <span className="h-5 w-5 rounded-md bg-emerald-50 flex items-center justify-center">
                    <Users className="h-3 w-3 text-[#2e5b3e]" />
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg font-black text-[#173824] leading-none">
                    {onShiftList.length}
                    <span className="text-[11px] font-semibold text-slate-400"> / {totalTrackableStaff}</span>
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700">{readinessPct}%</span>
                </div>
              </CardContent>
            </Card>
          </Link>
        )}

        {canSeeProjects && (
          <Link href="/projects" className="block">
            <Card className="rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-blue-300 transition-colors bg-white">
              <CardContent className="px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Active Projects</span>
                  <span className="h-5 w-5 rounded-md bg-blue-50 flex items-center justify-center">
                    <FolderKanban className="h-3 w-3 text-blue-600" />
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg font-black text-slate-900 leading-none">{activeProjectsList.length}</span>
                  <span className="text-[10px] font-semibold text-emerald-700 truncate">Avg {avgProjectProgress}%</span>
                </div>
              </CardContent>
            </Card>
          </Link>
        )}

        {canSeeTroubleshooting && (
          <Link href="/troubleshooting" className="block">
            <Card className="rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-rose-300 transition-colors bg-white">
              <CardContent className="px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Troubleshooting</span>
                  <span className="h-5 w-5 rounded-md bg-rose-50 flex items-center justify-center">
                    <Wrench className="h-3 w-3 text-rose-600" />
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg font-black text-slate-900 leading-none">{openTs.length}</span>
                  <span className="text-[10px] font-semibold text-rose-600 truncate">
                    {highPriorityTs.length > 0 ? `${highPriorityTs.length} High` : 'No critical'}
                  </span>
                </div>
              </CardContent>
            </Card>
          </Link>
        )}

        {canSeeTasks && (
          <Link href="/general-tasks" className="block">
            <Card className="rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-amber-300 transition-colors bg-white">
              <CardContent className="px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Open Tasks</span>
                  <span className="h-5 w-5 rounded-md bg-amber-50 flex items-center justify-center">
                    <ClipboardList className="h-3 w-3 text-amber-600" />
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg font-black text-slate-900 leading-none">{openTasks.length}</span>
                  <span className={cn('text-[10px] font-semibold truncate', overdueTasks.length > 0 ? 'text-rose-600' : 'text-slate-500')}>
                    {overdueTasks.length > 0 ? `${overdueTasks.length} overdue` : 'On track'}
                  </span>
                </div>
              </CardContent>
            </Card>
          </Link>
        )}

        {canSeeAmcField && (
          <Link href="/amc" className="block">
            <Card className="rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-indigo-300 transition-colors bg-white">
              <CardContent className="px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Active AMCs</span>
                  <span className="h-5 w-5 rounded-md bg-indigo-50 flex items-center justify-center">
                    <ShieldCheck className="h-3 w-3 text-indigo-600" />
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg font-black text-slate-900 leading-none">{amcs.length}</span>
                  <span className="text-[10px] font-semibold text-indigo-700 truncate">
                    {upcoming7DayItems.filter((i) => i.type === 'PPM').length} PPM 7d
                  </span>
                </div>
              </CardContent>
            </Card>
          </Link>
        )}

        {canSeeTickets && (
          <Link href="/tickets" className="block">
            <Card className="rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-cyan-300 transition-colors bg-white">
              <CardContent className="px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Pending Tickets</span>
                  <span className="h-5 w-5 rounded-md bg-cyan-50 flex items-center justify-center">
                    <LifeBuoy className="h-3 w-3 text-cyan-600" />
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg font-black text-slate-900 leading-none">{openTickets.length}</span>
                  <span className="text-[10px] font-semibold text-slate-500 truncate">
                    {canManageAttendance ? `${liveSummary?.clients?.length || 0} clients` : 'Support'}
                  </span>
                </div>
              </CardContent>
            </Card>
          </Link>
        )}

        {showFieldKpis && (
          <Link href="/site-visit" className="block">
            <Card className="rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 transition-colors bg-white">
              <CardContent className="px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Site Visits</span>
                  <span className="h-5 w-5 rounded-md bg-emerald-50 flex items-center justify-center">
                    <MapPin className="h-3 w-3 text-emerald-600" />
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg font-black text-slate-900 leading-none">{openSiteVisits.length}</span>
                  <span className="text-[10px] font-semibold text-emerald-700 truncate">Pending</span>
                </div>
              </CardContent>
            </Card>
          </Link>
        )}

        {showFieldKpis && (
          <Link href="/inspection" className="block">
            <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-violet-300 transition-colors bg-white">
              <CardContent className="p-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-gray-500">Inspections</span>
                  <ClipboardCheck className="h-3.5 w-3.5 text-violet-600" />
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-lg font-black text-gray-900 leading-none">{openInspections.length}</span>
                  <span className="text-[10px] font-semibold text-violet-700 truncate">Pending</span>
                </div>
              </CardContent>
            </Card>
          </Link>
        )}
      </div>

      {/* 3. SINGLE-SCREEN 2-ROW BENTO COCKPIT */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-rows-2 gap-2">
        {/* UPPER BENTO ROW: LIVE WORKFORCE + COMPACT WORKLOAD CHART + LEAVE/SCHEDULE */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2 min-h-0">
          {/* Live Workforce & Instant Approvals (4 cols — HR/Admin/Manager/Office-Staff) */}
          {canManageAttendance && (
            <Card className="xl:col-span-4 rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden flex flex-col min-h-0">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2 px-3 flex flex-row items-center justify-between shrink-0">
              <CardTitle className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Workforce &amp; Approvals
              </CardTitle>
              <Button asChild variant="ghost" size="sm" className="h-6 px-1.5 text-[10px] font-bold text-[#2e5b3e]">
                <Link href="/attendance">All</Link>
              </Button>
            </CardHeader>

            <CardContent className="p-2.5 space-y-2 flex-1 min-h-0 overflow-y-auto">
              <div className="space-y-1">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-800">
                  On Shift Now ({onShiftList.length})
                </span>
                {onShiftList.length === 0 ? (
                  <p className="text-[11px] text-gray-400 italic">No staff currently checked in.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    {onShiftList.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between px-2 py-1 rounded-lg bg-emerald-50/70 border border-emerald-200/70"
                      >
                        <span className="text-[11px] font-bold text-gray-900 truncate">{att.userName}</span>
                        <span className="text-[9px] font-mono font-bold text-emerald-800 shrink-0 ml-1">
                          {formatElapsedCompact(att.checkInTime, nowMs)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1 pt-1.5 border-t border-gray-100">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-800">
                  Pending Approvals ({pendingRequests.length})
                </span>
                {pendingRequests.length === 0 ? (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50/50 rounded-lg px-2 py-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    All leave &amp; attendance requests cleared.
                  </div>
                ) : (
                  <div className="space-y-1">
                    {pendingRequests.slice(0, 4).map((req) => (
                      <div
                        key={req.id}
                        className="px-2 py-1.5 rounded-lg border border-amber-200/70 bg-amber-50/40 flex items-center justify-between gap-1.5"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-gray-900 truncate leading-tight">
                            {req.userName} • <span className="text-[#2e5b3e]">{req.requestType}</span>
                          </p>
                          <p className="text-[9px] text-gray-500 truncate leading-tight">
                            {req.startDate === req.endDate ? req.startDate : `${req.startDate} → ${req.endDate}`} — {req.reason}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="icon"
                            disabled={reviewingId === req.id}
                            onClick={() => handleQuickReview(req.id, 'Approved')}
                            className="h-6 w-6 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white"
                            title="Approve"
                          >
                            <Check className="h-3 w-3" />
                          </Button>
                          <Button
                            size="icon"
                            disabled={reviewingId === req.id}
                            onClick={() => handleQuickReview(req.id, 'Rejected')}
                            className="h-6 w-6 rounded-md bg-rose-600 hover:bg-rose-700 text-white"
                            title="Reject"
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
          )}

          {/* High-Attraction Workload Intelligence (Donut Ring + Gradient Area Toggle) */}
          {workloadChartData.length > 0 && (
            <Card className={cn(
              'rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden flex flex-col min-h-0',
              canManageAttendance ? 'xl:col-span-4' : isClient ? 'xl:col-span-12' : 'xl:col-span-6'
            )}>
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2 px-3 flex flex-row items-center justify-between shrink-0">
              <CardTitle className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                Workload Intelligence
              </CardTitle>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 border border-slate-200/70">
                <button
                  type="button"
                  onClick={() => setWorkloadChartMode('donut')}
                  className={cn(
                    'px-2 py-0.5 rounded-md text-[10px] font-bold transition-all',
                    workloadChartMode === 'donut'
                      ? 'bg-[#2e5b3e] text-white shadow-2xs'
                      : 'text-gray-600 hover:text-gray-900'
                  )}
                >
                  Ring
                </button>
                <button
                  type="button"
                  onClick={() => setWorkloadChartMode('area')}
                  className={cn(
                    'px-2 py-0.5 rounded-md text-[10px] font-bold transition-all',
                    workloadChartMode === 'area'
                      ? 'bg-[#2e5b3e] text-white shadow-2xs'
                      : 'text-gray-600 hover:text-gray-900'
                  )}
                >
                  Wave
                </button>
              </div>
            </CardHeader>
            <CardContent className="p-2 flex-1 min-h-0 overflow-hidden flex items-center">
              {workloadChartMode === 'donut' ? (
                <div className="grid grid-cols-12 gap-2 items-center w-full h-full min-h-0">
                  {/* Vibrant Multi-Color Donut Ring */}
                  <div className="col-span-5 relative h-full min-h-[115px] max-h-[145px] flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={workloadChartData.filter((d) => d.total > 0)}
                          dataKey="total"
                          nameKey="module"
                          cx="50%"
                          cy="50%"
                          innerRadius="58%"
                          outerRadius="88%"
                          paddingAngle={3}
                          cornerRadius={5}
                          stroke="none"
                        >
                          {workloadChartData
                            .filter((d) => d.total > 0)
                            .map((entry) => (
                              <Cell key={entry.module} fill={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: any, name: any, props: any) => [
                            `${props?.payload?.Active ?? 0} Active • ${props?.payload?.Completed ?? 0} Done`,
                            name,
                          ]}
                          contentStyle={{
                            borderRadius: 10,
                            border: '1px solid #e2e8f0',
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '5px 8px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-lg font-black text-[#173824] leading-none">
                        {workloadTotals.pct}%
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 mt-0.5">
                        {workloadTotals.total} ops
                      </span>
                    </div>
                  </div>

                  {/* Color-Coded Completion Stream */}
                  <div className={cn('col-span-7 space-y-1 pr-1.5 max-h-full overflow-y-auto', thinScroll)}>
                    {workloadChartData.map((d) => (
                      <div key={d.module} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="flex items-center gap-1.5 font-bold text-gray-800 truncate">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: d.color }}
                            />
                            {d.module}
                          </span>
                          <span className="font-mono text-[9px] font-bold text-gray-500 shrink-0">
                            <span className={d.Active > 0 ? 'text-rose-600' : 'text-gray-400'}>
                              {d.Active} act
                            </span>
                            {' / '}
                            <span className="text-emerald-700">{d.Completed} done</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${d.total > 0 ? Math.max(6, d.pct) : 0}%`,
                              background: `linear-gradient(90deg, ${d.color}99, ${d.color})`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="w-full h-full min-h-[115px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={workloadChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                      <defs>
                        <linearGradient id="crestDoneGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="crestActiveGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.5} />
                          <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.03} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="module" tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 10,
                          border: '1px solid #e2e8f0',
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '6px 10px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="Completed"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        fill="url(#crestDoneGrad)"
                        dot={{ r: 3.5, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 5 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="Active"
                        stroke="#f59e0b"
                        strokeWidth={2.5}
                        fill="url(#crestActiveGrad)"
                        dot={{ r: 3.5, fill: '#f59e0b', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
          )}

          {/* Compact Staff Leave, Holiday Work & Lieu Tracker (HR/Admin/Manager) OR Personal Schedule Card (Staff) */}
          {canManageAttendance ? (
            <div className={cn('min-h-0 flex flex-col', workloadChartData.length > 0 ? 'xl:col-span-4' : 'xl:col-span-8')}>
              <LeaveHistoryPanel
                leaveRequests={leaveRequests || []}
                staffUsers={activeStaffForLeave}
                holidays={publicHolidays}
                schedules={schedules || []}
                attendances={attendances || []}
                selectedDate={todayStr}
                canEdit={true}
                compact={true}
                onOpenGiveLeave={(prefill) => {
                  setGiveLeavePrefill(prefill || { startDate: todayStr });
                  setShowGiveLeaveDialog(true);
                }}
              />
            </div>
          ) : !isClient ? (
            <div
              className={cn(
                'min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-2.5',
                workloadChartData.length > 0 ? 'xl:col-span-6' : 'xl:col-span-12'
              )}
            >
              {/* My Request Status Card */}
              <Card className="rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden flex flex-col min-h-0">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2 px-3 flex flex-row items-center justify-between shrink-0">
                  <CardTitle className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5">
                    <ClipboardList className="h-3.5 w-3.5 text-[#2e5b3e]" />
                    My Request Status
                  </CardTitle>
                  <Button asChild variant="ghost" size="sm" className="h-6 px-1.5 text-[10px] font-bold text-[#2e5b3e]">
                    <Link href="/staff-requests">All / New</Link>
                  </Button>
                </CardHeader>
                <CardContent className="p-2.5 space-y-2 flex-1 min-h-0 overflow-y-auto">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge variant="outline" className="text-[9px] font-bold bg-amber-50 text-amber-800 border-amber-200">
                      Pending: {myRequests.filter((r) => r.status === 'Pending').length}
                    </Badge>
                    <Badge variant="outline" className="text-[9px] font-bold bg-emerald-50 text-emerald-800 border-emerald-200">
                      Approved: {myRequests.filter((r) => r.status === 'Approved').length}
                    </Badge>
                    <Badge variant="outline" className="text-[9px] font-bold bg-rose-50 text-rose-700 border-rose-200">
                      Rejected: {myRequests.filter((r) => r.status === 'Rejected').length}
                    </Badge>
                  </div>
                  {myRequests.length === 0 ? (
                    <div className="text-center py-4 space-y-1.5">
                      <p className="text-[11px] text-gray-500">No leave or attendance requests submitted yet.</p>
                      <Button asChild size="sm" variant="outline" className="h-6 px-2 text-[10px] font-bold rounded-md">
                        <Link href="/staff-requests">Submit Request</Link>
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {myRequests.slice(0, 5).map((req) => (
                        <Link
                          key={req.id}
                          href="/staff-requests"
                          className="block px-2 py-1.5 rounded-lg border border-gray-100 bg-[#fafcfb] hover:border-emerald-200 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-bold text-gray-900 truncate">
                              {req.requestType || 'Leave'}
                            </span>
                            <Badge
                              variant="outline"
                              className={cn(
                                'text-[9px] font-extrabold px-1.5 py-0 shrink-0',
                                req.status === 'Approved'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : req.status === 'Rejected'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                              )}
                            >
                              {req.status}
                            </Badge>
                          </div>
                          <p className="text-[9px] text-gray-500 truncate mt-0.5">
                            {req.startDate === req.endDate ? req.startDate : `${req.startDate} → ${req.endDate}`}
                            {req.reason ? ` • ${req.reason}` : ''}
                          </p>
                          {req.adminNote && (
                            <p className="text-[9px] text-[#2e5b3e] font-medium truncate mt-0.5">
                              Note: {req.adminNote}
                            </p>
                          )}
                        </Link>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="min-h-0 flex flex-col overflow-y-auto">
                <DashboardScheduleCard />
              </div>
            </div>
          ) : null}
        </div>

        {/* LOWER BENTO ROW: PROJECTS + LEADERBOARD + 7-DAY RADAR + ANNOUNCEMENTS (permission-driven) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2 min-h-0">
          {/* Project Delivery Health (Ring + Wave Intelligence Style) */}
          {canSeeProjects && (
            <Card className="xl:col-span-4 rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden flex flex-col min-h-0">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2 px-3 flex flex-row items-center justify-between shrink-0 gap-2">
              <CardTitle className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5 truncate">
                <FolderKanban className="h-3.5 w-3.5 text-[#2e5b3e] shrink-0" />
                <span className="truncate">Project Delivery Health</span>
              </CardTitle>
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 border border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => setProjectChartMode('donut')}
                    className={cn(
                      'px-2 py-0.5 rounded-md text-[10px] font-bold transition-all',
                      projectChartMode === 'donut'
                        ? 'bg-[#2e5b3e] text-white shadow-2xs'
                        : 'text-gray-600 hover:text-gray-900'
                    )}
                  >
                    Ring
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectChartMode('area')}
                    className={cn(
                      'px-2 py-0.5 rounded-md text-[10px] font-bold transition-all',
                      projectChartMode === 'area'
                        ? 'bg-[#2e5b3e] text-white shadow-2xs'
                        : 'text-gray-600 hover:text-gray-900'
                    )}
                  >
                    Wave
                  </button>
                </div>
                <Button asChild variant="ghost" size="sm" className="h-6 px-1.5 text-[10px] font-bold text-[#2e5b3e]">
                  <Link href="/projects">All</Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-2 flex-1 min-h-0 overflow-hidden flex items-center">
              {projectHealthChartData.length === 0 ? (
                <p className="text-[11px] text-gray-500 text-center py-4 w-full">No active projects in progress.</p>
              ) : projectChartMode === 'donut' ? (
                <div className="grid grid-cols-12 gap-2 items-center w-full h-full min-h-0">
                  {/* Vibrant Multi-Color Donut Ring */}
                  <div className="col-span-5 relative h-full min-h-[115px] max-h-[145px] flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={projectHealthChartData}
                          dataKey="pieWeight"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius="58%"
                          outerRadius="88%"
                          paddingAngle={3}
                          cornerRadius={5}
                          stroke="none"
                        >
                          {projectHealthChartData.map((entry) => (
                            <Cell key={entry.id} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(_val: any, name: any, props: any) => [
                            `${props?.payload?.pct ?? 0}% complete`,
                            name,
                          ]}
                          contentStyle={{
                            borderRadius: 10,
                            border: '1px solid #e2e8f0',
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '5px 8px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-lg font-black text-[#173824] leading-none">
                        {avgProjectProgress}%
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 mt-0.5">
                        {activeProjectsList.length} proj
                      </span>
                    </div>
                  </div>

                  {/* Color-Coded Project Progress Stream */}
                  <div className={cn('col-span-7 space-y-1 pr-1.5 max-h-full overflow-y-auto', thinScroll)}>
                    {projectHealthChartData.map((p) => (
                      <Link
                        key={p.id}
                        href={`/projects/${p.id}`}
                        className="block space-y-0.5 group rounded-md px-1 py-0.5 -mx-1 hover:bg-slate-50/80 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-1.5 text-[10px]">
                          <span className="flex items-center gap-1.5 font-bold text-gray-800 group-hover:text-[#2e5b3e] truncate min-w-0">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: p.color }}
                            />
                            <span className="truncate">{p.name}</span>
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {p.isScheduledToday && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 border border-emerald-300/80 px-1.5 py-0 text-[8px] font-extrabold text-emerald-800">
                                <span className="h-1 w-1 rounded-full bg-emerald-500 animate-pulse" />
                                Progress
                              </span>
                            )}
                            <span className="font-mono text-[9px] font-extrabold text-[#173824] w-7 text-right">
                              {p.pct}%
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${p.pct > 0 ? Math.max(6, p.pct) : 0}%`,
                              background: `linear-gradient(90deg, ${p.color}99, ${p.color})`,
                            }}
                          />
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="w-full h-full min-h-[115px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={projectHealthChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                      <defs>
                        <linearGradient id="projProgressGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="projRemainGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="shortName" tick={{ fontSize: 9, fill: '#475569', fontWeight: 600 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val: any, name: any) => [`${val}%`, name === 'pct' ? 'Completed' : 'Remaining']}
                        labelFormatter={(_label, payload) => payload?.[0]?.payload?.name || ''}
                        contentStyle={{
                          borderRadius: 10,
                          border: '1px solid #e2e8f0',
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '5px 8px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="pct"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        fill="url(#projProgressGrad)"
                        dot={{ r: 3.5, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 5 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="remaining"
                        stroke="#f59e0b"
                        strokeWidth={2}
                        fill="url(#projRemainGrad)"
                        dot={{ r: 3, fill: '#f59e0b', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 4.5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
          )}

          {/* Monthly Staff Performance Leaderboard (Reports roles) OR My Pending Work Queue (Project Staff / Field) */}
          {canSeeReports ? (
            <Card className="xl:col-span-3 rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden flex flex-col min-h-0">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2 px-3 flex flex-row items-center justify-between shrink-0">
              <CardTitle className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                Top Staff Leaderboard
              </CardTitle>
              <Button asChild variant="ghost" size="sm" className="h-6 px-1.5 text-[10px] font-bold text-[#2e5b3e]">
                <Link href="/reports/by-staff">Audit</Link>
              </Button>
            </CardHeader>
            <CardContent className={cn('p-2 space-y-1.5 flex-1 min-h-0 overflow-y-auto', thinScroll)}>
              {staffPerformance.length === 0 ? (
                <p className="text-[11px] text-gray-500 text-center py-6">No staff points yet.</p>
              ) : (
                staffPerformance.slice(0, 8).map((st, idx) => (
                  <div
                    key={st.uid}
                    className="flex items-center justify-between px-2 py-1.5 rounded-lg border border-gray-100 bg-[#fafcfb]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          'h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0',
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
                      <Avatar className="h-6 w-6 border border-gray-200 shrink-0">
                        <AvatarImage src={st.photoURL || undefined} />
                        <AvatarFallback className="text-[9px] font-bold bg-emerald-50 text-[#2e5b3e]">
                          {st.name.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-gray-900 truncate leading-tight">{st.name}</p>
                        <p className="text-[9px] text-gray-500 capitalize leading-tight">{st.role || 'Staff'}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-black text-[#2e5b3e] leading-tight">{st.monthlyPoints} pts</p>
                      <p className="text-[9px] text-gray-400 leading-tight">{st.totalPoints} tot</p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
          ) : (
            <Card className="xl:col-span-3 rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden flex flex-col min-h-0">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2 px-3 space-y-1.5 shrink-0">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5">
                    <ClipboardList className="h-3.5 w-3.5 text-[#2e5b3e]" />
                    My Pending Work
                  </CardTitle>
                  <Badge variant="secondary" className="text-[9px] font-bold px-1.5 py-0">
                    {pendingWorkItems.length}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { key: 'all', label: `All (${pendingWorkItems.length})` },
                      { key: 'ticket', label: `Tickets (${openTickets.length})` },
                      { key: 'amc', label: `AMC (${amcs.length})` },
                      { key: 'ts', label: `TS (${openTs.length})` },
                      { key: 'task', label: `Tasks (${openTasks.length})` },
                      { key: 'visit', label: `Visits (${openSiteVisits.length})` },
                      { key: 'inspect', label: `Inspect (${openInspections.length})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setPendingFilter(tab.key)}
                      className={cn(
                        'px-1.5 py-0.5 rounded text-[9px] font-bold transition-colors',
                        pendingFilter === tab.key
                          ? 'bg-[#2e5b3e] text-white'
                          : 'bg-slate-100 text-gray-600 hover:bg-slate-200'
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="p-2 space-y-1 flex-1 min-h-0 overflow-y-auto">
                {filteredPendingWork.length === 0 ? (
                  <p className="text-[11px] text-gray-500 text-center py-6">No pending items in this category.</p>
                ) : (
                  filteredPendingWork.slice(0, 12).map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border border-gray-100 bg-[#fafcfb] hover:border-emerald-200 hover:bg-emerald-50/30 transition-colors"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[8px] font-extrabold uppercase px-1 py-0 shrink-0',
                            item.kind === 'ticket'
                              ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                              : item.kind === 'amc'
                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                : item.kind === 'ts'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : item.kind === 'task'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : item.kind === 'visit'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-violet-50 text-violet-800 border-violet-200'
                          )}
                        >
                          {item.label}
                        </Badge>
                        <span className="text-[11px] font-bold text-gray-900 truncate">{item.title}</span>
                      </div>
                      <span className="text-[9px] font-semibold text-gray-500 shrink-0">{item.status}</span>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          )}
          {canSeeAmcField && (
            <Card className="xl:col-span-3 rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden flex flex-col min-h-0">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2 px-3 flex flex-row items-center justify-between shrink-0">
              <CardTitle className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5">
                <ClipboardCheck className="h-3.5 w-3.5 text-[#2e5b3e]" />
                7-Day Field Radar
              </CardTitle>
              <Badge variant="secondary" className="text-[9px] font-bold px-1.5 py-0">
                {upcoming7DayItems.length}
              </Badge>
            </CardHeader>
            <CardContent className="p-2.5 flex-1 min-h-0 overflow-y-auto">
              {upcoming7DayItems.length === 0 ? (
                <p className="text-[11px] text-gray-500 text-center py-6">No PPMs, inspections, or visits in next 7 days.</p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {upcoming7DayItems.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="py-1.5 flex items-center justify-between gap-2 hover:bg-slate-50/80 px-1.5 rounded-md transition-colors"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[9px] font-bold px-1.5 py-0 shrink-0',
                            item.type === 'PPM'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : item.type === 'Inspection'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          )}
                        >
                          {item.type}
                        </Badge>
                        <p className="text-[11px] font-bold text-gray-900 truncate">{item.title}</p>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-gray-600 shrink-0">{item.date.slice(5)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          )}

          {/* Recent Broadcast Announcements */}
          {!isClient && (
            <Card className={cn(
              'rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden flex flex-col min-h-0',
              canSeeProjects && canSeeAmcField ? 'xl:col-span-2' : 'xl:col-span-4'
            )}>
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2 px-3 flex flex-row items-center justify-between shrink-0">
              <CardTitle className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5 truncate">
                <Megaphone className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                <span className="truncate">Broadcasts</span>
              </CardTitle>
              <Button asChild variant="ghost" size="sm" className="h-6 px-1.5 text-[10px] font-bold text-[#2e5b3e] shrink-0">
                <Link href="/announcements">{canPublishAnnouncements ? 'Post' : 'All'}</Link>
              </Button>
            </CardHeader>
            <CardContent className="p-2 space-y-1.5 flex-1 min-h-0 overflow-y-auto">
              {announcements.length === 0 ? (
                <div className="text-center py-5 space-y-1.5">
                  <p className="text-[11px] text-gray-500">No announcements.</p>
                  {canPublishAnnouncements && (
                    <Button asChild size="sm" variant="outline" className="h-6 px-2 text-[10px] font-bold rounded-md">
                      <Link href="/announcements">Publish</Link>
                    </Button>
                  )}
                </div>
              ) : (
                announcements.slice(0, 4).map((ann) => (
                  <div key={ann.id} className="p-2 rounded-lg border border-gray-100 bg-[#fafcfb] space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[11px] font-bold text-gray-900 truncate">{ann.title}</p>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[8px] font-extrabold uppercase px-1 py-0 shrink-0',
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
                    <p className="text-[10px] text-gray-600 line-clamp-2 leading-snug">{ann.message}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
          )}
        </div>
      </div>

      {/* 4. DAILY SCHEDULED PROJECTS & ASSIGNED JOBS (Admin & Manager — Compact Bottom Dock) */}
      {isAdminOrManager && (
        <Card className="rounded-xl border border-emerald-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] bg-white overflow-hidden shrink-0">
          <CardHeader className="bg-[#f8fbf9] border-b border-emerald-100/80 py-1.5 px-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <CardTitle className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5">
                <CalendarCheck className="h-3.5 w-3.5 text-[#2e5b3e]" />
                Scheduled Projects &amp; Assigned Jobs
              </CardTitle>
              <Badge variant="secondary" className="text-[9px] font-bold px-1.5 py-0 bg-emerald-50 text-[#2e5b3e] border border-emerald-200/70">
                {scheduledJobsForDay.length} Scheduled
              </Badge>
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { key: 'all', label: `All (${scheduledJobsForDay.length})` },
                    { key: 'project', label: `Projects (${scheduledJobsForDay.filter((j) => j.kind === 'project').length})` },
                    { key: 'ts', label: `TS (${scheduledJobsForDay.filter((j) => j.kind === 'ts').length})` },
                    { key: 'task', label: `Tasks (${scheduledJobsForDay.filter((j) => j.kind === 'task').length})` },
                    { key: 'ppm', label: `PPM (${scheduledJobsForDay.filter((j) => j.kind === 'ppm').length})` },
                    { key: 'visit', label: `Visits (${scheduledJobsForDay.filter((j) => j.kind === 'visit').length})` },
                    { key: 'inspect', label: `Inspect (${scheduledJobsForDay.filter((j) => j.kind === 'inspect').length})` },
                    { key: 'ticket', label: `Tickets (${scheduledJobsForDay.filter((j) => j.kind === 'ticket').length})` },
                  ] as const
                )
                  .filter((tab) => tab.key === 'all' || scheduledJobsForDay.some((j) => j.kind === tab.key))
                  .map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setScheduleJobFilter(tab.key)}
                      className={cn(
                        'px-2 py-0.5 rounded-md text-[9px] font-bold transition-colors',
                        scheduleJobFilter === tab.key
                          ? 'bg-[#2e5b3e] text-white'
                          : 'bg-slate-100 text-gray-600 hover:bg-slate-200'
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                type="date"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value || todayStr)}
                className="h-6 rounded-lg border border-emerald-200 bg-white px-2 text-[10px] font-bold text-gray-800"
              />
              <Button asChild variant="outline" size="sm" className="h-6 px-2 text-[10px] font-bold rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50">
                <Link href={`/schedule/new?date=${scheduleDate}`}>Edit Plan</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className={cn('p-2 max-h-[126px] overflow-y-auto', thinScroll)}>
            {filteredScheduledJobs.length === 0 ? (
              <div className="flex items-center justify-between py-1.5 px-1 text-xs text-gray-500">
                <span>No projects or jobs scheduled for {scheduleDate}.</span>
                <Button asChild size="sm" variant="outline" className="h-6 text-[10px] font-bold rounded-lg">
                  <Link href={`/schedule/new?date=${scheduleDate}`}>Create Day Plan</Link>
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                {filteredScheduledJobs.map((job) => (
                  <Link
                    key={job.id}
                    href={job.href}
                    className="block px-2.5 py-2 rounded-lg border border-slate-200/80 bg-[#fafcfb] hover:border-emerald-300 hover:bg-emerald-50/30 transition-all space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[8px] font-extrabold uppercase px-1.5 py-0 shrink-0',
                            job.kind === 'project'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : job.kind === 'ts'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : job.kind === 'task'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : job.kind === 'ppm'
                                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                    : job.kind === 'visit'
                                      ? 'bg-teal-50 text-teal-800 border-teal-200'
                                      : job.kind === 'inspect'
                                        ? 'bg-violet-50 text-violet-800 border-violet-200'
                                        : 'bg-cyan-50 text-cyan-800 border-cyan-200'
                          )}
                        >
                          {job.badge}
                        </Badge>
                        <p className="text-[11px] font-bold text-gray-900 truncate leading-snug">{job.title}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {job.time && (
                          <span className="text-[9px] font-mono font-bold text-[#2e5b3e] bg-emerald-50 px-1 py-0 rounded">
                            {job.time}
                          </span>
                        )}
                        <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50/80 px-1.5 py-0 rounded-full border border-emerald-200/60">
                          {job.status}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      {job.subtitle ? (
                        <p className="text-[9px] text-gray-500 truncate leading-tight">{job.subtitle}</p>
                      ) : (
                        <span />
                      )}
                      {job.note && (
                        <p className="text-[9px] text-[#2e5b3e] truncate italic max-w-[55%]">Note: {job.note}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {job.staffNames.length > 0 ? (
                        <>
                          {job.staffNames.slice(0, 5).map((name) => (
                            <span
                              key={name}
                              className="inline-flex items-center px-1.5 py-0 rounded bg-white border border-slate-200 text-[9px] font-semibold text-slate-700"
                            >
                              {name}
                            </span>
                          ))}
                          {job.staffNames.length > 5 && (
                            <span className="inline-flex items-center px-1.5 py-0 rounded bg-emerald-50 border border-emerald-200 text-[9px] font-bold text-[#2e5b3e]">
                              +{job.staffNames.length - 5}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-[9px] italic text-amber-700">Unassigned</span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
      {canManageAttendance && (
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
      )}
    </div>
  );
}
