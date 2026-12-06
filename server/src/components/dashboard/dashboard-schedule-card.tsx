'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRealtimeSubscription } from '@/lib/realtime-client';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CalendarDays, Clock, ChevronRight, Users, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DailyScheduleItem {
  category: string;
  itemId: string;
  title: string;
  subtitle?: string;
  time?: string | null;
  note?: string | null;
  teammates?: string;
  status?: string | null;
  isCompleted?: boolean;
}

interface DailyScheduleResponse {
  date: string;
  isToday: boolean;
  dayStatus?: string | null;
  offDayNote?: string | null;
  items: DailyScheduleItem[];
}

export function DashboardScheduleCard() {
  const [data, setData] = useState<DailyScheduleResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDaily = useCallback(() => {
    fetch('/api/schedule/my-daily', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) setData(json);
      })
      .catch(() => {})
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadDaily();
  }, [loadDaily]);

  useRealtimeSubscription(['schedules', 'projects', 'amcs', 'troubleshooting', 'generalTasks', 'siteVisits', 'inspections', 'holidays'], () => {
    loadDaily();
  });

  if (loading) return null;

  const items = data?.items || [];
  const hasContent = items.length > 0 || Boolean(data?.dayStatus);

  return (
    <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card">
      <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3 px-4 sm:px-5 flex flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-[#52ab76]" />
          <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
            Schedule
          </CardTitle>
          {items.length > 0 && (
            <Badge className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-[#52ab76] text-white">
              {items.length}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {data?.date && (
            <Badge
              variant="outline"
              className="text-[10px] font-bold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80"
            >
              {data.date}
            </Badge>
          )}
          <Button variant="ghost" size="sm" asChild className="h-7 text-xs text-[#2e5b3e] hover:bg-emerald-50 px-2">
            <Link href="/schedule">
              Open <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-4">
        {data?.dayStatus && (
          <div className="mb-3 rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-sky-900">
            <span className="font-bold">{data.dayStatus}</span>
            {data.offDayNote ? <span className="ml-1.5 text-sky-800">• {data.offDayNote}</span> : null}
          </div>
        )}

        {!hasContent ? (
          <p className="text-xs text-muted-foreground italic">
            No schedule assigned for {data?.date || 'today'}.
          </p>
        ) : items.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {items.map((item, idx) => (
              <div
                key={`${item.category}-${item.itemId}-${idx}`}
                className={cn(
                  'p-3 rounded-xl border space-y-1 transition-colors',
                  item.isCompleted
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-gray-100 bg-[#fafcfb]'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className="text-[9px] font-extrabold uppercase bg-emerald-50 text-[#2e5b3e] border-emerald-200">
                      {item.category}
                    </Badge>
                    {item.isCompleted && (
                      <Badge className="text-[9px] font-extrabold uppercase bg-emerald-600 hover:bg-emerald-600 text-white px-1.5 py-0 gap-0.5">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {item.status || 'Resolved'}
                      </Badge>
                    )}
                  </div>
                  {item.time && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">
                      <Clock className="h-3 w-3" /> {item.time}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {item.isCompleted && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  )}
                  <p
                    className={cn(
                      'text-xs font-bold line-clamp-1',
                      item.isCompleted ? 'text-emerald-900 line-through decoration-emerald-500/60' : 'text-gray-900'
                    )}
                  >
                    {item.title}
                  </p>
                </div>
                {item.subtitle && (
                  <p className="text-[11px] text-gray-500 line-clamp-1">{item.subtitle}</p>
                )}
                {item.teammates && (
                  <p className="text-[10px] text-[#2e5b3e] font-semibold flex items-center gap-1 line-clamp-1">
                    <Users className="h-3 w-3 shrink-0" /> {item.teammates}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
