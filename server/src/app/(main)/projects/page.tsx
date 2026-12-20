'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';

import { useState, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { 
  PlusCircle, 
  Search, 
  Columns, 
  ArrowUp, 
  ArrowDown, 
  ArrowUpDown,
  FolderKanban, 
  CheckCircle2, 
  FileCheck,
  Plus,
  Users,
  Building2,
  ListTodo,
  Sparkles,
  Clock,
  ChevronRight,
  Crown
} from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth, useCollection, useFirestore, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { usePermissionMatrix } from '@/hooks/use-permission-matrix';
import { CreateProjectDialog } from '@/components/projects/create-project-dialog';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { collection, doc } from 'firebase/firestore';
import type { ProjectHandover, UserProfile, Project, Schedule } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from '@/lib/utils';

function getSafeWorkScopes(wsData: any): any[] {
  if (!wsData) return [];
  if (Array.isArray(wsData)) return wsData;
  if (typeof wsData === 'string') {
    try {
      const parsed = JSON.parse(wsData);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export default function ProjectsPage() {
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const firestore = useFirestore();
  const router = useRouter();

  type SortableKey =
    | 'name'
    | 'projectLead'
    | 'members'
    | 'category'
    | 'clientName'
    | 'createdAt'
    | 'startDate'
    | 'workScopes'
    | 'tasks'
    | 'progress';
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    projectLead: true,
    members: true,
    category: true,
    client: true,
    createdAt: true,
    startDate: true,
    workScopes: false,
    tasks: true,
  });

  useEffect(() => {
    if (profile?.dashboardSettings?.projectColumns) {
      setColumnVisibility((prev) => ({
        ...prev,
        ...(profile.dashboardSettings?.projectColumns || {}),
      }));
    }
  }, [profile]);

  const handleColumnVisibilityChange = (key: keyof typeof columnVisibility, value: boolean) => {
    if (!profile || !firestore) return;

    const newVisibility = {
        ...columnVisibility,
        [key]: value,
    };
    setColumnVisibility(newVisibility);

    const userDocRef = doc(firestore, 'users', profile.uid);
    updateDocumentNonBlocking(userDocRef, {
        'dashboardSettings.projectColumns': newVisibility,
    });
  };

  const handoversCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'handovers');
  }, [firestore]);
  const { data: allHandovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversCollection);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isAllUsersLoading } = useCollection<UserProfile>(usersCollection);

  const schedulesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'schedules');
  }, [firestore]);
  const { data: allSchedules } = useCollection<Schedule>(schedulesCollection);

  const scheduledTodayProjectIds = useMemo(() => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const scheduledProjIds = new Set<string>();
    const scheduledSiteIds = new Set<string>();

    (allSchedules || []).forEach((s: any) => {
      if (String(s?.date || '').slice(0, 10) !== todayStr) return;
      let assignments = s?.assignments;
      if (typeof assignments === 'string') {
        try { assignments = JSON.parse(assignments); } catch { assignments = null; }
      }
      if (!assignments || typeof assignments !== 'object') return;

      if (assignments.projects && typeof assignments.projects === 'object') {
        Object.entries(assignments.projects).forEach(([projId, uids]) => {
          if (Array.isArray(uids) && uids.length > 0) scheduledProjIds.add(String(projId));
        });
      }
      if (assignments.projectSites && typeof assignments.projectSites === 'object') {
        Object.entries(assignments.projectSites).forEach(([siteId, uids]) => {
          if (Array.isArray(uids) && uids.length > 0) scheduledSiteIds.add(String(siteId));
        });
      }
    });

    if (scheduledSiteIds.size > 0) {
      projects.forEach((p: any) => {
        const sites = Array.isArray(p?.projectSites) ? p.projectSites : [];
        if (sites.some((site: any) => scheduledSiteIds.has(String(site?.id || '')))) {
          scheduledProjIds.add(String(p.id));
        }
      });
    }

    return scheduledProjIds;
  }, [allSchedules, projects]);

  const isAdmin = profile?.role === 'admin';
  const isManager = profile?.role === 'manager';
  const isOfficeStaff = profile?.role === 'office-staff';
  const isSystemManager = isAdmin || isManager || isOfficeStaff;
  const { hasAccess } = usePermissionMatrix();
  const canCreateProject = hasAccess('projects_create');
  
  const isClient = useMemo(() => profile?.role === 'client', [profile]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) {
      return <ArrowUpDown className="ml-1 h-3 w-3 opacity-45 shrink-0" />;
    }
    return sortConfig.direction === 'ascending'
      ? <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e] shrink-0" />
      : <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e] shrink-0" />;
  };

  const getProjectLeadName = (project: Project): string => {
    const membersList = Array.isArray(project.members) ? project.members : [];
    const leadMember = membersList.find((m) => String(m?.role || '').toLowerCase() === 'lead');
    if (!leadMember) return '';
    const userProfile = allUsers?.find(
      (u) => u.uid === leadMember.uid || (u as any)?.id === leadMember.uid || u.email === leadMember.email
    );
    return leadMember.displayName || userProfile?.displayName || leadMember.email || '';
  };

  const getTechMembersLabel = (project: Project): string => {
    const membersList = Array.isArray(project.members) ? project.members : [];
    const techMembers = membersList.filter((m) => {
      const userProfile = allUsers?.find(
        (u) => u.uid === m?.uid || (u as any)?.id === m?.uid || u?.email === m?.email
      );
      const roleLower = (userProfile?.role || '').toLowerCase();
      const nameLower = (m?.displayName || userProfile?.displayName || '').toLowerCase();
      const emailLower = (m?.email || userProfile?.email || '').toLowerCase();
      if (
        roleLower === 'admin' ||
        roleLower === 'administrator' ||
        nameLower.includes('admin') ||
        emailLower.includes('admin')
      ) {
        return false;
      }
      return roleLower !== 'client';
    });
    return techMembers.map((m) => m?.displayName || m?.email).filter(Boolean).join(', ');
  };

  const getProjectMetrics = (project: Project) => {
    let completionPercentage = 0;
    let totalTasksCount = 0;
    let totalScopesCount = 0;

    if (!project.allowMultipleSites) {
      const workScopes = getSafeWorkScopes(project.workScopes);
      const allTasks = workScopes.flatMap((ws) => (ws && Array.isArray(ws.tasks) ? ws.tasks : []));
      totalTasksCount = allTasks.length;
      totalScopesCount = workScopes.length;

      if (allTasks.length > 0) {
        const totalQty = allTasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
        const doneQty = allTasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0);
        if (totalQty > 0) {
          completionPercentage = Math.min(100, (doneQty / totalQty) * 100);
        } else {
          const doneCount = allTasks.filter((t) => t?.status === 'Done').length;
          completionPercentage = Math.min(100, (doneCount / allTasks.length) * 100);
        }
      }
    } else {
      const sites = project.projectSites || [];
      if (sites.length > 0) {
        let totalProjectTasks = 0;
        let totalProjectScopes = 0;
        const siteProgresses = sites.map((s) => {
          const siteScopes = getSafeWorkScopes(s?.workScopes);
          totalProjectScopes += siteScopes.length;
          const tasks = siteScopes.flatMap((ws) => (ws && Array.isArray(ws.tasks) ? ws.tasks : []));
          totalProjectTasks += tasks.length;
          const totalQty = tasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
          const doneQty = tasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0);
          if (totalQty > 0) return Math.min(100, (doneQty / totalQty) * 100);
          return tasks.length > 0 && tasks.every((t) => t?.status === 'Done') ? 100 : 0;
        });
        totalTasksCount = totalProjectTasks;
        totalScopesCount = totalProjectScopes;
        completionPercentage = siteProgresses.reduce((acc, val) => acc + val, 0) / sites.length;
      }
    }

    return { completionPercentage, totalTasksCount, totalScopesCount };
  };

  const filteredProjects = useMemo(() => {
    if (!searchTerm) return projects;
    const lowercasedFilter = searchTerm.toLowerCase();
    return projects.filter(project => 
        (project.name && project.name.toLowerCase().includes(lowercasedFilter)) ||
        (project.clientName && project.clientName.toLowerCase().includes(lowercasedFilter)) ||
        (project.category && project.category.toLowerCase().includes(lowercasedFilter)) ||
        getProjectLeadName(project).toLowerCase().includes(lowercasedFilter)
    );
  }, [projects, searchTerm, allUsers]);

  const sortedProjects = useMemo(() => {
    const sortableItems = [...filteredProjects];
    if (sortConfig !== null) {
      const dir = sortConfig.direction === 'ascending' ? 1 : -1;
      sortableItems.sort((a, b) => {
        let cmp = 0;
        switch (sortConfig.key) {
          case 'projectLead': {
            const aLead = getProjectLeadName(a);
            const bLead = getProjectLeadName(b);
            if (aLead && !bLead) return -1;
            if (!aLead && bLead) return 1;
            cmp = aLead.localeCompare(bLead, undefined, { sensitivity: 'base' });
            break;
          }
          case 'members': {
            const aTeam = getTechMembersLabel(a);
            const bTeam = getTechMembersLabel(b);
            if (aTeam && !bTeam) return -1;
            if (!aTeam && bTeam) return 1;
            cmp = aTeam.localeCompare(bTeam, undefined, { sensitivity: 'base' });
            break;
          }
          case 'workScopes': {
            cmp = getProjectMetrics(a).totalScopesCount - getProjectMetrics(b).totalScopesCount;
            break;
          }
          case 'tasks': {
            cmp = getProjectMetrics(a).totalTasksCount - getProjectMetrics(b).totalTasksCount;
            break;
          }
          case 'progress': {
            cmp = getProjectMetrics(a).completionPercentage - getProjectMetrics(b).completionPercentage;
            break;
          }
          case 'createdAt':
          case 'startDate': {
            const aTs = a[sortConfig.key] ? new Date(String(a[sortConfig.key])).getTime() : 0;
            const bTs = b[sortConfig.key] ? new Date(String(b[sortConfig.key])).getTime() : 0;
            cmp = (Number.isNaN(aTs) ? 0 : aTs) - (Number.isNaN(bTs) ? 0 : bTs);
            break;
          }
          default: {
            const aVal = String((a as any)[sortConfig.key] || '');
            const bVal = String((b as any)[sortConfig.key] || '');
            cmp = aVal.localeCompare(bVal, undefined, { numeric: true, sensitivity: 'base' });
          }
        }
        return cmp * dir;
      });
    }
    return sortableItems;
  }, [filteredProjects, sortConfig, allUsers]);

  const { activeProjects, accomplishedProjects, handoverProjects } = useMemo(() => {
    const active: Project[] = [];
    const accomplished: Project[] = [];
    const handover: Project[] = [];

    sortedProjects.forEach(project => {
      let isAccomplishedByProgress = false;
      
      if (!project.allowMultipleSites) {
        const workScopes = getSafeWorkScopes(project.workScopes);
        const allTasks = workScopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
        if (allTasks.length > 0) {
            const totalQty = allTasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
            const doneQty = allTasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0);
            if (totalQty > 0) {
                if ((doneQty / totalQty) * 100 >= 100) isAccomplishedByProgress = true;
            } else {
                if (allTasks.every(t => t?.status === 'Done')) isAccomplishedByProgress = true;
            }
        }
      } else {
        const sites = project.projectSites || [];
        if (sites.length > 0) {
            const siteProgresses = sites.map(s => {
                const siteScopes = getSafeWorkScopes(s?.workScopes);
                const tasks = siteScopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
                const totalQty = tasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
                const doneQty = tasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0);
                if (totalQty > 0) return (doneQty / totalQty) * 100;
                return tasks.length > 0 && tasks.every(t => t?.status === 'Done') ? 100 : 0;
            });
            const avgProgress = siteProgresses.reduce((acc, val) => acc + val, 0) / siteProgresses.length;
            if (avgProgress >= 100) isAccomplishedByProgress = true;
        }
      }
      
      const handoverActive = allHandovers?.some(h => h.projectId === project.id && (h.status === 'pending' || h.status === 'accepted' || h.status === 'acknowledged'));

      if (handoverActive) {
        handover.push(project);
      } else if (isAccomplishedByProgress) {
        accomplished.push(project);
      } else {
        active.push(project);
      }
    });

    return { activeProjects: active, accomplishedProjects: accomplished, handoverProjects: handover };
  }, [sortedProjects, allHandovers]);

  const isLoading = isProjectsLoading || isAuthLoading || isHandoversLoading || isAllUsersLoading;

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-44 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const renderProjectTable = (projectList: Project[]) => {
    let colSpan = 2;
    if (isSystemManager && columnVisibility.projectLead) colSpan++;
    if (isSystemManager && columnVisibility.members) colSpan++;
    if (columnVisibility.category) colSpan++;
    if (isSystemManager && columnVisibility.client) colSpan++;
    if (isSystemManager && columnVisibility.createdAt) colSpan++;
    if (isSystemManager && columnVisibility.startDate) colSpan++;
    if (isSystemManager && columnVisibility.workScopes) colSpan++;
    if (isSystemManager && columnVisibility.tasks) colSpan++;

    return (
    <div className="overflow-x-auto">
      <Table>
          <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
              <TableRow className="hover:bg-transparent border-none">
              <TableHead className="py-2.5 pl-5 h-9">
                  <Button variant="ghost" size="sm" onClick={() => requestSort('name')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2 whitespace-nowrap">
                      Project Name
                      {getSortIndicator('name')}
                  </Button>
              </TableHead>

              {isSystemManager && columnVisibility.projectLead && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button variant="ghost" size="sm" onClick={() => requestSort('projectLead')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2 whitespace-nowrap">
                    Project Lead
                    {getSortIndicator('projectLead')}
                  </Button>
                </TableHead>
              )}

              {isSystemManager && columnVisibility.members && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button variant="ghost" size="sm" onClick={() => requestSort('members')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2 whitespace-nowrap">
                    Technical Team
                    {getSortIndicator('members')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.category && (
                  <TableHead className="py-2.5 hidden md:table-cell h-9">
                      <Button variant="ghost" size="sm" onClick={() => requestSort('category')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2 whitespace-nowrap">
                          Category
                          {getSortIndicator('category')}
                      </Button>
                  </TableHead>
              )}

              {isSystemManager && columnVisibility.client && (
                  <TableHead className="py-2.5 h-9">
                      <Button variant="ghost" size="sm" onClick={() => requestSort('clientName')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2 whitespace-nowrap">
                          Client
                          {getSortIndicator('clientName')}
                      </Button>
                  </TableHead>
              )}

              {isSystemManager && columnVisibility.createdAt && (
                  <TableHead className="py-2.5 hidden md:table-cell h-9">
                      <Button variant="ghost" size="sm" onClick={() => requestSort('createdAt')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2 whitespace-nowrap">
                          Created At
                          {getSortIndicator('createdAt')}
                      </Button>
                  </TableHead>
              )}

              {isSystemManager && columnVisibility.startDate && (
                  <TableHead className="py-2.5 hidden md:table-cell h-9">
                      <Button variant="ghost" size="sm" onClick={() => requestSort('startDate')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2 whitespace-nowrap">
                          Start Date
                          {getSortIndicator('startDate')}
                      </Button>
                  </TableHead>
              )}

              {isSystemManager && columnVisibility.workScopes && (
                <TableHead className="py-2.5 hidden lg:table-cell h-9">
                  <Button variant="ghost" size="sm" onClick={() => requestSort('workScopes')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2 whitespace-nowrap">
                    Work Scopes
                    {getSortIndicator('workScopes')}
                  </Button>
                </TableHead>
              )}

              {isSystemManager && columnVisibility.tasks && (
                <TableHead className="py-2.5 hidden lg:table-cell h-9">
                  <Button variant="ghost" size="sm" onClick={() => requestSort('tasks')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2 whitespace-nowrap">
                    Tasks
                    {getSortIndicator('tasks')}
                  </Button>
                </TableHead>
              )}

              <TableHead className="py-2.5 pr-5 text-right h-9">
                <Button variant="ghost" size="sm" onClick={() => requestSort('progress')} className="-mr-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2 whitespace-nowrap ml-auto">
                  Overall Progress
                  {getSortIndicator('progress')}
                </Button>
              </TableHead>
              </TableRow>
          </TableHeader>

          <TableBody>
              {projectList.length > 0 ? projectList.map(project => {
                  const membersList = Array.isArray(project.members) ? project.members : [];
                  const techMembers = membersList.filter(m => {
                    const userProfile = allUsers?.find(u => u.uid === m?.uid || (u as any)?.id === m?.uid || u?.email === m?.email);
                    const roleLower = (userProfile?.role || '').toLowerCase();
                    const nameLower = (m?.displayName || userProfile?.displayName || '').toLowerCase();
                    const emailLower = (m?.email || userProfile?.email || '').toLowerCase();
                    if (roleLower === 'admin' || roleLower === 'administrator' || nameLower.includes('admin') || emailLower.includes('admin')) {
                      return false;
                    }
                    return roleLower !== 'client';
                  });
                  
                  let completionPercentage = 0;
                  let totalTasksCount = 0;
                  let totalScopesCount = 0;

                  if (!project.allowMultipleSites) {
                      const workScopes = getSafeWorkScopes(project.workScopes);
                      const allTasks = workScopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
                      totalTasksCount = allTasks.length;
                      totalScopesCount = workScopes.length;

                      if (allTasks.length > 0) {
                          const totalQty = allTasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
                          const doneQty = allTasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0);

                          if (totalQty > 0) {
                              completionPercentage = Math.min(100, (doneQty / totalQty) * 100);
                          } else {
                              const doneCount = allTasks.filter(t => t?.status === 'Done').length;
                              completionPercentage = Math.min(100, (doneCount / allTasks.length) * 100);
                          }
                      }
                  } else {
                      const sites = project.projectSites || [];
                      if (sites.length > 0) {
                          let totalProjectTasks = 0;
                          let totalProjectScopes = 0;
                          const siteProgresses = sites.map(s => {
                              const siteScopes = getSafeWorkScopes(s?.workScopes);
                              totalProjectScopes += siteScopes.length;
                              const tasks = siteScopes.flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
                              totalProjectTasks += tasks.length;
                              const totalQty = tasks.reduce((acc, t) => acc + (t?.quantity || 0), 0);
                              const doneQty = tasks.reduce((acc, t) => acc + (t?.quantityDone || 0), 0);
                              if (totalQty > 0) return (doneQty / totalQty) * 100;
                              return tasks.length > 0 && tasks.every(t => t?.status === 'Done') ? 100 : 0;
                          });
                          totalTasksCount = totalProjectTasks;
                          totalScopesCount = totalProjectScopes;
                          completionPercentage = Math.min(100, siteProgresses.reduce((acc, val) => acc + val, 0) / siteProgresses.length);
                      }
                  }

                  const initialLetter = project.name ? project.name.charAt(0).toUpperCase() : 'P';
                  const isScheduledToday =
                    scheduledTodayProjectIds.has(String(project.id)) ||
                    Boolean((project as any).isScheduledToday);

                  return (
                      <TableRow 
                          key={project.id}
                          onClick={() => router.push(`/projects/${project.id}`)}
                          className="cursor-pointer hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80 group"
                      >
                          <TableCell className="py-3 pl-5">
                              <div className="flex items-center gap-2.5">
                                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                                  {initialLetter}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors">
                                      {project.name}
                                    </span>
                                    {isScheduledToday && (
                                      <span
                                        title="Scheduled on today's roster"
                                        className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0"
                                      >
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                        Progress
                                      </span>
                                    )}
                                  </div>
                                  {project.category && (
                                    <span className="text-[10px] text-gray-400 md:hidden block">
                                      {project.category}
                                    </span>
                                  )}
                                </div>
                              </div>
                          </TableCell>

                          {isSystemManager && columnVisibility.projectLead && (() => {
                            const leadName = getProjectLeadName(project);
                            return (
                              <TableCell className="py-3 hidden md:table-cell text-xs">
                                {leadName ? (
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#1d442d] bg-[#edf6f0] border border-emerald-200/70 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                                    <Crown className="h-3 w-3 text-amber-500 shrink-0" />
                                    <span className="truncate max-w-[140px]">{leadName}</span>
                                  </span>
                                ) : (
                                  <span className="italic text-gray-400 text-xs">Unassigned</span>
                                )}
                              </TableCell>
                            );
                          })()}

                          {isSystemManager && columnVisibility.members && (
                            <TableCell className="py-3 text-xs text-gray-700 max-w-xs truncate hidden md:table-cell font-medium">
                              {techMembers.length > 0 ? (
                                <div className="flex items-center gap-1.5">
                                  <Users className="h-3.5 w-3.5 text-[#52ab76] shrink-0" />
                                  <span className="truncate">{techMembers.map(m => m?.displayName || m?.email).join(', ')}</span>
                                </div>
                              ) : (
                                <span className="italic text-gray-400 text-xs">Unassigned</span>
                              )}
                            </TableCell>
                          )}

                          {columnVisibility.category && (
                            <TableCell className="py-3 hidden md:table-cell">
                              <Badge variant="outline" className="text-[10px] font-semibold bg-emerald-50/80 text-emerald-800 border border-emerald-200/60 px-2.5 py-0.5 rounded-full">
                                {project.category || 'General'}
                              </Badge>
                            </TableCell>
                          )}

                          {isSystemManager && columnVisibility.client && (
                            <TableCell className="py-3 text-xs font-semibold text-gray-800">
                              {project.clientName ? (
                                <div className="flex items-center gap-1.5">
                                  <Building2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                                  <span>{project.clientName}</span>
                                </div>
                              ) : (
                                <span className="text-gray-400">—</span>
                              )}
                            </TableCell>
                          )}

                          {isSystemManager && columnVisibility.createdAt && (
                            <TableCell className="py-3 hidden md:table-cell text-xs text-gray-500 font-medium">
                              {project.createdAt ? format(new Date(project.createdAt), 'MMM dd, yyyy') : 'N/A'}
                            </TableCell>
                          )}

                          {isSystemManager && columnVisibility.startDate && (
                            <TableCell className="py-3 hidden md:table-cell text-xs text-gray-500 font-medium">
                              {project.startDate ? format(new Date(project.startDate), 'MMM dd, yyyy') : 'N/A'}
                            </TableCell>
                          )}

                          {isSystemManager && columnVisibility.workScopes && (
                            <TableCell className="py-3 text-xs text-gray-600 font-medium hidden lg:table-cell">
                              {totalScopesCount > 0 ? `${totalScopesCount} scopes` : 'No scopes'}
                            </TableCell>
                          )}

                          {isSystemManager && columnVisibility.tasks && (
                            <TableCell
                              className={cn(
                                "py-3 hidden lg:table-cell text-xs font-bold whitespace-nowrap",
                                totalTasksCount === 0 ? "text-red-600" : "text-gray-900"
                              )}
                            >
                              {totalTasksCount} tasks
                            </TableCell>
                          )}

                          <TableCell className="py-3 pr-5 text-right">
                            <div className="flex items-center justify-end gap-2.5">
                              <Progress value={completionPercentage} className="h-2 w-20 sm:w-24 bg-gray-100 [&>div]:bg-[#52ab76] rounded-full" />
                              <span className="text-[11px] font-extrabold text-[#2e5b3e] bg-[#edf6f0] px-2 py-0.5 rounded-md min-w-[36px] text-center">
                                {completionPercentage.toFixed(0)}%
                              </span>
                            </div>
                          </TableCell>
                      </TableRow>
                  );
              }) : (
                <TableRow>
                  <TableCell colSpan={colSpan} className="text-center py-10">
                    <div className="flex flex-col items-center justify-center space-y-2.5">
                      <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                        <FolderKanban className="h-5 w-5" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-gray-900">No projects found</p>
                        <p className="text-xs text-gray-500">
                          {searchTerm ? 'No projects match your search criteria.' : 'Get started by creating your first technical project.'}
                        </p>
                      </div>
                      {canCreateProject && !searchTerm && (
                        <Button
                          size="sm"
                          onClick={() => setShowCreateDialog(true)}
                          className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white"
                        >
                          <Plus className="mr-1 h-3.5 w-3.5" /> Create Project
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )}
          </TableBody>
      </Table>
    </div>
  )};

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <PageHeroBanner
        title="Projects Matrix"
        subtitle={
          isClient
            ? 'Real-time overview of your registered projects and milestones.'
            : 'Manage, schedule, and track technical project delivery.'
        }
        badge={`${projects.length} Total`}
        icon={<FolderKanban className="h-5 w-5" />}
        actions={
          canCreateProject ? (
            <Button
              onClick={() => setShowCreateDialog(true)}
              className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Create Project
            </Button>
          ) : undefined
        }
      />

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active Projects</p>
              <p className="text-xl font-bold text-gray-900">{activeProjects.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
              <FolderKanban className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Accomplished</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{accomplishedProjects.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-cyan-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">{isClient ? 'Delivered' : 'In Handover'}</p>
              <p className="text-xl font-bold text-cyan-700">{handoverProjects.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-cyan-50 text-cyan-600">
              <FileCheck className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Scopes</p>
              <p className="text-xl font-bold text-indigo-700">
                {projects.reduce((acc, p) => acc + getSafeWorkScopes(p.workScopes).length, 0)}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <ListTodo className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Table Card */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs defaultValue="active">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto">
                <TabsTrigger value="active" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <FolderKanban className="h-3.5 w-3.5" />
                  Active
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">{activeProjects.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="accomplished" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Accomplished
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">{accomplishedProjects.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="handover" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <FileCheck className="h-3.5 w-3.5" />
                  {isClient ? 'Delivered' : 'Handover'}
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">{handoverProjects.length}</Badge>
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    placeholder="Search by project, client, category..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                  />
                </div>

                {isSystemManager && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className="h-9 rounded-lg text-xs gap-1.5 border-gray-200 font-medium shrink-0">
                        <Columns className="h-3.5 w-3.5" /> Columns
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="rounded-xl">
                      <DropdownMenuLabel className="text-xs font-bold">Toggle columns</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {Object.keys(columnVisibility).map((key) => (
                        <DropdownMenuCheckboxItem
                          key={key}
                          className="capitalize text-xs rounded-lg"
                          checked={columnVisibility[key as keyof typeof columnVisibility]}
                          onCheckedChange={(value) =>
                            handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)
                          }
                        >
                          {key.replace(/([A-Z])/g, ' $1')}
                        </DropdownMenuCheckboxItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="active" className="m-0">
              {renderProjectTable(activeProjects)}
            </TabsContent>

            <TabsContent value="accomplished" className="m-0">
              {renderProjectTable(accomplishedProjects)}
            </TabsContent>

            <TabsContent value="handover" className="m-0">
              {renderProjectTable(handoverProjects)}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      <CreateProjectDialog open={showCreateDialog} onOpenChange={setShowCreateDialog} />
    </div>
  );
}
