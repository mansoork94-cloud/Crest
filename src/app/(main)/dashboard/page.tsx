'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useAuth, useDoc } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import type { Client, Ticket, ProjectHandover, CompanyProfile, AMC, UserProfile, Troubleshooting, GeneralTask, Inspection } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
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
import { Progress } from '@/components/ui/progress';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Bar,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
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
    label: "Active",
    color: "hsl(var(--primary))",
  },
  completed: {
    label: "Done",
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
    if (!allUsers) return { onDuty: 0, total: 0 };
    const staff = allUsers.filter(u => u.role !== 'client' && u.role !== 'sales' && u.status === 'active');
    return {
        onDuty: staff.filter(u => u.dutyStatus !== 'on-vacation' && u.jobType !== 'Resigned' && u.jobType !== 'Terminated').length,
        total: staff.length
    };
  }, [allUsers]);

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
    return list;
  }, [amcs, now]);

  const isLoading = isAuthLoading || isProjectsLoading || isClientsLoading || isTicketsLoading || isAmcsLoading || isUsersLoading || isHandoversLoading || isCompanyLoading || isTroubleshootingsLoading || isGeneralTasksLoading || isInspectionsLoading;

  if (isLoading) {
    return <div className="p-8"><Skeleton className="h-screen w-full" /></div>;
  }

  if (isAdmin || isManager) {
    return (
      <div className="h-[calc(100vh-4rem)] flex flex-col gap-3 pb-2 px-2 overflow-hidden">
        {/* Condensed Header */}
        <div className="flex items-center justify-between bg-card border px-4 py-2 rounded-lg shadow-sm">
            <div className="flex items-center gap-3">
                <div className="h-10 w-10 bg-primary rounded flex items-center justify-center text-primary-foreground">
                    <Zap className="h-6 w-6" />
                </div>
                <div>
                    <h1 className="text-sm font-black uppercase tracking-widest">{companyProfile?.name || 'Operational Command'}</h1>
                    <p className="text-[10px] text-muted-foreground font-bold leading-none">System Healthy • {profile?.role} Mode</p>
                </div>
            </div>
            <div className="flex items-center gap-4">
                <div className="text-right">
                    <p className="text-lg font-black leading-none">{now ? format(now, 'p') : ''}</p>
                    <p className="text-[9px] uppercase font-bold text-muted-foreground mt-1">{now ? format(now, 'EEE, MMM dd') : ''}</p>
                </div>
                <Button asChild size="sm" className="h-8 text-xs">
                    <Link href="/schedule/new"><CalendarPlus className="mr-2 h-3.5 w-3.5" /> Plan</Link>
                </Button>
            </div>
        </div>

        <div className="grid grid-cols-12 gap-3 flex-1 overflow-hidden">
            {/* Left Operational Stack (8 cols) */}
            <div className="col-span-8 flex flex-col gap-3 overflow-hidden">
                {/* Unified Analytics Chart */}
                <Card className="flex-1 shadow-sm flex flex-col overflow-hidden min-h-[300px]">
                    <CardHeader className="py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                            <Activity className="h-3.5 w-3.5 text-primary" /> Lifecycle Mastery
                        </CardTitle>
                        <Badge variant="outline" className="text-[9px] h-4">Real-time Portfolios</Badge>
                    </CardHeader>
                    <CardContent className="flex-1 p-2 pt-6 overflow-hidden">
                        <ChartContainer config={chartConfig} className="h-full w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={unifiedPortfolioData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                    <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.2} />
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 9, fontWeight: 700 }} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 8 }} />
                                    <ChartTooltip content={<ChartTooltipContent />} />
                                    <Bar dataKey="active" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} barSize={30}>
                                        <LabelList dataKey="active" position="top" style={{ fontSize: '9px', fontWeight: 700 }} />
                                    </Bar>
                                    <Bar dataKey="completed" fill="hsl(var(--chart-3))" radius={[2, 2, 0, 0]} barSize={30}>
                                        <LabelList dataKey="completed" position="top" style={{ fontSize: '9px', fontWeight: 700 }} />
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartContainer>
                    </CardContent>
                </Card>

                {/* Project Operational Table */}
                <Card className="shadow-sm overflow-hidden h-[240px]">
                    <CardHeader className="py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                            <FolderKanban className="h-3.5 w-3.5 text-primary" /> Live Stream
                        </CardTitle>
                        <Button variant="ghost" size="sm" asChild className="h-6 text-[9px] uppercase font-bold">
                            <Link href="/projects">Details <ChevronRight className="h-2.5 w-2.5" /></Link>
                        </Button>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader className="bg-muted/30">
                                <TableRow className="h-8">
                                    <TableHead className="text-[9px] uppercase px-4">Entity</TableHead>
                                    <TableHead className="text-[9px] uppercase">Completion</TableHead>
                                    <TableHead className="text-[9px] uppercase text-right px-4">Activity</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {activeProjectsList.slice(0, 4).map(p => (
                                    <TableRow key={p.id} className="h-10 cursor-pointer hover:bg-muted/30" onClick={() => router.push(`/projects/${p.id}`)}>
                                        <TableCell className="px-4 py-1">
                                            <p className="font-bold text-[11px] leading-none">{p.name}</p>
                                            <p className="text-[9px] text-muted-foreground uppercase">{p.clientName}</p>
                                        </TableCell>
                                        <TableCell className="py-1">
                                            <div className="flex items-center gap-2">
                                                <Progress value={p.progress} className="h-1 flex-1" />
                                                <span className="text-[9px] font-black w-6">{p.progress}%</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right px-4 py-1 text-[9px] font-medium text-muted-foreground">
                                            {formatDistanceToNow(new Date(p.updatedAt), { addSuffix: true })}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            {/* Right Intelligence Panel (4 cols) */}
            <div className="col-span-4 flex flex-col gap-3 overflow-hidden">
                {/* Vertical KPI Strip */}
                <div className="grid grid-cols-2 gap-2">
                    {[
                        { label: 'Projects', val: activeProjectsList.length, color: 'text-primary' },
                        { label: 'Repairs', val: (troubleshootings || []).filter(t => t.status !== 'Resolved').length, color: 'text-blue-600' },
                        { label: 'Tasks', val: (generalTasks || []).filter(t => t.status !== 'Done').length, color: 'text-indigo-600' },
                        { label: 'PPM Due', val: upcomingMaintenance.length, color: 'text-orange-600' },
                    ].map((kpi, i) => (
                        <div key={i} className="bg-card border rounded-lg p-2 shadow-sm text-center">
                            <p className="text-[8px] font-black uppercase text-muted-foreground leading-none">{kpi.label}</p>
                            <p className={cn("text-lg font-black mt-1", kpi.color)}>{kpi.val}</p>
                        </div>
                    ))}
                </div>

                <AdminHandoverNotification handovers={(handovers || []).filter(h => h.status === 'accepted')} />

                {/* Intelligence Feed */}
                <Card className="bg-primary/5 border-primary/20 border-dashed shadow-none">
                    <CardHeader className="py-2 px-4 border-b border-primary/10">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
                            <Zap className="h-3.5 w-3.5 fill-primary" /> Intelligence
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-3 space-y-3">
                        {overdueTasks.length > 0 && (
                            <div className="flex items-start gap-2 bg-destructive/5 p-2 rounded border border-destructive/10">
                                <AlertCircleIcon className="h-3.5 w-3.5 text-destructive shrink-0 mt-0.5" />
                                <div>
                                    <p className="text-[9px] font-black text-destructive uppercase leading-tight">SLA Breach</p>
                                    <p className="text-[10px] text-muted-foreground">{overdueTasks.length} Overdue Tasks</p>
                                </div>
                            </div>
                        )}
                        <div className="flex items-start gap-2 bg-primary/10 p-2 rounded border border-primary/20">
                            <Wrench className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                            <div>
                                <p className="text-[9px] font-black text-primary uppercase leading-tight">Maintenance</p>
                                <p className="text-[10px] text-muted-foreground">{upcomingMaintenance.length} PPM Pending</p>
                            </div>
                        </div>
                        <div className="flex items-start gap-2 bg-blue-500/10 p-2 rounded border border-blue-500/20">
                            <LifeBuoy className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-[9px] font-black text-blue-600 uppercase leading-tight">Support</p>
                                <p className="text-[10px] text-muted-foreground">{(tickets || []).filter(t => t.status === 'Open').length} Open Tickets</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Deployment Status */}
                <Card className="shadow-sm flex-1 overflow-hidden min-h-[120px]">
                    <CardHeader className="py-2 px-4 border-b bg-muted/10">
                        <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                            <Users className="h-3.5 w-3.5" /> Team Engagement
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 space-y-4">
                        <div className="flex items-center justify-between text-[10px]">
                            <span className="font-bold text-muted-foreground uppercase">On-Site Engagement</span>
                            <span className="font-black text-primary">{staffStats.onDuty} / {staffStats.total}</span>
                        </div>
                        <Progress value={(staffStats.onDuty / staffStats.total) * 100} className="h-1.5" />
                        <div className="flex flex-wrap gap-1.5 pt-2">
                            {allUsers?.filter(u => u.dutyStatus === 'on-vacation' && u.role !== 'client').slice(0, 10).map(u => (
                                <TooltipProvider key={u.uid}>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Avatar className="h-7 w-7 border-2 border-background grayscale opacity-50">
                                                <AvatarImage src={u.photoURL || undefined} />
                                                <AvatarFallback className="text-[8px]">{u.displayName?.charAt(0)}</AvatarFallback>
                                            </Avatar>
                                        </TooltipTrigger>
                                        <TooltipContent><p className="text-[10px] font-bold">{u.displayName || u.email} (Away)</p></TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
      </div>
    );
  }

  // Simplified view for other roles
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-4 mb-8">
            {companyProfile?.logoUrl && <Avatar className="h-16 w-16"><AvatarImage src={companyProfile.logoUrl}/><AvatarFallback>C</AvatarFallback></Avatar>}
            <div>
                <h1 className="text-xl font-black uppercase tracking-tighter">{companyProfile?.name || 'Dashboard'}</h1>
                <p className="text-xs text-muted-foreground font-bold">{now ? format(now, 'PPP') : ''}</p>
            </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
            <Card><CardContent className="p-6"><p className="text-xs font-black uppercase text-muted-foreground">My Projects</p><p className="text-3xl font-black text-primary">{projects?.length || 0}</p></CardContent></Card>
            <Card><CardContent className="p-6"><p className="text-xs font-black uppercase text-muted-foreground">Open Tickets</p><p className="text-3xl font-black text-blue-600">{tickets?.filter(t => t.status !== 'Closed').length || 0}</p></CardContent></Card>
        </div>
    </div>
  );
}
