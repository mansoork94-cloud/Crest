'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';

import { isAssignedToRecord } from '@/lib/access-filter';
import { ModuleRemindButton } from '@/components/reminders/module-remind-button';

import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { 
  Plus, 
  Trash2, 
  Search, 
  MapPin, 
  Columns, 
  ArrowUp, 
  ArrowDown, 
  Calendar, 
  CheckCircle2, 
  Clock, 
  XCircle, 
  Pencil, 
  Building2, 
  Compass,
  Users,
  RotateCcw
} from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { SiteVisit } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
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

export default function SiteVisitPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedSiteVisitIds, setSelectedSiteVisitIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('planned');

  type SortableKey = keyof SiteVisit;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'date',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    client: true,
    project: true,
    members: true,
    location: true,
    status: true,
    createdAt: true,
  });

  const siteVisitsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'site-visits');
  }, [firestore]);

  const { data: allSiteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

  const canManageGlobal = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const canCreate = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager'].includes(profile.role);
  }, [profile]);
  
  const visibleSiteVisits = useMemo(() => {
    if (!allSiteVisits || !profile) return [];
    return allSiteVisits.filter(visit => isAssignedToRecord(visit, profile));
  }, [allSiteVisits, profile]);

  const filteredSiteVisits = useMemo(() => {
    if (!visibleSiteVisits) return [];
    if (!searchTerm) return visibleSiteVisits;

    const lowercasedFilter = searchTerm.toLowerCase();

    return visibleSiteVisits.filter(visit => {
      const title = visit.title?.toLowerCase() || '';
      const clientName = visit.clientName?.toLowerCase() || '';
      const projectName = visit.projectName?.toLowerCase() || '';
      const members = visit.members?.map(m => m.displayName?.toLowerCase() || '').join(' ') || '';
      
      return title.includes(lowercasedFilter) ||
             clientName.includes(lowercasedFilter) ||
             projectName.includes(lowercasedFilter) ||
             members.includes(lowercasedFilter);
    });
  }, [visibleSiteVisits, searchTerm]);

  const sortedSiteVisits = useMemo(() => {
    let sortableItems = [...filteredSiteVisits];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        const aValue = a[sortConfig.key] || '';
        const bValue = b[sortConfig.key] || '';
        if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      });
    }
    return sortableItems;
  }, [filteredSiteVisits, sortConfig]);

  const { plannedVisits, completedVisits, cancelledVisits, deletedVisits, nonDeletedVisits } = useMemo(() => {
    const planned: SiteVisit[] = [];
    const completed: SiteVisit[] = [];
    const cancelled: SiteVisit[] = [];
    const deleted: SiteVisit[] = [];
    const nonDeleted: SiteVisit[] = [];

    sortedSiteVisits.forEach(visit => {
      if (visit.status === 'Deleted') {
        deleted.push(visit);
        return;
      }
      nonDeleted.push(visit);
      if (visit.status === 'completed') completed.push(visit);
      else if (visit.status === 'cancelled') cancelled.push(visit);
      else planned.push(visit);
    });

    return {
      plannedVisits: planned,
      completedVisits: completed,
      cancelledVisits: cancelled,
      deletedVisits: deleted,
      nonDeletedVisits: nonDeleted,
    };
  }, [sortedSiteVisits]);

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

  const isLoading = isSiteVisitsLoading || isAuthLoading;

  const handleBatchDelete = async () => {
    if (!firestore || selectedSiteVisitIds.length === 0) return;

    if (!canManageGlobal) {
        toast({
            variant: 'destructive',
            title: 'Permission Denied',
            description: 'You do not have permission to delete site visits.'
        });
        return;
    }
    
    const batch = writeBatch(firestore);
    selectedSiteVisitIds.forEach(visitId => {
        const visitDocRef = doc(firestore, 'site-visits', visitId);
        batch.delete(visitDocRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedSiteVisitIds.length} site visit(s) deleted.`
        });
        setSelectedSiteVisitIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Batch Delete Failed',
            description: error.message,
        });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAllInTab = (list: SiteVisit[]) => (checked: boolean | 'indeterminate') => {
    const ids = list.map(v => v.id);
    if (checked === true) {
      setSelectedSiteVisitIds(prev => [...new Set([...prev, ...ids])]);
    } else {
      setSelectedSiteVisitIds(prev => prev.filter(id => !ids.includes(id)));
    }
  };

  const handleSelect = (visitId: string, checked: boolean) => {
    setSelectedSiteVisitIds(prev =>
      checked ? [...prev, visitId] : prev.filter(id => id !== visitId)
    );
  };

  const renderTable = (visitList: SiteVisit[]) => {
    const allInTabSelected = visitList.length > 0 && visitList.every(v => selectedSiteVisitIds.includes(v.id));
    const isTabIndeterminate = visitList.some(v => selectedSiteVisitIds.includes(v.id)) && !allInTabSelected;
    const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
    const colSpan = (canManageGlobal ? 1 : 0) + 2 + visibleColumnsCount;

    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              {canManageGlobal && (
                <TableHead className="w-[44px] pl-4">
                  <Checkbox
                    checked={allInTabSelected ? true : isTabIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAllInTab(visitList)}
                    aria-label="Select all site visits in tab"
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
                  Visit Title
                  {getSortIndicator('title')}
                </Button>
              </TableHead>

              {columnVisibility.client && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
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
              )}

              {columnVisibility.project && (
                <TableHead className="py-2.5 hidden lg:table-cell h-9">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                    onClick={() => requestSort('projectName')}
                  >
                    Project
                    {getSortIndicator('projectName')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.members && (
                <TableHead className="py-2.5 hidden lg:table-cell h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
                  Assigned Team
                </TableHead>
              )}

              <TableHead className="py-2.5 h-9">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" 
                  onClick={() => requestSort('date')}
                >
                  Date &amp; Time
                  {getSortIndicator('date')}
                </Button>
              </TableHead>

              {columnVisibility.location && (
                <TableHead className="py-2.5 hidden xl:table-cell h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
                  Location Pin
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
            {visitList.length > 0 ? (
              visitList.map(visit => {
                const isSelected = selectedSiteVisitIds.includes(visit.id);
                const currentUserRole = visit.members?.find(m => m.uid === profile?.uid)?.role;
                const canEdit = currentUserRole === 'owner' || currentUserRole === 'editor' || canManageGlobal;
                const initialLetter = visit.title ? visit.title.charAt(0).toUpperCase() : 'V';

                return (
                  <TableRow 
                    key={visit.id} 
                    data-state={isSelected ? "selected" : undefined}
                    onClick={() => canEdit && router.push(`/site-visit/${visit.id}/edit`)}
                    className={`border-b border-gray-100/80 group transition-colors ${canEdit ? 'cursor-pointer hover:bg-[#f8fbf9]' : ''}`}
                  >
                    {canManageGlobal && (
                      <TableCell className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(checked) => handleSelect(visit.id, !!checked)}
                          aria-label={`Select site visit ${visit.title}`}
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
                            {visit.title}
                          </span>
                          <span className="text-[10px] text-gray-400 md:hidden block truncate max-w-[160px]">
                            {visit.clientName || 'No Client'}
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    {columnVisibility.client && (
                      <TableCell className="py-3 hidden md:table-cell">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                          <Building2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                          <span className="truncate max-w-[150px]">{visit.clientName || <span className="text-gray-400 font-normal">—</span>}</span>
                        </div>
                      </TableCell>
                    )}

                    {columnVisibility.project && (
                      <TableCell className="py-3 hidden lg:table-cell text-xs font-medium text-gray-600">
                        {visit.projectName || <span className="text-gray-400">—</span>}
                      </TableCell>
                    )}

                    {columnVisibility.members && (
                      <TableCell className="py-3 hidden lg:table-cell">
                        <div className="flex items-center -space-x-1.5">
                          {(visit.members || []).slice(0, 3).map(member => (
                            <Avatar key={member.uid} className="h-6 w-6 border-2 border-white text-[10px] bg-emerald-100 text-[#2e5b3e] font-bold">
                              <AvatarFallback>{member.displayName?.charAt(0) || '?'}</AvatarFallback>
                            </Avatar>
                          ))}
                          {visit.members && visit.members.length > 3 && (
                            <div className="h-6 w-6 rounded-full border-2 border-white bg-gray-100 text-gray-600 font-bold text-[9px] flex items-center justify-center">
                              +{visit.members.length - 3}
                            </div>
                          )}
                        </div>
                      </TableCell>
                    )}

                    <TableCell className="py-3 text-xs font-medium text-gray-700">
                      {visit.date ? (
                        <div className="flex items-center gap-1 text-xs">
                          <Calendar className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                          <span>{format(new Date(visit.date), 'MMM dd, yyyy')}{visit.time ? `, ${visit.time}` : ''}</span>
                        </div>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </TableCell>

                    {columnVisibility.location && (
                      <TableCell className="py-3 hidden xl:table-cell" onClick={(e) => e.stopPropagation()}>
                        {visit.latitude && visit.longitude ? (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${visit.latitude},${visit.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#52ab76] hover:underline"
                          >
                            <Compass className="h-3.5 w-3.5" /> View Map
                          </a>
                        ) : visit.mapLocation ? (
                          <a
                            href={visit.mapLocation}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#52ab76] hover:underline"
                          >
                            <Compass className="h-3.5 w-3.5" /> View Link
                          </a>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </TableCell>
                    )}

                    {columnVisibility.status && (
                      <TableCell className="py-3">
                        <Badge 
                          variant="outline" 
                          className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 capitalize ${
                            visit.status === 'completed'
                              ? 'bg-emerald-50 text-[#2e5b3e] border-emerald-200'
                              : visit.status === 'cancelled' || visit.status === 'Deleted'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${
                            visit.status === 'completed' ? 'bg-[#52ab76]' : visit.status === 'cancelled' || visit.status === 'Deleted' ? 'bg-rose-500' : 'bg-blue-500'
                          }`} />
                          {visit.status || 'planned'}
                        </Badge>
                      </TableCell>
                    )}

                    {columnVisibility.createdAt && (
                      <TableCell className="py-3 hidden xl:table-cell text-xs text-gray-500 font-medium">
                        {visit.createdAt ? format(new Date(visit.createdAt), 'MMM dd, yyyy') : 'N/A'}
                      </TableCell>
                    )}

                    <TableCell className="py-3 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {visit.status === 'Deleted' && canManageGlobal && firestore && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              updateDocumentNonBlocking(doc(firestore, 'site-visits', visit.id), { status: 'planned' });
                              toast({ title: 'Site Visit Restored', description: `"${visit.title}" moved back to Planned.` });
                            }}
                            className="h-7 px-2 text-[11px] font-semibold rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 gap-1"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restore
                          </Button>
                        )}
                        {canManageGlobal &&
                          !['completed', 'cancelled', 'closed', 'deleted'].includes(
                            String(visit.status || '').toLowerCase()
                          ) && <ModuleRemindButton module="siteVisits" itemId={visit.id} compact />}
                        {canEdit && (
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-7 w-7 rounded-lg text-gray-400 hover:text-[#52ab76] hover:bg-emerald-50 opacity-80 group-hover:opacity-100 transition-all"
                            onClick={() => router.push(`/site-visit/${visit.id}/edit`)}
                            title="Edit Site Visit"
                          >
                            <Pencil className="h-3.5 w-3.5" />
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
                      <MapPin className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-gray-900">No site visits found</p>
                      <p className="text-xs text-gray-500">
                        {searchTerm ? 'No site visits match your search filter.' : 'No site visits scheduled yet.'}
                      </p>
                    </div>
                    {canCreate && !searchTerm && (
                      <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                        <Link href="/site-visit/new">
                          <Plus className="mr-1 h-3.5 w-3.5" /> Create Site Visit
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

  const numSelected = selectedSiteVisitIds.length;

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <PageHeroBanner
        title="Site Visits"
        subtitle="Track and manage field site visits, location pins, and personnel assignments."
        badge={`${visibleSiteVisits?.length || 0} Total`}
        icon={<MapPin className="h-5 w-5" />}
        actions={
          <>
            {canManageGlobal && plannedVisits.length > 0 && (
              <ModuleRemindButton module="siteVisits" pendingCount={plannedVisits.length} />
            )}
            {canCreate && (
              <Button asChild className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all">
                <Link href="/site-visit/new">
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Create Site Visit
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
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Visits</p>
              <p className="text-xl font-bold text-gray-900">{visibleSiteVisits.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <MapPin className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-blue-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Planned Visits</p>
              <p className="text-xl font-bold text-blue-700">{plannedVisits.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <Calendar className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Completed Visits</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{completedVisits.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-rose-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Cancelled Visits</p>
              <p className="text-xl font-bold text-rose-700">{cancelledVisits.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
              <XCircle className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Batch Action Toolbar */}
      {canManageGlobal && numSelected > 0 && (
        <div className="flex items-center justify-between bg-emerald-50/80 border border-emerald-200/80 px-4 py-2.5 rounded-xl shadow-2xs">
          <div className="flex items-center gap-2">
            <Badge className="bg-[#52ab76] text-white font-bold rounded-md px-2 py-0.5 text-xs">
              {numSelected} Selected
            </Badge>
            <span className="text-xs font-semibold text-[#2e5b3e]">
              Site visit{numSelected > 1 ? 's' : ''} selected for batch management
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
                  <MapPin className="h-3.5 w-3.5" />
                  All Visits
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-gray-100 text-gray-700">
                    {nonDeletedVisits.length}
                  </Badge>
                </TabsTrigger>

                <TabsTrigger value="planned" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Calendar className="h-3.5 w-3.5" />
                  Planned
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-blue-50 text-blue-700">
                    {plannedVisits.length}
                  </Badge>
                </TabsTrigger>

                <TabsTrigger value="completed" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Completed
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {completedVisits.length}
                  </Badge>
                </TabsTrigger>

                <TabsTrigger value="cancelled" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <XCircle className="h-3.5 w-3.5" />
                  Cancelled
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-rose-50 text-rose-700">
                    {cancelledVisits.length}
                  </Badge>
                </TabsTrigger>

                <TabsTrigger value="deleted" className="data-[state=active]:bg-white data-[state=active]:text-rose-700 data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Trash2 className="h-3.5 w-3.5" />
                  Deleted
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-rose-50 text-rose-700">
                    {deletedVisits.length}
                  </Badge>
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    placeholder="Search title, client, project, team..."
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
                        onCheckedChange={(value) => setColumnVisibility(prev => ({ ...prev, [key]: !!value }))}
                      >
                        {key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="all" className="m-0">
              {renderTable(nonDeletedVisits)}
            </TabsContent>

            <TabsContent value="planned" className="m-0">
              {renderTable(plannedVisits)}
            </TabsContent>

            <TabsContent value="completed" className="m-0">
              {renderTable(completedVisits)}
            </TabsContent>

            <TabsContent value="cancelled" className="m-0">
              {renderTable(cancelledVisits)}
            </TabsContent>

            <TabsContent value="deleted" className="m-0">
              {renderTable(deletedVisits)}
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
              Are you sure you want to permanently delete {numSelected} selected site visit{numSelected > 1 ? 's' : ''}? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg text-xs font-semibold">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white">
              Delete Visits
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
