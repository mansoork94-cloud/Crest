'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { Clock, LogIn, LogOut, Loader2, ChevronRight } from 'lucide-react';
import { collection, query, where } from 'firebase/firestore';
import { useAuth, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import type { TimeAttendance } from '@/lib/types';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const CHECKIN_CARD_ROLES = new Set([
  'sales',
  'supervisor',
  'project staff',
  'storekeeper',
  'office-staff',
]);

function formatShiftDuration(ms: number): string {
  if (ms <= 0 || Number.isNaN(ms)) return '0h 00m';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

function getBrowserCoords(): Promise<{ lat: number | null; lng: number | null }> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ lat: null, lng: null });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve({ lat: null, lng: null }),
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
  });
}

export function DashboardCheckInCard() {
  const { profile } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();

  const roleLower = String(profile?.role || '').trim().toLowerCase();
  const isEligible = CHECKIN_CARD_ROLES.has(roleLower);

  const [now, setNow] = useState<Date>(() => new Date());
  const [isPunching, setIsPunching] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const myAttendanceQuery = useMemoFirebase(() => {
    if (!firestore || !profile || !isEligible) return null;
    return query(collection(firestore, 'timeAttendance'), where('userId', '==', profile.uid));
  }, [firestore, profile, isEligible]);

  const { data: myAttendances } = useCollection<TimeAttendance>(myAttendanceQuery);

  const latestAttendance = useMemo(() => {
    if (!myAttendances || myAttendances.length === 0) return null;
    return [...myAttendances].sort(
      (a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime()
    )[0];
  }, [myAttendances]);

  const isCheckedIn = Boolean(latestAttendance && !latestAttendance.checkOutTime);

  if (!profile || !isEligible) return null;

  const handleCheckIn = async () => {
    setIsPunching(true);
    try {
      const { lat, lng } = await getBrowserCoords();
      const punchTime = new Date();
      const payload: Record<string, any> = {
        userId: profile.uid,
        date: format(punchTime, 'yyyy-MM-dd'),
        checkInTime: punchTime.toISOString(),
        checkOutTime: null,
      };
      if (lat !== null && lng !== null) {
        payload.checkInLatitude = lat;
        payload.checkInLongitude = lng;
      }

      const res = await fetch('/api/db/timeAttendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Unable to check in right now.');
      }
      window.dispatchEvent(
        new CustomEvent('db-mutation', {
          detail: { path: 'timeAttendance', action: 'add', data: json.data || payload },
        })
      );
      toast({
        title: 'Checked In',
        description: `Shift started at ${format(punchTime, 'hh:mm a')}.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Check-In Failed',
        description: err?.message || 'Unable to check in right now.',
      });
    } finally {
      setIsPunching(false);
    }
  };

  const handleCheckOut = async () => {
    if (!latestAttendance) return;
    const checkInMs = new Date(latestAttendance.checkInTime).getTime();
    if (!Number.isNaN(checkInMs) && Date.now() - checkInMs < 60 * 60 * 1000) {
      const oneHourLater = new Date(checkInMs + 60 * 60 * 1000);
      toast({
        variant: 'destructive',
        title: 'Minimum Shift Time',
        description: `Minimum 1 hour shift required. You can check out after ${format(oneHourLater, 'p')}.`,
      });
      return;
    }

    setIsPunching(true);
    try {
      const { lat, lng } = await getBrowserCoords();
      const punchTime = new Date();
      const updates: Record<string, any> = {
        checkOutTime: punchTime.toISOString(),
      };
      if (lat !== null && lng !== null) {
        updates.checkOutLatitude = lat;
        updates.checkOutLongitude = lng;
      }
      await apiUpdateDoc(`timeAttendance/${latestAttendance.id}`, updates);
      toast({
        title: 'Checked Out',
        description: `Shift ended at ${format(punchTime, 'hh:mm a')}.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Check-Out Failed',
        description: err?.message || 'Unable to check out right now.',
      });
    } finally {
      setIsPunching(false);
    }
  };

  return (
    <Card className="rounded-xl border border-emerald-200/70 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card">
      <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div
            className={cn(
              'h-12 w-12 rounded-2xl flex items-center justify-center shrink-0',
              isCheckedIn
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            )}
          >
            <Clock className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xl font-black tracking-tight text-gray-900 dark:text-foreground">
                {format(now, 'hh:mm:ss a')}
              </span>
              <Badge
                className={cn(
                  'text-[11px] font-bold',
                  isCheckedIn
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                )}
              >
                {isCheckedIn ? 'ON SHIFT' : 'OFF SHIFT'}
              </Badge>
            </div>
            <p className="text-xs text-gray-500 dark:text-muted-foreground mt-0.5">
              {format(now, 'EEEE, dd MMMM yyyy')}
              {isCheckedIn && latestAttendance && (
                <span className="ml-2 font-semibold text-emerald-700 dark:text-emerald-400">
                  • In since {format(new Date(latestAttendance.checkInTime), 'p')} (
                  {formatShiftDuration(now.getTime() - new Date(latestAttendance.checkInTime).getTime())})
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {isCheckedIn ? (
            <Button
              size="sm"
              variant="destructive"
              onClick={handleCheckOut}
              disabled={isPunching}
              className="rounded-xl font-bold h-10 px-5"
            >
              {isPunching ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <LogOut className="mr-1.5 h-4 w-4" />}
              Check Out (GPS)
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={handleCheckIn}
              disabled={isPunching}
              className="rounded-xl font-bold h-10 px-5 bg-[#2e5b3e] hover:bg-[#244931] text-white"
            >
              {isPunching ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <LogIn className="mr-1.5 h-4 w-4" />}
              Check In (GPS)
            </Button>
          )}
          <Button variant="outline" size="sm" asChild className="rounded-xl h-10 px-3.5 text-xs font-semibold">
            <Link href="/attendance">
              Attendance <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
