'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { collection } from 'firebase/firestore';
import { useAuth, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { ReportPrintHeader } from '@/components/reports/report-print-header';
import type {
  AMC,
  Client,
  Enquiry,
  FollowUp,
  GeneralTask,
  GeneralTool,
  Inspection,
  SiteVisit,
  TimeAttendance,
  Troubleshooting,
  UserProfile,
} from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
  ArrowRight,
  BarChart3,
  Building,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  FolderKanban,
  MapPin,
  Package,
  Printer,
  ShieldQuestion,
  TrendingUp,
  User,
  Users,
  Wrench,
} from 'lucide-react';

type DatePreset = 'all' | 'today' | 'week' | 'month' | '30d' | 'custom';

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getPresetBounds(preset: DatePreset, customFrom: string, customTo: string): { from: string | null; to: string | null; label: string } {
  const now = new Date();
  const today = toYmd(now);
  if (preset === 'all') return { from: null, to: null, label: 'All Time' };
  if (preset === 'today') return { from: today, to: today, label: `Today (${today})` };
  if (preset === 'week') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    const f = toYmd(start);
    return { from: f, to: today, label: `Last 7 Days (${f} to ${today})` };
  }
  if (preset === 'month') {
    const f = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    return { from: f, to: today, label: `This Month (${f} to ${today})` };
  }
  if (preset === '30d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    const f = toYmd(start);
    return { from: f, to: today, label: `Last 30 Days (${f} to ${today})` };
  }
  return {
    from: customFrom || null,
    to: customTo || null,
    label: `${customFrom || 'Start'} to ${customTo || 'Present'}`,
  };
}

function isInDateRange(rawDate: string | null | undefined, from: string | null, to: string | null): boolean {
  if (!from && !to) return true;
  if (!rawDate) return false;
  const d = String(rawDate).slice(0, 10);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export default function ReportsPage() {
  const firestore = useFirestore();
  const { profile } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();

  const [preset, setPreset] = useState<DatePreset>('month');
  const [customFrom, setCustomFrom] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [customTo, setCustomTo] = useState<string>(() => toYmd(new Date()));

  const isSalesOnly = profile?.role === 'sales';
  const canSeeOps = profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'office-staff';
  const canSeeSales = profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'sales';

  const clientsCol = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const amcsCol = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const tsCol = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
  const tasksCol = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
  const visitsCol = useMemoFirebase(() => (firestore ? collection(firestore, 'siteVisits') : null), [firestore]);
  const inspCol = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
  const attCol = useMemoFirebase(() => (firestore ? collection(firestore, 'timeAttendance') : null), [firestore]);
  const toolsCol = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTools') : null), [firestore]);
  const usersCol = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const enquiriesCol = useMemoFirebase(() => (firestore ? collection(firestore, 'enquiries') : null), [firestore]);
  const followUpsCol = useMemoFirebase(() => (firestore ? collection(firestore, 'followUps') : null), [firestore]);

  const { data: clients } = useCollection<Client>(clientsCol);
  const { data: amcs } = useCollection<AMC>(amcsCol);
  const { data: troubleshooting } = useCollection<Troubleshooting>(tsCol);
  const { data: generalTasks } = useCollection<GeneralTask>(tasksCol);
  const { data: siteVisits } = useCollection<SiteVisit>(visitsCol);
  const { data: inspections } = useCollection<Inspection>(inspCol);
  const { data: attendances } = useCollection<TimeAttendance>(attCol);
  const { data: tools } = useCollection<GeneralTool>(toolsCol);
  const { data: users } = useCollection<UserProfile>(usersCol);
  const { data: enquiries } = useCollection<Enquiry>(enquiriesCol);
  const { data: followUps } = useCollection<FollowUp>(followUpsCol);

  const bounds = useMemo(
    () => getPresetBounds(preset, customFrom, customTo),
    [preset, customFrom, customTo]
  );

  // Filtered datasets for selected period
  const metrics = useMemo(() => {
    const { from, to } = bounds;

    // Projects & Tasks + Logged Hours
    let totalProjectTasks = 0;
    let doneProjectTasks = 0;
    let totalLoggedHours = 0;
    const hoursByStaff = new Map<string, number>();

    for (const p of projects || []) {
      const scopes = Array.isArray((p as any).workScopes) ? (p as any).workScopes : [];
      for (const ws of scopes) {
        const tks = Array.isArray(ws?.tasks) ? ws.tasks : [];
        for (const tk of tks) {
          totalProjectTasks++;
          if (String(tk?.status || '').toLowerCase() === 'done') doneProjectTasks++;
        }
      }
      const logs = Array.isArray((p as any).groupWorkLogs) ? (p as any).groupWorkLogs : [];
      for (const gl of logs) {
        if (!isInDateRange(gl?.date, from, to)) continue;
        const hrs = Number(gl?.hours) || 0;
        totalLoggedHours += hrs;
        const glUsers = Array.isArray(gl?.users) ? gl.users : [];
        for (const u of glUsers) {
          const uid = u?.uid || u?.id;
          if (uid) hoursByStaff.set(uid, (hoursByStaff.get(uid) || 0) + hrs);
        }
      }
    }
    const projectCompletionPct =
      totalProjectTasks > 0 ? Math.round((doneProjectTasks / totalProjectTasks) * 100) : 0;

    // Troubleshooting
    const tsInPeriod = (troubleshooting || []).filter((t) =>
      isInDateRange((t as any).sessionDate || (t as any).date || t.createdAt, from, to)
    );
    const tsResolved = tsInPeriod.filter((t) => String(t.status || '').toLowerCase() === 'resolved').length;
    const tsInProgress = tsInPeriod.filter((t) => String(t.status || '').toLowerCase() === 'in progress').length;
    const tsPending = tsInPeriod.length - tsResolved - tsInProgress;

    // General Tasks
    const gtInPeriod = (generalTasks || []).filter((t) =>
      isInDateRange((t as any).taskDate || t.dueDate || t.createdAt, from, to)
    );
    const gtDone = gtInPeriod.filter((t) => String(t.status || '').toLowerCase() === 'done').length;
    const gtInProgress = gtInPeriod.filter((t) => String(t.status || '').toLowerCase() === 'in progress').length;
    const gtTodo = gtInPeriod.length - gtDone - gtInProgress;

    // Site Visits
    const svInPeriod = (siteVisits || []).filter((v) =>
      isInDateRange(v.date || v.createdAt, from, to)
    );
    const svDone = svInPeriod.filter((v) => String(v.status || '').toLowerCase() === 'completed').length;

    // Inspections
    const inspInPeriod = (inspections || []).filter((i) =>
      isInDateRange(i.date || i.createdAt, from, to)
    );
    const inspDone = inspInPeriod.filter((i) => String(i.status || '').toLowerCase() === 'completed').length;
    const inspPass = inspInPeriod.filter((i) => String(i.result || '').toLowerCase() === 'pass').length;
    const inspFail = inspInPeriod.filter((i) => String(i.result || '').toLowerCase() === 'fail').length;

    // Combined Field Ops
    const fieldTotal = tsInPeriod.length + gtInPeriod.length + svInPeriod.length + inspInPeriod.length;
    const fieldDone = tsResolved + gtDone + svDone + inspDone;
    const fieldPct = fieldTotal > 0 ? Math.round((fieldDone / fieldTotal) * 100) : 0;

    // AMC & PPM
    let ppmTotal = 0;
    let ppmDone = 0;
    for (const amc of amcs || []) {
      const visits = Array.isArray((amc as any).ppmVisits) ? (amc as any).ppmVisits : [];
      for (const v of visits) {
        if (!isInDateRange(v?.scheduledDate, from, to)) continue;
        ppmTotal++;
        if (String(v?.status || '').toLowerCase() === 'completed') ppmDone++;
      }
    }
    const ppmPct = ppmTotal > 0 ? Math.round((ppmDone / ppmTotal) * 100) : 0;

    // Attendance
    const attInPeriod = (attendances || []).filter((a) => isInDateRange(a.date, from, to));
    const attByStaff = new Map<string, number>();
    for (const a of attInPeriod) {
      if (a.userId) attByStaff.set(a.userId, (attByStaff.get(a.userId) || 0) + 1);
    }

    // Tools & Assets
    const allTools = tools || [];
    const toolsOnProjects = allTools.filter((t) => Boolean(t.projectId)).length;
    const toolsInCustody = allTools.filter((t) => Boolean(t.assignedToUid)).length;
    const toolsMaintenance = allTools.filter((t) =>
      ['maintenance', 'damaged'].includes(String(t.status || '').toLowerCase())
    ).length;
    const toolsInStore = allTools.filter(
      (t) => !t.projectId && !t.assignedToUid && !['maintenance', 'damaged'].includes(String(t.status || '').toLowerCase())
    ).length;
    const toolsByStaff = new Map<string, number>();
    for (const t of allTools) {
      if (t.assignedToUid) toolsByStaff.set(t.assignedToUid, (toolsByStaff.get(t.assignedToUid) || 0) + 1);
    }

    // Sales
    const enqInPeriod = (enquiries || []).filter((e) => isInDateRange(e.createdAt, from, to));
    const fuInPeriod = (followUps || []).filter((f) => isInDateRange((f as any).date || f.createdAt, from, to));

    // Staff Performance Table
    const activeStaff = (users || []).filter((u) => u.status !== 'disabled' && u.role !== 'client');
    const staffRows = activeStaff
      .map((u) => {
        const uid = u.uid || (u as any).id;
        return {
          uid,
          name: u.displayName || u.email || 'Staff',
          role: u.role || 'project staff',
          checkIns: attByStaff.get(uid) || 0,
          loggedHours: Math.round((hoursByStaff.get(uid) || 0) * 10) / 10,
          toolsHeld: toolsByStaff.get(uid) || 0,
        };
      })
      .sort((a, b) => b.loggedHours - a.loggedHours || b.checkIns - a.checkIns || a.name.localeCompare(b.name));

    return {
      projectsCount: (projects || []).length,
      totalProjectTasks,
      doneProjectTasks,
      projectCompletionPct,
      totalLoggedHours: Math.round(totalLoggedHours * 10) / 10,
      tsTotal: tsInPeriod.length,
      tsResolved,
      tsInProgress,
      tsPending,
      gtTotal: gtInPeriod.length,
      gtDone,
      gtInProgress,
      gtTodo,
      svTotal: svInPeriod.length,
      svDone,
      inspTotal: inspInPeriod.length,
      inspDone,
      inspPass,
      inspFail,
      fieldTotal,
      fieldDone,
      fieldPct,
      amcCount: (amcs || []).length,
      ppmTotal,
      ppmDone,
      ppmPct,
      attCount: attInPeriod.length,
      toolsTotal: allTools.length,
      toolsOnProjects,
      toolsInCustody,
      toolsInStore,
      toolsMaintenance,
      clientsCount: (clients || []).length,
      enqCount: enqInPeriod.length,
      fuCount: fuInPeriod.length,
      staffRows,
    };
  }, [
    bounds,
    projects,
    troubleshooting,
    generalTasks,
    siteVisits,
    inspections,
    amcs,
    attendances,
    tools,
    clients,
    enquiries,
    followUps,
    users,
  ]);

  const moduleSummaryRows = useMemo(
    () => [
      {
        name: 'Project Deliverables',
        total: metrics.totalProjectTasks,
        completed: metrics.doneProjectTasks,
        open: Math.max(0, metrics.totalProjectTasks - metrics.doneProjectTasks),
        pct: metrics.projectCompletionPct,
        href: '/reports/projects',
      },
      {
        name: 'Troubleshooting Tickets',
        total: metrics.tsTotal,
        completed: metrics.tsResolved,
        open: Math.max(0, metrics.tsTotal - metrics.tsResolved),
        pct: metrics.tsTotal > 0 ? Math.round((metrics.tsResolved / metrics.tsTotal) * 100) : 0,
        href: '/troubleshooting',
      },
      {
        name: 'General Tasks',
        total: metrics.gtTotal,
        completed: metrics.gtDone,
        open: Math.max(0, metrics.gtTotal - metrics.gtDone),
        pct: metrics.gtTotal > 0 ? Math.round((metrics.gtDone / metrics.gtTotal) * 100) : 0,
        href: '/general-tasks',
      },
      {
        name: 'Site Visits',
        total: metrics.svTotal,
        completed: metrics.svDone,
        open: Math.max(0, metrics.svTotal - metrics.svDone),
        pct: metrics.svTotal > 0 ? Math.round((metrics.svDone / metrics.svTotal) * 100) : 0,
        href: '/site-visit',
      },
      {
        name: 'Inspections',
        total: metrics.inspTotal,
        completed: metrics.inspDone,
        open: Math.max(0, metrics.inspTotal - metrics.inspDone),
        pct: metrics.inspTotal > 0 ? Math.round((metrics.inspDone / metrics.inspTotal) * 100) : 0,
        href: '/inspection',
      },
      {
        name: 'AMC PPM Visits',
        total: metrics.ppmTotal,
        completed: metrics.ppmDone,
        open: Math.max(0, metrics.ppmTotal - metrics.ppmDone),
        pct: metrics.ppmPct,
        href: '/reports/amc',
      },
    ],
    [metrics]
  );

  const drilldownReports = useMemo(
    () =>
      [
        {
          title: 'Project Reports',
          description: 'Detailed project progress, work scopes, deliverables, and overdue tasks.',
          icon: FolderKanban,
          href: '/reports/projects',
          badge: `${metrics.projectsCount} Projects`,
          visible: canSeeOps,
        },
        {
          title: 'AMC & PPM Reports',
          description: 'Contract status, scheduled vs completed PPM visits, and maintenance logs.',
          icon: Wrench,
          href: '/reports/amc',
          badge: `${metrics.amcCount} AMCs`,
          visible: canSeeOps,
        },
        {
          title: 'Report by Client',
          description: 'Client-wise breakdown of active projects, AMCs, and field service history.',
          icon: Building,
          href: '/reports/by-client',
          badge: `${metrics.clientsCount} Clients`,
          visible: canSeeOps,
        },
        {
          title: 'Report by Staff User',
          description: 'Individual staff workload, task completion, hours, and performance.',
          icon: User,
          href: '/reports/by-staff',
          badge: `${metrics.staffRows.length} Staff`,
          visible: canSeeOps,
        },
        {
          title: 'Sales Activity Report',
          description: 'Enquiries, follow-ups, pipeline status, and sales conversion metrics.',
          icon: TrendingUp,
          href: '/reports/sales',
          badge: `${metrics.enqCount} Enquiries`,
          visible: canSeeSales,
        },
      ].filter((r) => r.visible),
    [metrics, canSeeOps, canSeeSales]
  );

  return (
    <div className="space-y-5 p-3 sm:p-5 max-w-[1400px] mx-auto pb-12 print:p-0 print:max-w-none">
      {/* Print-Only CREST Company Header */}
      <ReportPrintHeader
        title="Executive Operations Report"
        subtitle="Company-Wide Performance & Field Operations Summary"
        dateRangeLabel={bounds.label}
        generatedBy={profile?.displayName || profile?.email || undefined}
      />

      {/* Screen Header & Print Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-50 text-[#2e5b3e]">
              <BarChart3 className="h-5 w-5" />
            </span>
            Executive Reports &amp; Analytics
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Live company-wide KPIs across Projects, Field Operations, AMC, Attendance, Tools &amp; Sales.
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => window.print()}
          className="h-9 rounded-lg bg-[#2e5b3e] hover:bg-[#234730] text-xs font-semibold gap-1.5"
        >
          <Printer className="h-4 w-4" />
          Print / Save PDF Report
        </Button>
      </div>

      {/* Date Range Filter Bar */}
      <Card className="rounded-xl border border-gray-100 shadow-2xs bg-white print:hidden">
        <CardContent className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mr-1 flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-[#52ab76]" />
              Period:
            </span>
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'Last 7 Days' },
                { id: 'month', label: 'This Month' },
                { id: '30d', label: 'Last 30 Days' },
                { id: 'custom', label: 'Custom' },
              ] as { id: DatePreset; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreset(item.id)}
                className={cn(
                  'px-3 py-1 rounded-full text-[11px] font-bold border transition-all',
                  preset === item.id
                    ? 'bg-[#2e5b3e] text-white border-[#2e5b3e]'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-emerald-50 hover:text-[#2e5b3e]'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-8 text-xs w-36"
              />
              <span className="text-xs text-gray-400">to</span>
              <Input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-8 text-xs w-36"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Executive KPI Strip */}
      {isProjectsLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {canSeeOps && (
            <>
              <Card className="border-gray-100 shadow-xs">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase text-gray-500">Projects Progress</p>
                    <FolderKanban className="h-4 w-4 text-[#2e5b3e]" />
                  </div>
                  <p className="text-2xl font-extrabold text-gray-900 mt-1">{metrics.projectCompletionPct}%</p>
                  <p className="text-[11px] text-gray-500">
                    {metrics.projectsCount} projects • {metrics.doneProjectTasks}/{metrics.totalProjectTasks} deliverables done
                  </p>
                </CardContent>
              </Card>

              <Card className="border-gray-100 shadow-xs">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase text-gray-500">Field Operations</p>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-emerald-700 mt-1">{metrics.fieldPct}%</p>
                  <p className="text-[11px] text-gray-500">
                    {metrics.fieldDone}/{metrics.fieldTotal} completed (Tickets, Tasks, Visits, Insp.)
                  </p>
                </CardContent>
              </Card>

              <Card className="border-gray-100 shadow-xs">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase text-gray-500">AMC &amp; PPM Visits</p>
                    <Wrench className="h-4 w-4 text-blue-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-blue-700 mt-1">
                    {metrics.ppmDone}/{metrics.ppmTotal}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {metrics.amcCount} active AMCs • {metrics.ppmPct}% PPM completion
                  </p>
                </CardContent>
              </Card>

              <Card className="border-gray-100 shadow-xs">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase text-gray-500">Attendance &amp; Hours</p>
                    <Clock className="h-4 w-4 text-amber-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-gray-900 mt-1">{metrics.totalLoggedHours} hrs</p>
                  <p className="text-[11px] text-gray-500">
                    {metrics.attCount} check-ins recorded in period
                  </p>
                </CardContent>
              </Card>

              <Card className="border-gray-100 shadow-xs">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase text-gray-500">Tools &amp; Assets</p>
                    <Package className="h-4 w-4 text-indigo-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-indigo-700 mt-1">{metrics.toolsTotal}</p>
                  <p className="text-[11px] text-gray-500">
                    {metrics.toolsOnProjects} on projects • {metrics.toolsInCustody} in staff custody • {metrics.toolsInStore} in store
                  </p>
                </CardContent>
              </Card>
            </>
          )}

          {canSeeSales && (
            <Card className="border-gray-100 shadow-xs">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase text-gray-500">Sales &amp; Clients</p>
                  <TrendingUp className="h-4 w-4 text-purple-600" />
                </div>
                <p className="text-2xl font-extrabold text-purple-700 mt-1">{metrics.enqCount}</p>
                <p className="text-[11px] text-gray-500">
                  Enquiries • {metrics.fuCount} follow-ups • {metrics.clientsCount} clients
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Executive Analytical Tabs (Operations Roles) */}
      {canSeeOps && !isSalesOnly && (
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
          <Tabs defaultValue="executive" className="w-full">
            <div className="px-4 pt-3 border-b border-gray-100 flex items-center justify-between gap-2 print:hidden">
              <TabsList className="bg-emerald-50/70 p-1 rounded-xl h-auto flex flex-wrap gap-1">
                <TabsTrigger
                  value="executive"
                  className="rounded-lg text-xs font-bold data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white px-3.5 py-1.5"
                >
                  Executive Matrix
                </TabsTrigger>
                <TabsTrigger
                  value="field"
                  className="rounded-lg text-xs font-bold data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white px-3.5 py-1.5"
                >
                  Field Operations
                </TabsTrigger>
                <TabsTrigger
                  value="staff"
                  className="rounded-lg text-xs font-bold data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white px-3.5 py-1.5"
                >
                  Attendance &amp; Staff Hours
                </TabsTrigger>
                <TabsTrigger
                  value="tools"
                  className="rounded-lg text-xs font-bold data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white px-3.5 py-1.5"
                >
                  Tools &amp; Assets
                </TabsTrigger>
              </TabsList>
            </div>

            {/* TAB 1: EXECUTIVE MATRIX */}
            <TabsContent value="executive" className="m-0">
              <Table>
                <TableHeader className="bg-[#edf6f0]">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] pl-4">Module</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] text-right">Total</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] text-right">Completed</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] text-right">Open / Pending</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] w-48">Completion Rate</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] text-right pr-4 print:hidden">View</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {moduleSummaryRows.map((row) => (
                    <TableRow key={row.name} className="hover:bg-[#f8fbf9]">
                      <TableCell className="font-bold text-xs sm:text-sm text-gray-900 pl-4">{row.name}</TableCell>
                      <TableCell className="text-right text-xs font-semibold">{row.total}</TableCell>
                      <TableCell className="text-right text-xs font-bold text-emerald-700">{row.completed}</TableCell>
                      <TableCell className="text-right text-xs font-semibold text-amber-700">{row.open}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={row.pct} className="h-2 flex-1" />
                          <span className="text-[11px] font-bold text-gray-700 w-9 text-right">{row.pct}%</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right pr-4 print:hidden">
                        <Button asChild variant="ghost" size="sm" className="h-7 text-xs text-[#2e5b3e] hover:bg-emerald-50">
                          <Link href={row.href}>
                            Open <ArrowRight className="h-3 w-3 ml-1" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TabsContent>

            {/* TAB 2: FIELD OPERATIONS */}
            <TabsContent value="field" className="m-0 p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-gray-100 p-4 bg-[#fafcfb] space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                      <ShieldQuestion className="h-4 w-4 text-[#2e5b3e]" /> Troubleshooting
                    </h3>
                    <Badge variant="outline" className="text-xs font-bold">{metrics.tsTotal} Total</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="rounded-lg bg-amber-50 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-amber-800">{metrics.tsPending}</p>
                      <p className="text-[10px] font-bold uppercase text-amber-700">Pending</p>
                    </div>
                    <div className="rounded-lg bg-blue-50 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-blue-700">{metrics.tsInProgress}</p>
                      <p className="text-[10px] font-bold uppercase text-blue-700">In Progress</p>
                    </div>
                    <div className="rounded-lg bg-emerald-50 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-emerald-700">{metrics.tsResolved}</p>
                      <p className="text-[10px] font-bold uppercase text-emerald-700">Resolved</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-gray-100 p-4 bg-[#fafcfb] space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#2e5b3e]" /> General Tasks
                    </h3>
                    <Badge variant="outline" className="text-xs font-bold">{metrics.gtTotal} Total</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="rounded-lg bg-gray-100 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-gray-800">{metrics.gtTodo}</p>
                      <p className="text-[10px] font-bold uppercase text-gray-600">To-do</p>
                    </div>
                    <div className="rounded-lg bg-blue-50 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-blue-700">{metrics.gtInProgress}</p>
                      <p className="text-[10px] font-bold uppercase text-blue-700">In Progress</p>
                    </div>
                    <div className="rounded-lg bg-emerald-50 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-emerald-700">{metrics.gtDone}</p>
                      <p className="text-[10px] font-bold uppercase text-emerald-700">Done</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-gray-100 p-4 bg-[#fafcfb] space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-[#2e5b3e]" /> Site Visits
                    </h3>
                    <Badge variant="outline" className="text-xs font-bold">{metrics.svTotal} Total</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="rounded-lg bg-amber-50 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-amber-800">{metrics.svTotal - metrics.svDone}</p>
                      <p className="text-[10px] font-bold uppercase text-amber-700">Planned / Open</p>
                    </div>
                    <div className="rounded-lg bg-emerald-50 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-emerald-700">{metrics.svDone}</p>
                      <p className="text-[10px] font-bold uppercase text-emerald-700">Completed</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-gray-100 p-4 bg-[#fafcfb] space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                      <ClipboardCheck className="h-4 w-4 text-[#2e5b3e]" /> Inspections
                    </h3>
                    <Badge variant="outline" className="text-xs font-bold">{metrics.inspTotal} Total</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="rounded-lg bg-emerald-50 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-emerald-700">{metrics.inspPass}</p>
                      <p className="text-[10px] font-bold uppercase text-emerald-700">Pass</p>
                    </div>
                    <div className="rounded-lg bg-red-50 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-red-700">{metrics.inspFail}</p>
                      <p className="text-[10px] font-bold uppercase text-red-700">Fail</p>
                    </div>
                    <div className="rounded-lg bg-amber-50 p-2.5 text-center">
                      <p className="text-lg font-extrabold text-amber-800">
                        {Math.max(0, metrics.inspTotal - metrics.inspPass - metrics.inspFail)}
                      </p>
                      <p className="text-[10px] font-bold uppercase text-amber-700">Pending</p>
                    </div>
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* TAB 3: ATTENDANCE & STAFF HOURS */}
            <TabsContent value="staff" className="m-0">
              <Table>
                <TableHeader className="bg-[#edf6f0]">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] pl-4">Staff Member</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e]">Role</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] text-right">Check-Ins</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] text-right">Project Hours</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] text-right">Tools Held</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-[#2e5b3e] text-right pr-4 print:hidden">Detail</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {metrics.staffRows.map((row) => (
                    <TableRow key={row.uid} className="hover:bg-[#f8fbf9]">
                      <TableCell className="font-bold text-xs text-gray-900 pl-4">{row.name}</TableCell>
                      <TableCell className="text-xs text-gray-600 capitalize">{row.role}</TableCell>
                      <TableCell className="text-right text-xs font-semibold">{row.checkIns}</TableCell>
                      <TableCell className="text-right text-xs font-bold text-[#2e5b3e]">{row.loggedHours} hrs</TableCell>
                      <TableCell className="text-right text-xs font-semibold">{row.toolsHeld}</TableCell>
                      <TableCell className="text-right pr-4 print:hidden">
                        <Button asChild variant="ghost" size="sm" className="h-7 text-xs text-[#2e5b3e]">
                          <Link href={`/reports/by-staff/${row.uid}`}>Report</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TabsContent>

            {/* TAB 4: TOOLS & ASSETS */}
            <TabsContent value="tools" className="m-0 p-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-center">
                  <p className="text-2xl font-extrabold text-blue-700">{metrics.toolsOnProjects}</p>
                  <p className="text-[11px] font-bold uppercase text-blue-700">Deployed to Projects</p>
                </div>
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-center">
                  <p className="text-2xl font-extrabold text-indigo-700">{metrics.toolsInCustody}</p>
                  <p className="text-[11px] font-bold uppercase text-indigo-700">In Staff Custody</p>
                </div>
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3.5 text-center">
                  <p className="text-2xl font-extrabold text-emerald-700">{metrics.toolsInStore}</p>
                  <p className="text-[11px] font-bold uppercase text-emerald-700">Available in Store</p>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3.5 text-center">
                  <p className="text-2xl font-extrabold text-amber-800">{metrics.toolsMaintenance}</p>
                  <p className="text-[11px] font-bold uppercase text-amber-800">Maintenance / Damaged</p>
                </div>
              </div>
              <div className="flex justify-end print:hidden">
                <Button asChild size="sm" variant="outline" className="text-xs font-semibold gap-1.5">
                  <Link href="/tools-and-assets">
                    Open Full Tools &amp; Assets Module <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </Card>
      )}

      {/* Detailed Drill-Down Reports Directory */}
      <div className="space-y-3 print:hidden">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#2e5b3e]" />
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#2e5b3e]">
            Detailed Drill-Down Reports
          </h2>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {drilldownReports.map((report) => (
            <Link href={report.href} key={report.title} className="block group">
              <Card className="h-full border-gray-100 hover:border-[#52ab76] hover:shadow-md transition-all bg-white">
                <CardHeader className="p-4 flex flex-row items-start gap-3.5 space-y-0">
                  <div className="p-2.5 rounded-xl bg-emerald-50 text-[#2e5b3e] group-hover:bg-[#2e5b3e] group-hover:text-white transition-colors shrink-0">
                    <report.icon className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm font-bold text-gray-900 group-hover:text-[#2e5b3e]">
                        {report.title}
                      </CardTitle>
                      <Badge variant="outline" className="text-[10px] font-bold bg-emerald-50 text-[#2e5b3e] border-emerald-200 shrink-0">
                        {report.badge}
                      </Badge>
                    </div>
                    <CardDescription className="text-xs text-gray-500 mt-1 line-clamp-2">
                      {report.description}
                    </CardDescription>
                  </div>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
