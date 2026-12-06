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
import { DashboardCheckInCard } from '@/components/dashboard/dashboard-checkin-card';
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
  const isSystemManager = isAdmin || isManager || isOfficeStaff || profile?.role === 'hr' || profile?.role === 'project staff' || profile?.role === 'sales' || profile?.role === 'supervisor' || profile?.role === 'storekeeper';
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
  // UNIFIED EXECUTIVE COMMAND DASHBOARD (PERMISSION-DRIVEN FOR ALL ROLES)
  // -------------------------------------------------------------
  if (profile) {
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
        allProjects={projects || []}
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


  return null;
}