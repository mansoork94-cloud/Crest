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
import { Trash2 } from 'lucide-react';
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
        return <Skeleton className="h-screen w-full" />;
    }

    return (
        <div>
            <h1 className="text-3xl font-headline font-bold mb-6">Manage Leave Requests</h1>
             {canManage && numSelected > 0 && (
                <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
                    <span className="text-sm font-medium pl-2">{numSelected} request{numSelected > 1 ? 's' : ''} selected</span>
                    <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete Selected
                    </Button>
                </div>
            )}
            <Card>
                <CardHeader>
                    <CardTitle>All Leave Requests</CardTitle>
                    <CardDescription>Review and approve or reject leave requests from users.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                {canManage && (
                                    <TableHead className="w-[50px] px-4">
                                        <Checkbox
                                            checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                                            onCheckedChange={handleSelectAll}
                                            aria-label="Select all requests"
                                        />
                                    </TableHead>
                                )}
                                <TableHead>User</TableHead>
                                <TableHead>Leave Dates</TableHead>
                                <TableHead>Reason</TableHead>
                                <TableHead>Requested On</TableHead>
                                <TableHead>Status</TableHead>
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
