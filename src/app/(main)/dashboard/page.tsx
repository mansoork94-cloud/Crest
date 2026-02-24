'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useAuth, updateDocumentNonBlocking, useDoc } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import type { Client, AMC, Appointment, SiteVisit, ProjectHandover, Ticket, TicketStatus, Layout, CompanyProfile, DashboardSettings, PurchaseRequest, PurchaseRequestStatus, LeaveRequest, LeaveRequestStatus, UserProfile, AnimationType, Meeting, Schedule, GeneralTask, Inspection, Troubleshooting } from '@/lib/types';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { FolderKanban, AlertTriangle, CheckCircle2, Building, ArrowRight, Calendar, CalendarPlus, MapPin, ClipboardList, Clock, LifeBuoy, CheckCheck, Wrench, AlertCircle as AlertCircleIcon, Settings, Edit, Maximize, Minimize, UserPlus, UserCog, Video, ClipboardCheck, Moon, ShieldQuestion, ListTodo } from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { Table, TableBody, TableCell, TableRow, TableHeader, TableHead } from '@/components/ui/table';
import { format, formatDistanceToNow, subDays, startOfDay } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import HandoverNotification from '@/components/dashboard/handover-notification';
import { useRouter } from 'next/navigation';
import { cn, formatTime12h } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Responsive, WidthProvider } from 'react-grid-layout';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useSidebar } from '@/components/ui/sidebar';
import { Separator } from '@/components/ui/separator';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import AdminHandoverNotification from '@/components/dashboard/admin-handover-notification';
import DeclinedHandoverNotification from '@/components/dashboard/declined-handover-notification';

const ResponsiveGridLayout = WidthProvider(Responsive);

const statusColors: Record<TicketStatus, string> = {
    Open: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Resolved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Closed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

const purchaseStatusColors: Record<PurchaseRequestStatus, string> = {
    Pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Approved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Rejected: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
    Ordered: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    Completed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

const leaveStatusColors: Record<LeaveRequestStatus, string> = {
    Pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Approved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Rejected: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};

type SettingsKeys = keyof Omit<DashboardSettings, 'layouts_1' | 'layouts_2' | 'activeLayout' | 'widgetAnimations' | 'groupTaskHistoryColumns' | 'siteDetailsCameraColumns' | 'siteDetailsNvrColumns' | 'siteDetailsOtherDeviceColumns' | 'troubleshootingColumns' | 'meetingColumns' | 'generalTaskColumns' | 'siteDetailsColumns'>;

const dashboardItems: { key: SettingsKeys; label: string; description: string }[] = [
    { key: 'showTotalProjects', label: 'Total Projects Card', description: 'Shows a card with the total number of projects.'},
    { key: 'showClients', label: 'Clients Card', description: 'Shows a card with the total number of clients.'},
    { key: 'showOverdueTasks', label: 'Overdue Tasks Card', description: 'Shows a card with the count of overdue tasks.'},
    { key: 'showOpenTickets', label: 'Open Tickets Card', description: 'Shows a card with the number of open tickets.'},
    { key: 'showHoursLogged', label: 'Hours Logged Card', description: 'Shows a card with the total hours logged.'},
    { key: 'showRecentActivity', label: 'Recent Activity', description: 'Shows a feed of recent system activities.'},
    { key: 'showUpcomingSchedule', label: 'Upcoming Schedule', description: 'Shows a list of upcoming scheduled items.'},
    { key: 'showActiveProjects', label: 'Active Projects Table', description: 'Shows a table of active projects.'},
    { key: 'showAllTickets', label: 'Tickets Table', description: 'Shows a table of the most recent tickets.'},
    { key: 'showRecentRequests', label: 'Recent Requests', description: 'Shows a feed of new signups, leave requests, etc.' },
    { key: 'showLiveFeed', label: 'Live Feed', description: 'Shows a live feed of all application updates.' }
];

const animations: { value: AnimationType; label: string }[] = [
    { value: 'none', label: 'None' },
    { value: 'scroll-up', label: 'Scroll Up' },
    { value: 'scroll-down', label: 'Scroll Down' },
    { value: 'scroll-left', label: 'Scroll Left' },
    { value: 'pulse', label: 'Pulse' },
];

export default function DashboardPage() {
  const { profile, setProfile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const [now, setNow] = useState(new Date());

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<DashboardSettings>({});
  const [widgetAnimations, setWidgetAnimations] = useState<{ [key: string]: AnimationType }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isEditLayout, setIsEditLayout] = useState(false);
  const { open, toggleSidebar } = useSidebar();
  
  const [currentLayouts, setCurrentLayouts] = useState<{[key: string]: Layout[]}>();
  const [activeLayoutSlot, setActiveLayoutSlot] = useState<'layout_1' | 'layout_2'>('layout_1');


  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
      if (profile?.dashboardSettings) {
          const initialSettings: DashboardSettings = {};
          for (const item of dashboardItems) {
              initialSettings[item.key] = profile.dashboardSettings[item.key] ?? true;
          }
          setSettings(initialSettings);
          if (profile.dashboardSettings.widgetAnimations) {
            setWidgetAnimations(profile.dashboardSettings.widgetAnimations);
          }
      } else {
          const defaultSettings: DashboardSettings = {};
          dashboardItems.forEach(item => defaultSettings[item.key as keyof DashboardSettings] = true);
          setSettings(defaultSettings);
      }
  }, [profile]);
  
  useEffect(() => {
    if (profile?.dashboardSettings) {
        const settings = profile.dashboardSettings;
        const activeSlot = settings.activeLayout || 'layout_1';
        setActiveLayoutSlot(activeSlot);
        
        let layoutsToLoad;
        if (activeSlot === 'layout_1') {
            layoutsToLoad = settings.layouts_1 || settings.layouts;
        } else {
            layoutsToLoad = settings.layouts_2;
        }
        setCurrentLayouts(layoutsToLoad);
    }
  }, [profile?.dashboardSettings]);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const amcsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'amcs');
  }, [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

  const troubleshootingsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'troubleshooting');
  }, [firestore]);
  const { data: troubleshootings, isLoading: isTroubleshootingsLoading } = useCollection<Troubleshooting>(troubleshootingsCollection);

  const appointmentsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    const baseQuery = collection(firestore, 'appointments');
    if (profile.role === 'admin' || profile.role === 'manager') {
        return baseQuery;
    }
    return query(baseQuery, where('memberUids', 'array-contains', profile.uid));
  }, [firestore, profile]);
  const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsQuery);

  const meetingsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    const baseQuery = collection(firestore, 'meetings');
    if (profile.role === 'admin' || profile.role === 'manager') {
        return baseQuery;
    }
    return query(baseQuery, where('memberUids', 'array-contains', profile.uid));
  }, [firestore, profile]);
  const { data: meetings, isLoading: isMeetingsLoading } = useCollection<Meeting>(meetingsQuery);

  const siteVisitsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    const baseQuery = collection(firestore, 'site-visits');
    if (profile.role === 'admin' || profile.role === 'manager') {
        return baseQuery;
    }
    return query(baseQuery, where('memberUids', 'array-contains', profile.uid));
  }, [firestore, profile]);
  const { data: allSiteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsQuery);
  
  const ticketsQuery = useMemoFirebase(() => {
      if (!firestore || !profile) return null;
      const baseQuery = collection(firestore, 'tickets');

      if (profile.role === 'admin' || profile.role === 'manager') {
          return baseQuery;
      }
      if (profile.role === 'client') {
          if (!profile.clientId) return null;
          return query(baseQuery, where('clientId', '==', profile.clientId));
      }
      return query(baseQuery, where('assignedToUids', 'array-contains', profile.uid));
  }, [firestore, profile]);
  const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsQuery);
  
  const purchaseRequestsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'purchase-requests');
  }, [firestore]);
  const { data: purchaseRequests, isLoading: isPurchaseRequestsLoading } = useCollection<PurchaseRequest>(purchaseRequestsCollection);

  const leaveRequestsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'leave-requests');
  }, [firestore]);
  const { data: leaveRequests, isLoading: isLeaveRequestsLoading } = useCollection<LeaveRequest>(leaveRequestsCollection);
  
  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isAllUsersLoading } = useCollection<UserProfile>(usersCollection);

  const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
  const { data: allSchedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

  const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
  const { data: allGeneralTasks, isLoading: isGeneralTasksLoading } = useCollection<GeneralTask>(generalTasksCollection);

  const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
  const { data: allInspections, isLoading: isInspectionsLoading } = useCollection<Inspection>(inspectionsCollection);

  const isAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin';
  }, [profile]);
  
  const isManager = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'manager';
  }, [profile]);


  const handoversQuery = useMemoFirebase(() => {
    if (!firestore || !profile || profile.role !== 'client') return null;
    return query(collection(firestore, 'handovers'), where('representativeUid', '==', profile.uid), where('status', '==', 'pending'));
  }, [firestore, profile]);
  const { data: pendingHandovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversQuery);
  
  const allHandoversQuery = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return collection(firestore, 'handovers');
  }, [firestore, isAdmin]);
  const { data: allHandoversData, isLoading: isAllHandoversLoading } = useCollection<ProjectHandover>(allHandoversQuery);

  const acceptedHandovers = useMemo(() => {
    return (allHandoversData || []).filter(h => h.status === 'accepted');
  }, [allHandoversData]);

  const declinedHandovers = useMemo(() => {
    return (allHandoversData || []).filter(h => h.status === 'declined');
  }, [allHandoversData]);

  const adminRecentActivities = useMemo(() => {
    const activities: any[] = [];
    if (!isAdmin) return activities;

    const lastCleared = profile?.lastClearedActivityTimestamp ? new Date(profile.lastClearedActivityTimestamp) : new Date(0);

    // Handovers
    (allHandoversData || [])
      .filter(h => h.status === 'accepted' || h.status === 'declined')
      .forEach(handover => {
        const activityDate = new Date(handover.requestedAt);
         if (activityDate > lastCleared) {
            activities.push({
              id: `handover-${handover.id}`,
              type: 'Handover',
              title: `Handover ${handover.status} for ${handover.projectName}`,
              description: `By ${handover.representativeName}`,
              timestamp: handover.requestedAt,
              link: `/projects/${handover.projectId}`,
              status: handover.status,
            });
         }
      });
      
    // New Projects
    (projects || [])
        .filter(p => p.createdAt)
        .forEach(project => {
            const activityDate = new Date(project.createdAt!);
            if (activityDate > lastCleared) {
                activities.push({
                    id: `project-${project.id}`,
                    type: 'Project',
                    title: `New project created: ${project.name}`,
                    description: `Client: ${project.clientName}`,
                    timestamp: project.createdAt!,
                    link: `/projects/${project.id}`,
                });
            }
        });

    // New Tickets
    (tickets || [])
        .forEach(ticket => {
            const activityDate = new Date(ticket.createdAt);
            if (activityDate > lastCleared) {
                activities.push({
                    id: `ticket-${ticket.id}`,
                    type: 'Ticket',
                    title: `New ticket: ${ticket.title}`,
                    description: `From ${ticket.clientName}`,
                    timestamp: ticket.createdAt,
                    link: `/tickets/${ticket.id}`,
                });
            }
        });

    return activities
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 7);
  }, [allHandoversData, projects, tickets, profile?.lastClearedActivityTimestamp, isAdmin]);

  const isLoading = isProjectsLoading || isClientsLoading || isAmcsLoading || isAppointmentsLoading || isAuthLoading || isSiteVisitsLoading || isHandoversLoading || isAllHandoversLoading || isTicketsLoading || isCompanyProfileLoading || isPurchaseRequestsLoading || isLeaveRequestsLoading || isAllUsersLoading || isMeetingsLoading || isSchedulesLoading || isGeneralTasksLoading || isInspectionsLoading || isTroubleshootingsLoading;

  const liveFeedActivities = useMemo(() => {
    if (isLoading || !isAdmin) return [];
    const activities: any[] = [];
    const twentyFourHoursAgo = subDays(new Date(), 1);

    // Project updates
    (projects || []).forEach(p => {
        if (p.updatedAt && new Date(p.updatedAt) > twentyFourHoursAgo) {
            activities.push({
                id: `project-update-${p.id}`,
                type: 'Project Update',
                title: `Project '${p.name}' was updated`,
                description: `Client: ${p.clientName}`,
                timestamp: p.updatedAt,
                link: `/projects/${p.id}`,
                icon: <FolderKanban className="h-4 w-4 text-blue-500"/>
            });
        }
    });

    // New AMCs
    (amcs || []).forEach(a => {
        if (a.createdAt && new Date(a.createdAt) > twentyFourHoursAgo) {
            activities.push({
                id: `amc-new-${a.id}`,
                type: 'New AMC',
                title: `New AMC created for ${a.clientName}`,
                description: a.name,
                timestamp: a.createdAt,
                link: `/amc/${a.id}`,
                icon: <Wrench className="h-4 w-4 text-orange-500"/>
            });
        }
    });
    
    // Appointments
     (appointments || []).forEach(a => {
        if (a.createdAt && new Date(a.createdAt) > twentyFourHoursAgo) {
            activities.push({
                id: `appt-new-${a.id}`,
                type: 'New Appointment',
                title: `Appointment created: ${a.title}`,
                description: `With ${a.clientName || 'internal'}`,
                timestamp: a.createdAt,
                link: `/appointment/${a.id}/edit`,
                icon: <CalendarPlus className="h-4 w-4 text-purple-500"/>
            });
        }
    });

    // Meetings
    (meetings || []).forEach(m => {
        if (m.createdAt && new Date(m.createdAt) > twentyFourHoursAgo) {
            activities.push({
                id: `meeting-new-${m.id}`,
                type: 'New Meeting',
                title: `Meeting created: ${m.title}`,
                description: `With ${m.clientName || 'internal'}`,
                timestamp: m.createdAt,
                link: `/meeting/${m.id}/edit`,
                icon: <Video className="h-4 w-4 text-cyan-500"/>
            });
        }
    });

    // Site Visits
    (allSiteVisits || []).forEach(sv => {
        if (sv.createdAt && new Date(sv.createdAt) > twentyFourHoursAgo) {
             activities.push({
                id: `sv-new-${sv.id}`,
                type: 'New Site Visit',
                title: `Site Visit created: ${sv.title}`,
                description: `For ${sv.clientName || 'internal'}`,
                timestamp: sv.createdAt,
                link: `/site-visit/${sv.id}/edit`,
                icon: <MapPin className="h-4 w-4 text-teal-500"/>
            });
        }
    });
    
    // Tickets
    (tickets || []).forEach(t => {
        if (t.updatedAt && new Date(t.updatedAt) > twentyFourHoursAgo) {
             activities.push({
                id: `ticket-update-${t.id}`,
                type: 'Ticket Update',
                title: `Ticket '${t.title}' updated`,
                description: `Status: ${t.status}`,
                timestamp: t.updatedAt,
                link: `/tickets/${t.id}`,
                icon: <LifeBuoy className="h-4 w-4 text-yellow-500"/>
            });
        }
    });

    // New Users & Status Changes
    (allUsers || []).forEach(u => {
      const createdAtTime = u.createdAt ? new Date(u.createdAt).getTime() : 0;
      const updatedAtTime = u.updatedAt ? new Date(u.updatedAt).getTime() : 0;
      
      const twentyFourHoursAgoTime = twentyFourHoursAgo.getTime();
      const isRecentCreation = createdAtTime > twentyFourHoursAgoTime;
      const isRecentUpdate = updatedAtTime > twentyFourHoursAgoTime;
      
      const wasJustCreated = Math.abs(updatedAtTime - createdAtTime) < 60000;

      if (isRecentUpdate && !wasJustCreated && u.status !== 'active') {
        activities.push({
            id: `user-update-${u.uid}`,
            type: 'User Update',
            title: `User status for ${u.displayName || u.email} is now ${u.status}`,
            description: ``,
            timestamp: u.updatedAt!,
            link: `/users/${u.uid}/edit`,
            icon: <UserCog className="h-4 w-4 text-orange-500"/>
        });
      } else if (isRecentCreation) {
        activities.push({
          id: `user-new-${u.uid}`,
          type: 'New User',
          title: `New user signed up: ${u.displayName || u.email}`,
          description: `Role: ${u.role}, Status: ${u.status}`,
          timestamp: u.createdAt!,
          link: `/users/${u.uid}/edit`,
          icon: <UserPlus className="h-4 w-4 text-indigo-500"/>
        });
      }
    });

    return activities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  }, [isLoading, isAdmin, projects, amcs, appointments, allSiteVisits, tickets, allUsers, meetings]);

  const allTasks = useMemo(() => {
    if (!projects) return [];
    return projects.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []);
  }, [projects]);

  const totalTasks = allTasks?.length || 0;
  const completedTasks = allTasks?.filter(t => t.status === 'Done').length || 0;
  const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
  const overdueTasks = allTasks?.filter(t => new Date(t.dueDate) < now && t.status !== 'Done').length || 0;
  
  const upcomingVisits = useMemo(() => {
    if (!amcs || !isAdmin) return [];
    const today = new Date();
    const allVisits = amcs.flatMap(amc =>
      (amc.ppmVisits || []).map(visit => ({ ...visit, clientName: amc.clientName, amcId: amc.id }))
    );
    return allVisits
      .filter(visit => visit.status === 'Scheduled' && new Date(visit.scheduledDate) >= today)
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
  }, [amcs, isAdmin]);
  
  const upcomingAppointments = useMemo(() => {
    if (!appointments || !profile) return [];
    const today = new Date();

    const userAppointments = (isAdmin || isManager)
        ? appointments
        : appointments.filter(appt => appt.memberUids?.includes(profile.uid));

    return userAppointments
      .filter(appt => {
          const apptDate = new Date(`${appt.date}T${appt.time}`);
          return apptDate >= today && appt.status === 'unattended';
      })
      .sort((a, b) => new Date(`${a.date}T${a.time}`).getTime() - new Date(`${b.date}T${b.time}`).getTime());
  }, [appointments, profile, isAdmin, isManager]);

  const totalHoursLogged = useMemo(() => {
    if (!projects) return 0;
    return projects.reduce((total, project) => {
        const projectHours = (project.groupWorkLogs || []).reduce((sum, log) => sum + log.hours, 0);
        return total + projectHours;
    }, 0);
  }, [projects]);
  
  const openTickets = useMemo(() => {
    if (!tickets || !isAdmin) return [];
    return tickets.filter(t => t.status === 'Open' || t.status === 'In Progress');
  }, [tickets, isAdmin]);

  const myOpenTickets = useMemo(() => {
    if (!tickets || !profile) return [];

    let userTickets: Ticket[] = [];

    if (profile.role === 'admin' || profile.role === 'manager') {
      userTickets = tickets;
    } else if (profile.role === 'client') {
      if (profile.clientId) {
        userTickets = tickets.filter(t => t.clientId === profile.clientId);
      }
    } else if (profile.role === 'staff' || profile.role === 'sales') {
      userTickets = tickets.filter(t => t.assignedToUids?.includes(profile.uid));
    }

    return userTickets.filter(t => t.status === 'Open' || t.status === 'In Progress');
  }, [tickets, profile]);

  const clientRecentActivities = useMemo(() => {
    if (!tickets || !profile || profile.role !== 'client' || !profile.clientId) return [];
    
    const clientTickets = tickets.filter(t => t.clientId === profile.clientId);
    
    const sortedTickets = clientTickets
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 5);

    return sortedTickets.map(ticket => ({
        id: ticket.id,
        title: `Ticket "${ticket.title}" updated`,
        description: `Status is now ${ticket.status}.`,
        timestamp: ticket.updatedAt,
        link: `/tickets/${ticket.id}`
    }));
  }, [tickets, profile]);

  const todaysSchedulePlan = useMemo(() => {
    if (!allSchedules) return null;
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    return allSchedules.find(s => s.date === todayStr);
  }, [allSchedules]);

  const scheduleItems = useMemo(() => {
    if (isLoading) return [];
    
    const items: any[] = [];
    const today = startOfDay(new Date());

    // 1. Add explicitly saved assignments from the Daily Staff Plan
    if (todaysSchedulePlan && profile) {
        const assignments = todaysSchedulePlan.assignments || {};
        const times = todaysSchedulePlan.times || {};
        const notes = todaysSchedulePlan.notes || {};

        Object.entries(assignments).forEach(([category, entityAssignments]) => {
            Object.entries(entityAssignments).forEach(([entityId, uids]) => {
                if (uids.includes(profile.uid)) {
                    let title = "Task Assignment";
                    let link = "#";
                    let type = category;
                    let icon = <ClipboardList className="h-4 w-4 text-muted-foreground" />;

                    if (category === 'projects') {
                        const p = projects.find(proj => proj.id === entityId);
                        title = p?.name || "Project Work";
                        link = `/projects/${entityId}`;
                        type = "Project Work";
                        icon = <FolderKanban className="h-4 w-4 text-muted-foreground" />;
                    } else if (category === 'ppmVisits') {
                        const amc = amcs?.find(a => (a.ppmVisits || []).some(v => v.id === entityId));
                        const visit = amc?.ppmVisits?.find(v => v.id === entityId);
                        title = amc ? `${amc.clientName}: PPM Visit` : "PPM Visit";
                        link = amc ? `/amc/${amc.id}` : "#";
                        type = "PPM Visit";
                        icon = <Wrench className="h-4 w-4 text-muted-foreground" />;
                    } else if (category === 'meetings' || category === 'appointments') {
                        const m = [...(meetings || []), ...(appointments || [])].find(mtg => mtg.id === entityId);
                        title = m?.title || "Meeting/Appt";
                        link = m?.id.startsWith('meeting') ? `/meeting/${entityId}/edit` : `/appointment/${entityId}/edit`;
                        type = "Meeting";
                        icon = <Video className="h-4 w-4 text-muted-foreground" />;
                    } else if (category === 'siteVisits') {
                        const sv = allSiteVisits?.find(v => v.id === entityId);
                        title = sv?.title || "Site Visit";
                        link = `/site-visit/${entityId}/edit`;
                        type = "Site Visit";
                        icon = <MapPin className="h-4 w-4 text-muted-foreground" />;
                    } else if (category === 'tickets') {
                        const t = tickets?.find(tic => tic.id === entityId);
                        title = t?.title || "Support Ticket";
                        link = `/tickets/${entityId}`;
                        type = "Ticket";
                        icon = <LifeBuoy className="h-4 w-4 text-muted-foreground" />;
                    } else if (category === 'generalTasks') {
                        const gt = allGeneralTasks?.find(t => t.id === entityId);
                        title = gt?.title || "General Task";
                        link = `/general-tasks/${entityId}/edit`;
                        type = "General Task";
                        icon = <ClipboardList className="h-4 w-4 text-muted-foreground" />;
                    } else if (category === 'inspections') {
                        const ins = allInspections?.find(i => i.id === entityId);
                        title = ins?.title || "Inspection";
                        link = `/inspection/${entityId}/edit`;
                        type = "Inspection";
                        icon = <ClipboardCheck className="h-4 w-4 text-muted-foreground" />;
                    } else if (category === 'troubleshootings') {
                        const ts = troubleshootings?.find(t => t.id === entityId);
                        title = ts?.title || "Troubleshooting";
                        link = `/troubleshooting/${entityId}/edit`;
                        type = "Troubleshooting";
                        icon = <ShieldQuestion className="h-4 w-4 text-muted-foreground" />;
                    }

                    items.push({
                        key: `assigned-${category}-${entityId}`,
                        date: today,
                        type: type,
                        title: title,
                        context: notes[category]?.[entityId] || '',
                        timeAtSite: times[category]?.[entityId],
                        link: link,
                        icon: icon,
                        sortDate: today,
                        isDailyPlan: true
                    });
                }
            });
        });
    }

    // 2. Add automated scheduling based on due dates and system status
    if (profile && !isAdmin) {
        if (profile.role === 'staff' || profile.role === 'manager') {
            projects.forEach(project => {
                const upcomingTasks = (project.workScopes || [])
                    .flatMap(ws => ws.tasks)
                    .filter(task => {
                        const dueDate = new Date(task.dueDate);
                        return dueDate >= today && task.status !== 'Done';
                    });

                if (upcomingTasks.length > 0) {
                    const earliestDueDate = new Date(Math.min(...upcomingTasks.map(t => new Date(t.dueDate).getTime())));
                    // Only add if not already explicitly assigned in the daily plan today
                    if (!items.some(i => i.isDailyPlan && i.link === `/projects/${project.id}`)) {
                        items.push({
                            key: `project-tasks-${project.id}`,
                            date: earliestDueDate,
                            type: 'Project Tasks',
                            title: project.name,
                            context: `${upcomingTasks.length} upcoming task(s)`,
                            link: `/projects/${project.id}`,
                            sortDate: earliestDueDate,
                            icon: <FolderKanban className="h-4 w-4 text-muted-foreground" />
                        });
                    }
                }
            });
        }
        const userAppointments = appointments?.filter(appt => appt.memberUids?.includes(profile.uid));
        (userAppointments || []).forEach(appt => {
            const apptDateTime = new Date(`${appt.date}T${appt.time}`);
            if (apptDateTime >= today && appt.status === 'unattended') {
                if (!items.some(i => i.isDailyPlan && i.key === `assigned-meetings-${appt.id}`)) {
                    items.push({
                        key: `appt-${appt.id}`,
                        date: apptDateTime,
                        type: 'Appointment',
                        title: appt.title,
                        context: appt.clientName || 'N/A',
                        link: `/appointment/${appt.id}/edit`,
                        sortDate: apptDateTime,
                        icon: <CalendarPlus className="h-4 w-4 text-muted-foreground" />
                    });
                }
            }
        });
        const userSiteVisits = allSiteVisits?.filter(visit => visit.memberUids?.includes(profile.uid));
        (userSiteVisits || []).forEach(visit => {
            const visitDateTime = new Date(`${visit.date}T${visit.time}`);
            if (visitDateTime >= today && visit.status === 'planned') {
                if (!items.some(i => i.isDailyPlan && i.key === `assigned-siteVisits-${visit.id}`)) {
                    items.push({
                        key: `visit-${visit.id}`,
                        date: visitDateTime,
                        type: 'Site Visit',
                        title: visit.title,
                        context: visit.clientName || 'N/A',
                        link: `/site-visit/${visit.id}/edit`,
                        sortDate: visitDateTime,
                        icon: <MapPin className="h-4 w-4 text-muted-foreground" />
                    });
                }
            }
        });
    } else if (isAdmin) {
        (upcomingAppointments || []).slice(0,3).forEach(appt => items.push({
            key: `appt-${appt.id}`, sortDate: new Date(`${appt.date}T${appt.time}`), type: 'Appointment', title: appt.title, context: appt.clientName || 'N/A', link: `/appointment/${appt.id}/edit`, icon: <CalendarPlus className="h-4 w-4 text-muted-foreground" />
        }));
        (upcomingVisits || []).slice(0,3).forEach(visit => items.push({
            key: `ppm-${visit.id}`, sortDate: new Date(visit.scheduledDate), type: 'PPM Visit', title: `For ${visit.clientName}`, context: 'AMC', link: `/amc/${visit.amcId}`, icon: <Wrench className="h-4 w-4 text-muted-foreground" />
        }));
        (allSiteVisits?.filter(v => v.status === 'planned' && new Date(`${v.date}T${v.time}`) >= today) || []).slice(0,3).forEach(visit => items.push({
            key: `sv-${visit.id}`, sortDate: new Date(`${visit.date}T${visit.time}`) , type: 'Site Visit', title: visit.title, context: visit.clientName || 'N/A', link: `/site-visit/${visit.id}/edit`, icon: <MapPin className="h-4 w-4 text-muted-foreground" />
        }));
    }
    
    return items.sort((a, b) => {
        if (a.isDailyPlan && !b.isDailyPlan) return -1;
        if (!a.isDailyPlan && b.isDailyPlan) return 1;
        return a.sortDate.getTime() - b.sortDate.getTime();
    });

  }, [profile, projects, appointments, allSiteVisits, isLoading, isAdmin, amcs, upcomingAppointments, upcomingVisits, todaysSchedulePlan, meetings, allGeneralTasks, allInspections, tickets, troubleshootings]);
  
  const dailyPlanItems = useMemo(() => {
    if (!todaysSchedulePlan || !profile || isAdmin) return [];
    return scheduleItems.filter(item => item.isDailyPlan);
  }, [scheduleItems, todaysSchedulePlan, profile, isAdmin]);

  const activeProjects = useMemo(() => {
    if (!projects || !allHandoversData) return [];
    const filtered = projects.filter(p => {
       const handoverAccepted = (allHandoversData || []).some(h => h.projectId === p.id && (h.status === 'accepted' || h.status === 'acknowledged'));
       const allTasks = (p.workScopes || []).flatMap(ws => ws.tasks || []);
       if (allTasks.length === 0) return !handoverAccepted;
       const totalProjectQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
       const totalProjectQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
       const isComplete = totalProjectQuantity > 0 ? (totalProjectQuantityDone / totalProjectQuantity) * 100 : allTasks.every(t => t.status === 'Done');
       return !(isComplete && handoverAccepted);
    });

    return filtered.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [projects, allHandoversData]);

  const recentRequests = useMemo(() => {
    if (isLoading || !isAdmin) return [];
    const combined = [];

    (allUsers || [])
        .filter(u => u.status === 'disabled' && u.createdAt && u.updatedAt)
        .forEach(user => {
            const createdAt = new Date(user.createdAt!).getTime();
            const updatedAt = user.updatedAt ? new Date(user.updatedAt).getTime() : createdAt;
            
            if (updatedAt > createdAt + 60000) {
                 combined.push({
                    id: `disabled-user-${user.uid}`,
                    type: 'User Disabled',
                    title: user.displayName || user.email,
                    requestedBy: 'Admin',
                    status: 'Disabled',
                    timestamp: user.updatedAt!,
                    link: `/users/${user.uid}/edit`,
                });
            } else {
                 combined.push({
                    id: `user-${user.uid}`,
                    type: 'New Signup',
                    title: user.displayName || user.email,
                    requestedBy: user.displayName || user.email,
                    status: 'Pending Approval',
                    timestamp: user.createdAt!,
                    link: `/users/${user.uid}/edit`,
                });
            }
        });

    (leaveRequests || []).forEach(req => {
        combined.push({
            id: `leave-${req.id}`,
            type: 'Leave Request',
            title: `${req.userName} - ${req.reason.substring(0, 50)}...`,
            requestedBy: req.userName,
            status: req.status,
            timestamp: req.requestedAt,
            link: `/attendance/manage-leaves/${req.id}`,
        });
    });

    (purchaseRequests || []).forEach(req => {
        combined.push({
            id: `purchase-${req.id}`,
            type: 'Purchase Request',
            title: req.title,
            requestedBy: req.requestedByName,
            status: req.status,
            timestamp: req.createdAt,
            link: `/purchase-request/${req.id}`,
        });
    });
    
    return combined.sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  }, [allUsers, leaveRequests, purchaseRequests, isLoading, isAdmin]);

  const pendingItemsByType = useMemo(() => {
    if (!profile || isAdmin || profile.role === 'client') return [];
    
    const items = [];
    
    // 1. Support Tickets
    const pendingTickets = (tickets || []).filter(t => t.assignedToUids?.includes(profile.uid) && (t.status === 'Open' || t.status === 'In Progress'));
    if (pendingTickets.length > 0) {
        items.push({ 
            id: 'tickets', 
            label: 'Open Support Tickets', 
            count: pendingTickets.length, 
            link: '/tickets', 
            icon: <LifeBuoy className="h-4 w-4 text-blue-500" /> 
        });
    }

    // 2. Troubleshooting
    const pendingTS = (troubleshootings || []).filter(ts => (ts.memberUids?.includes(profile.uid) || ts.assistanceUids?.includes(profile.uid)) && (ts.status === 'Pending' || ts.status === 'In Progress'));
    if (pendingTS.length > 0) {
        items.push({ 
            id: 'troubleshooting', 
            label: 'Active Troubleshooting', 
            count: pendingTS.length, 
            link: '/troubleshooting', 
            icon: <ShieldQuestion className="h-4 w-4 text-orange-500" /> 
        });
    }

    // 3. Site Visits
    const pendingSV = (allSiteVisits || []).filter(sv => sv.memberUids?.includes(profile.uid) && sv.status === 'planned');
    if (pendingSV.length > 0) {
        items.push({ 
            id: 'site-visits', 
            label: 'Planned Site Visits', 
            count: pendingSV.length, 
            link: '/site-visit', 
            icon: <MapPin className="h-4 w-4 text-teal-500" /> 
        });
    }

    // 4. General Tasks
    const pendingGT = (allGeneralTasks || []).filter(gt => (gt.memberUids?.includes(profile.uid) || gt.assistanceUids?.includes(profile.uid)) && (gt.status === 'To-do' || gt.status === 'In Progress'));
    if (pendingGT.length > 0) {
        items.push({ 
            id: 'general-tasks', 
            label: 'Pending General Tasks', 
            count: pendingGT.length, 
            link: '/general-tasks', 
            icon: <ClipboardList className="h-4 w-4 text-indigo-500" /> 
        });
    }

    // 5. Inspections
    const pendingInsp = (allInspections || []).filter(i => i.inspectorUids?.includes(profile.uid) && (i.status === 'Scheduled' || i.status === 'In Progress'));
    if (pendingInsp.length > 0) {
        items.push({ 
            id: 'inspections', 
            label: 'Scheduled Inspections', 
            count: pendingInsp.length, 
            link: '/inspection', 
            icon: <ClipboardCheck className="h-4 w-4 text-green-500" /> 
        });
    }

    // 6. Meetings
    const pendingMeetings = [...(meetings || []), ...(appointments || [])].filter(m => m.memberUids?.includes(profile.uid) && (m.status === 'unattended' || m.status === 'postponed'));
    if (pendingMeetings.length > 0) {
        items.push({ 
            id: 'meetings', 
            label: 'Upcoming Meetings', 
            count: pendingMeetings.length, 
            link: '/meeting', 
            icon: <Video className="h-4 w-4 text-cyan-500" /> 
        });
    }

    return items;
  }, [profile, isAdmin, tickets, troubleshootings, allSiteVisits, allGeneralTasks, allInspections, meetings, appointments]);

  const dashboardSettings = useMemo(() => {
      const defaults = {
        showTotalProjects: true,
        showClients: true,
        showOverdueTasks: true,
        showOpenTickets: true,
        showHoursLogged: true,
        showRecentActivity: true,
        showUpcomingSchedule: true,
        showActiveProjects: true,
        showAllTickets: true,
        showRecentRequests: true,
        showLiveFeed: true,
      };
      return { ...defaults, ...(profile?.dashboardSettings || {}) };
  }, [profile]);

  const marqueeItems = useMemo(() => {
    if (!liveFeedActivities || liveFeedActivities.length === 0) return [];
    return liveFeedActivities.map(item => (
        <span key={item.id} className="mx-4 text-sm">
            <span className="font-semibold">{item.type}:</span> {item.title}
        </span>
    ));
  }, [liveFeedActivities]);
  
  const handleClearActivity = () => {
    if (!firestore || !profile) return;

    const newTimestamp = new Date().toISOString();
    const userDocRef = doc(firestore, 'users', profile.uid);

    updateDocumentNonBlocking(userDocRef, { lastClearedActivityTimestamp: newTimestamp });
    
    if(setProfile) {
        setProfile({ ...profile, lastClearedActivityTimestamp: newTimestamp });
    }
    
    toast({
        title: "Activity Cleared",
        description: "Your recent activity feed has been cleared."
    })
  };

    const onLayoutChange = (layout: Layout[], allLayouts: { [key: string]: Layout[] }) => {
        const sanitizedLayouts: { [key: string]: Layout[] } = {};
        for (const breakpoint in allLayouts) {
            sanitizedLayouts[breakpoint] = allLayouts[breakpoint].map(({ i, x, y, w, h, static: isStatic }) => ({
                i,
                x,
                y,
                w,
                h,
                static: isStatic || false,
            }));
        }
        setCurrentLayouts(sanitizedLayouts);
    };

    const handleSaveLayout = (slot: 'layout_1' | 'layout_2') => {
        if (isAuthLoading || !profile || !firestore || !currentLayouts) return;

        const userDocRef = doc(firestore, 'users', profile.uid);
        const keyToUpdate = slot === 'layout_1' ? 'dashboardSettings.layouts_1' : 'dashboardSettings.layouts_2';
        
        updateDocumentNonBlocking(userDocRef, {
            [keyToUpdate]: currentLayouts,
            'dashboardSettings.activeLayout': slot,
        });

        if (setProfile) {
            const newDashboardSettings = {
                ...(profile.dashboardSettings || {}),
                [slot === 'layout_1' ? 'layouts_1' : 'layouts_2']: currentLayouts,
                activeLayout: slot,
            };
            setProfile({ ...profile, dashboardSettings: newDashboardSettings });
        }
        
        toast({ title: `Layout Saved to ${slot === 'layout_1' ? 'Slot 1' : 'Slot 2'}` });
        setIsEditLayout(false);
    };

    const handleLoadLayout = (slot: 'layout_1' | 'layout_2') => {
        if (isAuthLoading || !profile || !firestore) return;
        
        if (isEditLayout) {
          toast({
            variant: "destructive",
            title: "Cannot Load Layout",
            description: "Please lock the layout before loading a different one.",
          });
          return;
        }

        const layoutToLoad = slot === 'layout_1' 
            ? profile.dashboardSettings?.layouts_1 
            : profile.dashboardSettings?.layouts_2;
        
        setCurrentLayouts(layoutToLoad);
        setActiveLayoutSlot(slot);

        const userDocRef = doc(firestore, 'users', profile.uid);
        updateDocumentNonBlocking(userDocRef, {
            'dashboardSettings.activeLayout': slot
        });

        if (setProfile) {
            const newDashboardSettings = {
                ...(profile.dashboardSettings || {}),
                activeLayout: slot,
            };
            setProfile({ ...profile, dashboardSettings: newDashboardSettings });
        }
        toast({ title: `Layout ${slot === 'layout_1' ? '1' : '2'} Loaded` });
    };

    const handleToggle = (key: SettingsKeys) => {
        setSettings(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const handleSaveChanges = () => {
        if (!firestore || !profile) return;
        setIsSaving(true);
        const userDocRef = doc(firestore, 'users', profile.uid);

        const newDashboardSettings = {
            ...profile.dashboardSettings,
            ...settings,
            widgetAnimations,
        };

        updateDocumentNonBlocking(userDocRef, { dashboardSettings: newDashboardSettings });
        if(setProfile) {
            setProfile({ ...profile, dashboardSettings: newDashboardSettings });
        }
        
        toast({
            title: 'Settings Saved',
            description: 'Your dashboard preferences have been updated.',
        });
        setIsSaving(false);
        setIsSettingsOpen(false);
    };

    const getAnimationClass = (widgetId: string) => {
      if (open) return '';
      const animationType = widgetAnimations?.[widgetId] || 'none';
  
      switch (animationType) {
        case 'scroll-up':
          return 'animate-marquee-up';
        case 'scroll-down':
          return 'animate-marquee-down';
        case 'scroll-left':
          return 'animate-marquee';
        case 'pulse':
          return 'animate-pulse';
        default:
          return '';
      }
    };

  const isUserOnOffDay = useMemo(() => {
    return todaysSchedulePlan?.offDayUids?.includes(profile?.uid || '');
  }, [todaysSchedulePlan, profile]);

  if (isLoading) {
    return (
        <div className="space-y-4">
            <h1 className="text-xl font-headline font-bold mb-6">Dashboard</h1>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-28 w-full" />
            </div>
             <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
                <Skeleton className="lg:col-span-3 h-64 w-full" />
                <Skeleton className="lg:col-span-2 h-64 w-full" />
            </div>
            <Skeleton className="h-96 w-full" />
        </div>
    )
  }

  if (profile?.role === 'admin' || profile?.role === 'manager') {
    const defaultLayouts = {
      lg: [
        { i: 'totalProjects', x: 0, y: 0, w: 1, h: 2 },
        { i: 'clients', x: 1, y: 0, w: 1, h: 2 },
        { i: 'overdueTasks', x: 2, y: 0, w: 1, h: 2 },
        { i: 'openTickets', x: 3, y: 0, w: 2, h: 2 },
        { i: 'hoursLogged', x: 5, y: 0, w: 1, h: 2 },
        { i: 'recentActivity', x: 0, y: 2, w: 3, h: 4 },
        { i: 'upcomingSchedule', x: 3, y: 2, w: 3, h: 4 },
        { i: 'activeProjects', x: 0, y: 6, w: 6, h: 5 },
        { i: 'allTickets', x: 0, y: 11, w: 6, h: 5 },
        { i: 'recentRequests', x: 0, y: 16, w: 6, h: 5 },
        { i: 'liveFeed', x: 0, y: 21, w: 6, h: 5 },
      ]
    };

    const dashboardWidgets = [
        { id: 'totalProjects', show: dashboardSettings.showTotalProjects, content: (
            <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-xs font-medium">Total Projects</CardTitle>
                    <FolderKanban className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-xl font-bold">{projects?.length || 0}</div>
                    <p className="text-xs text-muted-foreground">
                        {activeProjects.length} active projects
                    </p>
                </CardContent>
            </Card>
        )},
        { id: 'clients', show: dashboardSettings.showClients, content: (
             <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-xs font-medium">Clients</CardTitle>
                    <Building className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-xl font-bold">{clients?.length || 0}</div>
                    <Link href="/clients" className="text-xs text-muted-foreground hover:underline">Manage clients</Link>
                </CardContent>
            </Card>
        )},
        { id: 'overdueTasks', show: dashboardSettings.showOverdueTasks, content: (
            <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-xs font-medium">Overdue Tasks</CardTitle>
                    <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className={`text-xl font-bold ${overdueTasks > 0 ? 'text-destructive' : ''}`}>{overdueTasks}</div>
                    <Link href="/reports" className="text-xs text-muted-foreground hover:underline">View report</Link>
                </CardContent>
            </Card>
        )},
        { id: 'openTickets', show: dashboardSettings.showOpenTickets, content: (
            <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-xs font-medium">Open Tickets</CardTitle>
                    <LifeBuoy className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-xl font-bold">{openTickets.length}</div>
                    <Link href ="/tickets" className="text-xs text-muted-foreground hover:underline">Manage tickets</Link>
                </CardContent>
            </Card>
        )},
        { id: 'hoursLogged', show: dashboardSettings.showHoursLogged, content: (
            <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-xs font-medium">Hours Logged</CardTitle>
                    <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-xl font-bold">{totalHoursLogged.toFixed(2)}</div>
                    <p className="text-xs text-muted-foreground">
                        Across all projects
                    </p>
                </CardContent>
            </Card>
        )},
        { id: 'recentActivity', show: dashboardSettings.showRecentActivity, content: (
             <Card className="h-full flex flex-col">
                <CardHeader>
                    <div className="flex justify-between items-center">
                        <div>
                            <CardTitle className="text-base">Recent Activity</CardTitle>
                            <CardDescription className="text-xs">An overview of recent events across the system.</CardDescription>
                        </div>
                        <Button variant="ghost" size="sm" onClick={handleClearActivity}>Clear</Button>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4 flex-1">
                    {adminRecentActivities.length === 0 ? (
                       <p className="text-xs text-muted-foreground text-center py-4">No recent activity.</p>
                    ) : (
                        adminRecentActivities.map(item => (
                        <div key={item.id} className="flex items-center gap-4">
                            { item.type === 'Handover' && item.status === 'accepted' && <div className="p-2 bg-green-100 dark:bg-green-900/50 rounded-full"><CheckCheck className="h-4 w-4 text-green-500"/></div>}
                            { item.type === 'Handover' && item.status === 'declined' && <div className="p-2 bg-red-100 dark:bg-red-900/50 rounded-full"><AlertCircleIcon className="h-4 w-4 text-destructive"/></div>}
                            { item.type === 'Project' && <div className="p-2 bg-blue-100 dark:bg-blue-900/50 rounded-full"><FolderKanban className="h-4 w-4 text-blue-500"/></div>}
                            { item.type === 'Ticket' && <div className="p-2 bg-yellow-100 dark:bg-yellow-900/50 rounded-full"><LifeBuoy className="h-4 w-4 text-yellow-500"/></div>}
                            
                            <div className="flex-1">
                                <p className="text-xs font-medium">
                                    {item.title}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {item.description}
                                    {' | '}
                                    {formatDistanceToNow(new Date(item.timestamp), { addSuffix: true })}
                                </p>
                            </div>
                            <Button asChild variant="secondary" size="sm">
                                <Link href={item.link}>View</Link>
                            </Button>
                        </div>
                    ))
                    )}
                </CardContent>
            </Card>
        )},
        { id: 'upcomingSchedule', show: dashboardSettings.showUpcomingSchedule, content: (
            <Card className="h-full flex flex-col">
                <CardHeader>
                    <CardTitle className="text-base">Upcoming Schedule</CardTitle>
                    <CardDescription className="text-xs">What's next on the agenda.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 flex-1">
                     {scheduleItems.length === 0 ? <p className="text-xs text-muted-foreground text-center py-4">Nothing scheduled.</p> :
                        scheduleItems.slice(0, 5).map(item => (
                           <div key={item.key} className="flex items-center gap-4">
                               {item.icon}
                               <div className="flex-1">
                                    <div className="flex items-center gap-2">
                                        <p className="text-xs font-medium">{item.title}</p>
                                        {item.isDailyPlan && <Badge variant="secondary" className="h-4 text-[8px] uppercase px-1">Daily Plan</Badge>}
                                    </div>
                                    <p className="text-[10px] text-muted-foreground leading-tight">
                                      {item.isDailyPlan ? 'Today' : format(item.sortDate, 'MMM dd, yyyy')}
                                      {item.timeAtSite && ` • ${formatTime12h(item.timeAtSite)}`}
                                    </p>
                                    {item.context && <p className={cn("text-[10px] truncate max-w-[150px]", item.isDailyPlan ? "text-primary font-medium" : "text-muted-foreground")}>{item.context}</p>}
                               </div>
                                <Button asChild variant="secondary" size="sm">
                                  <Link href={item.link}>Details</Link>
                                </Button>
                           </div>
                        ))
                     }
                </CardContent>
                 <CardFooter className="p-2 border-t">
                    <Button variant="ghost" size="sm" asChild className="w-full">
                        <Link href="/schedule">View Full Schedule</Link>
                    </Button>
                </CardFooter>
            </Card>
        )},
        { id: 'activeProjects', show: dashboardSettings.showActiveProjects, content: (
             <Card className="h-full flex flex-col">
                <CardHeader>
                    <CardTitle className="text-base">Active Projects</CardTitle>
                     <CardDescription className="text-xs">A summary of ongoing projects.</CardDescription>
                </CardHeader>
                <CardContent className="flex-1">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="text-xs">Project</TableHead>
                                <TableHead className="text-xs">Client</TableHead>
                                <TableHead className="text-xs">Staff</TableHead>
                                <TableHead className="w-[200px] text-xs">Progress</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="text-xs">
                            {activeProjects.length > 0 ? activeProjects.slice(0, 5).map(project => {
                                const allTasks = (project.workScopes || []).flatMap(ws => ws.tasks || []);
                                const totalProjectQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
                                const totalProjectQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
                                const completionPercentage = totalProjectQuantity > 0 ? (totalProjectQuantityDone / totalProjectQuantity) * 100 : 0;
                                
                                // Filter out client users from the avatar list
                                const staffMembers = (project.members || []).filter(m => {
                                  const user = allUsers?.find(u => u.uid === m.uid);
                                  return user?.role !== 'client';
                                });

                                return (
                                <TableRow key={project.id} className="cursor-pointer" onClick={() => router.push(`/projects/${project.id}`)}>
                                    <TableCell className="font-medium">{project.name}</TableCell>
                                    <TableCell>{project.clientName}</TableCell>
                                    <TableCell>
                                        <div className="flex items-center -space-x-2">
                                        {staffMembers.slice(0, 3).map(member => (
                                            <Avatar key={member.uid} className="h-8 w-8 border-2 border-background">
                                                <AvatarImage src={allUsers?.find(u => u.uid === member.uid)?.photoURL || undefined} />
                                                <AvatarFallback>{member.displayName?.charAt(0) || '?'}</AvatarFallback>
                                            </Avatar>
                                        ))}
                                        {staffMembers.length > 3 && (
                                            <Avatar className="h-8 w-8 border-2 border-background">
                                            <AvatarFallback>+{staffMembers.length - 3}</AvatarFallback>
                                            </Avatar>
                                        )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <Progress value={completionPercentage} className="h-2"/>
                                            <span className="text-xs font-semibold w-10 text-right">{completionPercentage.toFixed(0)}%</span>
                                        </div>
                                    </TableCell>
                                </TableRow>
                                )
                            }) : (
                                <TableRow><TableCell colSpan={4} className="text-center h-24 text-xs">No active projects.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
                <CardFooter className="p-2 border-t">
                    <Button variant="ghost" size="sm" asChild className="w-full">
                        <Link href="/projects">View All Projects</Link>
                    </Button>
                </CardFooter>
            </Card>
        )},
        { id: 'allTickets', show: dashboardSettings.showAllTickets, content: (
            <Card className="h-full flex flex-col">
                <CardHeader>
                    <CardTitle className="text-base">Tickets</CardTitle>
                     <CardDescription className="text-xs">An overview of the most recently updated support tickets.</CardDescription>
                </CardHeader>
                <CardContent className="flex-1">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="text-xs">Title</TableHead>
                                <TableHead className="text-xs">Client</TableHead>
                                <TableHead className="text-xs">Status</TableHead>
                                <TableHead className="text-xs">Priority</TableHead>
                                <TableHead className="text-xs">Last Updated</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="text-xs">
                            {tickets && tickets.length > 0 ? tickets
                                .sort((a,b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
                                .slice(0, 5)
                                .map(ticket => {
                                return (
                                <TableRow key={ticket.id} className="cursor-pointer" onClick={() => router.push(`/tickets/${ticket.id}`)}>
                                    <TableCell className="font-medium">{ticket.title}</TableCell>
                                    <TableCell>{clients?.find(c => c.id === ticket.clientId)?.name || ticket.clientName}</TableCell>
                                    <TableCell>
                                        <Badge className={cn(statusColors[ticket.status])}>{ticket.status}</Badge> 
                                    </TableCell>
                                    <TableCell>{ticket.priority}</TableCell>
                                    <TableCell>{formatDistanceToNow(new Date(ticket.updatedAt), { addSuffix: true })}</TableCell>
                                </TableRow>
                                )
                            }) : (
                                <TableRow><TableCell colSpan={5} className="text-center h-24 text-xs">No tickets found.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
                <CardFooter className="p-2 border-t">
                    <Button variant="ghost" size="sm" asChild className="w-full">
                        <Link href="/tickets">View All Tickets</Link>
                    </Button>
                </CardFooter>
            </Card>
        )},
        { id: 'recentRequests', show: dashboardSettings.showRecentRequests, content: (
            <Card className="h-full flex flex-col">
                <CardHeader>
                    <CardTitle className="text-base">Recent Requests</CardTitle>
                    <CardDescription className="text-xs">An overview of recent signups, leave, and purchase requests.</CardDescription>
                </CardHeader>
                <CardContent className="flex-1 overflow-hidden p-0">
                    <div className={getAnimationClass('recentRequests')}>
                        <Table>
                            <TableHeader>
                                 <TableRow>
                                    <TableHead className="text-xs">Type</TableHead>
                                    <TableHead className="text-xs">Details</TableHead>
                                    <TableHead className="text-xs">Requested By</TableHead>
                                    <TableHead className="text-xs">Status</TableHead>
                                    <TableHead className="text-xs">Date</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody className="text-xs">
                                {recentRequests && recentRequests.length > 0 ? recentRequests.map(req => {
                                let statusBadge;
                                switch(req.type) {
                                    case 'New Signup':
                                    statusBadge = <Badge variant="outline">Pending Approval</Badge>;
                                    break;
                                    case 'User Disabled':
                                    statusBadge = <Badge variant="destructive">Disabled</Badge>;
                                    break;
                                    case 'Leave Request':
                                    statusBadge = <Badge className={cn(leaveStatusColors[req.status as LeaveRequestStatus])}>{req.status}</Badge>;
                                    break;
                                    case 'Purchase Request':
                                    statusBadge = <Badge className={cn(purchaseStatusColors[req.status as PurchaseRequestStatus])}>{req.status}</Badge>;
                                    break;
                                    default:
                                    statusBadge = <Badge>{req.status}</Badge>;
                                }
                                return (
                                <TableRow key={`${req.id}-1`} className="cursor-pointer" onClick={() => router.push(req.link)}>
                                    <TableCell className="font-medium">{req.type}</TableCell>
                                    <TableCell>{req.title}</TableCell>
                                    <TableCell>{req.requestedBy}</TableCell>
                                    <TableCell>{statusBadge}</TableCell>
                                    <TableCell>{formatDistanceToNow(new Date(req.timestamp), { addSuffix: true })}</TableCell>
                                </TableRow>
                                )
                            }) : (
                                <TableRow><TableCell colSpan={5} className="text-center h-24 text-xs">No recent requests.</TableCell></TableRow>
                            )}
                            </TableBody>
                        </Table>
                        <Table>
                            <TableHeader className="invisible">
                                 <TableRow>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Details</TableHead>
                                    <TableHead>Requested By</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Date</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody className="text-xs">
                                {recentRequests && recentRequests.length > 0 ? recentRequests.map(req => {
                                let statusBadge;
                                switch(req.type) {
                                    case 'New Signup':
                                    statusBadge = <Badge variant="outline">Pending Approval</Badge>;
                                    break;
                                    case 'User Disabled':
                                    statusBadge = <Badge variant="destructive">Disabled</Badge>;
                                    break;
                                    case 'Leave Request':
                                    statusBadge = <Badge className={cn(leaveStatusColors[req.status as LeaveRequestStatus])}>{req.status}</Badge>;
                                    break;
                                    case 'Purchase Request':
                                    statusBadge = <Badge className={cn(purchaseStatusColors[req.status as PurchaseRequestStatus])}>{req.status}</Badge>;
                                    break;
                                    default:
                                    statusBadge = <Badge>{req.status}</Badge>;
                                }
                                return (
                                <TableRow key={`${req.id}-2`} className="cursor-pointer" onClick={() => router.push(req.link)}>
                                    <TableCell className="font-medium">{req.type}</TableCell>
                                    <TableCell>{req.title}</TableCell>
                                    <TableCell>{req.requestedBy}</TableCell>
                                    <TableCell>{statusBadge}</TableCell>
                                    <TableCell>{formatDistanceToNow(new Date(req.timestamp), { addSuffix: true })}</TableCell>
                                </TableRow>
                                )
                            }) : (
                                <TableRow><TableCell colSpan={5} className="text-center h-24 text-xs">No recent requests.</TableCell></TableRow>
                            )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        )},
        { id: 'liveFeed', show: dashboardSettings.showLiveFeed, content: (
            <Card className="h-full flex flex-col">
                <CardHeader>
                    <CardTitle className="text-base">Live Feed</CardTitle>
                    <CardDescription className="text-xs">A live stream of all application updates in the last 24 hours.</CardDescription>
                </CardHeader>
                <CardContent className="flex-1 overflow-hidden p-0">
                    {liveFeedActivities.length === 0 ? (
                       <p className="text-xs text-muted-foreground text-center py-4">No recent updates in the last 24 hours.</p>
                    ) : (
                        <div className={getAnimationClass('liveFeed')}>
                            <div className="space-y-4 p-6">
                                {liveFeedActivities.slice(0, 10).map(item => (
                                <div key={`${item.id}-1`} className="flex items-center gap-4">
                                    {item.icon && <div className="p-2 bg-muted rounded-full">{item.icon}</div>}
                                    <div className="flex-1">
                                        <p className="text-xs font-medium">
                                            {item.title}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {item.description}
                                            {' | '}
                                            {formatDistanceToNow(new Date(item.timestamp), { addSuffix: true })}
                                        </p>
                                    </div>
                                    <Button asChild variant="secondary" size="sm" onClick={() => router.push(item.link)}>View</Button>
                                </div>
                            ))}
                            </div>
                             <div className="space-y-4 p-6">
                                {liveFeedActivities.slice(0, 10).map(item => (
                                <div key={`${item.id}-2`} className="flex items-center gap-4">
                                    {item.icon && <div className="p-2 bg-muted rounded-full">{item.icon}</div>}
                                    <div className="flex-1">
                                        <p className="text-xs font-medium">
                                            {item.title}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {item.description}
                                            {' | '}
                                            {formatDistanceToNow(new Date(item.timestamp), { addSuffix: true })}
                                        </p>
                                    </div>
                                    <Button asChild variant="secondary" size="sm" onClick={() => router.push(item.link)}>View</Button>
                                </div>
                            ))}
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        )},
    ]

    return (
        <div className="space-y-4">
            <div className={cn("relative flex w-full overflow-x-hidden border-y bg-primary/10 py-1.5 text-primary", open && "hidden")}>
                {marqueeItems.length > 0 && (
                    <>
                        <div className="flex animate-marquee whitespace-nowrap">
                            {marqueeItems}
                        </div>
                        <div className="absolute top-0 flex animate-marquee2 whitespace-nowrap py-1.5">
                            {marqueeItems}
                        </div>
                    </>
                )}
            </div>
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-4">
                  {companyProfile?.logoUrl && (
                      <Avatar className="h-16 w-16 hidden sm:flex">
                          <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name || ''} />
                          <AvatarFallback>{companyProfile.name?.charAt(0) || 'D'}</AvatarFallback>
                      </Avatar>
                  )}
                  <div>
                      <h1 className="text-sm font-headline text-bold">{companyProfile?.name || 'Dashboard'}</h1>
                      {companyProfile?.name && <p className="text-xs text-muted-foreground">Dashboard</p>}
                  </div>
              </div>
              <div className="flex items-center gap-2">
                {isEditLayout ? (
                  <>
                    <Button size="sm" onClick={() => handleSaveLayout('layout_1')}>Save to Layout 1</Button>
                    <Button size="sm" onClick={() => handleSaveLayout('layout_2')}>Save to Layout 2</Button>
                  </>
                ) : (
                  <>
                    <Button variant={activeLayoutSlot === 'layout_1' ? 'default' : 'outline'} size="sm" onClick={() => handleLoadLayout('layout_1')}>Layout 1</Button>
                    <Button variant={activeLayoutSlot === 'layout_2' ? 'default' : 'outline'} size="sm" onClick={() => handleLoadLayout('layout_2')}>Layout 2</Button>
                  </>
                )}
                <Separator orientation="vertical" className="h-6 mx-2" />
                <Button variant="outline" onClick={() => setIsEditLayout(prev => !prev)}>
                    <Edit className="mr-2 h-4 w-4" />
                    {isEditLayout ? 'Lock Layout' : 'Edit Layout'}
                </Button>
                <Button variant="outline" onClick={toggleSidebar}>
                    {open ? <Maximize className="mr-2 h-4 w-4" /> : <Minimize className="mr-2 h-4 w-4" />}
                    {open ? 'Full View' : 'Compact View'}
                </Button>
                <Button variant="outline" onClick={() => setIsSettingsOpen(true)}>
                    <Settings className="mr-2 h-4 w-4" />
                    Customize
                </Button>
              </div>
            </div>
            <AdminHandoverNotification handovers={acceptedHandovers} />
            <DeclinedHandoverNotification handovers={declinedHandovers} />
            <ResponsiveGridLayout
                layouts={currentLayouts || defaultLayouts}
                breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
                cols={{ lg: 6, md: 5, sm: 3, xs: 2, xxs: 1 }}
                rowHeight={24}
                onLayoutChange={onLayoutChange}
                isDraggable={isEditLayout}
                isResizable={isEditLayout}
            >
                {dashboardWidgets.filter(w => w.show).map(widget => {
                    const isFeed = widget.id === 'recentRequests' || widget.id === 'liveFeed';
                    const animationClass = !isFeed ? getAnimationClass(widget.id) : '';
                    return (
                        <div key={widget.id} className={cn("overflow-hidden", animationClass)}>
                            {widget.content}
                        </div>
                    )
                })}
            </ResponsiveGridLayout>

             <Sheet open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
                <SheetContent>
                    <SheetHeader>
                        <SheetTitle>Customize Dashboard</SheetTitle>
                        <SheetDescription>
                            Choose which widgets to display on your dashboard.
                        </SheetDescription>
                    </SheetHeader>
                    <div className="space-y-4 py-4 overflow-y-auto h-[calc(100vh-150px)] pr-4">
                        {dashboardItems.map(({ key, label, description }) => (
                            <div key={key} className="flex items-center justify-between rounded-lg border p-4">
                                <div className="space-y-0.5">
                                    <Label htmlFor={key as string} className="text-base">{label}</Label>
                                    <p className="text-sm text-muted-foreground">{description}</p>
                                </div>
                                <Switch
                                    id={key as string}
                                    checked={settings[key as keyof DashboardSettings] as boolean}
                                    onCheckedChange={() => handleToggle(key as SettingsKeys)}
                                />
                            </div>
                        ))}
                        <Separator className="my-4" />
                        <div className="space-y-2">
                            <h4 className="font-semibold text-foreground">Widget Animations</h4>
                            <p className="text-sm text-muted-foreground">Select an animation for each widget.</p>
                            <div className="space-y-4 pt-2">
                                {dashboardItems.map(({ key, label }) => (
                                    <div key={`anim-${key}`} className="flex items-center justify-between">
                                        <Label htmlFor={`anim-select-${key}`}>{label}</Label>
                                        <Select
                                            value={widgetAnimations[key] || 'none'}
                                            onValueChange={(value: AnimationType) => {
                                                setWidgetAnimations(prev => ({...prev, [key]: value}));
                                            }}
                                        >
                                            <SelectTrigger id={`anim-select-${key}`} className="w-[180px]">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {animations.map(anim => (
                                                    <SelectItem key={anim.value} value={anim.value}>{anim.label}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    <SheetFooter>
                        <Button variant="outline" onClick={() => setIsSettingsOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveChanges} disabled={isSaving}>
                            {isSaving ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </SheetFooter>
                </SheetContent>
            </Sheet>
        </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
        <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
            {companyProfile?.logoUrl && (
                <Avatar className="h-12 w-12 sm:h-16 sm:w-16">
                    <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name || ''} />
                    <AvatarFallback>{companyProfile.name?.charAt(0) || 'D'}</AvatarFallback>
                </Avatar>
            )}
            <div>
                <h1 className="text-xs sm:text-sm font-headline font-bold uppercase tracking-tight">{companyProfile?.name || 'Dashboard'}</h1>
                <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
                    <p className="text-[10px] sm:text-xs text-muted-foreground font-medium uppercase tracking-widest">Dashboard</p>
                    <span className="hidden sm:inline text-muted-foreground">•</span>
                    <p className="text-[10px] sm:text-xs text-primary font-bold">{format(now, 'eeee, MMM dd, yyyy')}</p>
                </div>
            </div>
        </div>
        
        <HandoverNotification handovers={pendingHandovers || []} />
        
        {isUserOnOffDay && (
            <Card className="mb-4 sm:mb-6 border-primary bg-primary/5">
                <CardHeader className="flex flex-row items-center gap-3 sm:gap-4 p-3 sm:p-6 pb-2 sm:pb-4">
                    <Moon className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
                    <div>
                        <CardTitle className="text-base sm:text-lg">You are on Off Day</CardTitle>
                        <CardDescription className="text-[11px] sm:text-sm text-primary/80">
                            {todaysSchedulePlan?.offDayNote || 'Have a restful day!'}
                        </CardDescription>
                    </div>
                </CardHeader>
            </Card>
        )}

        <div className="space-y-4 sm:space-y-8">
            {/* Today's Daily Plan and Pending Categories Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                {/* 1. Today's Daily Plan Section */}
                {(profile?.role === 'staff' || profile?.role === 'sales' || profile?.role === 'manager') && (
                    <section>
                        <div className="flex items-center justify-between mb-2 sm:mb-3 px-1">
                            <h2 className="text-sm sm:text-lg font-headline font-bold flex items-center gap-2">
                                <ClipboardList className="text-primary h-4 w-4 sm:h-5 sm:w-5" /> 
                                Today's Daily Plan
                                <span className="hidden sm:inline text-xs font-normal text-muted-foreground ml-1">
                                    — {format(new Date(), 'eeee, MMM dd')}
                                </span>
                            </h2>
                            {dailyPlanItems.length > 0 && <Badge variant="secondary" className="h-5 sm:h-6 font-bold text-[10px] sm:text-xs">{dailyPlanItems.length} Tasks</Badge>}
                        </div>
                        {dailyPlanItems.length > 0 ? (
                            <Card className="border-l-4 border-l-primary overflow-hidden">
                                <div className="divide-y">
                                    {dailyPlanItems.map((item) => (
                                        <div 
                                            key={item.key} 
                                            className="p-2 sm:p-3 hover:bg-muted/50 transition-colors cursor-pointer flex items-center gap-3 sm:gap-6"
                                            onClick={() => router.push(item.link)}
                                        >
                                            <div className="flex-shrink-0 w-16 sm:w-24">
                                                <div className="flex items-center gap-1 text-primary font-black text-[10px] sm:text-sm">
                                                    <Clock className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                                                    {item.timeAtSite ? formatTime12h(item.timeAtSite) : '--:--'}
                                                </div>
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap mb-0.5">
                                                    <span className="font-bold text-[11px] sm:text-sm truncate">{item.title}</span>
                                                    <Badge variant="outline" className="text-[8px] sm:text-[9px] h-3.5 sm:h-4 uppercase tracking-tighter border-muted-foreground/30 px-1 font-bold">
                                                        {item.type}
                                                    </Badge>
                                                </div>
                                                {item.context && (
                                                    <p className="text-[9px] sm:text-[11px] text-destructive font-semibold line-clamp-1 italic leading-tight">
                                                        {item.context}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="text-muted-foreground">
                                                <ArrowRight className="h-3 w-3 sm:h-4 sm:w-4" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        ) : (
                            <Card className="bg-muted/30 border-dashed h-full">
                                <CardContent className="py-6 sm:py-8 text-center text-muted-foreground flex flex-col items-center justify-center h-full min-h-[120px] sm:min-h-[150px]">
                                    <p className="text-[11px] sm:text-sm font-semibold">No official assignments for today.</p>
                                    <p className="text-[8px] sm:text-[10px] mt-1 uppercase tracking-widest opacity-70">Check with your supervisor</p>
                                </CardContent>
                            </Card>
                        )}
                    </section>
                )}

                {/* 2. Uncompleted Categories / Pending Work Section */}
                {(profile?.role === 'staff' || profile?.role === 'sales' || profile?.role === 'manager') && (
                    <section>
                        <div className="flex items-center justify-between mb-2 sm:mb-3 px-1">
                            <h2 className="text-sm sm:text-lg font-headline font-bold flex items-center gap-2">
                                <ListTodo className="text-primary h-4 w-4 sm:h-5 sm:w-5" /> 
                                Your Pending Work
                            </h2>
                            {pendingItemsByType.length > 0 && (
                                <Badge className="h-5 sm:h-6 font-bold bg-orange-100 text-orange-800 hover:bg-orange-100 border-orange-200 animate-blink text-[10px] sm:text-xs">
                                    {pendingItemsByType.reduce((acc, i) => acc + i.count, 0)} Items
                                </Badge>
                            )}
                        </div>
                        {pendingItemsByType.length > 0 ? (
                            <Card className="overflow-hidden">
                                <div className="divide-y">
                                    {pendingItemsByType.map((item) => (
                                        <div 
                                            key={item.id} 
                                            className="p-2 sm:p-3 hover:bg-muted/50 transition-colors cursor-pointer flex items-center gap-3 sm:gap-4"
                                            onClick={() => router.push(item.link)}
                                        >
                                            <div className="p-1.5 sm:p-2 bg-muted rounded-full flex-shrink-0">
                                                {item.icon}
                                            </div>
                                            <div className="flex-1">
                                                <p className="text-[11px] sm:text-sm font-bold">{item.label}</p>
                                                <p className="text-[8px] sm:text-[10px] text-muted-foreground uppercase tracking-widest">Awaiting action</p>
                                            </div>
                                            <div className="flex items-center gap-1.5 sm:gap-2">
                                                <Badge variant="secondary" className="font-bold h-5 sm:h-6 min-w-[1.5rem] sm:min-w-[2rem] flex justify-center text-[10px] sm:text-xs">
                                                    {item.count}
                                                </Badge>
                                                <ArrowRight className="h-3 w-3 sm:h-4 sm:w-4 text-muted-foreground" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        ) : (
                            <Card className="bg-muted/30 border-dashed h-full">
                                <CardContent className="py-6 sm:py-8 text-center text-muted-foreground flex flex-col items-center justify-center h-full min-h-[120px] sm:min-h-[150px]">
                                    <CheckCircle2 className="h-6 w-6 sm:h-8 sm:w-8 text-primary/40 mb-2" />
                                    <p className="text-[11px] sm:text-sm font-semibold">Great job! You're all caught up.</p>
                                    <p className="text-[8px] sm:text-[10px] mt-1 uppercase tracking-widest opacity-70">No pending items found</p>
                                </CardContent>
                            </Card>
                        )}
                    </section>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                {profile?.role === 'client' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 lg:col-span-2">
                    <section>
                    <h2 className="text-sm sm:text-md font-headline font-semibold mb-3 sm:mb-4 flex items-center gap-2"><LifeBuoy className="h-4 w-4 sm:h-5 sm:w-5"/> Recent Activity</h2>
                    <Card>
                        <CardContent className="p-4 sm:p-6">
                        {clientRecentActivities.length > 0 ? (
                            <div className="space-y-3 sm:space-y-4">
                            {clientRecentActivities.map(activity => (
                                <div key={activity.id} className="flex items-start justify-between gap-3 sm:gap-4">
                                <div className="min-w-0 flex-1">
                                    <p className="font-medium text-[11px] sm:text-xs leading-tight truncate">{activity.title}</p>
                                    <p className="text-[10px] sm:text-xs text-muted-foreground mt-0.5 sm:mt-1 truncate">{activity.description}</p>
                                    <p className="text-[9px] sm:text-xs text-muted-foreground mt-0.5 sm:mt-1">
                                    {formatDistanceToNow(new Date(activity.timestamp), { addSuffix: true })}
                                    </p>
                                </div>
                                <Button asChild variant="secondary" size="sm" className="flex-shrink-0 h-7 sm:h-8 text-[10px] sm:text-xs" onClick={() => router.push(activity.link)}>View</Button>
                                </div>
                            ))}
                            </div>
                        ) : (
                            <p className="text-[11px] sm:text-sm text-muted-foreground text-center">No recent activity.</p>
                        )}
                        </CardContent>
                    </Card>
                    </section>
                    <section>
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 sm:p-6 pb-2 sm:pb-4">
                                <CardTitle className="text-[11px] sm:text-sm font-medium">My Open Tickets</CardTitle>
                                <LifeBuoy className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent className="p-3 sm:p-6 pt-0">
                                <div className="text-xl sm:text-2xl font-bold">{myOpenTickets.length}</div>
                                <Link href="/tickets" className="text-[10px] sm:text-xs text-muted-foreground hover:underline">View tickets</Link>
                            </CardContent>
                        </Card>
                    </section>
                </div>
                )}

                {(profile?.role === 'manager' || profile?.role === 'staff') && (
                    <section className="lg:col-span-2">
                        <h2 className="text-sm sm:text-md font-headline font-semibold mb-3 sm:mb-4 px-1">Your Project Overview</h2>
                        <div className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4">
                        {(profile?.role === 'staff' || profile?.role === 'manager') && 
                            <Card className="col-span-1">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 sm:p-6 pb-1 sm:pb-2">
                                <CardTitle className="text-[10px] sm:text-sm font-medium">Your Projects</CardTitle>
                                <FolderKanban className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent className="p-3 sm:p-6 pt-0">
                                <div className="text-lg sm:text-2xl font-bold">{projects?.length || 0}</div>
                                <Link href="/projects" className="text-[9px] sm:text-xs text-muted-foreground hover:underline">View projects</Link>
                            </CardContent>
                            </Card>
                        }
                        <Card className="col-span-1">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 sm:p-6 pb-1 sm:pb-2">
                            <CardTitle className="text-[10px] sm:text-sm font-medium">Completion</CardTitle>
                            <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent className="p-3 sm:p-6 pt-0">
                            <div className="text-lg sm:text-2xl font-bold">{completedTasks} / {totalTasks}</div>
                            <Progress value={completionPercentage} className="mt-1.5 sm:mt-2 h-1.5 sm:h-2" />
                            </CardContent>
                        </Card>
                        <Card className={cn("col-span-1", overdueTasks > 0 ? 'border-destructive/50 text-destructive' : '')}>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 sm:p-6 pb-1 sm:pb-2">
                            <CardTitle className="text-[10px] sm:text-sm font-medium">Overdue</CardTitle>
                            <AlertTriangle className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent className="p-3 sm:p-6 pt-0">
                            <div className="text-lg sm:text-2xl font-bold">{overdueTasks}</div>
                            <p className="text-[9px] sm:text-xs text-muted-foreground truncate">Past due date</p>
                            </CardContent>
                        </Card>
                        <Card className="col-span-1">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 sm:p-6 pb-1 sm:pb-2">
                                <CardTitle className="text-[10px] sm:text-sm font-medium">Open Tickets</CardTitle>
                                <LifeBuoy className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent className="p-3 sm:p-6 pt-0">
                                <div className="text-lg sm:text-2xl font-bold">{myOpenTickets.length}</div>
                                <Link href="/tickets" className="text-[9px] sm:text-xs text-muted-foreground hover:underline">View tickets</Link>
                            </CardContent>
                        </Card>
                        </div>
                    </section>
                )}
            </div>
        </div>
    </div>
  );
}
