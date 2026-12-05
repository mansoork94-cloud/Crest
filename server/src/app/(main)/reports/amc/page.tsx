'use client';

import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { useMemo, useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button, buttonVariants } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Trash2, ArrowUp, ArrowDown, FileText, Search, Building2, Calendar, ShieldCheck, Wrench } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { PPMReport, AMC } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { useRouter } from 'next/navigation';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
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
import { useToast } from '@/hooks/use-toast';

export default function AmcReportsPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const [selectedReportIds, setSelectedReportIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');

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

        const filtered = enriched.filter(report => {
            if (!searchTerm) return true;
            const term = searchTerm.toLowerCase();
            return (
                report.amcName?.toLowerCase().includes(term) ||
                report.clientName?.toLowerCase().includes(term) ||
                report.mccId?.toLowerCase().includes(term) ||
                report.technicians?.toLowerCase().includes(term)
            );
        });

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
    }, [reports, amcs, sortConfig, searchTerm]);

    const requestSort = (key: SortableKey) => {
      let direction: 'ascending' | 'descending' = 'ascending';
      if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
        direction = 'descending';
      }
      setSortConfig({ key, direction });
    };

    const getSortIndicator = (key: SortableKey) => {
      if (!sortConfig || sortConfig.key !== key) return null;
      return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" /> : <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />;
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
    const activeAmcCount = useMemo(() => (amcs || []).filter(a => a.status === 'active').length, [amcs]);

    if (isLoading || (profile && !['admin', 'manager'].includes(profile.role))) {
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-24 w-full rounded-2xl" />
                <MatrixKpiGrid>
                    {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
                </MatrixKpiGrid>
                <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                        <Skeleton className="h-7 w-48 rounded-md" />
                        <Skeleton className="h-4 w-64 mt-2 rounded-md" />
                    </CardHeader>
                    <CardContent className="space-y-4 pt-4">
                        <Skeleton className="h-12 w-full rounded-lg" />
                        <Skeleton className="h-12 w-full rounded-lg" />
                    </CardContent>
                </Card>
            </div>
        );
    }
    
    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            {/* Hero Banner */}
            <PageHeroBanner
                title="AMC Maintenance Reports"
                subtitle="View, export, and manage completed PPM visit service reports across all AMC contracts."
                badge={`${reports?.length || 0} Total`}
                icon={<Wrench className="h-5 w-5" />}
                actions={
                    <Button
                        variant="outline"
                        size="sm"
                        asChild
                        className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 text-xs font-bold gap-1.5"
                    >
                        <Link href="/reports">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Back to Reports
                        </Link>
                    </Button>
                }
            />

            {/* KPI Summary Cards */}
            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Total PPM Reports"
                    value={reports?.length || 0}
                    icon={<FileText className="h-4.5 w-4.5" />}
                    valueClassName="text-[#2e5b3e]"
                />
                <MatrixKpiCard
                    label="Active AMCs"
                    value={activeAmcCount}
                    icon={<ShieldCheck className="h-4.5 w-4.5" />}
                    valueClassName="text-emerald-700"
                    iconBgClassName="bg-emerald-50 text-emerald-600"
                />
                <MatrixKpiCard
                    label="Total Contracts"
                    value={amcs?.length || 0}
                    icon={<Building2 className="h-4.5 w-4.5" />}
                    valueClassName="text-blue-700"
                    iconBgClassName="bg-blue-50 text-blue-600"
                />
                <MatrixKpiCard
                    label="Matching Results"
                    value={enrichedReports.length}
                    icon={<Calendar className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-amber-50 text-amber-600"
                />
            </MatrixKpiGrid>

            {/* Batch Action Toolbar */}
            {canManage && numSelected > 0 && (
                <div className="flex items-center justify-between bg-emerald-50/80 border border-emerald-200/80 px-4 py-2.5 rounded-xl shadow-2xs">
                    <div className="flex items-center gap-2">
                        <Badge className="bg-[#52ab76] text-white font-bold rounded-md px-2 py-0.5 text-xs">
                            {numSelected} Selected
                        </Badge>
                        <span className="text-xs font-semibold text-[#2e5b3e]">
                            Report{numSelected > 1 ? 's' : ''} selected for deletion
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
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                            <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                <FileText className="h-4.5 w-4.5" />
                            </div>
                            Generated PPM Reports
                        </CardTitle>

                        <div className="relative w-full sm:w-64">
                            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                            <Input
                                placeholder="Search AMC, client, Entity ID..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                            />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                   <div className="overflow-x-auto">
                        <Table>
                            <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                <TableRow className="hover:bg-transparent border-none">
                                    {canManage && (
                                        <TableHead className="w-[44px] pl-4">
                                            <Checkbox
                                                checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                                                onCheckedChange={handleSelectAll}
                                                aria-label="Select all reports"
                                                className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                                            />
                                        </TableHead>
                                    )}
                                    <TableHead className="py-2.5 pl-4 h-9">
                                        <Button variant="ghost" size="sm" className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('createdAt')}>
                                            Report Date {getSortIndicator('createdAt')}
                                        </Button>
                                    </TableHead>
                                    <TableHead className="py-2.5 h-9">
                                        <Button variant="ghost" size="sm" className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('amcName')}>
                                            AMC Name {getSortIndicator('amcName')}
                                        </Button>
                                    </TableHead>
                                    <TableHead className="py-2.5 h-9">
                                        <Button variant="ghost" size="sm" className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('clientName')}>
                                            Client Name {getSortIndicator('clientName')}
                                        </Button>
                                    </TableHead>
                                    <TableHead className="py-2.5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Entity ID</TableHead>
                                    <TableHead className="py-2.5 h-9">
                                        <Button variant="ghost" size="sm" className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('visitDate')}>
                                            Visit Date {getSortIndicator('visitDate')}
                                        </Button>
                                    </TableHead>
                                    <TableHead className="py-2.5 pr-5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Technicians</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {enrichedReports.length > 0 ? (
                                    enrichedReports.map(report => (
                                        <TableRow 
                                            key={report.id}
                                            data-state={selectedReportIds.includes(report.id) ? "selected" : ""}
                                            onClick={() => router.push(`/amc/${report.amcId}/ppm/${report.visitId}/report/${report.id}`)}
                                            className="border-b border-gray-100/80 group transition-colors cursor-pointer hover:bg-[#f8fbf9]"
                                        >
                                            {canManage && (
                                                <TableCell className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                                                    <Checkbox
                                                        checked={selectedReportIds.includes(report.id)}
                                                        onCheckedChange={(checked) => handleSelect(report.id, !!checked)}
                                                        aria-label={`Select report for ${report.amcName}`}
                                                        className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                                                    />
                                                </TableCell>
                                            )}
                                            <TableCell className="py-3 pl-4 text-xs font-semibold text-gray-900">
                                                {format(new Date(report.createdAt), 'MMM dd, yyyy')}
                                            </TableCell>
                                            <TableCell className="py-3 text-xs font-bold text-gray-900 group-hover:text-[#52ab76] transition-colors">
                                                {report.amcName}
                                            </TableCell>
                                            <TableCell className="py-3 text-xs text-gray-700 font-medium">
                                                {report.clientName}
                                            </TableCell>
                                            <TableCell className="py-3">
                                                {report.mccId ? (
                                                    <code className="text-[11px] font-mono font-bold bg-gray-100/80 text-gray-700 px-2 py-0.5 rounded-md border border-gray-200/60">
                                                        {report.mccId}
                                                    </code>
                                                ) : (
                                                    <span className="text-xs text-gray-400">—</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="py-3 text-xs text-gray-600 font-medium">
                                                {format(new Date(report.visitDate), 'MMM dd, yyyy')}
                                            </TableCell>
                                            <TableCell className="py-3 pr-5 text-xs text-gray-600 font-medium">
                                                {report.technicians}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={canManage ? 7 : 6} className="text-center py-10">
                                            <div className="flex flex-col items-center justify-center space-y-2">
                                                <FileText className="h-6 w-6 text-gray-300" />
                                                <p className="text-xs font-bold text-gray-700">No PPM reports found</p>
                                                <p className="text-[11px] text-gray-400">
                                                    {searchTerm ? 'No reports match your search query.' : 'No maintenance visit reports have been filed yet.'}
                                                </p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                       </Table>
                   </div>
                </CardContent>
            </Card>

            <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-lg font-bold text-gray-900">Confirm Batch Delete</AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-gray-500">
                            This will permanently delete the {numSelected} selected report{numSelected > 1 ? 's' : ''}. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-lg text-xs font-semibold">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleBatchDelete} className="rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white">
                            Delete Reports
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

