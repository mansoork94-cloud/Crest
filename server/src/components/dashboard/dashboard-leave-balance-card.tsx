'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { CalendarCheck2, CalendarClock, CalendarHeart, ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface LeaveBalanceResponse {
  leaveBalanceDays: number;
  advanceLeaveDays: number;
  leavesTakenDays: number;
  holidaysWorkedCount: number;
  lieuPendingCount: number;
  owedHolidayDates: Array<{ date: string; holidayName: string }>;
  upcomingLeaves: Array<{
    id: string;
    requestType: string;
    startDate: string;
    endDate: string;
    days: number;
    reason: string;
    isAdvance: boolean;
  }>;
}

function fmtShort(d?: string | null): string {
  if (!d) return '—';
  const [y, m, day] = d.split('-').map(Number);
  if (!y || !m || !day) return d;
  try {
    return format(new Date(y, m - 1, day), 'dd MMM');
  } catch {
    return d;
  }
}

export function DashboardLeaveBalanceCard() {
  const [data, setData] = useState<LeaveBalanceResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/leave/my-balance')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json && typeof json.leaveBalanceDays === 'number') {
          setData(json);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Card className="rounded-2xl border border-gray-200/80 shadow-xs bg-white overflow-hidden">
      <CardHeader className="bg-gradient-to-r from-emerald-50/70 via-white to-amber-50/40 border-b border-gray-100 py-3.5 px-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm font-bold flex items-center gap-2 text-gray-900">
              <CalendarCheck2 className="h-4 w-4 text-[#2e5b3e]" />
              My Leave Balance &amp; Advance Leave
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Your earned comp-off balance, advance leaves taken, and holiday work summary.
            </CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm" className="h-7 px-2.5 text-xs font-semibold text-[#2e5b3e] hover:bg-emerald-50 rounded-lg">
            <Link href="/attendance/requests">
              My Leaves <ArrowRight className="ml-1 h-3 w-3" />
            </Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-3.5">
        {isLoading ? (
          <div className="flex items-center justify-center py-6 text-xs text-muted-foreground gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading leave balance...
          </div>
        ) : !data ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            Leave balance details are currently unavailable.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div
                className={cn(
                  'rounded-xl border p-3',
                  data.leaveBalanceDays > 0
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-slate-50/70 border-slate-200/80'
                )}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">Leave Balance</p>
                <p className="text-xl font-extrabold text-emerald-700 mt-0.5">
                  {data.leaveBalanceDays}{' '}
                  <span className="text-[11px] font-semibold text-emerald-700/70">
                    {data.leaveBalanceDays === 1 ? 'day' : 'days'}
                  </span>
                </p>
                <p className="text-[10px] text-emerald-700/80 mt-0.5">Earned / Lieu Owed</p>
              </div>

              <div
                className={cn(
                  'rounded-xl border p-3',
                  data.advanceLeaveDays > 0
                    ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-slate-50/70 border-slate-200/80'
                )}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Advance Leave</p>
                <p className="text-xl font-extrabold text-amber-700 mt-0.5">
                  {data.advanceLeaveDays}{' '}
                  <span className="text-[11px] font-semibold text-amber-700/70">
                    {data.advanceLeaveDays === 1 ? 'day' : 'days'}
                  </span>
                </p>
                <p className="text-[10px] text-amber-700/80 mt-0.5">Taken / Upcoming</p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Leaves Taken</p>
                <p className="text-xl font-extrabold text-slate-800 mt-0.5">
                  {data.leavesTakenDays}{' '}
                  <span className="text-[11px] font-semibold text-slate-500">
                    {data.leavesTakenDays === 1 ? 'day' : 'days'}
                  </span>
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">Approved Past</p>
              </div>

              <div className="rounded-xl border border-purple-200/70 bg-purple-50/40 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-purple-800">Holidays Worked</p>
                <p className="text-xl font-extrabold text-purple-700 mt-0.5">
                  {data.holidaysWorkedCount}{' '}
                  <span className="text-[11px] font-semibold text-purple-700/70">
                    {data.holidaysWorkedCount === 1 ? 'day' : 'days'}
                  </span>
                </p>
                <p className="text-[10px] text-purple-700/80 mt-0.5">Sundays &amp; Public</p>
              </div>
            </div>

            {(data.owedHolidayDates.length > 0 || data.upcomingLeaves.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                {data.owedHolidayDates.length > 0 && (
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/30 p-2.5 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                      <CalendarHeart className="h-3 w-3" /> Earned Comp-Off Dates
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {data.owedHolidayDates.slice(0, 5).map((h) => (
                        <Badge
                          key={h.date}
                          variant="outline"
                          className="text-[10px] bg-white border-emerald-200 text-emerald-800 font-semibold"
                        >
                          <Sparkles className="h-2.5 w-2.5 mr-1 text-emerald-600" />
                          {fmtShort(h.date)} • {h.holidayName}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {data.upcomingLeaves.length > 0 && (
                  <div className="rounded-xl border border-amber-100 bg-amber-50/30 p-2.5 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                      <CalendarClock className="h-3 w-3" /> Advance / Upcoming Leaves
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {data.upcomingLeaves.slice(0, 5).map((lv) => (
                        <Badge
                          key={lv.id}
                          variant="outline"
                          className="text-[10px] bg-white border-amber-200 text-amber-800 font-semibold"
                        >
                          {lv.startDate === lv.endDate || !lv.endDate
                            ? fmtShort(lv.startDate)
                            : `${fmtShort(lv.startDate)} → ${fmtShort(lv.endDate)}`}{' '}
                          • {lv.requestType} ({lv.days}d)
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
