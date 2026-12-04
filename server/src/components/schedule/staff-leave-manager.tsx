'use client';

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import {
  CalendarPlus,
  History,
  Undo2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Trash2,
  Search,
  CalendarDays,
  Loader2,
  ArrowRight,
  UserCheck,
  XCircle,
  ChevronsUpDown,
  Check,
  Sun,
  CalendarHeart,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import { useAuth } from '@/firebase';
import { apiAddDoc, apiUpdateDoc, apiDeleteDoc } from '@/lib/api-mutations';
import type { LeaveRequest, Schedule, TimeAttendance, UserProfile } from '@/lib/types';
import { isSundayDate, type PublicHolidayItem } from '@/components/schedule/holiday-work-panel';
import { cn } from '@/lib/utils';

const LEAVE_TYPES = [
  { value: 'Leave', label: 'Regular Leave / Off-Day' },
  { value: 'Day in Lieu', label: 'Day in Lieu (Comp-Off)' },
  { value: 'Advance Leave', label: 'Advance Leave' },
  { value: 'Annual Leave', label: 'Annual Leave' },
  { value: 'Sick Leave', label: 'Sick Leave' },
  { value: 'Emergency Leave', label: 'Emergency Leave' },
];

function formatShortDate(d?: string | null): string {
  if (!d) return '—';
  const parts = d.split('-').map(Number);
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    try {
      return format(new Date(parts[0], parts[1] - 1, parts[2]), 'dd MMM yyyy');
    } catch {
      return d;
    }
  }
  return d;
}

export interface GiveLeavePrefill {
  userId?: string;
  requestType?: string;
  startDate?: string;
  workedOnDate?: string;
  reason?: string;
  fulfillingLeaveId?: string;
}

function isUserAssignedInSchedule(schedule: Schedule, uid: string): boolean {
  const offSet = new Set<string>([
    ...((schedule.offDayUids || []) as string[]),
    ...((schedule.dayInLieuUids || []) as string[]),
  ]);
  if (offSet.has(uid)) return false;
  const rawAssignments: any = (schedule as any)?.assignments;
  let parsed: any = rawAssignments;
  if (typeof rawAssignments === 'string') {
    try {
      parsed = JSON.parse(rawAssignments);
    } catch {
      parsed = null;
    }
  }
  if (!parsed || typeof parsed !== 'object') return false;
  for (const catMap of Object.values(parsed)) {
    if (!catMap || typeof catMap !== 'object') continue;
    for (const arr of Object.values(catMap as Record<string, any>)) {
      if (Array.isArray(arr) && arr.includes(uid)) return true;
    }
  }
  return false;
}

interface GiveLeaveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate: string;
  staffUsers: UserProfile[];
  leaveRequests?: LeaveRequest[];
  holidays?: PublicHolidayItem[];
  schedules?: Schedule[];
  attendances?: TimeAttendance[];
  prefill?: GiveLeavePrefill | null;
}

export function GiveLeaveDialog({
  open,
  onOpenChange,
  defaultDate,
  staffUsers,
  leaveRequests = [],
  holidays = [],
  schedules = [],
  attendances = [],
  prefill,
}: GiveLeaveDialogProps) {
  const { profile, user } = useAuth();
  const { toast } = useToast();

  const [userId, setUserId] = useState('');
  const [staffPopoverOpen, setStaffPopoverOpen] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [requestType, setRequestType] = useState('Leave');
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);
  const [workedOnDate, setWorkedOnDate] = useState('');
  const [reason, setReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUserId(prefill?.userId || '');
    setStaffPopoverOpen(false);
    setStaffSearch('');
    setHistorySearch('');
    setRequestType(prefill?.requestType || 'Leave');
    setStartDate(prefill?.startDate || defaultDate);
    setEndDate(prefill?.startDate || defaultDate);
    setWorkedOnDate(prefill?.workedOnDate || '');
    setReason(prefill?.reason || '');
  }, [open, prefill, defaultDate]);

  const filteredStaffForPicker = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return staffUsers;
    return staffUsers.filter((u) => {
      const name = (u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || '').toLowerCase();
      const email = String(u.email || '').toLowerCase();
      const role = String(u.role || '').toLowerCase();
      return name.includes(q) || email.includes(q) || role.includes(q);
    });
  }, [staffUsers, staffSearch]);

  const selectedStaffObj = useMemo(
    () => staffUsers.find((u) => (u.uid || (u as any).id) === userId) || null,
    [staffUsers, userId]
  );

  // Previous leaves for the selected staff member
  const staffPreviousLeaves = useMemo(() => {
    if (!userId) return [];
    const q = historySearch.trim().toLowerCase();
    return (leaveRequests || [])
      .filter((r) => {
        if (r.userId !== userId) return false;
        const rt = String(r.requestType || 'Leave').toLowerCase();
        if (!rt.includes('leave') && !rt.includes('lieu') && !rt.includes('off') && !rt.includes('swap')) return false;
        if (!q) return true;
        return (
          String(r.requestType || '').toLowerCase().includes(q) ||
          String(r.startDate || '').includes(q) ||
          String(r.status || '').toLowerCase().includes(q) ||
          String(r.reason || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));
  }, [userId, leaveRequests, historySearch]);

  // Holiday / Sunday work history for the selected staff member
  const staffHolidayWork = useMemo(() => {
    if (!userId) return [];
    const holidayByDate = new Map<string, PublicHolidayItem>();
    holidays.forEach((h) => holidayByDate.set(h.date, h));

    const lieuMap = new Map<string, LeaveRequest>();
    (leaveRequests || []).forEach((r) => {
      if (r.userId === userId && r.status === 'Approved' && r.swapWithDate) {
        lieuMap.set(r.swapWithDate, r);
      }
    });

    const workedMap = new Map<
      string,
      {
        date: string;
        holidayName: string;
        holidayType: 'Public Holiday' | 'Normal Holiday';
        source: string;
        lieuRecord: LeaveRequest | null;
      }
    >();

    const addEntry = (date: string, source: 'Scheduled' | 'Checked In') => {
      const h = holidayByDate.get(date);
      const sunday = isSundayDate(date);
      if (!h && !sunday) return;
      const existing = workedMap.get(date);
      if (existing) {
        if (!existing.source.includes(source)) existing.source = 'Scheduled + Checked In';
        return;
      }
      workedMap.set(date, {
        date,
        holidayName: h ? h.name : 'Sunday (Weekly Holiday)',
        holidayType: h ? h.type : 'Normal Holiday',
        source,
        lieuRecord: lieuMap.get(date) || null,
      });
    };

    (schedules || []).forEach((s) => {
      if (!s.date) return;
      if (!holidayByDate.has(s.date) && !isSundayDate(s.date)) return;
      if (isUserAssignedInSchedule(s, userId)) addEntry(s.date, 'Scheduled');
    });

    (attendances || []).forEach((a) => {
      if (a.userId !== userId) return;
      const d = a.date || (a.checkInTime ? String(a.checkInTime).slice(0, 10) : '');
      if (!d) return;
      if (!holidayByDate.has(d) && !isSundayDate(d)) return;
      addEntry(d, 'Checked In');
    });

    const q = historySearch.trim().toLowerCase();
    return Array.from(workedMap.values())
      .filter((item) => {
        if (!q) return true;
        return (
          item.holidayName.toLowerCase().includes(q) ||
          item.date.includes(q) ||
          item.holidayType.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [userId, holidays, schedules, attendances, leaveRequests, historySearch]);

  const owedHolidayCount = useMemo(
    () => staffHolidayWork.filter((h) => !h.lieuRecord).length,
    [staffHolidayWork]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      toast({ variant: 'destructive', title: 'Select Staff', description: 'Please select a staff member.' });
      return;
    }
    if (!startDate) {
      toast({ variant: 'destructive', title: 'Select Date', description: 'Please choose a leave start date.' });
      return;
    }
    const finalEnd = endDate && endDate >= startDate ? endDate : startDate;

    const selectedStaff = staffUsers.find((u) => (u.uid || (u as any).id) === userId);
    const staffName =
      selectedStaff?.displayName ||
      `${selectedStaff?.firstName || ''} ${selectedStaff?.lastName || ''}`.trim() ||
      selectedStaff?.email ||
      'Staff';
    const actorUid = profile?.uid || (profile as any)?.id || user?.uid || 'admin';
    const actorName = profile?.displayName || profile?.email || user?.displayName || 'Admin';
    const nowIso = new Date().toISOString();

    setIsSaving(true);
    try {
      await apiAddDoc('leave-requests', {
        userId,
        userName: staffName,
        requestType,
        startDate,
        endDate: finalEnd,
        swapWithDate: workedOnDate || null,
        reason:
          reason.trim() ||
          (workedOnDate
            ? `${requestType} granted for working on ${workedOnDate}`
            : `${requestType} granted by ${actorName}`),
        status: 'Approved',
        reviewedByUid: actorUid,
        reviewedByName: actorName,
        reviewedAt: nowIso,
        adminNote: workedOnDate ? `Earned / replaced from ${workedOnDate}` : `Granted directly by ${actorName}`,
      });

      // If this leave fulfills a pending taken-back leave, update the original record
      if (prefill?.fulfillingLeaveId) {
        await apiUpdateDoc(`leave-requests/${prefill.fulfillingLeaveId}`, {
          status: 'Taken Back',
          swapWithDate: startDate,
          adminNote: `Replacement ${requestType} granted on ${startDate} by ${actorName}`,
          reviewedByUid: actorUid,
          reviewedByName: actorName,
          reviewedAt: nowIso,
        }).catch(() => {});
      }

      // Notify the staff member via in-app notification + FCM push
      await fetch('/api/schedule/leave-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          action: 'granted',
          leaveType: requestType,
          startDate,
          endDate: finalEnd,
          reason: reason.trim(),
        }),
      }).catch(() => {});

      toast({
        title: 'Leave Granted & User Notified',
        description: `${requestType} approved for ${staffName} (${startDate === finalEnd ? startDate : `${startDate} to ${finalEnd}`}) and push notification sent.`,
      });
      onOpenChange(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Failed to Grant Leave',
        description: err?.message || 'Could not save leave record.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarPlus className="h-5 w-5 text-[#2e5b3e]" />
            {prefill?.fulfillingLeaveId ? 'Grant Replacement Leave (Day in Lieu)' : 'Give Leave to Staff'}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {prefill?.fulfillingLeaveId
              ? 'Assign the replacement off-day for the previously taken-back leave. It will be immediately approved and reflected on the schedule.'
              : 'Directly grant approved leave or a Day in Lieu to a staff member. Select a staff member to view their previous leaves and holiday work.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-1">
          {/* Inline Searchable Staff Member Selector (avoids Radix Dialog/Popover focus-trap conflict) */}
          <div className="space-y-1.5 relative">
            <Label className="text-xs font-bold text-gray-700">Staff Member *</Label>
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(prefill?.fulfillingLeaveId)}
              onClick={() => setStaffPopoverOpen((prev) => !prev)}
              className={cn(
                'w-full justify-between h-10 rounded-xl text-xs font-medium px-3.5',
                !userId && 'text-muted-foreground'
              )}
            >
              <span className="truncate">
                {selectedStaffObj
                  ? `${selectedStaffObj.displayName || `${selectedStaffObj.firstName || ''} ${selectedStaffObj.lastName || ''}`.trim() || selectedStaffObj.email} (${selectedStaffObj.role})`
                  : 'Search and select staff member...'}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>

            {staffPopoverOpen && !prefill?.fulfillingLeaveId && (
              <div className="rounded-xl border border-gray-200 bg-white shadow-lg overflow-hidden">
                <div className="p-2 border-b border-gray-100 relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                  <Input
                    autoFocus
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    placeholder="Type staff name, role, or email..."
                    className="pl-8 h-8 text-xs rounded-lg bg-slate-50/70 focus-visible:bg-white"
                  />
                </div>
                <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
                  {filteredStaffForPicker.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">No staff found.</p>
                  ) : (
                    filteredStaffForPicker.map((u) => {
                      const uid = u.uid || (u as any).id;
                      const name = u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email;
                      const isSelected = userId === uid;
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() => {
                            setUserId(uid);
                            setStaffPopoverOpen(false);
                            setStaffSearch('');
                          }}
                          className={cn(
                            'w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors',
                            isSelected ? 'bg-emerald-50 text-[#2e5b3e] font-semibold' : 'hover:bg-slate-50 text-gray-800'
                          )}
                        >
                          <Avatar className="h-5 w-5 shrink-0">
                            <AvatarImage src={u.photoURL || undefined} />
                            <AvatarFallback className="text-[9px] font-bold bg-emerald-50 text-[#2e5b3e]">
                              {name.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="flex-1 truncate">{name}</span>
                          <span className="text-[10px] text-muted-foreground capitalize shrink-0">{u.role}</span>
                          <Check className={cn('h-3.5 w-3.5 text-[#2e5b3e] shrink-0', isSelected ? 'opacity-100' : 'opacity-0')} />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Selected Staff Leave & Holiday Work Summary Panel */}
          {userId && (
            <div className="rounded-xl border border-emerald-200/80 bg-slate-50/80 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-gray-800">Staff Leave &amp; Holiday History</span>
                  <Badge variant="outline" className="text-[10px] bg-white font-semibold">
                    {staffPreviousLeaves.length} Leave{staffPreviousLeaves.length === 1 ? '' : 's'}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-[10px] font-semibold',
                      owedHolidayCount > 0
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-purple-50 text-purple-800 border-purple-200'
                    )}
                  >
                    {staffHolidayWork.length} Holiday Work{owedHolidayCount > 0 ? ` (${owedHolidayCount} Lieu Owed)` : ''}
                  </Badge>
                </div>
                <div className="relative w-full sm:w-44">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400 pointer-events-none" />
                  <Input
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search history..."
                    className="pl-7 h-7 text-[11px] bg-white rounded-lg"
                  />
                </div>
              </div>

              {staffHolidayWork.length === 0 && staffPreviousLeaves.length === 0 ? (
                <p className="text-[11px] text-muted-foreground py-1">
                  No previous leaves or holiday work recorded for this staff member.
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
                  {/* Holiday / Sunday Work Records */}
                  {staffHolidayWork.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-purple-700 flex items-center gap-1">
                        <CalendarHeart className="h-3 w-3" /> Worked on Holidays / Sundays
                      </p>
                      {staffHolidayWork.map((hw) => (
                        <div
                          key={hw.date}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white border border-purple-100 px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-gray-900">{formatShortDate(hw.date)}</span>
                            <span className="text-muted-foreground"> • {hw.holidayName}</span>
                          </div>
                          {hw.lieuRecord ? (
                            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 text-[9px] font-bold shrink-0">
                              Lieu Given ({formatShortDate(hw.lieuRecord.startDate)})
                            </Badge>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setRequestType('Day in Lieu');
                                setWorkedOnDate(hw.date);
                                setReason(`Day in Lieu for working on ${hw.holidayName} (${hw.date})`);
                              }}
                              className="h-6 px-2 text-[10px] font-bold rounded-md border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 shrink-0"
                            >
                              Use for Lieu
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Previous Leaves Given */}
                  {staffPreviousLeaves.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                        <Sun className="h-3 w-3" /> Previous Leaves Given
                      </p>
                      {staffPreviousLeaves.slice(0, 8).map((lv) => (
                        <div
                          key={lv.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white border border-gray-100 px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-gray-900">
                              {lv.startDate === lv.endDate || !lv.endDate
                                ? formatShortDate(lv.startDate)
                                : `${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)}`}
                            </span>
                            <span className="text-muted-foreground"> • {lv.requestType || 'Leave'}</span>
                            {lv.swapWithDate && (
                              <span className="text-blue-700"> (from {formatShortDate(lv.swapWithDate)})</span>
                            )}
                          </div>
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[9px] font-bold shrink-0',
                              lv.status === 'Approved'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : String(lv.status || '').startsWith('Taken Back')
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-slate-50 text-slate-600'
                            )}
                          >
                            {lv.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-gray-700">Leave Type</Label>
            <Select value={requestType} onValueChange={setRequestType}>
              <SelectTrigger className="rounded-xl h-10 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {LEAVE_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value} className="text-xs">
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-gray-700">Leave Start Date *</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (!endDate || endDate < e.target.value) setEndDate(e.target.value);
                }}
                className="rounded-xl h-10 text-xs font-medium"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-gray-700">Leave End Date</Label>
              <Input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-xl h-10 text-xs font-medium"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-gray-700">
              Worked / Taken-Back Date <span className="text-muted-foreground font-normal">(optional — for Day in Lieu)</span>
            </Label>
            <Input
              type="date"
              value={workedOnDate}
              onChange={(e) => setWorkedOnDate(e.target.value)}
              className="rounded-xl h-10 text-xs font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-gray-700">Reason / Note</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Off-day granted, worked on Sunday site job, etc."
              className="rounded-xl h-10 text-xs"
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving || !userId || !startDate}
              className="rounded-xl bg-[#2e5b3e] hover:bg-[#244931] text-white gap-1.5"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {isSaving ? 'Saving...' : 'Grant Approved Leave'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface LeaveHistoryPanelProps {
  leaveRequests: LeaveRequest[];
  staffUsers: UserProfile[];
  holidays?: PublicHolidayItem[];
  schedules?: Schedule[];
  attendances?: TimeAttendance[];
  selectedDate: string;
  canEdit: boolean;
  onOpenGiveLeave: (prefill?: GiveLeavePrefill) => void;
  compact?: boolean;
}

function countInclusiveDays(start?: string | null, end?: string | null): number {
  if (!start) return 0;
  if (!end || end <= start) return 1;
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  if (!sy || !ey) return 1;
  const diff = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

export function LeaveHistoryPanel({
  leaveRequests,
  staffUsers,
  holidays = [],
  schedules = [],
  attendances = [],
  selectedDate,
  canEdit,
  onOpenGiveLeave,
  compact = false,
}: LeaveHistoryPanelProps) {
  const { profile, user } = useAuth();
  const { toast } = useToast();

  const [staffFilter, setStaffFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Take Back Leave modal state
  const [takeBackTarget, setTakeBackTarget] = useState<LeaveRequest | null>(null);
  const [takeBackReason, setTakeBackReason] = useState('');
  const [grantReplacementNow, setGrantReplacementNow] = useState(true);
  const [replacementDate, setReplacementDate] = useState('');
  const [isProcessingTakeBack, setIsProcessingTakeBack] = useState(false);

  const userById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    staffUsers.forEach((u) => map.set(u.uid || (u as any).id, u));
    return map;
  }, [staffUsers]);

  // Filter out punch-correction requests so this view focuses on Leave & Lieu
  const onlyLeaveRecords = useMemo(() => {
    return (leaveRequests || [])
      .filter((r) => {
        const rt = String(r.requestType || 'Leave').toLowerCase();
        return rt.includes('leave') || rt.includes('lieu') || rt.includes('off') || rt.includes('swap');
      })
      .sort((a, b) => {
        const da = a.startDate || '';
        const db = b.startDate || '';
        if (db !== da) return db.localeCompare(da);
        return String(b.requestedAt || '').localeCompare(String(a.requestedAt || ''));
      });
  }, [leaveRequests]);

  // Compute all Holiday & Sunday Worked records across all staff
  const holidayWorkedRecords = useMemo(() => {
    const holidayByDate = new Map<string, PublicHolidayItem>();
    holidays.forEach((h) => holidayByDate.set(h.date, h));

    const lieuGivenMap = new Map<string, LeaveRequest>();
    (leaveRequests || []).forEach((r) => {
      if (r.status === 'Approved' && r.swapWithDate && r.userId) {
        lieuGivenMap.set(`${r.userId}__${r.swapWithDate}`, r);
      }
    });

    type HwItem = {
      key: string;
      userId: string;
      userName: string;
      date: string;
      holidayName: string;
      holidayType: 'Public Holiday' | 'Normal Holiday';
      source: string;
      lieuRecord: LeaveRequest | null;
      autoSettled?: boolean;
    };
    const map = new Map<string, HwItem>();

    // Count non-Annual, non-Sick approved leave days per user to auto-settle holiday work
    const compOffDaysByUser = new Map<string, number>();
    (leaveRequests || []).forEach((r) => {
      if (r.status !== 'Approved' || !r.userId) return;
      const rt = String(r.requestType || 'Leave').toLowerCase();
      if (rt.includes('annual') || rt.includes('sick')) return;
      if (!rt.includes('leave') && !rt.includes('lieu') && !rt.includes('off') && !rt.includes('swap')) return;
      const days = countInclusiveDays(r.startDate, r.endDate);
      compOffDaysByUser.set(r.userId, (compOffDaysByUser.get(r.userId) || 0) + days);
    });

    const add = (uid: string, date: string, source: 'Scheduled' | 'Checked In') => {
      if (!uid || !date) return;
      const h = holidayByDate.get(date);
      const sunday = isSundayDate(date);
      if (!h && !sunday) return;
      const u = userById.get(uid);
      if (u && u.role === 'client') return;
      const userName = u?.displayName || `${u?.firstName || ''} ${u?.lastName || ''}`.trim() || u?.email || 'Staff';
      const key = `${uid}__${date}`;
      const existing = map.get(key);
      if (existing) {
        if (!existing.source.includes(source)) existing.source = 'Scheduled + Checked In';
        return;
      }
      map.set(key, {
        key,
        userId: uid,
        userName,
        date,
        holidayName: h ? h.name : 'Sunday (Weekly Holiday)',
        holidayType: h ? h.type : 'Normal Holiday',
        source,
        lieuRecord: lieuGivenMap.get(key) || null,
      });
    };

    (schedules || []).forEach((s) => {
      if (!s.date) return;
      if (!holidayByDate.has(s.date) && !isSundayDate(s.date)) return;
      staffUsers.forEach((u) => {
        const uid = u.uid || (u as any).id;
        if (uid && isUserAssignedInSchedule(s, uid)) add(uid, s.date, 'Scheduled');
      });
    });

    (attendances || []).forEach((a) => {
      const d = a.date || (a.checkInTime ? String(a.checkInTime).slice(0, 10) : '');
      if (!d || !a.userId) return;
      if (!holidayByDate.has(d) && !isSundayDate(d)) return;
      add(a.userId, d, 'Checked In');
    });

    const allItems = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
    // Auto-settle holiday work rows per user when total off-days/leaves taken cover them (oldest first)
    const byUser = new Map<string, HwItem[]>();
    allItems.forEach((item) => {
      const list = byUser.get(item.userId) || [];
      list.push(item);
      byUser.set(item.userId, list);
    });
    byUser.forEach((items, uid) => {
      const totalCompOff = compOffDaysByUser.get(uid) || 0;
      const explicitCount = items.filter((i) => Boolean(i.lieuRecord)).length;
      let pool = Math.max(0, totalCompOff - explicitCount);
      for (const item of items) {
        if (!item.lieuRecord && pool > 0) {
          item.autoSettled = true;
          pool -= 1;
        }
      }
    });

    return allItems.sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return a.userName.localeCompare(b.userName);
    });
  }, [holidays, schedules, attendances, leaveRequests, staffUsers, userById]);

  const filteredHolidayWorked = useMemo(() => {
    const q = search.trim().toLowerCase();
    return holidayWorkedRecords.filter((hw) => {
      if (staffFilter !== 'all' && hw.userId !== staffFilter) return false;
      if (statusFilter === 'lieu-pending' && (hw.lieuRecord || hw.autoSettled)) return false;
      if (!q) return true;
      return (
        hw.userName.toLowerCase().includes(q) ||
        hw.holidayName.toLowerCase().includes(q) ||
        hw.date.includes(q)
      );
    });
  }, [holidayWorkedRecords, staffFilter, statusFilter, search]);

  // Per-staff balance summary (Leave Taken vs Holidays Worked vs Net Lieu Owed / Settled / Advance)
  const staffSummaryRows = useMemo(() => {
    const summaryMap = new Map<
      string,
      {
        userId: string;
        userName: string;
        leaveCount: number;
        leaveDays: number;
        compOffDaysTaken: number;
        holidaysWorked: number;
        takenBackPending: number;
      }
    >();

    const ensure = (uid: string, fallbackName?: string) => {
      if (!summaryMap.has(uid)) {
        const u = userById.get(uid);
        summaryMap.set(uid, {
          userId: uid,
          userName: u?.displayName || fallbackName || u?.email || 'Staff',
          leaveCount: 0,
          leaveDays: 0,
          compOffDaysTaken: 0,
          holidaysWorked: 0,
          takenBackPending: 0,
        });
      }
      return summaryMap.get(uid)!;
    };

    onlyLeaveRecords.forEach((r) => {
      if (!r.userId) return;
      const row = ensure(r.userId, r.userName);
      const rt = String(r.requestType || 'Leave').toLowerCase();
      const isAnnualOrSick = rt.includes('annual') || rt.includes('sick');
      if (r.status === 'Approved') {
        const days = countInclusiveDays(r.startDate, r.endDate);
        row.leaveCount += 1;
        row.leaveDays += days;
        if (!isAnnualOrSick) {
          row.compOffDaysTaken += days;
        }
      } else if (String(r.status || '') === 'Taken Back (Lieu Pending)') {
        row.takenBackPending += 1;
      }
    });

    holidayWorkedRecords.forEach((hw) => {
      const row = ensure(hw.userId, hw.userName);
      row.holidaysWorked += 1;
    });

    return Array.from(summaryMap.values())
      .map((row) => {
        const netBalance = row.holidaysWorked + row.takenBackPending - row.compOffDaysTaken;
        return {
          ...row,
          owedDays: Math.max(0, netBalance),
          advanceDays: netBalance < 0 ? Math.abs(netBalance) : 0,
        };
      })
      .sort((a, b) => {
        if (b.owedDays !== a.owedDays) return b.owedDays - a.owedDays;
        return a.userName.localeCompare(b.userName);
      });
  }, [onlyLeaveRecords, holidayWorkedRecords, userById]);

  const counts = useMemo(() => {
    let approved = 0;
    let approvedDays = 0;
    let pendingLieu = 0;
    let takenBackReplaced = 0;
    let pending = 0;
    onlyLeaveRecords.forEach((r) => {
      const s = String(r.status || '');
      if (s === 'Approved') {
        approved++;
        approvedDays += countInclusiveDays(r.startDate, r.endDate);
      } else if (s === 'Taken Back (Lieu Pending)') pendingLieu++;
      else if (s === 'Taken Back') takenBackReplaced++;
      else if (s === 'Pending') pending++;
    });
    const holidayWorkedCount = holidayWorkedRecords.length;
    const holidayOwedCount = holidayWorkedRecords.filter((h) => !h.lieuRecord && !h.autoSettled).length;
    const totalLieuOwed = staffSummaryRows.reduce((acc, r) => acc + r.owedDays, 0);
    return {
      approved,
      approvedDays,
      pendingLieu,
      takenBackReplaced,
      pending,
      holidayWorkedCount,
      holidayOwedCount,
      totalLieuOwed,
      total: onlyLeaveRecords.length,
    };
  }, [onlyLeaveRecords, holidayWorkedRecords, staffSummaryRows]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return onlyLeaveRecords.filter((r) => {
      if (staffFilter !== 'all' && r.userId !== staffFilter) return false;
      if (statusFilter !== 'all') {
        const st = String(r.status || '');
        if (statusFilter === 'lieu-pending' && st !== 'Taken Back (Lieu Pending)') return false;
        if (statusFilter === 'taken-back' && !st.startsWith('Taken Back')) return false;
        if (statusFilter === 'Approved' && st !== 'Approved') return false;
        if (statusFilter === 'Pending' && st !== 'Pending') return false;
        if (statusFilter === 'Rejected' && st !== 'Rejected') return false;
      }
      if (!q) return true;
      return (
        String(r.userName || '').toLowerCase().includes(q) ||
        String(r.requestType || '').toLowerCase().includes(q) ||
        String(r.reason || '').toLowerCase().includes(q) ||
        String(r.adminNote || '').toLowerCase().includes(q) ||
        String(r.startDate || '').includes(q) ||
        String(r.swapWithDate || '').includes(q)
      );
    });
  }, [onlyLeaveRecords, staffFilter, statusFilter, search]);

  const openTakeBackModal = (rec: LeaveRequest) => {
    setTakeBackTarget(rec);
    setTakeBackReason('');
    setGrantReplacementNow(true);
    setReplacementDate('');
  };

  const handleConfirmTakeBack = async () => {
    if (!takeBackTarget) return;
    if (grantReplacementNow && !replacementDate) {
      toast({
        variant: 'destructive',
        title: 'Select Replacement Date',
        description: 'Choose the replacement off-day date, or uncheck "Give replacement leave now" to keep it as Lieu Pending.',
      });
      return;
    }
    if (grantReplacementNow && replacementDate === takeBackTarget.startDate) {
      toast({
        variant: 'destructive',
        title: 'Invalid Date',
        description: 'Replacement leave date must be different from the original leave date.',
      });
      return;
    }

    const actorUid = profile?.uid || (profile as any)?.id || user?.uid || 'admin';
    const actorName = profile?.displayName || profile?.email || user?.displayName || 'Admin';
    const nowIso = new Date().toISOString();
    const noteText = takeBackReason.trim() || 'Recalled to work on scheduled day';

    setIsProcessingTakeBack(true);
    try {
      // 1. Mark original leave as Taken Back (either replaced now, or Lieu Pending for later)
      await apiUpdateDoc(`leave-requests/${takeBackTarget.id}`, {
        status: grantReplacementNow ? 'Taken Back' : 'Taken Back (Lieu Pending)',
        swapWithDate: grantReplacementNow ? replacementDate : takeBackTarget.swapWithDate || null,
        adminNote: grantReplacementNow
          ? `Taken back by ${actorName} (${noteText}) → Replacement Day in Lieu on ${replacementDate}`
          : `Taken back by ${actorName} (${noteText}) — Replacement off-day pending`,
        reviewedByUid: actorUid,
        reviewedByName: actorName,
        reviewedAt: nowIso,
      });

      // 2. If replacement date selected, immediately create an Approved Day in Lieu on that date
      if (grantReplacementNow && replacementDate) {
        await apiAddDoc('leave-requests', {
          userId: takeBackTarget.userId,
          userName: takeBackTarget.userName,
          requestType: 'Day in Lieu',
          startDate: replacementDate,
          endDate: replacementDate,
          swapWithDate: takeBackTarget.startDate,
          reason: `Replacement Day in Lieu (taken back from ${takeBackTarget.startDate}): ${noteText}`,
          status: 'Approved',
          reviewedByUid: actorUid,
          reviewedByName: actorName,
          reviewedAt: nowIso,
          adminNote: `Replaces taken-back leave on ${takeBackTarget.startDate}`,
        });
      }

      // Notify the staff member about the taken-back leave (and replacement date if granted)
      await fetch('/api/schedule/leave-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: takeBackTarget.userId,
          action: 'taken-back',
          leaveType: takeBackTarget.requestType || 'Leave',
          startDate: takeBackTarget.startDate,
          replacementDate: grantReplacementNow ? replacementDate : '',
          reason: noteText,
        }),
      }).catch(() => {});

      toast({
        title: grantReplacementNow ? 'Leave Taken Back & Replaced' : 'Leave Taken Back (Lieu Pending)',
        description: grantReplacementNow
          ? `${takeBackTarget.userName} is back on duty for ${takeBackTarget.startDate}, granted Day in Lieu on ${replacementDate}, and notified.`
          : `${takeBackTarget.userName} is back on duty for ${takeBackTarget.startDate} and notified. Replacement leave is tracked as Lieu Pending.`,
      });
      setTakeBackTarget(null);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Action Failed',
        description: err?.message || 'Could not update leave record.',
      });
    } finally {
      setIsProcessingTakeBack(false);
    }
  };

  const handleQuickApprove = async (rec: LeaveRequest) => {
    const actorUid = profile?.uid || (profile as any)?.id || user?.uid || 'admin';
    const actorName = profile?.displayName || profile?.email || user?.displayName || 'Admin';
    try {
      await apiUpdateDoc(`leave-requests/${rec.id}`, {
        status: 'Approved',
        reviewedByUid: actorUid,
        reviewedByName: actorName,
        reviewedAt: new Date().toISOString(),
      });
      await fetch('/api/schedule/leave-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: rec.userId,
          action: 'approved',
          leaveType: rec.requestType || 'Leave',
          startDate: rec.startDate,
          endDate: rec.endDate || rec.startDate,
        }),
      }).catch(() => {});
      toast({ title: 'Leave Approved & Notified', description: `${rec.userName}'s leave on ${rec.startDate} is now approved and user was notified.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Approve Failed', description: err?.message || 'Error approving leave.' });
    }
  };

  const handleDeleteRecord = async (rec: LeaveRequest) => {
    try {
      await apiDeleteDoc(`leave-requests/${rec.id}`);
      toast({ title: 'Record Deleted', description: `Leave record for ${rec.userName} was removed.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err?.message || 'Error deleting record.' });
    }
  };

  const renderStatusBadge = (status: string) => {
    if (status === 'Approved') {
      return (
        <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 text-[10px] font-bold">
          <CheckCircle2 className="h-3 w-3 mr-1" /> Approved
        </Badge>
      );
    }
    if (status === 'Taken Back (Lieu Pending)') {
      return (
        <Badge className="bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-50 text-[10px] font-bold">
          <AlertCircle className="h-3 w-3 mr-1" /> Taken Back • Lieu Pending
        </Badge>
      );
    }
    if (status === 'Taken Back') {
      return (
        <Badge className="bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-50 text-[10px] font-bold">
          <Undo2 className="h-3 w-3 mr-1" /> Taken Back • Replaced
        </Badge>
      );
    }
    if (status === 'Rejected') {
      return (
        <Badge className="bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-50 text-[10px] font-bold">
          <XCircle className="h-3 w-3 mr-1" /> Rejected
        </Badge>
      );
    }
    return (
      <Badge className="bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-100 text-[10px] font-bold">
        <Clock className="h-3 w-3 mr-1" /> {status || 'Pending'}
      </Badge>
    );
  };

  const takeBackModal = (
    <Dialog open={Boolean(takeBackTarget)} onOpenChange={(open) => { if (!open) setTakeBackTarget(null); }}>
      <DialogContent className="sm:max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-amber-800">
            <Undo2 className="h-5 w-5 text-amber-600" />
            Take Back Leave (Recall to Work)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Cancel{' '}
            <strong className="text-foreground">{takeBackTarget?.userName}</strong>&apos;s approved{' '}
            <strong>{takeBackTarget?.requestType || 'Leave'}</strong> on{' '}
            <strong className="text-foreground">{formatShortDate(takeBackTarget?.startDate)}</strong> so they can be
            assigned to work on this day.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-gray-700">Reason / Work Note</Label>
            <Input
              value={takeBackReason}
              onChange={(e) => setTakeBackReason(e.target.value)}
              placeholder="e.g. Urgent site installation / maintenance callout"
              className="rounded-xl h-10 text-xs"
            />
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-3">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="grant-replacement-now"
                checked={grantReplacementNow}
                onCheckedChange={(v) => setGrantReplacementNow(Boolean(v))}
              />
              <Label htmlFor="grant-replacement-now" className="text-xs font-semibold cursor-pointer">
                Give replacement leave (Day in Lieu) on another day now
              </Label>
            </div>

            {grantReplacementNow ? (
              <div className="space-y-1.5 pl-6">
                <Label className="text-xs font-bold text-gray-700">Replacement Off-Day Date *</Label>
                <Input
                  type="date"
                  value={replacementDate}
                  onChange={(e) => setReplacementDate(e.target.value)}
                  className="rounded-xl h-9 text-xs bg-white"
                />
                <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                  {formatShortDate(takeBackTarget?.startDate)} <ArrowRight className="h-3 w-3" />{' '}
                  {replacementDate ? formatShortDate(replacementDate) : 'Choose new off-day'}
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-amber-800 pl-6">
                This leave will be marked as <strong>Taken Back • Lieu Pending</strong> so you can assign their
                replacement off-day later from the history table.
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setTakeBackTarget(null)}
            disabled={isProcessingTakeBack}
            className="rounded-xl"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleConfirmTakeBack}
            disabled={isProcessingTakeBack || (grantReplacementNow && !replacementDate)}
            className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
          >
            {isProcessingTakeBack ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
            {isProcessingTakeBack ? 'Updating...' : 'Confirm Take Back'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (compact) {
    const pendingHolidayItems = holidayWorkedRecords.filter((hw) => !hw.lieuRecord && !hw.autoSettled);
    return (
      <>
        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden flex flex-col h-full min-h-0">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2 px-3 shrink-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5 truncate">
                <History className="h-3.5 w-3.5 text-[#2e5b3e] shrink-0" />
                <span className="truncate">Leave, Holiday &amp; Lieu</span>
              </CardTitle>
              <div className="flex items-center gap-1 shrink-0">
                {canEdit && (
                  <Button
                    size="sm"
                    onClick={() => onOpenGiveLeave({ startDate: selectedDate })}
                    className="h-6 px-2 text-[10px] font-bold rounded-md bg-[#2e5b3e] hover:bg-[#244931] text-white gap-1"
                  >
                    <CalendarPlus className="h-3 w-3" />
                    Give
                  </Button>
                )}
                <Button asChild variant="ghost" size="sm" className="h-6 px-1.5 text-[10px] font-bold text-[#2e5b3e]">
                  <Link href="/schedule">All</Link>
                </Button>
              </div>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                Leaves: {counts.approved} ({counts.approvedDays}d)
              </span>
              <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-purple-50 text-purple-800 border border-purple-200/80">
                Holidays: {counts.holidayWorkedCount}
              </span>
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-md text-[9px] font-bold border',
                  counts.totalLieuOwed > 0
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                )}
              >
                Lieu Owed: {counts.totalLieuOwed}
              </span>
              {counts.takenBackReplaced > 0 && (
                <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-blue-50 text-blue-800 border border-blue-200/80">
                  Replaced: {counts.takenBackReplaced}
                </span>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-2.5 flex-1 min-h-0 overflow-y-auto space-y-2">
            {/* Staff Balance Rows */}
            {staffSummaryRows.length > 0 && (
              <div className="space-y-1">
                {staffSummaryRows.map((row) => {
                  const u = userById.get(row.userId);
                  return (
                    <div
                      key={row.userId}
                      className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border border-gray-100 bg-[#fafcfb] hover:border-emerald-200/80 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar className="h-6 w-6 border shrink-0">
                          <AvatarImage src={u?.photoURL || undefined} className="object-cover" />
                          <AvatarFallback className="text-[9px] font-bold bg-emerald-50 text-[#2e5b3e]">
                            {row.userName.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-gray-900 truncate leading-tight">{row.userName}</p>
                          <p className="text-[9px] text-gray-500 leading-tight">
                            <span className="text-emerald-700 font-semibold">{row.leaveDays}d leave</span>
                            {' • '}
                            <span className="text-purple-700 font-semibold">{row.holidaysWorked}d hol</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {row.owedDays > 0 ? (
                          <Badge className="bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-50 text-[9px] font-bold px-1.5 py-0">
                            {row.owedDays}d Owed
                          </Badge>
                        ) : row.advanceDays > 0 ? (
                          <Badge className="bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-50 text-[9px] font-bold px-1.5 py-0">
                            Adv {row.advanceDays}d
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[9px] text-emerald-700 bg-emerald-50/60 border-emerald-200 font-semibold px-1.5 py-0">
                            Settled
                          </Badge>
                        )}
                        {canEdit && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              onOpenGiveLeave({
                                userId: row.userId,
                                startDate: selectedDate,
                                requestType: row.owedDays > 0 ? 'Day in Lieu' : 'Regular Leave / Off-Day',
                              })
                            }
                            className="h-5 px-1.5 text-[9px] font-bold rounded border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50"
                          >
                            Give
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pending Holiday Lieu & Recent Leaves */}
            {(pendingHolidayItems.length > 0 || onlyLeaveRecords.length > 0) && (
              <div className="space-y-1 pt-1.5 border-t border-gray-100">
                {pendingHolidayItems.slice(0, 2).map((hw) => (
                  <div
                    key={`${hw.userId}-${hw.date}`}
                    className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg border border-amber-200/80 bg-amber-50/40"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-gray-900 truncate leading-tight">{hw.userName}</p>
                      <p className="text-[9px] text-amber-900 truncate leading-tight">
                        {hw.holidayName} ({formatShortDate(hw.date)})
                      </p>
                    </div>
                    {canEdit && (
                      <Button
                        size="sm"
                        onClick={() =>
                          onOpenGiveLeave({
                            userId: hw.userId,
                            requestType: 'Day in Lieu',
                            workedOnDate: hw.date,
                            reason: `Day in Lieu for working on ${hw.holidayName} (${hw.date})`,
                          })
                        }
                        className="h-5 px-1.5 text-[9px] font-bold rounded bg-[#2e5b3e] hover:bg-[#244931] text-white shrink-0"
                      >
                        Grant Lieu
                      </Button>
                    )}
                  </div>
                ))}
                {onlyLeaveRecords.slice(0, 3).map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg border border-gray-100 bg-white"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-gray-900 truncate leading-tight">
                        {rec.userName} <span className="font-normal text-gray-500">• {rec.requestType || 'Leave'}</span>
                      </p>
                      <p className="text-[9px] text-gray-500 truncate leading-tight">
                        {formatShortDate(rec.startDate)}
                        {rec.endDate && rec.endDate !== rec.startDate ? ` → ${formatShortDate(rec.endDate)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {canEdit && rec.status === 'Approved' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openTakeBackModal(rec)}
                          className="h-5 px-1.5 text-[9px] font-bold rounded border-amber-200 text-amber-800 hover:bg-amber-50"
                          title="Take Back Leave"
                        >
                          <Undo2 className="h-2.5 w-2.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {staffSummaryRows.length === 0 && onlyLeaveRecords.length === 0 && (
              <p className="text-[11px] text-gray-400 italic text-center py-4">
                No leave or holiday work records yet.
              </p>
            )}
          </CardContent>
        </Card>
        {takeBackModal}
      </>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact Leave & Holiday Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 bg-white shadow-2xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Leaves Taken</p>
              <p className="text-xl font-bold text-emerald-700 mt-0.5">
                {counts.approved}{' '}
                <span className="text-xs font-medium text-gray-400">({counts.approvedDays}d)</span>
              </p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </CardContent>
        </Card>
        <Card className="rounded-xl border border-purple-100 bg-white shadow-2xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-purple-800">Holidays Worked</p>
              <p className="text-xl font-bold text-purple-700 mt-0.5">{counts.holidayWorkedCount}</p>
            </div>
            <CalendarHeart className="h-5 w-5 text-purple-600" />
          </CardContent>
        </Card>
        <Card
          className={cn(
            'rounded-xl border shadow-2xs cursor-pointer transition-colors',
            counts.totalLieuOwed > 0 ? 'border-amber-300 bg-amber-50/40' : 'border-gray-100 bg-white'
          )}
          onClick={() => setStatusFilter(statusFilter === 'lieu-pending' ? 'all' : 'lieu-pending')}
        >
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Total Lieu Owed</p>
              <p className="text-xl font-bold text-amber-700 mt-0.5">{counts.totalLieuOwed}</p>
            </div>
            <AlertCircle className="h-5 w-5 text-amber-600" />
          </CardContent>
        </Card>
        <Card className="rounded-xl border border-gray-100 bg-white shadow-2xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Taken Back &amp; Replaced</p>
              <p className="text-xl font-bold text-blue-700 mt-0.5">{counts.takenBackReplaced}</p>
            </div>
            <Undo2 className="h-5 w-5 text-blue-600" />
          </CardContent>
        </Card>
      </div>

      {/* Per-Staff Summary Overview (Leave Taken + Holidays Worked + Lieu Owed) */}
      {staffSummaryRows.length > 0 && (
        <Card className="rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden bg-white">
          <CardHeader className="bg-slate-50/70 border-b border-gray-100 py-3 px-5">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-2">
              <Sun className="h-3.5 w-3.5 text-amber-500" />
              Staff Leave &amp; Holiday Work Balance Overview
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-gray-50/40">
                  <TableRow>
                    <TableHead className="text-xs font-bold pl-5">Staff Member</TableHead>
                    <TableHead className="text-xs font-bold">Leaves Taken</TableHead>
                    <TableHead className="text-xs font-bold">Holidays Worked</TableHead>
                    <TableHead className="text-xs font-bold">Lieu / Comp-Off Owed</TableHead>
                    <TableHead className="text-xs font-bold text-right pr-5">Quick Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {staffSummaryRows.map((row) => {
                    const u = userById.get(row.userId);
                    const isSelectedFilter = staffFilter === row.userId;
                    return (
                      <TableRow key={row.userId} className={cn(isSelectedFilter && 'bg-emerald-50/40')}>
                        <TableCell className="pl-5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="h-7 w-7 border">
                              <AvatarImage src={u?.photoURL || undefined} className="object-cover" />
                              <AvatarFallback className="text-[10px] font-bold bg-emerald-50 text-[#2e5b3e]">
                                {row.userName.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span className="font-semibold text-xs text-gray-900">{row.userName}</span>
                          </div>
                        </TableCell>
                        <TableCell className="py-2.5 text-xs font-semibold text-emerald-700">
                          {row.leaveCount} ({row.leaveDays} {row.leaveDays === 1 ? 'day' : 'days'})
                        </TableCell>
                        <TableCell className="py-2.5 text-xs font-semibold text-purple-700">
                          {row.holidaysWorked} {row.holidaysWorked === 1 ? 'day' : 'days'}
                        </TableCell>
                        <TableCell className="py-2.5">
                          {row.owedDays > 0 ? (
                            <Badge className="bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-50 text-[10px] font-bold">
                              {row.owedDays} {row.owedDays === 1 ? 'Day Owed' : 'Days Owed'}
                            </Badge>
                          ) : row.advanceDays > 0 ? (
                            <Badge className="bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-50 text-[10px] font-bold">
                              Advance: {row.advanceDays} {row.advanceDays === 1 ? 'Day' : 'Days'}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] text-emerald-700 bg-emerald-50/60 border-emerald-200 font-semibold">
                              <CheckCircle2 className="h-3 w-3 mr-1" /> Settled
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="py-2.5 pr-5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant={isSelectedFilter ? 'default' : 'outline'}
                              onClick={() => setStaffFilter(isSelectedFilter ? 'all' : row.userId)}
                              className={cn(
                                'h-7 px-2.5 text-[11px] font-bold rounded-lg',
                                isSelectedFilter && 'bg-[#2e5b3e] hover:bg-[#244931] text-white'
                              )}
                            >
                              {isSelectedFilter ? 'Showing' : 'Filter'}
                            </Button>
                            {canEdit && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onOpenGiveLeave({ userId: row.userId, startDate: selectedDate })}
                                className="h-7 px-2.5 text-[11px] font-bold rounded-lg border-emerald-300 text-[#2e5b3e] hover:bg-emerald-50 gap-1"
                              >
                                <CalendarPlus className="h-3 w-3" /> Give Leave
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main History Table Card */}
      <Card className="rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden bg-white">
        <CardHeader className="bg-gray-50/60 border-b border-gray-100 py-3.5 px-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <History className="h-4 w-4 text-[#2e5b3e]" />
                Staff Leave &amp; Take-Back History
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Grant leaves, recall staff to work by taking back a leave, and track owed replacement off-days (Day in Lieu).
              </CardDescription>
            </div>
            {canEdit && (
              <Button
                size="sm"
                onClick={() => onOpenGiveLeave({ startDate: selectedDate })}
                className="bg-[#2e5b3e] hover:bg-[#244931] text-white h-9 rounded-xl text-xs font-bold shrink-0 gap-1.5"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Give Leave to Staff
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3">
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff, date, reason..."
                className="pl-9 h-9 text-xs bg-white rounded-lg"
              />
            </div>

            <Select value={staffFilter} onValueChange={setStaffFilter}>
              <SelectTrigger className="w-44 h-9 text-xs bg-white rounded-lg">
                <SelectValue placeholder="All Staff" />
              </SelectTrigger>
              <SelectContent className="rounded-xl max-h-64">
                <SelectItem value="all" className="text-xs">All Staff</SelectItem>
                {staffUsers.map((u) => {
                  const uid = u.uid || (u as any).id;
                  const name = u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email;
                  return (
                    <SelectItem key={uid} value={uid} className="text-xs">
                      {name}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-44 h-9 text-xs bg-white rounded-lg">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all" className="text-xs">All Statuses</SelectItem>
                <SelectItem value="Approved" className="text-xs">Approved</SelectItem>
                <SelectItem value="lieu-pending" className="text-xs">Taken Back (Lieu Pending)</SelectItem>
                <SelectItem value="taken-back" className="text-xs">All Taken Back</SelectItem>
                <SelectItem value="Pending" className="text-xs">Pending Approval</SelectItem>
                <SelectItem value="Rejected" className="text-xs">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-gray-50/50">
                <TableRow>
                  <TableHead className="text-xs font-bold pl-5">Staff Member</TableHead>
                  <TableHead className="text-xs font-bold">Leave Type</TableHead>
                  <TableHead className="text-xs font-bold">Leave Date(s)</TableHead>
                  <TableHead className="text-xs font-bold">Replacement / Worked Date</TableHead>
                  <TableHead className="text-xs font-bold">Reason &amp; Notes</TableHead>
                  <TableHead className="text-xs font-bold">Status</TableHead>
                  {canEdit && <TableHead className="text-xs font-bold text-right pr-5">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRecords.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={canEdit ? 7 : 6} className="text-center py-12 text-xs text-muted-foreground">
                      No leave records match your filters. Click <strong>Give Leave to Staff</strong> to record a new leave.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRecords.map((rec) => {
                    const u = userById.get(rec.userId);
                    const name = rec.userName || u?.displayName || 'Staff';
                    const isLieuPending = String(rec.status || '') === 'Taken Back (Lieu Pending)';
                    return (
                      <TableRow key={rec.id} className={cn(isLieuPending && 'bg-amber-50/30')}>
                        <TableCell className="pl-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="h-7 w-7 border">
                              <AvatarImage src={u?.photoURL || undefined} className="object-cover" />
                              <AvatarFallback className="text-[10px] font-bold bg-emerald-50 text-[#2e5b3e]">
                                {name.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span className="font-semibold text-xs text-gray-900">{name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="py-3">
                          <Badge variant="outline" className="text-[10px] font-semibold bg-slate-50">
                            {rec.requestType || 'Leave'}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-3 text-xs font-medium text-gray-800 whitespace-nowrap">
                          {rec.startDate === rec.endDate || !rec.endDate
                            ? formatShortDate(rec.startDate)
                            : `${formatShortDate(rec.startDate)} → ${formatShortDate(rec.endDate)}`}
                        </TableCell>
                        <TableCell className="py-3 text-xs whitespace-nowrap">
                          {rec.swapWithDate ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-md px-2 py-0.5 text-[11px]">
                              <CalendarDays className="h-3 w-3" />
                              {formatShortDate(rec.swapWithDate)}
                            </span>
                          ) : isLieuPending ? (
                            <span className="text-[11px] font-semibold text-amber-700 italic">Not scheduled yet</span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="py-3 max-w-[260px]">
                          <p className="text-xs text-gray-700 line-clamp-2">{rec.reason || '—'}</p>
                          {rec.adminNote && (
                            <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">{rec.adminNote}</p>
                          )}
                        </TableCell>
                        <TableCell className="py-3 whitespace-nowrap">{renderStatusBadge(rec.status)}</TableCell>
                        {canEdit && (
                          <TableCell className="py-3 pr-5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {rec.status === 'Approved' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openTakeBackModal(rec)}
                                  className="h-7 px-2.5 text-[11px] font-bold rounded-lg border-amber-300 text-amber-800 hover:bg-amber-50 gap-1"
                                  title="Take back this leave so staff works on this day"
                                >
                                  <Undo2 className="h-3 w-3" />
                                  Take Back
                                </Button>
                              )}
                              {isLieuPending && (
                                <Button
                                  size="sm"
                                  onClick={() =>
                                    onOpenGiveLeave({
                                      userId: rec.userId,
                                      requestType: 'Day in Lieu',
                                      startDate: selectedDate,
                                      workedOnDate: rec.startDate,
                                      reason: `Replacement Day in Lieu for taken-back leave on ${rec.startDate}`,
                                      fulfillingLeaveId: rec.id,
                                    })
                                  }
                                  className="h-7 px-2.5 text-[11px] font-bold rounded-lg bg-[#2e5b3e] hover:bg-[#244931] text-white gap-1"
                                >
                                  <CalendarPlus className="h-3 w-3" />
                                  Give Replacement Day
                                </Button>
                              )}
                              {rec.status === 'Pending' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleQuickApprove(rec)}
                                  className="h-7 px-2.5 text-[11px] font-bold rounded-lg border-emerald-300 text-emerald-700 hover:bg-emerald-50 gap-1"
                                >
                                  <UserCheck className="h-3 w-3" />
                                  Approve
                                </Button>
                              )}
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleDeleteRecord(rec)}
                                className="h-7 w-7 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50"
                                title="Delete leave record"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Holidays & Sundays Worked Section inside Leave & Lieu Window */}
      <Card className="rounded-2xl border border-purple-200/70 shadow-xs overflow-hidden bg-white">
        <CardHeader className="bg-purple-50/40 border-b border-purple-100 py-3.5 px-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2 text-purple-950">
                <CalendarHeart className="h-4 w-4 text-purple-600" />
                Holidays &amp; Sundays Worked ({filteredHolidayWorked.length})
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Staff who worked on Sundays or Public Holidays and whether their replacement Day in Lieu has been granted.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-gray-50/50">
                <TableRow>
                  <TableHead className="text-xs font-bold pl-5">Staff Member</TableHead>
                  <TableHead className="text-xs font-bold">Worked Date</TableHead>
                  <TableHead className="text-xs font-bold">Holiday</TableHead>
                  <TableHead className="text-xs font-bold">Work Source</TableHead>
                  <TableHead className="text-xs font-bold">Day in Lieu Status</TableHead>
                  {canEdit && <TableHead className="text-xs font-bold text-right pr-5">Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredHolidayWorked.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={canEdit ? 6 : 5} className="text-center py-8 text-xs text-muted-foreground">
                      No holiday or Sunday work records found for the selected filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredHolidayWorked.map((hw) => {
                    const u = userById.get(hw.userId);
                    const isSettled = Boolean(hw.lieuRecord || hw.autoSettled);
                    return (
                      <TableRow key={hw.key} className={cn(!isSettled && 'bg-amber-50/20')}>
                        <TableCell className="pl-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="h-7 w-7 border">
                              <AvatarImage src={u?.photoURL || undefined} className="object-cover" />
                              <AvatarFallback className="text-[10px] font-bold bg-emerald-50 text-[#2e5b3e]">
                                {hw.userName.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span className="font-semibold text-xs text-gray-900">{hw.userName}</span>
                          </div>
                        </TableCell>
                        <TableCell className="py-3 text-xs font-semibold text-gray-800 whitespace-nowrap">
                          {formatShortDate(hw.date)}
                        </TableCell>
                        <TableCell className="py-3 whitespace-nowrap">
                          <Badge
                            className={cn(
                              'text-[10px] font-bold border',
                              hw.holidayType === 'Public Holiday'
                                ? 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-50'
                                : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-50'
                            )}
                          >
                            {hw.holidayName}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-3 text-[11px] text-muted-foreground whitespace-nowrap">
                          {hw.source}
                        </TableCell>
                        <TableCell className="py-3 whitespace-nowrap">
                          {hw.lieuRecord ? (
                            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 text-[10px] font-bold">
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              Lieu Given ({formatShortDate(hw.lieuRecord.startDate)})
                            </Badge>
                          ) : hw.autoSettled ? (
                            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 text-[10px] font-bold">
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              Settled (Leave Taken)
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-50 text-[10px] font-bold">
                              <Clock className="h-3 w-3 mr-1" />
                              Lieu Owed
                            </Badge>
                          )}
                        </TableCell>
                        {canEdit && (
                          <TableCell className="py-3 pr-5 text-right whitespace-nowrap">
                            {!isSettled ? (
                              <Button
                                size="sm"
                                onClick={() =>
                                  onOpenGiveLeave({
                                    userId: hw.userId,
                                    requestType: 'Day in Lieu',
                                    workedOnDate: hw.date,
                                    reason: `Day in Lieu for working on ${hw.holidayName} (${hw.date})`,
                                  })
                                }
                                className="h-7 px-2.5 text-[11px] font-bold rounded-lg bg-[#2e5b3e] hover:bg-[#244931] text-white gap-1"
                              >
                                <CalendarPlus className="h-3 w-3" />
                                Give Day in Lieu
                              </Button>
                            ) : (
                              <span className="text-[11px] text-emerald-700 font-semibold">Settled</span>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Take Back Leave Modal */}
      {takeBackModal}
    </div>
  );
}
