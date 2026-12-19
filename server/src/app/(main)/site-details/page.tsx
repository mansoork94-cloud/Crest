'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Plus, Trash2, Search, MapPin, Columns, ArrowUp, ArrowDown, CheckCircle2, CircleAlert, Ban, Building2, Compass, Layers, ShieldCheck, Video, Server, Pencil } from "lucide-react";
import Link from 'next/link';
import { SiteDetailFormDialog } from '@/components/site-details/site-detail-form-dialog';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking, writeBatch } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { SiteDetail } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function SiteDetailsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [showSiteDialog, setShowSiteDialog] = useState(false);
  const [editingSiteDetail, setEditingSiteDetail] = useState<SiteDetail | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('open');

  type SortableKey = keyof SiteDetail;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    clientName: true,
    projectName: true,
    siteType: true,
    entityStatus: false,
    verificationStatus: true,
    operationalStatus: true,
    address: true,
    createdAt: true,
  });

  useEffect(() => {
    if (profile?.dashboardSettings?.siteDetailsColumns) {
      setColumnVisibility(prev => ({
        ...prev,
        ...profile.dashboardSettings?.siteDetailsColumns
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
      'dashboardSettings.siteDetailsColumns': newVisibility,
    });
  };

  const siteDetailsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'siteDetails');
  }, [firestore]);

  const { data: siteDetails, isLoading: isSiteDetailsLoading } = useCollection<SiteDetail>(siteDetailsCollection);
  
  const filteredSiteDetails = useMemo(() => {
    if (!siteDetails) return [];
    let filtered = siteDetails;
    if (searchTerm) {
      const lowercasedFilter = searchTerm.toLowerCase();
      filtered = filtered.filter(detail => 
        detail.name.toLowerCase().includes(lowercasedFilter) ||
        detail.clientName.toLowerCase().includes(lowercasedFilter) ||
        (detail.projectName || '').toLowerCase().includes(lowercasedFilter) ||
        (detail.address || '').toLowerCase().includes(lowercasedFilter) ||
        (detail.mccId || '').toLowerCase().includes(lowercasedFilter)
      );
    }

    if (sortConfig !== null) {
      filtered = [...filtered].sort((a, b) => {
        const aValue = a[sortConfig.key] || '';
        const bValue = b[sortConfig.key] || '';
        if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [siteDetails, searchTerm, sortConfig]);

  const { openSites, closedSites } = useMemo(() => {
    const open: SiteDetail[] = [];
    const closed: SiteDetail[] = [];

    filteredSiteDetails.forEach(detail => {
      if (detail.operationalStatus === 'Closed') {
        closed.push(detail);
      } else {
        open.push(detail);
      }
    });

    return { openSites: open, closedSites: closed };
  }, [filteredSiteDetails]);

  // Quick Stat Counters
  const stats = useMemo(() => {
    if (!siteDetails) return { total: 0, open: 0, closed: 0, verified: 0, cctv: 0 };
    const total = siteDetails.length;
    const open = siteDetails.filter(s => s.operationalStatus !== 'Closed').length;
    const closed = siteDetails.filter(s => s.operationalStatus === 'Closed').length;
    const verified = siteDetails.filter(s => s.verificationStatus === 'Verified').length;
    const cctv = siteDetails.filter(s => s.siteType === 'CCTV' || s.siteType === 'Both').length;
    return { total, open, closed, verified, cctv };
  }, [siteDetails]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-1 h-3 w-3 inline" /> : <ArrowDown className="ml-1 h-3 w-3 inline" />;
  };

  const isLoading = isSiteDetailsLoading || isAuthLoading;
  
  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'office-staff' || profile?.role === 'project staff', [profile]);
  const canBatchManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

  const handleBatchDelete = async () => {
    if (!firestore || selectedIds.length === 0) return;

    const batch = writeBatch(firestore);
    selectedIds.forEach(id => {
      const docRef = doc(firestore, 'siteDetails', id);
      batch.delete(docRef);
    });

    try {
      await batch.commit();
      toast({
        title: 'Batch Delete Successful',
        description: `${selectedIds.length} site detail(s) have been deleted.`
      });
      setSelectedIds([]);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Batch Delete Failed',
        description: error.message,
      });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAllInTab = (list: SiteDetail[]) => (checked: boolean | 'indeterminate') => {
    const ids = list.map(d => d.id);
    if (checked === true) {
      setSelectedIds(prev => [...new Set([...prev, ...ids])]);
    } else {
      setSelectedIds(prev => prev.filter(id => !ids.includes(id)));
    }
  };

  const handleSelect = (id: string, checked: boolean) => {
    setSelectedIds(prev =>
      checked ? [...prev, id] : prev.filter(item => item !== id)
    );
  };

  const renderSiteTable = (list: SiteDetail[]) => {
    const allInTabSelected = list.length > 0 && list.every(d => selectedIds.includes(d.id));
    const isTabIndeterminate = list.some(d => selectedIds.includes(d.id)) && !allInTabSelected;
    const colSpan = (canBatchManage ? 1 : 0) + 1 + Object.values(columnVisibility).filter(Boolean).length + (canManage ? 1 : 0);

    return (
      <Table>
        <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
          <TableRow className="hover:bg-transparent border-none">
            {canBatchManage && (
              <TableHead className="w-[44px] px-3.5 py-2.5">
                <Checkbox
                  checked={allInTabSelected ? true : isTabIndeterminate ? 'indeterminate' : false}
                  onCheckedChange={handleSelectAllInTab(list)}
                  aria-label="Select all in tab"
                  className="data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                />
              </TableHead>
            )}
            <TableHead className="py-2.5">
              <button onClick={() => requestSort('name')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider hover:opacity-80 transition-opacity">
                Site Name {getSortIndicator('name')}
              </button>
            </TableHead>
            {columnVisibility.clientName && (
              <TableHead className="py-2.5">
                <button onClick={() => requestSort('clientName')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider hover:opacity-80 transition-opacity">
                  Client {getSortIndicator('clientName')}
                </button>
              </TableHead>
            )}
            {columnVisibility.projectName && (
              <TableHead className="py-2.5">
                <button onClick={() => requestSort('projectName')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider hover:opacity-80 transition-opacity">
                  Project {getSortIndicator('projectName')}
                </button>
              </TableHead>
            )}
            {columnVisibility.siteType && (
              <TableHead className="py-2.5">
                <button onClick={() => requestSort('siteType')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider hover:opacity-80 transition-opacity">
                  Site Type {getSortIndicator('siteType')}
                </button>
              </TableHead>
            )}
            {columnVisibility.entityStatus && (
              <TableHead className="py-2.5">
                <button onClick={() => requestSort('entityStatus')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider hover:opacity-80 transition-opacity">
                  Entity {getSortIndicator('entityStatus')}
                </button>
              </TableHead>
            )}
            {columnVisibility.verificationStatus && (
              <TableHead className="py-2.5">
                <button onClick={() => requestSort('verificationStatus')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider hover:opacity-80 transition-opacity">
                  Verification {getSortIndicator('verificationStatus')}
                </button>
              </TableHead>
            )}
            {columnVisibility.operationalStatus && (
              <TableHead className="py-2.5">
                <button onClick={() => requestSort('operationalStatus')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider hover:opacity-80 transition-opacity">
                  Ops Status {getSortIndicator('operationalStatus')}
                </button>
              </TableHead>
            )}
            {columnVisibility.address && (
              <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
                Location
              </TableHead>
            )}
            {columnVisibility.createdAt && (
              <TableHead className="py-2.5">
                <button onClick={() => requestSort('createdAt')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider hover:opacity-80 transition-opacity">
                  Created At {getSortIndicator('createdAt')}
                </button>
              </TableHead>
            )}
            {canManage && (
              <TableHead className="py-2.5 pr-4 text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
                Actions
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.length > 0 ? (
            list.map(detail => {
              const isOpen = detail.operationalStatus === 'Open' || !detail.operationalStatus;
              const isVerified = detail.verificationStatus === 'Verified';

              return (
                <TableRow 
                  key={detail.id} 
                  data-state={selectedIds.includes(detail.id) ? "selected" : ""}
                  onClick={() => router.push(`/site-details/${detail.id}`)}
                  className="cursor-pointer hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80 group"
                >
                  {canBatchManage && (
                    <TableCell className="px-3.5 py-3" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.includes(detail.id)}
                        onCheckedChange={(checked) => handleSelect(detail.id, !!checked)}
                        aria-label={`Select site ${detail.name}`}
                        className="data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                      />
                    </TableCell>
                  )}
                  <TableCell className="py-3 font-semibold text-gray-900 group-hover:text-[#52ab76] transition-colors text-xs">
                    {detail.name}
                  </TableCell>
                  {columnVisibility.clientName && (
                    <TableCell className="py-3 text-xs text-gray-700 font-medium">
                      {detail.clientName}
                    </TableCell>
                  )}
                  {columnVisibility.projectName && (
                    <TableCell className="py-3 text-xs text-gray-600">
                      {detail.projectName || <span className="text-gray-400 font-normal">N/A</span>}
                    </TableCell>
                  )}
                  {columnVisibility.siteType && (
                    <TableCell className="py-3 text-xs">
                      {detail.siteType ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50/80 px-2 py-0.5 rounded border border-emerald-100">
                          {detail.siteType === 'CCTV' ? <Video className="h-3 w-3 text-[#52ab76]" /> : <Server className="h-3 w-3 text-[#52ab76]" />}
                          {detail.siteType}
                        </span>
                      ) : (
                        <span className="text-gray-400 font-normal">N/A</span>
                      )}
                    </TableCell>
                  )}
                  {columnVisibility.entityStatus && (
                    <TableCell className="py-3 text-xs capitalize text-gray-600">
                      {detail.entityStatus || <span className="text-gray-400">N/A</span>}
                    </TableCell>
                  )}
                  {columnVisibility.verificationStatus && (
                    <TableCell className="py-3 text-xs">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                        isVerified 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}>
                        {isVerified ? <CheckCircle2 className="h-3 w-3" /> : <CircleAlert className="h-3 w-3" />}
                        {detail.verificationStatus || 'Unverified'}
                      </span>
                    </TableCell>
                  )}
                  {columnVisibility.operationalStatus && (
                    <TableCell className="py-3 text-xs">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                        isOpen 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {isOpen ? <CheckCircle2 className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                        {detail.operationalStatus || 'Open'}
                      </span>
                    </TableCell>
                  )}
                  {columnVisibility.address && (
                    <TableCell className="py-3 text-xs">
                      {detail.latitude && detail.longitude ? (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${detail.latitude},${detail.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#52ab76] hover:underline font-medium"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Compass className="h-3.5 w-3.5" />
                          View Map
                        </a>
                      ) : (
                        <span className="text-gray-600">{detail.address || <span className="text-gray-400">N/A</span>}</span>
                      )}
                    </TableCell>
                  )}
                  {columnVisibility.createdAt && (
                    <TableCell className="py-3 text-xs text-gray-500">
                      {detail.createdAt ? format(new Date(detail.createdAt), 'MMM dd, yyyy') : 'N/A'}
                    </TableCell>
                  )}
                  {canManage && (
                    <TableCell className="py-3 pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingSiteDetail(detail);
                          setShowSiteDialog(true);
                        }}
                        className="h-7 w-7 rounded-lg text-gray-400 hover:text-[#1d442d] hover:bg-emerald-50 opacity-80 group-hover:opacity-100 transition-all"
                        title="Edit Site Detail"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              );
            })
          ) : (
            <TableRow>
              <TableCell colSpan={colSpan} className="text-center py-10 text-gray-500 text-xs">
                {searchTerm ? 'No matching site details found.' : `No ${activeTab} sites found.`}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    );
  };

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header */}
      <PageHeroBanner
        title="Site Details"
        subtitle="Manage technical site configurations, CCTV data, and geolocation records."
        badge={`${stats.total} Total`}
        icon={<Building2 className="h-5 w-5" />}
        actions={
          canManage ? (
            <Button
              type="button"
              onClick={() => {
                setEditingSiteDetail(null);
                setShowSiteDialog(true);
              }}
              className="bg-white text-[#1d442d] hover:bg-emerald-50 rounded-xl h-9 px-4 text-xs font-bold shadow-xs transition-colors"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Add Site Detail
            </Button>
          ) : undefined
        }
      />

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Open Sites</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900">{stats.open}</div>
          <p className="text-[11px] text-gray-400 mt-0.5">Active operational locations</p>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Closed Sites</span>
            <div className="p-1.5 rounded-lg bg-rose-50 text-rose-600">
              <Ban className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900">{stats.closed}</div>
          <p className="text-[11px] text-gray-400 mt-0.5">Decommissioned locations</p>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Verified</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900">{stats.verified}</div>
          <p className="text-[11px] text-gray-400 mt-0.5">Audit-confirmed sites</p>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">CCTV Sites</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
              <Video className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900">{stats.cctv}</div>
          <p className="text-[11px] text-gray-400 mt-0.5">CCTV & security enabled</p>
        </Card>
      </div>

      {/* Batch Actions Toolbar */}
      {canBatchManage && selectedIds.length > 0 && (
        <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-xl p-2.5 px-4 flex items-center justify-between shadow-xs">
          <span className="text-xs font-semibold text-[#2e5b3e]">
            {selectedIds.length} site detail(s) selected
          </span>
          <Button 
            variant="destructive" 
            size="sm" 
            onClick={() => setShowBatchDeleteConfirm(true)}
            className="h-8 text-xs px-3 rounded-lg bg-rose-600 hover:bg-rose-700 shadow-xs"
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Delete Selected
          </Button>
        </div>
      )}

      {/* Filter and Table Container */}
      <Card className="rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden">
        <CardContent className="p-4 sm:p-5">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          ) : (
            <>
              {/* Filter controls */}
              <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-4">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search site, client, project, or MCC ID..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white"
                  />
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="h-9 text-xs font-semibold border-gray-200 hover:bg-emerald-50/50 hover:text-[#52ab76] rounded-lg">
                        <Columns className="mr-1.5 h-3.5 w-3.5 text-gray-500" /> Columns
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48 text-xs rounded-xl">
                      <DropdownMenuLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                        Toggle Columns
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {Object.keys(columnVisibility).map((key) => (
                        <DropdownMenuCheckboxItem
                          key={key}
                          className="capitalize text-xs cursor-pointer"
                          checked={columnVisibility[key as keyof typeof columnVisibility]}
                          onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                        >
                          {key === 'clientName' ? 'Client' : key === 'projectName' ? 'Project' : key === 'siteType' ? 'Type' : key === 'entityStatus' ? 'Entity Status' : key === 'verificationStatus' ? 'Verification' : key === 'operationalStatus' ? 'Ops Status' : key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                        </DropdownMenuCheckboxItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {/* Tabs Bar */}
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="bg-emerald-50/50 p-1 border border-emerald-100/60 rounded-xl h-10 w-full sm:w-auto grid grid-cols-2 mb-4">
                  <TabsTrigger 
                    value="open" 
                    className="text-xs font-semibold rounded-lg data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-xs transition-all gap-2"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#52ab76]" />
                    Open Sites
                    <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-100 text-[#2e5b3e] font-bold">
                      {openSites.length}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger 
                    value="closed" 
                    className="text-xs font-semibold rounded-lg data-[state=active]:bg-white data-[state=active]:text-rose-700 data-[state=active]:shadow-xs transition-all gap-2"
                  >
                    <Ban className="h-3.5 w-3.5 text-rose-500" />
                    Closed Sites
                    <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-rose-100 text-rose-800 font-bold">
                      {closedSites.length}
                    </span>
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="open" className="mt-0">
                  <div className="rounded-xl border border-gray-100 overflow-hidden">
                    {renderSiteTable(openSites)}
                  </div>
                </TabsContent>
                <TabsContent value="closed" className="mt-0">
                  <div className="rounded-xl border border-gray-100 overflow-hidden">
                    {renderSiteTable(closedSites)}
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Site Detail Sub-Window */}
      <SiteDetailFormDialog
        open={showSiteDialog}
        onOpenChange={(open) => {
          setShowSiteDialog(open);
          if (!open) setEditingSiteDetail(null);
        }}
        editingSiteDetail={editingSiteDetail}
      />

      {/* Confirmation Dialog */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent className="rounded-xl max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-gray-900">Are you sure?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-500">
              This will permanently delete the {selectedIds.length} selected site detail(s). This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 text-xs font-semibold rounded-lg">Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleBatchDelete} 
              className={buttonVariants({ variant: "destructive", className: "h-8 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700" })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
