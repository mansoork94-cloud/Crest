'use client';

import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { LeaveRequest, LeaveRequestStatus } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from "@/components/ui/badge";
import { useRouter } from 'next/navigation';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Trash2, CalendarDays, ArrowLeft, Clock, CheckCircle2, XCircle } from 'lucide-react';
import Link from 'next/link';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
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

const statusColors: Record<LeaveRequestStatus, string> = {
    Pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Approved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Rejected: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};

export default function ManageLeavesPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const { toast } = useToast();
    const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

    const leaveRequestsCollection = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'leave-requests');
    }, [firestore]);
    const { data: leaveRequests, isLoading: isLeavesLoading } = useCollection<LeaveRequest>(leaveRequestsCollection);
    
    const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);
    const isLoading = isAuthLoading || isLeavesLoading;

    const sortedLeaveRequests = useMemo(() => {
        if (!leaveRequests) return [];
        return [...leaveRequests].sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
    }, [leaveRequests]);
    
    useEffect(() => {
      if (!isLoading && !canManage) {
        router.push('/dashboard');
      }
    }, [isLoading, canManage, router]);

    const handleBatchDelete = async () => {
        if (!firestore || selectedRequestIds.length === 0) return;

        const batch = writeBatch(firestore);
        selectedRequestIds.forEach(requestId => {
            const requestDocRef = doc(firestore, 'leave-requests', requestId);
            batch.delete(requestDocRef);
        });

        try {
            await batch.commit();
            toast({
                title: 'Batch Delete Successful',
                description: `${selectedRequestIds.length} leave request(s) have been deleted.`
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
            setSelectedRequestIds(sortedLeaveRequests?.map(r => r.id) || []);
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
    const allSelected = sortedLeaveRequests && sortedLeaveRequests.length > 0 && numSelected === sortedLeaveRequests.length;
    const isIndeterminate = numSelected > 0 && numSelected < (sortedLeaveRequests?.length || 0);


    if (isLoading || !canManage) {
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-28 w-full rounded-2xl" />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
                </div>
                <Skeleton className="h-80 w-full rounded-xl" />
            </div>
        );
    }

    const pendingCount = sortedLeaveRequests.filter(r => r.status === 'Pending').length;
    const approvedCount = sortedLeaveRequests.filter(r => r.status === 'Approved').length;
    const rejectedCount = sortedLeaveRequests.filter(r => r.status === 'Rejected').length;

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title="Manage Leave Requests"
                subtitle="Review, approve, or reject leave requests from team members."
                badge={`${sortedLeaveRequests.length} Total`}
                icon={<CalendarDays className="h-5 w-5" />}
                actions={
                    <Button asChild variant="outline" className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20">
                        <Link href="/attendance">
                            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                            Back to Attendance
                        </Link>
                    </Button>
                }
            />

            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Total Requests"
                    value={sortedLeaveRequests.length}
                    icon={<CalendarDays className="h-4.5 w-4.5" />}
                />
                <MatrixKpiCard
                    label="Pending"
                    value={pendingCount}
                    valueClassName="text-amber-700"
                    iconBgClassName="bg-amber-50 text-amber-600"
                    icon={<Clock className="h-4.5 w-4.5" />}
                />
                <MatrixKpiCard
                    label="Approved"
                    value={approvedCount}
                    valueClassName="text-[#2e5b3e]"
                    iconBgClassName="bg-[#edf6f0] text-[#2e5b3e]"
                    icon={<CheckCircle2 className="h-4.5 w-4.5" />}
                />
                <MatrixKpiCard
                    label="Rejected"
                    value={rejectedCount}
                    valueClassName="text-rose-700"
                    iconBgClassName="bg-rose-50 text-rose-600"
                    icon={<XCircle className="h-4.5 w-4.5" />}
                />
            </MatrixKpiGrid>

             {canManage && numSelected > 0 && (
                <div className="flex items-center justify-between bg-emerald-50/80 border border-emerald-200/80 px-4 py-2.5 rounded-xl shadow-2xs">
                    <div className="flex items-center gap-2">
                        <Badge className="bg-[#52ab76] text-white font-bold rounded-md px-2 py-0.5 text-xs">
                            {numSelected} Selected
                        </Badge>
                        <span className="text-xs font-semibold text-[#2e5b3e]">
                            request{numSelected > 1 ? 's' : ''} selected
                        </span>
                    </div>
                    <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)} className="h-8 text-xs font-bold rounded-lg px-3 gap-1.5 shadow-2xs">
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Selected
                    </Button>
                </div>
            )}
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <CardTitle className="text-base font-bold text-gray-900">All Leave Requests</CardTitle>
                    <CardDescription className="text-xs text-gray-500">Review and approve or reject leave requests from users.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                    <Table>
                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                            <TableRow className="hover:bg-transparent border-none">
                                {canManage && (
                                    <TableHead className="w-[50px] px-4 h-9">
                                        <Checkbox
                                            checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                                            onCheckedChange={handleSelectAll}
                                            aria-label="Select all requests"
                                            className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                                        />
                                    </TableHead>
                                )}
                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">User</TableHead>
                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Leave Dates</TableHead>
                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Reason</TableHead>
                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Requested On</TableHead>
                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortedLeaveRequests.length > 0 ? (
                                sortedLeaveRequests.map(req => (
                                    <TableRow 
                                        key={req.id} 
                                        data-state={selectedRequestIds.includes(req.id) ? "selected" : ""}
                                        className="cursor-pointer" 
                                    >
                                        {canManage && (
                                            <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                                                <Checkbox
                                                    checked={selectedRequestIds.includes(req.id)}
                                                    onCheckedChange={(checked) => handleSelect(req.id, !!checked)}
                                                    aria-label={`Select request from ${req.userName}`}
                                                />
                                            </TableCell>
                                        )}
                                        <TableCell onClick={() => router.push(`/attendance/manage-leaves/${req.id}`)}>{req.userName}</TableCell>
                                        <TableCell onClick={() => router.push(`/attendance/manage-leaves/${req.id}`)}>{format(new Date(req.startDate), 'PPP')} - {format(new Date(req.endDate), 'PPP')}</TableCell>
                                        <TableCell onClick={() => router.push(`/attendance/manage-leaves/${req.id}`)}>{req.reason}</TableCell>
                                        <TableCell onClick={() => router.push(`/attendance/manage-leaves/${req.id}`)}>{format(new Date(req.requestedAt), 'PPP')}</TableCell>
                                        <TableCell onClick={() => router.push(`/attendance/manage-leaves/${req.id}`)}>
                                            <Badge className={statusColors[req.status]}>{req.status}</Badge>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={canManage ? 6 : 5} className="text-center h-24">No leave requests found.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                    </div>
                </CardContent>
            </Card>
            <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the {numSelected} selected leave requests. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: "destructive" })}>
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
