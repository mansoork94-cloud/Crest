'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useValue, useFirestore, useMemoFirebase, useAuth, useDoc } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import type { Client, Ticket, TicketStatus, ProjectHandover, CompanyProfile } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  FolderKanban, AlertTriangle, Building, 
  Calendar, CalendarPlus, MapPin, ClipboardList, Clock, 
  LifeBuoy, CheckCheck, Wrench, AlertCircle as AlertCircleIcon, 
  PlusCircle, Package, ChevronRight, BarChart3 
} from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { Table, TableBody, TableCell, TableRow, TableHeader, TableHead } from '@/components/ui/table';
import { format, formatDistanceToNow } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import AdminHandoverNotification from '@/components/dashboard/admin-handover-notification';
import {
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Cell,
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

  const allHandoversQuery = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return collection(firestore, 'handovers');
  }, [firestore, isAdmin]);
  const { data: allHandoversData, isLoading: isAllHandoversLoading } = useCollection<ProjectHandover>(allHandoversQuery);

  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const allTasks = useMemo(() => projects?.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []) || [], [projects]);
  
  const overdueTasksCount = useMemo(() => {
    if (!now) return 0;
    return allTasks.filter(t => new Date(t.dueDate) < now && t.status !== 'Done').length;
  }, [allTasks, now]);

  const totalHoursLogged = useMemo(() => {
    if (!projects) return 0;
    return projects.reduce((total, project) => {
        const projectHours = (project.groupWorkLogs || []).reduce((sum, log) => sum + log.hours, 0);
        return total + projectHours;
    }, 0);
  }, [projects]);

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

  const isLoading = isAuthLoading || isProjectsLoading || isClientsLoading || isTicketsLoading || isAllHandoversLoading || isCompanyProfileLoading;

  if (isLoading) {
    return (
      <div className="p-8 space-y-6">
        <Skeleton className="h-16 w-16 rounded-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (isAdmin || isManager) {
    return (
      <div className="space-y-6 px-4">
        <div className="flex items-center gap-4 mb-6">
            {companyProfile?.logoUrl && (
                <Avatar className="h-16 w-16">
                    <AvatarImage src={companyProfile.logoUrl} className="object-cover" />
                    <AvatarFallback>{companyProfile.name?.charAt(0)}</AvatarFallback>
                </Avatar>
            )}
            <div>
                <h1 className="text-sm font-headline font-bold uppercase tracking-tight">{companyProfile?.name || 'Dashboard'}</h1>
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">System Hub • {now ? format(now, 'PPP') : ''}</p>
            </div>
        </div>

        <AdminHandoverNotification handovers={(allHandoversData || []).filter(h => h.status === 'accepted')} />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Projects</CardTitle>
                    <FolderKanban className="h-4 w-4 text-primary" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">{projects?.length || 0}</div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Open Tickets</CardTitle>
                    <LifeBuoy className="h-4 w-4 text-blue-500" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">{tickets?.filter(t => t.status !== 'Closed' && t.status !== 'Resolved').length || 0}</div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Overdue</CardTitle>
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                </CardHeader>
                <CardContent>
                    <div className={cn("text-2xl font-bold", overdueTasksCount > 0 && "text-destructive")}>{overdueTasksCount}</div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Total Hours</CardTitle>
                    <Clock className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">{totalHoursLogged.toFixed(1)}</div>
                </CardContent>
            </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-lg font-headline">Support Tickets</CardTitle>
                        <CardDescription className="text-xs">Recent communications.</CardDescription>
                    </div>
                    <Button asChild variant="ghost" size="sm">
                        <Link href="/tickets">View All</Link>
                    </Button>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="text-[10px] uppercase font-bold">Title</TableHead>
                                <TableHead className="text-center">Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {tickets?.slice(0, 5).map(ticket => (
                                <TableRow key={ticket.id} className="cursor-pointer" onClick={() => router.push(`/tickets/${ticket.id}`)}>
                                    <TableCell className="text-xs font-bold">{ticket.title}</TableCell>
                                    <TableCell className="text-center">
                                        <Badge className={cn("text-[9px] h-4", statusColors[ticket.status as TicketStatus])}>{ticket.status}</Badge>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle className="text-lg font-headline">Quick Actions</CardTitle></CardHeader>
                <CardContent className="grid grid-cols-2 gap-4">
                    <Button asChild variant="outline" className="h-20 flex-col gap-2">
                        <Link href="/schedule/new">
                            <CalendarPlus className="h-5 w-5 text-primary" />
                            <span className="text-xs font-bold">Schedule</span>
                        </Link>
                    </Button>
                    <Button asChild variant="outline" className="h-20 flex-col gap-2">
                        <Link href="/purchase-request">
                            <Package className="h-5 w-5 text-primary" />
                            <span className="text-xs font-bold">Purchases</span>
                        </Link>
                    </Button>
                </CardContent>
            </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 px-4">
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
