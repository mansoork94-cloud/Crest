'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import type { TimeAttendance, UserProfile } from '@/lib/types';
import type { AttendancePolicy } from '@/lib/attendance-policy';
import type { OvertimeRecord } from '@/app/api/attendance/ot/route';
import { useToast } from '@/hooks/use-toast';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Timer,
  PlusCircle,
  CheckCircle2,
  XCircle,
  Trash2,
  Download,
  Search,
  Sparkles,
  Loader2,
  Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface OtManagementTabProps {
  profile: UserProfile | null;
  isPrivileged: boolean;
  staffUsers: UserProfile[];
  allAttendances: TimeAttendance[];
  publicHolidays: { date: string; name: string; type?: string }[];
  policy: AttendancePolicy;
}

function calcHoursBetween(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff < 0) diff += 24 * 60;
  return Math.round((diff / 60) * 100) / 100;
}

function isSundayDate(dateStr: string): boolean {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3) return false;
  return new Date(parts[0], parts[1] - 1, parts[2]).getDay() === 0;
}

export function OtManagementTab({
  profile,
  isPrivileged,
  staffUsers,
  allAttendances,
  publicHolidays,
  policy,
}: OtManagementTabProps) {
  const { toast } = useToast();
  const [otRecords, setOtRecords] = useState<OvertimeRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [startDate, setStartDate] = useState(() => format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(() => format(endOfMonth(new Date()), 'yyyy-MM-dd'));
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [staffFilter, setStaffFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Modal state
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [formUserId, setFormUserId] = useState<string>(profile?.uid || '');
  const [formDate, setFormDate] = useState<string>(() => format(new Date(), 'yyyy-MM-dd'));
  const [formStartTime, setFormStartTime] = useState<string>(policy.dutyEndTime || '18:00');
  const [formEndTime, setFormEndTime] = useState<string>('20:00');
  const [formHours, setFormHours] = useState<string>('2');
  const [formOtType, setFormOtType] = useState<OvertimeRecord['otType']>('Normal OT');
  const [formProject, setFormProject] = useState<string>('');
  const [formReason, setFormReason] = useState<string>('');

  const fetchOtRecords = useCallback(async () => {
    setIsLoading(true);
    try {
      const qs = new URLSearchParams();
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      const res = await fetch(`/api/attendance/ot?${qs.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setOtRecords(Array.isArray(json.data) ? json.data : []);
      }
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    void fetchOtRecords();
  }, [fetchOtRecords]);

  useEffect(() => {
    const computed = calcHoursBetween(formStartTime, formEndTime);
    if (computed > 0) setFormHours(String(computed));
  }, [formStartTime, formEndTime]);

  const userById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    staffUsers.forEach((u) => map.set(u.uid, u));
    return map;
  }, [staffUsers]);

  const holidayDateSet = useMemo(() => new Set(publicHolidays.map((h) => h.date)), [publicHolidays]);

  const convertedAttendanceIds = useMemo(() => {
    return new Set(otRecords.map((r) => r.attendanceId).filter(Boolean) as string[]);
  }, [otRecords]);

  // Auto-detect extra hours from completed TimeAttendance records in date range
  const autoDetectedOt = useMemo(() => {
    if (!policy.otEnabled) return [];
    const minThresholdHrs = (policy.otMinThresholdMinutes || 0) / 60;
    const rows: {
      attendanceId: string;
      userId: string;
      userName: string;
      date: string;
      checkInTime: string;
      checkOutTime: string;
      workedHours: number;
      extraHours: number;
      otType: OvertimeRecord['otType'];
      multiplier: number;
    }[] = [];

    for (const att of allAttendances) {
      if (!att.checkInTime || !att.checkOutTime || !att.date) continue;
      if (att.date < startDate || att.date > endDate) continue;
      if (!isPrivileged && att.userId !== profile?.uid) continue;
      if (isPrivileged && staffFilter !== 'ALL' && att.userId !== staffFilter) continue;
      if (convertedAttendanceIds.has(att.id)) continue;

      const diffMs = new Date(att.checkOutTime).getTime() - new Date(att.checkInTime).getTime();
      if (diffMs <= 0) continue;
      const workedHours = Math.round((diffMs / 3600000) * 100) / 100;
      const isHolidayOrSunday = isSundayDate(att.date) || holidayDateSet.has(att.date);

      let extraHours = 0;
      let otType: OvertimeRecord['otType'] = 'Normal OT';
      let multiplier = policy.otNormalMultiplier;

      if (isHolidayOrSunday) {
        extraHours = workedHours;
        otType = 'Weekend / Holiday OT';
        multiplier = policy.otHolidayMultiplier;
      } else if (workedHours > policy.standardShiftHours) {
        const excess = Math.round((workedHours - policy.standardShiftHours) * 100) / 100;
        if (excess >= minThresholdHrs) {
          extraHours = excess;
          const outHour = new Date(att.checkOutTime).getHours();
          if (outHour >= 22 || outHour < 5) {
            otType = 'Night OT';
            multiplier = policy.otNightMultiplier;
          }
        }
      }

      if (extraHours > 0) {
        const u = userById.get(att.userId);
        const name =
          u?.displayName ||
          `${u?.firstName || ''} ${u?.lastName || ''}`.trim() ||
          u?.email ||
          'Staff';
        rows.push({
          attendanceId: att.id,
          userId: att.userId,
          userName: name,
          date: att.date,
          checkInTime: att.checkInTime,
          checkOutTime: att.checkOutTime,
          workedHours,
          extraHours,
          otType,
          multiplier,
        });
      }
    }

    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [
    allAttendances,
    startDate,
    endDate,
    isPrivileged,
    profile?.uid,
    staffFilter,
    convertedAttendanceIds,
    policy,
    holidayDateSet,
    userById,
  ]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return otRecords.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (isPrivileged && staffFilter !== 'ALL' && r.userId !== staffFilter) return false;
      if (q) {
        const hay = `${r.userName} ${r.otType} ${r.projectOrSite || ''} ${r.reason}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [otRecords, statusFilter, staffFilter, search, isPrivileged]);

  const kpis = useMemo(() => {
    const approved = filteredRecords.filter((r) => r.status === 'Approved');
    const pending = filteredRecords.filter((r) => r.status === 'Pending');
    const approvedHours = approved.reduce((sum, r) => sum + (Number(r.hours) || 0), 0);
    const weightedHours = approved.reduce(
      (sum, r) => sum + (Number(r.hours) || 0) * (Number(r.multiplier) || 1),
      0
    );
    const detectedHours = autoDetectedOt.reduce((sum, r) => sum + r.extraHours, 0);
    return {
      approvedHours: Math.round(approvedHours * 100) / 100,
      weightedHours: Math.round(weightedHours * 100) / 100,
      pendingCount: pending.length,
      detectedHours: Math.round(detectedHours * 100) / 100,
    };
  }, [filteredRecords, autoDetectedOt]);

  const handleCreateOt = async (e: React.FormEvent) => {
    e.preventDefault();
    const hoursNum = Number(formHours);
    if (!formDate || Number.isNaN(hoursNum) || hoursNum <= 0) {
      toast({ variant: 'destructive', title: 'Invalid OT', description: 'Please enter valid date and OT hours.' });
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/attendance/ot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: isPrivileged ? formUserId || profile?.uid : profile?.uid,
          date: formDate,
          startTime: formStartTime,
          endTime: formEndTime,
          hours: hoursNum,
          otType: formOtType,
          projectOrSite: formProject,
          reason: formReason,
          autoApprove: isPrivileged,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not save OT record.');
      toast({
        title: isPrivileged ? 'Overtime Logged' : 'Overtime Request Submitted',
        description: `${hoursNum}h ${formOtType} recorded for ${formDate}.`,
      });
      setShowAddDialog(false);
      setFormReason('');
      setFormProject('');
      await fetchOtRecords();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Failed to save OT.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConvertDetected = async (item: (typeof autoDetectedOt)[number]) => {
    setBusyId(item.attendanceId);
    try {
      const startStr = format(new Date(item.checkInTime), 'HH:mm');
      const endStr = format(new Date(item.checkOutTime), 'HH:mm');
      const res = await fetch('/api/attendance/ot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: item.userId,
          date: item.date,
          startTime: startStr,
          endTime: endStr,
          hours: item.extraHours,
          otType: item.otType,
          multiplier: item.multiplier,
          source: 'auto-converted',
          attendanceId: item.attendanceId,
          reason: `Auto-detected from shift (${item.workedHours}h worked vs ${policy.standardShiftHours}h standard)`,
          autoApprove: isPrivileged,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to convert OT.');
      toast({
        title: isPrivileged ? 'OT Approved' : 'OT Claim Submitted',
        description: `${item.extraHours}h ${item.otType} recorded for ${item.userName} (${item.date}).`,
      });
      await fetchOtRecords();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleReview = async (id: string, status: 'Approved' | 'Rejected') => {
    setBusyId(id);
    try {
      const res = await fetch('/api/attendance/ot', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not update OT status.');
      toast({ title: `Overtime ${status}` });
      await fetchOtRecords();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/attendance/ot?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not delete OT.');
      toast({ title: 'OT Record Deleted' });
      await fetchOtRecords();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleExportOtCsv = () => {
    const header = [
      'Staff',
      'Date',
      'Start',
      'End',
      'OT Hours',
      'Type',
      'Multiplier',
      'Weighted Hours',
      'Status',
      'Project/Site',
      'Reason',
    ];
    const rows = filteredRecords.map((r) => [
      `"${(r.userName || '').replace(/"/g, '""')}"`,
      r.date,
      r.startTime,
      r.endTime,
      r.hours,
      `"${r.otType}"`,
      `${r.multiplier}x`,
      (r.hours * r.multiplier).toFixed(2),
      r.status,
      `"${(r.projectOrSite || '').replace(/"/g, '""')}"`,
      `"${(r.reason || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CREST-OT-Report-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openAddModal = () => {
    setFormUserId(isPrivileged ? staffUsers[0]?.uid || profile?.uid || '' : profile?.uid || '');
    setFormDate(format(new Date(), 'yyyy-MM-dd'));
    setFormStartTime(policy.dutyEndTime || '18:00');
    setFormEndTime('20:00');
    setFormHours(String(calcHoursBetween(policy.dutyEndTime || '18:00', '20:00') || 2));
    setFormOtType('Normal OT');
    setShowAddDialog(true);
  };

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Approved OT</p>
              <p className="text-xl font-extrabold text-[#2e5b3e] mt-0.5">{kpis.approvedHours}h</p>
            </div>
            <div className="p-2 rounded-xl bg-emerald-50 text-[#52ab76]">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Weighted Payable</p>
              <p className="text-xl font-extrabold text-indigo-700 mt-0.5">{kpis.weightedHours}h</p>
            </div>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <Timer className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Pending Approval</p>
              <p className="text-xl font-extrabold text-amber-600 mt-0.5">{kpis.pendingCount}</p>
            </div>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Auto-Detected Extra</p>
              <p className="text-xl font-extrabold text-teal-700 mt-0.5">{kpis.detectedHours}h</p>
            </div>
            <div className="p-2 rounded-xl bg-teal-50 text-teal-600">
              <Sparkles className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters & Action Bar */}
      <Card className="rounded-xl border border-gray-100 shadow-xs bg-white">
        <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-8 text-xs w-36 rounded-lg"
            />
            <span className="text-xs text-gray-400">to</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-8 text-xs w-36 rounded-lg"
            />
            {isPrivileged && (
              <Select value={staffFilter} onValueChange={setStaffFilter}>
                <SelectTrigger className="h-8 text-xs w-40 rounded-lg">
                  <SelectValue placeholder="All Staff" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Staff</SelectItem>
                  {staffUsers.map((u) => (
                    <SelectItem key={u.uid} value={u.uid}>
                      {u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 text-xs w-32 rounded-lg">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Status</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Approved">Approved</SelectItem>
                <SelectItem value="Rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative w-44">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-gray-400" />
              <Input
                placeholder="Search OT..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-8 text-xs rounded-lg"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleExportOtCsv}
              className="h-8 text-xs font-semibold rounded-lg border-gray-200"
            >
              <Download className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" /> Export OT CSV
            </Button>
            <Button
              type="button"
              onClick={openAddModal}
              className="h-8 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white"
            >
              <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
              {isPrivileged ? 'Log Overtime' : 'Request OT'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Auto-Detected Overtime from Shifts */}
      {autoDetectedOt.length > 0 && (
        <Card className="rounded-xl border border-teal-100 shadow-xs overflow-hidden bg-white">
          <CardHeader className="bg-teal-50/50 border-b border-teal-100/70 py-2.5 px-4 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                Auto-Detected Overtime from Attendance ({autoDetectedOt.length})
              </CardTitle>
              <CardDescription className="text-[11px] text-teal-700/80">
                Shifts exceeding {policy.standardShiftHours}h (min {policy.otMinThresholdMinutes}m threshold) or worked on Sunday / Public Holidays.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-[#f4faf7]">
                <TableRow className="border-none hover:bg-transparent">
                  <TableHead className="text-[10px] font-bold uppercase text-[#2e5b3e] h-8">Staff</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-[#2e5b3e] h-8">Date</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-[#2e5b3e] h-8">Shift</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-[#2e5b3e] h-8">Worked</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-[#2e5b3e] h-8">Detected OT</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-[#2e5b3e] h-8">Category</TableHead>
                  <TableHead className="text-[10px] font-bold uppercase text-[#2e5b3e] h-8 text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {autoDetectedOt.slice(0, 15).map((item) => (
                  <TableRow key={item.attendanceId} className="border-b border-gray-100/80">
                    <TableCell className="py-2 text-xs font-semibold text-gray-900">{item.userName}</TableCell>
                    <TableCell className="py-2 text-xs text-gray-600">{item.date}</TableCell>
                    <TableCell className="py-2 text-xs text-gray-600">
                      {format(new Date(item.checkInTime), 'p')} – {format(new Date(item.checkOutTime), 'p')}
                    </TableCell>
                    <TableCell className="py-2 text-xs font-medium text-gray-700">{item.workedHours}h</TableCell>
                    <TableCell className="py-2 text-xs font-bold text-teal-700">+{item.extraHours}h</TableCell>
                    <TableCell className="py-2">
                      <Badge variant="outline" className="text-[10px] bg-teal-50 text-teal-700 border-teal-200">
                        {item.otType} ({item.multiplier}x)
                      </Badge>
                    </TableCell>
                    <TableCell className="py-2 text-right">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === item.attendanceId}
                        onClick={() => handleConvertDetected(item)}
                        className="h-7 px-2.5 text-[11px] font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white"
                      >
                        {busyId === item.attendanceId ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : isPrivileged ? (
                          'Approve as OT'
                        ) : (
                          'Claim OT'
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* OT Ledger Table */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4">
          <CardTitle className="text-sm font-bold text-gray-900">
            Overtime Ledger &amp; Approvals ({filteredRecords.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Approved overtime entries are ready for payroll calculation.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-gray-400">Loading OT records...</div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-400 italic">
              No overtime records found for the selected period.
            </div>
          ) : (
            <Table>
              <TableHeader className="bg-[#edf6f0]">
                <TableRow className="border-none hover:bg-transparent">
                  <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] h-9">Staff</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] h-9">Date &amp; Time</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] h-9">Hours</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] h-9">Type / Rate</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] h-9">Project / Reason</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] h-9">Status</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] h-9 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRecords.map((rec) => (
                  <TableRow key={rec.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9]">
                    <TableCell className="py-2.5 text-xs font-semibold text-gray-900">{rec.userName}</TableCell>
                    <TableCell className="py-2.5 text-xs text-gray-700">
                      <div className="font-medium">{rec.date}</div>
                      <div className="text-[11px] text-gray-400">
                        {rec.startTime} – {rec.endTime}
                      </div>
                    </TableCell>
                    <TableCell className="py-2.5 text-xs">
                      <div className="font-bold text-gray-900">{rec.hours}h</div>
                      <div className="text-[10px] text-indigo-600 font-semibold">
                        = {(rec.hours * rec.multiplier).toFixed(2)}h eq
                      </div>
                    </TableCell>
                    <TableCell className="py-2.5">
                      <Badge variant="outline" className="text-[10px] font-semibold bg-slate-50">
                        {rec.otType} • {rec.multiplier}x
                      </Badge>
                    </TableCell>
                    <TableCell className="py-2.5 text-xs text-gray-600 max-w-[240px]">
                      {rec.projectOrSite && (
                        <div className="font-semibold text-gray-800 truncate">{rec.projectOrSite}</div>
                      )}
                      <div className="text-[11px] text-gray-500 truncate">{rec.reason}</div>
                    </TableCell>
                    <TableCell className="py-2.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10px] font-bold',
                          rec.status === 'Approved' && 'bg-emerald-50 text-emerald-700 border-emerald-200',
                          rec.status === 'Pending' && 'bg-amber-50 text-amber-700 border-amber-200',
                          rec.status === 'Rejected' && 'bg-rose-50 text-rose-700 border-rose-200'
                        )}
                      >
                        {rec.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {isPrivileged && rec.status === 'Pending' && (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={busyId === rec.id}
                              onClick={() => handleReview(rec.id, 'Approved')}
                              title="Approve OT"
                              className="h-7 w-7 text-emerald-600 hover:bg-emerald-50 rounded-lg"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={busyId === rec.id}
                              onClick={() => handleReview(rec.id, 'Rejected')}
                              title="Reject OT"
                              className="h-7 w-7 text-rose-500 hover:bg-rose-50 rounded-lg"
                            >
                              <XCircle className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                        {(isPrivileged || rec.status === 'Pending') && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={busyId === rec.id}
                            onClick={() => handleDelete(rec.id)}
                            title="Delete OT"
                            className="h-7 w-7 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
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

      {/* Compact Log / Request OT Modal */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-xl rounded-2xl p-0 overflow-hidden border-0 shadow-2xl bg-white [&>button]:text-white [&>button]:bg-white/15 [&>button]:hover:bg-white/25 [&>button]:rounded-full [&>button]:h-7 [&>button]:w-7 [&>button]:top-3 [&>button]:right-4 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100">
          <DialogHeader className="mx-0 mt-0 mb-0 bg-gradient-to-r from-[#1c4b2f] via-[#27603e] to-[#3f8a5b] text-white px-5 py-3 text-left">
            <div className="flex items-center gap-2.5 pr-9">
              <div className="p-1.5 rounded-lg bg-white/15 text-white shrink-0">
                <Timer className="h-4 w-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-bold text-white">
                  {isPrivileged ? 'Log Overtime Entry' : 'Submit Overtime Request'}
                </DialogTitle>
                <DialogDescription className="text-[11px] text-emerald-100/90">
                  {isPrivileged
                    ? 'Record approved overtime hours directly and notify staff.'
                    : 'Submit your extra hours for Admin / Manager approval.'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleCreateOt} className="p-4 space-y-3 bg-white">
            <div className="grid grid-cols-12 gap-2.5">
              {isPrivileged && (
                <div className="col-span-12 sm:col-span-6 space-y-1">
                  <Label className="text-[11px] font-semibold text-gray-700">Staff Member *</Label>
                  <Select value={formUserId} onValueChange={setFormUserId}>
                    <SelectTrigger className="h-8 text-xs rounded-lg">
                      <SelectValue placeholder="Select staff" />
                    </SelectTrigger>
                    <SelectContent>
                      {staffUsers.map((u) => (
                        <SelectItem key={u.uid} value={u.uid}>
                          {u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className={cn('space-y-1', isPrivileged ? 'col-span-6 sm:col-span-6' : 'col-span-6')}>
                <Label className="text-[11px] font-semibold text-gray-700">Date *</Label>
                <Input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="h-8 text-xs rounded-lg"
                  required
                />
              </div>

              <div className="col-span-4 sm:col-span-3 space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Start</Label>
                <Input
                  type="time"
                  value={formStartTime}
                  onChange={(e) => setFormStartTime(e.target.value)}
                  className="h-8 text-xs rounded-lg"
                />
              </div>

              <div className="col-span-4 sm:col-span-3 space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">End</Label>
                <Input
                  type="time"
                  value={formEndTime}
                  onChange={(e) => setFormEndTime(e.target.value)}
                  className="h-8 text-xs rounded-lg"
                />
              </div>

              <div className="col-span-4 sm:col-span-2 space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Hours *</Label>
                <Input
                  type="number"
                  step="0.25"
                  min="0.25"
                  value={formHours}
                  onChange={(e) => setFormHours(e.target.value)}
                  className="h-8 text-xs rounded-lg"
                  required
                />
              </div>

              <div className="col-span-12 sm:col-span-4 space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">OT Category</Label>
                <Select
                  value={formOtType}
                  onValueChange={(v) => setFormOtType(v as OvertimeRecord['otType'])}
                >
                  <SelectTrigger className="h-8 text-xs rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Normal OT">Normal OT ({policy.otNormalMultiplier}x)</SelectItem>
                    <SelectItem value="Night OT">Night OT ({policy.otNightMultiplier}x)</SelectItem>
                    <SelectItem value="Weekend / Holiday OT">
                      Holiday / Sunday ({policy.otHolidayMultiplier}x)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="col-span-12 space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Project / Site (Optional)</Label>
                <Input
                  value={formProject}
                  onChange={(e) => setFormProject(e.target.value)}
                  placeholder="e.g. Redwood Nursery Shams Boutik — CCTV Installation"
                  className="h-8 text-xs rounded-lg"
                />
              </div>

              <div className="col-span-12 space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Reason / Work Summary *</Label>
                <Textarea
                  rows={2}
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  placeholder="Describe the overtime work completed..."
                  className="text-xs rounded-lg resize-none"
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-gray-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAddDialog(false)}
                className="h-8 text-xs font-semibold rounded-lg"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-8 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white"
              >
                {isSubmitting ? 'Saving...' : isPrivileged ? 'Save & Approve OT' : 'Submit OT Request'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
