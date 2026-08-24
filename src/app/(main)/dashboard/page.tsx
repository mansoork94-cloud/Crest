
'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useAuth, useDoc, updateDocumentNonBlocking } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import type { Ticket, ProjectHandover, CompanyProfile, AMC, UserProfile, Troubleshooting, GeneralTask, Inspection, Layout, Project, PointWeights } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  FolderKanban, 
  CalendarPlus, 
  LifeBuoy, 
  Wrench, 
  AlertCircle as AlertCircleIcon, 
  ChevronRight, 
  Zap, 
  Activity,
  Users,
  Settings2,
  Maximize2,
  History,
  ClipboardCheck,
  CheckCircle2,
  RefreshCw,
  ClipboardList,
  Building,
  BellRing,
  ArrowRight,
  PlusCircle,
  Info,
  Trophy,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, formatDistanceToNow, addDays, startOfDay, subDays } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import AdminHandoverNotification from '@/components/dashboard/admin-handover-notification';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import {
  Bar,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  LabelList,
} from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Responsive, WidthProvider } from 'react-grid-layout';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Separator } from '@/components/ui/separator';

const ResponsiveGridLayout = WidthProvider(Responsive);

const chartConfig = {
  active: {
    label: "Active",
    color: "hsl(var(--primary))",
  },
  completed: {
    label: "Done",
    color: "hsl(var(--chart-3))",
  },
} satisfies ChartConfig;

const clientChartConfig = {
  progress: {
    label: "Completion %",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

const statusStyles: Record<string, string> = {
  'Pending': 'bg-red-100 text-red-800 border-red-200',
  'In Progress': 'bg-orange-100 text-orange-800 border-orange-200',
  'Resolved': 'bg-green-100 text-green-800 border-green-200',
  'Done': 'bg-primary/10 text-primary border-primary/20',
  'Cancelled': 'bg-gray-100 text-gray-800',
  'To-do': 'bg-gray-100 text-gray-800',
  'Updated': 'bg-blue-100 text-blue-800 border-blue-200',
};

const DEFAULT_LAYOUTS = {
  lg: [
    { i: 'chart', x: 0, y: 0, w: 8, h: 9 },
    { i: 'kpis', x: 8, y: 0, w: 4, h: 3 },
    { i: 'intel', x: 8, y: 3, w: 4, h: 6 },
    { i: 'leaderboard', x: 0, y: 9, w: 4, h: 7 },
    { i: 'projects', x: 4, y: 9, w: 4, h: 7 },
    { i: 'tickets', x: 8, y: 9, w: 4, h: 7 },
    { i: 'staff', x: 0, y: 16, w: 4, h: 7 },
    { i: 'inflow', x: 4, y: 16, w: 4, h: 7 },
    { i: 'statusChanges', x: 8, y: 16, w: 4, h: 7 },
  ],
  md: [
    { i: 'chart', x: 0, y: 0, w: 6, h: 9 },
    { i: 'kpis', x: 6, y: 0, w: 4, h: 3 },
    { i: 'intel', x: 6, y: 3, w: 4, h: 6 },
    { i: 'leaderboard', x: 0, y: 9, w: 5, h: 7 },
    { i: 'projects', x: 5, y: 9, w: 5, h: 7 },
    { i: 'tickets', x: 0, y: 16, w: 5, h: 7 },
    { i: 'staff', x: 5, y: 16, w: 5, h: 7 },
    { i: 'inflow', x: 0, y: 23, w: 5, h: 6 },
    { i: 'statusChanges', x: 5, y: 23, w: 5, h: 6 },
  ]
};

export default function DashboardPage() {
  const { profile, setProfile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  
  const [isEditMode, setIsEditMode] = useState(false);
  const [uiScale, setUiScale] = useState(profile?.dashboardSettings?.uiScale || 1);
  const dashboardRef = useRef<HTMLDivElement>(null);

  const isAdmin = profile?.role === 'admin';
  const isManager = profile?.role === 'manager';
  const isClient = profile?.role === 'client';
  const isOfficeStaff = profile?.role === 'office-staff';
  const isSystemManager = isAdmin || isManager || isOfficeStaff || profile?.role === 'project staff' || profile?.role === 'sales';

  // Data Fetching
  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers } = useCollection<UserProfile>(usersCollection);

  const ticketsQuery = useMemoFirebase(() => {
      if (!firestore || !profile) return null;
      const baseQuery = collection(firestore, 'tickets');
      if (isAdmin || isManager || isOfficeStaff) return baseQuery;
      if (isClient) {
          const ids = profile.clientIds || (profile.clientId ? [profile.clientId] : []);
          if (ids.length === 0) return null;
          return query(baseQuery, where('clientId', 'in', ids));
      }
      return query(baseQuery, where('assignedToUids', 'array-contains', profile.uid));
  }, [firestore, profile, isSystemManager, isClient, isAdmin, isManager, isOfficeStaff]);
  const { data: tickets } = useCollection<Ticket>(ticketsQuery);

  const troubleshootingsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    const baseQuery = collection(firestore, 'troubleshooting');
    if (isAdmin || isManager || isOfficeStaff) return baseQuery;
    if (isClient) {
        const ids = profile.clientIds || (profile.clientId ? [profile.clientId] : []);
        if (ids.length === 0) return null;
        return query(baseQuery, where('clientId', 'in', ids));
    }
    return query(baseQuery, where('memberUids', 'array-contains', profile.uid));
  }, [firestore, profile, isSystemManager, isClient, isAdmin, isManager, isOfficeStaff]);
  const { data: troubleshootings } = useCollection<Troubleshooting>(troubleshootingsQuery);

  const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
  const { data: generalTasks } = useCollection<GeneralTask>(generalTasksCollection);

  const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
  const { data: inspections } = useCollection<Inspection>(inspectionsCollection);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs } = useCollection<AMC>(amcsCollection);

  const weightsRef = useMemoFirebase(() => (firestore ? doc(firestore, 'pointWeights', 'main') : null), [firestore]);
  const { data: weights } = useDoc<PointWeights>(weightsRef);

  const handoversQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    const colRef = collection(firestore, 'handovers');
    if (isAdmin || isManager || isOfficeStaff) return colRef;
    // Clients only see handovers for projects they are assigned to
    if (isClient) return query(colRef, where('clientId', 'in', profile.clientIds || (profile.clientId ? [profile.clientId] : [])));
    return null;
  }, [firestore, profile, isAdmin, isManager, isOfficeStaff, isClient]);
  const { data: handovers } = useCollection<ProjectHandover>(handoversQuery);

  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

  const clientSitesCollection = useMemoFirebase(() => {
    if (!firestore || !profile || !isClient) return null;
    const ids = profile.clientIds || (profile.clientId ? [profile.clientId] : []);
    if (ids.length === 0) return null;
    return query(collection(firestore, 'siteDetails'), where('clientId', 'in', ids));
  }, [firestore, profile, isClient]);
  const { data: clientSites } = useCollection<any>(clientSitesCollection);

  // Involvement Points Leaderboard Logic
  const leaderboard = useMemo(() => {
    if (!allUsers || !projects || !troubleshootings || !amcs || !generalTasks || !inspections) return [];

    const dateRange = {
      start: subDays(new Date(), 30),
      end: new Date()
    };

    // Point weight config (dynamic or fallback to defaults)
    const w = weights || {
      projectWork: 10,
      troubleshooting: 15,
      ppmVisit: 12,
      inspection: 20,
      generalTask: 5
    };

    const eligibleStaff = allUsers.filter(u => 
        ['manager', 'project staff'].includes(u.role) && 
        u.status === 'active' &&
        u.jobType !== 'Resigned' && u.jobType !== 'Terminated'
    );

    return eligibleStaff.map(staff => {
        let points = 0;
        
        // 1. Project Work
        projects.forEach(p => {
            (p.groupWorkLogs || []).forEach(log => {
                if (isWithinInterval(new Date(log.date), dateRange)) {
                    if (log.users.some(u => u.uid === staff.uid)) {
                        const userWeight = log.users.length || 1;
                        points += (log.hours / userWeight) * w.projectWork;
                    }
                }
            });
        });

        // 2. Troubleshooting
        troubleshootings.forEach(ts => {
            if (isWithinInterval(new Date(ts.date), dateRange) && (ts.memberUids?.includes(staff.uid) || ts.assistanceUids?.includes(staff.uid))) {
                points += w.troubleshooting;
            }
        });

        // 3. PPM Visits
        amcs.forEach(amc => {
            (amc.ppmVisits || []).forEach(v => {
                if (v.status === 'Completed' && v.members?.some(m => m.uid === staff.uid) && isWithinInterval(new Date(v.scheduledDate), dateRange)) {
                    points += w.ppmVisit;
                }
            });
        });

        // 4. General Tasks
        generalTasks.forEach(gt => {
            if (gt.status === 'Done' && gt.memberUids?.includes(staff.uid) && isWithinInterval(new Date(gt.dueDate), dateRange)) {
                points += w.generalTask;
            }
        });

        // 5. Inspections
        inspections.forEach(i => {
            if (i.status === 'Completed' && i.inspectorUids?.includes(staff.uid) && isWithinInterval(new Date(i.date), dateRange)) {
                points += w.inspection;
            }
        });

        return {
            uid: staff.uid,
            displayName: staff.displayName || staff.email,
            photoURL: staff.photoURL,
            role: staff.jobTitle || staff.role,
            points: Math.round(points)
        };
    }).sort((a, b) => b.points - a.points).slice(0, 10);

  }, [allUsers, projects, troubleshootings, amcs, generalTasks, inspections, weights]);

  const staffList = useMemo(() => {
    return (allUsers || [])
      .filter(u => 
        u.role !== 'client' && 
        u.role !== 'admin' && 
        u.jobType !== 'Terminated' && 
        u.role !== 'office-staff' &&
        u.jobType !== 'Resigned'
      )
      .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  }, [allUsers]);

  const activeProjectsList = useMemo(() => {
      if (!projects) return [];
      return projects.filter(p => {
          let completionPercentage = 0;
          if (!p.allowMultipleSites) {
              const tasks = p.workScopes.flatMap(ws => ws.tasks || []);
              const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
              if (totalQty > 0) completionPercentage = (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
              else completionPercentage = tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
          } else {
              const sites = p.projectSites || [];
              if (sites.length > 0) {
                  const siteProgresses = sites.map(s => {
                      const tasks = (s.workScopes || []).flatMap(ws => ws.tasks || []);
                      const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                      if (totalQty > 0) return (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
                      return tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
                  });
                  completionPercentage = siteProgresses.reduce((acc, val) => acc + val, 0) / siteProgresses.length;
              }
          }
          return completionPercentage < 100;
      }).map(p => {
          let progress = 0;
          if (!p.allowMultipleSites) {
              const tasks = p.workScopes.flatMap(ws => ws.tasks || []);
              const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
              if (totalQty > 0) progress = (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
              else progress = tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
          } else {
              const sites = p.projectSites || [];
              if (sites.length > 0) {
                  const siteProgresses = sites.map(s => {
                      const tasks = (s.workScopes || []).flatMap(ws => ws.tasks || []);
                      const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                      if (totalQty > 0) return (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
                      return tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
                  });
                  progress = siteProgresses.reduce((acc, val) => acc + val, 0) / siteProgresses.length;
              }
          }
          return { ...p, progress: Math.round(progress) };
      }).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [projects]);

  const overdueTasks = useMemo(() => {
    const now = new Date();
    if (!projects) return [];
    const allTasks = projects.flatMap(p => {
        const scopes = p.allowMultipleSites 
          ? (p.projectSites || []).flatMap(s => s.workScopes || [])
          : p.workScopes || [];
        return scopes.flatMap(ws => ws.tasks || []);
    });
    return allTasks.filter(t => t.dueDate && new Date(t.dueDate) < now && t.status !== 'Done');
  }, [projects]);

  const unifiedPortfolioData = useMemo(() => {
    if (!projects || !troubleshootings || !generalTasks || !inspections) return [];

    const projectsActive = activeProjectsList.length;
    const projectsCompleted = projects.length - projectsActive;

    const tsActive = troubleshootings.filter(ts => ts.status === 'Pending' || ts.status === 'In Progress').length;
    const tsCompleted = troubleshootings.filter(ts => ts.status === 'Resolved').length;

    const gtActive = generalTasks.filter(gt => gt.status !== 'Done').length;
    const gtCompleted = generalTasks.filter(gt => gt.status === 'Done').length;

    const inspectActive = inspections.filter(i => i.status === 'Scheduled' || i.status === 'In Progress').length;
    const inspectCompleted = inspections.filter(i => i.status === 'Completed').length;

    return [
      { name: "Project", active: projectsActive, completed: projectsCompleted },
      { name: "Repair", active: tsActive, completed: tsCompleted },
      { name: "Task", active: gtActive, completed: gtCompleted },
      { name: "Audit", active: inspectActive, completed: inspectCompleted },
    ];
  }, [projects, activeProjectsList, troubleshootings, generalTasks, inspections]);

  const upcomingMaintenance = useMemo(() => {
    const now = new Date();
    if (!amcs) return [];
    const next7Days = addDays(now, 7);
    const list: any[] = [];
    amcs.forEach(amc => {
        amc.ppmVisits?.forEach(v => {
            const vDate = new Date(v.scheduledDate);
            if (v.status === 'Scheduled' && vDate <= next7Days) {
                list.push({ ...v, amcName: amc.name, clientName: amc.clientName });
            }
        });
    });
    return list;
  }, [amcs]);

  // Global Inflow Stream
  const inflowStream = useMemo(() => {
    const stream: any[] = [];
    if (projects) projects.forEach(p => stream.push({ type: 'Project', title: p.name, client: p.clientName, date: p.createdAt, id: p.id, url: `/projects/${p.id}`, icon: <FolderKanban className="text-blue-500 h-3.5 w-3.5" />, createdByName: p.createdByName }));
    if (tickets) tickets.forEach(t => stream.push({ type: 'Ticket', title: t.title, client: t.clientName, date: t.createdAt, id: t.id, url: `/tickets/${t.id}`, icon: <LifeBuoy className="text-yellow-500 h-3.5 w-3.5" />, createdByName: t.createdByName }));
    if (troubleshootings) troubleshootings.forEach(ts => stream.push({ type: 'Repair', title: ts.title, client: ts.clientName, date: ts.createdAt, id: ts.id, url: `/troubleshooting/${ts.id}/edit`, icon: <Wrench className="text-orange-500 h-3.5 w-3.5" />, createdByName: ts.createdByName }));
    if (inspections) inspections.forEach(i => stream.push({ type: 'Audit', title: i.title, client: i.siteName, date: i.createdAt, id: i.id, url: `/inspection/${i.id}/edit`, icon: <ClipboardCheck className="text-green-500 h-3.5 w-3.5" />, createdByName: i.createdByName }));
    
    return stream.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 10);
  }, [projects, tickets, troubleshootings, inspections]);

  // Status Change Stream
  const statusChangeStream = useMemo(() => {
    const stream: any[] = [];
    
    if (projects) projects.forEach(p => {
        if (p.updatedAt && p.updatedAt !== p.createdAt) {
            stream.push({
                type: 'Project',
                title: p.name,
                status: 'Updated',
                date: p.updatedAt,
                updatedByName: p.updatedByName,
                id: p.id,
                url: `/projects/${p.id}`,
                icon: <FolderKanban className="h-3.5 w-3.5 text-blue-500" />
            });
        }
    });

    if (tickets) tickets.forEach(t => {
        if (t.updatedAt && t.updatedAt !== t.createdAt) {
            stream.push({ 
                type: 'Ticket', 
                title: t.title, 
                status: t.status, 
                date: t.updatedAt, 
                updatedByName: t.updatedByName,
                id: t.id, 
                url: `/tickets/${t.id}`,
                icon: <LifeBuoy className="h-3.5 w-3.5 text-yellow-500" />
            });
        }
    });

    if (troubleshootings) troubleshootings.forEach(ts => {
        if (ts.updatedAt && ts.updatedAt !== ts.createdAt) {
            stream.push({ 
                type: 'Repair', 
                title: ts.title, 
                status: ts.status, 
                date: ts.updatedAt, 
                updatedByName: ts.updatedByName,
                id: ts.id, 
                url: `/troubleshooting/${ts.id}/edit`,
                icon: <Wrench className="h-3.5 w-3.5 text-orange-500" />
            });
        }
    });

    if (generalTasks) generalTasks.forEach(gt => {
        if (gt.updatedAt && gt.updatedAt !== gt.createdAt) {
            stream.push({ 
                type: 'Task', 
                title: gt.title, 
                status: gt.status, 
                date: gt.updatedAt, 
                updatedByName: gt.updatedByName,
                id: gt.id, 
                url: `/general-tasks/${gt.id}/edit`,
                icon: <ClipboardList className="h-3.5 w-3.5 text-indigo-500" />
            });
        }
    });

    if (inspections) inspections.forEach(i => {
        if (i.updatedAt && i.updatedAt !== i.createdAt) {
            stream.push({ 
                type: 'Audit', 
                title: i.title, 
                status: i.status, 
                date: i.updatedAt, 
                updatedByName: i.updatedByName,
                id: i.id, 
                url: `/inspection/${i.id}/edit`,
                icon: <ClipboardCheck className="h-3.5 w-3.5 text-green-500" />
            });
        }
    });
    
    return stream.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 10);
  }, [projects, tickets, troubleshootings, generalTasks, inspections]);

  const layouts = useMemo(() => {
    if (profile?.dashboardSettings?.layouts_1) {
        return profile.dashboardSettings.layouts_1;
    }
    return DEFAULT_LAYOUTS;
  }, [profile]);

  const handleLayoutChange = (currentLayout: Layout[], allLayouts: { [key: string]: Layout[] }) => {
    if (!isEditMode || !profile || !firestore) return;

    const userDocRef = doc(firestore, 'users', profile.uid);
    updateDocumentNonBlocking(userDocRef, {
        'dashboardSettings.layouts_1': allLayouts
    });
    
    setProfile({
        ...profile,
        dashboardSettings: {
            ...profile.dashboardSettings,
            layouts_1: allLayouts
        }
    });
  };

  const handleScaleChange = (value: number[]) => {
    const newScale = value[0];
    setUiScale(newScale);
    if (profile && firestore) {
        const userDocRef = doc(firestore, 'users', profile.uid);
        updateDocumentNonBlocking(userDocRef, {
            'dashboardSettings.uiScale': newScale
        });
    }
  };

  const handleAutoFit = () => {
    if (!dashboardRef.current) return;

    const controlBarHeight = 60;
    const padding = 32;
    const availableHeight = window.innerHeight - controlBarHeight - padding;
    const rawContentHeight = dashboardRef.current.scrollHeight / uiScale;
    
    if (rawContentHeight > 0) {
        const calculatedFitScale = Math.max(0.4, Math.min(1.2, availableHeight / rawContentHeight));
        handleScaleChange([calculatedFitScale]);
        toast({
            title: 'Auto-Fit Applied',
            description: `Dashboard scaled to ${(calculatedFitScale * 100).toFixed(0)}%`
        });
    }
  };

  const handleAcceptHandover = (handoverId: string) => {
    if (!firestore) return;
    const handoverRef = doc(firestore, 'handovers', handoverId);
    updateDocumentNonBlocking(handoverRef, { status: 'accepted' });
    toast({ title: 'Handover Accepted', description: 'Thank you for verifying the project completion.' });
  };

  const clientChartData = useMemo(() => {
    return activeProjectsList.map(p => ({
        name: p.name.length > 20 ? p.name.substring(0, 17) + '...' : p.name,
        progress: p.progress,
    }));
  }, [activeProjectsList]);

  const pendingHandoversForClient = useMemo(() => {
      if (!handovers || !profile) return [];
      if (profile.role !== 'client') return [];
      const myProjectIds = new Set(projects?.filter(p => p.memberUids?.includes(profile.uid)).map(p => p.id) || []);
      return (handovers || []).filter(h => h.status === 'pending' && myProjectIds.has(h.projectId));
  }, [handovers, profile, projects]);

  const openTicketsForClient = useMemo(() => {
    if (!tickets || !profile || profile.role !== 'client') return [];
    return tickets.filter(t => t.status !== 'Closed');
  }, [tickets, profile]);

  if (isAuthLoading || isProjectsLoading) {
    return (
        <div className="flex h-screen w-screen items-center justify-center" suppressHydrationWarning>
            <div className="flex flex-col items-center gap-4">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="space-y-2">
                    <Skeleton className="h-4 w-[250px]" />
                    <Skeleton className="h-4 w-[200px]" />
                </div>
            </div>
        </div>
    );
  }

  if (isSystemManager) {
    return (
      <div className="flex flex-col gap-2 pb-2 px-2 overflow-x-hidden min-h-screen" suppressHydrationWarning>
        {/* COMMAND BAR */}
        <div className="flex items-center justify-between bg-card border px-4 py-2 rounded-lg shadow-sm sticky top-0 z-[100] h-14">
            <div className="flex items-center gap-3">
                <div className="h-9 w-9 bg-primary rounded flex items-center justify-center text-primary-foreground shadow-inner">
                    <Zap className="h-5 w-5" />
                </div>
                <div>
                    <h1 className="text-xs font-black uppercase tracking-widest leading-none">{companyProfile?.name || 'Operational Matrix'}</h1>
                    <div className="flex items-center gap-2 mt-0.5">
                        <Badge variant="outline" className="text-[7px] h-3.5 leading-none px-1 py-0 border-primary/30 text-primary bg-primary/5 uppercase font-black">Live Telemetry</Badge>
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-6">
                <div className="flex items-center gap-8 border-r pr-6 border-dashed border-muted-foreground/20">
                    <div className="flex flex-col gap-1 w-32">
                        <div className="flex items-center justify-between">
                            <Label className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">UI Scale</Label>
                            <span className="text-[8px] font-bold text-primary">{(uiScale * 100).toFixed(0)}%</span>
                        </div>
                        <Slider min={0.4} max={1.2} step={0.05} value={[uiScale]} onValueChange={handleScaleChange} className="w-full" />
                    </div>
                    
                    <Button variant="outline" size="sm" onClick={handleAutoFit} className="h-7 text-[9px] font-black uppercase tracking-wider bg-primary/5 border-primary/20 hover:bg-primary/10">
                        <Maximize2 className="h-3 w-3 mr-1.5" /> Auto-Fit
                    </Button>

                    <div className="flex items-center space-x-2">
                        <Switch id="edit-mode" checked={isEditMode} onCheckedChange={setIsEditMode} />
                        <Label htmlFor="edit-mode" className="text-[9px] font-black uppercase tracking-wider cursor-pointer flex items-center gap-1.5">
                            <Settings2 className="h-3 w-3" /> Edit Matrix
                        </Label>
                    </div>
                </div>
                
                <div className="hidden sm:flex items-center gap-4 pl-4">
                    <Button asChild size="sm" className="h-8 text-[10px] font-black px-4 uppercase shadow-sm">
                        <Link href="/schedule/new"><CalendarPlus className="mr-2 h-3.5 w-3.5" /> Deployment</Link>
                    </Button>
                </div>
            </div>
        </div>

        {/* SCALABLE CONTENT */}
        <div 
            className="flex-1 w-full relative"
            style={{ 
                transform: `scale(${uiScale}) translate3d(0,0,0)`, 
                transformOrigin: 'top center',
                width: `${100 / uiScale}%`,
                marginBottom: `${(uiScale - 1) * 100}%`,
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
                transformStyle: 'preserve-3d',
                perspective: '1000px',
                willChange: 'transform',
                isolation: 'isolate'
            }}
        >
            <div ref={dashboardRef}>
                <ResponsiveGridLayout
                    className="layout w-full"
                    layouts={layouts}
                    breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
                    cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
                    rowHeight={32}
                    isDraggable={isEditMode}
                    isResizable={isEditMode}
                    verticalCompact={true}
                    onLayoutChange={handleLayoutChange}
                    draggableHandle=".drag-handle"
                    margin={[10, 10]}
                    useCSSTransforms={true}
                >
                    <div key="chart">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn("py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between shrink-0", isEditMode && "drag-handle cursor-move hover:bg-primary/5")}>
                                <div className="flex items-center gap-2">
                                    <Activity className="h-3.5 w-3.5 text-primary" />
                                    <CardTitle className="text-[10px] font-black uppercase tracking-widest">Service Lifecycle</CardTitle>
                                </div>
                                <Badge variant="outline" className="text-[8px] h-4 font-black bg-white">Global Portfolio</Badge>
                            </CardHeader>
                            <CardContent className="flex-1 p-2 pt-6 overflow-hidden">
                                <ChartContainer config={chartConfig} className="h-full w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={unifiedPortfolioData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                            <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.2} />
                                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 9, fontWeight: 700 }} />
                                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 8 }} />
                                            <ChartTooltip content={<ChartTooltipContent />} />
                                            <Bar dataKey="active" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} barSize={35}>
                                                <LabelList dataKey="active" position="top" style={{ fontSize: '9px', fontWeight: 900 }} />
                                            </Bar>
                                            <Bar dataKey="completed" fill="hsl(var(--chart-3))" radius={[2, 2, 0, 0]} barSize={35}>
                                                <LabelList dataKey="completed" position="top" style={{ fontSize: '9px', fontWeight: 900 }} />
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                </ChartContainer>
                            </CardContent>
                        </Card>
                    </div>

                    <div key="kpis">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn("py-2 px-4 border-b bg-muted/10 shrink-0", isEditMode && "drag-handle cursor-move")}>
                                <CardTitle className="text-[10px] font-black uppercase tracking-widest">Core KPIs</CardTitle>
                            </CardHeader>
                            <CardContent className="flex-1 p-2 grid grid-cols-2 gap-2 overflow-hidden">
                                {[
                                    { label: 'Projects', val: activeProjectsList.length, color: 'text-primary' },
                                    { label: 'Pending TS', val: (troubleshootings || []).filter(t => t.status !== 'Resolved').length, color: 'text-orange-600' },
                                    { label: 'SLA Breach', val: overdueTasks.length, color: 'text-destructive' },
                                    { label: 'PPM Due', val: upcomingMaintenance.length, color: 'text-blue-600' },
                                ].map((kpi, i) => (
                                    <div key={i} className="bg-card border rounded p-2 text-center flex flex-col justify-center shadow-sm">
                                        <p className="text-[8px] font-black uppercase text-muted-foreground leading-none">{kpi.label}</p>
                                        <p className={cn("text-base font-black mt-1", kpi.color)}>{kpi.val}</p>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    </div>

                    <div key="intel">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn("py-2 px-4 border-b bg-muted/10 shrink-0", isEditMode && "drag-handle cursor-move")}>
                                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                    <Zap className="h-3.5 w-3.5 fill-primary" /> Dispatch Intel
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="flex-1 p-2 space-y-2 overflow-y-auto custom-scrollbar">
                                {(isAdmin || isManager) && (
                                    <AdminHandoverNotification handovers={(handovers || []).filter(h => h.status === 'accepted')} />
                                )}
                                {overdueTasks.length > 0 && (
                                    <div className="flex items-start gap-2 bg-destructive/5 p-2 rounded border border-destructive/10 text-destructive">
                                        <AlertCircleIcon className="h-3 w-3 text-destructive mt-0.5" />
                                        <p className="text-[10px] text-muted-foreground font-bold leading-tight"><span className="text-destructive font-black uppercase text-[8px] mr-1">Urgent:</span> {overdueTasks.length} task(s) past deadline.</p>
                                    </div>
                                )}
                                <div className="flex items-start gap-2 bg-primary/10 p-2 rounded border border-primary/20 text-primary">
                                    <Wrench className="h-3 w-3 text-primary mt-0.5" />
                                    <p className="text-[10px] text-muted-foreground font-bold leading-tight"><span className="text-primary font-black uppercase text-[8px] mr-1">Maintenance:</span> {upcomingMaintenance.length} PPM due this week.</p>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <div key="leaderboard">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn("py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between shrink-0", isEditMode && "drag-handle cursor-move")}>
                                <div className="flex items-center gap-2">
                                    <Trophy className="h-3.5 w-3.5 text-yellow-500" />
                                    <CardTitle className="text-[10px] font-black uppercase tracking-widest">Performance Matrix</CardTitle>
                                </div>
                                <Badge variant="outline" className="text-[7px] h-4 font-black uppercase bg-white">L30D Engagement</Badge>
                            </CardHeader>
                            <CardContent className="p-0 flex-1 overflow-y-auto custom-scrollbar">
                                <div className="divide-y">
                                    {leaderboard.map((staff, idx) => (
                                        <div key={staff.uid} className="h-10 px-4 flex items-center gap-3 hover:bg-muted/30 cursor-pointer" onClick={() => router.push(`/reports/by-staff/${staff.uid}`)}>
                                            <span className="text-[9px] font-black text-muted-foreground w-3 text-center">{idx + 1}</span>
                                            <Avatar className="h-6 w-6 border-2 border-background">
                                                <AvatarImage src={staff.photoURL || undefined} />
                                                <AvatarFallback className="text-[8px] font-bold">{staff.displayName?.charAt(0)}</AvatarFallback>
                                            </Avatar>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-[9px] leading-tight text-foreground/90 truncate">{staff.displayName}</p>
                                                <p className="text-[7px] text-muted-foreground uppercase font-black truncate">{staff.role}</p>
                                            </div>
                                            <div className="flex items-center gap-1 bg-primary/10 px-2 py-0.5 rounded border border-primary/10">
                                                <TrendingUp className="h-2.5 w-2.5 text-primary" />
                                                <span className="text-[10px] font-black text-primary">{staff.points}</span>
                                            </div>
                                        </div>
                                    ))}
                                    {leaderboard.length === 0 && (
                                        <div className="text-center py-12 text-[9px] text-muted-foreground italic">Calibrating data...</div>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <div key="projects">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn("py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between shrink-0", isEditMode && "drag-handle cursor-move")}>
                                <div className="flex items-center gap-2">
                                    <FolderKanban className="h-3.5 w-3.5 text-primary" />
                                    <CardTitle className="text-[10px] font-black uppercase tracking-widest">Active Projects</CardTitle>
                                </div>
                                <Button variant="ghost" size="sm" asChild className="h-5 text-[8px] font-black uppercase tracking-tight px-1">
                                    <Link href="/projects">List <ChevronRight className="h-2 w-2 ml-1" /></Link>
                                </Button>
                            </CardHeader>
                            <CardContent className="p-0 flex-1 overflow-hidden">
                                <div className="divide-y">
                                    {activeProjectsList.slice(0, 5).map(p => (
                                        <div key={p.id} className="h-10 cursor-pointer hover:bg-muted/30 flex items-center px-4 gap-4" onClick={() => router.push(`/projects/${p.id}`)}>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-black text-[10px] leading-tight text-foreground/80 truncate">{p.name}</p>
                                                <p className="text-[8px] text-muted-foreground font-bold uppercase truncate">{p.clientName}</p>
                                            </div>
                                            <div className="w-16 shrink-0 flex items-center gap-2">
                                                <Progress value={p.progress} className="h-1" />
                                                <span className="text-[9px] font-black">{p.progress}%</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <div key="tickets">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn("py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between shrink-0", isEditMode && "drag-handle cursor-move")}>
                                <div className="flex items-center gap-2">
                                    <LifeBuoy className="h-3.5 w-3.5 text-primary" />
                                    <CardTitle className="text-[10px] font-black uppercase tracking-widest">Support Traffic</CardTitle>
                                </div>
                                <Button variant="ghost" size="sm" asChild className="h-5 text-[8px] font-black uppercase tracking-tight px-1">
                                    <Link href="/tickets">Queue <ChevronRight className="h-2 w-2 ml-1" /></Link>
                                </Button>
                            </CardHeader>
                            <CardContent className="p-0 flex-1 overflow-hidden">
                                <div className="divide-y">
                                    {(tickets || []).filter(t => t.status !== 'Closed').slice(0, 5).map(t => (
                                        <div key={t.id} className="h-10 cursor-pointer hover:bg-muted/30 flex items-center px-4 justify-between" onClick={() => router.push(`/tickets/${t.id}`)}>
                                            <div className="min-w-0 flex-1">
                                                <p className="font-black text-[10px] leading-tight text-foreground/80 truncate">{t.title}</p>
                                                <p className="text-[8px] text-muted-foreground font-bold uppercase truncate">{t.clientName}</p>
                                            </div>
                                            <Badge variant="outline" className={cn("text-[7px] h-3.5 uppercase font-black px-1", t.priority === 'Urgent' ? "bg-red-50 text-red-600 border-red-200" : "bg-white")}>{t.priority}</Badge>
                                        </div>
                                    ))}
                                    {(!tickets || tickets.filter(t => t.status !== 'Closed').length === 0) && (
                                        <div className="text-center py-12 text-[9px] text-muted-foreground italic">Queue Clear</div>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <div key="staff">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn("py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between shrink-0", isEditMode && "drag-handle cursor-move")}>
                                <div className="flex items-center gap-2">
                                    <Users className="h-3.5 w-3.5 text-primary" />
                                    <CardTitle className="text-[10px] font-black uppercase tracking-widest">Personnel Hub</CardTitle>
                                </div>
                                <Badge variant="outline" className="text-[7px] h-4 font-black">Team Context</Badge>
                            </CardHeader>
                            <CardContent className="p-0 flex-1 overflow-y-auto custom-scrollbar">
                                <div className="divide-y">
                                    {staffList.map(staff => (
                                        <div key={staff.uid} className="h-10 px-4 flex items-center gap-3 hover:bg-muted/30 cursor-pointer" onClick={() => router.push(`/users/${staff.uid}/edit`)}>
                                            <Avatar className="h-6 w-6">
                                                <AvatarImage src={staff.photoURL || undefined} />
                                                <AvatarFallback className="text-[8px]">{staff.displayName?.charAt(0)}</AvatarFallback>
                                            </Avatar>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-[9px] leading-tight text-foreground/90 truncate">{staff.displayName || staff.email}</p>
                                                <p className="text-[7px] text-muted-foreground uppercase font-black">{staff.jobTitle || staff.role}</p>
                                            </div>
                                            <Badge variant="outline" className={cn(
                                                "text-[7px] h-3.5 font-black uppercase",
                                                staff.dutyStatus === 'on-vacation' ? "bg-amber-50 text-amber-600 border-amber-200" : "bg-green-50 text-green-600 border-green-200"
                                            )}>
                                                {staff.dutyStatus === 'on-vacation' ? 'Vacation' : 'Duty'}
                                            </Badge>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <div key="inflow">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn("py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between shrink-0", isEditMode && "drag-handle cursor-move")}>
                                <div className="flex items-center gap-2">
                                    <History className="h-3.5 w-3.5 text-primary" />
                                    <CardTitle className="text-[10px] font-black uppercase tracking-widest">Global Inflow Stream</CardTitle>
                                </div>
                                <Button variant="ghost" size="sm" asChild className="h-5 text-[8px] font-black uppercase tracking-tight px-1">
                                    <Link href="/reports">Full Audit <ChevronRight className="h-2 w-2 ml-1" /></Link>
                                </Button>
                            </CardHeader>
                            <CardContent className="p-0 flex-1 overflow-y-auto custom-scrollbar">
                                <div className="divide-y">
                                    {inflowStream.map((item, idx) => (
                                        <div key={`${item.id}-${idx}`} className="h-10 cursor-pointer flex items-center px-4 gap-3 hover:bg-muted/30" onClick={() => router.push(item.url)}>
                                            <div className="shrink-0">{item.icon}</div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-black text-[9px] leading-tight text-foreground/80 truncate">{item.title}</p>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <p className="text-[7px] text-muted-foreground font-black uppercase truncate">{item.client}</p>
                                                    {item.createdByName && (
                                                      <span className="text-[7px] font-bold text-primary italic">by {item.createdByName}</span>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="text-[8px] font-bold text-muted-foreground italic whitespace-nowrap">
                                                {formatDistanceToNow(new Date(item.date), { addSuffix: true })}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <div key="statusChanges">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn("py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between shrink-0", isEditMode && "drag-handle cursor-move")}>
                                <div className="flex items-center gap-2">
                                    <RefreshCw className="h-3.5 w-3.5 text-primary" />
                                    <CardTitle className="text-[10px] font-black uppercase tracking-widest">State Transitions</CardTitle>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0 flex-1 overflow-y-auto custom-scrollbar">
                                <div className="divide-y">
                                    {statusChangeStream.map((item, idx) => (
                                        <div key={`${item.id}-status-${idx}`} className="h-10 cursor-pointer flex items-center px-4 gap-3 hover:bg-muted/30" onClick={() => router.push(item.url)}>
                                            <div className="shrink-0">{item.icon}</div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-black text-[9px] leading-tight text-foreground/80 truncate">{item.title}</p>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <span className="text-[7px] font-black uppercase text-muted-foreground/60">{item.type} transitioned to</span>
                                                    <Badge variant="outline" className={cn("text-[7px] h-3.5 font-black uppercase px-1 border-none", statusStyles[item.status] || "bg-muted")}>
                                                        {item.status}
                                                    </Badge>
                                                    {item.updatedByName && (
                                                      <span className="text-[7px] font-bold text-primary italic">by {item.updatedByName}</span>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="text-[8px] font-bold text-muted-foreground italic whitespace-nowrap">
                                                {formatDistanceToNow(new Date(item.date), { addSuffix: true })}
                                            </span>
                                        </div>
                                    ))}
                                    {statusChangeStream.length === 0 && (
                                        <div className="text-center py-12 text-[9px] text-muted-foreground italic">No state changes detected</div>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </ResponsiveGridLayout>
            </div>
        </div>

        <footer className="text-center py-2 opacity-30 mt-auto">
            <p className="text-[8px] uppercase font-black tracking-[0.4em] text-muted-foreground">Crest Command Matrix | Provenance Audit V8.0</p>
        </footer>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-20" suppressHydrationWarning>
        {/* Branding & Welcome */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b pb-8 border-dashed">
            <div className="flex items-center gap-5">
                {companyProfile?.logoUrl && (
                    <div className="bg-white p-3 rounded-xl border shadow-sm shrink-0">
                        <img src={companyProfile.logoUrl} alt="Logo" className="h-12 w-auto object-contain" />
                    </div>
                )}
                <div>
                    <h1 className="text-3xl font-black uppercase tracking-tight text-foreground/80">{companyProfile?.name || 'Customer Portal'}</h1>
                    <p className="text-muted-foreground text-sm font-medium mt-1 italic">Welcome back, <span className="text-primary font-bold">{profile?.displayName || profile?.email}</span></p>
                </div>
            </div>
            <div className="flex items-center gap-4">
                <div className="text-right">
                    <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest leading-none">Registered Sites</p>
                    <p className="text-2xl font-black mt-1 leading-none">{clientSites?.length || 0}</p>
                </div>
                <Separator orientation="vertical" className="h-10 mx-2" />
                <div className="text-right">
                    <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest leading-none">Active Projects</p>
                    <p className="text-2xl font-black text-primary mt-1 leading-none">{activeProjectsList.length}</p>
                </div>
            </div>
        </div>

        {/* Priority Actions */}
        {pendingHandoversForClient.length > 0 && (
            <section className="animate-in fade-in slide-in-from-top-4 duration-500">
                <Card className="border-primary/40 bg-primary/5 shadow-md">
                    <CardHeader className="py-4">
                        <CardTitle className="text-sm font-black uppercase tracking-[0.2em] flex items-center gap-2 text-primary">
                            <BellRing className="h-4 w-4 animate-bounce" /> Action Required: Handover Verification
                        </CardTitle>
                        <CardDescription className="text-xs">Technical delivery is complete for these projects. Please verify and accept.</CardDescription>
                    </CardHeader>
                    <CardContent className="px-4 pb-4 space-y-3">
                        {pendingHandoversForClient.map(h => (
                            <div key={h.id} className="flex items-center justify-between p-4 bg-background border rounded-lg shadow-sm group hover:border-primary/50 transition-colors">
                                <div className="flex items-center gap-4">
                                    <div className="h-10 w-10 rounded bg-primary/10 flex items-center justify-center text-primary">
                                        <FolderKanban className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <p className="font-bold text-sm leading-tight">{h.projectName}</p>
                                        <p className="text-[10px] text-muted-foreground uppercase font-black tracking-tighter mt-0.5">Completion Certified</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button variant="ghost" size="sm" asChild className="text-[10px] font-black uppercase">
                                        <Link href={`/projects/${h.projectId}/certificate`}>View Report</Link>
                                    </Button>
                                    <Button size="sm" onClick={() => handleAcceptHandover(h.id)} className="h-8 px-6 text-[10px] font-black uppercase tracking-widest">
                                        Accept & Close
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </section>
        )}

        {/* Portfolio Pulse Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-4">
                <Card className="shadow-sm border-primary/10">
                    <CardHeader className="pb-2 border-b bg-muted/20">
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-[10px] font-black uppercase tracking-[0.2em] flex items-center gap-2">
                                    <Activity className="h-4 w-4 text-primary" /> Running Projects Pulse
                                </CardTitle>
                                <CardDescription className="text-[10px] font-bold mt-0.5">Completion status across your active portfolio.</CardDescription>
                            </div>
                            <Badge variant="outline" className="text-[8px] h-4 font-black bg-background border-primary/20">Telemetry V2</Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-8 h-[240px]">
                        {clientChartData.length > 0 ? (
                            <ChartContainer config={clientChartConfig} className="h-full w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={clientChartData} layout="vertical" margin={{ left: 0, right: 40 }}>
                                        <CartesianGrid horizontal={false} strokeDasharray="3 3" opacity={0.1} />
                                        <XAxis type="number" hide domain={[0, 100]} />
                                        <YAxis 
                                            dataKey="name" 
                                            type="category" 
                                            width={140} 
                                            axisLine={false} 
                                            tickLine={false} 
                                            tick={{ fontSize: 10, fontWeight: 700, fill: 'currentColor' }} 
                                        />
                                        <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                                        <Bar dataKey="progress" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} barSize={24}>
                                            <LabelList 
                                                dataKey="progress" 
                                                position="right" 
                                                formatter={(val: number) => `${val}%`}
                                                style={{ fontSize: '10px', fontWeight: 900, fill: 'hsl(var(--primary))' }} 
                                            />
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </ChartContainer>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-muted-foreground opacity-40 italic text-sm">
                                <Activity className="h-8 w-8 mb-2" />
                                <p>No running projects to display.</p>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <div className="space-y-4">
                <Card className="shadow-sm border-primary/10 h-full">
                    <CardHeader className="pb-3 border-b bg-muted/20">
                        <div className="flex items-center gap-2">
                            <Info className="h-4 w-4 text-primary" />
                            <CardTitle className="text-[10px] font-black uppercase tracking-[0.2em]">Portfolio Context</CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-6 space-y-6">
                        <div className="space-y-1">
                            <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Total Managed Assets</p>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black">{clientSites?.length || 0}</span>
                                <span className="text-[10px] font-bold text-muted-foreground">Functional Sites</span>
                            </div>
                        </div>
                        <Separator className="border-dashed" />
                        <div className="space-y-1">
                            <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Active Engagements</p>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-primary">{activeProjectsList.length}</span>
                                <span className="text-[10px] font-bold text-primary">Technical Projects</span>
                            </div>
                        </div>
                        <Separator className="border-dashed" />
                        <div className="space-y-1">
                            <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Support Overhead</p>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-blue-600">{openTicketsForClient.length}</span>
                                <span className="text-[10px] font-bold text-blue-600">Pending Tickets</span>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Project Portfolio */}
            <div className="lg:col-span-2 space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="text-xl font-black uppercase tracking-widest flex items-center gap-2">
                        <FolderKanban className="h-5 w-5 text-primary" /> Active Project Matrix
                    </h2>
                    <Button variant="ghost" size="sm" asChild className="text-xs font-bold uppercase">
                        <Link href="/projects">View Full List <ArrowRight className="ml-1.5 h-3 w-3" /></Link>
                    </Button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeProjectsList.slice(0, 4).map(project => (
                        <Card key={project.id} className="hover:border-primary/40 transition-all cursor-pointer group shadow-sm" onClick={() => router.push(`/projects/${project.id}`)}>
                            <CardHeader className="p-4 pb-2">
                                <div className="flex justify-between items-start">
                                    <CardTitle className="text-base font-bold truncate group-hover:text-primary transition-colors">{project.name}</CardTitle>
                                    <ChevronRight className="h-4 w-4 opacity-20 group-hover:opacity-100 transition-all transform group-hover:translate-x-1" />
                                </div>
                            </CardHeader>
                            <CardContent className="p-4 pt-0">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-[9px] uppercase font-black tracking-tighter text-muted-foreground">{project.category}</span>
                                    <span className="text-[10px] font-black text-primary">{project.progress}%</span>
                                </div>
                                <Progress value={project.progress} className="h-1.5" />
                                <p className="text-[9px] text-muted-foreground mt-4 italic font-medium">Last active {formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}</p>
                            </CardContent>
                        </Card>
                    ))}
                    {activeProjectsList.length === 0 && (
                        <div className="col-span-2 py-20 text-center border border-dashed rounded-xl bg-muted/5">
                            <CheckCircle2 className="h-10 w-10 text-primary/20 mx-auto mb-3" />
                            <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Portfolio Stabilized</p>
                            <p className="text-xs text-muted-foreground mt-1">No active projects require immediate attention.</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Support Desk */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="text-xl font-black uppercase tracking-widest flex items-center gap-2">
                        <LifeBuoy className="h-5 w-5 text-blue-600" /> Support Desk
                    </h2>
                    <Button variant="ghost" size="sm" asChild className="text-xs font-bold uppercase text-blue-600">
                        <Link href="/tickets">History <ArrowRight className="ml-1.5 h-3 w-3" /></Link>
                    </Button>
                </div>

                <Card className="shadow-sm border-blue-600/10">
                    <CardHeader className="p-4 border-b bg-blue-600/5">
                        <CardTitle className="text-xs font-black uppercase tracking-widest text-blue-800">Recent Traffic</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="divide-y">
                            {openTicketsForClient.slice(0, 5).map(t => (
                                <div key={t.id} className="p-4 hover:bg-muted/30 cursor-pointer flex items-center justify-between group" onClick={() => router.push(`/tickets/${t.id}`)}>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-bold text-xs truncate group-hover:text-blue-600 transition-colors">{t.title}</p>
                                        <div className="flex items-center gap-2 mt-1">
                                            <Badge variant="outline" className={cn("text-[8px] h-3.5 px-1 font-black uppercase border-none", statusStyles[t.status])}>{t.status}</Badge>
                                            <span className="text-[9px] text-muted-foreground font-medium italic">{formatDistanceToNow(new Date(t.createdAt), { addSuffix: true })}</span>
                                        </div>
                                    </div>
                                    <Badge variant="outline" className={cn("text-[7px] h-4 font-black uppercase border-dashed", t.priority === 'Urgent' ? "bg-red-50 text-red-600 border-red-200" : "bg-white")}>{t.priority}</Badge>
                                </div>
                            ))}
                            {openTicketsForClient.length === 0 && (
                                <div className="py-12 text-center text-xs text-muted-foreground italic px-6">
                                    Queue clear. No pending support requests.
                                </div>
                            )}
                        </div>
                    </CardContent>
                    <CardFooter className="p-4 border-t bg-muted/10">
                        <Button asChild className="w-full h-9 text-[10px] font-black uppercase bg-blue-600 hover:bg-blue-700">
                            <Link href="/tickets/new"><PlusCircle className="mr-2 h-3.5 w-3.5" /> Submit Support Request</Link>
                        </Button>
                    </CardFooter>
                </Card>
            </div>
        </div>

        <footer className="text-center py-6 border-t border-dashed opacity-30 mt-12">
            <p className="text-[10px] uppercase font-black tracking-[0.5em] text-muted-foreground">Crest Client Hub | Operational Transparency Protocol V4.2</p>
        </footer>
    </div>
  );
}

/**
 * Utility to check if a date string is within a range safely
 */
function isWithinInterval(date: Date, interval: { start: Date, end: Date }) {
    return date >= interval.start && date <= interval.end;
}
