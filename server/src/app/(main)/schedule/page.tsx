'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, addDays, subDays, startOfWeek, eachDayOfInterval } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import type { Schedule, TimeAttendance } from '@/lib/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  PlusCircle,
  Trash2,
  Printer,
  ArrowUp,
  ArrowDown,
  Search,
  CalendarDays,
  Moon,
  Clock,
  Users,
  FolderKanban,
  ArrowRightLeft,
  BellRing,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  CheckCircle2,
  AlertCircle,
  LayoutGrid,
  List,
  Wrench,
  MapPin,
  ShieldQuestion,
  ClipboardCheck,
  Video,
  LifeBuoy,
  ClipboardList,
  RefreshCw,
  CalendarPlus,
  History,
  CalendarHeart,
  Sun,
  Building,
} from 'lucide-react';
import { LeaveSwapDialog } from '@/components/schedule/leave-swap-dialog';
import { GiveLeaveDialog, LeaveHistoryPanel, type GiveLeavePrefill } from '@/components/schedule/staff-leave-manager';
import {
  AddPublicHolidayDialog,
  HolidayWorkPanel,
  isSundayDate,
  type PublicHolidayItem,
} from '@/components/schedule/holiday-work-panel';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection } from 'firebase/firestore';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn, formatTime12h } from '@/lib/utils';
import { apiDeleteDoc, apiSetDoc } from '@/lib/api-mutations';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';

function safeParseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

const categoryBadgeStyle = (type: string) => {
  const t = type.toLowerCase();
  if (t.includes('project')) return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (t.includes('ppm')) return 'bg-blue-50 text-blue-800 border-blue-200';
  if (t.includes('troubleshoot')) return 'bg-amber-50 text-amber-800 border-amber-200';
  if (t.includes('inspection')) return 'bg-purple-50 text-purple-800 border-purple-200';
  if (t.includes('site visit')) return 'bg-cyan-50 text-cyan-800 border-cyan-200';
  if (t.includes('ticket')) return 'bg-rose-50 text-rose-800 border-rose-200';
  if (t.includes('meeting') || t.includes('appointment')) return 'bg-indigo-50 text-indigo-800 border-indigo-200';
  if (t.includes('office')) return 'bg-teal-50 text-teal-800 border-teal-200';
  return 'bg-slate-50 text-slate-700 border-slate-200';
};

export default function SchedulePage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile } = useAuth();

  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [activeTab, setActiveTab] = useState<'board' | 'week' | 'archive' | 'leaves' | 'holidays'>('board');
  const [boardGroupMode, setBoardGroupMode] = useState<'staff' | 'category'>('staff');
  const [boardSearch, setBoardSearch] = useState('');
  const [showAllStaff, setShowAllStaff] = useState(false);

  const [selectedScheduleIds, setSelectedScheduleIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [showLeaveSwapDialog, setShowLeaveSwapDialog] = useState(false);
  const [showGiveLeaveDialog, setShowGiveLeaveDialog] = useState(false);
  const [giveLeavePrefill, setGiveLeavePrefill] = useState<GiveLeavePrefill | null>(null);
  const [showAddHolidayDialog, setShowAddHolidayDialog] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<PublicHolidayItem | null>(null);
  const [publicHolidays, setPublicHolidays] = useState<PublicHolidayItem[]>([]);
  const [archiveSearch, setArchiveSearch] = useState('');
  const [notifyingDate, setNotifyingDate] = useState<string | null>(null);

  // Duplicate schedule dialog
  const [duplicateSource, setDuplicateSource] = useState<Schedule | null>(null);
  const [duplicateTargetDate, setDuplicateTargetDate] = useState<string>(
    format(addDays(new Date(), 1), 'yyyy-MM-dd')
  );
  const [isDuplicating, setIsDuplicating] = useState(false);

  type SortableKey = 'date' | 'createdBy' | 'createdAt';
  const [sortConfig, setSortConfig] = useState<{
    key: SortableKey;
    direction: 'ascending' | 'descending';
  }>({ key: 'date', direction: 'descending' });

  const schedulesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'schedules');
  }, [firestore]);
  const { data: schedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

  const attendancesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'time-attendances');
  }, [firestore]);
  const { data: attendances } = useCollection<TimeAttendance>(attendancesCollection);

  useEffect(() => {
    fetch('/api/admin/holidays')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.holidays)) setPublicHolidays(data.holidays);
      })
      .catch(() => {});
  }, []);

  const handleHolidaySaved = (savedList: PublicHolidayItem[]) => {
    setPublicHolidays((prev) => {
      const savedDates = new Set(savedList.map((h) => h.date));
      const savedIds = new Set(savedList.map((h) => h.id));
      const filtered = prev.filter((h) => !savedDates.has(h.date) && !savedIds.has(h.id));
      return [...savedList, ...filtered].sort((a, b) => b.date.localeCompare(a.date));
    });
  };

  const handleDeleteHoliday = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/holidays?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to remove holiday');
      setPublicHolidays((prev) => prev.filter((h) => h.id !== id));
      toast({ title: 'Holiday Removed', description: 'The holiday has been deleted.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err?.message || 'Error deleting holiday.' });
    }
  };

  const selectedDateHoliday = useMemo(() => {
    return publicHolidays.find((h) => h.date === selectedDate) || null;
  }, [publicHolidays, selectedDate]);

  const {
    isLoading: isBoardLoading,
    activitiesByMember,
    scheduledVisitsForDate,
    scheduledMeetingsForDate,
    scheduledAppointmentsForDate,
    scheduledSiteVisitsForDate,
    scheduledTasksByProject,
    scheduledTicketsForDate,
    scheduledTroubleshootingsForDate,
    scheduledGeneralTasksForDate,
    scheduledInspectionsForDate,
    scheduledOfficeDuty,
    scheduleForDate,
    allUsers,
    leaveRequests,
    approvedLeaveUids,
  } = useScheduleReportData(selectedDate, showAllStaff, false);

  const activeStaffForLeave = useMemo(() => {
    return (allUsers || [])
      .filter((u) => {
        if (u.role === 'client') return false;
        if (u.status === 'inactive' || u.status === 'disabled') return false;
        if (u.jobType === 'Resigned' || u.jobType === 'Terminated') return false;
        return true;
      })
      .sort((a, b) => (a.displayName || a.email || '').localeCompare(b.displayName || b.email || ''));
  }, [allUsers]);

  const lieuPendingCount = useMemo(() => {
    return (leaveRequests || []).filter((r) => r.status === 'Taken Back (Lieu Pending)').length;
  }, [leaveRequests]);

  const openGiveLeave = (prefill?: GiveLeavePrefill) => {
    setGiveLeavePrefill(prefill || { startDate: selectedDate });
    setShowGiveLeaveDialog(true);
  };

  const canEditSchedules = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager' || profile.role === 'office-staff';
  }, [profile]);

  const handleNotifyAllUsers = async (scheduleDate: string) => {
    if (!scheduleDate) return;
    setNotifyingDate(scheduleDate);
    try {
      const res = await fetch('/api/schedule/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: scheduleDate }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to send notifications.');
      }
      toast({
        title: 'Push Notifications Sent',
        description: `Daily schedule push alert for ${scheduleDate} delivered to ${json.notifiedCount ?? 0} staff member(s).`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Notification Failed',
        description: error?.message || 'Could not notify users.',
      });
    } finally {
      setNotifyingDate(null);
    }
  };

  const handleDuplicateSchedule = async () => {
    if (!duplicateSource || !duplicateTargetDate || !profile) return;
    setIsDuplicating(true);
    try {
      const payload = {
        date: duplicateTargetDate,
        assignments: duplicateSource.assignments || {},
        times: duplicateSource.times || {},
        notes: duplicateSource.notes || {},
        offDayUids: duplicateSource.offDayUids || [],
        dayInLieuUids: duplicateSource.dayInLieuUids || [],
        restDaySwapUids: duplicateSource.restDaySwapUids || [],
        offDayNote: duplicateSource.offDayNote || '',
        createdBy: {
          uid: profile.uid,
          displayName: profile.displayName || profile.email,
          photoURL: profile.photoURL || null,
        },
        createdAt: new Date().toISOString(),
      };
      await apiSetDoc(`schedules/${encodeURIComponent(duplicateTargetDate)}`, payload);
      toast({
        title: 'Schedule Cloned',
        description: `Copied plan from ${duplicateSource.date} to ${duplicateTargetDate}.`,
      });
      setDuplicateSource(null);
      setSelectedDate(duplicateTargetDate);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Clone Failed',
        description: err?.message || 'Could not duplicate schedule.',
      });
    } finally {
      setIsDuplicating(false);
    }
  };

  const handleBatchDelete = async () => {
    if (selectedScheduleIds.length === 0 || !profile) return;
    const schedulesToDelete = sortedSchedules.filter((s) => selectedScheduleIds.includes(s.id));
    const authorizedDeletes: string[] = [];

    schedulesToDelete.forEach((schedule) => {
      const canDelete =
        profile.role === 'admin' ||
        profile.role === 'manager' ||
        schedule.createdBy?.uid === profile.uid;
      if (canDelete) authorizedDeletes.push(schedule.id);
    });

    if (authorizedDeletes.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to delete the selected schedules.',
      });
      setShowBatchDeleteConfirm(false);
      return;
    }

    try {
      await Promise.all(
        authorizedDeletes.map((scheduleId) =>
          apiDeleteDoc(`schedules/${encodeURIComponent(scheduleId)}`)
        )
      );
      toast({
        title: 'Deleted',
        description: `${authorizedDeletes.length} schedule(s) deleted.`,
      });
      setSelectedScheduleIds((ids) => ids.filter((id) => !authorizedDeletes.includes(id)));
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: error?.message || 'Could not delete schedule(s).',
      });
    }
    setShowBatchDeleteConfirm(false);
  };

  // Staff lists for selected date (Project Staff only by default; toggleable to all active staff)
  const activeFieldUsers = useMemo(() => {
    const allStaffRoles = new Set([
      'project staff',
      'admin',
      'administrator',
      'manager',
      'supervisor',
      'office-staff',
      'office staff',
      'sales',
    ]);
    return (allUsers || []).filter((u) => {
      const isStatusActive = String(u.status || '').toLowerCase() === 'active';
      const jobType = String(u.jobType || '').toLowerCase();
      const dutyStatus = String(u.dutyStatus || '').toLowerCase();
      if (!isStatusActive || jobType === 'terminated' || jobType === 'resigned' || dutyStatus === 'on-vacation') return false;
      const role = String(u.role || '').trim().toLowerCase();
      return showAllStaff ? allStaffRoles.has(role) : role === 'project staff';
    });
  }, [allUsers, showAllStaff]);

  const offSet = useMemo(() => new Set(scheduleForDate?.offDayUids || []), [scheduleForDate]);
  const approvedLeaveSet = useMemo(() => new Set(approvedLeaveUids || []), [approvedLeaveUids]);
  const lieuSet = useMemo(() => new Set(scheduleForDate?.dayInLieuUids || []), [scheduleForDate]);
  const swapSet = useMemo(() => new Set(scheduleForDate?.restDaySwapUids || []), [scheduleForDate]);

  const isSelectedDateHoliday = useMemo(
    () => Boolean(selectedDateHoliday || isSundayDate(selectedDate)),
    [selectedDateHoliday, selectedDate]
  );
  const isUnscheduledHoliday = isSelectedDateHoliday && !scheduleForDate;

  const assignedMembers = useMemo(() => {
    // On Sundays / Public Holidays with no saved Day Plan, don't auto-preview open backlog tasks as "On Duty"
    if (isUnscheduledHoliday) return [];
    const q = boardSearch.trim().toLowerCase();
    return (activitiesByMember || [])
      .filter((m) => m.activities.length > 0 && !offSet.has(m.userId) && !approvedLeaveSet.has(m.userId) && !lieuSet.has(m.userId) && !swapSet.has(m.userId))
      .filter((m) => {
        if (!q) return true;
        return (
          m.userName.toLowerCase().includes(q) ||
          m.activities.some((a) => a.title.toLowerCase().includes(q) || a.type.toLowerCase().includes(q))
        );
      });
  }, [isUnscheduledHoliday, activitiesByMember, offSet, approvedLeaveSet, lieuSet, swapSet, boardSearch]);

  const offAndLeaveMembers = useMemo(() => {
    const ids = Array.from(new Set([...offSet, ...approvedLeaveSet, ...lieuSet, ...swapSet]));
    return ids.map((uid) => {
      const u = activeFieldUsers.find((user) => user.uid === uid) || allUsers?.find((user) => user.uid === uid);
      const status = approvedLeaveSet.has(uid)
        ? 'Approved Leave'
        : swapSet.has(uid)
        ? 'Rest Day Swap'
        : lieuSet.has(uid)
        ? 'Day in Lieu'
        : 'Off Day';
      return {
        uid,
        name: u?.displayName || u?.email || 'Unknown Staff',
        photoURL: u?.photoURL || null,
        role: u?.role || '',
        status,
      };
    });
  }, [offSet, approvedLeaveSet, lieuSet, swapSet, activeFieldUsers, allUsers]);

  const unassignedMembers = useMemo(() => {
    const assignedIds = new Set(assignedMembers.map((m) => m.userId));
    return activeFieldUsers.filter(
      (u) => !assignedIds.has(u.uid) && !offSet.has(u.uid) && !approvedLeaveSet.has(u.uid) && !lieuSet.has(u.uid) && !swapSet.has(u.uid)
    );
  }, [activeFieldUsers, assignedMembers, offSet, approvedLeaveSet, lieuSet, swapSet]);

  const categoryGroups = useMemo(() => {
    if (isUnscheduledHoliday) return [];
    const groups: Array<{
      key: string;
      label: string;
      icon: React.ReactNode;
      items: Array<{ title: string; staff: string[]; time?: string; note?: string }>;
    }> = [];

    const projectItems = Object.values(scheduledTasksByProject || {});
    if (projectItems.length > 0) {
      groups.push({
        key: 'projects',
        label: 'Projects & Sites',
        icon: <FolderKanban className="h-4 w-4 text-emerald-700" />,
        items: projectItems.map((p) => ({
          title: `${p.clientName}: ${p.projectName}`,
          staff: p.projectMembers.map((m) => m.displayName),
          time: p.timeAtSite,
          note: p.note,
        })),
      });
    }
    if (scheduledVisitsForDate.length > 0) {
      groups.push({
        key: 'ppm',
        label: 'AMC / PPM Visits',
        icon: <Wrench className="h-4 w-4 text-blue-700" />,
        items: scheduledVisitsForDate.map((v) => ({
          title: `${v.clientName}: ${v.title}`,
          staff: v.members?.map((m) => m.displayName) || [],
          time: v.timeAtSite,
          note: v.note,
        })),
      });
    }
    if (scheduledTroubleshootingsForDate.length > 0) {
      groups.push({
        key: 'troubleshooting',
        label: 'Troubleshooting',
        icon: <ShieldQuestion className="h-4 w-4 text-amber-700" />,
        items: scheduledTroubleshootingsForDate.map((ts) => ({
          title: `${ts.clientName || 'Site'}: ${ts.title}`,
          staff: ts.members?.map((m) => m.displayName) || [],
          time: ts.timeAtSite,
          note: ts.note,
        })),
      });
    }
    if (scheduledSiteVisitsForDate.length > 0) {
      groups.push({
        key: 'siteVisits',
        label: 'Site Visits',
        icon: <MapPin className="h-4 w-4 text-cyan-700" />,
        items: scheduledSiteVisitsForDate.map((sv) => ({
          title: `${sv.clientName || 'Site'}: ${sv.title}`,
          staff: sv.members?.map((m) => m.displayName) || [],
          time: sv.timeAtSite || sv.time,
          note: sv.note,
        })),
      });
    }
    if (scheduledInspectionsForDate.length > 0) {
      groups.push({
        key: 'inspections',
        label: 'Inspections',
        icon: <ClipboardCheck className="h-4 w-4 text-purple-700" />,
        items: scheduledInspectionsForDate.map((ins) => ({
          title: `${ins.siteName || 'Site'}: ${ins.title}`,
          staff: ins.inspectors?.map((i) => i.displayName) || [],
          time: ins.timeAtSite,
          note: ins.note,
        })),
      });
    }
    if (scheduledGeneralTasksForDate.length > 0) {
      groups.push({
        key: 'generalTasks',
        label: 'General Tasks',
        icon: <ClipboardList className="h-4 w-4 text-slate-700" />,
        items: scheduledGeneralTasksForDate.map((gt) => ({
          title: gt.title,
          staff: gt.members?.map((m) => m.displayName) || [],
          time: gt.timeAtSite || gt.timeIn,
          note: gt.note,
        })),
      });
    }
    const meetingsAll = [...scheduledMeetingsForDate, ...(scheduledAppointmentsForDate || [])];
    if (meetingsAll.length > 0) {
      groups.push({
        key: 'meetings',
        label: 'Meetings & Appointments',
        icon: <Video className="h-4 w-4 text-indigo-700" />,
        items: meetingsAll.map((m: any) => ({
          title: `${m.clientName || 'Internal'}: ${m.title}`,
          staff: m.members?.map((mem: any) => mem.displayName) || [],
          time: m.timeAtSite || m.time,
          note: m.note,
        })),
      });
    }
    if (scheduledTicketsForDate.length > 0) {
      groups.push({
        key: 'tickets',
        label: 'Support Tickets',
        icon: <LifeBuoy className="h-4 w-4 text-rose-700" />,
        items: scheduledTicketsForDate.map((t) => ({
          title: `${t.clientName}: ${t.title}`,
          staff: t.assignedTo?.map((a) => a.displayName) || [],
          time: t.timeAtSite,
          note: t.note,
        })),
      });
    }
    if (scheduledOfficeDuty?.members?.length > 0) {
      groups.push({
        key: 'officeDuty',
        label: 'Duty at Office',
        icon: <Building className="h-4 w-4 text-teal-700" />,
        items: [
          {
            title: 'In-Office Duty (Head Office)',
            staff: scheduledOfficeDuty.members.map((m) => m.displayName),
            time: scheduledOfficeDuty.timeAtSite,
            note: scheduledOfficeDuty.note,
          },
        ],
      });
    }

    const q = boardSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (i) =>
            i.title.toLowerCase().includes(q) ||
            i.staff.some((s) => s.toLowerCase().includes(q)) ||
            g.label.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [
    scheduledTasksByProject,
    scheduledVisitsForDate,
    scheduledTroubleshootingsForDate,
    scheduledSiteVisitsForDate,
    scheduledInspectionsForDate,
    scheduledGeneralTasksForDate,
    scheduledMeetingsForDate,
    scheduledAppointmentsForDate,
    scheduledTicketsForDate,
    scheduledOfficeDuty,
    boardSearch,
    isUnscheduledHoliday,
  ]);

  const totalAssignmentsToday = useMemo(
    () => categoryGroups.reduce((acc, g) => acc + g.items.length, 0),
    [categoryGroups]
  );

  // 7-Day Week Strip around selectedDate
  const weekDays = useMemo(() => {
    const base = safeParseDate(selectedDate);
    const start = startOfWeek(base, { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end: addDays(start, 6) }).map((d) => {
      const ds = format(d, 'yyyy-MM-dd');
      const found = schedules?.find((s) => s.date === ds) || null;
      const offCount =
        (found?.offDayUids?.length || 0) +
        (found?.dayInLieuUids?.length || 0) +
        (found?.restDaySwapUids?.length || 0);
      return {
        date: d,
        dateStr: ds,
        isToday: ds === todayStr,
        isSelected: ds === selectedDate,
        schedule: found,
        offCount,
      };
    });
  }, [selectedDate, schedules, todayStr]);

  // Archive table filtering & sorting
  const sortedSchedules = useMemo(() => {
    if (!schedules) return [];
    const lower = archiveSearch.trim().toLowerCase();
    const filtered = lower
      ? schedules.filter(
          (s) =>
            (s.date && s.date.toLowerCase().includes(lower)) ||
            (s.createdBy?.displayName && s.createdBy.displayName.toLowerCase().includes(lower))
        )
      : schedules;

    return [...filtered].sort((a, b) => {
      const aVal = sortConfig.key === 'createdBy' ? a.createdBy?.displayName || '' : a[sortConfig.key] || '';
      const bVal = sortConfig.key === 'createdBy' ? b.createdBy?.displayName || '' : b[sortConfig.key] || '';
      if (aVal < bVal) return sortConfig.direction === 'ascending' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'ascending' ? 1 : -1;
      return 0;
    });
  }, [schedules, archiveSearch, sortConfig]);

  const thisMonthPrefix = useMemo(() => format(new Date(), 'yyyy-MM'), []);
  const thisMonthCount = useMemo(
    () => (schedules || []).filter((s) => s.date?.startsWith(thisMonthPrefix)).length,
    [schedules, thisMonthPrefix]
  );

  const requestSort = (key: SortableKey) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'ascending' ? 'descending' : 'ascending',
    }));
  };

  const numSelected = selectedScheduleIds.length;
  const allSelected = sortedSchedules.length > 0 && numSelected === sortedSchedules.length;
  const isIndeterminate = numSelected > 0 && numSelected < sortedSchedules.length;

  const shiftDate = (days: number) => {
    const next = addDays(safeParseDate(selectedDate), days);
    setSelectedDate(format(next, 'yyyy-MM-dd'));
  };

  if (isSchedulesLoading) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-9 w-56 rounded-xl" />
          <Skeleton className="h-9 w-40 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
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
      <div className="bg-gradient-to-r from-[#1c3d28] via-[#265035] to-[#2e6342] text-white p-5 rounded-2xl shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Daily Schedule &amp; Dispatch</h1>
              <Badge className="bg-white/15 hover:bg-white/20 text-white border-white/20 text-xs font-semibold">
                {schedules?.length || 0} Saved Plans
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-emerald-100/90 mt-1">
              Plan daily field assignments, manage leaves &amp; holidays, and send instant mobile push alerts to staff.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {canEditSchedules && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleNotifyAllUsers(selectedDate)}
                  disabled={notifyingDate === selectedDate}
                  className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold h-9 px-3.5 text-xs rounded-xl shadow-xs"
                >
                  {notifyingDate === selectedDate ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BellRing className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Push Notify ({selectedDate})
                </Button>
                <Button
                  asChild
                  size="sm"
                  className="bg-white text-[#1c3d28] hover:bg-emerald-50 h-9 px-4 text-xs font-bold rounded-xl shadow-xs"
                >
                  <Link href={`/schedule/new?date=${selectedDate}`}>
                    <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                    {scheduleForDate ? 'Edit Day Plan' : 'Create Day Plan'}
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/15">
          {canEditSchedules && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openGiveLeave({ startDate: selectedDate })}
                className="bg-white/10 hover:bg-white/20 text-white border-white/20 h-8 px-3 text-xs font-semibold rounded-lg"
              >
                <CalendarPlus className="mr-1.5 h-3.5 w-3.5" />
                Give Leave
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingHoliday(null);
                  setShowAddHolidayDialog(true);
                }}
                className="bg-white/10 hover:bg-white/20 text-white border-white/20 h-8 px-3 text-xs font-semibold rounded-lg"
              >
                <CalendarHeart className="mr-1.5 h-3.5 w-3.5" />
                Public Holiday
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowLeaveSwapDialog(true)}
                className="bg-white/10 hover:bg-white/20 text-white border-white/20 h-8 px-3 text-xs font-semibold rounded-lg"
              >
                <ArrowRightLeft className="mr-1.5 h-3.5 w-3.5" />
                Leave Swap
              </Button>
            </>
          )}
          <Button
            asChild
            variant="outline"
            size="sm"
            className="bg-white/10 hover:bg-white/20 text-white border-white/20 h-8 px-3 text-xs font-semibold rounded-lg sm:ml-auto"
          >
            <Link href={`/schedule/report?date=${selectedDate}`}>
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              Print Sheet
            </Link>
          </Button>
        </div>
      </div>

      {/* Date Switcher Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-gray-100 rounded-xl p-3 shadow-2xs">
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" onClick={() => shiftDate(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="h-8 w-40 text-xs font-bold rounded-lg"
          />
          <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" onClick={() => shiftDate(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-1 ml-1">
            <Button
              variant={selectedDate === todayStr ? 'default' : 'ghost'}
              size="sm"
              className={cn(
                'h-7 text-xs rounded-lg',
                selectedDate === todayStr && 'bg-[#2e5b3e] hover:bg-[#244931]'
              )}
              onClick={() => setSelectedDate(todayStr)}
            >
              Today
            </Button>
            <Button
              variant={selectedDate === format(addDays(new Date(), 1), 'yyyy-MM-dd') ? 'default' : 'ghost'}
              size="sm"
              className={cn(
                'h-7 text-xs rounded-lg',
                selectedDate === format(addDays(new Date(), 1), 'yyyy-MM-dd') &&
                  'bg-[#2e5b3e] hover:bg-[#244931]'
              )}
              onClick={() => setSelectedDate(format(addDays(new Date(), 1), 'yyyy-MM-dd'))}
            >
              Tomorrow
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs flex-wrap">
          <span className="font-semibold text-gray-700">
            {format(safeParseDate(selectedDate), 'EEEE, dd MMM yyyy')}
          </span>
          {selectedDateHoliday ? (
            <Badge className="bg-purple-50 text-purple-800 border border-purple-200 font-semibold">
              <CalendarHeart className="h-3 w-3 mr-1" /> {selectedDateHoliday.type}: {selectedDateHoliday.name}
            </Badge>
          ) : isSundayDate(selectedDate) ? (
            <Badge className="bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">
              <Sun className="h-3 w-3 mr-1" /> Sunday (Normal Holiday)
            </Badge>
          ) : null}
          {scheduleForDate ? (
            <Badge className="bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
              <CheckCircle2 className="h-3 w-3 mr-1" /> Saved Plan
            </Badge>
          ) : (
            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 font-semibold">
              <AlertCircle className="h-3 w-3 mr-1" /> Auto-Preview (Not Saved)
            </Badge>
          )}
        </div>
      </div>

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Assigned Staff</p>
              <p className="text-2xl font-bold text-gray-900 mt-0.5">
                {assignedMembers.length}
                <span className="text-xs font-medium text-gray-400 ml-1">/ {activeFieldUsers.length}</span>
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#2e5b3e]">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active Jobs</p>
              <p className="text-2xl font-bold text-[#2e5b3e] mt-0.5">{totalAssignmentsToday}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <FolderKanban className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Off / Leave / Swap</p>
              <p className="text-2xl font-bold text-amber-700 mt-0.5">{offAndLeaveMembers.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <Moon className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">This Month Plans</p>
              <p className="text-2xl font-bold text-indigo-700 mt-0.5">{thisMonthCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <CalendarDays className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Workspace Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="space-y-4">
        <div className="space-y-3">
          {/* Navigation Tabs Row */}
          <div className="overflow-x-auto pb-0.5">
            <TabsList className="bg-white border border-gray-200 p-1 rounded-xl h-auto inline-flex min-w-max gap-1 shadow-2xs">
              <TabsTrigger value="board" className="rounded-lg text-xs font-bold px-3.5 py-2 data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white">
                <LayoutGrid className="h-3.5 w-3.5 mr-1.5" />
                Live Dispatch Board
              </TabsTrigger>
              <TabsTrigger value="archive" className="rounded-lg text-xs font-bold px-3.5 py-2 data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white">
                <List className="h-3.5 w-3.5 mr-1.5" />
                Saved Archive ({schedules?.length || 0})
              </TabsTrigger>
              <TabsTrigger value="leaves" className="rounded-lg text-xs font-bold px-3.5 py-2 data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white gap-1.5">
                <History className="h-3.5 w-3.5" />
                Leave &amp; Lieu
                {lieuPendingCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-amber-400 text-slate-950">
                    {lieuPendingCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="holidays" className="rounded-lg text-xs font-bold px-3.5 py-2 data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white gap-1.5">
                <CalendarHeart className="h-3.5 w-3.5" />
                Holidays &amp; Work
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Dedicated Board Filter & View Toolbar */}
          {activeTab === 'board' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white border border-gray-100 rounded-xl px-3.5 py-2.5 shadow-2xs">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                <Input
                  placeholder="Filter staff or job..."
                  value={boardSearch}
                  onChange={(e) => setBoardSearch(e.target.value)}
                  className="pl-9 h-9 text-xs bg-slate-50/60 border-gray-200 rounded-lg focus-visible:bg-white"
                />
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant={showAllStaff ? 'default' : 'outline'}
                  onClick={() => setShowAllStaff((prev) => !prev)}
                  className={cn(
                    'h-9 text-xs font-bold rounded-lg px-3',
                    showAllStaff
                      ? 'bg-[#2e5b3e] hover:bg-[#244931] text-white'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-emerald-50 hover:text-[#2e5b3e]'
                  )}
                >
                  <Users className="h-3.5 w-3.5 mr-1.5" />
                  {showAllStaff ? 'Showing All Staff' : 'Show All Staff'}
                </Button>

                <div className="flex items-center rounded-lg border border-gray-200 bg-slate-50/70 p-0.5 h-9">
                  <Button
                    size="sm"
                    variant={boardGroupMode === 'staff' ? 'default' : 'ghost'}
                    onClick={() => setBoardGroupMode('staff')}
                    className={cn(
                      'h-8 text-xs font-semibold px-3 rounded-md',
                      boardGroupMode === 'staff' && 'bg-[#2e5b3e] hover:bg-[#244931] text-white'
                    )}
                  >
                    By Staff
                  </Button>
                  <Button
                    size="sm"
                    variant={boardGroupMode === 'category' ? 'default' : 'ghost'}
                    onClick={() => setBoardGroupMode('category')}
                    className={cn(
                      'h-8 text-xs font-semibold px-3 rounded-md',
                      boardGroupMode === 'category' && 'bg-[#2e5b3e] hover:bg-[#244931] text-white'
                    )}
                  >
                    By Category
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* TAB 1: LIVE DISPATCH BOARD */}
        <TabsContent value="board" className="space-y-4">
          {isBoardLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Skeleton key={i} className="h-36 rounded-xl" />
              ))}
            </div>
          ) : boardGroupMode === 'staff' ? (
            <div className="space-y-4">
              {assignedMembers.length === 0 ? (
                isUnscheduledHoliday ? (
                  <Card className="rounded-xl border border-purple-200 bg-purple-50/40">
                    <CardContent className="py-12 text-center space-y-2.5">
                      {selectedDateHoliday ? (
                        <CalendarHeart className="h-10 w-10 text-purple-500 mx-auto" />
                      ) : (
                        <Sun className="h-10 w-10 text-amber-500 mx-auto" />
                      )}
                      <p className="text-base font-bold text-purple-950">
                        {selectedDateHoliday
                          ? `${selectedDateHoliday.type}: ${selectedDateHoliday.name}`
                          : 'Sunday — Normal Weekly Holiday'}
                      </p>
                      <p className="text-xs text-gray-600 max-w-md mx-auto">
                        All staff are off for this holiday. No holiday duty plan has been created for{' '}
                        <strong>{selectedDate}</strong>.
                      </p>
                      {canEditSchedules && (
                        <Button asChild size="sm" className="mt-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs">
                          <Link href={`/schedule/new?date=${selectedDate}`}>
                            <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Assign Holiday Duty
                          </Link>
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                ) : (
                  <Card className="rounded-xl border-dashed border-2 border-gray-200 bg-white">
                    <CardContent className="py-12 text-center space-y-2">
                      <CalendarDays className="h-10 w-10 text-gray-300 mx-auto" />
                      <p className="text-sm font-bold text-gray-700">No staff assignments for {selectedDate}</p>
                      <p className="text-xs text-gray-500">
                        Create or edit the daily schedule to assign teams to projects, PPM visits, or tasks.
                      </p>
                      {canEditSchedules && (
                        <Button asChild size="sm" className="mt-2 bg-[#2e5b3e] hover:bg-[#244931] rounded-lg text-xs">
                          <Link href={`/schedule/new?date=${selectedDate}`}>
                            <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Plan {selectedDate}
                          </Link>
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                )
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {assignedMembers.map((member) => (
                    <Card
                      key={member.userId}
                      className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white"
                    >
                      <CardHeader className="p-3.5 pb-2 border-b border-gray-50 flex flex-row items-center justify-between space-y-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="h-8 w-8 border border-emerald-100">
                            <AvatarImage src={member.photoURL || undefined} />
                            <AvatarFallback className="bg-emerald-50 text-[#2e5b3e] text-xs font-bold">
                              {member.userName.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-gray-900 truncate">{member.userName}</p>
                            <p className="text-[11px] text-gray-500">
                              {member.activities.length} assignment{member.activities.length > 1 ? 's' : ''}
                            </p>
                          </div>
                        </div>
                        <Badge
                          className={cn(
                            'text-[10px]',
                            isSelectedDateHoliday
                              ? 'bg-purple-50 text-purple-800 border-purple-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          )}
                        >
                          {isSelectedDateHoliday ? 'Holiday Duty' : 'On Duty'}
                        </Badge>
                      </CardHeader>
                      <CardContent className="p-3.5 space-y-2">
                        {member.activities.map((act, idx) => (
                          <div
                            key={`${member.userId}-${idx}`}
                            className="p-2 rounded-lg bg-slate-50/80 border border-slate-100 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Badge
                                variant="outline"
                                className={cn('text-[10px] font-bold px-1.5 py-0', categoryBadgeStyle(act.type))}
                              >
                                {act.type}
                              </Badge>
                              {act.timeAtSite && (
                                <span className="text-[10px] font-semibold text-gray-500 flex items-center gap-1">
                                  <Clock className="h-2.5 w-2.5" />
                                  {formatTime12h(act.timeAtSite)}
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-gray-800 leading-snug">{act.title}</p>
                            {act.note && (
                              <p className="text-[11px] text-gray-500 italic line-clamp-2">{act.note}</p>
                            )}
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {/* Off-Day & Unassigned Staff Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <Card className="rounded-xl border border-amber-100 bg-amber-50/30">
                  <CardHeader className="p-3.5 pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                      <Moon className="h-3.5 w-3.5" /> Off-Day / Lieu / Rest Swap ({offAndLeaveMembers.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3.5 pt-1">
                    {offAndLeaveMembers.length === 0 ? (
                      <p className="text-xs text-gray-500">No staff marked off for {selectedDate}.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {offAndLeaveMembers.map((m) => (
                          <div
                            key={m.uid}
                            className="flex items-center gap-1.5 bg-white border border-amber-200 rounded-full pl-1 pr-2.5 py-1 text-xs"
                          >
                            <Avatar className="h-5 w-5">
                              <AvatarImage src={m.photoURL || undefined} />
                              <AvatarFallback className="text-[9px] bg-amber-100 text-amber-900">
                                {m.name.slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span className="font-semibold text-gray-800">{m.name}</span>
                            <Badge variant="outline" className="text-[9px] py-0 px-1.5 border-amber-300 text-amber-800">
                              {m.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                    {scheduleForDate?.offDayNote && (
                      <p className="text-xs text-amber-900/80 mt-2 bg-amber-100/60 p-2 rounded-lg">
                        Note: {scheduleForDate.offDayNote}
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card className="rounded-xl border border-gray-100 bg-white">
                  <CardHeader className="p-3.5 pb-2">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-gray-600 flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" /> Available / Unassigned Staff ({unassignedMembers.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3.5 pt-1">
                    {unassignedMembers.length === 0 ? (
                      <p className="text-xs text-emerald-700 font-medium">
                        All active staff are scheduled or marked off!
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {unassignedMembers.map((u) => (
                          <Badge
                            key={u.uid}
                            variant="outline"
                            className="bg-slate-50 text-slate-700 border-slate-200 text-xs font-medium py-1"
                          >
                            {u.displayName || u.email}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : (
            /* BY CATEGORY VIEW */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {categoryGroups.length === 0 ? (
                <Card className="md:col-span-2 rounded-xl border-dashed border-2 border-gray-200 bg-white">
                  <CardContent className="py-10 text-center text-xs text-gray-500">
                    No jobs scheduled under any category for {selectedDate}.
                  </CardContent>
                </Card>
              ) : (
                categoryGroups.map((group) => (
                  <Card key={group.key} className="rounded-xl border border-gray-100 shadow-2xs bg-white">
                    <CardHeader className="p-3.5 pb-2 border-b border-gray-50 flex flex-row items-center justify-between space-y-0">
                      <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                        {group.icon}
                        {group.label}
                      </CardTitle>
                      <Badge variant="secondary" className="text-xs">
                        {group.items.length}
                      </Badge>
                    </CardHeader>
                    <CardContent className="p-3.5 space-y-2.5">
                      {group.items.map((item, idx) => (
                        <div key={idx} className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-100 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-gray-900">{item.title}</p>
                            {item.time && (
                              <Badge variant="outline" className="text-[10px] shrink-0">
                                {formatTime12h(item.time)}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {item.staff.length > 0 ? (
                              item.staff.map((name, i) => (
                                <Badge
                                  key={i}
                                  className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold"
                                >
                                  {name}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-[11px] text-amber-700 italic">No staff assigned</span>
                            )}
                          </div>
                          {item.note && <p className="text-[11px] text-gray-500 italic">{item.note}</p>}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: 7-DAY PLANNER STRIP */}
        <TabsContent value="week" className="space-y-4">
          <div className="flex items-center justify-between bg-white border border-gray-100 p-3 rounded-xl">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => shiftDate(-7)}>
              <ChevronLeft className="h-3.5 w-3.5 mr-1" /> Previous Week
            </Button>
            <span className="text-xs font-bold text-gray-700">
              {format(weekDays[0].date, 'dd MMM')} — {format(weekDays[6].date, 'dd MMM yyyy')}
            </span>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => shiftDate(7)}>
              Next Week <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
            {weekDays.map((day) => (
              <Card
                key={day.dateStr}
                className={cn(
                  'rounded-xl border transition-all cursor-pointer bg-white',
                  day.isSelected
                    ? 'border-[#2e5b3e] ring-2 ring-emerald-200'
                    : day.schedule
                    ? 'border-emerald-200/80 hover:border-emerald-400'
                    : 'border-gray-100 hover:border-gray-300'
                )}
                onClick={() => {
                  setSelectedDate(day.dateStr);
                  setActiveTab('board');
                }}
              >
                <CardContent className="p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-bold uppercase text-gray-400">
                        {format(day.date, 'EEE')}
                      </p>
                      <p className="text-lg font-extrabold text-gray-900">{format(day.date, 'dd')}</p>
                    </div>
                    {day.isToday && (
                      <Badge className="bg-[#2e5b3e] text-white text-[9px] px-1.5">TODAY</Badge>
                    )}
                  </div>

                  {day.schedule ? (
                    <div className="space-y-1.5">
                      <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200 text-[10px] w-full justify-center">
                        <CheckCircle2 className="h-3 w-3 mr-1" /> Planned
                      </Badge>
                      {day.offCount > 0 && (
                        <p className="text-[11px] text-amber-700 font-medium text-center">
                          {day.offCount} off / swap
                        </p>
                      )}
                    </div>
                  ) : (
                    <Badge variant="outline" className="text-gray-400 border-dashed text-[10px] w-full justify-center">
                      Not Planned
                    </Badge>
                  )}

                  {canEditSchedules && (
                    <div className="flex gap-1 pt-1" onClick={(e) => e.stopPropagation()}>
                      <Button asChild size="sm" variant="outline" className="h-7 text-[10px] flex-1 px-1.5">
                        <Link href={`/schedule/new?date=${day.dateStr}`}>
                          <Edit3 className="h-3 w-3 mr-1" /> {day.schedule ? 'Edit' : 'Plan'}
                        </Link>
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-amber-600 hover:bg-amber-50"
                        title="Send Push Notification"
                        onClick={() => handleNotifyAllUsers(day.dateStr)}
                        disabled={notifyingDate === day.dateStr}
                      >
                        {notifyingDate === day.dateStr ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <BellRing className="h-3 w-3" />
                        )}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* TAB 3: SAVED ARCHIVE */}
        <TabsContent value="archive" className="space-y-3">
          {canEditSchedules && numSelected > 0 && (
            <div className="flex items-center justify-between bg-emerald-50/80 p-3 rounded-xl border border-emerald-200">
              <span className="text-xs font-bold text-[#2e5b3e] pl-2">
                {numSelected} schedule{numSelected > 1 ? 's' : ''} selected
              </span>
              <Button
                variant="destructive"
                size="sm"
                className="rounded-lg text-xs font-bold h-8"
                onClick={() => setShowBatchDeleteConfirm(true)}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Delete Selected
              </Button>
            </div>
          )}

          <Card className="rounded-xl border border-gray-100 shadow-xs overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">Saved Daily Schedules</CardTitle>
                  <CardDescription className="text-xs text-gray-500">
                    Edit, clone to another date, print sheets, or send push alerts to staff.
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    placeholder="Search date or planner..."
                    value={archiveSearch}
                    onChange={(e) => setArchiveSearch(e.target.value)}
                    className="pl-8 h-9 text-xs bg-white rounded-lg"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50/60">
                    {canEditSchedules && (
                      <TableHead className="w-10 px-4">
                        <Checkbox
                          checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                          onCheckedChange={(checked) =>
                            setSelectedScheduleIds(checked === true ? sortedSchedules.map((s) => s.id) : [])
                          }
                        />
                      </TableHead>
                    )}
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => requestSort('date')}
                        className="flex items-center font-bold text-xs text-gray-700"
                      >
                        Schedule Date
                        {sortConfig.key === 'date' &&
                          (sortConfig.direction === 'ascending' ? (
                            <ArrowUp className="ml-1 h-3 w-3" />
                          ) : (
                            <ArrowDown className="ml-1 h-3 w-3" />
                          ))}
                      </button>
                    </TableHead>
                    <TableHead className="text-xs font-bold text-gray-700">Off / Swaps</TableHead>
                    <TableHead className="text-xs font-bold text-gray-700">Planned By</TableHead>
                    <TableHead className="text-right text-xs font-bold text-gray-700 pr-5">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedSchedules.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={canEditSchedules ? 5 : 4} className="text-center py-10 text-xs text-gray-500">
                        No saved schedules found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    sortedSchedules.map((s) => {
                      const offTotal =
                        (s.offDayUids?.length || 0) +
                        (s.dayInLieuUids?.length || 0) +
                        (s.restDaySwapUids?.length || 0);
                      return (
                        <TableRow key={s.id} className="hover:bg-emerald-50/20">
                          {canEditSchedules && (
                            <TableCell className="px-4">
                              <Checkbox
                                checked={selectedScheduleIds.includes(s.id)}
                                onCheckedChange={(checked) =>
                                  setSelectedScheduleIds((prev) =>
                                    checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                                  )
                                }
                              />
                            </TableCell>
                          )}
                          <TableCell>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDate(s.date);
                                setActiveTab('board');
                              }}
                              className="text-left group"
                            >
                              <div className="flex items-center text-sm font-bold text-gray-900 group-hover:text-[#2e5b3e]">
                                <span>{s.date}</span>
                                {s.date === todayStr && (
                                  <Badge className="ml-2 bg-emerald-100 text-emerald-800 text-[9px]">Today</Badge>
                                )}
                              </div>
                              <p className="text-[11px] text-gray-500">
                                {format(safeParseDate(s.date), 'EEEE, MMM dd, yyyy')}
                              </p>
                            </button>
                          </TableCell>
                          <TableCell>
                            {offTotal > 0 ? (
                              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-xs">
                                {offTotal} staff off
                              </Badge>
                            ) : (
                              <span className="text-xs text-gray-400">None</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Avatar className="h-6 w-6">
                                <AvatarImage src={s.createdBy?.photoURL || undefined} />
                                <AvatarFallback className="text-[10px] bg-emerald-50 text-[#2e5b3e]">
                                  {(s.createdBy?.displayName || 'U').slice(0, 2).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <span className="text-xs font-medium text-gray-700">
                                {s.createdBy?.displayName || 'Admin'}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right pr-5">
                            <div className="flex items-center justify-end gap-1.5">
                              {canEditSchedules && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7.5 text-xs border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100"
                                    disabled={notifyingDate === s.date}
                                    onClick={() => handleNotifyAllUsers(s.date)}
                                  >
                                    {notifyingDate === s.date ? (
                                      <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                    ) : (
                                      <BellRing className="h-3 w-3 mr-1" />
                                    )}
                                    Notify
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7.5 text-xs"
                                    onClick={() => {
                                      setDuplicateSource(s);
                                      setDuplicateTargetDate(
                                        format(addDays(safeParseDate(s.date), 1), 'yyyy-MM-dd')
                                      );
                                    }}
                                  >
                                    <Copy className="h-3 w-3 mr-1" /> Clone
                                  </Button>
                                  <Button asChild size="sm" variant="outline" className="h-7.5 text-xs">
                                    <Link href={`/schedule/new?date=${s.date}`}>
                                      <Edit3 className="h-3 w-3 mr-1" /> Edit
                                    </Link>
                                  </Button>
                                </>
                              )}
                              <Button asChild size="sm" variant="ghost" className="h-7.5 text-xs">
                                <Link href={`/schedule/report?date=${s.date}`}>
                                  <Printer className="h-3 w-3 mr-1" /> Print
                                </Link>
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leaves" className="mt-0">
          <LeaveHistoryPanel
            leaveRequests={leaveRequests || []}
            staffUsers={activeStaffForLeave}
            holidays={publicHolidays}
            schedules={schedules || []}
            attendances={attendances || []}
            selectedDate={selectedDate}
            canEdit={canEditSchedules}
            onOpenGiveLeave={openGiveLeave}
          />
        </TabsContent>

        <TabsContent value="holidays" className="mt-0">
          <HolidayWorkPanel
            holidays={publicHolidays}
            schedules={schedules || []}
            attendances={attendances || []}
            leaveRequests={leaveRequests || []}
            allUsers={allUsers || []}
            canEdit={canEditSchedules}
            onOpenAddHoliday={() => {
              setEditingHoliday(null);
              setShowAddHolidayDialog(true);
            }}
            onEditHoliday={(h) => {
              setEditingHoliday(h);
              setShowAddHolidayDialog(true);
            }}
            onDeleteHoliday={handleDeleteHoliday}
            onOpenGiveLeave={openGiveLeave}
          />
        </TabsContent>
      </Tabs>

      {/* Add / Edit Public Holiday Dialog */}
      <AddPublicHolidayDialog
        open={showAddHolidayDialog}
        onOpenChange={(open) => {
          setShowAddHolidayDialog(open);
          if (!open) setEditingHoliday(null);
        }}
        defaultDate={selectedDate}
        editingHoliday={editingHoliday}
        onSaved={handleHolidaySaved}
      />

      {/* Give Leave Dialog */}
      <GiveLeaveDialog
        open={showGiveLeaveDialog}
        onOpenChange={(open) => {
          setShowGiveLeaveDialog(open);
          if (!open) setGiveLeavePrefill(null);
        }}
        defaultDate={selectedDate}
        staffUsers={activeStaffForLeave}
        leaveRequests={leaveRequests || []}
        holidays={publicHolidays}
        schedules={schedules || []}
        attendances={attendances || []}
        prefill={giveLeavePrefill}
      />

      {/* Leave Swap Dialog */}
      <LeaveSwapDialog open={showLeaveSwapDialog} onOpenChange={setShowLeaveSwapDialog} />

      {/* Clone Schedule Dialog */}
      <Dialog open={!!duplicateSource} onOpenChange={(o) => !o && setDuplicateSource(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Clone Schedule Plan</DialogTitle>
            <DialogDescription>
              Copy all staff assignments, timings, and notes from <strong>{duplicateSource?.date}</strong> to a new date.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="clone-date">Target Date</Label>
            <Input
              id="clone-date"
              type="date"
              value={duplicateTargetDate}
              onChange={(e) => setDuplicateTargetDate(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDuplicateSource(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleDuplicateSchedule}
              disabled={isDuplicating || !duplicateTargetDate}
              className="bg-[#2e5b3e] hover:bg-[#244931]"
            >
              {isDuplicating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Clone Schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Delete Confirmation */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {numSelected} Schedule(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the selected daily schedules. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBatchDelete}
              className={buttonVariants({ variant: 'destructive' })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
