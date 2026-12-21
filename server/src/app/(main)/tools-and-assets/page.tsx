'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { collection } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { apiDeleteDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { isPrivilegedRole } from '@/lib/access-filter';
import { MonthlyAssetVerificationPanel } from '@/components/tools/monthly-asset-verification-panel';
import { ToolFormDialog } from '@/components/tools/tool-form-dialog';
import { UserKitDialog, type KitStaffTarget } from '@/components/tools/user-kit-dialog';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import type { GeneralTool, Project, ToolTransferLog, UserProfile } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  ArrowLeftRight,
  Building2,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  History,
  Loader2,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';

const STATUS_FILTERS = ['All', 'Available', 'In Use', 'Maintenance', 'Damaged'] as const;
const CONDITIONS = ['Good', 'Fair', 'Needs Repair', 'Damaged'] as const;

function getProjectMemberUids(project?: Project | null): string[] {
  if (!project) return [];
  const uids = new Set<string>();
  const addFrom = (arr: any) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (typeof item === 'string' && item) uids.add(item);
      else if (item?.uid) uids.add(item.uid);
      else if (item?.id) uids.add(item.id);
    }
  };
  addFrom((project as any).memberUids);
  addFrom((project as any).members);
  if (Array.isArray((project as any).projectSites)) {
    for (const site of (project as any).projectSites) {
      addFrom(site?.memberUids);
      addFrom(site?.members);
    }
  }
  return Array.from(uids);
}

function deriveStatus(tool: GeneralTool): string {
  if (tool.status && tool.status.trim()) return tool.status;
  if (tool.projectId || tool.assignedToUid) return 'In Use';
  return 'Available';
}

function getStatusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case 'available':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'in use':
      return 'border-blue-200 bg-blue-50 text-blue-700';
    case 'maintenance':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'damaged':
      return 'border-red-200 bg-red-50 text-red-700';
    default:
      return 'border-gray-200 bg-gray-50 text-gray-700';
  }
}

function getConditionBadgeClass(condition?: string | null): string {
  switch ((condition || 'Good').toLowerCase()) {
    case 'good':
      return 'border-emerald-200/80 bg-emerald-50/70 text-emerald-700';
    case 'fair':
      return 'border-sky-200 bg-sky-50 text-sky-700';
    case 'needs repair':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'damaged':
      return 'border-red-200 bg-red-50 text-red-700';
    default:
      return 'border-gray-200 bg-gray-50 text-gray-600';
  }
}

export default function ToolsAndAssetsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects: allProjects, isLoading: isProjectsLoading } = useProjects();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [selectedToolIds, setSelectedToolIds] = useState<string[]>([]);
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const [expandedStaff, setExpandedStaff] = useState<Record<string, boolean>>({});

  // Delete state
  const [toolToDelete, setToolToDelete] = useState<GeneralTool | null>(null);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  // Issue / Transfer Dialog state
  const [transferTool, setTransferTool] = useState<GeneralTool | null>(null);
  const [targetProjectId, setTargetProjectId] = useState<string>('none');
  const [targetStaffUid, setTargetStaffUid] = useState<string>('none');
  const [targetCondition, setTargetCondition] = useState<string>('Good');
  const [targetAssignedDate, setTargetAssignedDate] = useState<string>('');
  const [targetReturnDate, setTargetReturnDate] = useState<string>('');
  const [transferNote, setTransferNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Return to Store Dialog state
  const [returnTool, setReturnTool] = useState<GeneralTool | null>(null);
  const [returnCondition, setReturnCondition] = useState<string>('Good');
  const [returnNote, setReturnNote] = useState<string>('');

  // History Dialog state
  const [historyTool, setHistoryTool] = useState<GeneralTool | null>(null);

  // Add/Edit Tool & Staff Kit Sub-Window state
  const [toolDialogOpen, setToolDialogOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<GeneralTool | null>(null);
  const [kitStaffTarget, setKitStaffTarget] = useState<KitStaffTarget | null>(null);

  const toolsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'generalTools');
  }, [firestore]);
  const { data: rawTools, isLoading: isToolsLoading } = useCollection<GeneralTool>(toolsCollection);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers } = useCollection<UserProfile>(usersCollection);

  const canManage = useMemo(
    () => profile?.role === 'admin' || profile?.role === 'manager',
    [profile]
  );
  const isPrivileged = useMemo(() => isPrivilegedRole(profile?.role), [profile]);
  const currentUid = profile?.uid || (profile as any)?.id || '';

  // Active non-client staff list (fixes old bug where 'project staff' was excluded!)
  const activeStaff = useMemo(
    () =>
      (allUsers || [])
        .filter((u) => u.status !== 'disabled' && u.role !== 'client')
        .sort((a, b) => (a.displayName || a.email || '').localeCompare(b.displayName || b.email || '')),
    [allUsers]
  );

  // Projects assigned to current user (for Project Staff scoping)
  const myAssignedProjectIds = useMemo(() => {
    const ids = new Set<string>();
    if (!currentUid) return ids;
    for (const p of allProjects || []) {
      if (getProjectMemberUids(p).includes(currentUid)) {
        ids.add(p.id);
      }
    }
    return ids;
  }, [allProjects, currentUid]);

  // Projects available in Transfer modal
  const selectableProjects = useMemo(() => {
    const list = allProjects || [];
    if (isPrivileged) return list;
    return list.filter((p) => myAssignedProjectIds.has(p.id));
  }, [allProjects, isPrivileged, myAssignedProjectIds]);

  // Visible tools based on role (Admin/Manager/Office see all; Project Staff see own + assigned project tools)
  const visibleTools = useMemo(() => {
    if (!rawTools || !profile) return [];
    const normalized = rawTools.map((t) => ({
      ...t,
      status: deriveStatus(t),
      condition: t.condition || 'Good',
      quantity: Math.max(1, Number(t.quantity) || 1),
      history: Array.isArray(t.history) ? t.history : [],
    }));

    if (isPrivileged) return normalized;

    return normalized.filter(
      (t) =>
        t.assignedToUid === currentUid ||
        (t.projectId && myAssignedProjectIds.has(t.projectId))
    );
  }, [rawTools, profile, isPrivileged, currentUid, myAssignedProjectIds]);

  // Filtered tools by search & status
  const filteredTools = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return visibleTools.filter((t) => {
      if (statusFilter !== 'All' && (t.status || 'Available').toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        (t.assetType || '').toLowerCase().includes(q) ||
        (t.brand || '').toLowerCase().includes(q) ||
        (t.modelNumber || '').toLowerCase().includes(q) ||
        (t.serialNumber || '').toLowerCase().includes(q) ||
        (t.projectName || '').toLowerCase().includes(q) ||
        (t.assignedToName || '').toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q)
      );
    });
  }, [visibleTools, searchTerm, statusFilter]);

  // KPI metrics
  const kpis = useMemo(() => {
    const totalItems = visibleTools.length;
    const totalQty = visibleTools.reduce((sum, t) => sum + (Number(t.quantity) || 1), 0);
    const deployedToProjects = visibleTools.filter((t) => Boolean(t.projectId)).length;
    const inStaffCustody = visibleTools.filter((t) => Boolean(t.assignedToUid)).length;
    const availableInStore = visibleTools.filter(
      (t) => (t.status || 'Available').toLowerCase() === 'available' && !t.projectId && !t.assignedToUid
    ).length;
    return { totalItems, totalQty, deployedToProjects, inStaffCustody, availableInStore };
  }, [visibleTools]);

  // Group by Project
  const projectGroups = useMemo(() => {
    const map = new Map<
      string,
      { projectId: string; projectName: string; clientName: string; teamCount: number; tools: GeneralTool[] }
    >();
    const projById = new Map((allProjects || []).map((p) => [p.id, p]));

    for (const tool of filteredTools) {
      if (!tool.projectId) continue;
      const proj = projById.get(tool.projectId);
      const existing = map.get(tool.projectId);
      if (existing) {
        existing.tools.push(tool);
      } else {
        map.set(tool.projectId, {
          projectId: tool.projectId,
          projectName: proj?.name || tool.projectName || 'Assigned Project',
          clientName: proj?.clientName || '',
          teamCount: getProjectMemberUids(proj).length,
          tools: [tool],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.tools.length - a.tools.length || a.projectName.localeCompare(b.projectName));
  }, [filteredTools, allProjects]);

  // Group by Staff
  const staffGroups = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; role: string; projects: Set<string>; tools: GeneralTool[] }
    >();
    const userById = new Map(activeStaff.map((u) => [u.uid || (u as any).id, u]));

    for (const tool of filteredTools) {
      if (!tool.assignedToUid) continue;
      const u = userById.get(tool.assignedToUid);
      const existing = map.get(tool.assignedToUid);
      if (existing) {
        existing.tools.push(tool);
        if (tool.projectName) existing.projects.add(tool.projectName);
      } else {
        const projectsSet = new Set<string>();
        if (tool.projectName) projectsSet.add(tool.projectName);
        map.set(tool.assignedToUid, {
          uid: tool.assignedToUid,
          name: u?.displayName || tool.assignedToName || u?.email || 'Staff Member',
          role: u?.role || 'project staff',
          projects: projectsSet,
          tools: [tool],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [filteredTools, activeStaff]);

  // Check if current user can transfer/return a specific tool
  const canTransferOrReturn = (tool: GeneralTool): boolean => {
    if (canManage) return true;
    if (!currentUid) return false;
    if (tool.assignedToUid === currentUid) return true;
    if (tool.projectId && myAssignedProjectIds.has(tool.projectId)) return true;
    return false;
  };

  // Open Issue / Transfer modal
  const openTransferModal = (tool: GeneralTool) => {
    const today = new Date().toISOString().slice(0, 10);
    setTransferTool(tool);
    setTargetProjectId(tool.projectId || 'none');
    setTargetStaffUid(tool.assignedToUid || 'none');
    setTargetCondition(tool.condition || 'Good');
    setTargetAssignedDate(tool.assignedDate || today);
    setTargetReturnDate(tool.returnDate || '');
    setTransferNote('');
  };

  // Staff split for Transfer modal (Project Members first!)
  const { projectTeamStaff, otherActiveStaff } = useMemo(() => {
    const selectedProj = (allProjects || []).find((p) => p.id === targetProjectId);
    const memberUids = new Set(getProjectMemberUids(selectedProj));
    if (memberUids.size === 0) {
      return { projectTeamStaff: [], otherActiveStaff: activeStaff };
    }
    const team = activeStaff.filter((u) => memberUids.has(u.uid || (u as any).id));
    const others = activeStaff.filter((u) => !memberUids.has(u.uid || (u as any).id));
    return { projectTeamStaff: team, otherActiveStaff: others };
  }, [allProjects, targetProjectId, activeStaff]);

  const handleConfirmTransfer = async () => {
    if (!transferTool) return;
    if (targetProjectId === 'none' && targetStaffUid === 'none') {
      toast({
        variant: 'destructive',
        title: 'Select Project or Staff',
        description: 'Please select a Project and/or Staff member to issue or transfer this tool.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const selectedProj = (allProjects || []).find((p) => p.id === targetProjectId);
      const selectedStaff = activeStaff.find((u) => (u.uid || (u as any).id) === targetStaffUid);
      const wasAllocated = Boolean(transferTool.projectId || transferTool.assignedToUid);

      const newLog: ToolTransferLog = {
        id: `log-${Date.now()}`,
        action: wasAllocated ? 'Transferred' : 'Issued',
        date: new Date().toISOString(),
        byUid: currentUid,
        byName: profile?.displayName || profile?.email || 'User',
        fromProjectName: transferTool.projectName || null,
        toProjectName: selectedProj?.name || null,
        fromStaffName: transferTool.assignedToName || null,
        toStaffName: selectedStaff?.displayName || selectedStaff?.email || null,
        condition: targetCondition,
        note: transferNote.trim() || null,
      };

      const prevHistory = Array.isArray(transferTool.history) ? transferTool.history : [];

      await apiUpdateDoc(`generalTools/${transferTool.id}`, {
        projectId: selectedProj ? selectedProj.id : null,
        projectName: selectedProj ? selectedProj.name : null,
        assignedToUid: selectedStaff ? selectedStaff.uid || (selectedStaff as any).id : null,
        assignedToName: selectedStaff ? selectedStaff.displayName || selectedStaff.email : null,
        toolType: selectedProj ? 'project' : selectedStaff ? 'personal' : 'general',
        status:
          targetCondition === 'Damaged'
            ? 'Damaged'
            : targetCondition === 'Needs Repair'
              ? 'Maintenance'
              : 'In Use',
        condition: targetCondition,
        assignedDate: targetAssignedDate || new Date().toISOString().slice(0, 10),
        returnDate: targetReturnDate || null,
        history: [newLog, ...prevHistory].slice(0, 30),
      });

      toast({
        title: wasAllocated ? 'Tool Transferred' : 'Tool Issued',
        description: `"${transferTool.assetType}" assigned to ${[
          selectedProj?.name,
          selectedStaff?.displayName,
        ]
          .filter(Boolean)
          .join(' • ')}.`,
      });
      setTransferTool(null);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Transfer Failed',
        description: err?.message || 'Could not update tool allocation.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmReturn = async () => {
    if (!returnTool) return;
    setIsSubmitting(true);
    try {
      const nextStatus =
        returnCondition === 'Damaged'
          ? 'Damaged'
          : returnCondition === 'Needs Repair'
            ? 'Maintenance'
            : 'Available';

      const newLog: ToolTransferLog = {
        id: `log-${Date.now()}`,
        action: 'Returned',
        date: new Date().toISOString(),
        byUid: currentUid,
        byName: profile?.displayName || profile?.email || 'User',
        fromProjectName: returnTool.projectName || null,
        toProjectName: 'Main Store',
        fromStaffName: returnTool.assignedToName || null,
        toStaffName: null,
        condition: returnCondition,
        note: returnNote.trim() || null,
      };

      const prevHistory = Array.isArray(returnTool.history) ? returnTool.history : [];

      await apiUpdateDoc(`generalTools/${returnTool.id}`, {
        projectId: null,
        projectName: null,
        assignedToUid: null,
        assignedToName: null,
        toolType: 'general',
        status: nextStatus,
        condition: returnCondition,
        returnDate: new Date().toISOString().slice(0, 10),
        history: [newLog, ...prevHistory].slice(0, 30),
      });

      toast({
        title: 'Returned to Store',
        description: `"${returnTool.assetType}" marked as ${nextStatus} in store.`,
      });
      setReturnTool(null);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Return Failed',
        description: err?.message || 'Could not return tool to store.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!toolToDelete) return;
    try {
      await apiDeleteDoc(`generalTools/${toolToDelete.id}`);
      toast({ title: 'Item Deleted', description: `"${toolToDelete.assetType}" has been removed.` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
      setToolToDelete(null);
    }
  };

  const handleBatchDelete = async () => {
    if (!canManage || selectedToolIds.length === 0) return;
    try {
      await Promise.all(selectedToolIds.map((id) => apiDeleteDoc(`generalTools/${id}`)));
      toast({ title: `${selectedToolIds.length} item(s) deleted.` });
      setSelectedToolIds([]);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Batch Delete Failed', description: e.message });
    } finally {
      setShowBatchDeleteConfirm(false);
    }
  };

  const isLoading = isToolsLoading || isAuthLoading || isProjectsLoading;

  return (
    <div className="space-y-4 p-3 sm:p-5 max-w-[1400px] mx-auto pb-12">
      {/* Page Header */}
      <PageHeroBanner
        title="Tools & Assets"
        subtitle="Project equipment deployment, staff custody tracking, and instant Issue / Transfer / Return workflow."
        badge={`${kpis.totalItems} Assets`}
        icon={<Wrench className="h-5 w-5" />}
        actions={
          <>
            {canManage && selectedToolIds.length > 0 && (
              <Button
                variant="destructive"
                size="sm"
                className="h-9 rounded-xl text-xs font-bold gap-1.5"
                onClick={() => setShowBatchDeleteConfirm(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete ({selectedToolIds.length})
              </Button>
            )}
            {canManage && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingTool(null);
                  setToolDialogOpen(true);
                }}
                className="h-9 rounded-xl bg-white text-[#1d442d] hover:bg-emerald-50 text-xs font-bold gap-1.5 shadow-xs"
              >
                <Plus className="h-4 w-4" />
                Add Tools / Assets
              </Button>
            )}
          </>
        }
      />

      {/* Monthly Asset Verification Banner & Team Audit */}
      <MonthlyAssetVerificationPanel />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-gray-100 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Total Inventory</p>
              <p className="text-2xl font-extrabold text-gray-900 mt-1">{kpis.totalItems}</p>
              <p className="text-[11px] text-gray-500">{kpis.totalQty} total units</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#2e5b3e]">
              <Package className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-100 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">On Projects</p>
              <p className="text-2xl font-extrabold text-blue-700 mt-1">{kpis.deployedToProjects}</p>
              <p className="text-[11px] text-gray-500">Across {projectGroups.length} project(s)</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-700">
              <FolderKanban className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-100 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">In Staff Custody</p>
              <p className="text-2xl font-extrabold text-indigo-700 mt-1">{kpis.inStaffCustody}</p>
              <p className="text-[11px] text-gray-500">Held by {staffGroups.length} staff</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-100 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">In Store</p>
              <p className="text-2xl font-extrabold text-emerald-700 mt-1">{kpis.availableInStore}</p>
              <p className="text-[11px] text-gray-500">Ready to deploy</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700">
              <Building2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Card with Search, Status Chips & 3 Tabs */}
      <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
        <CardHeader className="p-4 border-b border-gray-100 bg-[#fafcfb] space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <Input
                placeholder="Search tool, brand, model, serial, project, or staff..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 h-9 text-xs rounded-lg bg-white border-gray-200"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-[11px] font-bold transition-all border',
                    statusFilter === st
                      ? 'bg-[#2e5b3e] text-white border-[#2e5b3e]'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-emerald-50 hover:text-[#2e5b3e]'
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          ) : (
            <Tabs defaultValue="staff" className="w-full">
              <div className="px-4 pt-3 border-b border-gray-100 bg-white">
                <TabsList className="bg-emerald-50/70 p-1 rounded-xl h-auto flex flex-wrap gap-1 w-full sm:w-auto">
                  <TabsTrigger
                    value="staff"
                    className="rounded-lg text-xs font-bold data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white gap-1.5 px-3.5 py-2"
                  >
                    <Users className="h-3.5 w-3.5" />
                    By Project Staff ({staffGroups.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="projects"
                    className="rounded-lg text-xs font-bold data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white gap-1.5 px-3.5 py-2"
                  >
                    <FolderKanban className="h-3.5 w-3.5" />
                    By Project ({projectGroups.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="inventory"
                    className="rounded-lg text-xs font-bold data-[state=active]:bg-[#2e5b3e] data-[state=active]:text-white gap-1.5 px-3.5 py-2"
                  >
                    <Package className="h-3.5 w-3.5" />
                    All Inventory &amp; Store ({filteredTools.length})
                  </TabsTrigger>
                </TabsList>
              </div>

              {/* TAB 1: BY PROJECT */}
              <TabsContent value="projects" className="m-0 p-4 space-y-3">
                {projectGroups.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-50 text-[#52ab76] flex items-center justify-center">
                      <FolderKanban className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-bold text-gray-900">No tools deployed to projects yet</p>
                    <p className="text-xs text-gray-500 max-w-md mx-auto">
                      Go to <strong>All Inventory &amp; Store</strong> and click <strong>Issue / Transfer</strong> on any tool to deploy it to a Project and its Project Staff.
                    </p>
                  </div>
                ) : (
                  projectGroups.map((group) => {
                    const isExpanded = Boolean(expandedProjects[group.projectId]);
                    const totalQty = group.tools.reduce((s, t) => s + (Number(t.quantity) || 1), 0);
                    return (
                      <div
                        key={group.projectId}
                        className="rounded-xl border border-emerald-100/90 overflow-hidden bg-white shadow-2xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedProjects((prev) => ({
                              ...prev,
                              [group.projectId]: !isExpanded,
                            }))
                          }
                          className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-[#edf6f0] hover:bg-[#e3f1e8] transition-colors text-left"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 text-[#2e5b3e] shrink-0" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-[#2e5b3e] shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-sm text-[#1e3f2a] truncate">
                                {group.projectName}
                              </p>
                              <p className="text-[11px] text-[#2e5b3e]/80 truncate">
                                {group.clientName || 'Project Site'} • {group.teamCount} assigned staff
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge className="bg-white text-[#2e5b3e] border border-emerald-200 text-[11px] font-bold hover:bg-white">
                              {group.tools.length} tool{group.tools.length !== 1 ? 's' : ''} ({totalQty} qty)
                            </Badge>
                          </div>
                        </button>

                        {isExpanded && (
                          <Table>
                            <TableHeader className="bg-gray-50/70">
                              <TableRow className="hover:bg-transparent">
                                <TableHead className="text-[11px] font-bold uppercase text-gray-600 h-8 pl-4">Tool / Equipment</TableHead>
                                <TableHead className="text-[11px] font-bold uppercase text-gray-600 h-8">Project Staff</TableHead>
                                <TableHead className="text-[11px] font-bold uppercase text-gray-600 h-8 hidden md:table-cell">Qty / Condition</TableHead>
                                <TableHead className="text-[11px] font-bold uppercase text-gray-600 h-8 hidden lg:table-cell">Issued / Return</TableHead>
                                <TableHead className="text-[11px] font-bold uppercase text-gray-600 h-8 text-right pr-4">Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {group.tools.map((tool) => (
                                <TableRow key={tool.id} className="hover:bg-[#f8fbf9]">
                                  <TableCell className="py-2.5 pl-4">
                                    <p className="font-bold text-xs sm:text-sm text-gray-900">{tool.assetType}</p>
                                    <p className="text-[11px] text-gray-500">
                                      {[tool.brand, tool.modelNumber, tool.serialNumber ? `SN: ${tool.serialNumber}` : '']
                                        .filter(Boolean)
                                        .join(' • ') || '—'}
                                    </p>
                                  </TableCell>
                                  <TableCell className="py-2.5">
                                    {tool.assignedToName ? (
                                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                                        <UserCheck className="h-3.5 w-3.5 text-[#52ab76]" />
                                        {tool.assignedToName}
                                      </span>
                                    ) : (
                                      <span className="text-xs text-gray-400">Site Pool</span>
                                    )}
                                  </TableCell>
                                  <TableCell className="py-2.5 hidden md:table-cell">
                                    <div className="flex items-center gap-1.5">
                                      <Badge variant="outline" className="text-[10px] font-bold bg-emerald-50 text-[#2e5b3e] border-emerald-200">
                                        {tool.quantity} Qty
                                      </Badge>
                                      <Badge variant="outline" className={cn('text-[10px] font-bold', getConditionBadgeClass(tool.condition))}>
                                        {tool.condition || 'Good'}
                                      </Badge>
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-2.5 hidden lg:table-cell text-xs text-gray-600">
                                    {tool.assignedDate || '—'}
                                    {tool.returnDate ? ` → ${tool.returnDate}` : ''}
                                  </TableCell>
                                  <TableCell className="py-2.5 pr-4 text-right">
                                    <div className="flex items-center justify-end gap-1">
                                      {canTransferOrReturn(tool) && (
                                        <>
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            className="h-7 px-2 text-[11px] font-semibold border-blue-200 text-blue-700 hover:bg-blue-50 gap-1"
                                            onClick={() => openTransferModal(tool)}
                                          >
                                            <ArrowLeftRight className="h-3 w-3" />
                                            Transfer
                                          </Button>
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            className="h-7 px-2 text-[11px] font-semibold border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 gap-1"
                                            onClick={() => {
                                              setReturnTool(tool);
                                              setReturnCondition(tool.condition || 'Good');
                                              setReturnNote('');
                                            }}
                                          >
                                            <RotateCcw className="h-3 w-3" />
                                            Return
                                          </Button>
                                        </>
                                      )}
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-7 w-7 text-gray-400 hover:text-gray-700"
                                        title="Movement History"
                                        onClick={() => setHistoryTool(tool)}
                                      >
                                        <History className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        )}
                      </div>
                    );
                  })
                )}
              </TabsContent>

              {/* TAB 2: BY PROJECT STAFF */}
              <TabsContent value="staff" className="m-0 p-4 space-y-3">
                {staffGroups.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                      <Users className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-bold text-gray-900">No tools currently issued to staff</p>
                    <p className="text-xs text-gray-500">Issue any tool to a staff member from All Inventory to track custody here.</p>
                  </div>
                ) : (
                  staffGroups.map((staff) => {
                    const isExpanded = Boolean(expandedStaff[staff.uid]);
                    const initial = staff.name.charAt(0).toUpperCase();
                    return (
                      <div key={staff.uid} className="rounded-xl border border-gray-200/80 overflow-hidden bg-white">
                        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#f7faf8] border-b border-gray-100">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedStaff((prev) => ({ ...prev, [staff.uid]: !isExpanded }))
                            }
                            className="flex items-center gap-3 text-left flex-1 min-w-0"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 text-gray-500 shrink-0" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-gray-500 shrink-0" />
                            )}
                            <Avatar className="h-8 w-8 bg-emerald-100 text-[#2e5b3e] font-bold text-xs shrink-0">
                              <AvatarFallback>{initial}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="font-bold text-sm text-gray-900 truncate">{staff.name}</p>
                              <p className="text-[11px] text-gray-500 truncate capitalize">
                                {staff.role}
                                {staff.projects.size > 0
                                  ? ` • Projects: ${Array.from(staff.projects).join(', ')}`
                                  : ' • General / Personal Custody'}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            <Badge variant="outline" className="text-[11px] font-bold bg-indigo-50 text-indigo-700 border-indigo-200">
                              {staff.tools.length} item{staff.tools.length !== 1 ? 's' : ''}
                            </Badge>
                            {canManage && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-[11px] font-semibold"
                                onClick={() =>
                                  setKitStaffTarget({
                                    uid: staff.uid,
                                    name: staff.name,
                                    role: staff.role,
                                  })
                                }
                              >
                                Manage Kit
                              </Button>
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <Table>
                            <TableHeader className="bg-gray-50/60">
                              <TableRow className="hover:bg-transparent">
                                <TableHead className="text-[11px] font-bold uppercase text-gray-600 h-8 pl-4">Tool / Asset</TableHead>
                                <TableHead className="text-[11px] font-bold uppercase text-gray-600 h-8">Project</TableHead>
                                <TableHead className="text-[11px] font-bold uppercase text-gray-600 h-8 hidden md:table-cell">Qty / Condition</TableHead>
                                <TableHead className="text-[11px] font-bold uppercase text-gray-600 h-8 text-right pr-4">Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {staff.tools.map((tool) => (
                                <TableRow key={tool.id} className="hover:bg-[#f8fbf9]">
                                  <TableCell className="py-2.5 pl-4">
                                    <p className="font-bold text-xs sm:text-sm text-gray-900">{tool.assetType}</p>
                                    <p className="text-[11px] text-gray-500">
                                      {[tool.brand, tool.modelNumber].filter(Boolean).join(' • ') || '—'}
                                    </p>
                                  </TableCell>
                                  <TableCell className="py-2.5">
                                    {tool.projectName ? (
                                      <Badge variant="outline" className="text-[10px] font-bold bg-blue-50 text-blue-700 border-blue-200">
                                        {tool.projectName}
                                      </Badge>
                                    ) : (
                                      <span className="text-xs text-gray-400">Personal Kit</span>
                                    )}
                                  </TableCell>
                                  <TableCell className="py-2.5 hidden md:table-cell">
                                    <div className="flex items-center gap-1.5">
                                      <Badge variant="outline" className="text-[10px] font-bold bg-emerald-50 text-[#2e5b3e] border-emerald-200">
                                        {tool.quantity} Qty
                                      </Badge>
                                      <Badge variant="outline" className={cn('text-[10px] font-bold', getConditionBadgeClass(tool.condition))}>
                                        {tool.condition || 'Good'}
                                      </Badge>
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-2.5 pr-4 text-right">
                                    <div className="flex items-center justify-end gap-1">
                                      {canTransferOrReturn(tool) && (
                                        <>
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            className="h-7 px-2 text-[11px] font-semibold border-blue-200 text-blue-700 hover:bg-blue-50 gap-1"
                                            onClick={() => openTransferModal(tool)}
                                          >
                                            <ArrowLeftRight className="h-3 w-3" />
                                            Transfer
                                          </Button>
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            className="h-7 px-2 text-[11px] font-semibold border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 gap-1"
                                            onClick={() => {
                                              setReturnTool(tool);
                                              setReturnCondition(tool.condition || 'Good');
                                              setReturnNote('');
                                            }}
                                          >
                                            <RotateCcw className="h-3 w-3" />
                                            Return
                                          </Button>
                                        </>
                                      )}
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-7 w-7 text-gray-400 hover:text-gray-700"
                                        title="Movement History"
                                        onClick={() => setHistoryTool(tool)}
                                      >
                                        <History className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        )}
                      </div>
                    );
                  })
                )}
              </TabsContent>

              {/* TAB 3: ALL INVENTORY & STORE */}
              <TabsContent value="inventory" className="m-0">
                <Table>
                  <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
                    <TableRow className="hover:bg-transparent">
                      {canManage && (
                        <TableHead className="w-[40px] pl-4">
                          <Checkbox
                            checked={
                              filteredTools.length > 0 &&
                              filteredTools.every((t) => selectedToolIds.includes(t.id))
                            }
                            onCheckedChange={(checked) => {
                              const ids = filteredTools.map((t) => t.id);
                              setSelectedToolIds(checked ? ids : []);
                            }}
                            className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                          />
                        </TableHead>
                      )}
                      <TableHead className="py-2.5 pl-4 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
                        Tool / Asset
                      </TableHead>
                      <TableHead className="py-2.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider hidden md:table-cell">
                        Project
                      </TableHead>
                      <TableHead className="py-2.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider hidden lg:table-cell">
                        Staff Custodian
                      </TableHead>
                      <TableHead className="py-2.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
                        Status / Qty
                      </TableHead>
                      <TableHead className="py-2.5 pr-4 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider text-right">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTools.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={canManage ? 6 : 5} className="text-center py-12 text-xs text-gray-500">
                          No tools or assets match your filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredTools.map((tool) => {
                        const isAssigned = Boolean(tool.projectId || tool.assignedToUid);
                        const status = tool.status || (isAssigned ? 'In Use' : 'Available');
                        return (
                          <TableRow key={tool.id} className="hover:bg-[#f8fbf9] border-b border-gray-100/80">
                            {canManage && (
                              <TableCell className="py-3 pl-4">
                                <Checkbox
                                  checked={selectedToolIds.includes(tool.id)}
                                  onCheckedChange={(checked) =>
                                    setSelectedToolIds((prev) =>
                                      checked ? [...prev, tool.id] : prev.filter((id) => id !== tool.id)
                                    )
                                  }
                                  className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                                />
                              </TableCell>
                            )}
                            <TableCell className="py-3 pl-4">
                              <p className="font-bold text-xs sm:text-sm text-gray-900">{tool.assetType}</p>
                              <p className="text-[11px] text-gray-500">
                                {[tool.brand, tool.modelNumber, tool.serialNumber ? `SN: ${tool.serialNumber}` : '']
                                  .filter(Boolean)
                                  .join(' • ') || '—'}
                              </p>
                            </TableCell>
                            <TableCell className="py-3 hidden md:table-cell">
                              {tool.projectName ? (
                                <Badge variant="outline" className="text-[10px] font-bold bg-blue-50 text-blue-700 border-blue-200">
                                  {tool.projectName}
                                </Badge>
                              ) : (
                                <span className="text-xs text-gray-400">Main Store</span>
                              )}
                            </TableCell>
                            <TableCell className="py-3 hidden lg:table-cell text-xs font-medium text-gray-700">
                              {tool.assignedToName || <span className="text-gray-400">Unassigned</span>}
                            </TableCell>
                            <TableCell className="py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="outline" className={cn('text-[10px] font-bold', getStatusBadgeClass(status))}>
                                  {status}
                                </Badge>
                                <Badge variant="outline" className="text-[10px] font-bold bg-gray-50 text-gray-700 border-gray-200">
                                  {tool.quantity} Qty
                                </Badge>
                              </div>
                            </TableCell>
                            <TableCell className="py-3 pr-4 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {(canManage || canTransferOrReturn(tool)) && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2 text-[11px] font-semibold border-blue-200 text-blue-700 hover:bg-blue-50 gap-1"
                                    onClick={() => openTransferModal(tool)}
                                  >
                                    <ArrowLeftRight className="h-3 w-3" />
                                    {isAssigned ? 'Transfer' : 'Issue'}
                                  </Button>
                                )}
                                {isAssigned && canTransferOrReturn(tool) && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2 text-[11px] font-semibold border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 gap-1"
                                    onClick={() => {
                                      setReturnTool(tool);
                                      setReturnCondition(tool.condition || 'Good');
                                      setReturnNote('');
                                    }}
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    Return
                                  </Button>
                                )}
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-gray-400 hover:text-gray-700"
                                  title="Movement History"
                                  onClick={() => setHistoryTool(tool)}
                                >
                                  <History className="h-3.5 w-3.5" />
                                </Button>
                                {canManage && (
                                  <>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-gray-400 hover:text-[#52ab76]"
                                      title="Edit"
                                      onClick={() => {
                                        setEditingTool(tool);
                                        setToolDialogOpen(true);
                                      }}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-gray-400 hover:text-red-600"
                                      title="Delete"
                                      onClick={() => setToolToDelete(tool)}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </TabsContent>
            </Tabs>
          )}
        </CardContent>
      </Card>

      {/* Issue / Transfer Dialog */}
      <Dialog open={Boolean(transferTool)} onOpenChange={(open) => !open && setTransferTool(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#2e5b3e]">
              <ArrowLeftRight className="h-5 w-5" />
              {transferTool?.projectId || transferTool?.assignedToUid
                ? 'Transfer Tool / Equipment'
                : 'Issue Tool to Project / Staff'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {transferTool?.assetType}{' '}
              {transferTool?.brand ? `(${transferTool.brand})` : ''} — Qty {transferTool?.quantity || 1}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Project</Label>
              <Select value={targetProjectId} onValueChange={setTargetProjectId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select Project..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" className="text-xs">
                    No Project (Personal Staff Custody Only)
                  </SelectItem>
                  {selectableProjects.map((proj) => (
                    <SelectItem key={proj.id} value={proj.id} className="text-xs">
                      {proj.name} {proj.clientName ? `— ${proj.clientName}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Project Staff Custodian
                {projectTeamStaff.length > 0 && (
                  <span className="ml-1.5 text-[10px] font-bold text-[#52ab76]">
                    ({projectTeamStaff.length} assigned to this project)
                  </span>
                )}
              </Label>
              <Select value={targetStaffUid} onValueChange={setTargetStaffUid}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select Staff Member..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" className="text-xs">
                    Site Pool (No Specific Staff)
                  </SelectItem>
                  {projectTeamStaff.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="text-[10px] uppercase text-[#2e5b3e]">
                        Project Team Members
                      </SelectLabel>
                      {projectTeamStaff.map((u) => {
                        const uid = u.uid || (u as any).id;
                        return (
                          <SelectItem key={uid} value={uid} className="text-xs font-medium">
                            {u.displayName || u.email} ({u.role})
                          </SelectItem>
                        );
                      })}
                    </SelectGroup>
                  )}
                  {otherActiveStaff.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="text-[10px] uppercase text-gray-500">
                        {projectTeamStaff.length > 0 ? 'Other Active Staff' : 'Active Staff'}
                      </SelectLabel>
                      {otherActiveStaff.map((u) => {
                        const uid = u.uid || (u as any).id;
                        return (
                          <SelectItem key={uid} value={uid} className="text-xs">
                            {u.displayName || u.email} ({u.role})
                          </SelectItem>
                        );
                      })}
                    </SelectGroup>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Condition</Label>
                <Select value={targetCondition} onValueChange={setTargetCondition}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONDITIONS.map((c) => (
                      <SelectItem key={c} value={c} className="text-xs">
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Issue Date</Label>
                <Input
                  type="date"
                  value={targetAssignedDate}
                  onChange={(e) => setTargetAssignedDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Expected Return</Label>
                <Input
                  type="date"
                  value={targetReturnDate}
                  onChange={(e) => setTargetReturnDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Handover / Transfer Note (Optional)</Label>
              <Textarea
                rows={2}
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="e.g. Sent to site for camera mounting, includes charger & carry case..."
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setTransferTool(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-[#2e5b3e] hover:bg-[#234730]"
              disabled={isSubmitting}
              onClick={handleConfirmTransfer}
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
              Confirm {transferTool?.projectId || transferTool?.assignedToUid ? 'Transfer' : 'Issue'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Return to Store Dialog */}
      <Dialog open={Boolean(returnTool)} onOpenChange={(open) => !open && setReturnTool(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#2e5b3e]">
              <RotateCcw className="h-5 w-5" />
              Return Tool to Main Store
            </DialogTitle>
            <DialogDescription className="text-xs">
              Returning <strong>{returnTool?.assetType}</strong>
              {returnTool?.projectName ? ` from ${returnTool.projectName}` : ''}
              {returnTool?.assignedToName ? ` (${returnTool.assignedToName})` : ''}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Return Condition</Label>
              <Select value={returnCondition} onValueChange={setReturnCondition}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONDITIONS.map((c) => (
                    <SelectItem key={c} value={c} className="text-xs">
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Return Remarks (Optional)</Label>
              <Textarea
                rows={2}
                value={returnNote}
                onChange={(e) => setReturnNote(e.target.value)}
                placeholder="Any damage, missing accessories, or maintenance needed..."
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setReturnTool(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-[#2e5b3e] hover:bg-[#234730]"
              disabled={isSubmitting}
              onClick={handleConfirmReturn}
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
              Confirm Return to Store
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History Dialog */}
      <Dialog open={Boolean(historyTool)} onOpenChange={(open) => !open && setHistoryTool(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#2e5b3e]">
              <History className="h-5 w-5" />
              Movement History — {historyTool?.assetType}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Complete log of Issues, Transfers, and Returns for this item.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-80 overflow-y-auto space-y-2.5 py-2">
            {!historyTool?.history || historyTool.history.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-6">
                No movement history recorded yet. Issue, transfer, or return this tool to start tracking.
              </p>
            ) : (
              historyTool.history.map((log) => (
                <div key={log.id} className="rounded-lg border border-gray-100 bg-gray-50/70 p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="text-[10px] font-bold bg-white text-[#2e5b3e] border-emerald-200">
                      {log.action}
                    </Badge>
                    <span className="text-[11px] text-gray-500">
                      {new Date(log.date).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-gray-800">
                    {log.fromProjectName || log.fromStaffName ? (
                      <>
                        From <strong>{[log.fromProjectName, log.fromStaffName].filter(Boolean).join(' • ')}</strong> →{' '}
                      </>
                    ) : null}
                    To <strong>{[log.toProjectName, log.toStaffName].filter(Boolean).join(' • ') || 'Store'}</strong>
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Logged by {log.byName}
                    {log.condition ? ` • Condition: ${log.condition}` : ''}
                  </p>
                  {log.note && <p className="text-xs text-gray-600 italic">"{log.note}"</p>}
                </div>
              ))
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setHistoryTool(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Single Delete Confirm */}
      <AlertDialog open={Boolean(toolToDelete)} onOpenChange={(open) => !open && setToolToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Tool / Asset?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove <strong>{toolToDelete?.assetType}</strong> from inventory.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Add / Edit Tool Sub-Window */}
      <ToolFormDialog
        open={toolDialogOpen}
        onOpenChange={(open) => {
          setToolDialogOpen(open);
          if (!open) setEditingTool(null);
        }}
        editingTool={editingTool}
        allProjects={allProjects || []}
        allUsers={allUsers || []}
        currentUser={profile}
      />

      {/* Staff Kit Sub-Window */}
      <UserKitDialog
        open={Boolean(kitStaffTarget)}
        onOpenChange={(open) => {
          if (!open) setKitStaffTarget(null);
        }}
        staff={kitStaffTarget}
        allTools={rawTools || []}
        allProjects={allProjects || []}
      />

      {/* Batch Delete Confirm */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selectedToolIds.length} Selected Items?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. All selected tools and assets will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="bg-red-600 hover:bg-red-700">
              Delete All Selected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
