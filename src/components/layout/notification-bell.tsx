'use client';

import { useMemo, useState, useEffect } from 'react';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useCollection, useValue, useFirestore, useMemoFirebase } from '@/firebase';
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

  useEffect(() => {
    const storedTimestamp = localStorage.getItem('lastNotificationCheck');
    if (storedTimestamp) {
      setLastChecked(new Date(parseInt(storedTimestamp, 10)));
    }
  }, []);
  
  const ticketsQuery = useMemoFirebase(() => {
    if (!firestore || !profile || profile.role === 'client') return null;
    return query(collection(firestore, 'tickets'), where('assignedToUids', 'array-contains', profile.uid));
  }, [firestore, profile]);
  const { data: assignedTickets } = useCollection<Ticket>(ticketsQuery);

  const appointmentsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    return query(collection(firestore, 'appointments'), where('memberUids', 'array-contains', profile.uid));
  }, [firestore, profile]);
  const { data: userAppointments } = useCollection<Appointment>(appointmentsQuery);

  const siteVisitsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    return query(collection(firestore, 'site-visits'), where('memberUids', 'array-contains', profile.uid));
  }, [firestore, profile]);
  const { data: userSiteVisits } = useCollection<SiteVisit>(siteVisitsQuery);

  const leaveRequestsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    return query(collection(firestore, 'leave-requests'), where('userId', '==', profile.uid));
  }, [firestore, profile]);
  const { data: userLeaveRequests } = useCollection<LeaveRequest>(leaveRequestsQuery);

  const notifications = useMemo(() => {
    if (!profile) return [];
    const allNotifications: any[] = [];
    
    // Ticket assignments
    (assignedTickets || []).forEach(ticket => {
        allNotifications.push({
            id: `ticket-${ticket.id}`,
            type: 'Ticket Assigned',
            title: ticket.title,
            description: `Assigned to you`,
            createdAt: ticket.updatedAt || ticket.createdAt,
            url: `/tickets/${ticket.id}`
        });
    });

    // Appointment invitations
    (userAppointments || []).forEach(appt => {
         allNotifications.push({
            id: `appt-${appt.id}`,
            type: 'Appointment',
            title: appt.title,
            description: `You were added to an appointment`,
            createdAt: appt.createdAt,
            url: `/appointment/${appt.id}/edit`
        });
    });
    
    // Site Visit invitations
    (userSiteVisits || []).forEach(visit => {
         allNotifications.push({
            id: `visit-${visit.id}`,
            type: 'Site Visit',
            title: visit.title,
            description: `You were added to a site visit`,
            createdAt: visit.createdAt,
            url: `/site-visit/${visit.id}/edit`
        });
    });

    // Leave request updates
    (userLeaveRequests || []).forEach(req => {
        if(req.updatedAt && req.updatedAt !== req.requestedAt) {
            allNotifications.push({
                id: `leave-${req.id}`,
                type: 'Leave Request',
                title: `Status updated to ${req.status}`,
                description: `For leave from ${req.startDate} to ${req.endDate}`,
                createdAt: req.updatedAt,
                url: `/attendance/manage-leaves/${req.id}`
            });
        }
    });

    return allNotifications.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 10);
  }, [assignedTickets, userAppointments, userSiteVisits, userLeaveRequests, profile]);

  const unreadCount = useMemo(() => {
    if (!lastChecked) return notifications.length;
    return notifications.filter(n => new Date(n.createdAt) > lastChecked).length;
  }, [notifications, lastChecked]);

  const handleOpenChange = (open: boolean) => {
    if (!open && unreadCount > 0) {
      const newTimestamp = Date.now();
      localStorage.setItem('lastNotificationCheck', newTimestamp.toString());
      setLastChecked(new Date(newTimestamp));
    }
  };

  // Only hide for clients
  if (!profile || profile.role === 'client') {
      return null;
  }
  
  return (
    <DropdownMenu onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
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
