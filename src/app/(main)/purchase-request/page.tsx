'use client';

import { useState, useMemo } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Columns } from "lucide-react";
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

const statusColors: Record<PurchaseRequestStatus, string> = {
    Pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Approved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Rejected: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
    Ordered: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    Completed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

export default function PurchaseRequestPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();
  const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  
  const [columnVisibility, setColumnVisibility] = useState({
    project: true,
    status: true,
    requestedBy: true,
    lastUpdated: true,
  });

  const requestsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    const baseQuery = collection(firestore, 'purchase-requests');
    if (profile.role === 'staff' || profile.role === 'user') {
      return query(baseQuery, where('requestedByUid', '==', profile.uid));
    }
    return baseQuery; // Admins and managers see all
  }, [firestore, profile]);

  const { data: requests, isLoading: isRequestsLoading } = useCollection<PurchaseRequest>(requestsQuery);
  
  const isLoading = isAuthLoading || isRequestsLoading;

  const sortedRequests = useMemo(() => {
    if (!requests) return [];
    return [...requests].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [requests]);

  const canManageRequests = useMemo(() => {
      if (!profile) return false;
      return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const canCreateRequest = useMemo(() => {
      if (!profile) return false;
      return ['admin', 'manager', 'staff'].includes(profile.role);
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
      setSelectedRequestIds(sortedRequests?.map(r => r.id) || []);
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
  const allSelected = sortedRequests && sortedRequests.length > 0 && numSelected === sortedRequests.length;
  const isIndeterminate = numSelected > 0 && numSelected < (sortedRequests?.length || 0);

  const visibleColumns = Object.keys(columnVisibility).filter(key => columnVisibility[key as keyof typeof columnVisibility]);
  const colSpan = (canManageRequests ? 2 : 1) + visibleColumns.length;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Purchase Requests</h1>
        {canCreateRequest && (
          <Button asChild>
            <Link href="/purchase-request/new">
              <PlusCircle />
              Create New Request
            </Link>
          </Button>
        )}
      </div>

      {canManageRequests && numSelected > 0 && (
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
          <CardTitle>Your Requests</CardTitle>
          <CardDescription>
            {canManageRequests ? 'Manage all user purchase requests.' : 'Here are all the purchase requests you have submitted.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <>
            <div className="flex justify-end py-4">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="ml-auto">
                        Columns <Columns className="ml-2 h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {Object.keys(columnVisibility).map((key) => (
                        <DropdownMenuCheckboxItem
                          key={key}
                          className="capitalize"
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
            <Table>
              <TableHeader>
                <TableRow>
                  {canManageRequests && (
                    <TableHead className="w-[50px] px-4">
                      <Checkbox
                        checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                        onCheckedChange={handleSelectAll}
                        aria-label="Select all requests"
                      />
                    </TableHead>
                  )}
                  <TableHead>Title</TableHead>
                  {columnVisibility.project && <TableHead>Project</TableHead>}
                  {columnVisibility.status && <TableHead>Status</TableHead>}
                  {columnVisibility.requestedBy && <TableHead>Requested By</TableHead>}
                  {columnVisibility.lastUpdated && <TableHead>Last Updated</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedRequests && sortedRequests.length > 0 ? (
                  sortedRequests.map(request => (
                    <TableRow 
                      key={request.id}
                      data-state={selectedRequestIds.includes(request.id) ? "selected" : ""}
                      onClick={(e) => {
                          const target = e.target as HTMLElement;
                          if (target.closest('[role="checkbox"]')) return;
                          router.push(`/purchase-request/${request.id}`)
                      }}
                      className="cursor-pointer"
                    >
                      {canManageRequests && (
                        <TableCell className="px-4">
                          <Checkbox
                            checked={selectedRequestIds.includes(request.id)}
                            onCheckedChange={(checked) => handleSelect(request.id, !!checked)}
                            aria-label={`Select request "${request.title}"`}
                          />
                        </TableCell>
                      )}
                      <TableCell className="font-medium">{request.title}</TableCell>
                      {columnVisibility.project && <TableCell>{request.projectName || 'N/A'}</TableCell>}
                      {columnVisibility.status && 
                        <TableCell>
                          <Badge className={statusColors[request.status]}>{request.status}</Badge>
                        </TableCell>
                      }
                      {columnVisibility.requestedBy && <TableCell>{request.requestedByName}</TableCell>}
                      {columnVisibility.lastUpdated && <TableCell>{formatDistanceToNow(new Date(request.updatedAt), { addSuffix: true })}</TableCell>}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={colSpan} className="text-center h-24">
                      No purchase requests found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            </>
          )}
        </CardContent>
      </Card>
      
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {numSelected} selected requests. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="bg-destructive hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
