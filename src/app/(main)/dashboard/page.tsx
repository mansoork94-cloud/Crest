
'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useAuth, useDoc } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import type { Client, Ticket, TicketStatus, ProjectHandover, CompanyProfile, AMC, UserProfile, Schedule, Inspection, Troubleshooting } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  FolderKanban, AlertTriangle, Building, 
  Calendar, CalendarPlus, MapPin, ClipboardList, Clock, 
  LifeBuoy, CheckCheck, Wrench, AlertCircle as AlertCircleIcon, 
  PlusCircle, Package, ChevronRight, BarChart3, Users,
  TrendingUp, ArrowUpRight, ArrowDownRight, Zap, ListTodo, ShieldAlert, BadgeCheck, ClipboardCheck, FileText, UserCheck, UserMinus
} from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { Table, TableBody, TableCell, TableRow, TableHeader, TableHead } from '@/components/ui/table';
import { format, formatDistanceToNow, isAfter, isBefore, startOfDay, addDays, subDays } from 'date-fns';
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
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  Tooltip as RechartsTooltip,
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

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
  const { data: allSchedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

  const handoversQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'handovers') : null), [firestore]);
  const { data: handovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversQuery);

  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  // Aggregates & Derived Data
  const allTasks = useMemo(() => projects?.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []) || [], [projects]);
  
  const overdueTasks = useMemo(() => {
    if (!now) return [];
    return allTasks.filter(t => new Date(t.dueDate) < now && t.status !== 'Done');
  }, [allTasks, now]);

  const urgentTickets = useMemo(() => {
    return (tickets || []).filter(t => (t.priority === 'Urgent' || t.priority === 'High') && t.status !== 'Closed' && t.status !== 'Resolved');
  }, [tickets]);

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

  const isLoading = isAuthLoading || isProjectsLoading || isClientsLoading || isTicketsLoading || isAmcsLoading || isUsersLoading || isSchedulesLoading || isHandoversLoading || isCompanyProfileLoading;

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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Skeleton className="h-[400px] lg:col-span-2" />
            <Skeleton className="h-[400px]" />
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

        {/* Top KPI Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="relative overflow-hidden group hover:border-primary/50 transition-colors">
                <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform">
                    <FolderKanban className="h-12 w-12" />
                </div>
                <CardHeader className="pb-2">
                    <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Portfolio</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="text-3xl font-black">{projects?.length || 0}</div>
                    <p className="text-[10px] text-muted-foreground font-bold mt-1">Total Managed Projects</p>
                </CardContent>
            </Card>

            <Card className={cn("relative overflow-hidden group transition-colors", overdueTasks.length > 0 ? "border-destructive/30" : "hover:border-primary/50")}>
                <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform">
                    <ShieldAlert className={cn("h-12 w-12", overdueTasks.length > 0 ? "text-destructive" : "")} />
                </div>
                <CardHeader className="pb-2">
                    <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Attention Required</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className={cn("text-3xl font-black", overdueTasks.length > 0 && "text-destructive")}>{overdueTasks.length}</div>
                    <p className="text-[10px] text-muted-foreground font-bold mt-1">Overdue Technical Tasks</p>
                </CardContent>
            </Card>

            <Card className="relative overflow-hidden group hover:border-primary/50 transition-colors">
                <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform">
                    <Wrench className="h-12 w-12" />
                </div>
                <CardHeader className="pb-2">
                    <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">AMC Contracts</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="text-3xl font-black">{amcs?.filter(a => a.status === 'active').length || 0}</div>
                    <p className="text-[10px] text-muted-foreground font-bold mt-1">Active Maintenance Sites</p>
                </CardContent>
            </Card>

            <Card className="relative overflow-hidden group hover:border-primary/50 transition-colors">
                <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform">
                    <Users className="h-12 w-12" />
                </div>
                <CardHeader className="pb-2">
                    <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Force Presence</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="text-3xl font-black">{staffStats.onDuty} / {staffStats.total}</div>
                    <p className="text-[10px] text-muted-foreground font-bold mt-1">Staff Currently On Duty</p>
                </CardContent>
            </Card>
        </div>

        {/* Main Operational View */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Left: Charts & Feed */}
            <div className="lg:col-span-2 space-y-6">
                <AdminHandoverNotification handovers={(handovers || []).filter(h => h.status === 'accepted')} />
                
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                                <BarChart3 className="h-4 w-4 text-primary" />
                                Project Status Distribution
                            </CardTitle>
                            <CardDescription>Visual breakdown of implementation lifecycle.</CardDescription>
                        </div>
                    </CardHeader>
                    <CardContent className="h-[250px]">
                        <ChartContainer config={chartConfig} className="h-full w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={projectStatusData}
                                        dataKey="value"
                                        nameKey="name"
                                        innerRadius={60}
                                        outerRadius={80}
                                        paddingAngle={5}
                                    >
                                        {projectStatusData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.fill} />
                                        ))}
                                    </Pie>
                                    <RechartsTooltip content={<ChartTooltipContent />} />
                                </PieChart>
                            </ResponsiveContainer>
                        </ChartContainer>
                        <div className="flex justify-center gap-6 mt-2">
                            {projectStatusData.map((item, i) => (
                                <div key={i} className="flex items-center gap-2">
                                    <div className="h-2 w-2 rounded-full" style={{ backgroundColor: item.fill }} />
                                    <span className="text-[10px] font-black uppercase tracking-tighter text-muted-foreground">{item.name}: {item.value}</span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                                <TrendingUp className="h-4 w-4 text-primary" />
                                Portfolio Momentum
                            </CardTitle>
                            <CardDescription>Top 5 projects by completion percentage.</CardDescription>
                        </div>
                        <Button variant="ghost" size="sm" asChild>
                            <Link href="/projects">View All <ChevronRight className="ml-1 h-3 w-3" /></Link>
                        </Button>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {projects?.map(p => {
                                const tasks = p.workScopes.flatMap(ws => ws.tasks);
                                const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                                const doneQty = tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
                                const progress = totalQty > 0 ? Math.round((doneQty / totalQty) * 100) : 0;
                                return { ...p, progress };
                            }).sort((a, b) => b.progress - a.progress).slice(0, 5).map((p, i) => (
                                <div key={p.id} className="space-y-1.5">
                                    <div className="flex justify-between items-center text-xs">
                                        <span className="font-bold truncate pr-4">{p.name}</span>
                                        <span className="font-black text-primary">{p.progress}%</span>
                                    </div>
                                    <Progress value={p.progress} className="h-1.5" />
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Right: Operations & Staff */}
            <div className="space-y-6">
                
                {/* AI Insights Card */}
                <Card className="bg-primary/5 border-primary/20 border-dashed">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-xs font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2">
                            <Zap className="h-4 w-4 fill-primary" /> Smart Summary
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex items-start gap-2">
                            <AlertCircleIcon className="h-3 w-3 text-destructive mt-0.5" />
                            <p className="text-[11px] leading-tight font-medium">
                                <span className="font-black text-destructive">{overdueTasks.length} tasks</span> are overdue. Consider reassignment to {staffStats.onDuty} active staff.
                            </p>
                        </div>
                        <div className="flex items-start gap-2">
                            <Wrench className="h-3 w-3 text-primary mt-0.5" />
                            <p className="text-[11px] leading-tight font-medium">
                                <span className="font-black">{upcomingMaintenance.length} PPM visits</span> scheduled for next 7 days.
                            </p>
                        </div>
                        <div className="flex items-start gap-2">
                            <LifeBuoy className="h-3 w-3 text-blue-500 mt-0.5" />
                            <p className="text-[11px] leading-tight font-medium">
                                <span className="font-black">{urgentTickets.length} urgent tickets</span> require immediate technical lead allocation.
                            </p>
                        </div>
                    </CardContent>
                    <CardFooter className="pt-0">
                        <Button variant="link" size="sm" className="text-[10px] h-auto p-0 font-black uppercase text-primary tracking-widest">
                            Run Full Audit
                        </Button>
                    </CardFooter>
                </Card>

                {/* Live Staffing */}
                <Card>
                    <CardHeader className="pb-4">
                        <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                            <Users className="h-4 w-4" /> Team Status
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <p className="text-[10px] font-black uppercase text-muted-foreground tracking-tighter">On Vacation / Off Duty</p>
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
                                                <p className="text-[10px] uppercase font-black opacity-60">On Vacation</p>
                                            </TooltipContent>
                                        </Tooltip>
                                    </TooltipProvider>
                                ))}
                                {allUsers?.filter(u => u.dutyStatus === 'on-vacation' && u.role !== 'client').length === 0 && (
                                    <span className="text-[10px] italic text-muted-foreground font-medium">Whole team is available.</span>
                                )}
                            </div>
                        </div>
                        <Separator />
                        <div className="space-y-3">
                            <p className="text-[10px] font-black uppercase text-muted-foreground tracking-tighter">Recently Active Staff</p>
                            {allUsers?.filter(u => u.role !== 'client' && u.lastLoginAt).sort((a, b) => new Date(b.lastLoginAt!).getTime() - new Date(a.lastLoginAt!).getTime()).slice(0, 4).map(u => (
                                <div key={u.uid} className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2">
                                        <Avatar className="h-6 w-6 border">
                                            <AvatarImage src={u.photoURL || undefined} />
                                            <AvatarFallback className="text-[8px]">{u.displayName?.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <span className="text-11px font-bold truncate max-w-[100px]">{u.displayName}</span>
                                    </div>
                                    <span className="text-[9px] text-muted-foreground italic font-medium">{formatDistanceToNow(new Date(u.lastLoginAt!), { addSuffix: true })}</span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                {/* Maintenance Alerts */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2 text-orange-600">
                            <Clock className="h-4 w-4" /> Weekly PPM Log
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {upcomingMaintenance.length > 0 ? upcomingMaintenance.map((v, i) => (
                            <div key={i} className="p-2 border rounded-md bg-orange-50/50 dark:bg-orange-950/20 border-orange-100 flex justify-between items-center gap-3">
                                <div className="min-w-0">
                                    <p className="text-[11px] font-black truncate">{v.amcName}</p>
                                    <p className="text-[9px] text-muted-foreground font-bold uppercase truncate">{v.clientName}</p>
                                </div>
                                <div className="text-right flex-shrink-0">
                                    <p className="text-[10px] font-black text-orange-600">{format(new Date(v.scheduledDate), 'MMM dd')}</p>
                                </div>
                            </div>
                        )) : (
                            <div className="text-center py-6 border border-dashed rounded-md">
                                <BadgeCheck className="h-6 w-6 mx-auto mb-2 text-muted-foreground opacity-20" />
                                <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest leading-none">No Maintenance Due</p>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>

        {/* Global Bottom Tables */}
        <div className="grid grid-cols-1 gap-6">
            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                            <ListTodo className="h-4 w-4 text-primary" /> Active Service Tickets
                        </CardTitle>
                        <CardDescription>Real-time queue of client reported issues.</CardDescription>
                    </div>
                    <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                        <Link href="/tickets">Manage Queue</Link>
                    </Button>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow>
                                <TableHead className="text-[10px] uppercase font-black px-6">Client</TableHead>
                                <TableHead className="text-[10px] uppercase font-black">Issue Title</TableHead>
                                <TableHead className="text-[10px] uppercase font-black text-center">Priority</TableHead>
                                <TableHead className="text-[10px] uppercase font-black text-center">Status</TableHead>
                                <TableHead className="text-[10px] uppercase font-black text-right pr-6">Activity</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {tickets?.slice(0, 8).map(ticket => (
                                <TableRow key={ticket.id} className="cursor-pointer group hover:bg-muted/20" onClick={() => router.push(`/tickets/${ticket.id}`)}>
                                    <TableCell className="px-6 font-bold text-xs">{ticket.clientName}</TableCell>
                                    <TableCell className="text-xs font-medium group-hover:text-primary transition-colors">{ticket.title}</TableCell>
                                    <TableCell className="text-center">
                                        <Badge variant="outline" className={cn("text-[9px] font-black h-4 px-1 border-none bg-transparent", 
                                            ticket.priority === 'Urgent' ? "text-destructive" : 
                                            ticket.priority === 'High' ? "text-orange-600" : "text-muted-foreground"
                                        )}>
                                            {ticket.priority}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-center">
                                        <Badge className={cn("text-[9px] h-4 font-black uppercase tracking-tighter", statusColors[ticket.status as TicketStatus])}>{ticket.status}</Badge>
                                    </TableCell>
                                    <TableCell className="text-right pr-6 text-[10px] font-medium text-muted-foreground">
                                        {formatDistanceToNow(new Date(ticket.updatedAt), { addSuffix: true })}
                                    </TableCell>
                                </TableRow>
                            ))}
                            {(!tickets || tickets.length === 0) && (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24 text-muted-foreground italic text-xs">No active tickets.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
      </div>
    );
  }

  // Fallback for Client Users
  const chartData = useMemo(() => {
    if (!projects || !isClient) return [];
    return projects.map(p => {
        const pTasks = p.workScopes?.flatMap(ws => ws.tasks) || [];
        const totalQty = pTasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
        const doneQty = pTasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
        const progress = totalQty > 0 ? Math.round((doneQty / totalQty) * 100) : 0;
        return {
            name: p.name,
            progress: progress,
        };
    }).sort((a, b) => b.progress - a.progress);
  }, [projects, isClient]);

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

            {isClient && chartData.length > 0 && (
                <Card className="md:col-span-2">
                    <CardHeader>
                        <div className="flex items-center gap-2">
                            <BarChart3 className="h-4 w-4 text-primary" />
                            <CardTitle className="text-sm font-bold uppercase text-muted-foreground">Project Completion Progress</CardTitle>
                        </div>
                        <CardDescription>Real-time status of your active implementations.</CardDescription>
                    </CardHeader>
                    <CardContent className="pt-4">
                        <ChartContainer config={chartConfig} className="h-[300px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={chartData}
                                    layout="vertical"
                                    margin={{ left: 120, right: 40 }}
                                >
                                    <CartesianGrid horizontal={false} strokeDasharray="3 3" opacity={0.2} />
                                    <XAxis
                                        type="number"
                                        domain={[0, 100]}
                                        hide
                                    />
                                    <YAxis
                                        dataKey="name"
                                        type="category"
                                        tickLine={false}
                                        axisLine={false}
                                        width={110}
                                        tick={{ fontSize: 10, fontWeight: 600 }}
                                    />
                                    <ChartTooltip
                                        cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
                                        content={<ChartTooltipContent hideLabel />}
                                    />
                                    <Bar
                                        dataKey="progress"
                                        layout="vertical"
                                        radius={[0, 4, 4, 0]}
                                        barSize={20}
                                        fill="hsl(var(--primary))"
                                    >
                                        {chartData.map((entry, index) => (
                                            <Cell 
                                                key={`cell-${index}`} 
                                                fill={entry.progress === 100 ? "hsl(var(--primary))" : "hsl(var(--primary) / 0.6)"} 
                                            />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartContainer>
                    </CardContent>
                </Card>
            )}

            {!isClient && (
                <Card className="md:col-span-2">
                    <CardHeader><CardTitle className="text-sm font-bold uppercase text-muted-foreground">Quick Navigation</CardTitle></CardHeader>
                    <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <Link href="/schedule" className="flex items-center justify-between p-3 bg-muted/50 rounded-md border hover:bg-muted transition-colors">
                            <div className="flex items-center gap-3">
                                <Calendar className="h-4 w-4 text-primary" />
                                <span className="text-xs font-bold">Schedule</span>
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </Link>
                        <Link href="/purchase-request" className="flex items-center justify-between p-3 bg-muted/50 rounded-md border hover:bg-muted transition-colors">
                            <div className="flex items-center gap-3">
                                <Package className="h-4 w-4 text-primary" />
                                <span className="text-xs font-bold">Purchases</span>
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </Link>
                    </CardContent>
                </Card>
            )}
        </div>
    </div>
  );
}
