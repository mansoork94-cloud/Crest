'use client';

import { isAssignedToRecord } from '@/lib/access-filter';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Search,
  Plus,
  FilterX,
  Trash2,
  ArrowUp,
  ArrowDown,
  Building2,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Clock,
  User,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Enquiry } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { format, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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

export default function EnquiryPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { profile } = useAuth();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  type SortableKey = keyof Enquiry;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' }>({
    key: 'createdAt',
    direction: 'descending',
  });

  const enquiriesCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'enquiries') : null),
    [firestore]
  );
  const { data: rawEnquiries, isLoading } = useCollection<Enquiry>(enquiriesCollection);

  const enquiries = useMemo(() => {
    if (!rawEnquiries || !profile) return [];
    return rawEnquiries.filter((e) => isAssignedToRecord(e, profile));
  }, [rawEnquiries, profile]);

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

  const filteredAndSortedEnquiries = useMemo(() => {
    if (!enquiries) return [];
    let result = [...enquiries];

    if (startDate && endDate) {
      try {
        const range = {
          start: startOfDay(new Date(startDate)),
          end: endOfDay(new Date(endDate)),
        };
        result = result.filter((e) => {
          const d = new Date(e.createdAt);
          return !isNaN(d.getTime()) && isWithinInterval(d, range);
        });
      } catch (e) {
        console.error('Invalid date range', e);
      }
    }

    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(
        (e) =>
          (e.title || '').toLowerCase().includes(lower) ||
          (e.prospectName || '').toLowerCase().includes(lower) ||
          (e.companyName || '').toLowerCase().includes(lower) ||
          (e.assignedToName || '').toLowerCase().includes(lower)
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
  }, [enquiries, searchTerm, sortConfig, startDate, endDate]);

  const newEnquiries = useMemo(
    () => filteredAndSortedEnquiries.filter((e) => (e.status || '').toLowerCase() === 'new'),
    [filteredAndSortedEnquiries]
  );
  const inProgressEnquiries = useMemo(
    () =>
      filteredAndSortedEnquiries.filter(
        (e) => !['new', 'closed', 'converted', 'won', 'completed'].includes((e.status || '').toLowerCase())
      ),
    [filteredAndSortedEnquiries]
  );
  const closedEnquiries = useMemo(
    () =>
      filteredAndSortedEnquiries.filter((e) =>
        ['closed', 'converted', 'won', 'completed'].includes((e.status || '').toLowerCase())
      ),
    [filteredAndSortedEnquiries]
  );

  const urgentCount = useMemo(
    () => (enquiries || []).filter((e) => e.priority === 'Urgent' || e.priority === 'High').length,
    [enquiries]
  );

  const handleSelectAll = (list: Enquiry[]) => (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedIds(list.map((e) => e.id));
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
      batch.delete(doc(firestore, 'enquiries', id));
    });

    try {
      await batch.commit();
      toast({ title: 'Success', description: `${selectedIds.length} enquiry record(s) deleted.` });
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

  const renderTable = (list: Enquiry[]) => {
    const colSpan = canManage ? 7 : 6;
    const allSelected = list.length > 0 && list.every((e) => selectedIds.includes(e.id));
    const isIndeterminate = list.some((e) => selectedIds.includes(e.id)) && !allSelected;

    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              {canManage && (
                <TableHead className="w-[46px] py-2.5 pl-5 h-9">
                  <Checkbox
                    checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAll(list)}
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
                  Enquiry Topic
                  {getSortIndicator('title')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('prospectName')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Prospect & Company
                  {getSortIndicator('prospectName')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 hidden md:table-cell h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('priority')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Priority
                  {getSortIndicator('priority')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 hidden lg:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                Assigned To
              </TableHead>
              <TableHead className="py-2.5 h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('status')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Status
                  {getSortIndicator('status')}
                </Button>
              </TableHead>
              <TableHead className="py-2.5 pr-5 text-right h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('createdAt')}
                  className="hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Date Received
                  {getSortIndicator('createdAt')}
                </Button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.length > 0 ? (
              list.map((enquiry) => (
                <TableRow
                  key={enquiry.id}
                  data-state={selectedIds.includes(enquiry.id) ? 'selected' : ''}
                  onClick={() => router.push(`/enquiry/${enquiry.id}`)}
                  className="cursor-pointer hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80 group"
                >
                  {canManage && (
                    <TableCell className="py-3 pl-5" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.includes(enquiry.id)}
                        onCheckedChange={(v) => handleSelect(enquiry.id, !!v)}
                      />
                    </TableCell>
                  )}
                  <TableCell className={canManage ? 'py-3' : 'py-3 pl-5'}>
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                        {(enquiry.title || 'E').charAt(0).toUpperCase()}
                      </div>
                      <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors">
                        {enquiry.title}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-3">
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold text-gray-800">{enquiry.prospectName}</span>
                      <div className="flex items-center gap-1 text-[11px] text-gray-500">
                        <Building2 className="h-3 w-3 text-gray-400 shrink-0" />
                        <span>{enquiry.companyName || 'Individual'}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="py-3 hidden md:table-cell">
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[10px] font-semibold px-2.5 py-0.5 rounded-full',
                        enquiry.priority === 'Urgent'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : enquiry.priority === 'High'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-emerald-50/80 text-emerald-800 border-emerald-200/60'
                      )}
                    >
                      {enquiry.priority}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-3 hidden lg:table-cell text-xs text-gray-700 font-medium">
                    {enquiry.assignedToName ? (
                      <div className="flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-[#52ab76] shrink-0" />
                        <span>{enquiry.assignedToName}</span>
                      </div>
                    ) : (
                      <span className="italic text-gray-400">Unassigned</span>
                    )}
                  </TableCell>
                  <TableCell className="py-3">
                    <Badge
                      variant="outline"
                      className="text-[10px] font-semibold bg-[#edf6f0] text-[#2e5b3e] border-emerald-200/60 px-2.5 py-0.5 rounded-full"
                    >
                      {enquiry.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-3 pr-5 text-right text-xs text-gray-500 font-medium">
                    {enquiry.createdAt ? format(new Date(enquiry.createdAt), 'MMM dd, yyyy') : 'N/A'}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-center py-10">
                  <div className="flex flex-col items-center justify-center space-y-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                      <Search className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-gray-900">No enquiries found</p>
                      <p className="text-xs text-gray-500">
                        {hasActiveFilters
                          ? 'No enquiries match your current filter criteria.'
                          : 'Get started by creating your first sales enquiry.'}
                      </p>
                    </div>
                    {!hasActiveFilters && (
                      <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                        <Link href="/enquiry/new">
                          <Plus className="mr-1 h-3.5 w-3.5" /> Create Enquiry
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
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Enquiries</h1>
            <Badge
              variant="outline"
              className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80"
            >
              {enquiries?.length || 0} Total
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Track initial interests, service requests, and technical discovery queries.
          </p>
        </div>

        <Button
          asChild
          className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
        >
          <Link href="/enquiry/new">
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Create Enquiry
          </Link>
        </Button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">New Enquiries</p>
              <p className="text-xl font-bold text-gray-900">{newEnquiries.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">In Progress</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{inProgressEnquiries.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <Clock className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-cyan-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Closed / Won</p>
              <p className="text-xl font-bold text-cyan-700">{closedEnquiries.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-cyan-50 text-cyan-600">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">High / Urgent</p>
              <p className="text-xl font-bold text-indigo-700">{urgentCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <AlertCircle className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {canManage && selectedIds.length > 0 && (
        <div className="flex items-center justify-between bg-[#edf6f0]/80 px-4 py-2.5 rounded-xl border border-emerald-200 animate-in fade-in slide-in-from-top-1">
          <span className="text-xs font-bold text-[#2e5b3e]">{selectedIds.length} enquiry record(s) selected</span>
          <Button variant="destructive" size="sm" className="h-8 rounded-lg text-xs" onClick={() => setShowBatchDeleteConfirm(true)}>
            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete Selected
          </Button>
        </div>
      )}

      {/* Main Table Card */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs defaultValue="all" onValueChange={() => setSelectedIds([])}>
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto">
                <TabsTrigger
                  value="all"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  All
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {filteredAndSortedEnquiries.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger
                  value="new"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  New
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {newEnquiries.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger
                  value="in-progress"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  <Clock className="h-3.5 w-3.5" />
                  In Progress
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {inProgressEnquiries.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger
                  value="closed"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Closed
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {closedEnquiries.length}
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
                    placeholder="Search topic, prospect, company..."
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
            <TabsContent value="all" className="m-0">
              {renderTable(filteredAndSortedEnquiries)}
            </TabsContent>
            <TabsContent value="new" className="m-0">
              {renderTable(newEnquiries)}
            </TabsContent>
            <TabsContent value="in-progress" className="m-0">
              {renderTable(inProgressEnquiries)}
            </TabsContent>
            <TabsContent value="closed" className="m-0">
              {renderTable(closedEnquiries)}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {selectedIds.length} enquiry record(s). This action cannot be undone.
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
