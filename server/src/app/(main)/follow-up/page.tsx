'use client';

import { isAssignedToRecord } from '@/lib/access-filter';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Search,
  Plus,
  FilterX,
  PhoneForwarded,
  CheckCircle2,
  Clock,
  XCircle,
  Trash2,
  ArrowUp,
  ArrowDown,
  Building2,
  User,
  ThumbsUp,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { FollowUp, FollowUpStatus, FollowUpResponse } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { format, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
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

const statusStyles: Record<FollowUpStatus, string> = {
  'In Progress': 'bg-amber-50 text-amber-800 border-amber-200',
  Awarded: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Cancelled: 'bg-red-50 text-red-700 border-red-200',
};

const responseStyles: Record<FollowUpResponse, string> = {
  Positive: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Negative: 'bg-red-50 text-red-700 border-red-200',
  Neither: 'bg-gray-50 text-gray-600 border-gray-200',
};

export default function FollowUpPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { profile } = useAuth();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('in-progress');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  type SortableKey = keyof FollowUp;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' }>({
    key: 'createdAt',
    direction: 'descending',
  });

  const followUpsCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'follow-ups') : null),
    [firestore]
  );
  const { data: rawFollowUps, isLoading } = useCollection<FollowUp>(followUpsCollection);

  const followUps = useMemo(() => {
    if (!rawFollowUps || !profile) return [];
    return rawFollowUps.filter((f) => isAssignedToRecord(f, profile));
  }, [rawFollowUps, profile]);

  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey) => {
    if (sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending' ? (
      <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" />
    ) : (
      <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />
    );
  };

  const filteredAndSortedFollowUps = useMemo(() => {
    if (!followUps) return [];
    let result = [...followUps];

    if (startDate && endDate) {
      try {
        const range = {
          start: startOfDay(new Date(startDate)),
          end: endOfDay(new Date(endDate)),
        };
        result = result.filter((f) => {
          const d = new Date(f.createdAt);
          return !isNaN(d.getTime()) && isWithinInterval(d, range);
        });
      } catch (e) {
        console.error('Invalid date range', e);
      }
    }

    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(
        (f) =>
          (f.title || '').toLowerCase().includes(lower) ||
          (f.leadName || '').toLowerCase().includes(lower) ||
          (f.companyName || '').toLowerCase().includes(lower) ||
          (f.enquiryTitle || '').toLowerCase().includes(lower) ||
          (f.clientResponse || '').toLowerCase().includes(lower) ||
          (f.assignedToName || '').toLowerCase().includes(lower)
      );
    }

    result.sort((a, b) => {
      const aValue = String(a[sortConfig.key] || '').toLowerCase();
      const bValue = String(b[sortConfig.key] || '').toLowerCase();
      if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
      return 0;
    });

    return result;
  }, [followUps, searchTerm, sortConfig, startDate, endDate]);

  const { inProgress, awarded, cancelled } = useMemo(() => {
    return {
      inProgress: filteredAndSortedFollowUps.filter((f) => f.status === 'In Progress'),
      awarded: filteredAndSortedFollowUps.filter((f) => f.status === 'Awarded'),
      cancelled: filteredAndSortedFollowUps.filter((f) => f.status === 'Cancelled'),
    };
  }, [filteredAndSortedFollowUps]);

  const positiveCount = useMemo(
    () => (followUps || []).filter((f) => f.clientResponse === 'Positive').length,
    [followUps]
  );

  const handleSelectAll = (list: FollowUp[]) => (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedIds(list.map((f) => f.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((item) => item !== id)));
  };

  const handleBatchDelete = async () => {
    if (!firestore || selectedIds.length === 0) return;
    const batch = writeBatch(firestore);
    selectedIds.forEach((id) => {
      batch.delete(doc(firestore, 'follow-ups', id));
    });

    try {
      await batch.commit();
      toast({ title: 'Success', description: `${selectedIds.length} follow-up record(s) deleted.` });
      setSelectedIds([]);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setStartDate('');
    setEndDate('');
    setSortConfig({ key: 'createdAt', direction: 'descending' });
  };

  const hasActiveFilters = Boolean(searchTerm || startDate || endDate);

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-44 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const renderTable = (data: FollowUp[]) => {
    const colSpan = canManage ? 8 : 7;
    const allInTabSelected = data.length > 0 && data.every((f) => selectedIds.includes(f.id));
    const isTabIndeterminate = data.some((f) => selectedIds.includes(f.id)) && !allInTabSelected;

    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              {canManage && (
                <TableHead className="w-[46px] py-2.5 pl-5 h-9">
                  <Checkbox
                    checked={allInTabSelected ? true : isTabIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAll(data)}
                  />
                </TableHead>
              )}
              <TableHead className={canManage ? 'py-2.5 h-9' : 'py-2.5 pl-5 h-9'}>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('title')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Enquiry / Subject
                  {getSortIndicator('title')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 hidden md:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                Type
              </TableHead>
              <TableHead className="py-2.5 h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('leadName')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Client & Company
                  {getSortIndicator('leadName')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 hidden lg:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                Follow up by
              </TableHead>
              <TableHead className="py-2.5 hidden md:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                Response
              </TableHead>
              <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                Status
              </TableHead>
              <TableHead className="py-2.5 pr-5 text-right h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('createdAt')}
                  className="hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Created At
                  {getSortIndicator('createdAt')}
                </Button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length > 0 ? (
              data.map((f) => (
                <TableRow
                  key={f.id}
                  data-state={selectedIds.includes(f.id) ? 'selected' : ''}
                  onClick={() => router.push(`/follow-up/${f.id}/edit`)}
                  className="cursor-pointer hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80 group"
                >
                  {canManage && (
                    <TableCell className="py-3 pl-5" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.includes(f.id)}
                        onCheckedChange={(v) => handleSelect(f.id, !!v)}
                      />
                    </TableCell>
                  )}
                  <TableCell className={canManage ? 'py-3' : 'py-3 pl-5'}>
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                        {(f.title || 'F').charAt(0).toUpperCase()}
                      </div>
                      <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors">
                        {f.title}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-3 hidden md:table-cell">
                    <Badge
                      variant="outline"
                      className="text-[10px] font-semibold bg-emerald-50/80 text-emerald-800 border border-emerald-200/60 px-2.5 py-0.5 rounded-full"
                    >
                      {f.type}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-3">
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold text-gray-800">{f.leadName || 'No Client'}</span>
                      <div className="flex items-center gap-1 text-[11px] text-gray-500">
                        <Building2 className="h-3 w-3 text-gray-400 shrink-0" />
                        <span>{f.companyName || 'Individual'}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="py-3 hidden lg:table-cell text-xs text-gray-700 font-medium">
                    <div className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-[#52ab76] shrink-0" />
                      <span>{f.assignedToName}</span>
                    </div>
                  </TableCell>
                  <TableCell className="py-3 hidden md:table-cell">
                    {f.clientResponse ? (
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10px] font-semibold px-2.5 py-0.5 rounded-full',
                          responseStyles[f.clientResponse]
                        )}
                      >
                        {f.clientResponse}
                      </Badge>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </TableCell>
                  <TableCell className="py-3">
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[10px] font-semibold px-2.5 py-0.5 rounded-full',
                        statusStyles[f.status]
                      )}
                    >
                      {f.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-3 pr-5 text-right text-xs text-gray-500 font-medium">
                    {f.createdAt ? format(new Date(f.createdAt), 'MMM dd, yyyy') : 'N/A'}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-center py-10">
                  <div className="flex flex-col items-center justify-center space-y-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                      <PhoneForwarded className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-gray-900">No follow-ups found</p>
                      <p className="text-xs text-gray-500">
                        {hasActiveFilters
                          ? 'No follow-ups match your filter criteria in this category.'
                          : 'Get started by logging a follow-up activity.'}
                      </p>
                    </div>
                    {!hasActiveFilters && (
                      <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                        <Link href="/follow-up/new">
                          <Plus className="mr-1 h-3.5 w-3.5" /> Create Follow up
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

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Follow-up Queue</h1>
            <Badge
              variant="outline"
              className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80"
            >
              {followUps?.length || 0} Total
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Track and manage follow-up actions with your prospects and active enquiries.
          </p>
        </div>

        <Button
          asChild
          className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
        >
          <Link href="/follow-up/new">
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Create Follow up
          </Link>
        </Button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">In Progress</p>
              <p className="text-xl font-bold text-gray-900">{inProgress.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
              <Clock className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Awarded</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{awarded.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-cyan-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Positive Response</p>
              <p className="text-xl font-bold text-cyan-700">{positiveCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-cyan-50 text-cyan-600">
              <ThumbsUp className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Cancelled</p>
              <p className="text-xl font-bold text-indigo-700">{cancelled.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <XCircle className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {canManage && selectedIds.length > 0 && (
        <div className="flex items-center justify-between bg-[#edf6f0]/80 px-4 py-2.5 rounded-xl border border-emerald-200 animate-in fade-in slide-in-from-top-1">
          <span className="text-xs font-bold text-[#2e5b3e]">{selectedIds.length} follow-up record(s) selected</span>
          <Button variant="destructive" size="sm" className="h-8 rounded-lg text-xs" onClick={() => setShowBatchDeleteConfirm(true)}>
            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete Selected
          </Button>
        </div>
      )}

      {/* Main Table Card */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v);
            setSelectedIds([]);
          }}
        >
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto">
                <TabsTrigger
                  value="in-progress"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  <Clock className="h-3.5 w-3.5" />
                  In Progress
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {inProgress.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger
                  value="awarded"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Awarded
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {awarded.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger
                  value="cancelled"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancelled
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {cancelled.length}
                  </Badge>
                </TabsTrigger>
              </TabsList>

              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-8.5 w-36 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                  title="From Date"
                />
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-8.5 w-36 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                  title="To Date"
                />
                <div className="relative flex-1 sm:flex-none sm:w-56">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    placeholder="Search client, company, enquiry..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8.5 h-8.5 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                  />
                </div>
                {hasActiveFilters && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleResetFilters}
                    className="h-8.5 rounded-lg text-xs gap-1.5 border-gray-200 text-gray-600"
                  >
                    <FilterX className="h-3.5 w-3.5" /> Clear
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="in-progress" className="m-0">
              {renderTable(inProgress)}
            </TabsContent>
            <TabsContent value="awarded" className="m-0">
              {renderTable(awarded)}
            </TabsContent>
            <TabsContent value="cancelled" className="m-0">
              {renderTable(cancelled)}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {selectedIds.length} follow-up record(s). This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: 'destructive' })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
