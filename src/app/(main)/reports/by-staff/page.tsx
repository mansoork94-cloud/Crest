'use client';

import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, ArrowUp, ArrowDown, Printer, FileText, ChevronLeft, Eye, FolderKanban, Wrench, ShieldQuestion, LifeBuoy, MapPin, Video, ClipboardList, ClipboardCheck, Moon, CalendarPlus, Search, FilterX, Trophy, Zap, RefreshCw, Replace, History, List } from 'lucide-react';
import { useFirestore, useCollection, useDoc, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, Project, Appointment, Ticket, SiteVisit, TimeAttendance, Troubleshooting, TicketStatus, Meeting, GeneralTask, Inspection, CompanyProfile, AMC, PointWeights, PPMReport } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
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

    const staffUsers = useMemo(() => {
        if (!allUsers) return [];
        return allUsers.filter(u => ['manager', 'project staff', 'sales'].includes(u.role));
    }, [allUsers]);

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

    const handleClearFilters = () => {
        setStartDate(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
        setEndDate(format(new Date(), 'yyyy-MM-dd'));
        setSelectedStaffId('');
        setSearchTerm('');
        setCategoryFilter('all');
        setReportType('summary');
        setSortConfig({ key: (isAdmin && isPointsEnabled) ? 'points' : 'hoursLogged', direction: 'descending' });
    };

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
        return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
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

    const staffReportData = useMemo(() => {
        if (!mounted || isLoading || !dateRange || !staffUsers || !projects || !appointments || !tickets || !siteVisits || !troubleshootings || !amcs || !meetings || !generalTasks || !inspections || !ppmReports) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;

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
            let projectAppUpdates = 0;
            let tsAppUpdates = 0;
            let gtAppUpdates = 0;
            let iAppUpdates = 0;
            let ppmAppUpdates = 0;

            troubleshootings.forEach(ts => {
                if (ts.status === 'Resolved' && isWithinInterval(new Date(ts.date), dateRange)) {
                    if (ts.memberUids?.includes(staff.uid)) troubleshootingCount++;
                    if (ts.updatedByUid === staff.uid) tsAppUpdates++;
                }
            });
            
            const ppmVisitsCount = amcs.reduce((acc, amc) => {
                const visitsInRange = (amc.ppmVisits || []).filter(v => 
                    v.members?.some(m => m.uid === staff.uid) && 
                    isWithinInterval(new Date(v.scheduledDate), dateRange)
                ).length;
                return acc + visitsInRange;
            }, 0);

            ppmReports.forEach(r => {
                if (r.createdByUid === staff.uid && isWithinInterval(new Date(r.createdAt), range)) {
                    ppmAppUpdates++;
                }
            });

            let generalTasksCount = 0;
            generalTasks.forEach(gt => {
                if (isWithinInterval(new Date(gt.dueDate), dateRange)) {
                    if (gt.status === 'Done' && (gt.memberUids?.includes(staff.uid) || gt.assistanceUids?.includes(staff.uid))) {
                        generalTasksCount++;
                    }
                    if (gt.updatedByUid === staff.uid) gtAppUpdates++;
                }
            });

            let inspectionsCount = 0;
            inspections.forEach(i => {
                if (isWithinInterval(new Date(i.date), dateRange)) {
                    if (i.status === 'Completed' && i.inspectorUids?.includes(staff.uid)) {
                        inspectionsCount++;
                    }
                    if (i.updatedByUid === staff.uid) iAppUpdates++;
                }
            });

            let hoursLogged = 0;
            let finalProjectPoints = 0;

            userProjects.forEach(p => {
                const uniqueDates = new Set<string>();
                const isLead = p.members?.find(m => m.uid === staff.uid)?.role === 'lead';
                
                (p.groupWorkLogs || []).forEach(log => {
                    if (isWithinInterval(new Date(log.date), dateRange)) {
                        const isUserInLog = log.users.some(u => u.uid === staff.uid);
                        if (isUserInLog) {
                            const userCount = log.users.length || 1;
                            hoursLogged += (log.hours / userCount);
                            uniqueDates.add(log.date);
                        }
                        if (log.createdByUid === staff.uid) projectAppUpdates++;
                    }
                });
                const dailyRate = (w.projectWork || 0) + (isLead ? (w.projectLead || 0) : 0);
                finalProjectPoints += uniqueDates.size * dailyRate;
            });

            const totalAppUpdates = projectAppUpdates + tsAppUpdates + gtAppUpdates + iAppUpdates + ppmAppUpdates;

            const modulePoints = (ppmVisitsCount * (w.ppmVisit || 0)) + 
                                (troubleshootingCount * (w.troubleshooting || 0)) + 
                                (generalTasksCount * (w.generalTask || 0)) + 
                                (inspectionsCount * (w.inspection || 0)) +
                                (siteVisitsCount * (w.siteVisit || 0)) +
                                (totalAppUpdates * (w.appUpdate || 0));

            return {
                staffId: staff.uid,
                staffName: staff.displayName || staff.email,
                appointmentsCount,
                siteVisitsCount,
                ticketsAssignedCount,
                hoursLogged,
                troubleshootingCount,
                ppmVisitsCount,
                generalTasksCount,
                inspectionsCount,
                totalAppUpdates,
                points: Math.round(finalProjectPoints + modulePoints)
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
        const colSpan = (isAdmin && isPointsEnabled) ? 11 : 10;
        switch(reportType) {
            case 'attendance':
                return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('userName')}>Staff Name {getSortIndicator('userName')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('checkInTime')}>Check-in {getSortIndicator('checkInTime')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('checkOutTime')}>Check-out {getSortIndicator('checkOutTime')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('duration')}>Duration {getSortIndicator('duration')}</Button></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(attendanceReportData).length > 0 ? sortData(attendanceReportData).map((att: any) => (
                                <TableRow key={att.id}>
                                    <TableCell>{att.userName}</TableCell>
                                    <TableCell>{format(new Date(att.date), 'PPP')}</TableCell>
                                    <TableCell>{format(new Date(att.checkInTime), 'p')}</TableCell>
                                    <TableCell>{att.checkOutTime ? format(new Date(att.checkOutTime), 'p') : 'Still checked in'}</TableCell>
                                    <TableCell>{att.duration}</TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24">No attendance records found for this period.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
            case 'summary':
            default:
                return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('staffName')}>Staff Name {getSortIndicator('staffName')}</Button></TableHead>
                                {isAdmin && isPointsEnabled && <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('points')}>Points {getSortIndicator('points')}</Button></TableHead>}
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('hoursLogged')}>Hours {getSortIndicator('hoursLogged')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('totalAppUpdates')}>App Updates {getSortIndicator('totalAppUpdates')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('ppmVisitsCount')}>PPM {getSortIndicator('ppmVisitsCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('siteVisitsCount')}>Site Visits {getSortIndicator('siteVisitsCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('ticketsAssignedCount')}>Tickets {getSortIndicator('ticketsAssignedCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('troubleshootingCount')}>Repair {getSortIndicator('troubleshootingCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('generalTasksCount')}>G. Tasks {getSortIndicator('generalTasksCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('inspectionsCount')}>Inspect {getSortIndicator('inspectionsCount')}</Button></TableHead>
                                {!isPreviewMode && <TableHead className="text-right">Actions</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(staffReportData).length > 0 ? sortData(staffReportData).map((data: any) => (
                                <TableRow key={data.staffId}>
                                    <TableCell className="font-bold">
                                        {data.staffName}
                                    </TableCell>
                                    {isAdmin && isPointsEnabled && (
                                        <TableCell className="text-center">
                                            <Badge variant="secondary" className="bg-primary/10 text-primary font-black px-2 py-0.5 border-primary/20">
                                                {data.points}
                                            </Badge>
                                        </TableCell>
                                    )}
                                    <TableCell className="text-center">{data.hoursLogged > 0 ? data.hoursLogged.toFixed(2) : '-'}</TableCell>
                                    <TableCell className="text-center font-bold text-primary">{data.totalAppUpdates > 0 ? data.totalAppUpdates : '-'}</TableCell>
                                    <TableCell className="text-center">{data.ppmVisitsCount > 0 ? data.ppmVisitsCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.siteVisitsCount > 0 ? data.siteVisitsCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.ticketsAssignedCount > 0 ? data.ticketsAssignedCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.troubleshootingCount > 0 ? data.troubleshootingCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.generalTasksCount > 0 ? data.generalTasksCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.inspectionsCount > 0 ? data.inspectionsCount : '-'}</TableCell>
                                    {!isPreviewMode && (
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="sm" asChild>
                                                <Link href={`/reports/by-staff/${data.staffId}?startDate=${startDate}&endDate=${endDate}`}>
                                                    <Eye className="h-4 w-4 mr-2" />
                                                    View Audit
                                                </Link>
                                            </Button>
                                        </TableCell>
                                    )}
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={colSpan} className="text-center h-24">No activity found for the selected criteria.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
        }
    };

    if (!mounted || isLoading || (profile && !['admin', 'manager'].includes(profile.role))) {
        return <Skeleton className="h-screen w-full" />;
    }

    if (isPreviewMode && reportData) {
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
        <div className="space-y-6">
            <div className="flex justify-between items-center mb-6">
                <Button variant="ghost" onClick={() => router.back()}>
                    <ArrowLeft />
                    Back
                </Button>
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={handleClearFilters} size="sm">
                        <FilterX className="h-4 w-4 mr-2" />
                        Clear All
                    </Button>
                    <Button onClick={() => setIsPreviewMode(true)} className="gap-2">
                        <FileText className="h-4 w-4" />
                        Generate Report
                    </Button>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Trophy className="h-5 w-5 text-primary" /> Staff Performance Audit
                    </CardTitle>
                    <CardDescription>Select parameters to generate a detailed staff involvement report based on the point system.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                        <div className="grid gap-2">
                            <Label htmlFor="start-date">Start Date</Label>
                            <Input id="start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="end-date">To Date</Label>
                            <Input id="end-date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="staff-select">Staff Member</Label>
                            <Select value={selectedStaffId} onValueChange={(value) => setSelectedStaffId(value === 'all' ? '' : value)}>
                                <SelectTrigger id="staff-select">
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
                        <div className="grid gap-2">
                            <Label htmlFor="report-type">Report Context</Label>
                            <Select value={reportType} onValueChange={setReportType}>
                                <SelectTrigger id="report-type">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="summary">Workload Summary</SelectItem>
                                    <SelectItem value="attendance">Attendance Logs</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <Separator />

                    <div className="flex flex-col md:flex-row gap-4 items-center">
                        <div className="relative flex-1 w-full">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input 
                                placeholder="Search staff members by name..." 
                                value={searchTerm} 
                                onChange={(e) => setSearchTerm(e.target.value)} 
                                className="pl-8"
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <div className="flex justify-between items-center">
                        <div>
                            <CardTitle className="capitalize">{reportType.replace('-', ' ')} Matrix</CardTitle>
                            {reportType === 'summary' && isAdmin && isPointsEnabled && (
                                <CardDescription className="text-[10px] font-bold uppercase tracking-widest text-primary mt-1">Weighted by Involvement Points</CardDescription>
                            )}
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="rounded-md border">
                        {renderTable()}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
