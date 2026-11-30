'use client';

import { useMemo, useState, useEffect } from 'react';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import type { Ticket, Appointment, SiteVisit, LeaveRequest } from '@/lib/types';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';

export default function NotificationBell() {
  const { profile } = useAuth();
  const firestore = useFirestore();
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const storedTimestamp = localStorage.getItem('lastNotificationCheck');
    if (storedTimestamp) {
      setLastChecked(new Date(parseInt(storedTimestamp, 10)));
    }
  }, []);
  
  const profileUid = profile?.uid || (profile as any)?.id;

  const ticketsQuery = useMemoFirebase(() => {
    if (!firestore || !profile || !profileUid || profile.role === 'client') return null;
    return query(collection(firestore, 'tickets'), where('assignedToUids', 'array-contains', profileUid));
  }, [firestore, profile, profileUid]);
  const { data: assignedTickets } = useCollection<Ticket>(ticketsQuery);

  const appointmentsQuery = useMemoFirebase(() => {
    if (!firestore || !profile || !profileUid || profile.role === 'client') return null;
    return query(collection(firestore, 'appointments'), where('memberUids', 'array-contains', profileUid));
  }, [firestore, profile, profileUid]);
  const { data: assignedAppointments } = useCollection<Appointment>(appointmentsQuery);

  const siteVisitsQuery = useMemoFirebase(() => {
    if (!firestore || !profile || !profileUid || profile.role === 'client') return null;
    return query(collection(firestore, 'siteVisits'), where('memberUids', 'array-contains', profileUid));
  }, [firestore, profile, profileUid]);
  const { data: assignedSiteVisits } = useCollection<SiteVisit>(siteVisitsQuery);

  const leavesQuery = useMemoFirebase(() => {
    if (!firestore || !profile || profile.role !== 'admin') return null;
    return query(collection(firestore, 'leaveRequests'), where('status', '==', 'pending'));
  }, [firestore, profile]);
  const { data: pendingLeaves } = useCollection<LeaveRequest>(leavesQuery);

  const notifications = useMemo(() => {
    const list: Array<{ id: string; title: string; description: string; createdAt: string; type: string; url: string }> = [];

    assignedTickets?.forEach(t => {
      list.push({
        id: `ticket-${t.id}`,
        title: t.title,
        description: `Priority: ${t.priority} • Status: ${t.status}`,
        createdAt: t.createdAt || new Date().toISOString(),
        type: 'Ticket',
        url: `/tickets`
      });
    });

    assignedAppointments?.forEach(a => {
      list.push({
        id: `appointment-${a.id}`,
        title: a.title,
        description: `Date: ${a.date} at ${a.time}`,
        createdAt: a.createdAt || new Date().toISOString(),
        type: 'Engagement',
        url: `/appointment`
      });
    });

    assignedSiteVisits?.forEach(v => {
      list.push({
        id: `visit-${v.id}`,
        title: v.title,
        description: `Date: ${v.date} at ${v.time}`,
        createdAt: v.createdAt || new Date().toISOString(),
        type: 'Site Visit',
        url: `/site-visit`
      });
    });

    if (profile?.role === 'admin') {
      pendingLeaves?.forEach(l => {
        list.push({
          id: `leave-${l.id}`,
          title: `Leave Request: ${l.userName}`,
          description: `${l.startDate} to ${l.endDate} (${l.reason})`,
          createdAt: l.requestedAt || new Date().toISOString(),
          type: 'Leave',
          url: `/hr-leave`
        });
      });
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [assignedTickets, assignedAppointments, assignedSiteVisits, pendingLeaves, profile]);

  const unreadCount = useMemo(() => {
    if (!lastChecked) return notifications.length;
    return notifications.filter(n => new Date(n.createdAt) > lastChecked).length;
  }, [notifications, lastChecked]);

  const handleOpenChange = (open: boolean) => {
    if (open) {
      const newTimestamp = Date.now();
      localStorage.setItem('lastNotificationCheck', newTimestamp.toString());
      setLastChecked(new Date(newTimestamp));
    }
  };

  // Guard hydration and hide for clients
  if (!mounted) {
    return (
      <Button variant="ghost" size="icon" className="relative h-8 w-8 hover:bg-primary/10 transition-colors opacity-50" disabled>
        <Bell className="h-5 w-5 text-foreground/70" />
      </Button>
    );
  }

  if (!profile || profile.role === 'client') {
    return null;
  }
  
  return (
    <DropdownMenu onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild id="notification-bell-trigger">
        <Button variant="ghost" size="icon" className="relative h-8 w-8 hover:bg-primary/10 transition-colors">
          <Bell className="h-5 w-5 text-foreground/70" />
          {unreadCount > 0 && (
            <Badge variant="destructive" className="absolute -top-1 -right-1 h-4 min-w-[1rem] p-0 flex items-center justify-center text-[10px] font-black border-2 border-background">
              {unreadCount}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80" align="end">
        <DropdownMenuLabel className="font-headline font-bold text-xs uppercase tracking-widest text-primary">Notifications</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="max-h-[400px] overflow-y-auto">
            {notifications.length > 0 ? (
            notifications.map(notification => (
                <DropdownMenuItem key={notification.id} asChild className="p-3 cursor-pointer">
                <Link href={notification.url} className="flex flex-col items-start gap-1">
                    <div className="flex justify-between items-center w-full">
                        <span className="text-[10px] font-black uppercase text-primary/70">{notification.type}</span>
                        <span className="text-[9px] text-muted-foreground">{formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}</span>
                    </div>
                    <p className="font-bold text-sm leading-tight line-clamp-1">{notification.title}</p>
                    <p className="text-xs text-muted-foreground line-clamp-1">{notification.description}</p>
                </Link>
                </DropdownMenuItem>
            ))
            ) : (
            <div className="p-8 text-center">
                <Bell className="h-8 w-8 text-muted-foreground/20 mx-auto mb-2" />
                <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Inbox Clear</p>
                <p className="text-[10px] text-muted-foreground/60 mt-1">No new activity detected.</p>
            </div>
            )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
