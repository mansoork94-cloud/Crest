'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';

import { isAssignedToRecord } from '@/lib/access-filter';
import { apiFetch } from '@/lib/api-client';

import { useState, useMemo, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { 
  Plus, 
  Trash2, 
  Search, 
  Columns, 
  ArrowUp, 
  ArrowDown, 
  Clock, 
  CheckCircle2, 
  Wrench, 
  XCircle, 
  Building2, 
  FolderKanban, 
  Users, 
  Activity, 
  AlertCircle, 
  Tag,
  BellRing,
  Loader2,
  RotateCcw
} from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Troubleshooting } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, differenceInMinutes } from 'date-fns';
import { useRouter } from "next/navigation";
import { Checkbox } from '@/components/ui/checkbox';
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
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const statusBadgeStyles: Record<string, string> = {
  'Pending': 'bg-rose-50 text-rose-800 border-rose-200/80',
  'In Progress': 'bg-amber-50 text-amber-800 border-amber-200/80',
  'Resolved': 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  'Cancelled': 'bg-gray-100 text-gray-700 border-gray-200/80',
  'Deleted': 'bg-rose-50 text-rose-700 border-rose-200/80',
};

export default function TroubleshootingPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedTroubleshootingIds, setSelectedTroubleshootingIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [remindingTarget, setRemindingTarget] = useState<string | null>(null);

  const handleSendReminder = async (troubleshootingId?: string) => {
    const key = troubleshootingId || 'ALL';
    setRemindingTarget(key);
    try {
      const res = await apiFetch('/api/troubleshooting/remind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(troubleshootingId ? { troubleshootingId } : {}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to send reminder.');
      }
      toast({
        title: troubleshootingId ? 'Reminder Sent' : 'Unresolved Reminders Sent',
        description:
          json?.notifiedUsers > 0
            ? `Notified ${json.notifiedUsers} assigned user(s) for ${json.unresolvedCount} unresolved entry(s).`
            : json?.message || 'No assigned users found to notify.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Reminder Failed',
        description: err?.message || 'Could not send reminder.',
      });
    } finally {
      setRemindingTarget(null);
    }
  };
  const [searchTerm, setSearchTerm] = useState('');

  type SortableKey = keyof Troubleshooting;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    client: true,
    project: true,
    members: false,
    time: true,
    duration: true,
    supportType: true,
    status: true,
    createdAt: true,
  });

  useEffect(() => {
    if (profile?.dashboardSettings?.troubleshootingColumns) {
      setColumnVisibility(profile.dashboardSettings.troubleshootingColumns);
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
      'dashboardSettings.troubleshootingColumns': newVisibility,
    });
  };

  const troubleshootingsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'troubleshooting');
  }, [firestore]);

  const { data: allTroubleshootings, isLoading: isTroubleshootingsLoading } = useCollection<Troubleshooting>(troubleshootingsCollection);

  const canManageGlobal = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin';
  }, [profile]);
  
  const canCreateTroubleshooting = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager'].includes(profile.role);
  }, [profile]);
  
  const visibleTroubleshootings = useMemo(() => {
    if (!allTroubleshootings || !profile) return [];
    return allTroubleshootings.filter(troubleshooting => isAssignedToRecord(troubleshooting, profile));
  }, [allTroubleshootings, profile]);

  const filteredTroubleshootings = useMemo(() => {
    if (!visibleTroubleshootings) return [];
    if (!searchTerm) return visibleTroubleshootings;

    const lower = searchTerm.toLowerCase();

    return visibleTroubleshootings.filter(troubleshooting => {
      const title = troubleshooting.title?.toLowerCase() || '';
      const clientName = troubleshooting.clientName?.toLowerCase() || '';
      const projectName = troubleshooting.projectName?.toLowerCase() || '';
      const members = troubleshooting.members?.map(m => m.displayName?.toLowerCase() || '').join(' ') || '';
      const supportType = troubleshooting.supportType?.toLowerCase() || '';
      const status = troubleshooting.status?.toLowerCase() || '';
      
      return title.includes(lower) ||
             clientName.includes(lower) ||
             projectName.includes(lower) ||
             supportType.includes(lower) ||
             status.includes(lower) ||
             members.includes(lower);
    });
  }, [visibleTroubleshootings, searchTerm]);

  const sortedTroubleshootings = useMemo(() => {
    let items = [...filteredTroubleshootings];
    if (sortConfig !== null) {
      items.sort((a, b) => {
        const aValue = a[sortConfig.key] || '';
        const bValue = b[sortConfig.key] || '';
        if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      });
    }
    return items;
  }, [filteredTroubleshootings, sortConfig]);

  const { activeTroubleshootings, pendingTroubleshootings, inProgressTroubleshootings, resolvedTroubleshootings, cancelledTroubleshootings, deletedTroubleshootings, nonDeletedTroubleshootings } = useMemo(() => {
    const active: Troubleshooting[] = [];
    const pending: Troubleshooting[] = [];
    const inProgress: Troubleshooting[] = [];
    const resolved: Troubleshooting[] = [];
    const cancelled: Troubleshooting[] = [];
    const deleted: Troubleshooting[] = [];
    const nonDeleted: Troubleshooting[] = [];

    sortedTroubleshootings.forEach(item => {
      if (item.status === 'Deleted') {
        deleted.push(item);
        return;
      }
      nonDeleted.push(item);
      if (item.status === 'Resolved') {
        resolved.push(item);
      } else if (item.status === 'Cancelled') {
        cancelled.push(item);
      } else if (item.status === 'In Progress') {
        inProgress.push(item);
        active.push(item);
      } else { // 'Pending'
        pending.push(item);
        active.push(item);
      }
    });

    return { 
      activeTroubleshootings: active, 
      pendingTroubleshootings: pending,
      inProgressTroubleshootings: inProgress,
      resolvedTroubleshootings: resolved, 
      cancelledTroubleshootings: cancelled,
      deletedTroubleshootings: deleted,
      nonDeletedTroubleshootings: nonDeleted,
    };
  }, [sortedTroubleshootings]);

  const isLoading = isTroubleshootingsLoading || isAuthLoading;

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending' 
      ? <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" /> 
      : <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />;
  };

  const handleBatchDelete = async () => {
    if (!firestore || selectedTroubleshootingIds.length === 0 || !canManageGlobal) return;

    const batch = writeBatch(firestore);
    selectedTroubleshootingIds.forEach(troubleshootingId => {
      const troubleshootingDocRef = doc(firestore, 'troubleshooting', troubleshootingId);
      batch.delete(troubleshootingDocRef);
    });

    try {
      await batch.commit();
      toast({
        title: 'Batch Delete Successful',
        description: `${selectedTroubleshootingIds.length} troubleshooting session(s) have been deleted.`
      });
      setSelectedTroubleshootingIds([]);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Batch Delete Failed',
        description: error.message,
      });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAll = (sessions: Troubleshooting[]) => (checked: boolean | 'indeterminate') => {
    const sessionIds = sessions.map(s => s.id);
    if (checked === true) {
      setSelectedTroubleshootingIds(prev => [...new Set([...prev, ...sessionIds])]);
    } else {
      setSelectedTroubleshootingIds(prev => prev.filter(id => !sessionIds.includes(id)));
    }
  };

  const handleSelect = (troubleshootingId: string, checked: boolean) => {
    setSelectedTroubleshootingIds(prev =>
      checked ? [...prev, troubleshootingId] : prev.filter(id => id !== troubleshootingId)
    );
  };

  const formatDateTime = (val: string | undefined) => {
    if (!val) return 'N/A';
    try {
      return format(new Date(val), 'MMM dd, p');
    } catch (e) {
      return val;
    }
  };

  const calculateDuration = (timeIn?: string, timeOut?: string) => {
    if (!timeIn || !timeOut) return 'N/A';
    try {
      const start = new Date(timeIn);
      const end = new Date(timeOut);
      const diff = differenceInMinutes(end, start);
      if (diff < 0) return 'N/A';
      
      const hours = Math.floor(diff / 60);
      const mins = diff % 60;
      return `${hours}h ${mins}m`;
    } catch (e) {
      return 'N/A';
    }
  };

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

  const renderTroubleshootingTable = (sessions: Troubleshooting[]) => {
    const allSelected = sessions.length > 0 && sessions.every(s => selectedTroubleshootingIds.includes(s.id));
    const isIndeterminate = sessions.some(s => selectedTroubleshootingIds.includes(s.id)) && !allSelected;

    let colSpan = 2; // Title + Status
    if (canManageGlobal) colSpan++;
    if (columnVisibility.client) colSpan++;
    if (columnVisibility.project) colSpan++;
    if (canManageGlobal && columnVisibility.members) colSpan++;
    if (columnVisibility.time) colSpan++;
    if (columnVisibility.duration) colSpan++;
    if (columnVisibility.supportType) colSpan++;
    if (columnVisibility.createdAt) colSpan++;

    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              {canManageGlobal && (
                <TableHead className="w-[45px] py-2.5 pl-4 h-9">
                  <Checkbox
                    checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAll(sessions)}
                    aria-label="Select all troubleshooting sessions in this tab"
                    className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                  />
                </TableHead>
              )}
              <TableHead className="py-2.5 pl-4 h-9">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => requestSort('title')} 
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Session Subject
                  {getSortIndicator('title')}
                </Button>
              </TableHead>

              {columnVisibility.client && (
                <TableHead className="py-2.5 hidden sm:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('clientName')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Client
                    {getSortIndicator('clientName')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.project && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('projectName')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Project
                    {getSortIndicator('projectName')}
                  </Button>
                </TableHead>
              )}

              {canManageGlobal && columnVisibility.members && (
                <TableHead className="py-2.5 hidden lg:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                  Team Members
                </TableHead>
              )}

              <TableHead className="py-2.5 hidden md:table-cell h-9">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => requestSort('date')} 
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Scheduled Date
                  {getSortIndicator('date')}
                </Button>
              </TableHead>

              {columnVisibility.time && (
                <TableHead className="py-2.5 hidden xl:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                  Time In / Out
                </TableHead>
              )}

              {columnVisibility.duration && (
                <TableHead className="py-2.5 hidden sm:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('timeIn')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Duration
                    {getSortIndicator('timeIn')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.supportType && (
                <TableHead className="py-2.5 hidden md:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                  Support Type
                </TableHead>
              )}

              {columnVisibility.createdAt && (
                <TableHead className="py-2.5 hidden lg:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => requestSort('createdAt')} 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Created At
                    {getSortIndicator('createdAt')}
                  </Button>
                </TableHead>
              )}

              <TableHead className="py-2.5 pr-5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider text-right h-9">
                Status
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {sessions && sessions.length > 0 ? (
              sessions.map(troubleshooting => {
                const currentUserTroubleshootingRole = (troubleshooting.members || []).find(m => m.uid === profile?.uid)?.role;
                const isAssignedAssistant = troubleshooting.assistanceUids?.includes(profile?.uid || '');
                const canAccessTroubleshooting = canManageGlobal || currentUserTroubleshootingRole === 'owner' || currentUserTroubleshootingRole === 'editor' || isAssignedAssistant;
                const isSelected = selectedTroubleshootingIds.includes(troubleshooting.id);
                const initial = troubleshooting.title ? troubleshooting.title.charAt(0).toUpperCase() : 'W';

                return (
                  <TableRow 
                    key={troubleshooting.id} 
                    data-state={isSelected ? "selected" : undefined}
                    onClick={() => canAccessTroubleshooting && router.push(`/troubleshooting/${troubleshooting.id}/edit`)}
                    className={`border-b border-gray-100/80 group transition-colors ${canAccessTroubleshooting ? 'cursor-pointer hover:bg-[#f8fbf9]' : ''}`}
                  >
                    {canManageGlobal && (
                      <TableCell className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(checked) => handleSelect(troubleshooting.id, !!checked)}
                          aria-label={`Select session for ${troubleshooting.title}`}
                          className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                        />
                      </TableCell>
                    )}

                    <TableCell className="py-3 pl-4">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                          {initial}
                        </div>
                        <div>
                          <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors block">
                            {troubleshooting.title}
                          </span>
                          <span className="text-[10px] text-gray-400 sm:hidden block truncate max-w-[180px]">
                            {troubleshooting.clientName || 'N/A'}
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    {columnVisibility.client && (
                      <TableCell className="py-3 hidden sm:table-cell text-xs font-semibold text-gray-800">
                        {troubleshooting.clientName ? (
                          <div className="flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                            <span className="truncate max-w-[160px]">{troubleshooting.clientName}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                    )}

                    {columnVisibility.project && (
                      <TableCell className="py-3 hidden md:table-cell text-xs text-gray-700 font-medium">
                        {troubleshooting.projectName ? (
                          <div className="flex items-center gap-1.5">
                            <FolderKanban className="h-3.5 w-3.5 text-[#52ab76] shrink-0" />
                            <span className="truncate max-w-[160px]">{troubleshooting.projectName}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                    )}

                    {canManageGlobal && columnVisibility.members && (
                      <TableCell className="py-3 hidden lg:table-cell">
                        <div className="flex items-center -space-x-2">
                          {(troubleshooting.members || []).slice(0, 3).map(member => (
                            <Avatar key={member.uid} className="h-7 w-7 border-2 border-white shadow-2xs">
                              <AvatarFallback className="text-[10px] bg-emerald-100 text-[#2e5b3e] font-bold">
                                {member.displayName?.charAt(0) || '?'}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                          {troubleshooting.members && troubleshooting.members.length > 3 && (
                            <Avatar className="h-7 w-7 border-2 border-white shadow-2xs">
                              <AvatarFallback className="text-[10px] bg-gray-100 text-gray-600 font-bold">
                                +{troubleshooting.members.length - 3}
                              </AvatarFallback>
                            </Avatar>
                          )}
                        </div>
                      </TableCell>
                    )}

                    <TableCell className="py-3 hidden md:table-cell text-xs text-gray-600 font-medium">
                      {troubleshooting.date ? format(new Date(troubleshooting.date), 'MMM dd, yyyy') : 'N/A'}
                    </TableCell>

                    {columnVisibility.time && (
                      <TableCell className="py-3 hidden xl:table-cell text-xs text-gray-500 font-medium">
                        {formatDateTime(troubleshooting.timeIn)}
                        {troubleshooting.timeOut ? ` - ${formatDateTime(troubleshooting.timeOut)}` : ''}
                      </TableCell>
                    )}

                    {columnVisibility.duration && (
                      <TableCell className="py-3 hidden sm:table-cell">
                        <Badge variant="outline" className="font-mono text-[10px] bg-gray-50 text-gray-700 border-gray-200 px-2 py-0.5 rounded-md">
                          {calculateDuration(troubleshooting.timeIn, troubleshooting.timeOut)}
                        </Badge>
                      </TableCell>
                    )}

                    {columnVisibility.supportType && (
                      <TableCell className="py-3 hidden md:table-cell text-xs font-semibold text-gray-700">
                        {troubleshooting.supportType || 'N/A'}
                      </TableCell>
                    )}

                    {columnVisibility.createdAt && (
                      <TableCell className="py-3 hidden lg:table-cell text-xs text-gray-500 font-medium">
                        {troubleshooting.createdAt ? format(new Date(troubleshooting.createdAt), 'MMM dd, yyyy') : 'N/A'}
                      </TableCell>
                    )}

                    <TableCell className="py-3 pr-5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Badge variant="outline" className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${statusBadgeStyles[troubleshooting.status] || 'bg-gray-100 text-gray-800'}`}>
                          {troubleshooting.status === 'Resolved' && <CheckCircle2 className="h-3 w-3" />}
                          {troubleshooting.status === 'In Progress' && <Clock className="h-3 w-3" />}
                          {troubleshooting.status === 'Pending' && <AlertCircle className="h-3 w-3" />}
                          {troubleshooting.status === 'Cancelled' && <XCircle className="h-3 w-3" />}
                          {troubleshooting.status === 'Deleted' && <Trash2 className="h-3 w-3" />}
                          {troubleshooting.status}
                        </Badge>
                        {troubleshooting.status === 'Deleted' && canManageGlobal && firestore && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateDocumentNonBlocking(doc(firestore, 'troubleshooting', troubleshooting.id), { status: 'Pending' });
                              toast({ title: 'Session Restored', description: `"${troubleshooting.title}" moved back to Pending.` });
                            }}
                            className="h-7 px-2 text-[11px] font-semibold rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 gap-1"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restore
                          </Button>
                        )}
                        {canManageGlobal &&
                          !['resolved', 'completed', 'cancelled', 'closed', 'deleted'].includes(
                            String(troubleshooting.status || '').toLowerCase()
                          ) && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={remindingTarget !== null}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSendReminder(troubleshooting.id);
                              }}
                              title="Send reminder to assigned user(s)"
                              className="h-7 px-2 rounded-lg text-[10px] font-bold border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100 gap-1"
                            >
                              {remindingTarget === troubleshooting.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <BellRing className="h-3 w-3" />
                              )}
                              Remind
                            </Button>
                          )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-center py-10">
                  <div className="flex flex-col items-center justify-center space-y-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                      <Wrench className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-gray-900">No troubleshooting sessions found</p>
                      <p className="text-xs text-gray-500">
                        {searchTerm ? 'No sessions match your search criteria.' : 'No troubleshooting sessions have been logged.'}
                      </p>
                    </div>
                    {canCreateTroubleshooting && !searchTerm && (
                      <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                        <Link href="/troubleshooting/new">
                          <Plus className="mr-1 h-3.5 w-3.5" /> Create Session
                        </Link>
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    );
  };

  const numSelected = selectedTroubleshootingIds.length;

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <PageHeroBanner
        title="Troubleshooting Matrix"
        subtitle="Monitor, manage, and resolve technical troubleshooting sessions across clients and sites."
        badge={`${visibleTroubleshootings.length} Total`}
        icon={<Wrench className="h-5 w-5" />}
        actions={
          <>
            {canManageGlobal && activeTroubleshootings.length > 0 && (
              <Button
                type="button"
                disabled={remindingTarget !== null}
                onClick={() => handleSendReminder()}
                className="rounded-xl px-3.5 h-9 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-amber-950 gap-1.5 shadow-xs"
              >
                {remindingTarget === 'ALL' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BellRing className="h-3.5 w-3.5" />
                )}
                Remind Unresolved ({activeTroubleshootings.length})
              </Button>
            )}
            {canCreateTroubleshooting && (
              <Button asChild className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all">
                <Link href="/troubleshooting/new">
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Create Session
                </Link>
              </Button>
            )}
          </>
        }
      />

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active Sessions</p>
              <p className="text-xl font-bold text-gray-900">{activeTroubleshootings.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <Wrench className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">In Progress</p>
              <p className="text-xl font-bold text-amber-700">{inProgressTroubleshootings.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <Activity className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Resolved</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{resolvedTroubleshootings.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Cancelled</p>
              <p className="text-xl font-bold text-indigo-700">{cancelledTroubleshootings.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <XCircle className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Batch Actions Bar (Admin) */}
      {canManageGlobal && numSelected > 0 && (
        <div className="flex items-center justify-between bg-emerald-50/80 border border-emerald-200/80 px-4 py-2.5 rounded-xl shadow-2xs">
          <div className="flex items-center gap-2">
            <Badge className="bg-[#52ab76] text-white font-bold rounded-md px-2 py-0.5 text-xs">
              {numSelected} Selected
            </Badge>
            <span className="text-xs font-semibold text-[#2e5b3e]">
              session{numSelected > 1 ? 's' : ''} selected for batch management
            </span>
          </div>
          <Button 
            variant="destructive" 
            size="sm" 
            onClick={() => setShowBatchDeleteConfirm(true)}
            className="h-8 text-xs font-bold rounded-lg px-3 gap-1.5 shadow-2xs"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Selected
          </Button>
        </div>
      )}

      {/* Main Table Card */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs defaultValue="active">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto overflow-x-auto justify-start">
                <TabsTrigger value="active" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Wrench className="h-3.5 w-3.5" />
                  Active
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {activeTroubleshootings.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="pending" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Pending
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-rose-50 text-rose-700">
                    {pendingTroubleshootings.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="inProgress" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Clock className="h-3.5 w-3.5" />
                  In Progress
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-amber-50 text-amber-700">
                    {inProgressTroubleshootings.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="resolved" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Resolved
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {resolvedTroubleshootings.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="cancelled" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <XCircle className="h-3.5 w-3.5" />
                  Cancelled
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-gray-100 text-gray-700">
                    {cancelledTroubleshootings.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="all" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Tag className="h-3.5 w-3.5" />
                  All
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-gray-100 text-gray-700">
                    {nonDeletedTroubleshootings.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="deleted" className="data-[state=active]:bg-white data-[state=active]:text-rose-700 data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Trash2 className="h-3.5 w-3.5" />
                  Deleted
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-rose-50 text-rose-700">
                    {deletedTroubleshootings.length}
                  </Badge>
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    placeholder="Search by title, client, project..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                  />
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9 rounded-lg text-xs gap-1.5 border-gray-200 font-medium shrink-0">
                      <Columns className="h-3.5 w-3.5" /> Columns
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="rounded-xl">
                    <DropdownMenuLabel className="text-xs font-bold">Toggle columns</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {Object.keys(columnVisibility).map((key) => {
                      if (key === 'members' && !canManageGlobal) return null;
                      return (
                        <DropdownMenuCheckboxItem
                          key={key}
                          className="capitalize text-xs rounded-lg"
                          checked={columnVisibility[key as keyof typeof columnVisibility]}
                          onCheckedChange={(value) =>
                            handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)
                          }
                        >
                          {key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                        </DropdownMenuCheckboxItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="active" className="m-0">
              {renderTroubleshootingTable(activeTroubleshootings)}
            </TabsContent>

            <TabsContent value="pending" className="m-0">
              {renderTroubleshootingTable(pendingTroubleshootings)}
            </TabsContent>

            <TabsContent value="inProgress" className="m-0">
              {renderTroubleshootingTable(inProgressTroubleshootings)}
            </TabsContent>

            <TabsContent value="resolved" className="m-0">
              {renderTroubleshootingTable(resolvedTroubleshootings)}
            </TabsContent>

            <TabsContent value="cancelled" className="m-0">
              {renderTroubleshootingTable(cancelledTroubleshootings)}
            </TabsContent>

            <TabsContent value="all" className="m-0">
              {renderTroubleshootingTable(nonDeletedTroubleshootings)}
            </TabsContent>

            <TabsContent value="deleted" className="m-0">
              {renderTroubleshootingTable(deletedTroubleshootings)}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      {/* Batch Delete Confirmation Modal */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-gray-900">Confirm Batch Delete</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-500">
              Are you sure you want to permanently delete {numSelected} selected session{numSelected > 1 ? 's' : ''}? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg text-xs font-semibold">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white">
              Delete Sessions
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

