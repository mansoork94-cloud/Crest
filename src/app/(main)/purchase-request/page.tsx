'use client';

import { isAssignedToRecord } from '@/lib/access-filter';

import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { 
  Plus, 
  Trash2, 
  Columns, 
  Search, 
  ShoppingBag, 
  Clock, 
  CheckCircle2, 
  PackageCheck,
  Building2,
  User,
  ArrowRight
} from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, query, where, doc, writeBatch } from 'firebase/firestore';
import type { PurchaseRequest, PurchaseRequestStatus } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const statusBadgeStyles: Record<PurchaseRequestStatus, string> = {
  Pending: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/60',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/60',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800/60',
  Ordered: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800/60',
  Completed: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700',
};

export default function PurchaseRequestPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();
  const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  
  const [columnVisibility, setColumnVisibility] = useState({
    project: true,
    status: true,
    requestedBy: true,
    lastUpdated: true,
  });

  const requestsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    return collection(firestore, 'purchase-requests');
  }, [firestore, profile]);

  const { data: rawRequests, isLoading: isRequestsLoading } = useCollection<PurchaseRequest>(requestsQuery);

  const requests = useMemo(() => {
    if (!rawRequests || !profile) return [];
    return rawRequests.filter(req => isAssignedToRecord(req, profile));
  }, [rawRequests, profile]);
  
  const isLoading = isAuthLoading || isRequestsLoading;

  const sortedRequests = useMemo(() => {
    if (!requests) return [];
    return [...requests].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [requests]);

  const pendingCount = useMemo(() => sortedRequests.filter(r => r.status === 'Pending').length, [sortedRequests]);
  const approvedOrderedCount = useMemo(() => sortedRequests.filter(r => r.status === 'Approved' || r.status === 'Ordered').length, [sortedRequests]);
  const completedCount = useMemo(() => sortedRequests.filter(r => r.status === 'Completed').length, [sortedRequests]);

  const filteredRequests = useMemo(() => {
    return sortedRequests.filter(request => {
      const matchesSearch = 
        !searchTerm ||
        request.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (request.projectName && request.projectName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (request.requestedByName && request.requestedByName.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchesStatus = 
        statusFilter === 'all' ||
        (statusFilter === 'pending' && request.status === 'Pending') ||
        (statusFilter === 'approved_ordered' && (request.status === 'Approved' || request.status === 'Ordered')) ||
        (statusFilter === 'completed' && request.status === 'Completed') ||
        (statusFilter === 'rejected' && request.status === 'Rejected');

      return matchesSearch && matchesStatus;
    });
  }, [sortedRequests, searchTerm, statusFilter]);

  const canManageRequests = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const canCreateRequest = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'project staff'].includes(profile.role);
  }, [profile]);

  const handleBatchDelete = async () => {
    if (!firestore || selectedRequestIds.length === 0) return;

    const batch = writeBatch(firestore);
    selectedRequestIds.forEach(requestId => {
      const requestDocRef = doc(firestore, 'purchase-requests', requestId);
      batch.delete(requestDocRef);
    });

    try {
      await batch.commit();
      toast({
        title: 'Batch Delete Successful',
        description: `${selectedRequestIds.length} request(s) have been deleted.`
      });
      setSelectedRequestIds([]);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Batch Delete Failed',
        description: error.message,
      });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedRequestIds(filteredRequests.map(r => r.id));
    } else {
      setSelectedRequestIds([]);
    }
  };

  const handleSelect = (requestId: string, checked: boolean) => {
    setSelectedRequestIds(prev =>
      checked ? [...prev, requestId] : prev.filter(id => id !== requestId)
    );
  };

  const numSelected = selectedRequestIds.length;
  const allSelected = filteredRequests.length > 0 && numSelected === filteredRequests.length;
  const isIndeterminate = numSelected > 0 && numSelected < filteredRequests.length;

  const visibleColumns = Object.keys(columnVisibility).filter(key => columnVisibility[key as keyof typeof columnVisibility]);
  const colSpan = (canManageRequests ? 2 : 1) + visibleColumns.length;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-56 rounded-xl" />
          <Skeleton className="h-9 w-36 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-foreground">
              Purchase Requests
            </h1>
            <Badge variant="outline" className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80">
              {sortedRequests.length} Total
            </Badge>
          </div>
          <p className="text-xs text-gray-500 dark:text-muted-foreground mt-0.5">
            {canManageRequests 
              ? 'Review, approve, and manage project material and procurement requests.' 
              : 'Track, view, and submit technical material and procurement requisitions.'}
          </p>
        </div>

        {canCreateRequest && (
          <Button asChild className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all">
            <Link href="/purchase-request/new">
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Create Request
            </Link>
          </Button>
        )}
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white dark:bg-card dark:border-border">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Requisitions</p>
              <p className="text-xl font-bold text-gray-900 dark:text-foreground">{sortedRequests.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76] dark:bg-emerald-950/50">
              <ShoppingBag className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-amber-200 transition-colors bg-white dark:bg-card dark:border-border">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Pending Approval</p>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{pendingCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50">
              <Clock className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-blue-200 transition-colors bg-white dark:bg-card dark:border-border">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Approved & Ordered</p>
              <p className="text-xl font-bold text-blue-600 dark:text-blue-400">{approvedOrderedCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white dark:bg-card dark:border-border">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Fulfilled / Completed</p>
              <p className="text-xl font-bold text-[#2e5b3e] dark:text-emerald-400">{completedCount}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e] dark:bg-emerald-950/50">
              <PackageCheck className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Batch Selection Banner */}
      {canManageRequests && numSelected > 0 && (
        <div className="flex items-center justify-between px-4 py-2.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 rounded-xl text-emerald-900 dark:text-emerald-200 shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-[#52ab76]" />
            <span className="text-xs font-semibold">
              {numSelected} request{numSelected > 1 ? 's' : ''} selected
            </span>
          </div>
          <Button 
            variant="destructive" 
            size="sm" 
            onClick={() => setShowBatchDeleteConfirm(true)}
            className="h-8 rounded-lg text-xs font-semibold px-3"
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Delete Selected
          </Button>
        </div>
      )}

      {/* Main Table Card */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white dark:bg-card dark:border-border">
        {/* Header with Filters & Search */}
        <CardHeader className="bg-[#fafcfb] dark:bg-muted/20 border-b border-gray-100 dark:border-border py-3.5 px-4 sm:px-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Status Filter Tabs */}
            <Tabs value={statusFilter} onValueChange={setStatusFilter} className="w-full md:w-auto">
              <TabsList className="bg-gray-100/70 dark:bg-muted p-1 rounded-xl h-9 border border-gray-200/50 dark:border-border w-full sm:w-auto grid grid-cols-4 sm:flex">
                <TabsTrigger value="all" className="data-[state=active]:bg-white dark:data-[state=active]:bg-card data-[state=active]:text-[#2e5b3e] dark:data-[state=active]:text-emerald-400 data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 transition-all">
                  All
                  <Badge variant="secondary" className="ml-1 h-4 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">{sortedRequests.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="pending" className="data-[state=active]:bg-white dark:data-[state=active]:bg-card data-[state=active]:text-[#2e5b3e] dark:data-[state=active]:text-emerald-400 data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 transition-all">
                  Pending
                  {pendingCount > 0 && <Badge variant="secondary" className="ml-1 h-4 px-1.5 text-[10px] font-extrabold rounded-full bg-amber-50 text-amber-700">{pendingCount}</Badge>}
                </TabsTrigger>
                <TabsTrigger value="approved_ordered" className="data-[state=active]:bg-white dark:data-[state=active]:bg-card data-[state=active]:text-[#2e5b3e] dark:data-[state=active]:text-emerald-400 data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 transition-all">
                  Active
                  {approvedOrderedCount > 0 && <Badge variant="secondary" className="ml-1 h-4 px-1.5 text-[10px] font-extrabold rounded-full bg-blue-50 text-blue-700">{approvedOrderedCount}</Badge>}
                </TabsTrigger>
                <TabsTrigger value="completed" className="data-[state=active]:bg-white dark:data-[state=active]:bg-card data-[state=active]:text-[#2e5b3e] dark:data-[state=active]:text-emerald-400 data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 transition-all">
                  Completed
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {/* Search and Column Controls */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search requests, projects..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 h-8.5 text-xs rounded-lg border-gray-200 dark:border-border bg-white dark:bg-card"
                />
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8.5 text-xs rounded-lg border-gray-200 dark:border-border font-medium px-2.5">
                    <Columns className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
                    Columns
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="rounded-xl">
                  <DropdownMenuLabel className="text-xs">Toggle columns</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {Object.keys(columnVisibility).map((key) => (
                    <DropdownMenuCheckboxItem
                      key={key}
                      className="capitalize text-xs rounded-lg"
                      checked={columnVisibility[key as keyof typeof columnVisibility]}
                      onCheckedChange={(value) =>
                        setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                      }
                    >
                      {key.replace(/([A-Z])/g, ' $1')}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </CardHeader>

        {/* Table Content */}
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80 dark:border-emerald-900/50">
                <TableRow className="hover:bg-transparent border-none">
                  {canManageRequests && (
                    <TableHead className="w-[45px] py-2.5 pl-4 pr-0 h-9">
                      <Checkbox
                        checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                        onCheckedChange={handleSelectAll}
                        aria-label="Select all requests"
                      />
                    </TableHead>
                  )}
                  <TableHead className="py-2.5 pl-5 h-9 text-[#2e5b3e] dark:text-emerald-400 font-bold text-[11px] uppercase tracking-wider">
                    Request Title
                  </TableHead>
                  {columnVisibility.project && (
                    <TableHead className="py-2.5 h-9 text-[#2e5b3e] dark:text-emerald-400 font-bold text-[11px] uppercase tracking-wider">
                      Project
                    </TableHead>
                  )}
                  {columnVisibility.status && (
                    <TableHead className="py-2.5 h-9 text-[#2e5b3e] dark:text-emerald-400 font-bold text-[11px] uppercase tracking-wider">
                      Status
                    </TableHead>
                  )}
                  {columnVisibility.requestedBy && (
                    <TableHead className="py-2.5 h-9 text-[#2e5b3e] dark:text-emerald-400 font-bold text-[11px] uppercase tracking-wider">
                      Requested By
                    </TableHead>
                  )}
                  {columnVisibility.lastUpdated && (
                    <TableHead className="py-2.5 pr-5 h-9 text-[#2e5b3e] dark:text-emerald-400 font-bold text-[11px] uppercase tracking-wider text-right">
                      Last Updated
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRequests.length > 0 ? (
                  filteredRequests.map(request => (
                    <TableRow 
                      key={request.id}
                      data-state={selectedRequestIds.includes(request.id) ? "selected" : ""}
                      onClick={(e) => {
                        const target = e.target as HTMLElement;
                        if (target.closest('[role="checkbox"]') || target.closest('button')) return;
                        router.push(`/purchase-request/${request.id}`);
                      }}
                      className="cursor-pointer hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition-colors border-b border-gray-100 dark:border-border/60"
                    >
                      {canManageRequests && (
                        <TableCell className="py-3 pl-4 pr-0" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={selectedRequestIds.includes(request.id)}
                            onCheckedChange={(checked) => handleSelect(request.id, !!checked)}
                            aria-label={`Select request "${request.title}"`}
                          />
                        </TableCell>
                      )}
                      <TableCell className="py-3 pl-5">
                        <div className="flex flex-col">
                          <span className="font-bold text-xs sm:text-sm text-gray-900 dark:text-foreground hover:text-[#52ab76] transition-colors line-clamp-1">
                            {request.title}
                          </span>
                          {request.description && (
                            <span className="text-[11px] text-gray-500 dark:text-muted-foreground line-clamp-1 mt-0.5">
                              {request.description}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      {columnVisibility.project && (
                        <TableCell className="py-3">
                          {request.projectName ? (
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-gray-100/70 dark:bg-muted text-[11px] font-medium text-gray-700 dark:text-gray-300">
                              <Building2 className="h-3 w-3 text-muted-foreground" />
                              <span className="truncate max-w-[160px]">{request.projectName}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">General</span>
                          )}
                        </TableCell>
                      )}
                      {columnVisibility.status && (
                        <TableCell className="py-3">
                          <Badge variant="outline" className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${statusBadgeStyles[request.status]}`}>
                            {request.status}
                          </Badge>
                        </TableCell>
                      )}
                      {columnVisibility.requestedBy && (
                        <TableCell className="py-3 text-xs text-gray-600 dark:text-gray-300 font-medium">
                          <div className="flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>{request.requestedByName || 'Staff Member'}</span>
                          </div>
                        </TableCell>
                      )}
                      {columnVisibility.lastUpdated && (
                        <TableCell className="py-3 pr-5 text-right text-xs text-gray-500 dark:text-muted-foreground">
                          {formatDistanceToNow(new Date(request.updatedAt), { addSuffix: true })}
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={colSpan} className="text-center py-12">
                      <div className="flex flex-col items-center justify-center space-y-2.5">
                        <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76] dark:bg-emerald-950/50">
                          <ShoppingBag className="h-6 w-6" />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold text-gray-900 dark:text-foreground">No purchase requests found</p>
                          <p className="text-xs text-gray-500 dark:text-muted-foreground">
                            {searchTerm || statusFilter !== 'all' 
                              ? 'No requisitions match your current search or filter criteria.' 
                              : 'Initiate a new purchase request to submit items for approval.'}
                          </p>
                        </div>
                        {canCreateRequest && !searchTerm && statusFilter === 'all' && (
                          <Button asChild size="sm" className="rounded-lg text-xs mt-2 bg-[#52ab76] hover:bg-[#439663] text-white">
                            <Link href="/purchase-request/new">
                              <Plus className="mr-1 h-3.5 w-3.5" /> Create Request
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
        </CardContent>
      </Card>
      
      {/* Batch Delete Confirmation Modal */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-headline text-lg">Confirm Batch Deletion</AlertDialogTitle>
            <AlertDialogDescription className="text-xs sm:text-sm">
              This action will permanently delete <strong className="text-foreground">{numSelected}</strong> selected purchase request(s). This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl text-xs">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="bg-destructive hover:bg-destructive/90 rounded-xl text-xs">
              Delete Requests
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
