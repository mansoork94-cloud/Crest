'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import {
  CalendarHeart,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trash2,
  AlertCircle,
  BellRing,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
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
import type { LeaveRequest, Schedule, TimeAttendance, UserProfile } from '@/lib/types';
import type { GiveLeavePrefill } from '@/components/schedule/staff-leave-manager';
import { cn } from '@/lib/utils';

export interface PublicHolidayItem {
  id: string;
  date: string;
  name: string;
  type: 'Public Holiday' | 'Normal Holiday';
  note: string;
  createdByName?: string;
}

export function isSundayDate(dateStr: string): boolean {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return false;
  return new Date(parts[0], parts[1] - 1, parts[2]).getDay() === 0;
}

function formatReadableDate(dateStr: string): string {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return dateStr;
  try {
    return format(new Date(parts[0], parts[1] - 1, parts[2]), 'EEE, dd MMM yyyy');
  } catch {
    return dateStr;
  }
}

function extractAssignedUidsFromSchedule(schedule: Schedule): string[] {
  const uids = new Set<string>();
  const rawAssignments: any = (schedule as any)?.assignments;
  let parsed: any = rawAssignments;
  if (typeof rawAssignments === 'string') {
    try {
      parsed = JSON.parse(rawAssignments);
    } catch {
      parsed = null;
    }
  }
  if (parsed && typeof parsed === 'object') {
    Object.values(parsed).forEach((catMap: any) => {
      if (!catMap || typeof catMap !== 'object') return;
      Object.values(catMap).forEach((arr: any) => {
        if (Array.isArray(arr)) {
          arr.forEach((uid) => {
            if (typeof uid === 'string' && uid.trim()) uids.add(uid.trim());
          });
        }
      });
    });
  }
  // Remove anyone explicitly marked off-day or day-in-lieu on that schedule
  const offSet = new Set<string>([
    ...((schedule.offDayUids || []) as string[]),
    ...((schedule.dayInLieuUids || []) as string[]),
  ]);
  return Array.from(uids).filter((uid) => !offSet.has(uid));
}

interface AddPublicHolidayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate: string;
  editingHoliday?: PublicHolidayItem | null;
  onSaved: (holidays: PublicHolidayItem[]) => void;
}

export function AddPublicHolidayDialog({
  open,
  onOpenChange,
  defaultDate,
  editingHoliday,
  onSaved,
}: AddPublicHolidayDialogProps) {
  const { toast } = useToast();
  const isEditMode = Boolean(editingHoliday);
  const [mode, setMode] = useState<'single' | 'multi'>('single');
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);
  const [name, setName] = useState('');
  const [type, setType] = useState<'Public Holiday' | 'Normal Holiday'>('Public Holiday');
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      if (editingHoliday) {
        setMode('single');
        setStartDate(editingHoliday.date);
        setEndDate(editingHoliday.date);
        setName(editingHoliday.name);
        setType(editingHoliday.type);
        setNote(editingHoliday.note || '');
      } else {
        setMode('single');
        setStartDate(defaultDate);
        setEndDate(defaultDate);
        setName('');
        setType('Public Holiday');
        setNote('');
      }
    }
  }, [open, defaultDate, editingHoliday]);

  const dayCount = useMemo(() => {
    if (mode === 'single') return 1;
    if (!startDate || !endDate || endDate < startDate) return 0;
    const [sy, sm, sd] = startDate.split('-').map(Number);
    const [ey, em, ed] = endDate.split('-').map(Number);
    if (!sy || !ey) return 0;
    const diff = Math.round(
      (Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / (1000 * 60 * 60 * 24)
    );
    return diff + 1;
  }, [mode, startDate, endDate]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !name.trim()) {
      toast({ variant: 'destructive', title: 'Missing Details', description: 'Please enter a holiday name and date.' });
      return;
    }
    const finalEnd = mode === 'multi' ? endDate : startDate;
    if (mode === 'multi' && (!finalEnd || finalEnd < startDate)) {
      toast({ variant: 'destructive', title: 'Invalid Date Range', description: 'To Date must be on or after From Date.' });
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/holidays', {
        method: isEditMode ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEditMode
            ? {
                id: editingHoliday!.id,
                date: startDate,
                name: name.trim(),
                type,
                note: note.trim(),
              }
            : {
                startDate,
                endDate: finalEnd,
                name: name.trim(),
                type,
                note: note.trim(),
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to save holiday');
      const savedList: PublicHolidayItem[] = Array.isArray(data?.holidays)
        ? data.holidays
        : data?.holiday
          ? [data.holiday]
          : [];
      onSaved(savedList);
      toast({
        title: isEditMode ? 'Holiday Updated' : `${type} Added`,
        description:
          savedList.length > 1
            ? `${name.trim()} saved for ${savedList.length} days (${formatReadableDate(startDate)} → ${formatReadableDate(finalEnd)}).`
            : `${name.trim()} on ${formatReadableDate(startDate)} has been ${isEditMode ? 'updated' : 'saved'}.`,
      });
      onOpenChange(false);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message || 'Error saving holiday.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarHeart className="h-5 w-5 text-purple-600" />
            {isEditMode ? 'Edit Public / Normal Holiday' : 'Give Public / Normal Holiday'}
          </DialogTitle>
          <DialogDescription className="text-xs">
            All Sundays are automatically kept as normal weekly holidays by default. {isEditMode ? 'Update the holiday name, date, category, or note below.' : 'Use this to add single-day or multi-day UAE Public Holidays.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4 py-1">
          {/* Single Day vs Multi-Day Toggle (for new holidays) */}
          {!isEditMode && (
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-muted/60 rounded-xl border border-border/50">
            <button
              type="button"
              onClick={() => {
                setMode('single');
                setEndDate(startDate);
              }}
              className={cn(
                'h-8 rounded-lg text-xs font-bold transition-all',
                mode === 'single'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              )}
            >
              Single Day
            </button>
            <button
              type="button"
              onClick={() => setMode('multi')}
              className={cn(
                'h-8 rounded-lg text-xs font-bold transition-all',
                mode === 'multi'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              )}
            >
              Multi-Day (From – To)
            </button>
          </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-gray-700">Holiday Name *</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. UAE National Day, Eid Al Fitr, New Year..."
              className="rounded-xl h-10 text-xs"
              required
            />
          </div>

          {mode === 'single' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-gray-700">Date *</Label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setEndDate(e.target.value);
                  }}
                  className="rounded-xl h-10 text-xs font-medium"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-gray-700">Holiday Category</Label>
                <Select value={type} onValueChange={(v) => setType(v as any)}>
                  <SelectTrigger className="rounded-xl h-10 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Public Holiday" className="text-xs">Public Holiday</SelectItem>
                    <SelectItem value="Normal Holiday" className="text-xs">Normal Holiday</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-gray-700">From Date *</Label>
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
                  <Label className="text-xs font-bold text-gray-700">To Date *</Label>
                  <Input
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="rounded-xl h-10 text-xs font-medium"
                    required
                  />
                </div>
              </div>
              {dayCount > 0 && (
                <p className="text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-100 rounded-lg px-2.5 py-1.5">
                  {dayCount} {dayCount === 1 ? 'day' : 'days'} selected ({formatReadableDate(startDate)} → {formatReadableDate(endDate)})
                </p>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-gray-700">Holiday Category</Label>
                <Select value={type} onValueChange={(v) => setType(v as any)}>
                  <SelectTrigger className="rounded-xl h-10 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Public Holiday" className="text-xs">Public Holiday</SelectItem>
                    <SelectItem value="Normal Holiday" className="text-xs">Normal Holiday</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-gray-700">Note (optional)</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Official UAE public holiday"
              className="rounded-xl h-10 text-xs"
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving || !name.trim() || !startDate || (mode === 'multi' && (!endDate || endDate < startDate))}
              className="rounded-xl bg-purple-600 hover:bg-purple-700 text-white gap-1.5"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : isEditMode ? <Pencil className="h-3.5 w-3.5" /> : <Plus className="h-4 w-4" />}
              {isSaving
                ? 'Saving...'
                : isEditMode
                  ? 'Update Holiday'
                  : mode === 'multi' && dayCount > 1
                    ? `Save ${dayCount} Days`
                    : 'Save Holiday'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface HolidayWorkPanelProps {
  holidays: PublicHolidayItem[];
  schedules: Schedule[];
  attendances: TimeAttendance[];
  leaveRequests: LeaveRequest[];
  allUsers: UserProfile[];
  canEdit: boolean;
  onOpenAddHoliday: () => void;
  onEditHoliday: (holiday: PublicHolidayItem) => void;
  onDeleteHoliday: (id: string) => void;
  onOpenGiveLeave: (prefill: GiveLeavePrefill) => void;
}

export function HolidayWorkPanel({
  holidays,
  schedules,
  attendances,
  leaveRequests,
  allUsers,
  canEdit,
  onOpenAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
  onOpenGiveLeave,
}: HolidayWorkPanelProps) {
  const { toast } = useToast();
  const [holidayTypeFilter, setHolidayTypeFilter] = useState<'all' | 'public' | 'normal'>('all');
  const [lieuFilter, setLieuFilter] = useState<'all' | 'owed' | 'given'>('all');
  const [staffFilter, setStaffFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [notifyingHolidayId, setNotifyingHolidayId] = useState<string | null>(null);

  const handleNotifyHoliday = async (h: PublicHolidayItem) => {
    setNotifyingHolidayId(h.id);
    try {
      const res = await fetch('/api/admin/holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'notify', id: h.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to notify staff');
      toast({
        title: 'Holiday Notification Sent',
        description: `Notified ${data.notifiedCount ?? 'all'} active staff about ${h.name} (${h.date}).`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Notification Failed',
        description: err?.message || 'Could not send holiday notification.',
      });
    } finally {
      setNotifyingHolidayId(null);
    }
  };

  const userById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    (allUsers || []).forEach((u) => map.set(u.uid || (u as any).id, u));
    return map;
  }, [allUsers]);

  const holidayByDate = useMemo(() => {
    const map = new Map<string, PublicHolidayItem>();
    holidays.forEach((h) => map.set(h.date, h));
    return map;
  }, [holidays]);

  // Map of `${userId}__${workedDate}` -> Approved Day in Lieu leave record
  const lieuGivenMap = useMemo(() => {
    const map = new Map<string, LeaveRequest>();
    (leaveRequests || []).forEach((r) => {
      if (r.status === 'Approved' && r.swapWithDate && r.userId) {
        map.set(`${r.userId}__${r.swapWithDate}`, r);
      }
    });
    return map;
  }, [leaveRequests]);

  type HolidayWorkRow = {
    key: string;
    userId: string;
    userName: string;
    photoURL?: string | null;
    date: string;
    holidayName: string;
    holidayType: 'Public Holiday' | 'Normal Holiday';
    isSunday: boolean;
    fromSchedule: boolean;
    fromAttendance: boolean;
    lieuRecord: LeaveRequest | null;
    autoSettled?: boolean;
  };

  const holidayWorkers = useMemo<HolidayWorkRow[]>(() => {
    const map = new Map<string, HolidayWorkRow>();

    // Count non-Annual, non-Sick approved leave days per user to auto-settle holiday work
    const compOffDaysByUser = new Map<string, number>();
    (leaveRequests || []).forEach((r) => {
      if (r.status !== 'Approved' || !r.userId) return;
      const rt = String(r.requestType || 'Leave').toLowerCase();
      if (rt.includes('annual') || rt.includes('sick')) return;
      if (!rt.includes('leave') && !rt.includes('lieu') && !rt.includes('off') && !rt.includes('swap')) return;
      const s = r.startDate;
      const e = r.endDate || s;
      let days = 1;
      if (s && e && e > s) {
        const [sy, sm, sd] = s.split('-').map(Number);
        const [ey, em, ed] = e.split('-').map(Number);
        if (sy && ey) {
          days = Math.max(1, Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / (1000 * 60 * 60 * 24)) + 1);
        }
      }
      compOffDaysByUser.set(r.userId, (compOffDaysByUser.get(r.userId) || 0) + days);
    });

    const ensureEntry = (userId: string, date: string, source: 'schedule' | 'attendance') => {
      if (!userId || !date) return;
      const customHoliday = holidayByDate.get(date);
      const sunday = isSundayDate(date);
      if (!customHoliday && !sunday) return;

      const u = userById.get(userId);
      if (u && u.role === 'client') return;
      const userName =
        u?.displayName ||
        `${u?.firstName || ''} ${u?.lastName || ''}`.trim() ||
        u?.email ||
        'Staff';

      const key = `${userId}__${date}`;
      const existing = map.get(key);
      if (existing) {
        if (source === 'schedule') existing.fromSchedule = true;
        if (source === 'attendance') existing.fromAttendance = true;
        return;
      }

      map.set(key, {
        key,
        userId,
        userName,
        photoURL: u?.photoURL,
        date,
        holidayName: customHoliday ? customHoliday.name : 'Sunday (Weekly Holiday)',
        holidayType: customHoliday ? customHoliday.type : 'Normal Holiday',
        isSunday: sunday,
        fromSchedule: source === 'schedule',
        fromAttendance: source === 'attendance',
        lieuRecord: lieuGivenMap.get(key) || null,
      });
    };

    (schedules || []).forEach((s) => {
      if (!s.date) return;
      if (!holidayByDate.has(s.date) && !isSundayDate(s.date)) return;
      const assigned = extractAssignedUidsFromSchedule(s);
      assigned.forEach((uid) => ensureEntry(uid, s.date, 'schedule'));
    });

    (attendances || []).forEach((a) => {
      const dateStr = a.date || (a.checkInTime ? String(a.checkInTime).slice(0, 10) : '');
      if (!dateStr || !a.userId) return;
      if (!holidayByDate.has(dateStr) && !isSundayDate(dateStr)) return;
      ensureEntry(a.userId, dateStr, 'attendance');
    });

    const allRows = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
    const byUser = new Map<string, HolidayWorkRow[]>();
    allRows.forEach((row) => {
      const list = byUser.get(row.userId) || [];
      list.push(row);
      byUser.set(row.userId, list);
    });
    byUser.forEach((rows, uid) => {
      const totalCompOff = compOffDaysByUser.get(uid) || 0;
      const explicitCount = rows.filter((r) => Boolean(r.lieuRecord)).length;
      let pool = Math.max(0, totalCompOff - explicitCount);
      for (const r of rows) {
        if (!r.lieuRecord && pool > 0) {
          r.autoSettled = true;
          pool -= 1;
        }
      }
    });

    return allRows.sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return a.userName.localeCompare(b.userName);
    });
  }, [schedules, attendances, holidayByDate, userById, lieuGivenMap, leaveRequests]);

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return holidayWorkers.filter((row) => {
      if (holidayTypeFilter === 'public' && row.holidayType !== 'Public Holiday') return false;
      if (holidayTypeFilter === 'normal' && row.holidayType !== 'Normal Holiday') return false;
      const isSettled = Boolean(row.lieuRecord || row.autoSettled);
      if (lieuFilter === 'owed' && isSettled) return false;
      if (lieuFilter === 'given' && !isSettled) return false;
      if (staffFilter !== 'all' && row.userId !== staffFilter) return false;
      if (!q) return true;
      return (
        row.userName.toLowerCase().includes(q) ||
        row.holidayName.toLowerCase().includes(q) ||
        row.date.includes(q)
      );
    });
  }, [holidayWorkers, holidayTypeFilter, lieuFilter, staffFilter, search]);

  const activeStaffList = useMemo(() => {
    return (allUsers || [])
      .filter((u) => u.role !== 'client' && u.status !== 'inactive' && u.status !== 'disabled')
      .sort((a, b) => (a.displayName || a.email || '').localeCompare(b.displayName || b.email || ''));
  }, [allUsers]);

  const owedCount = useMemo(
    () => holidayWorkers.filter((w) => !w.lieuRecord && !w.autoSettled).length,
    [holidayWorkers]
  );

  return (
    <div className="space-y-4">
      {/* Public & Normal Holidays Config Card */}
      <Card className="rounded-2xl border border-purple-200/70 bg-white shadow-2xs overflow-hidden">
        <CardHeader className="bg-purple-50/50 border-b border-purple-100 py-3.5 px-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2 text-purple-950">
                <CalendarHeart className="h-4 w-4 text-purple-600" />
                Public Holidays &amp; Normal Weekly Holidays
              </CardTitle>
              <CardDescription className="text-xs mt-0.5 flex items-center gap-1.5">
                <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                All <strong>Sundays</strong> are automatically kept as Normal Holidays. Add UAE Public Holidays or special off-days below.
              </CardDescription>
            </div>
            {canEdit && (
              <Button
                size="sm"
                onClick={onOpenAddHoliday}
                className="bg-purple-600 hover:bg-purple-700 text-white h-9 rounded-xl text-xs font-bold shrink-0 gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Give Public Holiday
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-4">
          {holidays.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No custom Public Holidays added yet. Sundays are already tracked automatically — click{' '}
              <strong>Give Public Holiday</strong> to add official UAE public holidays (e.g. National Day, Eid).
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {holidays.map((h) => (
                <div
                  key={h.id}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs',
                    h.type === 'Public Holiday'
                      ? 'bg-purple-50 border-purple-200 text-purple-900'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                  )}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-bold">{h.name}</span>
                  <span className="text-[11px] opacity-80">({formatReadableDate(h.date)})</span>
                  <Badge variant="outline" className="text-[9px] py-0 bg-white/70">
                    {h.type}
                  </Badge>
                  {canEdit && (
                    <div className="inline-flex items-center gap-1 ml-1">
                      <button
                        type="button"
                        onClick={() => handleNotifyHoliday(h)}
                        disabled={notifyingHolidayId === h.id}
                        className="text-amber-600 hover:text-amber-700 p-0.5 rounded disabled:opacity-50"
                        title="Send holiday push notification to all staff"
                      >
                        {notifyingHolidayId === h.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <BellRing className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditHoliday(h)}
                        className="text-gray-500 hover:text-purple-700 p-0.5 rounded"
                        title="Edit holiday"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHoliday(h.id)}
                        className="text-gray-400 hover:text-rose-600 p-0.5 rounded"
                        title="Remove holiday"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Staff Who Worked on Holidays & Public Holidays */}
      <Card className="rounded-2xl border border-gray-200/80 bg-white shadow-xs overflow-hidden">
        <CardHeader className="bg-gray-50/60 border-b border-gray-100 py-3.5 px-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Sun className="h-4 w-4 text-amber-500" />
                Staff Who Worked on Sundays &amp; Public Holidays ({holidayWorkers.length})
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Automatically detected from Daily Schedules and Attendance check-ins on Sundays and configured Public/Normal Holidays.
              </CardDescription>
            </div>
            {owedCount > 0 && (
              <Badge className="bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-50 text-xs font-bold self-start">
                <AlertCircle className="h-3.5 w-3.5 mr-1" />
                {owedCount} Comp-Off / Lieu Owed
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3">
            <div className="relative w-full sm:w-52">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff or holiday..."
                className="pl-9 h-9 text-xs bg-white rounded-lg"
              />
            </div>

            <Select value={staffFilter} onValueChange={setStaffFilter}>
              <SelectTrigger className="w-44 h-9 text-xs bg-white rounded-lg">
                <SelectValue placeholder="All Staff" />
              </SelectTrigger>
              <SelectContent className="rounded-xl max-h-64">
                <SelectItem value="all" className="text-xs">All Staff</SelectItem>
                {activeStaffList.map((u) => {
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

            <Select value={holidayTypeFilter} onValueChange={(v) => setHolidayTypeFilter(v as any)}>
              <SelectTrigger className="w-44 h-9 text-xs bg-white rounded-lg">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all" className="text-xs">All Holidays (Sun + Public)</SelectItem>
                <SelectItem value="public" className="text-xs">Public Holidays Only</SelectItem>
                <SelectItem value="normal" className="text-xs">Sundays / Normal Holidays</SelectItem>
              </SelectContent>
            </Select>

            <Select value={lieuFilter} onValueChange={(v) => setLieuFilter(v as any)}>
              <SelectTrigger className="w-36 h-9 text-xs bg-white rounded-lg">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all" className="text-xs">All Status</SelectItem>
                <SelectItem value="owed" className="text-xs">Lieu Owed</SelectItem>
                <SelectItem value="given" className="text-xs">Lieu Given</SelectItem>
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
                  <TableHead className="text-xs font-bold">Worked Date</TableHead>
                  <TableHead className="text-xs font-bold">Holiday</TableHead>
                  <TableHead className="text-xs font-bold">Source</TableHead>
                  <TableHead className="text-xs font-bold">Day in Lieu Status</TableHead>
                  {canEdit && <TableHead className="text-xs font-bold text-right pr-5">Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredWorkers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={canEdit ? 6 : 5} className="text-center py-10 text-xs text-muted-foreground">
                      No holiday work records match your filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredWorkers.map((row) => (
                    <TableRow key={row.key} className={cn(!row.lieuRecord && !row.autoSettled && 'bg-amber-50/20')}>
                      <TableCell className="pl-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-7 w-7 border">
                            <AvatarImage src={row.photoURL || undefined} className="object-cover" />
                            <AvatarFallback className="text-[10px] font-bold bg-emerald-50 text-[#2e5b3e]">
                              {row.userName.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-semibold text-xs text-gray-900">{row.userName}</span>
                        </div>
                      </TableCell>
                      <TableCell className="py-3 text-xs font-semibold text-gray-800 whitespace-nowrap">
                        {formatReadableDate(row.date)}
                      </TableCell>
                      <TableCell className="py-3 whitespace-nowrap">
                        <Badge
                          className={cn(
                            'text-[10px] font-bold border',
                            row.holidayType === 'Public Holiday'
                              ? 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-50'
                              : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-50'
                          )}
                        >
                          {row.holidayName}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3 text-[11px] text-muted-foreground whitespace-nowrap">
                        {row.fromSchedule && row.fromAttendance
                          ? 'Scheduled + Checked In'
                          : row.fromAttendance
                            ? 'Checked In'
                            : 'Scheduled'}
                      </TableCell>
                      <TableCell className="py-3 whitespace-nowrap">
                        {row.lieuRecord ? (
                          <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 text-[10px] font-bold">
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            Lieu Given ({formatReadableDate(row.lieuRecord.startDate)})
                          </Badge>
                        ) : row.autoSettled ? (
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
                          {!row.lieuRecord && !row.autoSettled ? (
                            <Button
                              size="sm"
                              onClick={() =>
                                onOpenGiveLeave({
                                  userId: row.userId,
                                  requestType: 'Day in Lieu',
                                  workedOnDate: row.date,
                                  reason: `Day in Lieu for working on ${row.holidayName} (${row.date})`,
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
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
