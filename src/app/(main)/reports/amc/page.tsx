'use client';

import { useMemo, useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button, buttonVariants } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { PPMReport, AMC } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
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

export default function AmcReportsPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const [selectedReportIds, setSelectedReportIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

    useEffect(() => {
        if (!isAuthLoading && profile && !['admin', 'manager'].includes(profile.role)) {
            router.push('/reports');
        }
    }, [profile, isAuthLoading, router]);

    type SortableKey = keyof PPMReport | 'amcName' | 'clientName' | 'visitDate';
    const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
      key: 'createdAt',
      direction: 'descending'
    });

    const reportsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'ppm-reports') : null), [firestore]);
    const { data: reports, isLoading: isReportsLoading } = useCollection<PPMReport>(reportsCollection);

    const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
    const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

    const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);
    const isLoading = isReportsLoading || isAmcsLoading || isAuthLoading;

    const enrichedReports = useMemo(() => {
        if (!reports || !amcs) return [];

        const enriched = reports
            .map(report => {
                const amc = amcs.find(a => a.id === report.amcId);
                if (!amc) return null;

                const visit = amc.ppmVisits?.find(v => v.id === report.visitId);
                if (!visit) return null;

                return {
                    ...report,
                    amcName: amc.name,
                    clientName: amc.clientName,
                    visitDate: visit.scheduledDate,
                    technicians: visit.members?.map(m => m.displayName).join(', ') || 'N/A',
                    mccId: amc.mccId,
                };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);

        if (sortConfig !== null) {
          enriched.sort((a, b) => {
            const aValue = a[sortConfig.key] || '';
            const bValue = b[sortConfig.key] || '';
            if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
            return 0;
          });
        }

        return enriched;
    }, [reports, amcs, sortConfig]);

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

    const handleBatchDelete = async () => {
        if (!firestore || selectedReportIds.length === 0) return;

        const batch = writeBatch(firestore);
        selectedReportIds.forEach(reportId => {
            const reportDocRef = doc(firestore, 'ppm-reports', reportId);
            batch.delete(reportDocRef);
        });

        try {
            await batch.commit();
            toast({
                title: 'Batch Delete Successful',
                description: `${selectedReportIds.length} report(s) have been deleted.`
            });
            setSelectedReportIds([]);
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
            setSelectedReportIds(enrichedReports?.map(r => r.id) || []);
        } else {
            setSelectedReportIds([]);
        }
    };

    const handleSelect = (reportId: string, checked: boolean) => {
        setSelectedReportIds(prev =>
            checked ? [...prev, reportId] : prev.filter(id => id !== reportId)
        );
    };

    const numSelected = selectedReportIds.length;
    const allSelected = enrichedReports && enrichedReports.length > 0 && numSelected === enrichedReports.length;
    const isIndeterminate = numSelected > 0 && numSelected < (enrichedReports?.length || 0);

    if (isLoading || (profile && !['admin', 'manager'].includes(profile.role))) {
        return (
            <div>
                <Skeleton className="h-8 w-36 mb-6" />
                <Card>
                    <CardHeader>
                        <Skeleton className="h-7 w-48" />
                        <Skeleton className="h-4 w-64 mt-2" />
                    </CardHeader>
                    <CardContent className="space-y-4 pt-6">
                        <Skeleton className="h-12 w-full" />
                        <Skeleton className="h-12 w-full" />
                        <Skeleton className="h-12 w-full" />
                    </CardContent>
                </Card>
            </div>
        );
    }
    
    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/reports">
                    <ArrowLeft />
                    Back to Reports
                </Link>
            </Button>

             {canManage && numSelected > 0 && (
                <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
                    <span className="text-sm font-medium pl-2">{numSelected} report{numSelected > 1 ? 's' : ''} selected</span>
                    <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete Selected
                    </Button>
                </div>
            )}

            <Card>
                <CardHeader>
                    <CardTitle>AMC Reports</CardTitle>
                    <CardDescription>A list of all generated PPM reports.</CardDescription>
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
                                            aria-label="Select all reports"
                                        />
                                    </TableHead>
                                )}
                                <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('createdAt')}>Report Date {getSortIndicator('createdAt')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('amcName')}>AMC Name {getSortIndicator('amcName')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('clientName')}>Client Name {getSortIndicator('clientName')}</Button></TableHead>
                                <TableHead>Entity ID</TableHead>
                                <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('visitDate')}>Visit Date {getSortIndicator('visitDate')}</Button></TableHead>
                                <TableHead>Technicians</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {enrichedReports.length > 0 ? (
                                enrichedReports.map(report => (
                                    <TableRow 
                                        key={report.id}
                                        data-state={selectedReportIds.includes(report.id) ? "selected" : ""}
                                        className="cursor-pointer"
                                    >
                                        {canManage && (
                                            <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                                                <Checkbox
                                                    checked={selectedReportIds.includes(report.id)}
                                                    onCheckedChange={(checked) => handleSelect(report.id, !!checked)}
                                                    aria-label={`Select report for ${report.amcName}`}
                                                />
                                            </TableCell>
                                        )}
                                        <TableCell onClick={() => router.push(`/amc/${report.amcId}/ppm/${report.visitId}/report/${report.id}`)}>{format(new Date(report.createdAt), 'PPP')}</TableCell>
                                        <TableCell onClick={() => router.push(`/amc/${report.amcId}/ppm/${report.visitId}/report/${report.id}`)} className="font-medium">{report.amcName}</TableCell>
                                        <TableCell onClick={() => router.push(`/amc/${report.amcId}/ppm/${report.visitId}/report/${report.id}`)}>{report.clientName}</TableCell>
                                        <TableCell onClick={() => router.push(`/amc/${report.amcId}/ppm/${report.visitId}/report/${report.id}`)}>{report.mccId || 'N/A'}</TableCell>
                                        <TableCell onClick={() => router.push(`/amc/${report.amcId}/ppm/${report.visitId}/report/${report.id}`)}>{format(new Date(report.visitDate), 'PPP')}</TableCell>
                                        <TableCell onClick={() => router.push(`/amc/${report.amcId}/ppm/${report.visitId}/report/${report.id}`)}>{report.technicians}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={canManage ? 7 : 6} className="text-center h-24">No PPM reports found.</TableCell>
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
                    This will permanently delete the {numSelected} selected reports. This action cannot be undone.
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
    );
}
