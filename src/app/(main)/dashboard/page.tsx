
'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useAuth, useDoc, updateDocumentNonBlocking } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import type { Client, Ticket, ProjectHandover, CompanyProfile, AMC, UserProfile, Troubleshooting, GeneralTask, Inspection, Layout } from '@/lib/types';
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
  Settings2,
  RotateCcw,
  Maximize2,
  GripHorizontal,
  RefreshCw,
  Move,
} from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Table, TableBody, TableCell, TableRow, TableHeader, TableHead } from '@/components/ui/table';
import { format, formatDistanceToNow, addDays, startOfDay } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';
import { cn, formatTime12h } from '@/lib/utils';
import AdminHandoverNotification from '@/components/dashboard/admin-handover-notification';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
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

const DEFAULT_LAYOUTS = {
  lg: [
    { i: 'chart', x: 0, y: 0, w: 8, h: 9 },
    { i: 'kpis', x: 8, y: 0, w: 4, h: 3 },
    { i: 'intel', x: 8, y: 3, w: 4, h: 6 },
    { i: 'projects', x: 0, y: 9, w: 8, h: 7 },
    { i: 'team', x: 8, y: 9, w: 4, h: 7 },
  ],
  md: [
    { i: 'chart', x: 0, y: 0, w: 6, h: 9 },
    { i: 'kpis', x: 6, y: 0, w: 4, h: 3 },
    { i: 'intel', x: 6, y: 3, w: 4, h: 6 },
    { i: 'projects', x: 0, y: 9, w: 6, h: 7 },
    { i: 'team', x: 6, y: 9, w: 4, h: 7 },
  ]
};

export default function DashboardPage() {
  const { profile, setProfile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  
  const [now, setNow] = useState<Date | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [uiScale, setUiScale] = useState(profile?.dashboardSettings?.uiScale || 1);
  const dashboardRef = useRef<HTMLDivElement>(null);

  const isLoading = isAuthLoading || isProjectsLoading;

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isAdmin = profile?.role === 'admin';
  const isManager = profile?.role === 'manager';
  const isClient = profile?.role === 'client';

  // Data Fetching
  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients } = useCollection<Client>(clientsCollection);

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
  const { data: tickets } = useCollection<Ticket>(ticketsQuery);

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
  const { data: troubleshootings } = useCollection<Troubleshooting>(troubleshootingsQuery);

  const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
  const { data: generalTasks } = useCollection<GeneralTask>(generalTasksCollection);

  const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
  const { data: inspections } = useCollection<Inspection>(inspectionsCollection);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs } = useCollection<AMC>(amcsCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers } = useCollection<UserProfile>(usersCollection);

  const handoversQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'handovers') : null), [firestore]);
  const { data: handovers } = useCollection<ProjectHandover>(handoversQuery);

  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

  // Derived Analytics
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
            description: `Dashboard scaled to ${(calculatedFitScale * 100).toFixed(0)}% to fit your viewport.`
        });
    }
  };

  const handleResetLayout = () => {
    if (!profile || !firestore) return;
    const userDocRef = doc(firestore, 'users', profile.uid);
    updateDocumentNonBlocking(userDocRef, {
        'dashboardSettings.layouts_1': DEFAULT_LAYOUTS,
        'dashboardSettings.uiScale': 1
    });
    setProfile({
        ...profile,
        dashboardSettings: {
            ...profile.dashboardSettings,
            layouts_1: DEFAULT_LAYOUTS,
            uiScale: 1
        }
    });
    setUiScale(1);
    toast({ title: 'Layout Reset', description: 'Factory default arrangement restored.' });
  };

  if (isLoading) {
    return <div className="p-8"><Skeleton className="h-screen w-full" /></div>;
  }

  if (isAdmin || isManager) {
    return (
      <div className="flex flex-col gap-4 pb-2 px-2 overflow-x-hidden min-h-screen">
        {/* Sticky Controls Bar */}
        <div className="flex items-center justify-between bg-card border px-4 py-2 rounded-lg shadow-sm sticky top-0 z-[100]">
            <div className="flex items-center gap-3">
                <div className="h-10 w-10 bg-primary rounded flex items-center justify-center text-primary-foreground shadow-inner">
                    <Zap className="h-6 w-6" />
                </div>
                <div>
                    <h1 className="text-sm font-black uppercase tracking-widest leading-none">{companyProfile?.name || 'Operational Command'}</h1>
                    <div className="flex items-center gap-2 mt-1">
                        <p className="text-[10px] text-muted-foreground font-bold leading-none uppercase">{profile?.role} Operations</p>
                        <Badge variant="outline" className="text-[8px] h-3.5 leading-none px-1 py-0 border-primary/30 text-primary bg-primary/5">Live Telemetry</Badge>
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-6">
                <div className="flex items-center gap-8 border-r pr-6 border-dashed">
                    <div className="flex flex-col gap-1 w-40">
                        <div className="flex items-center justify-between">
                            <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Scale Adjustment</Label>
                            <span className="text-[9px] font-bold text-primary">{(uiScale * 100).toFixed(0)}%</span>
                        </div>
                        <Slider 
                            min={0.4} 
                            max={1.2} 
                            step={0.05} 
                            value={[uiScale]} 
                            onValueChange={handleScaleChange} 
                            className="w-full"
                        />
                    </div>
                    
                    <Button variant="outline" size="sm" onClick={handleAutoFit} className="h-8 text-[10px] font-black uppercase tracking-wider bg-primary/5 border-primary/20 hover:bg-primary/10">
                        <Maximize2 className="h-3.5 w-3.5 mr-1.5" /> Auto-Fit
                    </Button>

                    <div className="flex items-center space-x-2">
                        <Switch 
                            id="edit-mode" 
                            checked={isEditMode} 
                            onCheckedChange={setIsEditMode}
                        />
                        <Label htmlFor="edit-mode" className="text-[10px] font-black uppercase tracking-wider cursor-pointer flex items-center gap-1.5">
                            <Settings2 className="h-3.5 w-3.5" /> Edit Matrix
                        </Label>
                    </div>
                    
                    {isEditMode && (
                        <div className="flex items-center gap-2 animate-in slide-in-from-right-4 duration-300">
                            <Button variant="ghost" size="sm" onClick={() => window.location.reload()} className="h-7 text-[9px] font-black uppercase tracking-widest text-primary hover:bg-primary/10">
                                <RefreshCw className="h-3 w-3 mr-1" /> Re-Pack
                            </Button>
                            <Button variant="ghost" size="sm" onClick={handleResetLayout} className="h-7 text-[9px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary">
                                <RotateCcw className="h-3 w-3 mr-1" /> Defaults
                            </Button>
                        </div>
                    )}
                </div>
                
                <div className="hidden sm:flex items-center gap-4 pl-4 border-l border-dashed">
                    <div className="text-right">
                        <p className="text-lg font-black leading-none">{now ? format(now, 'p') : ''}</p>
                        <p className="text-[9px] uppercase font-bold text-muted-foreground mt-1">{now ? format(now, 'EEE, MMM dd') : ''}</p>
                    </div>
                    <Button asChild size="sm" className="h-8 text-xs font-bold px-4 shadow-sm hover:shadow-md transition-shadow">
                        <Link href="/schedule/new"><CalendarPlus className="mr-2 h-3.5 w-3.5" /> Plan Deployment</Link>
                    </Button>
                </div>
            </div>
        </div>

        {/* Scalable Container with GPU Stability */}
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
                    rowHeight={30}
                    isDraggable={isEditMode}
                    isResizable={isEditMode}
                    verticalCompact={true}
                    onLayoutChange={handleLayoutChange}
                    draggableHandle=".drag-handle"
                    margin={[12, 12]}
                    useCSSTransforms={true}
                >
                    <div key="chart">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn(
                                "py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between shrink-0",
                                isEditMode && "drag-handle cursor-move hover:bg-primary/5"
                            )}>
                                <div className="flex items-center gap-2">
                                    {isEditMode && <Move className="h-3.5 w-3.5 text-primary animate-pulse" />}
                                    <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                                        <Activity className="h-3.5 w-3.5 text-primary" /> Lifecycle Intelligence
                                    </CardTitle>
                                </div>
                                <Badge variant="outline" className="text-[8px] h-4 font-black">Grouped Matrix</Badge>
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
                    </div>

                    <div key="kpis">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn(
                                "py-2 px-4 border-b bg-muted/10 flex flex-row items-center shrink-0",
                                isEditMode && "drag-handle cursor-move hover:bg-primary/5"
                            )}>
                                {isEditMode && <Move className="h-3.5 w-3.5 mr-2 text-primary animate-pulse" />}
                                <CardTitle className="text-[10px] font-black uppercase tracking-widest">Global Telemetry</CardTitle>
                            </CardHeader>
                            <CardContent className="flex-1 p-3 grid grid-cols-2 gap-2 overflow-hidden">
                                {[
                                    { label: 'Projects', val: activeProjectsList.length, color: 'text-primary' },
                                    { label: 'Repairs', val: (troubleshootings || []).filter(t => t.status !== 'Resolved').length, color: 'text-blue-600' },
                                    { label: 'Tasks', val: (generalTasks || []).filter(t => t.status !== 'Done').length, color: 'text-indigo-600' },
                                    { label: 'PPM Due', val: upcomingMaintenance.length, color: 'text-orange-600' },
                                ].map((kpi, i) => (
                                    <div key={i} className="bg-card border rounded p-2 text-center flex flex-col justify-center shadow-sm">
                                        <p className="text-[8px] font-black uppercase text-muted-foreground leading-none">{kpi.label}</p>
                                        <p className={cn("text-lg font-black mt-1.5", kpi.color)}>{kpi.val}</p>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    </div>

                    <div key="intel">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn(
                                "py-2 px-4 border-b bg-muted/10 flex flex-row items-center shrink-0",
                                isEditMode && "drag-handle cursor-move hover:bg-primary/5"
                            )}>
                                {isEditMode && <Move className="h-3.5 w-3.5 mr-2 text-primary animate-pulse" />}
                                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                    <Zap className="h-3.5 w-3.5 fill-primary" /> Action Feed
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="flex-1 p-3 space-y-3 overflow-y-auto custom-scrollbar">
                                <AdminHandoverNotification handovers={(handovers || []).filter(h => h.status === 'accepted')} />
                                {overdueTasks.length > 0 && (
                                    <div className="flex items-start gap-2 bg-destructive/5 p-2 rounded border border-destructive/10">
                                        <AlertCircleIcon className="h-3.5 w-3.5 text-destructive shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-[9px] font-black text-destructive uppercase leading-tight">SLA Breach</p>
                                            <p className="text-[10px] text-muted-foreground font-bold">{overdueTasks.length} Overdue Tasks</p>
                                        </div>
                                    </div>
                                )}
                                <div className="flex items-start gap-2 bg-primary/10 p-2 rounded border border-primary/20">
                                    <Wrench className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                                    <div>
                                        <p className="text-[9px] font-black text-primary uppercase leading-tight">Maintenance</p>
                                        <p className="text-[10px] text-muted-foreground font-bold">{upcomingMaintenance.length} PPM Pending</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-2 bg-blue-500/10 p-2 rounded border border-blue-500/20">
                                    <LifeBuoy className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
                                    <div>
                                        <p className="text-[9px] font-black text-blue-600 uppercase leading-tight">Support</p>
                                        <p className="text-[10px] text-muted-foreground font-bold">{(tickets || []).filter(t => t.status === 'Open').length} Open Tickets</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <div key="projects">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn(
                                "py-2 px-4 border-b bg-muted/10 flex flex-row items-center justify-between shrink-0",
                                isEditMode && "drag-handle cursor-move hover:bg-primary/5"
                            )}>
                                <div className="flex items-center gap-2">
                                    {isEditMode && <Move className="h-3.5 w-3.5 text-primary animate-pulse" />}
                                    <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                                        <FolderKanban className="h-3.5 w-3.5 text-primary" /> Active Lanes
                                    </CardTitle>
                                </div>
                                <Button variant="ghost" size="sm" asChild className="h-6 text-[9px] uppercase font-black tracking-tighter">
                                    <Link href="/projects">Global Portfolio <ChevronRight className="h-2.5 w-2.5 ml-1" /></Link>
                                </Button>
                            </CardHeader>
                            <CardContent className="p-0 flex-1 overflow-hidden">
                                <Table className="h-full">
                                    <TableHeader className="bg-muted/30">
                                        <TableRow className="h-8">
                                            <TableHead className="text-[9px] font-black uppercase px-4">Entity</TableHead>
                                            <TableHead className="text-[9px] font-black uppercase">Progress</TableHead>
                                            <TableHead className="text-[9px] font-black uppercase text-right px-4">Last Event</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {activeProjectsList.slice(0, 10).map(p => (
                                            <TableRow key={p.id} className="h-10 cursor-pointer hover:bg-muted/30" onClick={() => router.push(`/projects/${p.id}`)}>
                                                <TableCell className="px-4 py-1">
                                                    <p className="font-black text-[11px] leading-none text-foreground/80">{p.name}</p>
                                                    <p className="text-[9px] text-muted-foreground font-bold uppercase mt-0.5">{p.clientName}</p>
                                                </TableCell>
                                                <TableCell className="py-1">
                                                    <div className="flex items-center gap-2">
                                                        <Progress value={p.progress} className="h-1 flex-1" />
                                                        <span className="text-[9px] font-black w-6">{p.progress}%</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right px-4 py-1 text-[9px] font-bold text-muted-foreground italic">
                                                    {formatDistanceToNow(new Date(p.updatedAt), { addSuffix: true })}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>

                    <div key="team">
                        <Card className={cn("h-full shadow-sm flex flex-col overflow-hidden transition-all", isEditMode && "border-primary border-dashed border-2")}>
                            <CardHeader className={cn(
                                "py-2 px-4 border-b bg-muted/10 flex flex-row items-center shrink-0",
                                isEditMode && "drag-handle cursor-move hover:bg-primary/5"
                            )}>
                                {isEditMode && <Move className="h-3.5 w-3.5 mr-2 text-primary animate-pulse" />}
                                <CardTitle className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                                    <Users className="h-3.5 w-3.5" /> Personnel Grid
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="flex-1 p-4 flex flex-col justify-center gap-4 overflow-hidden">
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between text-[10px]">
                                        <span className="font-black text-muted-foreground uppercase tracking-wider">Field Engagement</span>
                                        <span className="font-black text-primary bg-primary/10 px-2 rounded-full border border-primary/20">{staffStats.onDuty} / {staffStats.total} Active</span>
                                    </div>
                                    <Progress value={(staffStats.onDuty / Math.max(1, staffStats.total)) * 100} className="h-2 shadow-inner" />
                                    <div className="flex flex-wrap gap-1.5 pt-2">
                                        {allUsers?.filter(u => u.dutyStatus === 'on-vacation' && u.role !== 'client').slice(0, 15).map(u => (
                                            <TooltipProvider key={u.uid}>
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Avatar className="h-7 w-7 border-2 border-background grayscale opacity-50 hover:grayscale-0 hover:opacity-100 transition-all cursor-help">
                                                            <AvatarImage src={u.photoURL || undefined} />
                                                            <AvatarFallback className="text-[8px] font-black">{u.displayName?.charAt(0)}</AvatarFallback>
                                                        </Avatar>
                                                    </TooltipTrigger>
                                                    <TooltipContent side="bottom"><p className="text-[10px] font-bold">{u.displayName || u.email} (Off-Duty)</p></TooltipContent>
                                                </Tooltip>
                                            </TooltipProvider>
                                        ))}
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </ResponsiveGridLayout>
            </div>
        </div>

        <footer className="text-center py-4 opacity-30 mt-auto">
            <p className="text-[9px] uppercase font-black tracking-[0.4em] text-muted-foreground">Crest Operational Grid | Scalable V5.1 Stable</p>
        </footer>
      </div>
    );
  }

  // Client-Facing Portal
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-4 mb-8">
            {companyProfile?.logoUrl && (
                <div className="bg-white p-2 rounded-lg border shadow-sm">
                    <img src={companyProfile.logoUrl} alt="Logo" className="h-12 w-auto object-contain" />
                </div>
            )}
            <div>
                <h1 className="text-2xl font-black uppercase tracking-tighter text-foreground/80">{companyProfile?.name || 'Customer Portal'}</h1>
                <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest">{now ? format(now, 'PPP') : ''}</p>
            </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="bg-primary/5 border-primary/20">
                <CardContent className="p-8">
                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">My Active Projects</p>
                    <p className="text-4xl font-black text-primary mt-2">{activeProjectsList.length}</p>
                    <Button variant="link" asChild className="p-0 h-auto mt-4 text-xs font-bold uppercase">
                        <Link href="/projects">Manage Inventory <ChevronRight className="h-3 w-3 ml-1" /></Link>
                    </Button>
                </CardContent>
            </Card>
            <Card className="bg-blue-500/5 border-blue-500/20">
                <CardContent className="p-8">
                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Open Support Tickets</p>
                    <p className="text-4xl font-black text-blue-600 mt-2">{(tickets || []).filter(t => t.status !== 'Closed').length}</p>
                    <Button variant="link" asChild className="p-0 h-auto mt-4 text-xs font-bold uppercase text-blue-600">
                        <Link href="/tickets">Get Support <ChevronRight className="h-3 w-3 ml-1" /></Link>
                    </Button>
                </CardContent>
            </Card>
        </div>
    </div>
  );
}

