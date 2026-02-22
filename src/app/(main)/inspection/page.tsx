'use client';

import { useState, useMemo } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch, query, where } from 'firebase/firestore';
import type { Inspection, InspectionStatus } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from "@/components/ui/badge";
import { useRouter } from 'next/navigation';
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

const statusColors: Record<InspectionStatus, string> = {
    Scheduled: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Completed: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};

export default function InspectionsPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const { toast } = useToast();
    const [selectedInspectionIds, setSelectedInspectionIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

    type SortableKey = keyof Inspection;
    const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
      key: 'date',
      direction: 'descending'
    });

    const inspectionsCollection = useMemoFirebase(() => {
        if (!firestore || !profile) return null;
        const baseQuery = collection(firestore, 'inspections');
        if (profile.role === 'admin' || profile.role === 'manager') {
            return baseQuery;
        }
        return query(baseQuery, where('inspectorUids', 'array-contains', profile.uid));
    }, [firestore, profile]);
    const { data: inspections, isLoading: isInspectionsLoading } = useCollection<Inspection>(inspectionsCollection);
    
    const isLoading = isAuthLoading || isInspectionsLoading;

    const sortedInspections = useMemo(() => {
        if (!inspections) return [];
        let sortableItems = [...inspections];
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
    }, [inspections, sortConfig]);
    
    const requestSort = (key: SortableKey) => {
      let direction: 'ascending' | 'descending' = 'ascending';
      if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
        direction = 'descending';
      }
      setSortConfig({ key, direction });
    };

    const getSortIndicator = (key: SortableKey) => {
      if (!sortConfig || sortConfig.key !== key) return null;
      return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
    }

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
                description: `${selectedInspectionIds.length} inspection(s) have been deleted.`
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

    const handleSelectAll = (checked: boolean | 'indeterminate') => {
        if (checked === true) {
            setSelectedInspectionIds(sortedInspections?.map(r => r.id) || []);
        } else {
            setSelectedInspectionIds([]);
        }
    };

    const handleSelect = (requestId: string, checked: boolean) => {
        setSelectedInspectionIds(prev =>
            checked ? [...prev, requestId] : prev.filter(id => id !== requestId)
        );
    };

    const numSelected = selectedInspectionIds.length;
    const allSelected = sortedInspections && sortedInspections.length > 0 && numSelected === sortedInspections.length;
    const isIndeterminate = numSelected > 0 && numSelected < (sortedInspections?.length || 0);

    const colSpan = canManage ? 7 : 6;

    if (isLoading) {
        return <Skeleton className="h-screen w-full" />;
    }

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-3xl font-headline font-bold">Inspections</h1>
                {canManage && (
                    <Button asChild>
                        <Link href="/inspection/new">
                            <PlusCircle />
                            Create Inspection
                        </Link>
                    </Button>
                )}
            </div>
             {canManage && numSelected > 0 && (
                <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
                    <span className="text-sm font-medium pl-2">{numSelected} inspection{numSelected > 1 ? 's' : ''} selected</span>
                    <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete Selected
                    </Button>
                </div>
            )}
            <Card>
                <CardHeader>
                    <CardTitle>All Inspections</CardTitle>
                    <CardDescription>Review and manage all site inspections.</CardDescription>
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
                                            aria-label="Select all inspections"
                                        />
                                    </TableHead>
                                )}
                                <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('siteName')}>Site {getSortIndicator('siteName')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                <TableHead className="hidden lg:table-cell">Inspectors</TableHead>
                                <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                <TableHead className="hidden lg:table-cell">Type</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortedInspections.length > 0 ? (
                                sortedInspections.map(req => (
                                    <TableRow 
                                        key={req.id} 
                                        data-state={selectedInspectionIds.includes(req.id) ? "selected" : ""}
                                        className="cursor-pointer"
                                        onClick={() => router.push(`/inspection/${req.id}/edit`)}
                                    >
                                        {canManage && (
                                            <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                                                <Checkbox
                                                    checked={selectedInspectionIds.includes(req.id)}
                                                    onCheckedChange={(checked) => handleSelect(req.id, !!checked)}
                                                    aria-label={`Select inspection ${req.title}`}
                                                />
                                            </TableCell>
                                        )}
                                        <TableCell className="font-medium">{req.title}</TableCell>
                                        <TableCell className="hidden md:table-cell">{req.siteName}</TableCell>
                                        <TableCell>{req.date ? format(new Date(req.date), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                                        <TableCell className="hidden lg:table-cell">{req.inspectors?.map(i => i.displayName).join(', ') || 'N/A'}</TableCell>
                                        <TableCell>
                                            <Badge className={statusColors[req.status]}>{req.status}</Badge>
                                        </TableCell>
                                        <TableCell className="hidden lg:table-cell">{req.inspectionType || 'N/A'}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={colSpan} className="text-center h-24">No inspections found.</TableCell>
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
                            This will permanently delete the {numSelected} selected inspections. This action cannot be undone.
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
