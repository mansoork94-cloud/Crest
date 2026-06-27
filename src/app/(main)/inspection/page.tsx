
'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, ArrowUp, ArrowDown, Search, Columns } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch, query, where } from 'firebase/firestore';
import type { Inspection, InspectionStatus, InspectionResult } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from "@/components/ui/badge";
import { useRouter } from 'next/navigation';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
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
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const statusColors: Record<InspectionStatus, string> = {
    Scheduled: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Completed: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};

const resultColors: Record<InspectionResult, string> = {
    Complied: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    Failed: 'bg-rose-100 text-rose-800 border-rose-200',
};

export default function InspectionsPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const { toast } = useToast();
    const [selectedInspectionIds, setSelectedInspectionIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');

    type SortableKey = keyof Inspection;
    const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
      key: 'date',
      direction: 'descending'
    });

    const [columnVisibility, setColumnVisibility] = useState({
        siteName: true,
        date: true,
        inspectors: true,
        status: true,
        type: true,
    });

    useEffect(() => {
        if (profile?.dashboardSettings?.inspectionColumns) {
            setColumnVisibility(profile.dashboardSettings.inspectionColumns);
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
            'dashboardSettings.inspectionColumns': newVisibility,
        });
    };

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

    const filteredInspections = useMemo(() => {
        if (!inspections) return [];
        let filtered = [...inspections];

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            filtered = filtered.filter(i => 
                i.title?.toLowerCase().includes(lower) ||
                i.siteName?.toLowerCase().includes(lower) ||
                i.inspectors?.some(ins => ins.displayName?.toLowerCase().includes(lower))
            );
        }

        if (sortConfig !== null) {
          filtered.sort((a, b) => {
            const aValue = a[sortConfig.key] || '';
            const bValue = b[sortConfig.key] || '';
            if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
            return 0;
          });
        }
        return filtered;
    }, [inspections, sortConfig, searchTerm]);
    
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
            setSelectedInspectionIds(filteredInspections?.map(r => r.id) || []);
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
    const allSelected = filteredInspections && filteredInspections.length > 0 && numSelected === filteredInspections.length;
    const isIndeterminate = numSelected > 0 && numSelected < (filteredInspections?.length || 0);

    const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
    const colSpan = (canManage ? 1 : 0) + 1 + visibleColumnsCount;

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
                    <div className="flex items-center justify-between py-4">
                        <div className="relative w-full max-w-sm">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by title, site, or inspector..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-8"
                            />
                        </div>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline">
                                    <Columns className="mr-2 h-4 w-4" /> Columns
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
                                            handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)
                                        }
                                    >
                                        {key === 'siteName' ? 'Site Name' : key.replace(/([A-Z])/g, ' $1')}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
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
                                <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                {columnVisibility.siteName && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('siteName')}>Site {getSortIndicator('siteName')}</Button></TableHead>}
                                {columnVisibility.date && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>}
                                {columnVisibility.inspectors && <TableHead className="hidden lg:table-cell">Inspectors</TableHead>}
                                {columnVisibility.status && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>}
                                {columnVisibility.type && <TableHead className="hidden lg:table-cell">Type</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredInspections.length > 0 ? (
                                filteredInspections.map(req => (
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
                                        {columnVisibility.siteName && <TableCell className="hidden md:table-cell">{req.siteName}</TableCell>}
                                        {columnVisibility.date && <TableCell>{req.date ? format(new Date(req.date), 'MMM dd, yyyy') : 'N/A'}</TableCell>}
                                        {columnVisibility.inspectors && <TableCell className="hidden lg:table-cell">{req.inspectors?.map(i => i.displayName).join(', ') || 'N/A'}</TableCell>}
                                        {columnVisibility.status && (
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <Badge className={statusColors[req.status]}>{req.status}</Badge>
                                                    {req.status === 'Completed' && req.result && (
                                                        <Badge variant="outline" className={cn("h-5 text-[8px] font-black uppercase border-dashed", resultColors[req.result])}>
                                                            {req.result}
                                                        </Badge>
                                                    )}
                                                </div>
                                            </TableCell>
                                        )}
                                        {columnVisibility.type && <TableCell className="hidden lg:table-cell">{req.inspectionType || 'N/A'}</TableCell>}
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={colSpan} className="text-center h-24">
                                        {searchTerm ? 'No search results.' : 'No inspections found.'}
                                    </TableCell>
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
