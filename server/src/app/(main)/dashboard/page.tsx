'use client';

import { isPrivilegedRole, isAssignedToRecord, getUserIdentity, listIncludesUser, safeArray } from '@/lib/access-filter';

import { useProjects } from '@/context/projects-context';
import { DashboardScheduleCard } from '@/components/dashboard/dashboard-schedule-card';
import { DashboardLeaveBalanceCard } from '@/components/dashboard/dashboard-leave-balance-card';
import { HeroCompanyIdentity } from '@/components/dashboard/dashboard-company-info-card';
import { AdminCommandDashboard } from '@/components/dashboard/admin-command-dashboard';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useCollection, useFirestore, useMemoFirebase, useAuth, useDoc, updateDocumentNonBlocking } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import type { Ticket, ProjectHandover, CompanyProfile, AMC, UserProfile, Troubleshooting, GeneralTask, Inspection, PointWeights, PPMReport, SiteVisit } from '@/lib/types';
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
  History,
  ClipboardCheck,
  CheckCircle2,
  RefreshCw,
  ClipboardList,
  Building,
  BellRing,
  ArrowRight,
  PlusCircle,
  Trophy,
  TrendingUp,
  Target,
  Clock,
  Sparkles
} from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { format, formatDistanceToNow, addDays, startOfDay, isWithinInterval, startOfMonth, endOfDay } from 'date-fns';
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
  Cell,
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
    color: "#52ab76",
  },
  completed: {
    label: "Completed",
    color: "#a7d7ba",
  },
} satisfies ChartConfig;

const clientChartConfig = {
  progress: {
    label: "Completion %",
    color: "#52ab76",
  },
} satisfies ChartConfig;

const statusStyles: Record<string, string> = {
  'Pending': 'bg-rose-50 text-rose-700 border-rose-200/80',
  'In Progress': 'bg-amber-50 text-amber-700 border-amber-200/80',
  'Resolved': 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  'Done': 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  'Cancelled': 'bg-gray-100 text-gray-700 border-gray-200',
  'To-do': 'bg-gray-100 text-gray-700 border-gray-200',
  'Updated': 'bg-blue-50 text-blue-700 border-blue-200/80',
};

export default function DashboardPage() {
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const isAdmin = profile?.role === 'admin';
  const isManager = profile?.role === 'manager';
  const isClient = profile?.role === 'client';
  const isOfficeStaff = profile?.role === 'office-staff';
  const isSystemManager = isAdmin || isManager || isOfficeStaff || profile?.role === 'project staff' || profile?.role === 'sales';
  const roleLabel = String(profile?.role || 'Staff')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers } = useCollection<UserProfile>(usersCollection);

  const ticketsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    return collection(firestore, 'tickets');
  }, [firestore, profile]);
  const { data: rawTickets } = useCollection<Ticket>(ticketsQuery);

  const tickets = useMemo(() => {
    if (!rawTickets || !profile) return [];
    if (isPrivilegedRole(profile.role)) return rawTickets;
    if (isClient) {
      const cIds = safeArray(profile.clientIds);
      const ids = cIds.length > 0 ? cIds : profile.clientId ? [profile.clientId] : [];
      return rawTickets.filter(t => (t.clientId && ids.includes(t.clientId)) || isAssignedToRecord(t, profile));
    }
    return rawTickets.filter(t => isAssignedToRecord(t, profile));
  }, [rawTickets, profile, isClient]);

  const troubleshootingsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    return collection(firestore, 'troubleshooting');
  }, [firestore, profile]);
  const { data: rawTroubleshootings } = useCollection<Troubleshooting>(troubleshootingsQuery);

  const troubleshootings = useMemo(() => {
    if (!rawTroubleshootings || !profile) return [];
    if (isPrivilegedRole(profile.role)) return rawTroubleshootings;
    if (isClient) {
      const cIds = safeArray(profile.clientIds);
      const ids = cIds.length > 0 ? cIds : profile.clientId ? [profile.clientId] : [];
      return rawTroubleshootings.filter(ts => (ts.clientId && ids.includes(ts.clientId)) || isAssignedToRecord(ts, profile));
    }
    return rawTroubleshootings.filter(ts => isAssignedToRecord(ts, profile));
  }, [rawTroubleshootings, profile, isClient]);

  const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
  const { data: rawGeneralTasks } = useCollection<GeneralTask>(generalTasksCollection);

  const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
  const { data: rawInspections } = useCollection<Inspection>(inspectionsCollection);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: rawAmcs } = useCollection<AMC>(amcsCollection);
  
  const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
  const { data: rawSiteVisits } = useCollection<SiteVisit>(siteVisitsCollection);

  const generalTasks = useMemo(() => {
    if (!rawGeneralTasks || !profile) return [];
    return rawGeneralTasks.filter(gt => isAssignedToRecord(gt, profile));
  }, [rawGeneralTasks, profile]);

  const inspections = useMemo(() => {
    if (!rawInspections || !profile) return [];
    return rawInspections.filter(i => isAssignedToRecord(i, profile));
  }, [rawInspections, profile]);

  const amcs = useMemo(() => {
    if (!rawAmcs || !profile) return [];
    if (isPrivilegedRole(profile.role)) return rawAmcs;
    const { uid, email } = getUserIdentity(profile);
    if ((profile.role || '').toLowerCase() === 'client') {
      const cIds = safeArray(profile.clientIds);
      const effectiveClientIds = cIds.length > 0 ? cIds : profile.clientId ? [profile.clientId] : [];
      return rawAmcs.filter(a => (a.clientId && effectiveClientIds.includes(a.clientId)) || listIncludesUser(a.memberUids, uid, email));
    }
    return rawAmcs.filter(a => {
      if (listIncludesUser(a.memberUids, uid, email)) return true;
      return safeArray(a.ppmVisits).some((v: any) =>
        listIncludesUser(v?.members, uid, email) || listIncludesUser(v?.technicianUids, uid, email)
      );
    });
  }, [rawAmcs, profile]);

  const siteVisits = useMemo(() => {
    if (!rawSiteVisits || !profile) return [];
    return rawSiteVisits.filter(sv => isAssignedToRecord(sv, profile));
  }, [rawSiteVisits, profile]);

  const reportsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'ppm-reports') : null), [firestore]);
  const { data: ppmReports } = useCollection<PPMReport>(reportsCollection);

  const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
  const { data: schedules } = useCollection<any>(schedulesCollection);

  const weightsRef = useMemoFirebase(() => (firestore ? doc(firestore, 'pointWeights', 'main') : null), [firestore]);
  const { data: weights } = useDoc<PointWeights>(weightsRef);

  const isPointsEnabled = weights?.isEnabled ?? true;

  const handoversQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    const colRef = collection(firestore, 'handovers');
    if (isAdmin || isManager || isOfficeStaff) return colRef;
    if (isClient) {
      const ids = profile.clientIds || (profile.clientId ? [profile.clientId] : []);
      if (ids.length === 0) return null;
      return query(colRef, where('clientId', 'in', ids));
    }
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

  const staffPerformance = useMemo(() => {
    if (!mounted || !allUsers || !projects || !troubleshootings || !amcs || !generalTasks || !inspections || !siteVisits || !ppmReports || !weights) return [];

    const now = new Date();
    const rawCalcStart = weights?.calculationStartDate ? String(weights.calculationStartDate) : '';
    const parsedCalcStart = rawCalcStart ? new Date(rawCalcStart) : null;
    const effectiveStart =
      parsedCalcStart && !Number.isNaN(parsedCalcStart.getTime())
        ? rawCalcStart.includes('T')
          ? parsedCalcStart
          : startOfDay(parsedCalcStart)
        : null;

    const monthStart = startOfMonth(now);
    const effectiveMonthStart = effectiveStart && effectiveStart > monthStart ? effectiveStart : monthStart;
    const endToday = endOfDay(now);
    const monthRange = { start: effectiveMonthStart > endToday ? endToday : effectiveMonthStart, end: endToday };
    const overallRange = effectiveStart
      ? { start: effectiveStart > endToday ? endToday : effectiveStart, end: endToday }
      : null;

    const w = {
      projectWork: weights?.projectWork ?? 10,
      troubleshooting: weights?.troubleshooting ?? 15,
      ppmVisit: weights?.ppmVisit ?? 12,
      inspection: weights?.inspection ?? 20,
      generalTask: weights?.generalTask ?? 5,
      siteVisit: weights?.siteVisit ?? 10,
      appUpdate: weights?.appUpdate ?? 2,
      projectLead: weights?.projectLead ?? 5,
    };

    const eligibleStaff = allUsers.filter(u => 
        ['manager', 'project staff', 'sales', 'office-staff'].includes(u.role) && 
        u.status === 'active' &&
        u.jobType !== 'Resigned' && u.jobType !== 'Terminated'
    );

    // Build schedule assignment lookup across all saved daily schedules
    const schedUidsByCat = {
        troubleshootings: new Map<string, Set<string>>(),
        generalTasks: new Map<string, Set<string>>(),
        ppmVisits: new Map<string, Set<string>>(),
        inspections: new Map<string, Set<string>>(),
        siteVisits: new Map<string, Set<string>>(),
    };
    const schedProjDatesByUser = new Map<string, Map<string, Set<string>>>(); // uid -> projectId -> Set<date>
    const siteToProj = new Map<string, string>();
    (projects || []).forEach((p: any) => {
        (p.projectSites || []).forEach((s: any) => {
            if (s?.id) siteToProj.set(s.id, p.id);
        });
    });

    (schedules || []).forEach((sched: any) => {
        const dStr = String(sched?.date || '').slice(0, 10);
        const asg = sched?.assignments && typeof sched.assignments === 'object' ? sched.assignments : {};
        const offSet = new Set<string>([...(sched?.offDayUids || []), ...(sched?.dayInLieuUids || [])]);

        if (dStr) {
            const recordProjDate = (uid: string, projId: string) => {
                if (!uid || !projId || offSet.has(uid)) return;
                let pMap = schedProjDatesByUser.get(uid);
                if (!pMap) { pMap = new Map(); schedProjDatesByUser.set(uid, pMap); }
                let dSet = pMap.get(projId);
                if (!dSet) { dSet = new Set(); pMap.set(projId, dSet); }
                dSet.add(dStr);
            };
            Object.entries(asg.projects || {}).forEach(([projId, uids]: any) => {
                if (Array.isArray(uids)) uids.forEach((uid: string) => recordProjDate(uid, projId));
            });
            Object.entries(asg.projectSites || {}).forEach(([siteId, uids]: any) => {
                const parentId = siteToProj.get(siteId);
                if (parentId && Array.isArray(uids)) uids.forEach((uid: string) => recordProjDate(uid, parentId));
            });
        }

        (['troubleshootings', 'generalTasks', 'ppmVisits', 'inspections', 'siteVisits'] as const).forEach(cat => {
            Object.entries(asg[cat] || {}).forEach(([itemId, uids]: any) => {
                if (!Array.isArray(uids)) return;
                let set = schedUidsByCat[cat].get(itemId);
                if (!set) { set = new Set(); schedUidsByCat[cat].set(itemId, set); }
                uids.forEach((uid: string) => { if (uid && !offSet.has(uid)) set!.add(uid); });
            });
        });
    });

    const latestValidDate = (...vals: any[]): Date | null => {
        let best: Date | null = null;
        for (const v of vals) {
            if (!v) continue;
            const d = new Date(v);
            if (!Number.isNaN(d.getTime()) && (!best || d > best)) best = d;
        }
        return best;
    };

    return eligibleStaff.map(staff => {
        let overallPoints = 0;
        let monthlyPoints = 0;
        const staffId = staff.uid;
        const userSchedProjs = schedProjDatesByUser.get(staffId);

        projects.forEach(p => {
            const overallUniqueDates = new Set<string>();
            const monthlyUniqueDates = new Set<string>();
            const isLead = p.members?.find(m => m.uid === staffId)?.role === 'lead';
            const dailyRate = (w.projectWork || 0) + (isLead ? (w.projectLead || 0) : 0);

            (p.groupWorkLogs || []).forEach(log => {
                const logDate = latestValidDate(log.date, (log as any).createdAt);
                if (!logDate) return;
                if (log.users.some(u => u.uid === staffId)) {
                    if (isWithinInterval(logDate, monthRange)) monthlyUniqueDates.add(String(log.date).slice(0, 10));
                    if (!overallRange || isWithinInterval(logDate, overallRange)) overallUniqueDates.add(String(log.date).slice(0, 10));
                }
                if (log.createdByUid === staffId) {
                    if (isWithinInterval(logDate, monthRange)) monthlyPoints += (w.appUpdate || 0);
                    if (!overallRange || isWithinInterval(logDate, overallRange)) overallPoints += (w.appUpdate || 0);
                }
            });

            (userSchedProjs?.get(p.id) || []).forEach(dStr => {
                const sDate = latestValidDate(dStr);
                if (!sDate) return;
                if (isWithinInterval(sDate, monthRange)) monthlyUniqueDates.add(dStr);
                if (!overallRange || isWithinInterval(sDate, overallRange)) overallUniqueDates.add(dStr);
            });

            monthlyPoints += (monthlyUniqueDates.size * dailyRate);
            overallPoints += (overallUniqueDates.size * dailyRate);
        });

        (troubleshootings || []).forEach((ts: any) => {
            if (String(ts?.status || '').toLowerCase() === 'resolved') {
                const tsDate = latestValidDate(ts.date || ts.sessionDate, ts.updatedAt);
                const isSched = schedUidsByCat.troubleshootings.get(ts.id)?.has(staffId) ?? false;
                const isAssigned =
                    isSched ||
                    (ts.memberUids || []).includes(staffId) ||
                    (ts.members || []).some((m: any) => m?.uid === staffId) ||
                    (ts.assistanceUids || []).includes(staffId);
                if (tsDate && isAssigned) {
                    if (isWithinInterval(tsDate, monthRange)) monthlyPoints += (w.troubleshooting || 0);
                    if (!overallRange || isWithinInterval(tsDate, overallRange)) overallPoints += (w.troubleshooting || 0);
                }
            }
        });

        (amcs || []).forEach((amc: any) => {
            (amc.ppmVisits || []).forEach((visit: any) => {
                const isSched = visit?.id ? (schedUidsByCat.ppmVisits.get(visit.id)?.has(staffId) ?? false) : false;
                const isAssigned =
                    isSched ||
                    visit.technicianUids?.includes(staffId) ||
                    (visit.members || []).some((m: any) => m?.uid === staffId);
                const vDate = latestValidDate(visit.scheduledDate, visit.completedAt);
                if (isAssigned && String(visit.status || '').toLowerCase() === 'completed' && vDate) {
                    if (isWithinInterval(vDate, monthRange)) monthlyPoints += (w.ppmVisit || 0);
                    if (!overallRange || isWithinInterval(vDate, overallRange)) overallPoints += (w.ppmVisit || 0);
                }
            });
        });

        (inspections || []).forEach((insp: any) => {
            const isSched = schedUidsByCat.inspections.get(insp.id)?.has(staffId) ?? false;
            const isAssigned =
                isSched ||
                insp.assignedToUid === staffId ||
                (insp.inspectorUids || []).includes(staffId) ||
                (insp.inspectors || []).some((m: any) => m?.uid === staffId);
            const iDate = latestValidDate(insp.date, insp.updatedAt);
            if (isAssigned && String(insp.status || '').toLowerCase() === 'completed' && iDate) {
                if (isWithinInterval(iDate, monthRange)) monthlyPoints += (w.inspection || 0);
                if (!overallRange || isWithinInterval(iDate, overallRange)) overallPoints += (w.inspection || 0);
            }
        });

        (generalTasks || []).forEach((task: any) => {
            const isSched = schedUidsByCat.generalTasks.get(task.id)?.has(staffId) ?? false;
            const isAssigned =
                isSched ||
                task.assignedToUid === staffId ||
                (task.memberUids || []).includes(staffId) ||
                (task.assistanceUids || []).includes(staffId);
            const tDate = latestValidDate(task.dueDate || task.taskDate, task.updatedAt);
            const st = String(task.status || '').toLowerCase();
            if (isAssigned && (st === 'done' || st === 'completed') && tDate) {
                if (isWithinInterval(tDate, monthRange)) monthlyPoints += (w.generalTask || 0);
                if (!overallRange || isWithinInterval(tDate, overallRange)) overallPoints += (w.generalTask || 0);
            }
        });

        (siteVisits || []).forEach((sv: any) => {
            const isSched = schedUidsByCat.siteVisits.get(sv.id)?.has(staffId) ?? false;
            const isAssigned =
                isSched ||
                (sv.memberUids || []).includes(staffId) ||
                (sv.members || []).some((m: any) => m?.uid === staffId);
            const vDate = latestValidDate(sv.date, sv.updatedAt);
            if (isAssigned && String(sv.status || '').toLowerCase() === 'completed' && vDate) {
                if (isWithinInterval(vDate, monthRange)) monthlyPoints += (w.siteVisit || 0);
                if (!overallRange || isWithinInterval(vDate, overallRange)) overallPoints += (w.siteVisit || 0);
            }
        });

        return {
            uid: staffId,
            displayName: staff.displayName || staff.email,
            photoURL: staff.photoURL,
            role: staff.jobTitle || staff.role,
            overallPoints: Math.round(overallPoints),
            monthlyPoints: Math.round(monthlyPoints)
        };
    }).sort((a, b) => b.overallPoints - a.overallPoints).slice(0, 8);
  }, [mounted, allUsers, projects, troubleshootings, amcs, generalTasks, inspections, siteVisits, ppmReports, schedules, weights]);

  const staffList = useMemo(() => {
    if (!isAdmin) return [];
    return (allUsers || [])
      .filter(u => 
        u.role !== 'client' && 
        u.role !== 'admin' && 
        u.jobType !== 'Terminated' && 
        u.role !== 'office-staff' &&
        u.jobType !== 'Resigned'
      )
      .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  }, [allUsers, isAdmin]);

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
    if (!mounted || !projects) return [];
    const now = new Date();
    const allTasks = projects.flatMap(p => {
        const scopes = p.allowMultipleSites 
          ? (p.projectSites || []).flatMap(s => s.workScopes || [])
          : p.workScopes || [];
        return scopes.flatMap(ws => ws.tasks || []);
    });
    return allTasks.filter(t => t.dueDate && new Date(t.dueDate) < now && t.status !== 'Done');
  }, [mounted, projects]);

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
    if (!mounted || !amcs) return [];
    const now = new Date();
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
  }, [mounted, amcs]);

  const inflowStream = useMemo(() => {
    const stream: any[] = [];
    if (projects) projects.forEach(p => stream.push({ type: 'Project', title: p.name, client: p.clientName, date: p.createdAt, id: p.id, url: `/projects/${p.id}`, icon: <FolderKanban className="text-[#52ab76] h-3.5 w-3.5" />, createdByName: p.createdByName }));
    if (tickets) tickets.forEach(t => stream.push({ type: 'Ticket', title: t.title, client: t.clientName, date: t.createdAt, id: t.id, url: `/tickets/${t.id}`, icon: <LifeBuoy className="text-blue-500 h-3.5 w-3.5" />, createdByName: t.createdByName }));
    if (troubleshootings) troubleshootings.forEach(ts => stream.push({ type: 'Repair', title: ts.title, client: ts.clientName, date: ts.createdAt, id: ts.id, url: `/troubleshooting/${ts.id}/edit`, icon: <Wrench className="text-amber-500 h-3.5 w-3.5" />, createdByName: ts.createdByName }));
    if (inspections) inspections.forEach(i => stream.push({ type: 'Audit', title: i.title, client: i.siteName, date: i.createdAt, id: i.id, url: `/inspection/${i.id}/edit`, icon: <ClipboardCheck className="text-emerald-600 h-3.5 w-3.5" />, createdByName: i.createdByName }));
    return stream.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 7);
  }, [projects, tickets, troubleshootings, inspections]);

  const statusChangeStream = useMemo(() => {
    const stream: any[] = [];
    if (projects) projects.forEach(p => {
        if (p.updatedAt && p.updatedAt !== p.createdAt) {
            stream.push({ type: 'Project', title: p.name, status: 'Updated', date: p.updatedAt, updatedByName: p.updatedByName, id: p.id, url: `/projects/${p.id}`, icon: <FolderKanban className="h-3.5 w-3.5 text-[#52ab76]" /> });
        }
    });
    if (tickets) tickets.forEach(t => {
        if (t.updatedAt && t.updatedAt !== t.createdAt) {
            stream.push({ type: 'Ticket', title: t.title, status: t.status, date: t.updatedAt, updatedByName: t.updatedByName, id: t.id, url: `/tickets/${t.id}`, icon: <LifeBuoy className="h-3.5 w-3.5 text-blue-500" /> });
        }
    });
    if (troubleshootings) troubleshootings.forEach(ts => {
        if (ts.updatedAt && ts.updatedAt !== ts.createdAt) {
            stream.push({ type: 'Repair', title: ts.title, status: ts.status, date: ts.updatedAt, updatedByName: ts.updatedByName, id: ts.id, url: `/troubleshooting/${ts.id}/edit`, icon: <Wrench className="h-3.5 w-3.5 text-amber-500" /> });
        }
    });
    if (generalTasks) generalTasks.forEach(gt => {
        if (gt.updatedAt && gt.updatedAt !== gt.createdAt) {
            stream.push({ type: 'Task', title: gt.title, status: gt.status, date: gt.updatedAt, updatedByName: gt.updatedByName, id: gt.id, url: `/general-tasks/${gt.id}/edit`, icon: <ClipboardList className="h-3.5 w-3.5 text-indigo-500" /> });
        }
    });
    if (inspections) inspections.forEach(i => {
        if (i.updatedAt && i.updatedAt !== i.createdAt) {
            stream.push({ type: 'Audit', title: i.title, status: i.status, date: i.updatedAt, updatedByName: i.updatedByName, id: i.id, url: `/inspection/${i.id}/edit`, icon: <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" /> });
        }
    });
    return stream.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 7);
  }, [projects, tickets, troubleshootings, generalTasks, inspections]);

  const handleAcceptHandover = (handoverId: string) => {
    if (!firestore) return;
    const handoverRef = doc(firestore, 'handovers', handoverId);
    updateDocumentNonBlocking(handoverRef, { status: 'accepted' });
    toast({ title: 'Handover Accepted', description: 'Thank you for verifying the project completion.' });
  };

  const clientChartData = useMemo(() => {
    const nameCounts = new Map<string, number>();
    return activeProjectsList.map((p, index) => {
      let displayName = p.name.length > 20 ? p.name.substring(0, 17) + '...' : p.name;
      const count = nameCounts.get(displayName) || 0;
      nameCounts.set(displayName, count + 1);
      if (count > 0) {
        displayName = `${displayName} #${count + 1}`;
      }
      return {
        id: p.id || `client-bar-${index}`,
        name: displayName,
        progress: p.progress,
      };
    });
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

  if (!mounted || isAuthLoading || isProjectsLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5" suppressHydrationWarning>
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-56 rounded-xl" />
          <Skeleton className="h-9 w-36 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Skeleton className="lg:col-span-2 h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // EXECUTIVE ADMIN / MANAGER COMMAND CENTER
  // -------------------------------------------------------------
  if ((isAdmin || isManager) && profile) {
    return (
      <AdminCommandDashboard
        profile={profile}
        companyProfile={companyProfile}
        allUsers={allUsers || []}
        schedules={schedules || []}
        activeProjectsList={activeProjectsList.map((p: any) => ({
          id: p.id,
          name: p.name,
          clientName: p.clientName,
          progress: p.progress || 0,
        }))}
        allProjectsCount={projects?.length || 0}
        troubleshootings={troubleshootings || []}
        generalTasks={generalTasks || []}
        inspections={inspections || []}
        siteVisits={siteVisits || []}
        tickets={tickets || []}
        amcs={amcs || []}
        handovers={handovers || []}
        staffPerformance={staffPerformance.map((s) => ({
          uid: s.uid,
          name: s.displayName || 'Staff',
          photoURL: s.photoURL,
          role: s.role,
          monthlyPoints: s.monthlyPoints,
          totalPoints: s.overallPoints,
        }))}
      />
    );
  }

  // -------------------------------------------------------------
  // SYSTEM MANAGER / STAFF VIEW
  // -------------------------------------------------------------
  if (isSystemManager) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5" suppressHydrationWarning>
        {/* Top Header Bar */}
        <div className="rounded-2xl bg-gradient-to-r from-[#173824] via-[#224d33] to-[#2e5b3e] text-white p-5 sm:p-6 shadow-md">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <HeroCompanyIdentity companyProfile={companyProfile} />
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-white/15 border border-white/25 text-emerald-50">
                {roleLabel}
              </span>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/15 border border-white/20 text-emerald-50">
                Live Telemetry
              </span>
              <Button asChild className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all">
                <Link href="/schedule/new">
                  <CalendarPlus className="mr-1.5 h-3.5 w-3.5" />
                  Deployment
                </Link>
              </Button>
            </div>
          </div>
          <div className="mt-3.5 pt-3 border-t border-white/15 text-xs text-emerald-100/90">
            Real-time technical project delivery, service telemetry, and personnel operational status.
          </div>
        </div>

        {/* KPI Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white dark:bg-card dark:border-border">
            <CardContent className="p-3.5 flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active Projects</p>
                <p className="text-xl font-bold text-gray-900 dark:text-foreground">{activeProjectsList.length}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76] dark:bg-emerald-950/50">
                <FolderKanban className="h-4.5 w-4.5" />
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-amber-200 transition-colors bg-white dark:bg-card dark:border-border">
            <CardContent className="p-3.5 flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Pending Repairs</p>
                <p className="text-xl font-bold text-amber-600 dark:text-amber-400">
                  {(troubleshootings || []).filter(t => t.status !== 'Resolved').length}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50">
                <Wrench className="h-4.5 w-4.5" />
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-rose-200 transition-colors bg-white dark:bg-card dark:border-border">
            <CardContent className="p-3.5 flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">SLA Overdue</p>
                <p className={cn("text-xl font-bold", overdueTasks.length > 0 ? "text-rose-600 dark:text-rose-400" : "text-gray-900 dark:text-foreground")}>
                  {overdueTasks.length}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50">
                <AlertCircleIcon className="h-4.5 w-4.5" />
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-blue-200 transition-colors bg-white dark:bg-card dark:border-border">
            <CardContent className="p-3.5 flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">PPM Due (7 Days)</p>
                <p className="text-xl font-bold text-blue-600 dark:text-blue-400">{upcomingMaintenance.length}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50">
                <ClipboardCheck className="h-4.5 w-4.5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Operational Alerts / Dispatch Intel */}
        <DashboardScheduleCard />
        {!isClient && <DashboardLeaveBalanceCard />}

        {((isAdmin || isManager) && (handovers || []).some(h => h.status === 'accepted')) && (
          <AdminHandoverNotification handovers={(handovers || []).filter(h => h.status === 'accepted')} />
        )}

        {overdueTasks.length > 0 && (
          <div className="flex items-center justify-between px-4 py-2.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl text-rose-900 dark:text-rose-200 text-xs shadow-xs">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
              <span className="font-semibold">
                SLA Alert: {overdueTasks.length} task(s) currently past deadline.
              </span>
            </div>
            <Button variant="ghost" size="sm" asChild className="h-7 text-xs text-rose-700 hover:text-rose-900 dark:text-rose-300">
              <Link href="/projects">Review Projects <ChevronRight className="ml-1 h-3 w-3" /></Link>
            </Button>
          </div>
        )}

        {/* Row 1: Lifecycle Chart & Staff Performance */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Service Lifecycle Chart */}
          <Card className="lg:col-span-2 rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card flex flex-col">
            <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3.5 px-4 sm:px-5 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#52ab76]" />
                <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                  Service Lifecycle Overview
                </CardTitle>
              </div>
              <Badge variant="outline" className="text-[10px] font-bold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80">
                Global Portfolio
              </Badge>
            </CardHeader>
            <CardContent className="p-4 flex-1">
              <div className="h-[250px] w-full">
                <ChartContainer config={chartConfig} className="h-full w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={unifiedPortfolioData} margin={{ top: 15, right: 10, left: -10, bottom: 0 }}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.15} />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 600 }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10 }} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Bar dataKey="active" fill="#52ab76" radius={[4, 4, 0, 0]} barSize={32}>
                        {unifiedPortfolioData.map((entry, idx) => (
                          <Cell key={`cell-active-${entry.name}-${idx}`} fill="#52ab76" />
                        ))}
                        <LabelList dataKey="active" position="top" style={{ fontSize: '10px', fontWeight: 700 }} />
                      </Bar>
                      <Bar dataKey="completed" fill="#a7d7ba" radius={[4, 4, 0, 0]} barSize={32}>
                        {unifiedPortfolioData.map((entry, idx) => (
                          <Cell key={`cell-completed-${entry.name}-${idx}`} fill="#a7d7ba" />
                        ))}
                        <LabelList dataKey="completed" position="top" style={{ fontSize: '10px', fontWeight: 700 }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </ChartContainer>
              </div>
            </CardContent>
          </Card>

          {/* Performance Leaderboard / My Points */}
          {isAdmin ? (
            <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card flex flex-col">
              <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3.5 px-4 sm:px-5 flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-500" />
                  <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                    Staff Performance Matrix
                  </CardTitle>
                </div>
                <Badge variant="outline" className="text-[10px] font-bold rounded-full bg-amber-50 text-amber-700 border border-amber-200/80">
                  {isPointsEnabled ? "Top Leaders" : "Points Off"}
                </Badge>
              </CardHeader>
              <CardContent className="p-0 flex-1 overflow-y-auto max-h-[290px] divide-y divide-gray-100 dark:divide-border/60">
                {staffPerformance.map((staff, idx) => (
                  <div 
                    key={staff.uid} 
                    className="p-3 px-4 flex items-center gap-3 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 cursor-pointer transition-colors"
                    onClick={() => router.push(`/reports/by-staff/${staff.uid}`)}
                  >
                    <span className="text-xs font-extrabold text-muted-foreground w-4 text-center">{idx + 1}</span>
                    <Avatar className="h-8 w-8 border border-border">
                      <AvatarImage src={staff.photoURL || undefined} />
                      <AvatarFallback className="text-[10px] font-bold bg-[#edf6f0] text-[#2e5b3e]">
                        {staff.displayName?.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-xs text-foreground truncate leading-tight">{staff.displayName}</p>
                      <p className="text-[10px] text-muted-foreground capitalize truncate">{staff.role}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-[#edf6f0] text-[#2e5b3e] dark:bg-emerald-950/50 dark:text-emerald-400">
                        {isPointsEnabled ? staff.monthlyPoints : 0}m
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 dark:bg-muted dark:text-muted-foreground">
                        {isPointsEnabled ? staff.overallPoints : 0}t
                      </span>
                    </div>
                  </div>
                ))}
                {staffPerformance.length === 0 && (
                  <div className="text-center py-10 text-xs text-muted-foreground">
                    No performance data records available.
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card flex flex-col">
              <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3.5 px-4 sm:px-5 flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-[#52ab76]" />
                  <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                    My Metrics
                  </CardTitle>
                </div>
                <Badge variant="outline" className="text-[10px] font-bold rounded-full bg-emerald-50 text-[#2e5b3e]">Personal</Badge>
              </CardHeader>
              <CardContent className="p-6 flex-1 flex flex-col justify-center items-center">
                {(() => {
                  const myData = staffPerformance.find(s => s.uid === profile?.uid);
                  if (!myData) return <div className="text-center py-8 text-xs text-muted-foreground">Calculating metrics...</div>;
                  return (
                    <div className="w-full space-y-4">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-12 w-12 border border-border">
                          <AvatarImage src={myData.photoURL || undefined} />
                          <AvatarFallback className="text-sm font-bold">{myData.displayName?.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-bold text-sm text-foreground">{myData.displayName}</p>
                          <p className="text-xs text-muted-foreground capitalize">{myData.role}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <div className="p-3 rounded-xl bg-[#edf6f0] dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/60 text-center">
                          <p className="text-[10px] font-bold text-[#2e5b3e] uppercase tracking-wider">This Month</p>
                          <p className="text-2xl font-black text-[#2e5b3e] mt-0.5">{isPointsEnabled ? myData.monthlyPoints : 0}</p>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 dark:bg-muted border border-gray-200/70 dark:border-border text-center">
                          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Overall</p>
                          <p className="text-2xl font-black text-foreground mt-0.5">{isPointsEnabled ? myData.overallPoints : 0}</p>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Row 2: Operational Queues (Active Projects, Support Traffic, Personnel Hub) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Active Projects */}
          <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card">
            <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3 px-4 sm:px-5 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-[#52ab76]" />
                <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                  Active Projects
                </CardTitle>
              </div>
              <Button variant="ghost" size="sm" asChild className="h-7 text-xs font-semibold px-2">
                <Link href="/projects">View All <ChevronRight className="h-3 w-3 ml-0.5" /></Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-gray-100 dark:divide-border/60">
              {activeProjectsList.slice(0, 5).map(p => (
                <div 
                  key={p.id} 
                  className="p-3 px-4 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 cursor-pointer flex items-center justify-between gap-3 transition-colors"
                  onClick={() => router.push(`/projects/${p.id}`)}
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-xs text-foreground truncate hover:text-[#52ab76] transition-colors">{p.name}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{p.clientName || 'General Client'}</p>
                  </div>
                  <div className="w-20 shrink-0 flex items-center gap-2">
                    <Progress value={p.progress} className="h-1.5 [&>div]:bg-[#52ab76]" />
                    <span className="text-[11px] font-extrabold text-[#2e5b3e] min-w-[28px] text-right">{p.progress}%</span>
                  </div>
                </div>
              ))}
              {activeProjectsList.length === 0 && (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  No active projects currently running.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Support Desk Traffic */}
          <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card">
            <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3 px-4 sm:px-5 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <LifeBuoy className="h-4 w-4 text-blue-500" />
                <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                  Support Queue
                </CardTitle>
              </div>
              <Button variant="ghost" size="sm" asChild className="h-7 text-xs font-semibold px-2">
                <Link href="/tickets">View Queue <ChevronRight className="h-3 w-3 ml-0.5" /></Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-gray-100 dark:divide-border/60">
              {(tickets || []).filter(t => t.status !== 'Closed').slice(0, 5).map(t => (
                <div 
                  key={t.id} 
                  className="p-3 px-4 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 cursor-pointer flex items-center justify-between gap-3 transition-colors"
                  onClick={() => router.push(`/tickets/${t.id}`)}
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-xs text-foreground truncate hover:text-blue-600 transition-colors">{t.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <Badge variant="outline" className={`text-[10px] font-semibold px-1.5 py-0 border rounded-full ${statusStyles[t.status] || 'bg-gray-100'}`}>
                        {t.status}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">
                        {formatDistanceToNow(new Date(t.createdAt), { addSuffix: true })}
                      </span>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[10px] font-semibold border rounded-full px-2 py-0 shrink-0">
                    {t.priority}
                  </Badge>
                </div>
              ))}
              {(!tickets || tickets.filter(t => t.status !== 'Closed').length === 0) && (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  Support queue is completely clear.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Personnel Hub (Admin) or Recent Inflow */}
          {isAdmin ? (
            <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card">
              <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3 px-4 sm:px-5 flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                    Personnel Hub
                  </CardTitle>
                </div>
                <Badge variant="outline" className="text-[10px] font-bold rounded-full bg-emerald-50 text-[#2e5b3e]">
                  {staffList.length} Active
                </Badge>
              </CardHeader>
              <CardContent className="p-0 divide-y divide-gray-100 dark:divide-border/60 max-h-[290px] overflow-y-auto">
                {staffList.slice(0, 6).map(staff => (
                  <div 
                    key={staff.uid} 
                    className="p-2.5 px-4 flex items-center gap-3 hover:bg-muted/30 cursor-pointer transition-colors"
                    onClick={() => router.push(`/users/${staff.uid}/edit`)}
                  >
                    <Avatar className="h-7 w-7 border border-border">
                      <AvatarImage src={staff.photoURL || undefined} />
                      <AvatarFallback className="text-[9px] font-bold">{staff.displayName?.charAt(0)}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-xs text-foreground truncate">{staff.displayName || staff.email}</p>
                      <p className="text-[10px] text-muted-foreground capitalize truncate">{staff.jobTitle || staff.role}</p>
                    </div>
                    <Badge variant="outline" className={cn("text-[10px] font-semibold border rounded-full px-2 py-0", staff.dutyStatus === 'on-vacation' ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-emerald-50 text-emerald-700 border-emerald-200")}>
                      {staff.dutyStatus === 'on-vacation' ? 'Vacation' : 'On Duty'}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card">
              <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3 px-4 sm:px-5 flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-[#52ab76]" />
                  <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                    Recent Activity Inflow
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="p-0 divide-y divide-gray-100 dark:divide-border/60">
                {inflowStream.slice(0, 5).map((item, idx) => (
                  <div 
                    key={`${item.id}-${idx}`}
                    className="p-3 px-4 flex items-center gap-3 hover:bg-muted/30 cursor-pointer transition-colors"
                    onClick={() => router.push(item.url)}
                  >
                    <div className="shrink-0">{item.icon}</div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-xs text-foreground truncate">{item.title}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{item.client || item.type}</p>
                    </div>
                    <span className="text-[10px] text-muted-foreground shrink-0">
                      {formatDistanceToNow(new Date(item.date), { addSuffix: true })}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Row 3: Activity Feeds (Inflow Stream & State Transitions) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Global Inflow Stream */}
          <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card">
            <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3 px-4 sm:px-5 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#52ab76]" />
                <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                  Global Inflow Stream
                </CardTitle>
              </div>
              <Button variant="ghost" size="sm" asChild className="h-7 text-xs font-semibold px-2">
                <Link href="/reports">Full Audit <ChevronRight className="h-3 w-3 ml-0.5" /></Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-gray-100 dark:divide-border/60">
              {inflowStream.map((item, idx) => (
                <div 
                  key={`${item.id}-${idx}`} 
                  className="p-3 px-4 cursor-pointer flex items-center gap-3 hover:bg-emerald-50/20 dark:hover:bg-emerald-950/20 transition-colors"
                  onClick={() => router.push(item.url)}
                >
                  <div className="shrink-0 p-1.5 rounded-lg bg-gray-50 dark:bg-muted">{item.icon}</div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-xs text-foreground truncate">{item.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase">{item.type}</span>
                      {item.client && <span className="text-[10px] text-muted-foreground truncate">• {item.client}</span>}
                      {item.createdByName && <span className="text-[10px] text-[#2e5b3e] dark:text-emerald-400">by {item.createdByName}</span>}
                    </div>
                  </div>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {formatDistanceToNow(new Date(item.date), { addSuffix: true })}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* State Transitions */}
          <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card">
            <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3 px-4 sm:px-5 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 text-[#52ab76]" />
                <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                  State Transitions & Updates
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-gray-100 dark:divide-border/60">
              {statusChangeStream.map((item, idx) => (
                <div 
                  key={`${item.id}-status-${idx}`} 
                  className="p-3 px-4 cursor-pointer flex items-center gap-3 hover:bg-emerald-50/20 dark:hover:bg-emerald-950/20 transition-colors"
                  onClick={() => router.push(item.url)}
                >
                  <div className="shrink-0 p-1.5 rounded-lg bg-gray-50 dark:bg-muted">{item.icon}</div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-xs text-foreground truncate">{item.title}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[10px] text-muted-foreground">{item.type} transitioned to</span>
                      <Badge variant="outline" className={cn("text-[9px] font-semibold px-1.5 py-0 border rounded-full", statusStyles[item.status] || "bg-muted")}>
                        {item.status}
                      </Badge>
                      {item.updatedByName && <span className="text-[10px] text-[#2e5b3e] dark:text-emerald-400">by {item.updatedByName}</span>}
                    </div>
                  </div>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {formatDistanceToNow(new Date(item.date), { addSuffix: true })}
                  </span>
                </div>
              ))}
              {statusChangeStream.length === 0 && (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  No recent state updates detected.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // CLIENT PORTAL VIEW
  // -------------------------------------------------------------
  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5" suppressHydrationWarning>
      {/* Top Header Bar */}
      <div className="rounded-2xl bg-gradient-to-r from-[#173824] via-[#224d33] to-[#2e5b3e] text-white p-5 sm:p-6 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <HeroCompanyIdentity companyProfile={companyProfile} />
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-white/15 border border-white/25 text-emerald-50">
              {roleLabel}
            </span>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/15 border border-white/20 text-emerald-50">
              Client Hub
            </span>
            <Button asChild className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all">
              <Link href="/tickets/new">
                <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                Submit Support Request
              </Link>
            </Button>
          </div>
        </div>
        <div className="mt-3.5 pt-3 border-t border-white/15 text-xs text-emerald-100/90">
          Welcome back, {profile?.displayName || profile?.email}
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white dark:bg-card dark:border-border">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Managed Sites</p>
              <p className="text-xl font-bold text-gray-900 dark:text-foreground">{clientSites?.length || 0}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76] dark:bg-emerald-950/50">
              <Building className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white dark:bg-card dark:border-border">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active Projects</p>
              <p className="text-xl font-bold text-[#2e5b3e] dark:text-emerald-400">{activeProjectsList.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e] dark:bg-emerald-950/50">
              <FolderKanban className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-blue-200 transition-colors bg-white dark:bg-card dark:border-border">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Pending Tickets</p>
              <p className="text-xl font-bold text-blue-600 dark:text-blue-400">{openTicketsForClient.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50">
              <LifeBuoy className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-amber-200 transition-colors bg-white dark:bg-card dark:border-border">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Handovers Due</p>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{pendingHandoversForClient.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50">
              <BellRing className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Handover Verification Notice */}
      {pendingHandoversForClient.length > 0 && (
        <Card className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 shadow-xs">
          <CardHeader className="py-3 px-4 border-b border-amber-200/60 dark:border-amber-900/40">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
              <BellRing className="h-4 w-4" />
              <CardTitle className="text-xs sm:text-sm font-bold">Action Required: Project Handover Verification</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {pendingHandoversForClient.map(h => (
              <div key={h.id} className="flex items-center justify-between p-3.5 bg-white dark:bg-card border border-border/70 rounded-xl shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-emerald-50 text-[#52ab76]">
                    <FolderKanban className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-bold text-xs sm:text-sm text-foreground">{h.projectName}</p>
                    <p className="text-[11px] text-muted-foreground">Technical scope completed and verified by engineers.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" asChild className="rounded-lg text-xs font-semibold h-8">
                    <Link href={`/projects/${h.projectId}/certificate`}>View Report</Link>
                  </Button>
                  <Button 
                    size="sm" 
                    onClick={() => handleAcceptHandover(h.id)} 
                    className="rounded-lg text-xs font-bold h-8 bg-[#52ab76] hover:bg-[#439663] text-white"
                  >
                    Accept Handover
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Main Client Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left 2 Cols: Running Projects Pulse & Matrix */}
        <div className="lg:col-span-2 space-y-5">
          {/* Running Projects Pulse */}
          <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card">
            <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3 px-4 sm:px-5 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#52ab76]" />
                <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                  Active Projects Pulse
                </CardTitle>
              </div>
              <Badge variant="outline" className="text-[10px] font-bold rounded-full bg-emerald-50 text-[#2e5b3e]">
                Completion Telemetry
              </Badge>
            </CardHeader>
            <CardContent className="p-5">
              {clientChartData.length > 0 ? (
                <div className="h-[220px] w-full">
                  <ChartContainer config={clientChartConfig} className="h-full w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={clientChartData} layout="vertical" margin={{ left: 0, right: 35, top: 5, bottom: 5 }}>
                        <CartesianGrid horizontal={false} strokeDasharray="3 3" opacity={0.15} />
                        <XAxis type="number" hide domain={[0, 100]} />
                        <YAxis dataKey="name" type="category" width={120} axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 600, fill: 'currentColor' }} />
                        <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                        <Bar dataKey="progress" fill="#52ab76" radius={[0, 4, 4, 0]} barSize={22}>
                          {clientChartData.map((entry, idx) => (
                            <Cell key={`cell-client-prog-${entry.id || idx}`} fill="#52ab76" />
                          ))}
                          <LabelList dataKey="progress" position="right" formatter={(val: number) => `${val}%`} style={{ fontSize: '11px', fontWeight: 700, fill: '#2e5b3e' }} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground text-xs">
                  <Activity className="h-6 w-6 mb-2 text-[#52ab76]" />
                  <p>No running projects to display.</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Active Projects Cards */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-gray-900 dark:text-foreground flex items-center gap-1.5">
                <FolderKanban className="h-4 w-4 text-[#52ab76]" />
                Registered Projects Matrix
              </h2>
              <Button variant="ghost" size="sm" asChild className="text-xs font-semibold h-7">
                <Link href="/projects">View All <ArrowRight className="ml-1 h-3 w-3" /></Link>
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {activeProjectsList.slice(0, 4).map(project => (
                <Card 
                  key={project.id} 
                  className="rounded-xl border border-gray-100 dark:border-border shadow-2xs hover:border-emerald-200 cursor-pointer transition-all bg-white dark:bg-card"
                  onClick={() => router.push(`/projects/${project.id}`)}
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex justify-between items-start">
                      <CardTitle className="text-sm font-bold truncate hover:text-[#52ab76] transition-colors">{project.name}</CardTitle>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-1 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">{project.category || 'Technical'}</span>
                      <span className="font-extrabold text-[#2e5b3e]">{project.progress}%</span>
                    </div>
                    <Progress value={project.progress} className="h-1.5 [&>div]:bg-[#52ab76]" />
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Updated {formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}
                    </p>
                  </CardContent>
                </Card>
              ))}
              {activeProjectsList.length === 0 && (
                <div className="col-span-2 py-12 text-center border border-dashed rounded-xl bg-card text-xs text-muted-foreground">
                  <CheckCircle2 className="h-6 w-6 text-[#52ab76] mx-auto mb-2" />
                  Portfolio is stabilized. No pending project milestones.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Col: Support Desk Traffic */}
        <div className="space-y-5">
          <Card className="rounded-xl border border-gray-100 dark:border-border shadow-sm overflow-hidden bg-white dark:bg-card">
            <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3 px-4 sm:px-5 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <LifeBuoy className="h-4 w-4 text-blue-500" />
                <CardTitle className="text-xs sm:text-sm font-bold text-gray-900 dark:text-foreground">
                  Support Desk
                </CardTitle>
              </div>
              <Button variant="ghost" size="sm" asChild className="h-7 text-xs font-semibold px-2">
                <Link href="/tickets">History <ArrowRight className="ml-1 h-3 w-3" /></Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-gray-100 dark:divide-border/60">
              {openTicketsForClient.slice(0, 5).map(t => (
                <div 
                  key={t.id} 
                  className="p-3.5 px-4 hover:bg-muted/30 cursor-pointer flex items-center justify-between group transition-colors"
                  onClick={() => router.push(`/tickets/${t.id}`)}
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-xs truncate group-hover:text-blue-600 transition-colors">{t.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="outline" className={cn("text-[9px] font-semibold px-1.5 py-0 border rounded-full", statusStyles[t.status] || "bg-muted")}>
                        {t.status}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">
                        {formatDistanceToNow(new Date(t.createdAt), { addSuffix: true })}
                      </span>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[10px] font-semibold border rounded-full px-2 py-0 shrink-0">
                    {t.priority}
                  </Badge>
                </div>
              ))}
              {openTicketsForClient.length === 0 && (
                <div className="py-10 text-center text-xs text-muted-foreground px-6">
                  Queue clear. No pending support requests.
                </div>
              )}
            </CardContent>
            <div className="p-4 border-t border-gray-100 dark:border-border bg-gray-50/50 dark:bg-muted/20">
              <Button asChild className="w-full h-9 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg shadow-xs">
                <Link href="/tickets/new">
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Submit Support Request
                </Link>
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
