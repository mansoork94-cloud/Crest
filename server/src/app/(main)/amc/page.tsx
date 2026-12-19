'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';

import { isPrivilegedRole, getUserIdentity, listIncludesUser, safeArray } from '@/lib/access-filter';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { 
  Trash2, 
  Search, 
  ArrowUp, 
  ArrowDown, 
  Columns, 
  Wrench, 
  History,
  Plus,
  ShieldCheck,
  Shield,
  Building2,
  Calendar,
  Pencil,
  Clock,
  CheckCircle2,
  Tag,
  FileText
} from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch, query, where } from 'firebase/firestore';
import type { AMC } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from "@/components/ui/badge";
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
import { Input } from '@/components/ui/input';
import { format } from 'date-fns';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AmcFormDialog } from '@/components/amc/amc-form-dialog';

export default function AmcPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedAmcIds, setSelectedAmcIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [showAmcDialog, setShowAmcDialog] = useState(false);
  const [editingAmc, setEditingAmc] = useState<AMC | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('active');
  
  type SortableKey = keyof AMC;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    amcType: true,
    siteType: true,
    mccId: true,
    ppmLevel: true,
    status: true,
    entityStatus: false,
    createdAt: true,
  });

  useEffect(() => {
    if (profile?.dashboardSettings?.amcColumns) {
      setColumnVisibility(profile.dashboardSettings.amcColumns);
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
        'dashboardSettings.amcColumns': newVisibility,
    });
  };

  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

  const amcCollection = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    return collection(firestore, 'amcs');
  }, [firestore, profile]);

  const { data: rawAmcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcCollection);

  const amcs = useMemo(() => {
    if (!rawAmcs || !profile) return [];
    if (isPrivilegedRole(profile.role)) return rawAmcs;
    const { uid, email } = getUserIdentity(profile);
    if ((profile.role || '').toLowerCase() === 'client') {
      const cIds = safeArray(profile.clientIds);
      const effectiveClientIds = cIds.length > 0 ? cIds : profile.clientId ? [profile.clientId] : [];
      return rawAmcs.filter(amc => (amc.clientId && effectiveClientIds.includes(amc.clientId)) || listIncludesUser(amc.memberUids, uid, email));
    }
    return rawAmcs.filter(amc => {
      if (listIncludesUser(amc.memberUids, uid, email)) return true;
      const visits = safeArray(amc.ppmVisits);
      return visits.some((v: any) =>
        listIncludesUser(v?.members, uid, email) || listIncludesUser(v?.technicianUids, uid, email)
      );
    });
  }, [rawAmcs, profile]);
  
  const filteredAmcs = useMemo(() => {
    if (!amcs) return [];
    if (!searchTerm) return amcs;

    const lowercasedFilter = searchTerm.toLowerCase();

    return amcs.filter(amc => {
      const name = amc.name?.toLowerCase() || '';
      const clientName = amc.clientName?.toLowerCase() || '';
      const amcType = amc.amcType?.toLowerCase() || '';
      const siteType = amc.siteType?.toLowerCase() || '';
      const mccId = amc.mccId?.toLowerCase() || '';
      
      return name.includes(lowercasedFilter) ||
             clientName.includes(lowercasedFilter) ||
             amcType.includes(lowercasedFilter) ||
             siteType.includes(lowercasedFilter) ||
             mccId.includes(lowercasedFilter);
    });
  }, [amcs, searchTerm]);
  
  const sortedAmcs = useMemo(() => {
    let sortableItems = [...filteredAmcs];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        const aValue = a[sortConfig.key] || '';
        const bValue = b[sortConfig.key] || '';
        if (aValue < bValue) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableItems;
  }, [filteredAmcs, sortConfig]);

  const { activeAmcs, historicalAmcs, admccCount, siraCount } = useMemo(() => {
    const active: AMC[] = [];
    const historical: AMC[] = [];
    let admcc = 0;
    let sira = 0;

    sortedAmcs.forEach(amc => {
      if (amc.amcType === 'ADMCC') admcc++;
      if (amc.amcType === 'SIRA') sira++;

      const hasScheduledVisits = (amc.ppmVisits || []).some(visit => visit.status === 'Scheduled');
      
      if (amc.status === 'active' && hasScheduledVisits) {
        active.push(amc);
      } else {
        historical.push(amc);
      }
    });
    return { activeAmcs: active, historicalAmcs: historical, admccCount: admcc, siraCount: sira };
  }, [sortedAmcs]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) {
        return null;
    }
    return sortConfig.direction === 'ascending' 
      ? <ArrowUp className="ml-1 h-3 w-3 text-[#52ab76]" /> 
      : <ArrowDown className="ml-1 h-3 w-3 text-[#52ab76]" />;
  };

  const isLoading = isAmcsLoading || isAuthLoading;

  const handleBatchDelete = async () => {
    if (!firestore || selectedAmcIds.length === 0) return;

    const batch = writeBatch(firestore);
    selectedAmcIds.forEach(amcId => {
        const amcDocRef = doc(firestore, 'amcs', amcId);
        batch.delete(amcDocRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedAmcIds.length} AMC contract(s) deleted.`
        });
        setSelectedAmcIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Batch Delete Failed',
            description: error.message,
        });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAllInTab = (list: AMC[]) => (checked: boolean | 'indeterminate') => {
    const ids = list.map(a => a.id);
    if (checked === true) {
      setSelectedAmcIds(prev => [...new Set([...prev, ...ids])]);
    } else {
      setSelectedAmcIds(prev => prev.filter(id => !ids.includes(id)));
    }
  };

  const handleSelect = (amcId: string, checked: boolean) => {
    setSelectedAmcIds(prev =>
      checked ? [...prev, amcId] : prev.filter(id => id !== amcId)
    );
  };

  const renderAmcTable = (amcList: AMC[]) => {
    const allInTabSelected = amcList.length > 0 && amcList.every(a => selectedAmcIds.includes(a.id));
    const isTabIndeterminate = amcList.some(a => selectedAmcIds.includes(a.id)) && !allInTabSelected;
    const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
    const colSpan = (canManage ? 1 : 0) + 3 + visibleColumnsCount;

    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              {canManage && (
                <TableHead className="w-[44px] pl-4">
                  <Checkbox
                    checked={allInTabSelected ? true : isTabIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAllInTab(amcList)}
                    aria-label="Select all AMCs in tab"
                    className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                  />
                </TableHead>
              )}
              <TableHead className="py-2.5 pl-4 h-9">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                  onClick={() => requestSort('name')}
                >
                  AMC Name
                  {getSortIndicator('name')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 h-9">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                  onClick={() => requestSort('clientName')}
                >
                  Client
                  {getSortIndicator('clientName')}
                </Button>
              </TableHead>

              {columnVisibility.amcType && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                    onClick={() => requestSort('amcType')}
                  >
                    AMC Type
                    {getSortIndicator('amcType')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.siteType && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                    onClick={() => requestSort('siteType')}
                  >
                    Site Type
                    {getSortIndicator('siteType')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.mccId && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                    onClick={() => requestSort('mccId')}
                  >
                    Entity ID
                    {getSortIndicator('mccId')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.ppmLevel && (
                <TableHead className="py-2.5 h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                    onClick={() => requestSort('ppmFrequency')}
                  >
                    PPM Level
                    {getSortIndicator('ppmFrequency')}
                  </Button>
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
                    Status
                    {getSortIndicator('status')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.entityStatus && (
                <TableHead className="py-2.5 hidden lg:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                    onClick={() => requestSort('entityStatus')}
                  >
                    Entity Status
                    {getSortIndicator('entityStatus')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.createdAt && (
                <TableHead className="py-2.5 hidden xl:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                    onClick={() => requestSort('createdAt')}
                  >
                    Created At
                    {getSortIndicator('createdAt')}
                  </Button>
                </TableHead>
              )}

              <TableHead className="py-2.5 pr-5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider text-right h-9">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {amcList.length > 0 ? (
              amcList.map(amc => {
                const isSelected = selectedAmcIds.includes(amc.id);
                const initialLetter = amc.name ? amc.name.charAt(0).toUpperCase() : 'A';
                const totalPpm = amc.ppmVisits?.length || 0;
                const completedPpm = amc.ppmVisits?.filter(v => v.status === 'Completed').length || 0;

                return (
                  <TableRow 
                    key={amc.id} 
                    data-state={isSelected ? "selected" : undefined}
                    onClick={() => router.push(`/amc/${amc.id}`)}
                    className="border-b border-gray-100/80 group transition-colors cursor-pointer hover:bg-[#f8fbf9]"
                  >
                    {canManage && (
                      <TableCell className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(checked) => handleSelect(amc.id, !!checked)}
                          aria-label={`Select AMC for ${amc.clientName}`}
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
                            {amc.name}
                          </span>
                          <span className="text-[10px] text-gray-400 md:hidden block truncate max-w-[160px]">
                            {amc.clientName}
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="py-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                        <Building2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                        <span className="truncate max-w-[160px]">{amc.clientName}</span>
                      </div>
                    </TableCell>

                    {columnVisibility.amcType && (
                      <TableCell className="py-3 hidden md:table-cell">
                        <Badge 
                          variant="outline" 
                          className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                            amc.amcType === 'ADMCC' 
                              ? 'bg-emerald-50 text-[#2e5b3e] border-emerald-200' 
                              : amc.amcType === 'SIRA' 
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200' 
                              : 'bg-gray-50 text-gray-700 border-gray-200'
                          }`}
                        >
                          {amc.amcType || 'NONE'}
                        </Badge>
                      </TableCell>
                    )}

                    {columnVisibility.siteType && (
                      <TableCell className="py-3 hidden md:table-cell text-xs font-medium text-gray-600">
                        {amc.siteType || <span className="text-gray-400">—</span>}
                      </TableCell>
                    )}

                    {columnVisibility.mccId && (
                      <TableCell className="py-3 hidden md:table-cell">
                        {amc.mccId ? (
                          <code className="text-[11px] font-mono font-bold bg-gray-100/80 text-gray-700 px-2 py-0.5 rounded-md border border-gray-200/60">
                            {amc.mccId}
                          </code>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </TableCell>
                    )}

                    {columnVisibility.ppmLevel && (
                      <TableCell className="py-3">
                        <Badge variant="outline" className="text-[10px] font-semibold border-gray-200 bg-gray-50 text-gray-700 px-2 py-0.5 rounded-md">
                          {totalPpm > 0 ? `${completedPpm} / ${totalPpm} Visits` : 'N/A'}
                        </Badge>
                      </TableCell>
                    )}

                    {columnVisibility.status && (
                      <TableCell className="py-3">
                        <Badge 
                          variant="outline" 
                          className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                            amc.status === 'active'
                              ? 'bg-emerald-50 text-[#2e5b3e] border-emerald-200/80'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${amc.status === 'active' ? 'bg-[#52ab76]' : 'bg-rose-500'}`} />
                          {amc.status === 'active' ? 'Active' : amc.status || 'Inactive'}
                        </Badge>
                      </TableCell>
                    )}

                    {columnVisibility.entityStatus && (
                      <TableCell className="py-3 hidden lg:table-cell text-xs text-gray-600 font-medium">
                        {amc.entityStatus || 'N/A'}
                      </TableCell>
                    )}

                    {columnVisibility.createdAt && (
                      <TableCell className="py-3 hidden xl:table-cell text-xs text-gray-500 font-medium">
                        {amc.createdAt ? format(new Date(amc.createdAt), 'MMM dd, yyyy') : 'N/A'}
                      </TableCell>
                    )}

                    <TableCell className="py-3 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-7 w-7 rounded-lg text-gray-400 hover:text-[#52ab76] hover:bg-emerald-50 opacity-80 group-hover:opacity-100 transition-all"
                        onClick={() => {
                          setEditingAmc(amc);
                          setShowAmcDialog(true);
                        }}
                        title="Edit AMC"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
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
                      <p className="text-sm font-bold text-gray-900">No maintenance contracts found</p>
                      <p className="text-xs text-gray-500">
                        {searchTerm ? 'No maintenance contracts match your search filter.' : 'No Annual Maintenance Contracts created yet.'}
                      </p>
                    </div>
                    {canManage && !searchTerm && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setEditingAmc(null);
                          setShowAmcDialog(true);
                        }}
                        className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white"
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" /> Add AMC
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

  const numSelected = selectedAmcIds.length;

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <PageHeroBanner
        title="Annual Maintenance Contracts"
        subtitle="Manage ADMCC and SIRA maintenance contracts, PPM visit schedules, and compliance IDs."
        badge={`${amcs?.length || 0} Total`}
        icon={<Wrench className="h-5 w-5" />}
        actions={
          canManage ? (
            <Button
              type="button"
              onClick={() => {
                setEditingAmc(null);
                setShowAmcDialog(true);
              }}
              className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add AMC
            </Button>
          ) : undefined
        }
      />

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active Contracts</p>
              <p className="text-xl font-bold text-gray-900">{activeAmcs.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <Wrench className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">ADMCC Contracts</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{admccCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">SIRA Contracts</p>
              <p className="text-xl font-bold text-indigo-700">{siraCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <Shield className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-amber-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Historical Records</p>
              <p className="text-xl font-bold text-amber-700">{historicalAmcs.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <History className="h-4.5 w-4.5" />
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
              AMC contract{numSelected > 1 ? 's' : ''} selected for batch management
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
                <TabsTrigger value="active" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Wrench className="h-3.5 w-3.5" />
                  Active Contracts
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {activeAmcs.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="historical" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <History className="h-3.5 w-3.5" />
                  Historical Records
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-amber-50 text-amber-700">
                    {historicalAmcs.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="all" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Tag className="h-3.5 w-3.5" />
                  All Contracts
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-gray-100 text-gray-700">
                    {sortedAmcs.length}
                  </Badge>
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    placeholder="Search name, client, type, Entity ID..."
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
                    {Object.keys(columnVisibility).map((key) => (
                      <DropdownMenuCheckboxItem
                        key={key}
                        className="capitalize text-xs rounded-lg"
                        checked={columnVisibility[key as keyof typeof columnVisibility]}
                        onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                      >
                        {key === 'mccId' ? 'Entity ID' : key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="active" className="m-0">
              {renderAmcTable(activeAmcs)}
            </TabsContent>

            <TabsContent value="historical" className="m-0">
              {renderAmcTable(historicalAmcs)}
            </TabsContent>

            <TabsContent value="all" className="m-0">
              {renderAmcTable(sortedAmcs)}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      {/* Add / Edit AMC Sub-Window */}
      <AmcFormDialog
        open={showAmcDialog}
        onOpenChange={(open) => {
          setShowAmcDialog(open);
          if (!open) setEditingAmc(null);
        }}
        editingAmc={editingAmc}
      />

      {/* Batch Delete Confirmation Modal */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-gray-900">Confirm Batch Delete</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-500">
              Are you sure you want to permanently delete {numSelected} selected AMC contract{numSelected > 1 ? 's' : ''}? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg text-xs font-semibold">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white">
              Delete Contracts
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
