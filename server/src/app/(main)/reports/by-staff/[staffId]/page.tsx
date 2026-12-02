'use client';

import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useMemo, useState, useEffect, Suspense } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Printer, Clock, FileText, CheckCircle2, Wrench, ShieldQuestion, LifeBuoy, MapPin, Video, ClipboardList, ClipboardCheck, Moon, CalendarPlus, Trophy, Zap, MousePointer2, TrendingUp, FolderKanban } from 'lucide-react';
import { useFirestore, useCollection, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, Project, Appointment, SiteVisit, Ticket, PurchaseRequest, CompanyProfile, Troubleshooting, Meeting, GeneralTask, Inspection, AMC, PointWeights, PPMReport } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, isWithinInterval, startOfMonth, endOfDay, startOfDay } from 'date-fns';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

function StaffMemberReportContent() {
    const params = useParams<{ staffId: string }>();
    const searchParams = useSearchParams();
    const router = useRouter();
    const { profile: currentUser } = useAuth();
    const staffId = params.staffId;
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const firestore = useFirestore();

    const staffUserRef = useMemoFirebase(() => (firestore && staffId ? doc(firestore, 'users', staffId) : null), [firestore, staffId]);
    const { data: staffUser, isLoading: isStaffUserLoading } = useDoc<UserProfile>(staffUserRef);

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

    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        setMounted(true);
    }, []);

    const isAdmin = currentUser?.role === 'admin';
    const isLoading = isStaffUserLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isMeetingsLoading || isSiteVisitsLoading || isTicketsLoading || isTroubleshootingsLoading || areGeneralTasksLoading || areInspectionsLoading || isCompanyLoading;

    const reportData = useMemo(() => {
        if (!mounted || isLoading || !startDate || !endDate || !staffUser || !weights) return null;

        let range: Interval;
        try {
            const start = startOfDay(new Date(startDate));
            const end = endOfDay(new Date(endDate));
            if (start > end) return null;
            range = { start, end };
        } catch (e) {
            return null;
        }
        
        // System start date for overall points (supports exact ISO reset timestamp)
        const rawCalcStart = weights.calculationStartDate ? String(weights.calculationStartDate) : '';
        const overallStart = rawCalcStart
            ? (rawCalcStart.includes('T') ? new Date(rawCalcStart) : startOfDay(new Date(rawCalcStart)))
            : null;

        const activities: {
            date: Date;
            type: string;
            title: string;
            details: string;
            points: number;
            link?: string;
            icon?: React.ReactNode;
        }[] = [];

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

        let hoursLogged = 0;
        let totalAppUpdates = 0;
        let totalPoints = 0;

        // 1. Project Work & App Updates
        (projects || []).forEach(p => {
            const uniqueDates = new Set<string>();
            const isLead = p.members?.find(m => m.uid === staffId)?.role === 'lead';
            
            (p.groupWorkLogs || []).forEach(log => {
                const logDate = new Date(log.date);
                
                if (log.users.some(u => u.uid === staffId)) {
                    const isWithinRequestedRange = isWithinInterval(logDate, range);
                    const isWithinOverallRange = !overallStart || logDate >= overallStart;

                    const userWeight = log.users.length || 1;
                    const weightedHours = log.hours / userWeight;
                    
                    if (isWithinRequestedRange) {
                        hoursLogged += weightedHours;
                    }
                    
                    if (!uniqueDates.has(log.date)) {
                        uniqueDates.add(log.date);
                        const dailyPoints = (w.projectWork || 0) + (isLead ? (w.projectLead || 0) : 0);
                        
                        if (isWithinOverallRange) {
                            totalPoints += dailyPoints;
                        }

                        if (isWithinRequestedRange) {
                            activities.push({
                                date: logDate,
                                type: 'Project Work',
                                title: `Project Activity (${weightedHours.toFixed(2)} weighted hrs)`,
                                details: `Project: ${p.name}${isLead ? ' (Team Lead)' : ''}`,
                                points: dailyPoints,
                                link: `/projects/${p.id}`,
                                icon: <FolderKanban className="h-4 w-4 text-blue-500" />
                            });
                        }
                    }
                }
                if (log.createdByUid === staffId) {
                    const logDate = new Date(log.date);
                    const isWithinRequestedRange = isWithinInterval(logDate, range);
                    const isWithinOverallRange = !overallStart || logDate >= overallStart;

                    if (isWithinOverallRange) {
                        totalPoints += (w.appUpdate || 0);
                    }

                    if (isWithinRequestedRange) {
                        totalAppUpdates++;
                        activities.push({
                            date: logDate,
                            type: 'App Update',
                            title: `Data Entry: Daily Task Log`,
                            details: `Project: ${p.name}`,
                            points: (w.appUpdate || 0),
                            link: `/projects/${p.id}`,
                            icon: <MousePointer2 className="h-4 w-4 text-primary" />
                        });
                    }
                }
            });
        });

        // 2. AMC / PPM Visits & Reports
        (amcs || []).forEach(amc => {
            (amc.ppmVisits || []).forEach(visit => {
                const visitDate = new Date(visit.scheduledDate);
                const isWithinRequestedRange = isWithinInterval(visitDate, range);
                const isWithinOverallRange = !overallStart || visitDate >= overallStart;

                if (visit.status === 'Completed' && visit.members?.some(m => m.uid === staffId)) {
                    if (isWithinOverallRange) {
                        totalPoints += (w.ppmVisit || 0);
                    }

                    if (isWithinRequestedRange) {
                        activities.push({
                            date: visitDate,
                            type: 'PPM Visit',
                            title: `PPM Service Completed`,
                            details: `Client: ${amc.clientName} | AMC: ${amc.name}`,
                            points: (w.ppmVisit || 0),
                            link: `/amc/${amc.id}`,
                            icon: <Wrench className="h-4 w-4 text-orange-500" />
                        });
                    }
                }
            });
        });

        (ppmReports || []).forEach(r => {
            const rDate = new Date(r.createdAt);
            const isWithinRequestedRange = isWithinInterval(rDate, range);
            const isWithinOverallRange = !overallStart || rDate >= overallStart;

            if (r.createdByUid === staffId) {
                if (isWithinOverallRange) {
                    totalPoints += (w.appUpdate || 0);
                }

                if (isWithinRequestedRange) {
                    totalAppUpdates++;
                    activities.push({
                        date: rDate,
                        type: 'App Update',
                        title: `Data Entry: Maintenance Report`,
                        details: `Report for Visit ID: ${r.visitId}`,
                        points: (w.appUpdate || 0),
                        icon: <MousePointer2 className="h-4 w-4 text-primary" />
                    });
                }
            }
        });

        // 3. Troubleshooting & Updates
        (troubleshootings || []).forEach(ts => {
            const tsDate = new Date(ts.date);
            const isWithinRequestedRange = isWithinInterval(tsDate, range);
            const isWithinOverallRange = !overallStart || tsDate >= overallStart;

            if (ts.status === 'Resolved' && (ts.memberUids?.includes(staffId) || ts.assistanceUids?.includes(staffId))) {
                if (isWithinOverallRange) {
                    totalPoints += (w.troubleshooting || 0);
                }

                if (isWithinRequestedRange) {
                    activities.push({
                        date: tsDate,
                        type: 'Troubleshooting',
                        title: `Resolved: ${ts.title}`,
                        details: `Client: ${ts.clientName || 'Internal'}`,
                        points: (w.troubleshooting || 0),
                        link: `/troubleshooting/${ts.id}/edit`,
                        icon: <ShieldQuestion className="h-4 w-4 text-orange-600" />
                    });
                }
            }

            if (ts.updatedByUid === staffId) {
                const updateDate = ts.updatedAt ? new Date(ts.updatedAt) : tsDate;
                const isUpdateInRequestedRange = isWithinInterval(updateDate, range);
                const isUpdateInOverallRange = !overallStart || updateDate >= overallStart;

                if (isUpdateInOverallRange) {
                    totalPoints += (w.appUpdate || 0);
                }

                if (isUpdateInRequestedRange) {
                    totalAppUpdates++;
                    activities.push({
                        date: updateDate,
                        type: 'App Update',
                        title: `System Update: Troubleshooting`,
                        details: `Session: ${ts.title}`,
                        points: (w.appUpdate || 0),
                        link: `/troubleshooting/${ts.id}/edit`,
                        icon: <MousePointer2 className="h-4 w-4 text-primary" />
                    });
                }
            }
        });

        // 4. Appointments & Meetings (0 points)
        [...(appointments || []), ...(meetings || [])].forEach((item: any) => {
            const itemDate = new Date(item.date);
            if (isWithinInterval(itemDate, range) && item.memberUids?.includes(staffId)) {
                const isMeeting = item.id.startsWith('meeting');
                activities.push({
                    date: itemDate,
                    type: isMeeting ? 'Meeting' : 'Appointment',
                    title: item.title,
                    details: `With: ${item.clientName || 'Internal Staff'}`,
                    points: 0,
                    link: isMeeting ? `/meeting/${item.id}/edit` : `/appointment/${item.id}/edit`,
                    icon: isMeeting ? <Video className="h-4 w-4 text-cyan-500" /> : <CalendarPlus className="h-4 w-4 text-purple-500" />
                });
            }
        });

        // 5. Site Visits
        (siteVisits || []).forEach(item => {
            const itemDate = new Date(item.date);
            const isWithinRequestedRange = isWithinInterval(itemDate, range);
            const isWithinOverallRange = !overallStart || itemDate >= overallStart;

            if (item.memberUids?.includes(staffId)) {
                const isComplete = item.status === 'completed';
                const pts = isComplete ? (w.siteVisit || 0) : 0;
                
                if (isWithinOverallRange) {
                    totalPoints += pts;
                }

                if (isWithinRequestedRange) {
                    activities.push({
                        date: itemDate,
                        type: 'Site Visit',
                        title: item.title,
                        details: `Location: ${item.clientName || 'N/A'}${isComplete ? '' : ' (Planned)'}`,
                        points: pts,
                        link: `/site-visit/${item.id}/edit`,
                        icon: <MapPin className="h-4 w-4 text-teal-500" />
                    });
                }
            }
        });

        // 6. Support Tickets (0 points)
        (tickets || []).forEach(item => {
            const itemDate = new Date(item.createdAt);
            if (isWithinInterval(itemDate, range) && item.assignedToUids?.includes(staffId)) {
                activities.push({
                    date: itemDate,
                    type: 'Ticket Task',
                    title: item.title,
                    details: `Client: ${item.clientName} | Status: ${item.status}`,
                    points: 0,
                    link: `/tickets/${item.id}`,
                    icon: <LifeBuoy className="h-4 w-4 text-yellow-500" />
                });
            }
        });

        // 7. General Tasks & Updates
        (generalTasks || []).forEach(gt => {
            const taskDate = new Date(gt.dueDate);
            const isWithinRequestedRange = isWithinInterval(taskDate, range);
            const isWithinOverallRange = !overallStart || taskDate >= overallStart;

            if (gt.status === 'Done' && (gt.memberUids?.includes(staffId) || gt.assistanceUids?.includes(staffId))) {
                if (isWithinOverallRange) {
                    totalPoints += (w.generalTask || 0);
                }

                if (isWithinRequestedRange) {
                    activities.push({
                        date: taskDate,
                        type: 'General Task',
                        title: `Done: ${gt.title}`,
                        details: `Priority: ${gt.priority}`,
                        points: (w.generalTask || 0),
                        link: `/general-tasks/${gt.id}/edit`,
                        icon: <ClipboardList className="h-4 w-4 text-indigo-500" />
                    });
                }
            }

            if (gt.updatedByUid === staffId) {
                const updateDate = gt.updatedAt ? new Date(gt.updatedAt) : taskDate;
                const isUpdateInRequestedRange = isWithinInterval(updateDate, range);
                const isUpdateInOverallRange = !overallStart || updateDate >= overallStart;

                if (isUpdateInOverallRange) {
                    totalPoints += (w.appUpdate || 0);
                }

                if (isUpdateInRequestedRange) {
                    totalAppUpdates++;
                    activities.push({
                        date: updateDate,
                        type: 'App Update',
                        title: `System Update: General Task`,
                        details: `Task: ${gt.title}`,
                        points: (w.appUpdate || 0),
                        link: `/general-tasks/${gt.id}/edit`,
                        icon: <MousePointer2 className="h-4 w-4 text-primary" />
                    });
                }
            }
        });

        // 8. Inspections & Updates
        (inspections || []).forEach(i => {
            const iDate = new Date(i.date);
            const isWithinRequestedRange = isWithinInterval(iDate, range);
            const isWithinOverallRange = !overallStart || iDate >= overallStart;

            if (i.status === 'Completed' && i.inspectorUids?.includes(staffId)) {
                if (isWithinOverallRange) {
                    totalPoints += (w.inspection || 0);
                }

                if (isWithinRequestedRange) {
                    activities.push({
                        date: iDate,
                        type: 'Inspection',
                        title: `Audit Finalized: ${i.title}`,
                        details: `Site: ${i.siteName} | Status: ${i.status}`,
                        points: (w.inspection || 0),
                        link: `/inspection/${i.id}/edit`,
                        icon: <ClipboardCheck className="h-4 w-4 text-green-500" />
                    });
                }
            }

            if (i.updatedByUid === staffId) {
                const updateDate = i.updatedAt ? new Date(i.updatedAt) : iDate;
                const isUpdateInRequestedRange = isWithinInterval(updateDate, range);
                const isUpdateInOverallRange = !overallStart || updateDate >= overallStart;

                if (isUpdateInOverallRange) {
                    totalPoints += (w.appUpdate || 0);
                }

                if (isUpdateInRequestedRange) {
                    totalAppUpdates++;
                    activities.push({
                        date: updateDate,
                        type: 'App Update',
                        title: `System Update: Inspection Audit`,
                        details: `Site: ${i.siteName}`,
                        points: (w.appUpdate || 0),
                        link: `/inspection/${i.id}/edit`,
                        icon: <MousePointer2 className="h-4 w-4 text-primary" />
                    });
                }
            }
        });

        return {
            activities: activities.sort((a, b) => b.date.getTime() - a.date.getTime()),
            hoursLogged,
            totalAppUpdates,
            points: Math.round(totalPoints),
        };

    }, [mounted, isLoading, startDate, endDate, staffId, staffUser, projects, amcs, troubleshootings, appointments, meetings, siteVisits, tickets, generalTasks, inspections, ppmReports, weights]);

    if (!mounted || isLoading) {
        return <Skeleton className="h-screen w-full" />;
    }
    
    if (!staffUser) {
        return <div className="p-12 text-center">Member not found.</div>;
    }

    const reportRange = (startDate && endDate) ? `${formatSafeDate(startDate, 'PPP')} to ${formatSafeDate(endDate, 'PPP')}` : 'Full History';

    return (
        <div className="max-w-5xl mx-auto pb-12">
            <style type="text/css" media="print">
            {`
                @page { size: portrait; margin: 12mm; }
                body { font-size: 9pt; background: white !important; color: black !important; }
                .no-print { display: none !important; }
                main { padding: 0 !important; overflow: visible !important; }
                .card { border: 1px solid #e2e8f0 !important; box-shadow: none !important; margin-bottom: 4mm !important; }
                table { width: 100% !important; border-collapse: collapse !important; border: 1px solid #e2e8f0 !important; }
                th, td { border: 1px solid #e2e8f0 !important; padding: 6px !important; }
                th { background-color: #f8fafc !important; color: #475569 !important; font-weight: 800 !important; text-transform: uppercase !important; font-size: 7pt !important; }
                .badge { border: 1px solid #e2e8f0 !important; padding: 1px 4px !important; border-radius: 4px !important; font-size: 7pt !important; }
                .text-primary { color: hsl(var(--primary)) !important; }
            `}
            </style>

            <div className="flex justify-between items-center mb-6 print:hidden">
                <Button variant="ghost" onClick={() => router.back()}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
                <Button onClick={() => window.print()} className="gap-2">
                    <Printer className="mr-2 h-4 w-4" />
                    Print Activity Audit
                </Button>
            </div>

            <div className="hidden print:flex justify-between items-start mb-8 border-b-2 pb-6 border-slate-100">
                <div className="flex items-center gap-4">
                    {companyProfile?.logoUrl && (
                        <img src={companyProfile.logoUrl} alt="Logo" className="h-14 w-auto object-contain" />
                    )}
                    <div>
                        <h1 className="text-xl font-black font-headline uppercase tracking-tight">{companyProfile?.name}</h1>
                        <p className="text-[8pt] text-slate-500 font-medium">{companyProfile?.address}</p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-lg font-black uppercase tracking-tighter text-primary">Staff Performance Audit</h2>
                    <p className="text-[8pt] text-slate-500 font-bold uppercase tracking-widest">Report Ref: {staffUser.staffId || 'EXT-' + staffUser.uid.slice(0, 5).toUpperCase()}</p>
                    <p className="text-[7pt] text-slate-400 mt-1">Generated: {format(new Date(), 'PPP p')}</p>
                </div>
            </div>

            <Card className="mb-6 overflow-hidden">
                <CardHeader className="bg-muted/30 pb-8">
                    <div className="flex items-center gap-6">
                        <Avatar className="h-20 w-20 border-4 border-background shadow-sm">
                            <AvatarImage src={staffUser.photoURL || undefined} alt={staffUser.displayName || ''} className="object-cover" />
                            <AvatarFallback className="text-2xl font-bold bg-primary/10 text-primary">{staffUser.displayName?.charAt(0) || '?'}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1">
                            <div className="flex items-center gap-3">
                                <CardTitle className="text-2xl font-black tracking-tight">{staffUser.displayName}</CardTitle>
                                {isAdmin && isPointsEnabled && (
                                    <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 h-7 px-3 font-black text-xs uppercase gap-1.5 shadow-sm">
                                        <Trophy className="h-3.5 w-3.5" /> {reportData?.points || 0} Overall Points
                                    </Badge>
                                )}
                            </div>
                            <p className="text-sm font-bold text-primary uppercase tracking-widest">{staffUser.jobTitle || staffUser.role}</p>
                            <CardDescription className="mt-1 font-medium italic">Audit Context Period: {reportRange}</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0 -mt-4">
                    <div className={cn("grid gap-4", (isAdmin && isPointsEnabled) ? "grid-cols-2 md:grid-cols-4" : "grid-cols-1 md:grid-cols-3")}>
                        {isAdmin && isPointsEnabled && (
                            <div className="p-4 bg-background border rounded-lg shadow-sm space-y-1 border-primary/20">
                                <p className="text-[9px] uppercase font-black text-muted-foreground tracking-widest">Involvement Points</p>
                                <div className="flex items-center gap-2">
                                    <Zap className="h-4 w-4 text-primary" />
                                    <p className="text-2xl font-black text-primary">{reportData?.points || 0}</p>
                                </div>
                            </div>
                        )}
                        <div className="p-4 bg-background border rounded-lg shadow-sm space-y-1">
                            <p className="text-[9px] uppercase font-black text-muted-foreground tracking-widest">App Updates</p>
                            <p className="text-2xl font-black text-primary">{reportData?.totalAppUpdates || 0}</p>
                        </div>
                        <div className="p-4 bg-background border rounded-lg shadow-sm space-y-1">
                            <p className="text-[9px] uppercase font-black text-muted-foreground tracking-widest">Weighted Hours</p>
                            <p className="text-2xl font-black">{reportData?.hoursLogged.toFixed(1) || '0.0'}</p>
                        </div>
                        <div className="p-4 bg-background border rounded-lg shadow-sm space-y-1">
                            <p className="text-[9px] uppercase font-black text-muted-foreground tracking-widest">Account Status</p>
                            <Badge variant={staffUser.status === 'active' ? 'default' : 'destructive'} className="h-6 font-bold uppercase text-[10px]">
                                {staffUser.status}
                            </Badge>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <FileText className="h-5 w-5 text-primary" />
                        Consolidated Activity Log
                    </CardTitle>
                    <CardDescription>Detailed record of technical involvement and system updates during the requested period.</CardDescription>
                </CardHeader>
                <CardContent>
                    {reportData?.activities && reportData.activities.length > 0 ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-muted/50">
                                        <TableHead className="w-[120px]">Date</TableHead>
                                        <TableHead className="w-[120px]">Category</TableHead>
                                        <TableHead>Activity Title</TableHead>
                                        {isAdmin && isPointsEnabled && <TableHead className="text-center w-[80px]">Pts</TableHead>}
                                        <TableHead>Context / Metadata</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {reportData.activities.map((item, index) => (
                                    <TableRow key={index} className="hover:bg-muted/30">
                                        <TableCell className="font-medium whitespace-nowrap text-xs">
                                            {format(item.date, 'MMM dd, yyyy')}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <div className="flex-shrink-0">{item.icon}</div>
                                                <span className="text-[10px] font-black uppercase tracking-tighter text-muted-foreground whitespace-nowrap">
                                                    {item.type}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            {item.link ? (
                                                <Link href={item.link} className="hover:underline text-sm font-bold text-foreground print:text-black">
                                                    {item.title}
                                                </Link>
                                            ) : (
                                                <span className="text-sm font-bold text-foreground print:text-black">{item.title}</span>
                                            )}
                                        </TableCell>
                                        {isAdmin && isPointsEnabled && (
                                            <TableCell className="text-center">
                                                <Badge variant="secondary" className="bg-primary/5 text-primary border-primary/10 font-bold">
                                                    +{item.points}
                                                </Badge>
                                            </TableCell>
                                        )}
                                        <TableCell className="text-xs text-muted-foreground italic leading-tight print:text-black">
                                            {item.details}
                                        </TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="text-center py-20 bg-muted/10 rounded-lg border border-dashed">
                            <CheckCircle2 className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                            <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest">No Activity Tracked</p>
                            <p className="text-xs text-muted-foreground mt-1">Try expanding the date range to see more results.</p>
                        </div>
                    )}
                </CardContent>
            </Card>
            
            <div className="hidden print:block mt-12 pt-8 border-t border-dashed">
                <div className="grid grid-cols-2 gap-12">
                    <div className="space-y-8">
                        <div className="border-b border-slate-300 pb-1"></div>
                        <p className="text-[8pt] font-black uppercase tracking-widest text-slate-400">Department Head Approval</p>
                    </div>
                    <div className="space-y-8 text-right">
                        <div className="border-b border-slate-300 pb-1"></div>
                        <p className="text-[8pt] font-black uppercase tracking-widest text-slate-400">Human Resources Verification</p>
                    </div>
                </div>
                <div className="text-center mt-12 opacity-30">
                    <p className="text-[7pt] text-slate-500 uppercase tracking-[0.3em]">Crest Project Solutions Audit System | Confidential</p>
                </div>
            </div>
        </div>
    );
}

function formatSafeDate(dateStr: string | undefined | null, formatStr: string) {
    if (!dateStr) return 'N/A';
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return 'N/A';
        return format(d, formatStr);
    } catch (e) {
        return 'N/A';
    }
}

export default function StaffMemberReportPage() {
    return (
        <Suspense fallback={<Skeleton className="h-screen w-full" />}>
            <StaffMemberReportContent />
        </Suspense>
    );
}

