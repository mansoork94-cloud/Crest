'use client';

import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Printer, FolderKanban, Wrench, LifeBuoy, MapPin, ShieldQuestion, Calendar, CheckCircle2, Clock, Globe, ClipboardList, ClipboardCheck, FolderCheck, ShoppingCart, Info, Activity, Ban } from 'lucide-react';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import type { Client, Project, AMC, Appointment, Ticket, Troubleshooting, CompanyProfile, SiteDetail, SiteVisit, GeneralTask, Inspection, ProjectHandover, PurchaseRequest } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Progress } from '@/components/ui/progress';

/**
 * Utility to safely format dates and avoid RangeErrors on invalid time values
 */
const formatSafeDate = (dateStr: string | undefined | null, formatStr: string, fallback = 'N/A') => {
    if (!dateStr) return fallback;
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return fallback;
        return format(d, formatStr);
    } catch (e) {
        return fallback;
    }
};

/**
 * Utility to check if a date string is within a range safely
 */
const isDateInRange = (dateStr: string | undefined | null, range: { start: Date, end: Date } | null) => {
    if (!dateStr || !range) return false;
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return false;
        return isWithinInterval(d, range);
    } catch {
        return false;
    }
};

const statusStyles: Record<string, string> = {
    'Done': 'bg-green-100 text-green-800 border-green-200',
    'Resolved': 'bg-green-100 text-green-800 border-green-200',
    'In Progress': 'bg-blue-100 text-blue-800 border-blue-200',
    'To-do': 'bg-gray-100 text-gray-800 border-gray-200',
    'Pending': 'bg-red-100 text-red-800 border-red-200',
    'Cancelled': 'bg-muted text-muted-foreground border-muted',
};

export default function ClientTransactionAuditPage() {
    const params = useParams<{ clientId: string }>();
    const searchParams = useSearchParams();
    const router = useRouter();
    const clientId = params.clientId;
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const firestore = useFirestore();
    const { profile } = useAuth();

    const clientRef = useMemoFirebase(() => (firestore && clientId ? doc(firestore, 'clients', clientId) : null), [firestore, clientId]);
    const { data: client, isLoading: isClientLoading } = useDoc<Client>(clientRef);

    const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
    const { data: projects, isLoading: isProjectsLoading } = useCollection<Project>(projectsCollection);

    const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
    const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

    const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
    const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

    const ticketsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'tickets') : null), [firestore]);
    const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsCollection);
    
    const troubleshootingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
    const { data: troubleshootings, isLoading: isTroubleshootingsLoading } = useCollection<Troubleshooting>(troubleshootingsCollection);

    const siteDetailsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
    const { data: siteDetails, isLoading: isSitesLoading } = useCollection<SiteDetail>(siteDetailsCollection);

    const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
    const { data: siteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

    const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
    const { data: generalTasks, isLoading: isGeneralTasksLoading } = useCollection<GeneralTask>(generalTasksCollection);

    const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
    const { data: inspections, isLoading: isInspectionsLoading } = useCollection<Inspection>(inspectionsCollection);

    const handoversCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'handovers') : null), [firestore]);
    const { data: handovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversCollection);

    const purchaseRequestsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'purchase-requests') : null), [firestore]);
    const { data: purchaseRequests, isLoading: isPurchaseRequestsLoading } = useCollection<PurchaseRequest>(purchaseRequestsCollection);

    const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
    const { data: companyProfile, isLoading: isCompanyLoading } = useDoc<CompanyProfile>(companyProfileRef);

    const isLoading = isClientLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isTicketsLoading || isTroubleshootingsLoading || isSitesLoading || isCompanyLoading || isSiteVisitsLoading || isGeneralTasksLoading || isInspectionsLoading || isHandoversLoading || isPurchaseRequestsLoading;

    const auditData = useMemo(() => {
        if (isLoading || !startDate || !endDate || !client) return null;

        let range: { start: Date, end: Date } | null = null;
        try {
            const start = startOfDay(new Date(startDate));
            const end = endOfDay(new Date(endDate));
            if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && start <= end) {
                range = { start, end };
            }
        } catch (e) {
            return null;
        }

        if (!range) return null;

        const clientProjects = (projects || []).filter(p => p.clientId === clientId);
        const clientProjectIds = new Set(clientProjects.map(p => p.id));
        const clientAmcs = (amcs || []).filter(a => a.clientId === clientId);
        const clientAmcIds = new Set(clientAmcs.map(a => a.id));
        const clientSites = (siteDetails || []).filter(s => s.clientId === clientId);
        const clientSiteIds = new Set(clientSites.map(s => s.id));

        const clientTickets = (tickets || []).filter(t => t.clientId === clientId && isDateInRange(t.createdAt, range));
        const clientTroubleshootings = (troubleshootings || []).filter(ts => ts.clientId === clientId && isDateInRange(ts.date, range));
        const clientAppointments = (appointments || []).filter(appt => appt.clientId === clientId && isDateInRange(appt.date, range));
        const clientSiteVisits = (siteVisits || []).filter(sv => sv.clientId === clientId && isDateInRange(sv.date, range));
        
        // Ensure all general tasks are captured without filtering out completed ones
        const clientGeneralTasks = (generalTasks || []).filter(gt => gt.clientId === clientId && isDateInRange(gt.dueDate, range));
        
        const clientInspections = (inspections || []).filter(i => 
            (i.clientId === clientId || clientSiteIds.has(i.siteId) || clientAmcIds.has(i.siteId)) && 
            isDateInRange(i.date, range)
        );

        const clientHandovers = (handovers || []).filter(h => h.clientId === clientId && isDateInRange(h.requestedAt, range));
        const clientPurchaseRequests = (purchaseRequests || []).filter(pr => pr.projectId && clientProjectIds.has(pr.projectId) && isDateInRange(pr.createdAt, range));

        return {
            projects: clientProjects,
            amcs: clientAmcs,
            tickets: clientTickets,
            troubleshootings: clientTroubleshootings,
            appointments: clientAppointments,
            siteVisits: clientSiteVisits,
            generalTasks: clientGeneralTasks,
            inspections: clientInspections,
            handovers: clientHandovers,
            purchaseRequests: clientPurchaseRequests,
            sites: clientSites,
        };

    }, [isLoading, startDate, endDate, clientId, client, projects, amcs, tickets, troubleshootings, appointments, siteDetails, siteVisits, generalTasks, inspections, handovers, purchaseRequests]);

    if (isLoading) {
        return <Skeleton className="h-screen w-full" />;
    }
    
    if (!client) {
        return <div className="p-12 text-center text-muted-foreground">Client record not found.</div>;
    }

    const reportRangeDisplay = (startDate && endDate) ? `${formatSafeDate(startDate, 'PPP')} to ${formatSafeDate(endDate, 'PPP')}` : 'Cumulative History';

    return (
        <div className="max-w-6xl mx-auto pb-12">
            <style type="text/css" media="print">
            {`
                @page { size: portrait; margin: 12mm; }
                body { font-size: 9pt; background: white !important; color: black !important; -webkit-print-color-adjust: exact; }
                .no-print { display: none !important; }
                main { padding: 0 !important; overflow: visible !important; }
                .card { border: 1px solid #e2e8f0 !important; box-shadow: none !important; margin-bottom: 4mm !important; break-inside: avoid; }
                table { width: 100% !important; border-collapse: collapse !important; border: 1px solid #e2e8f0 !important; }
                th, td { border: 1px solid #e2e8f0 !important; padding: 6px !important; text-align: left !important; }
                th { background-color: #f8fafc !important; color: #475569 !important; font-weight: 800 !important; text-transform: uppercase !important; font-size: 7pt !important; }
                .badge { border: 1px solid #e2e8f0 !important; padding: 1px 4px !important; border-radius: 4px !important; font-size: 7pt !important; }
                .text-primary { color: hsl(var(--primary)) !important; }
                section { break-inside: avoid; margin-bottom: 8mm; }
            `}
            </style>

            <div className="flex justify-between items-center mb-6 print:hidden">
                <Button variant="ghost" onClick={() => router.back()}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Report List
                </Button>
                <Button onClick={() => window.print()} className="gap-2">
                    <Printer className="mr-2 h-4 w-4" />
                    Print Technical Audit
                </Button>
            </div>

            {/* Print-Only Header Branding */}
            <div className="hidden print:flex justify-between items-start mb-8 border-b-2 pb-6 border-slate-100">
                <div className="flex items-center gap-4">
                    {companyProfile?.logoUrl && (
                        <img src={companyProfile.logoUrl} alt="Logo" className="h-14 w-auto object-contain" />
                    )}
                    <div>
                        <h1 className="text-xl font-black font-headline uppercase tracking-tight text-primary">{companyProfile?.name}</h1>
                        <p className="text-[8pt] text-slate-500 font-medium">{companyProfile?.address}</p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-lg font-black uppercase tracking-tighter">Client Transaction Audit</h2>
                    <p className="text-[8pt] text-slate-500 font-bold uppercase tracking-widest">Period: {reportRangeDisplay}</p>
                    <p className="text-[7pt] text-slate-400 mt-1">Generated: {format(new Date(), 'PPP p')}</p>
                </div>
            </div>

            {/* Client Profile Context */}
            <Card className="mb-6 overflow-hidden">
                <CardHeader className="bg-muted/30 pb-6">
                    <div className="flex justify-between items-start">
                        <div>
                            <div className="flex items-center gap-4">
                                <CardTitle className="text-3xl font-black tracking-tight">{client.name}</CardTitle>
                                <Badge variant={client.status === 'Open' ? 'default' : 'destructive'} className="h-7 px-3 uppercase font-black text-[10px] tracking-widest">
                                    {client.status === 'Open' ? <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> : <Ban className="h-3.5 w-3.5 mr-1" />}
                                    {client.status || 'Open'}
                                </Badge>
                            </div>
                            <p className="text-sm font-bold text-primary uppercase tracking-widest mt-1">{client.companyName}</p>
                            <div className="flex items-center gap-4 mt-3">
                                {client.email && (
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                        <Globe className="h-3.5 w-3.5" /> {client.email}
                                    </div>
                                )}
                                {client.mobileNumber && (
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                        <MapPin className="h-3.5 w-3.5" /> {client.mobileNumber}
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="text-right">
                            <Badge variant="outline" className="h-6 font-black uppercase text-[10px] bg-background">
                                Registered: {formatSafeDate(client.createdAt, 'MMM yyyy')}
                            </Badge>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-tighter mt-2">Audit Range: {reportRangeDisplay}</p>
                        </div>
                    </div>
                </CardHeader>
            </Card>

            <div className="space-y-12">
                {/* 1. Sites Summary Section */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <MapPin className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">Registered Site Inventory</h3>
                    </div>
                    {auditData?.sites && auditData.sites.length > 0 ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Site Name</TableHead>
                                        <TableHead>Location / Address</TableHead>
                                        <TableHead>Type</TableHead>
                                        <TableHead className="text-center">Cameras</TableHead>
                                        <TableHead className="text-center">NVRs</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditData.sites.map(s => (
                                        <TableRow key={s.id}>
                                            <TableCell className="font-bold text-sm">{s.name}</TableCell>
                                            <TableCell className="text-xs text-muted-foreground">{s.address || '---'}</TableCell>
                                            <TableCell className="text-[10px] font-black uppercase">{s.siteType || '---'}</TableCell>
                                            <TableCell className="text-center font-bold">{s.totalCameras || 0}</TableCell>
                                            <TableCell className="text-center font-bold">{s.totalNvrs || 0}</TableCell>
                                            <TableCell>
                                                <Badge variant={s.operationalStatus === 'Open' ? 'default' : 'destructive'} className="h-5 text-[8px] font-black uppercase">{s.operationalStatus || 'Open'}</Badge>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="p-8 text-center bg-muted/5 rounded-lg border border-dashed text-xs text-muted-foreground">No site inventory found.</div>
                    )}
                </section>

                {/* 2. Projects Section */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <FolderKanban className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">Project Lifecycle Matrix</h3>
                    </div>
                    {auditData?.projects && auditData.projects.length > 0 ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Project Name</TableHead>
                                        <TableHead>Category</TableHead>
                                        <TableHead>Start Date</TableHead>
                                        <TableHead>Current Completion</TableHead>
                                        <TableHead>Handover Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditData.projects.map(p => {
                                        const tasks = p.workScopes?.flatMap(ws => ws.tasks) || [];
                                        const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                                        const doneQty = tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
                                        const progress = totalQty > 0 ? Math.round((doneQty / totalQty) * 100) : (tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0);
                                        const handover = handovers?.find(h => h.projectId === p.id);
                                        
                                        return (
                                            <TableRow key={p.id}>
                                                <TableCell className="font-bold text-sm">{p.name}</TableCell>
                                                <TableCell className="text-xs uppercase font-medium">{p.category}</TableCell>
                                                <TableCell className="text-xs">{formatSafeDate(p.startDate, 'PPP')}</TableCell>
                                                <TableCell className="w-[180px]">
                                                    <div className="flex items-center gap-2">
                                                        <Progress value={progress} className="h-1.5 flex-1" />
                                                        <span className="text-[9px] font-black">{progress}%</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    {handover ? (
                                                        <Badge className={cn(
                                                            "h-5 text-[8px] font-black uppercase",
                                                            handover.status === 'accepted' || handover.status === 'acknowledged' ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"
                                                        )}>
                                                            {handover.status}
                                                        </Badge>
                                                    ) : (
                                                        <span className="text-[10px] text-muted-foreground italic">In Progress</span>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="p-8 text-center bg-muted/5 rounded-lg border border-dashed text-xs text-muted-foreground">No project records found.</div>
                    )}
                </section>

                {/* 3. AMCs Section */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <Wrench className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">Annual Maintenance Contracts (AMC)</h3>
                    </div>
                    {auditData?.amcs && auditData.amcs.length > 0 ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Contract Name</TableHead>
                                        <TableHead>Type</TableHead>
                                        <TableHead>Validity Period</TableHead>
                                        <TableHead>PPM Level</TableHead>
                                        <TableHead>Service Status</TableHead>
                                        <TableHead>Account Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditData.amcs.map(a => {
                                        const totalPpm = a.ppmVisits?.length || 0;
                                        const donePpm = a.ppmVisits?.filter(v => v.status === 'Completed').length || 0;
                                        return (
                                            <TableRow key={a.id}>
                                                <TableCell className="font-bold text-sm">{a.name}</TableCell>
                                                <TableCell className="text-[10px] font-black uppercase">{a.amcType}</TableCell>
                                                <TableCell className="text-xs whitespace-nowrap">{formatSafeDate(a.startDate, 'MMM yy')} - {formatSafeDate(a.endDate, 'MMM yy')}</TableCell>
                                                <TableCell className="text-xs text-center">{a.ppmFrequency} Visits/Yr</TableCell>
                                                <TableCell className="text-xs text-center font-bold">{donePpm} of {totalPpm} Verified</TableCell>
                                                <TableCell>
                                                    <Badge variant={a.status === 'active' ? 'default' : 'destructive'} className="h-5 text-[8px] font-black uppercase">{a.status}</Badge>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="p-8 text-center bg-muted/5 rounded-lg border border-dashed text-xs text-muted-foreground">No active maintenance contracts.</div>
                    )}
                </section>

                {/* 4. Incident Management Section */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <LifeBuoy className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">Technical Incident & Resolution Log</h3>
                    </div>
                    {(auditData?.tickets && auditData.tickets.length > 0) || (auditData?.troubleshootings && auditData.troubleshootings.length > 0) ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Report Date</TableHead>
                                        <TableHead>Type</TableHead>
                                        <TableHead>Incident Title</TableHead>
                                        <TableHead>Severity / Level</TableHead>
                                        <TableHead>Resolution Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditData.tickets.map(t => (
                                        <TableRow key={t.id}>
                                            <TableCell className="text-xs">{formatSafeDate(t.createdAt, 'MMM dd, yyyy')}</TableCell>
                                            <TableCell className="text-[9px] font-black uppercase text-blue-600">Support Desk</TableCell>
                                            <TableCell className="font-bold text-sm">{t.title}</TableCell>
                                            <TableCell><Badge variant="outline" className="h-5 text-[8px] font-black uppercase">{t.priority}</Badge></TableCell>
                                            <TableCell><Badge className={cn("h-5 text-[8px] font-black uppercase", statusStyles[t.status])}>{t.status}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                    {auditData.troubleshootings.map(ts => (
                                        <TableRow key={ts.id}>
                                            <TableCell className="text-xs">{formatSafeDate(ts.date, 'MMM dd, yyyy')}</TableCell>
                                            <TableCell className="text-[9px] font-black uppercase text-orange-600">Field Repair</TableCell>
                                            <TableCell className="font-bold text-sm">{ts.title}</TableCell>
                                            <TableCell><span className="text-[9px] font-bold text-muted-foreground uppercase">{ts.supportType} Support</span></TableCell>
                                            <TableCell><Badge variant="outline" className={cn("h-5 text-[8px] font-black uppercase", statusStyles[ts.status])}>{ts.status}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="p-8 text-center bg-muted/5 rounded-lg border border-dashed text-xs text-muted-foreground">No technical incidents recorded in this period.</div>
                    )}
                </section>

                {/* 5. Field Engagement Section */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <ClipboardCheck className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">On-Site Engagement & Inspections</h3>
                    </div>
                    {auditData && (auditData.appointments.length > 0 || auditData.siteVisits.length > 0 || auditData.inspections.length > 0) ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Visit Date</TableHead>
                                        <TableHead>Engagement Type</TableHead>
                                        <TableHead>Summary / Purpose</TableHead>
                                        <TableHead>Technical Team</TableHead>
                                        <TableHead>Execution Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditData.appointments.map(a => (
                                        <TableRow key={a.id}>
                                            <TableCell className="text-xs">{formatSafeDate(a.date, 'MMM dd, yyyy')}</TableCell>
                                            <TableCell className="text-[9px] font-black uppercase text-purple-600">Appointment</TableCell>
                                            <TableCell className="text-sm font-bold">{a.title}</TableCell>
                                            <TableCell className="text-[10px] italic">{a.members.map(m => m.displayName).join(', ')}</TableCell>
                                            <TableCell><Badge variant="outline" className="h-5 text-[8px] font-black uppercase">{a.status}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                    {auditData.siteVisits.map(sv => (
                                        <TableRow key={sv.id}>
                                            <TableCell className="text-xs">{formatSafeDate(sv.date, 'MMM dd, yyyy')}</TableCell>
                                            <TableCell className="text-[9px] font-black uppercase text-teal-600">Site Visit</TableCell>
                                            <TableCell className="text-sm font-bold">{sv.title}</TableCell>
                                            <TableCell className="text-[10px] italic">{sv.members.map(m => m.displayName).join(', ')}</TableCell>
                                            <TableCell><Badge variant="outline" className="h-5 text-[8px] font-black uppercase">{sv.status}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                    {auditData.inspections.map(i => (
                                        <TableRow key={i.id}>
                                            <TableCell className="text-xs">{formatSafeDate(i.date, 'MMM dd, yyyy')}</TableCell>
                                            <TableCell className="text-[9px] font-black uppercase text-green-600">Audit/Inspection</TableCell>
                                            <TableCell className="text-sm font-bold">{i.title}</TableCell>
                                            <TableCell className="text-[10px] italic">{i.inspectors.map(ins => ins.displayName).join(', ')}</TableCell>
                                            <TableCell><Badge className={cn("h-5 text-[8px] font-black uppercase", statusStyles[i.status])}>{i.status}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="p-8 text-center bg-muted/5 rounded-lg border border-dashed text-xs text-muted-foreground">No field activity logged.</div>
                    )}
                </section>

                {/* 6. General Tasks Section */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <Activity className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">General Service Tasks</h3>
                    </div>
                    {auditData?.generalTasks && auditData.generalTasks.length > 0 ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Due Date</TableHead>
                                        <TableHead>Task Title</TableHead>
                                        <TableHead>Priority</TableHead>
                                        <TableHead>Team</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditData.generalTasks.map(gt => (
                                        <TableRow key={gt.id}>
                                            <TableCell className="text-xs">{formatSafeDate(gt.dueDate, 'MMM dd, yyyy')}</TableCell>
                                            <TableCell className="font-bold text-sm">{gt.title}</TableCell>
                                            <TableCell><Badge variant="outline" className="h-5 text-[8px] font-black uppercase">{gt.priority}</Badge></TableCell>
                                            <TableCell className="text-[10px] italic">{gt.members?.map(m => m.displayName).join(', ') || 'N/A'}</TableCell>
                                            <TableCell><Badge className={cn("h-5 text-[8px] font-black uppercase", statusStyles[gt.status])}>{gt.status}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="p-8 text-center bg-muted/5 rounded-lg border border-dashed text-xs text-muted-foreground">No general tasks recorded in this period.</div>
                    )}
                </section>

                {/* 7. Procurement Section */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <ShoppingCart className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">Associated Procurement Requests</h3>
                    </div>
                    {auditData?.purchaseRequests && auditData.purchaseRequests.length > 0 ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Request Date</TableHead>
                                        <TableHead>Description</TableHead>
                                        <TableHead>Requested By</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditData.purchaseRequests.map(pr => (
                                        <TableRow key={pr.id}>
                                            <TableCell className="text-xs">{formatSafeDate(pr.createdAt, 'MMM dd, yyyy')}</TableCell>
                                            <TableCell className="font-bold text-sm">{pr.title}</TableCell>
                                            <TableCell className="text-xs">{pr.requestedByName}</TableCell>
                                            <TableCell><Badge variant="outline" className={cn("h-5 text-[8px] font-black uppercase", pr.status === 'Rejected' ? "bg-red-50 text-red-700" : "")}>{pr.status}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="p-8 text-center bg-muted/5 rounded-lg border border-dashed text-xs text-muted-foreground">No procurement transactions recorded.</div>
                    )}
                </section>
            </div>

            {/* Print Signature Footer */}
            <div className="hidden print:block mt-16 pt-12 border-t-2 border-slate-100">
                <div className="grid grid-cols-2 gap-24">
                    <div className="space-y-12">
                        <div className="border-b border-slate-300 pb-1"></div>
                        <p className="text-[7pt] font-black uppercase tracking-[0.2em] text-slate-400">Technical Operations Manager</p>
                    </div>
                    <div className="space-y-12 text-right">
                        <div className="border-b border-slate-300 pb-1"></div>
                        <p className="text-[7pt] font-black uppercase tracking-[0.2em] text-slate-400">Client Representative Acknowledgement</p>
                    </div>
                </div>
                <div className="text-center mt-16 opacity-30">
                    <p className="text-[6pt] text-slate-500 uppercase tracking-[0.4em] font-black">Crest Project Solutions Technical Audit Protocol | Confidential Document</p>
                </div>
            </div>
        </div>
    );
}
