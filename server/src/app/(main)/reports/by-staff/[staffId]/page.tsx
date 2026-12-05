'use client';

import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useMemo, useState, useEffect, Suspense } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Printer, Clock, FileText, CheckCircle2, Wrench, ShieldQuestion, LifeBuoy, MapPin, Video, ClipboardList, ClipboardCheck, Moon, CalendarPlus, Trophy, Zap, MousePointer2, TrendingUp, FolderKanban, UserCheck } from 'lucide-react';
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
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 print:p-0 print:max-w-none">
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

            <PageHeroBanner
                title={staffUser.displayName || staffUser.email || 'Staff Report'}
                subtitle={`${staffUser.jobTitle || staffUser.role} • Audit Context Period: ${reportRange}`}
                badge={staffUser.status}
                icon={<UserCheck className="h-5 w-5" />}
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
                            size="sm"
                            onClick={() => window.print()}
                            className="bg-white text-[#1d442d] hover:bg-emerald-50 rounded-xl h-9 text-xs font-bold gap-1.5 shadow-xs"
                        >
                            <Printer className="h-3.5 w-3.5" />
                            Print Activity Audit
                        </Button>
                    </>
                }
            />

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

            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex items-center gap-4">
                        <Avatar className="h-14 w-14 border-2 border-white shadow-xs">
                            <AvatarImage src={staffUser.photoURL || undefined} alt={staffUser.displayName || ''} className="object-cover" />
                            <AvatarFallback className="text-lg font-bold bg-emerald-100 text-[#2e5b3e]">{staffUser.displayName?.charAt(0) || '?'}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <CardTitle className="text-lg sm:text-xl font-extrabold tracking-tight text-gray-900">{staffUser.displayName}</CardTitle>
                                {isAdmin && isPointsEnabled && (
                                    <Badge variant="secondary" className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80 h-6 px-2.5 font-bold text-[11px] uppercase gap-1 rounded-full">
                                        <Trophy className="h-3 w-3" /> {reportData?.points || 0} Overall Points
                                    </Badge>
                                )}
                                <Badge variant={staffUser.status === 'active' ? 'default' : 'destructive'} className="h-5 font-bold uppercase text-[9px] rounded-full">
                                    {staffUser.status}
                                </Badge>
                            </div>
                            <p className="text-xs font-bold text-[#2e5b3e] uppercase tracking-wider mt-0.5">{staffUser.jobTitle || staffUser.role}</p>
                            <CardDescription className="text-xs text-gray-500 mt-0.5">Audit Context Period: {reportRange}</CardDescription>
                        </div>
                    </div>
                </CardHeader>
            </Card>

            <MatrixKpiGrid className={(isAdmin && isPointsEnabled) ? undefined : "lg:grid-cols-3"}>
                {isAdmin && isPointsEnabled && (
                    <MatrixKpiCard
                        label="Involvement Points"
                        value={reportData?.points || 0}
                        icon={<Zap className="h-4.5 w-4.5" />}
                        valueClassName="text-[#2e5b3e]"
                    />
                )}
                <MatrixKpiCard
                    label="App Updates"
                    value={reportData?.totalAppUpdates || 0}
                    icon={<MousePointer2 className="h-4.5 w-4.5" />}
                    valueClassName="text-emerald-700"
                    iconBgClassName="bg-emerald-50 text-emerald-600"
                />
                <MatrixKpiCard
                    label="Weighted Hours"
                    value={reportData?.hoursLogged.toFixed(1) || '0.0'}
                    icon={<Clock className="h-4.5 w-4.5" />}
                    valueClassName="text-blue-700"
                    iconBgClassName="bg-blue-50 text-blue-600"
                />
                <MatrixKpiCard
                    label="Logged Activities"
                    value={reportData?.activities.length || 0}
                    icon={<CheckCircle2 className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-amber-50 text-amber-600"
                />
            </MatrixKpiGrid>

            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                            <FileText className="h-4.5 w-4.5" />
                        </div>
                        Consolidated Activity Log
                    </CardTitle>
                    <CardDescription className="text-xs text-gray-500">
                        Detailed record of technical involvement and system updates during the requested period.
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {reportData?.activities && reportData.activities.length > 0 ? (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                    <TableRow className="hover:bg-transparent border-none">
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4 w-[120px]">Date</TableHead>
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-[140px]">Category</TableHead>
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Activity Title</TableHead>
                                        {isAdmin && isPointsEnabled && <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center w-[80px]">Pts</TableHead>}
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Context / Metadata</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {reportData.activities.map((item, index) => (
                                    <TableRow key={index} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                        <TableCell className="py-3 pl-4 font-medium whitespace-nowrap text-xs text-gray-600">
                                            {format(item.date, 'MMM dd, yyyy')}
                                        </TableCell>
                                        <TableCell className="py-3">
                                            <div className="flex items-center gap-2">
                                                <div className="flex-shrink-0">{item.icon}</div>
                                                <span className="text-[10px] font-bold uppercase tracking-tight text-gray-500 whitespace-nowrap">
                                                    {item.type}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="py-3">
                                            {item.link ? (
                                                <Link href={item.link} className="hover:underline text-xs sm:text-sm font-bold text-gray-900 hover:text-[#2e5b3e] print:text-black">
                                                    {item.title}
                                                </Link>
                                            ) : (
                                                <span className="text-xs sm:text-sm font-bold text-gray-900 print:text-black">{item.title}</span>
                                            )}
                                        </TableCell>
                                        {isAdmin && isPointsEnabled && (
                                            <TableCell className="py-3 text-center">
                                                <Badge variant="secondary" className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80 font-bold rounded-full">
                                                    +{item.points}
                                                </Badge>
                                            </TableCell>
                                        )}
                                        <TableCell className="py-3 pr-5 text-xs text-gray-500 italic leading-tight print:text-black">
                                            {item.details}
                                        </TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="text-center py-14">
                            <CheckCircle2 className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                            <p className="text-xs font-bold text-gray-700 uppercase tracking-wider">No Activity Tracked</p>
                            <p className="text-[11px] text-gray-400 mt-1">Try expanding the date range to see more results.</p>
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

