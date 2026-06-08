'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useValue, useFirestore, useMemoFirebase, useAuth, useDoc } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import type { Client, Ticket, TicketStatus, ProjectHandover, CompanyProfile, AMC, UserProfile, Schedule, Project, Troubleshooting, GeneralTask, Inspection } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  FolderKanban, 
  Calendar, CalendarPlus, MapPin, Clock, 
  LifeBuoy, Wrench, AlertCircle as AlertCircleIcon, 
  PlusCircle, Package, ChevronRight, BarChart3, Users,
  TrendingUp, Zap, ListTodo, ShieldAlert, BadgeCheck, ClipboardCheck, FileText, UserCheck, UserMinus,
  PieChart as PieChartIcon, Activity, ShieldQuestion, ClipboardList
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
  LabelList,
  Legend
} from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

const chartConfig = {
  active: {
    label: "Active / Pending",
    color: "hsl(var(--primary))",
  },
  completed: {
    label: "Completed / Resolved",
    color: "hsl(var(--chart-3))",
  },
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

  const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
  const { data: generalTasks, isLoading: isGeneralTasksLoading } = useCollection<GeneralTask>(generalTasksCollection);

  const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
  const { data: inspections, isLoading: isInspectionsLoading } = useCollection<Inspection>(inspectionsCollection);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const handoversQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'handovers') : null), [firestore]);
  const { data: handovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversQuery);

  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyLoading } = useDoc<CompanyProfile>(companyProfileRef);

  // Aggregates & Derived Data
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

  const overdueTasks = useMemo(() => {
    if (!now || !projects) return [];
    const allTasks = projects.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []);
    return allTasks.filter(t => t.dueDate && new Date(t.dueDate) < now && t.status !== 'Done');
  }, [projects, now]);

  const staffStats = useMemo(() => {
    if (!allUsers) return { onDuty: 0, onVacation: 0, total: 0 };
    const staff = allUsers.filter(u => u.role !== 'client' && u.role !== 'sales' && u.status === 'active');
    return {
        onDuty: staff.filter(u => u.dutyStatus !== 'on-vacation').length,
        onVacation: staff.filter(u => u.dutyStatus === 'on-vacation').length,
        total: staff.length
    };
  }, [allUsers]);

  const unifiedPortfolioData = useMemo(() => {
    if (!projects || !troubleshootings || !generalTasks || !inspections) return [];

    // 1. Projects
    const projectsActive = activeProjectsList.length;
    const projectsCompleted = projects.length - projectsActive;

    // 2. Troubleshooting
    const tsActive = troubleshootings.filter(ts => ts.status === 'Pending' || ts.status === 'In Progress').length;
    const tsCompleted = troubleshootings.filter(ts => ts.status === 'Resolved').length;

    // 3. General Tasks
    const gtActive = generalTasks.filter(gt => gt.status !== 'Done').length;
    const gtCompleted = generalTasks.filter(gt => gt.status === 'Done').length;

    // 4. Inspections
    const inspectActive = inspections.filter(i => i.status === 'Scheduled' || i.status === 'In Progress').length;
    const inspectCompleted = inspections.filter(i => i.status === 'Completed').length;

    return [
      { name: "Projects", active: projectsActive, completed: projectsCompleted },
      { name: "Repair (TS)", active: tsActive, completed: tsCompleted },
      { name: "Gen. Tasks", active: gtActive, completed: gtCompleted },
      { name: "Inspections", active: inspectActive, completed: inspectCompleted },
    ];
  }, [projects, activeProjectsList, troubleshootings, generalTasks, inspections]);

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

  const isLoading = isAuthLoading || isProjectsLoading || isClientsLoading || isTicketsLoading || isAmcsLoading || isUsersLoading || isHandoversLoading || isCompanyLoading || isTroubleshootingsLoading || isGeneralTasksLoading || isInspectionsLoading;

  if (isLoading) {
    return (
      <div className="p-8 space-y-6">
        <Skeleton className="h-16 w-full rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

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

        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
            <div className="flex flex-col p-4 bg-card border rounded-xl shadow-sm">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Projects</span>
                <span className="text-2xl font-black text-primary">{activeProjectsList.length}</span>
            </div>
            <div className="flex flex-col p-4 bg-card border rounded-xl shadow-sm">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Issues (TS)</span>
                <span className="text-2xl font-black text-blue-600">{(troubleshootings || []).filter(t => t.status !== 'Resolved' && t.status !== 'Cancelled').length}</span>
            </div>
            <div className="flex flex-col p-4 bg-card border rounded-xl shadow-sm">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Gen. Tasks</span>
                <span className="text-2xl font-black text-indigo-600">{(generalTasks || []).filter(t => t.status !== 'Done').length}</span>
            </div>
            <div className="flex flex-col p-4 bg-card border rounded-xl shadow-sm">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">PPM Due</span>
                <span className="text-2xl font-black text-orange-600">{upcomingMaintenance.length}</span>
            </div>
            <div className="flex flex-col p-4 bg-card border rounded-xl shadow-sm">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Team Duty</span>
                <span className="text-2xl font-black">{staffStats.onDuty} / {staffStats.total}</span>
            </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Unified Mastery Chart */}
            <Card className="lg:col-span-12 overflow-hidden shadow-md">
                <CardHeader className="flex flex-row items-center justify-between pb-6 border-b bg-muted/20">
                    <div>
                        <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                            <Activity className="h-4 w-4 text-primary" />
                            Unified Operational Lifecycle Mastery
                        </CardTitle>
                        <CardDescription>Consolidated analysis of Projects, Repairs, General Tasks, and Inspections.</CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="h-[450px] pt-10">
                    <ChartContainer config={chartConfig} className="h-full w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={unifiedPortfolioData}
                                margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
                            >
                                <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.3} />
                                <XAxis 
                                    dataKey="name" 
                                    tickLine={false} 
                                    axisLine={false} 
                                    tick={{ fontSize: 11, fontWeight: 800 }} 
                                />
                                <YAxis 
                                    tickLine={false} 
                                    axisLine={false} 
                                    tick={{ fontSize: 10 }}
                                />
                                <ChartTooltip content={<ChartTooltipContent />} />
                                <Legend 
                                    verticalAlign="top" 
                                    align="right" 
                                    wrapperStyle={{ paddingBottom: '20px' }}
                                />
                                <Bar 
                                    dataKey="active" 
                                    name="Active / Pending" 
                                    fill="hsl(var(--primary))" 
                                    radius={[4, 4, 0, 0]} 
                                    barSize={40}
                                >
                                    <LabelList dataKey="active" position="top" style={{ fontSize: '10px', fontWeight: 700 }} />
                                </Bar>
                                <Bar 
                                    dataKey="completed" 
                                    name="Completed / Resolved" 
                                    fill="hsl(var(--chart-3))" 
                                    radius={[4, 4, 0, 0]} 
                                    barSize={40}
                                >
                                    <LabelList dataKey="completed" position="top" style={{ fontSize: '10px', fontWeight: 700 }} />
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartContainer>
                </CardContent>
            </Card>

            {/* Sub Grid: Progress and Alerts */}
            <div className="lg:col-span-8 space-y-6">
                <AdminHandoverNotification handovers={(handovers || []).filter(h => h.status === 'accepted')} />
                
                <Card className="shadow-md">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 border-b">
                        <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2 text-primary">
                            <FolderKanban className="h-4 w-4" />
                            Live Project Operational Stream
                        </CardTitle>
                        <Button variant="ghost" size="sm" asChild className="text-[10px] font-bold uppercase">
                            <Link href="/projects">Portfolio <ChevronRight className="ml-1 h-3 w-3" /></Link>
                        </Button>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader className="bg-muted/30">
                                <TableRow>
                                    <TableHead className="text-[10px] uppercase font-black px-6 h-10">Project</TableHead>
                                    <TableHead className="text-[10px] uppercase font-black h-10 w-[250px]">Completion</TableHead>
                                    <TableHead className="text-[10px] uppercase font-black text-right pr-6 h-10">Last Touch</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {activeProjectsList.slice(0, 5).map(project => (
                                    <TableRow key={project.id} className="cursor-pointer hover:bg-muted/20" onClick={() => router.push(`/projects/${project.id}`)}>
                                        <TableCell className="px-6 py-4">
                                            <p className="font-bold text-xs">{project.name}</p>
                                            <p className="text-[10px] text-muted-foreground uppercase">{project.clientName}</p>
                                        </TableCell>
                                        <TableCell className="py-4">
                                            <div className="flex items-center gap-3">
                                                <Progress value={project.progress} className="h-1.5 flex-1" />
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

            <div className="lg:col-span-4 space-y-6">
                <Card className="bg-primary/5 border-primary/20 border-dashed shadow-sm">
                    <CardHeader className="pb-3 border-b border-primary/10">
                        <CardTitle className="text-xs font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2">
                            <Zap className="h-4 w-4 fill-primary" /> Intelligence Feed
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 pt-4">
                        {overdueTasks.length > 0 && (
                            <div className="flex items-start gap-3">
                                <div className="h-6 w-6 rounded bg-destructive/10 flex items-center justify-center flex-shrink-0">
                                    <AlertCircleIcon className="h-3.5 w-3.5 text-destructive" />
                                </div>
                                <div>
                                    <p className="text-[11px] leading-tight font-black text-destructive uppercase">SLA Breach Detected</p>
                                    <p className="text-[10px] text-muted-foreground mt-1">
                                        {overdueTasks.length} technical tasks are overdue. 
                                    </p>
                                </div>
                            </div>
                        )}
                        <div className="flex items-start gap-3">
                            <div className="h-6 w-6 rounded bg-primary/10 flex items-center justify-center flex-shrink-0">
                                <Wrench className="h-3.5 w-3.5 text-primary" />
                            </div>
                            <div>
                                <p className="text-[11px] leading-tight font-black text-primary uppercase">Maintenance Active</p>
                                <p className="text-[10px] text-muted-foreground mt-1">
                                    {upcomingMaintenance.length} PPM visits scheduled this week.
                                </p>
                            </div>
                        </div>
                    </CardContent>
                    <CardFooter className="pt-0 border-t border-primary/10 mt-4">
                        <Button variant="link" size="sm" asChild className="text-[10px] h-auto py-3 font-black uppercase text-primary tracking-widest w-full">
                            <Link href="/reports">Full Operational Audit</Link>
                        </Button>
                    </CardFooter>
                </Card>

                <Card className="shadow-md">
                    <CardHeader className="pb-4">
                        <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                            <Users className="h-4 w-4" /> Personnel Deployment
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center justify-between text-xs mb-2">
                            <span className="font-bold text-muted-foreground uppercase">On-Site Engagement</span>
                            <span className="font-black text-primary">{staffStats.onDuty} staff active</span>
                        </div>
                        <Progress value={(staffStats.onDuty / staffStats.total) * 100} className="h-1.5" />
                        <div className="pt-2">
                            <p className="text-[10px] font-black uppercase text-muted-foreground tracking-tighter mb-3">Staff Away / Inactive</p>
                            <div className="flex flex-wrap gap-2">
                                {allUsers?.filter(u => (u.dutyStatus === 'on-vacation' || u.jobType === 'Resigned' || u.jobType === 'Terminated') && u.role !== 'client').slice(0, 8).map(u => (
                                    <TooltipProvider key={u.uid}>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <Avatar className={cn("h-8 w-8 border", u.status === 'disabled' ? "grayscale border-destructive/50" : "grayscale opacity-60")}>
                                                    <AvatarImage src={u.photoURL || undefined} />
                                                    <AvatarFallback className="text-[10px]">{u.displayName?.charAt(0)}</AvatarFallback>
                                                </Avatar>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                                <p className="text-xs font-bold">{u.displayName || u.email}</p>
                                                <p className="text-[10px] uppercase font-black opacity-60">{u.jobType || 'Away'}</p>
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

  // Client / Staff specific simplified dashboard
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
