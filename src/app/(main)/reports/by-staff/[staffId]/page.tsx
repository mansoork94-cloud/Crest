
'use client';

import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Printer, Clock, FileText, CheckCircle2, Wrench, ShieldQuestion, LifeBuoy, MapPin, Video, ClipboardList, ClipboardCheck, FolderKanban, CalendarPlus, Trophy, Zap, MousePointer2 } from 'lucide-react';
import { useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, Project, Appointment, SiteVisit, Ticket, PurchaseRequest, CompanyProfile, Troubleshooting, Meeting, GeneralTask, Inspection, AMC, PointWeights, PPMReport } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, isWithinInterval } from 'date-fns';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export default function StaffMemberReportPage() {
    const params = useParams<{ staffId: string }>();
    const searchParams = useSearchParams();
    const router = useRouter();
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

    const isLoading = isStaffUserLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isMeetingsLoading || isSiteVisitsLoading || isTicketsLoading || isTroubleshootingsLoading || areGeneralTasksLoading || areInspectionsLoading || isCompanyLoading;

    const reportData = useMemo(() => {
        if (isLoading || !startDate || !endDate || !staffUser) return null;

        let range: Interval;
        try {
            const start = new Date(startDate);
            const end = new Date(endDate);
            if (start > end) return null;
            start.setHours(0, 0, 0, 0);
            end.setHours(23, 59, 59, 999);
            range = { start, end };
        } catch (e) {
            return null;
        }

        const activities: {
            date: Date;
            type: string;
            title: string;
            details: string;
            link?: string;
            icon?: React.ReactNode;
        }[] = [];

        let troubleshootingCount = 0;
        let ppmVisitsCount = 0;
        let generalTasksCount = 0;
        let inspectionsCount = 0;
        let projectDaysCount = 0;
        let totalAppUpdates = 0;

        const w = weights || {
            projectWork: 10,
            troubleshooting: 15,
            ppmVisit: 12,
            inspection: 20,
            generalTask: 5,
            appUpdate: 2,
            projectLead: 5,
        };

        // 1. Project Work & App Updates
        let hoursLogged = 0;
        (projects || []).forEach(p => {
            const uniqueDates = new Set<string>();
            const isLead = p.members?.find(m => m.uid === staffId)?.role === 'lead';
            
            (p.groupWorkLogs || []).forEach(log => {
                const logDate = new Date(log.date);
                if (isWithinInterval(logDate, range)) {
                    if (log.users.some(u => u.uid === staffId)) {
                        const userWeight = log.users.length || 1;
                        const weightedHours = log.hours / userWeight;
                        hoursLogged += weightedHours;
                        uniqueDates.add(log.date);
                        activities.push({
                            date: logDate,
                            type: 'Project Work',
                            title: `Logged ${log.hours.toFixed(2)} hrs (${weightedHours.toFixed(2)} weighted)`,
                            details: `Project: ${p.name}${isLead ? ' (Team Lead)' : ''}`,
                            link: `/projects/${p.id}`,
                            icon: <FolderKanban className="h-4 w-4 text-blue-500" />
                        });
                    }
                    if (log.createdByUid === staffId) {
                        totalAppUpdates++;
                        activities.push({
                            date: logDate,
                            type: 'App Update',
                            title: `Data Entry: Daily Task Log`,
                            details: `Project: ${p.name}`,
                            link: `/projects/${p.id}`,
                            icon: <MousePointer2 className="h-4 w-4 text-primary" />
                        });
                    }
                }
            });
            const dailyRate = w.projectWork + (isLead ? (w.projectLead || 0) : 0);
            projectDaysCount += (uniqueDates.size * dailyRate / w.projectWork); // We'll recalculate final points later
        });

        // 2. AMC / PPM Visits & Reports
        (amcs || []).forEach(amc => {
            (amc.ppmVisits || []).forEach(visit => {
                const visitDate = new Date(visit.scheduledDate);
                if (isWithinInterval(visitDate, range) && visit.members?.some(m => m.uid === staffId)) {
                    if (visit.status === 'Completed') ppmVisitsCount++;
                    activities.push({
                        date: visitDate,
                        type: 'PPM Visit',
                        title: `PPM Service`,
                        details: `Client: ${amc.clientName} | AMC: ${amc.name}`,
                        link: `/amc/${amc.id}`,
                        icon: <Wrench className="h-4 w-4 text-orange-500" />
                    });
                }
            });
        });

        (ppmReports || []).forEach(r => {
            if (r.createdByUid === staffId && isWithinInterval(new Date(r.createdAt), range)) {
                totalAppUpdates++;
                activities.push({
                    date: new Date(r.createdAt),
                    type: 'App Update',
                    title: `Data Entry: Maintenance Report`,
                    details: `Report for Visit ID: ${r.visitId}`,
                    icon: <MousePointer2 className="h-4 w-4 text-primary" />
                });
            }
        });

        // 3. Troubleshooting & Updates
        (troubleshootings || []).forEach(ts => {
            const tsDate = new Date(ts.date);
            if (!isWithinInterval(tsDate, range)) return;

            if (ts.status === 'Resolved') {
                if (ts.memberUids?.includes(staffId) || ts.assistanceUids?.includes(staffId)) {
                    troubleshootingCount++;
                    activities.push({
                        date: tsDate,
                        type: 'Troubleshooting',
                        title: ts.title,
                        details: `Client: ${ts.clientName || 'Internal'}`,
                        link: `/troubleshooting/${ts.id}/edit`,
                        icon: <ShieldQuestion className="h-4 w-4 text-orange-600" />
                    });
                }
            }

            if (ts.updatedByUid === staffId) {
                totalAppUpdates++;
                activities.push({
                    date: ts.updatedAt ? new Date(ts.updatedAt) : tsDate,
                    type: 'App Update',
                    title: `System Update: Troubleshooting`,
                    details: `Session: ${ts.title}`,
                    link: `/troubleshooting/${ts.id}/edit`,
                    icon: <MousePointer2 className="h-4 w-4 text-primary" />
                });
            }
        });

        // 4. Appointments & Meetings
        [...(appointments || []), ...(meetings || [])].forEach((item: any) => {
            const itemDate = new Date(item.date);
            if (isWithinInterval(itemDate, range) && item.memberUids?.includes(staffId)) {
                const isMeeting = item.id.startsWith('meeting');
                activities.push({
                    date: itemDate,
                    type: isMeeting ? 'Meeting' : 'Appointment',
                    title: item.title,
                    details: `With: ${item.clientName || 'Internal Staff'}`,
                    link: isMeeting ? `/meeting/${item.id}/edit` : `/appointment/${item.id}/edit`,
                    icon: isMeeting ? <Video className="h-4 w-4 text-cyan-500" /> : <CalendarPlus className="h-4 w-4 text-purple-500" />
                });
            }
        });

        // 5. Site Visits
        (siteVisits || []).forEach(item => {
            const itemDate = new Date(item.date);
            if (isWithinInterval(itemDate, range) && item.memberUids?.includes(staffId)) {
                activities.push({
                    date: itemDate,
                    type: 'Site Visit',
                    title: item.title,
                    details: `Location: ${item.clientName || 'N/A'}`,
                    link: `/site-visit/${item.id}/edit`,
                    icon: <MapPin className="h-4 w-4 text-teal-500" />
                });
            }
        });

        // 6. Support Tickets
        (tickets || []).forEach(item => {
            const itemDate = new Date(item.createdAt);
            if (item.assignedToUids?.includes(staffId) && isWithinInterval(itemDate, range)) {
                activities.push({
                    date: itemDate,
                    type: 'Ticket Task',
                    title: item.title,
                    details: `Client: ${item.clientName} | Status: ${item.status}`,
                    link: `/tickets/${item.id}`,
                    icon: <LifeBuoy className="h-4 w-4 text-yellow-500" />
                });
            }
        });

        // 7. General Tasks & Updates
        (generalTasks || []).forEach(gt => {
            const taskDate = new Date(gt.dueDate);
            if (!isWithinInterval(taskDate, range)) return;

            if (gt.status === 'Done' && (gt.memberUids?.includes(staffId) || gt.assistanceUids?.includes(staffId))) {
                generalTasksCount++;
                activities.push({
                    date: taskDate,
                    type: 'General Task',
                    title: gt.title,
                    details: `Priority: ${gt.priority}`,
                    link: `/general-tasks/${gt.id}/edit`,
                    icon: <ClipboardList className="h-4 w-4 text-indigo-500" />
                });
            }

            if (gt.updatedByUid === staffId) {
                totalAppUpdates++;
                activities.push({
                    date: gt.updatedAt ? new Date(gt.updatedAt) : taskDate,
                    type: 'App Update',
                    title: `System Update: General Task`,
                    details: `Task: ${gt.title}`,
                    link: `/general-tasks/${gt.id}/edit`,
                    icon: <MousePointer2 className="h-4 w-4 text-primary" />
                });
            }
        });

        // 8. Inspections & Updates
        (inspections || []).forEach(i => {
            const iDate = new Date(i.date);
            if (!isWithinInterval(iDate, range)) return;

            if (i.status === 'Completed' && i.inspectorUids?.includes(staffId)) {
                inspectionsCount++;
                activities.push({
                    date: iDate,
                    type: 'Inspection',
                    title: i.title,
                    details: `Site: ${i.siteName} | Status: ${i.status}`,
                    link: `/inspection/${i.id}/edit`,
                    icon: <ClipboardCheck className="h-4 w-4 text-green-500" />
                });
            }

            if (i.updatedByUid === staffId) {
                totalAppUpdates++;
                activities.push({
                    date: i.updatedAt ? new Date(i.updatedAt) : iDate,
                    type: 'App Update',
                    title: `System Update: Inspection Audit`,
                    details: `Site: ${i.siteName}`,
                    link: `/inspection/${i.id}/edit`,
                    icon: <MousePointer2 className="h-4 w-4 text-primary" />
                });
            }
        });

        // Recalculate final points based on complex logic (Project Lead Bonus)
        let finalPoints = 0;
        projects.forEach(p => {
            const uniqueDates = new Set<string>();
            const isLead = p.members?.find(m => m.uid === staffId)?.role === 'lead';
            (p.groupWorkLogs || []).forEach(log => {
                if (isWithinInterval(new Date(log.date), range) && log.users.some(u => u.uid === staffId)) {
                    uniqueDates.add(log.date);
                }
            });
            const dailyRate = w.projectWork + (isLead ? (w.projectLead || 0) : 0);
            finalPoints += uniqueDates.size * dailyRate;
        });

        const modulePoints = (ppmVisitsCount * w.ppmVisit) + 
                            (troubleshootingCount * w.troubleshooting) + 
                            (generalTasksCount * w.generalTask) + 
                            (inspectionsCount * w.inspection) +
                            (totalAppUpdates * w.appUpdate);

        return {
            activities: activities.sort((a, b) => b.date.getTime() - a.date.getTime()),
            hoursLogged,
            totalAppUpdates,
            points: Math.round(finalPoints + modulePoints),
        };

    }, [isLoading, startDate, endDate, staffId, staffUser, projects, amcs, troubleshootings, appointments, meetings, siteVisits, tickets, generalTasks, inspections, ppmReports, weights]);

    if (isLoading) {
        return <Skeleton className="h-screen w-full" />;
    }
    
    if (!staffUser) {
        return <div className="p-12 text-center">Member not found.</div>;
    }

    const reportRange = (startDate && endDate) ? `${format(new Date(startDate), 'PPP')} to ${format(new Date(endDate), 'PPP')}` : 'Full History';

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
                                <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 h-7 px-3 font-black text-xs uppercase gap-1.5">
                                    <Trophy className="h-3.5 w-3.5" /> {reportData?.points} Points
                                </Badge>
                            </div>
                            <p className="text-sm font-bold text-primary uppercase tracking-widest">{staffUser.jobTitle || staffUser.role}</p>
                            <CardDescription className="mt-1 font-medium italic">Performance Period: {reportRange}</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0 -mt-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="p-4 bg-background border rounded-lg shadow-sm space-y-1">
                            <p className="text-[9px] uppercase font-black text-muted-foreground tracking-widest">Involvement Points</p>
                            <div className="flex items-center gap-2">
                                <Zap className="h-4 w-4 text-primary" />
                                <p className="text-2xl font-black text-primary">{reportData?.points || 0}</p>
                            </div>
                        </div>
                        <div className="p-4 bg-background border rounded-lg shadow-sm space-y-1">
                            <p className="text-[9px] uppercase font-black text-muted-foreground tracking-widest">App Updates</p>
                            <p className="text-2xl font-black text-primary">{reportData?.totalAppUpdates || 0}</p>
                        </div>
                        <div className="p-4 bg-background border rounded-lg shadow-sm space-y-1">
                            <p className="text-[9px] uppercase font-black text-muted-foreground tracking-widest">Total Deliverables</p>
                            <p className="text-2xl font-black">{reportData?.activities.filter(a => a.type !== 'App Update').length || 0}</p>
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
                    <CardDescription>Detailed record of every involvement and system update contributing to the performance score.</CardDescription>
                </CardHeader>
                <CardContent>
                    {reportData?.activities && reportData.activities.length > 0 ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-muted/50">
                                        <TableHead className="w-[140px]">Date</TableHead>
                                        <TableHead className="w-[120px]">Category</TableHead>
                                        <TableHead>Activity Title</TableHead>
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
