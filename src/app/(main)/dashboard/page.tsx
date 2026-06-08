'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useValue, useFirestore, useMemoFirebase, useAuth, useDoc } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import type { Client, Ticket, TicketStatus, ProjectHandover, CompanyProfile, AMC, UserProfile, Schedule, Project, Troubleshooting } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  FolderKanban, 
  Calendar, CalendarPlus, MapPin, Clock, 
  LifeBuoy, Wrench, AlertCircle as AlertCircleIcon, 
  PlusCircle, Package, ChevronRight, BarChart3, Users,
  TrendingUp, Zap, ListTodo, ShieldAlert, BadgeCheck, ClipboardCheck, FileText, UserCheck, UserMinus,
  PieChart as PieChartIcon, Activity, ShieldQuestion
} from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { Table, TableBody, TableCell, TableRow, TableHeader, TableHead } from '@/components/ui/table';
import { format, formatDistanceToNow, addDays, startOfDay } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import AdminHandoverNotification from '@/components/dashboard/admin-handover-notification';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Cell,
  PieChart,
  Pie,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Bar,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  LabelList
} from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

const statusColors: Record<TicketStatus, string> = {
    Open: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Resolved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Closed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

const chartConfig = {
  progress: {
    label: "Progress",
    color: "hsl(var(--primary))",
  },
  count: {
    label: "Count",
    color: "hsl(var(--primary))",
  },
  active: {
    label: "Active",
    color: "hsl(var(--primary))",
  },
  completed: {
    label: "Completed",
    color: "hsl(var(--chart-2))",
  },
  planning: {
    label: "Planning",
    color: "hsl(var(--muted))",
  }
} satisfies ChartConfig;

export default function DashboardPage() {
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const firestore = useFirestore();
  const router = useRouter();
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isAdmin = profile?.role === 'admin';
  const isManager = profile?.role === 'manager';
  const isClient = profile?.role === 'client';

  // Collection Data Fetching
  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const ticketsQuery = useMemoFirebase(() => {
      if (!firestore || !profile) return null;
      const baseQuery = collection(firestore, 'tickets');
      if (isAdmin || isManager) return baseQuery;
      if (isClient) {
          const ids = profile.clientIds || (profile.clientId ? [profile.clientId] : []);
          if (ids.length === 0) return null;
          return query(baseQuery, where('clientId', 'in', ids));
      }
      return query(baseQuery, where('assignedToUids', 'array-contains', profile.uid));
  }, [firestore, profile, isAdmin, isManager, isClient]);
  const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsQuery);

  const troubleshootingsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    const baseQuery = collection(firestore, 'troubleshooting');
    if (isAdmin || isManager) return baseQuery;
    if (isClient) {
        const ids = profile.clientIds || (profile.clientId ? [profile.clientId] : []);
        if (ids.length === 0) return null;
        return query(baseQuery, where('clientId', 'in', ids));
    }
    return query(baseQuery, where('memberUids', 'array-contains', profile.uid));
  }, [firestore, profile, isAdmin, isManager, isClient]);
  const { data: troubleshootings, isLoading: isTroubleshootingsLoading } = useCollection<Troubleshooting>(troubleshootingsQuery);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
  const { data: allSchedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

  const handoversQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'handovers') : null), [firestore]);
  const { data: handovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversQuery);

  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyLoading } = useDoc<CompanyProfile>(companyProfileRef);

  // Aggregates & Derived Data
  const allTasks = useMemo(() => projects?.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []) || [], [projects]);
  
  const overdueTasks = useMemo(() => {
    if (!now) return [];
    return allTasks.filter(t => new Date(t.dueDate) < now && t.status !== 'Done');
  }, [allTasks, now]);

  const urgentTickets = useMemo(() => {
    return (tickets || []).filter(t => (t.priority === 'Urgent' || t.priority === 'High') && t.status !== 'Closed' && t.status !== 'Resolved');
  }, [tickets]);

  const openTroubleshootings = useMemo(() => {
    return (troubleshootings || []).filter(ts => ts.status === 'Pending' || ts.status === 'In Progress');
  }, [troubleshootings]);

  const staffStats = useMemo(() => {
    if (!allUsers) return { onDuty: 0, onVacation: 0, total: 0 };
    const staff = allUsers.filter(u => u.role !== 'client' && u.role !== 'sales' && u.status === 'active');
    return {
        onDuty: staff.filter(u => u.dutyStatus !== 'on-vacation').length,
        onVacation: staff.filter(u => u.dutyStatus === 'on-vacation').length,
        total: staff.length
    };
  }, [allUsers]);

  const projectStatusData = useMemo(() => {
    if (!projects) return [];
    const active = projects.filter(p => {
        const tasks = p.workScopes.flatMap(ws => ws.tasks);
        return tasks.length > 0 && !tasks.every(t => t.status === 'Done');
    }).length;
    const completed = projects.filter(p => {
        const tasks = p.workScopes.flatMap(ws => ws.tasks);
        return tasks.length > 0 && tasks.every(t => t.status === 'Done');
    }).length;
    const planning = projects.filter(p => p.workScopes.length === 0).length;

    return [
      { name: "Active", value: active, fill: "hsl(var(--primary))" },
      { name: "Completed", value: completed, fill: "hsl(var(--chart-2))" },
      { name: "Planning", value: planning, fill: "hsl(var(--muted))" },
    ];
  }, [projects]);

  const activeProjectsList = useMemo(() => {
      if (!projects) return [];
      return projects.filter(p => {
          const tasks = p.workScopes.flatMap(ws => ws.tasks);
          return tasks.length > 0 && !tasks.every(t => t.status === 'Done');
      }).map(p => {
          const tasks = p.workScopes.flatMap(ws => ws.tasks);
          const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
          const doneQty = tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
          const progress = totalQty > 0 ? Math.round((doneQty / totalQty) * 100) : 0;
          return { ...p, progress };
      }).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [projects]);

  const ticketPriorityData = useMemo(() => {
    if (!tickets) return [];
    const counts = tickets.reduce((acc, t) => {
        acc[t.priority] = (acc[t.priority] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

    return [
        { priority: 'Urgent', count: counts['Urgent'] || 0 },
        { priority: 'High', count: counts['High'] || 0 },
        { priority: 'Medium', count: counts['Medium'] || 0 },
        { priority: 'Low', count: counts['Low'] || 0 },
    ];
  }, [tickets]);

  const troubleshootingStatusData = useMemo(() => {
    if (!troubleshootings) return [];
    const counts = troubleshootings.reduce((acc, ts) => {
        acc[ts.status] = (acc[ts.status] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

    return [
      { name: 'Pending', value: counts['Pending'] || 0, fill: "hsl(var(--destructive))" },
      { name: 'In Progress', value: counts['In Progress'] || 0, fill: "hsl(var(--chart-4))" },
      { name: 'Resolved', value: counts['Resolved'] || 0, fill: "hsl(var(--primary))" },
    ];
  }, [troubleshootings]);

  const upcomingMaintenance = useMemo(() => {
    if (!amcs || !now) return [];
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
    return list.sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
  }, [amcs, now]);

  const isLoading = isAuthLoading || isProjectsLoading || isClientsLoading || isTicketsLoading || isAmcsLoading || isUsersLoading || isSchedulesLoading || isHandoversLoading || isCompanyLoading || isTroubleshootingsLoading;

  if (isLoading) {
    return (
      <div className="p-8 space-y-6">
        <div className="flex items-center gap-4">
            <Skeleton className="h-16 w-16 rounded-lg" />
            <div className="space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-32" />
            </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  // Common Header for Admin/Manager
  const AdminHeader = () => (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-4">
            {companyProfile?.logoUrl ? (
                <img src={companyProfile.logoUrl} className="h-16 w-auto object-contain rounded-lg border bg-white p-1" alt="Logo" />
            ) : (
                <div className="h-16 w-16 bg-primary rounded-lg flex items-center justify-center text-primary-foreground">
                    <Zap className="h-8 w-8" />
                </div>
            )}
            <div>
                <h1 className="text-2xl font-black font-headline tracking-tight uppercase">{companyProfile?.name || 'Operational Command'}</h1>
                <div className="flex items-center gap-2 mt-1">
                    <Badge variant="outline" className="text-[10px] h-5 font-black uppercase tracking-widest bg-primary/5 text-primary border-primary/20">
                        {profile?.role} Access
                    </Badge>
                    <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-tighter">System Health: Optimal</span>
                </div>
            </div>
        </div>
        <div className="flex items-center gap-3">
            <div className="text-right hidden md:block">
                <p className="text-xl font-black font-headline leading-none">{now ? format(now, 'p') : ''}</p>
                <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest mt-1">{now ? format(now, 'EEEE, MMM dd') : ''}</p>
            </div>
            <Separator orientation="vertical" className="h-10 mx-2 hidden md:block" />
            <Button asChild size="sm" className="shadow-lg shadow-primary/20">
                <Link href="/schedule/new">
                    <CalendarPlus className="mr-2 h-4 w-4" /> Daily Plan
                </Link>
            </Button>
        </div>
    </div>
  );

  if (isAdmin || isManager) {
    return (
      <div className="space-y-6 pb-12 px-2 sm:px-4">
        <AdminHeader />

        {/* Top KPI Strip - Compact */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
            <div className="flex flex-col p-4 bg-card border rounded-xl">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Projects</span>
                <span className="text-2xl font-black text-primary">{activeProjectsList.length}</span>
            </div>
            <div className="flex flex-col p-4 bg-card border rounded-xl">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Overdue</span>
                <span className={cn("text-2xl font-black", overdueTasks.length > 0 ? "text-destructive" : "text-foreground")}>{overdueTasks.length}</span>
            </div>
            <div className="flex flex-col p-4 bg-card border rounded-xl">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">PPM Due</span>
                <span className="text-2xl font-black text-orange-600">{upcomingMaintenance.length}</span>
            </div>
            <div className="flex flex-col p-4 bg-card border rounded-xl">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Pending TS</span>
                <span className="text-2xl font-black text-blue-600">{openTroubleshootings.length}</span>
            </div>
            <div className="flex flex-col p-4 bg-card border rounded-xl">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Force</span>
                <span className="text-2xl font-black">{staffStats.onDuty} / {staffStats.total}</span>
            </div>
        </div>

        {/* Main Analytics Focus Area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* LARGE CENTER: Project Progress Visualization */}
            <Card className="lg:col-span-8 overflow-hidden shadow-md">
                <CardHeader className="flex flex-row items-center justify-between pb-6">
                    <div>
                        <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                            <Activity className="h-4 w-4 text-primary" />
                            Operational Progress Matrix
                        </CardTitle>
                        <CardDescription>Visualizing real-time technical completion across active projects.</CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="h-[400px]">
                    <ChartContainer config={chartConfig} className="h-full w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={activeProjectsList.slice(0, 10)}
                                layout="vertical"
                                margin={{ left: -20, right: 30 }}
                            >
                                <CartesianGrid horizontal={false} strokeDasharray="3 3" opacity={0.3} />
                                <XAxis type="number" hide />
                                <YAxis
                                    dataKey="name"
                                    type="category"
                                    tickLine={false}
                                    tickMargin={10}
                                    axisLine={false}
                                    width={150}
                                    tick={{ fontSize: 10, fontWeight: 700 }}
                                />
                                <ChartTooltip
                                    cursor={{ fill: 'hsl(var(--muted))', opacity: 0.2 }}
                                    content={<ChartTooltipContent hideLabel />}
                                />
                                <Bar
                                    dataKey="progress"
                                    fill="hsl(var(--primary))"
                                    radius={[0, 4, 4, 0]}
                                    barSize={20}
                                >
                                    <LabelList
                                        dataKey="progress"
                                        position="right"
                                        offset={8}
                                        className="fill-foreground font-black text-[10px]"
                                        formatter={(val: number) => `${val}%`}
                                    />
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartContainer>
                </CardContent>
            </Card>

            {/* RIGHT SIDE: Distribution Charts */}
            <div className="lg:col-span-4 space-y-6">
                <Card className="shadow-md">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                            <PieChartIcon className="h-3 w-3" /> Portfolio status
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="h-[180px] pt-0">
                        <ChartContainer config={chartConfig} className="h-full w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={projectStatusData}
                                        dataKey="value"
                                        nameKey="name"
                                        innerRadius={40}
                                        outerRadius={60}
                                        paddingAngle={4}
                                    >
                                        {projectStatusData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.fill} />
                                        ))}
                                    </Pie>
                                    <ChartTooltip content={<ChartTooltipContent />} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartContainer>
                        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-1">
                            {projectStatusData.map((item, i) => (
                                <div key={i} className="flex items-center gap-1.5">
                                    <div className="h-2 w-2 rounded-full" style={{ backgroundColor: item.fill }} />
                                    <span className="text-[9px] font-black uppercase tracking-tighter text-muted-foreground">{item.name}: {item.value}</span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                <Card className="shadow-md">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                            <ShieldQuestion className="h-3 w-3 text-primary" /> Troubleshooting Lifecycle
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="h-[180px] pt-0">
                        <ChartContainer config={chartConfig} className="h-full w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={troubleshootingStatusData}
                                        dataKey="value"
                                        nameKey="name"
                                        innerRadius={40}
                                        outerRadius={60}
                                        paddingAngle={4}
                                    >
                                        {troubleshootingStatusData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.fill} />
                                        ))}
                                    </Pie>
                                    <ChartTooltip content={<ChartTooltipContent />} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartContainer>
                        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-1">
                            {troubleshootingStatusData.map((item, i) => (
                                <div key={i} className="flex items-center gap-1.5">
                                    <div className="h-2 w-2 rounded-full" style={{ backgroundColor: item.fill }} />
                                    <span className="text-[9px] font-black uppercase tracking-tighter text-muted-foreground">{item.name}: {item.value}</span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>

        {/* Lower Grid: Operational Drill-down */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left: Alerts and Tasks */}
            <div className="lg:col-span-8 space-y-6">
                <AdminHandoverNotification handovers={(handovers || []).filter(h => h.status === 'accepted')} />
                
                <Card className="shadow-md">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 border-b">
                        <div>
                            <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2 text-primary">
                                <FolderKanban className="h-4 w-4" />
                                Project Operational Logs
                            </CardTitle>
                        </div>
                        <Button variant="ghost" size="sm" asChild className="h-8 text-[10px] font-bold uppercase tracking-widest">
                            <Link href="/projects">Full Portfolio <ChevronRight className="ml-1 h-3 w-3" /></Link>
                        </Button>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader className="bg-muted/30">
                                <TableRow>
                                    <TableHead className="text-[10px] uppercase font-black px-6 h-10">Name</TableHead>
                                    <TableHead className="text-[10px] uppercase font-black h-10">Client</TableHead>
                                    <TableHead className="text-[10px] uppercase font-black h-10 w-[200px]">Progress</TableHead>
                                    <TableHead className="text-[10px] uppercase font-black text-right pr-6 h-10">Updated</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {activeProjectsList.slice(0, 8).map(project => (
                                    <TableRow key={project.id} className="cursor-pointer hover:bg-muted/20" onClick={() => router.push(`/projects/${project.id}`)}>
                                        <TableCell className="px-6 py-4">
                                            <p className="font-bold text-xs">{project.name}</p>
                                        </TableCell>
                                        <TableCell className="py-4">
                                            <Badge variant="outline" className="text-[9px] font-black h-5 uppercase border-primary/20 bg-primary/5 text-primary">
                                                {project.clientName}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="py-4">
                                            <div className="flex items-center gap-3">
                                                <Progress value={project.progress} className="h-1 flex-1" />
                                                <span className="text-[10px] font-black text-primary w-8 text-right">{project.progress}%</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right pr-6 py-4 text-[10px] font-medium text-muted-foreground">
                                            {formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            {/* Right: Operational Health & Staff */}
            <div className="lg:col-span-4 space-y-6">
                 <Card className="bg-primary/5 border-primary/20 border-dashed shadow-sm">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-xs font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2">
                            <Zap className="h-4 w-4 fill-primary" /> Executive Insight
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-start gap-3">
                            <div className="h-6 w-6 rounded bg-destructive/10 flex items-center justify-center flex-shrink-0">
                                <AlertCircleIcon className="h-3.5 w-3.5 text-destructive" />
                            </div>
                            <div>
                                <p className="text-[11px] leading-tight font-black text-destructive">RESOURCE CRITICAL</p>
                                <p className="text-[10px] text-muted-foreground mt-1">
                                    {overdueTasks.length} technical tasks have breached their SLA. 
                                </p>
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <div className="h-6 w-6 rounded bg-primary/10 flex items-center justify-center flex-shrink-0">
                                <Wrench className="h-3.5 w-3.5 text-primary" />
                            </div>
                            <div>
                                <p className="text-[11px] leading-tight font-black text-primary">COMPLIANCE ACTIVE</p>
                                <p className="text-[10px] text-muted-foreground mt-1">
                                    {upcomingMaintenance.length} PPM visits pending this week.
                                </p>
                            </div>
                        </div>
                        {openTroubleshootings.length > 0 && (
                             <div className="flex items-start gap-3">
                                <div className="h-6 w-6 rounded bg-blue-100 flex items-center justify-center flex-shrink-0">
                                    <ShieldQuestion className="h-3.5 w-3.5 text-blue-600" />
                                </div>
                                <div>
                                    <p className="text-[11px] leading-tight font-black text-blue-600">FIELD REPAIR QUEUE</p>
                                    <p className="text-[10px] text-muted-foreground mt-1">
                                        {openTroubleshootings.length} sessions require technical resolution.
                                    </p>
                                </div>
                            </div>
                        )}
                    </CardContent>
                    <CardFooter className="pt-0">
                        <Button variant="link" size="sm" asChild className="text-[10px] h-auto p-0 font-black uppercase text-primary tracking-widest">
                            <Link href="/reports">Full System Audit</Link>
                        </Button>
                    </CardFooter>
                </Card>

                <Card className="shadow-md">
                    <CardHeader className="pb-4">
                        <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                            <Users className="h-4 w-4" /> Force Presence
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center justify-between text-xs mb-2">
                            <span className="font-bold text-muted-foreground uppercase">On Duty</span>
                            <span className="font-black text-primary">{staffStats.onDuty} staff</span>
                        </div>
                        <Progress value={(staffStats.onDuty / staffStats.total) * 100} className="h-1.5" />
                        
                        <Separator className="my-4" />
                        
                        <div className="space-y-3">
                            <p className="text-[10px] font-black uppercase text-muted-foreground tracking-tighter">Inactive / Away</p>
                            <div className="flex flex-wrap gap-2">
                                {allUsers?.filter(u => u.dutyStatus === 'on-vacation' && u.role !== 'client').map(u => (
                                    <TooltipProvider key={u.uid}>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <Avatar className="h-8 w-8 border grayscale">
                                                    <AvatarImage src={u.photoURL || undefined} />
                                                    <AvatarFallback className="text-[10px]">{u.displayName?.charAt(0)}</AvatarFallback>
                                                </Avatar>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                                <p className="text-xs font-bold">{u.displayName || u.email}</p>
                                                <p className="text-[10px] uppercase font-black opacity-60">Away</p>
                                            </TooltipContent>
                                        </Tooltip>
                                    </TooltipProvider>
                                ))}
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 px-4 pb-12">
        <div className="flex items-center gap-4 mb-6">
            {companyProfile?.logoUrl && (
                <Avatar className="h-16 w-16">
                    <AvatarImage src={companyProfile.logoUrl} className="object-cover" />
                    <AvatarFallback>{companyProfile.name?.charAt(0)}</AvatarFallback>
                </Avatar>
            )}
            <div>
                <h1 className="text-sm font-headline font-bold uppercase tracking-tight">{companyProfile?.name || 'Dashboard'}</h1>
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">{isClient ? 'Portal' : 'Staff'} • {now ? format(now, 'PPP') : ''}</p>
            </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-[10px] font-bold uppercase text-muted-foreground">My Projects</CardTitle>
                    <FolderKanban className="h-4 w-4 text-primary" />
                </CardHeader>
                <CardContent>
                    <div className="text-xl font-bold">{projects?.length || 0}</div>
                    <Link href="/projects" className="text-[10px] text-primary hover:underline">View projects</Link>
                </CardContent>
            </Card>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-[10px] font-bold uppercase text-muted-foreground">Open Tickets</CardTitle>
                    <LifeBuoy className="h-4 w-4 text-blue-500" />
                </CardHeader>
                <CardContent>
                    <div className="text-xl font-bold">{tickets?.filter(t => t.status !== 'Closed' && t.status !== 'Resolved').length || 0}</div>
                    <Link href="/tickets" className="text-[10px] text-primary hover:underline">Support desk</Link>
                </CardContent>
            </Card>
        </div>
    </div>
  );
}
