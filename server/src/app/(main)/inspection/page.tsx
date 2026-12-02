'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { 
  Plus, 
  Trash2, 
  ArrowUp, 
  ArrowDown, 
  Search, 
  Columns, 
  ShieldCheck, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  XCircle,
  Pencil,
  Building2
} from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch, query, where } from 'firebase/firestore';
import type { Inspection, InspectionStatus, InspectionResult } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from "@/components/ui/badge";
import { useRouter } from 'next/navigation';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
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
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { isAssignedToRecord } from '@/lib/access-filter';
import { ModuleRemindButton } from '@/components/reminders/module-remind-button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

export default function InspectionsPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const { toast } = useToast();
    const [selectedInspectionIds, setSelectedInspectionIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeTab, setActiveTab] = useState('all');

    type SortableKey = keyof Inspection;
    const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
      key: 'date',
      direction: 'descending'
    });

    const [columnVisibility, setColumnVisibility] = useState({
        siteName: true,
        date: true,
        inspectors: true,
        status: true,
        type: true,
    });

    useEffect(() => {
        if (profile?.dashboardSettings?.inspectionColumns) {
            setColumnVisibility(profile.dashboardSettings.inspectionColumns);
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
            'dashboardSettings.inspectionColumns': newVisibility,
        });
    };

    const inspectionsCollection = useMemoFirebase(() => {
        if (!firestore || !profile) return null;
        return collection(firestore, 'inspections');
    }, [firestore, profile]);
    const { data: rawInspections, isLoading: isInspectionsLoading } = useCollection<Inspection>(inspectionsCollection);

    const inspections = useMemo(() => {
        if (!rawInspections || !profile) return [];
        return rawInspections.filter(i => isAssignedToRecord(i, profile));
    }, [rawInspections, profile]);
    
    const isLoading = isAuthLoading || isInspectionsLoading;

    const filteredInspections = useMemo(() => {
        if (!inspections) return [];
        let filtered = [...inspections];

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            filtered = filtered.filter(i => 
                i.title?.toLowerCase().includes(lower) ||
                i.siteName?.toLowerCase().includes(lower) ||
                i.inspectors?.some(ins => ins.displayName?.toLowerCase().includes(lower))
            );
        }

        if (sortConfig !== null) {
          filtered.sort((a, b) => {
            const aValue = a[sortConfig.key] || '';
            const bValue = b[sortConfig.key] || '';
            if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
            return 0;
          });
        }
        return filtered;
    }, [inspections, sortConfig, searchTerm]);

    const { scheduledInspections, inProgressInspections, completedInspections, cancelledInspections } = useMemo(() => {
      const scheduled: Inspection[] = [];
      const inProgress: Inspection[] = [];
      const completed: Inspection[] = [];
      const cancelled: Inspection[] = [];

      filteredInspections.forEach(insp => {
        if (insp.status === 'Completed') completed.push(insp);
        else if (insp.status === 'In Progress') inProgress.push(insp);
        else if (insp.status === 'Cancelled') cancelled.push(insp);
        else scheduled.push(insp);
      });

      return { scheduledInspections: scheduled, inProgressInspections: inProgress, completedInspections: completed, cancelledInspections: cancelled };
    }, [filteredInspections]);
    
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
        ? <ArrowUp className="ml-1 h-3 w-3 text-[#52ab76]" /> 
        : <ArrowDown className="ml-1 h-3 w-3 text-[#52ab76]" />;
    };

    const canManage = profile?.role === 'admin' || profile?.role === 'manager';

    const handleBatchDelete = async () => {
        if (!firestore || selectedInspectionIds.length === 0) return;

        const batch = writeBatch(firestore);
        selectedInspectionIds.forEach(requestId => {
            const requestDocRef = doc(firestore, 'inspections', requestId);
            batch.delete(requestDocRef);
        });

        try {
            await batch.commit();
            toast({
                title: 'Batch Delete Successful',
                description: `${selectedInspectionIds.length} inspection(s) deleted.`
            });
            setSelectedInspectionIds([]);
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Batch Delete Failed',
                description: error.message,
            });
        }
        setShowBatchDeleteConfirm(false);
    };

    const handleSelectAllInTab = (list: Inspection[]) => (checked: boolean | 'indeterminate') => {
        const ids = list.map(r => r.id);
        if (checked === true) {
            setSelectedInspectionIds(prev => [...new Set([...prev, ...ids])]);
        } else {
            setSelectedInspectionIds(prev => prev.filter(id => !ids.includes(id)));
        }
    };

    const handleSelect = (requestId: string, checked: boolean) => {
        setSelectedInspectionIds(prev =>
            checked ? [...prev, requestId] : prev.filter(id => id !== requestId)
        );
    };

    const renderTable = (inspectionList: Inspection[]) => {
      const allInTabSelected = inspectionList.length > 0 && inspectionList.every(r => selectedInspectionIds.includes(r.id));
      const isTabIndeterminate = inspectionList.some(r => selectedInspectionIds.includes(r.id)) && !allInTabSelected;
      const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
      const colSpan = (canManage ? 1 : 0) + 2 + visibleColumnsCount;

      return (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
              <TableRow className="hover:bg-transparent border-none">
                {canManage && (
                  <TableHead className="w-[44px] pl-4">
                    <Checkbox
                      checked={allInTabSelected ? true : isTabIndeterminate ? 'indeterminate' : false}
                      onCheckedChange={handleSelectAllInTab(inspectionList)}
                      aria-label="Select all inspections in tab"
                      className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                    />
                  </TableHead>
                )}

                <TableHead className="py-2.5 pl-4 h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                    onClick={() => requestSort('title')}
                  >
                    Inspection Title
                    {getSortIndicator('title')}
                  </Button>
                </TableHead>

                {columnVisibility.siteName && (
                  <TableHead className="py-2.5 hidden md:table-cell h-9">
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                      onClick={() => requestSort('siteName')}
                    >
                      Site Name
                      {getSortIndicator('siteName')}
                    </Button>
                  </TableHead>
                )}

                {columnVisibility.date && (
                  <TableHead className="py-2.5 h-9">
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                      onClick={() => requestSort('date')}
                    >
                      Date
                      {getSortIndicator('date')}
                    </Button>
                  </TableHead>
                )}

                {columnVisibility.inspectors && (
                  <TableHead className="py-2.5 hidden lg:table-cell h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
                    Inspectors
                  </TableHead>
                )}

                {columnVisibility.type && (
                  <TableHead className="py-2.5 hidden lg:table-cell h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
                    Type
                  </TableHead>
                )}

                {columnVisibility.status && (
                  <TableHead className="py-2.5 h-9">
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                      onClick={() => requestSort('status')}
                    >
                      Status / Result
                      {getSortIndicator('status')}
                    </Button>
                  </TableHead>
                )}

                <TableHead className="py-2.5 pr-5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider text-right h-9">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {inspectionList.length > 0 ? (
                inspectionList.map(req => {
                  const isSelected = selectedInspectionIds.includes(req.id);
                  const initialLetter = req.title ? req.title.charAt(0).toUpperCase() : 'I';

                  return (
                    <TableRow 
                      key={req.id} 
                      data-state={isSelected ? "selected" : undefined}
                      className="border-b border-gray-100/80 group transition-colors cursor-pointer hover:bg-[#f8fbf9]"
                      onClick={() => router.push(`/inspection/${req.id}/edit`)}
                    >
                      {canManage && (
                        <TableCell className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={(checked) => handleSelect(req.id, !!checked)}
                            aria-label={`Select inspection ${req.title}`}
                            className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                          />
                        </TableCell>
                      )}

                      <TableCell className="py-3 pl-4">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                            {initialLetter}
                          </div>
                          <div>
                            <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors block">
                              {req.title}
                            </span>
                            <span className="text-[10px] text-gray-400 md:hidden block truncate max-w-[160px]">
                              {req.siteName}
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      {columnVisibility.siteName && (
                        <TableCell className="py-3 hidden md:table-cell">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                            <Building2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                            <span className="truncate max-w-[150px]">{req.siteName || <span className="text-gray-400 font-normal">—</span>}</span>
                          </div>
                        </TableCell>
                      )}

                      {columnVisibility.date && (
                        <TableCell className="py-3 text-xs font-medium text-gray-700">
                          {req.date ? format(new Date(req.date), 'MMM dd, yyyy') : <span className="text-gray-400">—</span>}
                        </TableCell>
                      )}

                      {columnVisibility.inspectors && (
                        <TableCell className="py-3 hidden lg:table-cell">
                          <div className="flex items-center -space-x-1.5">
                            {(req.inspectors || []).slice(0, 3).map(inspector => (
                              <Avatar key={inspector.uid} className="h-6 w-6 border-2 border-white text-[10px] bg-emerald-100 text-[#2e5b3e] font-bold">
                                <AvatarFallback>{inspector.displayName?.charAt(0) || '?'}</AvatarFallback>
                              </Avatar>
                            ))}
                            {req.inspectors && req.inspectors.length > 3 && (
                              <div className="h-6 w-6 rounded-full border-2 border-white bg-gray-100 text-gray-600 font-bold text-[9px] flex items-center justify-center">
                                +{req.inspectors.length - 3}
                              </div>
                            )}
                          </div>
                        </TableCell>
                      )}

                      {columnVisibility.type && (
                        <TableCell className="py-3 hidden lg:table-cell">
                          <Badge variant="outline" className="text-[10px] font-bold border-gray-200 bg-gray-50 text-gray-700 px-2 py-0.5 rounded-md uppercase">
                            {req.inspectionType || 'NONE'}
                          </Badge>
                        </TableCell>
                      )}

                      {columnVisibility.status && (
                        <TableCell className="py-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge 
                              variant="outline" 
                              className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 capitalize ${
                                req.status === 'Completed'
                                  ? 'bg-emerald-50 text-[#2e5b3e] border-emerald-200'
                                  : req.status === 'In Progress'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : req.status === 'Cancelled'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${
                                req.status === 'Completed' ? 'bg-[#52ab76]' : req.status === 'In Progress' ? 'bg-amber-500' : req.status === 'Cancelled' ? 'bg-rose-500' : 'bg-blue-500'
                              }`} />
                              {req.status}
                            </Badge>

                            {req.status === 'Completed' && req.result && (
                              <Badge 
                                variant="outline" 
                                className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-md border ${
                                  req.result === 'Complied' 
                                    ? 'bg-emerald-100/70 text-emerald-800 border-emerald-300' 
                                    : 'bg-rose-100/70 text-rose-800 border-rose-300'
                                }`}
                              >
                                {req.result}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                      )}

                      <TableCell className="py-3 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canManage &&
                            !['completed', 'cancelled', 'closed'].includes(
                              String(req.status || '').toLowerCase()
                            ) && <ModuleRemindButton module="inspections" itemId={req.id} compact />}
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-7 w-7 rounded-lg text-gray-400 hover:text-[#52ab76] hover:bg-emerald-50 opacity-80 group-hover:opacity-100 transition-all"
                            onClick={() => router.push(`/inspection/${req.id}/edit`)}
                            title="Edit Inspection"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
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
                        <ShieldCheck className="h-5 w-5" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-gray-900">No inspections found</p>
                        <p className="text-xs text-gray-500">
                          {searchTerm ? 'No inspections match your search filter.' : 'No site inspections recorded yet.'}
                        </p>
                      </div>
                      {canManage && !searchTerm && (
                        <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                          <Link href="/inspection/new">
                            <Plus className="mr-1 h-3.5 w-3.5" /> Create Inspection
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

    if (isLoading) {
      return (
        <div className="space-y-5 p-3 sm:p-5 max-w-7xl mx-auto">
          <div className="flex justify-between items-center">
            <Skeleton className="h-8 w-48 rounded-lg" />
            <Skeleton className="h-9 w-36 rounded-lg" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
          </div>
          <Card className="rounded-xl border border-gray-100">
            <CardHeader className="py-4"><Skeleton className="h-6 w-36" /></CardHeader>
            <CardContent><Skeleton className="h-64 w-full rounded-xl" /></CardContent>
          </Card>
        </div>
      );
    }

    const numSelected = selectedInspectionIds.length;

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            {/* Top Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Site Inspections</h1>
                  <Badge variant="outline" className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80">
                    {filteredInspections?.length || 0} Total
                  </Badge>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Review and manage ADMCC, SIRA, and general site inspection records.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {canManage && scheduledInspections.length + inProgressInspections.length > 0 && (
                  <ModuleRemindButton
                    module="inspections"
                    pendingCount={scheduledInspections.length + inProgressInspections.length}
                  />
                )}
                {canManage && (
                  <Button asChild className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all">
                    <Link href="/inspection/new">
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Create Inspection
                    </Link>
                  </Button>
                )}
              </div>
            </div>

            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
                <CardContent className="p-3.5 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Inspections</p>
                    <p className="text-xl font-bold text-gray-900">{filteredInspections.length}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-blue-200 transition-colors bg-white">
                <CardContent className="p-3.5 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Scheduled</p>
                    <p className="text-xl font-bold text-blue-700">{scheduledInspections.length}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                    <Calendar className="h-4.5 w-4.5" />
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-amber-200 transition-colors bg-white">
                <CardContent className="p-3.5 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">In Progress</p>
                    <p className="text-xl font-bold text-amber-700">{inProgressInspections.length}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
                    <Clock className="h-4.5 w-4.5" />
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
                <CardContent className="p-3.5 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Completed</p>
                    <p className="text-xl font-bold text-[#2e5b3e]">{completedInspections.length}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
                    <CheckCircle2 className="h-4.5 w-4.5" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Batch Action Toolbar */}
            {canManage && numSelected > 0 && (
              <div className="flex items-center justify-between bg-emerald-50/80 border border-emerald-200/80 px-4 py-2.5 rounded-xl shadow-2xs">
                <div className="flex items-center gap-2">
                  <Badge className="bg-[#52ab76] text-white font-bold rounded-md px-2 py-0.5 text-xs">
                    {numSelected} Selected
                  </Badge>
                  <span className="text-xs font-semibold text-[#2e5b3e]">
                    Inspection{numSelected > 1 ? 's' : ''} selected for batch management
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
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto overflow-x-auto justify-start">
                      <TabsTrigger value="all" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        All Inspections
                        <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-gray-100 text-gray-700">
                          {filteredInspections.length}
                        </Badge>
                      </TabsTrigger>

                      <TabsTrigger value="scheduled" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                        <Calendar className="h-3.5 w-3.5" />
                        Scheduled
                        <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-blue-50 text-blue-700">
                          {scheduledInspections.length}
                        </Badge>
                      </TabsTrigger>

                      <TabsTrigger value="in-progress" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                        <Clock className="h-3.5 w-3.5" />
                        In Progress
                        <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-amber-50 text-amber-700">
                          {inProgressInspections.length}
                        </Badge>
                      </TabsTrigger>

                      <TabsTrigger value="completed" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Completed
                        <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                          {completedInspections.length}
                        </Badge>
                      </TabsTrigger>

                      <TabsTrigger value="cancelled" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                        <XCircle className="h-3.5 w-3.5" />
                        Cancelled
                        <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-rose-50 text-rose-700">
                          {cancelledInspections.length}
                        </Badge>
                      </TabsTrigger>
                    </TabsList>

                    <div className="flex items-center gap-2.5">
                      <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                        <Input
                          placeholder="Search title, site, inspector..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8.5 h-8.5 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                        />
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" className="h-8.5 rounded-lg text-xs gap-1.5 border-gray-200 font-medium shrink-0">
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
                              onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                            >
                              {key === 'siteName' ? 'Site Name' : key.replace(/([A-Z])/g, ' $1')}
                            </DropdownMenuCheckboxItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-0">
                  <TabsContent value="all" className="m-0">
                    {renderTable(filteredInspections)}
                  </TabsContent>

                  <TabsContent value="scheduled" className="m-0">
                    {renderTable(scheduledInspections)}
                  </TabsContent>

                  <TabsContent value="in-progress" className="m-0">
                    {renderTable(inProgressInspections)}
                  </TabsContent>

                  <TabsContent value="completed" className="m-0">
                    {renderTable(completedInspections)}
                  </TabsContent>

                  <TabsContent value="cancelled" className="m-0">
                    {renderTable(cancelledInspections)}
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
                    Are you sure you want to permanently delete {numSelected} selected inspection{numSelected > 1 ? 's' : ''}? This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-lg text-xs font-semibold">Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleBatchDelete} className="rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white">
                    Delete Inspections
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
