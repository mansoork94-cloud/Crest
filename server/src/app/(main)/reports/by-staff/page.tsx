'use client';

import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, ArrowUp, ArrowDown, Printer, FileText, ChevronLeft, Eye, FilterX, Trophy, Search, Users, Clock, Activity, CheckCircle2 } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFirestore, useCollection, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, Project, Appointment, Ticket, SiteVisit, TimeAttendance, Troubleshooting, Meeting, GeneralTask, Inspection, CompanyProfile, AMC, PointWeights, PPMReport } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays, isWithinInterval, endOfDay, startOfDay } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useRouter } from 'next/navigation';

export default function ReportByStaffPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile, isLoading: isAuthLoading } = useAuth();
    
    const [startDate, setStartDate] = useState<string>('');
    const [endDate, setEndDate] = useState<string>('');
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setStartDate(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
        setEndDate(format(new Date(), 'yyyy-MM-dd'));
        setMounted(true);
    }, []);

    const [selectedStaffId, setSelectedStaffId] = useState<string>('');
    const [searchTerm, setSearchTerm] = useState('');
    const [categoryFilter, setCategoryFilter] = useState<string>('all');
    const [reportType, setReportType] = useState('summary');
    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'ascending' | 'descending' } | null>({ key: 'points', direction: 'descending' });
    const [isPreviewMode, setIsPreviewMode] = useState(false);

    // Fetch all necessary data
    const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
    const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

    const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
    const { data: projects, isLoading: isProjectsLoading } = useCollection<Project>(projectsCollection);

    const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
    const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);
    
    const reportsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'ppm-reports') : null), [firestore]);
    const { data: ppmReports } = useCollection<PPMReport>(reportsCollection);

    const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
    const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

    const meetingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'meetings') : null), [firestore]);
    const { data: meetings, isLoading: isMeetingsLoading } = useCollection<Meeting>(meetingsCollection);

    const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
    const { data: siteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

    const ticketsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'tickets') : null), [firestore]);
    const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsCollection);
    
    const timeAttendanceCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'timeAttendance') : null), [firestore]);
    const { data: allAttendances, isLoading: isAttendanceLoading } = useCollection<TimeAttendance>(timeAttendanceCollection);

    const troubleshootingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
    const { data: troubleshootings, isLoading: isTroubleshootingsLoading } = useCollection<Troubleshooting>(troubleshootingsCollection);

    const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
    const { data: generalTasks, isLoading: areGeneralTasksLoading } = useCollection<GeneralTask>(generalTasksCollection);

    const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
    const { data: inspections, isLoading: areInspectionsLoading } = useCollection<Inspection>(inspectionsCollection);

    const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
    const { data: companyProfile, isLoading: isCompanyLoading } = useDoc<CompanyProfile>(companyProfileRef);

    const weightsRef = useMemoFirebase(() => (firestore ? doc(firestore, 'pointWeights', 'main') : null), [firestore]);
    const { data: weights } = useDoc<PointWeights>(weightsRef);

    const isPointsEnabled = weights?.isEnabled ?? true;
    
    const isLoading = isUsersLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isAttendanceLoading || isTroubleshootingsLoading || isMeetingsLoading || areGeneralTasksLoading || areInspectionsLoading || isCompanyLoading;

    const isAdmin = profile?.role === 'admin';

    const [showAllStaff, setShowAllStaff] = useState(false);

    const staffUsers = useMemo(() => {
        if (!allUsers) return [];
        return allUsers.filter(u => {
            const isActive = String(u.status || '').toLowerCase() === 'active';
            const jobType = String(u.jobType || '').toLowerCase();
            if (!isActive || jobType === 'resigned' || jobType === 'terminated') return false;
            const role = String(u.role || '').trim().toLowerCase();
            if (showAllStaff) {
                return ['manager', 'project staff', 'sales', 'office-staff', 'admin'].includes(role);
            }
            return role === 'project staff';
        });
    }, [allUsers, showAllStaff]);

    const dateRange = useMemo(() => {
        if (!mounted || !startDate || !endDate) return null;
        try {
            const start = startOfDay(new Date(startDate));
            const end = endOfDay(new Date(endDate));
            if (start > end) return null;
            start.setHours(0, 0, 0, 0);
            end.setHours(23, 59, 59, 999);
            return { start, end };
        } catch (e) {
            return null;
        }
    }, [startDate, endDate, mounted]);

    const requestSort = (key: string) => {
        if (!(isAdmin && isPointsEnabled) && key === 'points') return;
        let direction: 'ascending' | 'descending' = 'ascending';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
          direction = 'descending';
        }
        setSortConfig({ key, direction });
    };
    
    const getSortIndicator = (key: string) => {
        if (!sortConfig || sortConfig.key !== key) return null;
        return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" /> : <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />;
    };

    const sortData = (data: any[]) => {
        if (!sortConfig) return data;
        return [...data].sort((a, b) => {
            const aValue = a[sortConfig.key] || 0;
            const bValue = b[sortConfig.key] || 0;
            if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
            return 0;
        });
    };

    const handleClearFilters = () => {
        setStartDate(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
        setEndDate(format(new Date(), 'yyyy-MM-dd'));
        setSelectedStaffId('');
        setSearchTerm('');
        setCategoryFilter('all');
        setReportType('summary');
    };

    const staffReportData = useMemo(() => {
        if (!mounted || isLoading || !dateRange || !staffUsers || !projects || !appointments || !tickets || !siteVisits || !troubleshootings || !amcs || !meetings || !generalTasks || !inspections || !ppmReports || !weights) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const rawCalcStart = weights.calculationStartDate ? String(weights.calculationStartDate) : '';
        const overallStart = rawCalcStart
            ? (rawCalcStart.includes('T') ? new Date(rawCalcStart) : startOfDay(new Date(rawCalcStart)))
            : null;

        const w = {
            projectWork: weights?.projectWork ?? 10,
            troubleshooting: weights?.troubleshooting ?? 15,
            ppmVisit: weights?.ppmVisit ?? 12,
            inspection: weights?.inspection ?? 20,
            generalTask: weights?.generalTask ?? 5,
            siteVisit: weights?.siteVisit ?? 10,
            appUpdate: weights?.appUpdate ?? 2,
            projectLead: weights?.projectLead ?? 5,
        };

        const report = staffToConsider.map(staff => {
            const userProjects = projects.filter(p => p.memberUids?.includes(staff.uid));

            const appointmentsCount = appointments.filter(appt => appt.memberUids?.includes(staff.uid) && appt.date && isWithinInterval(new Date(appt.date), dateRange)).length;
            const siteVisitsCount = siteVisits.filter(visit => visit.memberUids?.includes(staff.uid) && visit.date && isWithinInterval(new Date(visit.date), dateRange) && visit.status === 'completed').length;
            const ticketsAssignedCount = tickets.filter(ticket => ticket.assignedToUid === staff.uid && ticket.createdAt && isWithinInterval(new Date(ticket.createdAt), dateRange)).length;
            
            let troubleshootingCount = 0;
            let totalAppUpdates = 0;
            let cumulativePoints = 0;
            let hoursLoggedInRange = 0;

            troubleshootings.forEach(ts => {
                if (ts.status === 'Resolved') {
                    const tsDate = ts.date ? new Date(ts.date) : null;
                    const updateDate = ts.updatedAt ? new Date(ts.updatedAt) : null;

                    if (tsDate && ts.memberUids?.includes(staff.uid)) {
                        if (isWithinInterval(tsDate, dateRange)) troubleshootingCount++;
                        if (!overallStart || tsDate >= overallStart) cumulativePoints += (w.troubleshooting || 0);
                    }
                    if (updateDate && ts.updatedByUid === staff.uid) {
                        if (isWithinInterval(updateDate, dateRange)) totalAppUpdates++;
                        if (!overallStart || updateDate >= overallStart) cumulativePoints += (w.appUpdate || 0);
                    }
                }
            });
            
            amcs.forEach(amc => {
                (amc.ppmVisits || []).forEach(v => {
                    const visitDate = v.scheduledDate ? new Date(v.scheduledDate) : null;
                    if (v.status === 'Completed' && v.members?.some(m => m.uid === staff.uid) && visitDate) {
                        if (!overallStart || visitDate >= overallStart) cumulativePoints += (w.ppmVisit || 0);
                    }
                });
            });

            ppmReports.forEach(r => {
                const rDate = r.createdAt ? new Date(r.createdAt) : null;
                if (rDate && r.createdByUid === staff.uid) {
                    if (isWithinInterval(rDate, dateRange)) totalAppUpdates++;
                    if (!overallStart || rDate >= overallStart) cumulativePoints += (w.appUpdate || 0);
                }
            });

            generalTasks.forEach(gt => {
                const taskDate = gt.dueDate ? new Date(gt.dueDate) : null;
                const updateDate = gt.updatedAt ? new Date(gt.updatedAt) : null;

                if (gt.status === 'Done' && (gt.memberUids?.includes(staff.uid) || gt.assistanceUids?.includes(staff.uid)) && taskDate) {
                    if (!overallStart || taskDate >= overallStart) cumulativePoints += (w.generalTask || 0);
                }
                if (updateDate && gt.updatedByUid === staff.uid) {
                    if (isWithinInterval(updateDate, dateRange)) totalAppUpdates++;
                    if (!overallStart || updateDate >= overallStart) cumulativePoints += (w.appUpdate || 0);
                }
            });

            inspections.forEach(i => {
                const iDate = i.date ? new Date(i.date) : null;
                const updateDate = i.updatedAt ? new Date(i.updatedAt) : null;

                if (i.status === 'Completed' && i.inspectorUids?.includes(staff.uid) && iDate) {
                    if (!overallStart || iDate >= overallStart) cumulativePoints += (w.inspection || 0);
                }
                if (updateDate && i.updatedByUid === staff.uid) {
                    if (isWithinInterval(updateDate, dateRange)) totalAppUpdates++;
                    if (!overallStart || updateDate >= overallStart) cumulativePoints += (w.appUpdate || 0);
                }
            });

            userProjects.forEach(p => {
                const overallUniqueDates = new Set<string>();
                const isLead = p.members?.find(m => m.uid === staff.uid)?.role === 'lead';
                const dailyRate = (w.projectWork || 0) + (isLead ? (w.projectLead || 0) : 0);
                
                (p.groupWorkLogs || []).forEach(log => {
                    const logDate = new Date(log.date);
                    if (log.users.some(u => u.uid === staff.uid)) {
                        if (isWithinInterval(logDate, dateRange)) {
                            const userCount = log.users.length || 1;
                            hoursLoggedInRange += (log.hours / userCount);
                        }
                        if (!overallStart || logDate >= overallStart) {
                            overallUniqueDates.add(log.date);
                        }
                    }
                    if (log.createdByUid === staff.uid) {
                        if (isWithinInterval(logDate, dateRange)) totalAppUpdates++;
                        if (!overallStart || logDate >= overallStart) cumulativePoints += (w.appUpdate || 0);
                    }
                });
                cumulativePoints += overallUniqueDates.size * dailyRate;
            });

            // Count site visits for points
            siteVisits.forEach(v => {
                const vDate = v.date ? new Date(v.date) : null;
                if (v.status === 'completed' && v.memberUids?.includes(staff.uid) && vDate) {
                    if (!overallStart || vDate >= overallStart) cumulativePoints += (w.siteVisit || 0);
                }
            });

            return {
                staffId: staff.uid,
                staffName: staff.displayName || staff.email,
                appointmentsCount,
                siteVisitsCount,
                ticketsAssignedCount,
                hoursLogged: hoursLoggedInRange,
                troubleshootingCount,
                totalAppUpdates,
                points: Math.round(cumulativePoints)
            };
        });

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            return report.filter(r => r.staffName.toLowerCase().includes(lower));
        }

        return report;

    }, [mounted, staffUsers, projects, appointments, siteVisits, tickets, troubleshootings, amcs, meetings, generalTasks, inspections, ppmReports, isLoading, dateRange, selectedStaffId, searchTerm, weights]);
    
    const attendanceReportData = useMemo(() => {
        if (!mounted || isLoading || !allAttendances || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = staffToConsider.map(u => u.uid);

        return allAttendances
            .filter(att => staffIdsToConsider.includes(att.userId) && isWithinInterval(new Date(att.date), dateRange))
            .map(att => {
                const user = staffUsers.find(u => u.uid === att.userId);
                let duration = '-';
                if (att.checkInTime && att.checkOutTime) {
                    const checkIn = new Date(att.checkInTime);
                    const checkOut = new Date(att.checkOutTime);
                    const diffMs = checkOut.getTime() - checkIn.getTime();
                    const hours = Math.floor(diffMs / 3600000);
                    const minutes = Math.floor((diffMs % 3600000) / 60000);
                    duration = `${hours}h ${minutes}m`;
                }
                return {
                    ...att,
                    userName: user?.displayName || user?.email || 'Unknown',
                    duration
                };
            });
    }, [mounted, allAttendances, isLoading, dateRange, selectedStaffId, staffUsers]);

    const renderTable = () => {
        const colSpan = (isAdmin && isPointsEnabled) ? 5 : 4;
        switch(reportType) {
            case 'attendance':
                return (
                    <Table>
                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                            <TableRow className="hover:bg-transparent border-none">
                                <TableHead className="py-2.5 pl-4 h-9"><Button variant="ghost" size="sm" className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('userName')}>Staff Name {getSortIndicator('userName')}</Button></TableHead>
                                <TableHead className="py-2.5 h-9"><Button variant="ghost" size="sm" className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                <TableHead className="py-2.5 h-9"><Button variant="ghost" size="sm" className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('checkInTime')}>Check-in {getSortIndicator('checkInTime')}</Button></TableHead>
                                <TableHead className="py-2.5 h-9"><Button variant="ghost" size="sm" className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('checkOutTime')}>Check-out {getSortIndicator('checkOutTime')}</Button></TableHead>
                                <TableHead className="py-2.5 pr-5 h-9"><Button variant="ghost" size="sm" className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('duration')}>Duration {getSortIndicator('duration')}</Button></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(attendanceReportData).length > 0 ? sortData(attendanceReportData).map((att: any) => (
                                <TableRow key={att.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                    <TableCell className="py-3 pl-4 font-bold text-xs sm:text-sm text-gray-900">{att.userName}</TableCell>
                                    <TableCell className="py-3 text-xs text-gray-600">{format(new Date(att.date), 'PPP')}</TableCell>
                                    <TableCell className="py-3 text-xs font-medium">{format(new Date(att.checkInTime), 'p')}</TableCell>
                                    <TableCell className="py-3 text-xs font-medium">{att.checkOutTime ? format(new Date(att.checkOutTime), 'p') : 'Still checked in'}</TableCell>
                                    <TableCell className="py-3 pr-5 text-xs font-bold text-[#2e5b3e]">{att.duration}</TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center py-10 text-xs text-gray-500">No attendance records found for this period.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
            case 'summary':
            default:
                return (
                    <Table>
                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                            <TableRow className="hover:bg-transparent border-none">
                                <TableHead className="py-2.5 pl-4 h-9"><Button variant="ghost" size="sm" className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('staffName')}>Staff Name {getSortIndicator('staffName')}</Button></TableHead>
                                {isAdmin && isPointsEnabled && <TableHead className="py-2.5 text-center h-9"><Button variant="ghost" size="sm" className="hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('points')}>Points {getSortIndicator('points')}</Button></TableHead>}
                                <TableHead className="py-2.5 text-center h-9"><Button variant="ghost" size="sm" className="hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('hoursLogged')}>Range Hours {getSortIndicator('hoursLogged')}</Button></TableHead>
                                <TableHead className="py-2.5 text-center h-9"><Button variant="ghost" size="sm" className="hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2" onClick={() => requestSort('totalAppUpdates')}>Range Updates {getSortIndicator('totalAppUpdates')}</Button></TableHead>
                                {!isPreviewMode && <TableHead className="py-2.5 pr-5 text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Actions</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(staffReportData).length > 0 ? sortData(staffReportData).map((data: any) => (
                                <TableRow key={data.staffId} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                    <TableCell className="py-3 pl-4 font-bold text-xs sm:text-sm text-gray-900">
                                        {data.staffName}
                                    </TableCell>
                                    {isAdmin && isPointsEnabled && (
                                        <TableCell className="py-3 text-center">
                                            <Badge variant="secondary" className="bg-emerald-50 text-[#2e5b3e] font-bold px-2.5 py-0.5 border border-emerald-200/80 rounded-full">
                                                {data.points}
                                            </Badge>
                                        </TableCell>
                                    )}
                                    <TableCell className="py-3 text-center text-xs font-semibold">{data.hoursLogged > 0 ? data.hoursLogged.toFixed(2) : '-'}</TableCell>
                                    <TableCell className="py-3 text-center text-xs font-bold text-[#2e5b3e]">{data.totalAppUpdates > 0 ? data.totalAppUpdates : '-'}</TableCell>
                                    {!isPreviewMode && (
                                        <TableCell className="py-3 pr-5 text-right">
                                            <Button variant="ghost" size="sm" asChild className="h-7 text-xs font-bold text-[#2e5b3e] hover:bg-emerald-50">
                                                <Link href={`/reports/by-staff/${data.staffId}?startDate=${startDate}&endDate=${endDate}`}>
                                                    <Eye className="h-3.5 w-3.5 mr-1.5" />
                                                    View Audit
                                                </Link>
                                            </Button>
                                        </TableCell>
                                    )}
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={colSpan} className="text-center py-10 text-xs text-gray-500">No activity found for the selected criteria.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
        }
    };

    const staffKpis = useMemo(() => ({
        staffCount: staffReportData.length,
        totalHours: staffReportData.reduce((sum, r) => sum + r.hoursLogged, 0),
        totalUpdates: staffReportData.reduce((sum, r) => sum + r.totalAppUpdates, 0),
        attendanceLogs: attendanceReportData.length,
    }), [staffReportData, attendanceReportData]);

    if (!mounted || isLoading || (profile && !['admin', 'manager'].includes(profile.role))) {
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-24 w-full rounded-2xl" />
                <MatrixKpiGrid>
                    {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
                </MatrixKpiGrid>
                <Skeleton className="h-80 w-full rounded-xl" />
            </div>
        );
    }

    if (isPreviewMode) {
        return (
            <div className="max-w-6xl mx-auto space-y-6">
                <div className="flex justify-between items-center mb-6 print:hidden">
                    <Button variant="ghost" onClick={() => setIsPreviewMode(false)}>
                        <ChevronLeft className="mr-2 h-4 w-4" />
                        Back to Edit
                    </Button>
                    <Button onClick={() => window.print()} className="gap-2">
                        <Printer className="mr-2 h-4 w-4" />
                        Print Document
                    </Button>
                </div>

                <style type="text/css" media="print">
                {`
                    @page { size: landscape; margin: 10mm; }
                    body { font-size: 9pt; background: white !important; color: black !important; -webkit-print-color-adjust: exact; }
                    .print-header { display: block !important; margin-bottom: 5mm; }
                    .no-print, .print-hide { display: none !important; }
                    main { padding: 0 !important; overflow: visible !important; }
                    .card { border: none !important; box-shadow: none !important; }
                    .card-header { padding: 0 !important; margin-bottom: 5mm; }
                    .card-content { padding: 0 !important; }
                    table { width: 100% !important; border-collapse: collapse !important; border: 1px solid #ddd !important; }
                    th, td { border: 1px solid #ddd !important; padding: 4px !important; }
                    th { background-color: #f9f9f9 !important; font-weight: bold !important; }
                `}
                </style>

                <div className="print-header border-b-2 pb-6 mb-8 flex justify-between items-start">
                    <div className="flex items-center gap-4">
                        {companyProfile?.logoUrl && (
                            <img src={companyProfile.logoUrl} alt={companyProfile.name} className="h-16 w-auto object-contain" />
                        )}
                        <div>
                            <h1 className="text-2xl font-black font-headline uppercase text-primary">{companyProfile?.name}</h1>
                            <p className="text-sm text-muted-foreground">{companyProfile?.address}</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <h2 className="text-xl font-black uppercase tracking-tighter">Staff Operations Report</h2>
                        <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            Type: {reportType.replace('-', ' ')}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                            Period: {format(new Date(startDate), 'PPP')} to {format(new Date(endDate), 'PPP')}
                        </p>
                    </div>
                </div>

                <Card className="border-none shadow-none">
                    <CardContent className="p-0">
                        {renderTable()}
                    </CardContent>
                </Card>

                <div className="hidden print:block mt-12 pt-8 border-t border-dashed text-center opacity-30">
                    <p className="text-[8pt] text-slate-400 italic text-center uppercase tracking-widest">
                        End of Generated Report | {format(new Date(), 'PPP p')}
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 print:p-0 print:max-w-none">
            <PageHeroBanner
                title="Staff Performance Audit"
                subtitle="Select parameters to generate a detailed staff involvement report based on the point system and configured calculation dates."
                badge={`${staffUsers.length} Staff`}
                icon={<Trophy className="h-5 w-5" />}
                actions={
                    <>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.back()}
                            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 text-xs font-bold gap-1.5"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Back
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                setShowAllStaff((prev) => !prev);
                                setSelectedStaffId('');
                            }}
                            className={showAllStaff
                                ? "bg-emerald-200/30 hover:bg-emerald-200/40 text-white border-white/40 rounded-xl h-9 text-xs font-bold"
                                : "bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 text-xs font-bold"
                            }
                        >
                            {showAllStaff ? 'Showing All Staff' : 'Show All Staff'}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleClearFilters}
                            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 text-xs font-bold gap-1.5"
                        >
                            <FilterX className="h-3.5 w-3.5" />
                            Clear All
                        </Button>
                        <Button
                            size="sm"
                            onClick={() => setIsPreviewMode(true)}
                            className="bg-white text-[#1d442d] hover:bg-emerald-50 rounded-xl h-9 text-xs font-bold gap-1.5 shadow-xs"
                        >
                            <FileText className="h-3.5 w-3.5" />
                            Generate Report
                        </Button>
                    </>
                }
            />

            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Tracked Staff"
                    value={staffKpis.staffCount}
                    icon={<Users className="h-4.5 w-4.5" />}
                    valueClassName="text-[#2e5b3e]"
                />
                <MatrixKpiCard
                    label="Logged Hours"
                    value={`${staffKpis.totalHours.toFixed(1)} hrs`}
                    icon={<Clock className="h-4.5 w-4.5" />}
                    valueClassName="text-blue-700"
                    iconBgClassName="bg-blue-50 text-blue-600"
                />
                <MatrixKpiCard
                    label="App Updates"
                    value={staffKpis.totalUpdates}
                    icon={<Activity className="h-4.5 w-4.5" />}
                    valueClassName="text-emerald-700"
                    iconBgClassName="bg-emerald-50 text-emerald-600"
                />
                <MatrixKpiCard
                    label="Attendance Logs"
                    value={staffKpis.attendanceLogs}
                    icon={<CheckCircle2 className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-amber-50 text-amber-600"
                />
            </MatrixKpiGrid>

            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                            <Trophy className="h-4.5 w-4.5" />
                        </div>
                        Audit Filters &amp; Scope
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                        <div className="grid gap-1.5">
                            <Label htmlFor="start-date" className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Range Start</Label>
                            <Input id="start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-9 rounded-lg text-xs" />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="end-date" className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Range End</Label>
                            <Input id="end-date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-9 rounded-lg text-xs" />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="staff-select" className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Staff Member</Label>
                            <Select value={selectedStaffId} onValueChange={(value) => setSelectedStaffId(value === 'all' ? '' : value)}>
                                <SelectTrigger id="staff-select" className="h-9 rounded-lg text-xs">
                                    <SelectValue placeholder="All Staff" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Staff</SelectItem>
                                    {staffUsers?.map(staff => (
                                        <SelectItem key={staff.uid} value={staff.uid}>{staff.displayName || staff.email}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="report-type" className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Report Context</Label>
                            <Select value={reportType} onValueChange={setReportType}>
                                <SelectTrigger id="report-type" className="h-9 rounded-lg text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="summary">Workload Summary</SelectItem>
                                    <SelectItem value="attendance">Attendance Logs</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                            <Tabs value={reportType} onValueChange={setReportType}>
                                <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto overflow-x-auto justify-start">
                                    <TabsTrigger value="summary" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                                        <Trophy className="h-3.5 w-3.5" />
                                        Workload Summary
                                        <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                                            {staffReportData.length}
                                        </Badge>
                                    </TabsTrigger>
                                    <TabsTrigger value="attendance" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                                        <Clock className="h-3.5 w-3.5" />
                                        Attendance Logs
                                        <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-blue-50 text-blue-700">
                                            {attendanceReportData.length}
                                        </Badge>
                                    </TabsTrigger>
                                </TabsList>
                            </Tabs>
                            {reportType === 'summary' && isAdmin && isPointsEnabled && (
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#2e5b3e]">
                                    Weighted by Points {weights?.calculationStartDate ? `from ${format(new Date(weights.calculationStartDate), 'PP')}` : '(Lifetime)'}
                                </span>
                            )}
                        </div>
                        <div className="relative w-full sm:w-64">
                            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                            <Input
                                placeholder="Search staff members by name..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                            />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        {renderTable()}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
