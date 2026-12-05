
'use client';

import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useMemo, Suspense } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Printer, FolderKanban, Wrench, LifeBuoy, MapPin, ShieldQuestion, Calendar, CheckCircle2, Clock, Globe, ClipboardList, ClipboardCheck, FolderCheck, ShoppingCart, Info, Activity, Ban, Building2 } from 'lucide-react';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import type { Client, Project, AMC, Ticket, Troubleshooting, CompanyProfile, SiteDetail, SiteVisit, GeneralTask, Inspection, ProjectHandover, PurchaseRequest } from '@/lib/types';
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

function ClientTransactionAuditContent() {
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

    const isLoading = isClientLoading || isProjectsLoading || isAmcsLoading || isTicketsLoading || isTroubleshootingsLoading || isSitesLoading || isCompanyLoading || isSiteVisitsLoading || isGeneralTasksLoading || isInspectionsLoading || isHandoversLoading || isPurchaseRequestsLoading;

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
            siteVisits: clientSiteVisits,
            generalTasks: clientGeneralTasks,
            inspections: clientInspections,
            handovers: clientHandovers,
            purchaseRequests: clientPurchaseRequests,
            sites: clientSites,
        };

    }, [isLoading, startDate, endDate, clientId, client, projects, amcs, tickets, troubleshootings, siteDetails, siteVisits, generalTasks, inspections, handovers, purchaseRequests]);

    if (isLoading) {
        return <Skeleton className="h-screen w-full" />;
    }
    
    if (!client) {
        return <div className="p-12 text-center text-muted-foreground">Client record not found.</div>;
    }

    const reportRangeDisplay = (startDate && endDate) ? `${formatSafeDate(startDate, 'PPP')} to ${formatSafeDate(endDate, 'PPP')}` : 'Cumulative History';

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 print:p-0 print:max-w-none">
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

            <PageHeroBanner
                title={client.name}
                subtitle={`${client.companyName ? `${client.companyName} • ` : ''}Audit Range: ${reportRangeDisplay}`}
                badge={client.status || 'Open'}
                icon={<Building2 className="h-5 w-5" />}
                actions={
                    <>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.back()}
                            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 text-xs font-bold gap-1.5"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Back to Report List
                        </Button>
                        <Button
                            size="sm"
                            onClick={() => window.print()}
                            className="bg-white text-[#1d442d] hover:bg-emerald-50 rounded-xl h-9 text-xs font-bold gap-1.5 shadow-xs"
                        >
                            <Printer className="h-3.5 w-3.5" />
                            Print Technical Audit
                        </Button>
                    </>
                }
            />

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
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <div className="flex items-center gap-3 flex-wrap">
                                <CardTitle className="text-lg sm:text-xl font-extrabold tracking-tight text-gray-900">{client.name}</CardTitle>
                                <Badge variant={client.status === 'Open' ? 'default' : 'destructive'} className="h-6 px-2.5 uppercase font-bold text-[10px] tracking-wider rounded-full">
                                    {client.status === 'Open' ? <CheckCircle2 className="h-3 w-3 mr-1" /> : <Ban className="h-3 w-3 mr-1" />}
                                    {client.status || 'Open'}
                                </Badge>
                            </div>
                            {client.companyName && (
                                <p className="text-xs font-bold text-[#2e5b3e] uppercase tracking-wider mt-1">{client.companyName}</p>
                            )}
                            <div className="flex items-center gap-4 mt-2 flex-wrap">
                                {client.email && (
                                    <div className="flex items-center gap-1.5 text-xs text-gray-500">
                                        <Globe className="h-3.5 w-3.5 text-[#52ab76]" /> {client.email}
                                    </div>
                                )}
                                {client.mobileNumber && (
                                    <div className="flex items-center gap-1.5 text-xs text-gray-500">
                                        <MapPin className="h-3.5 w-3.5 text-[#52ab76]" /> {client.mobileNumber}
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="sm:text-right">
                            <Badge variant="outline" className="h-6 font-bold uppercase text-[10px] bg-emerald-50 text-[#2e5b3e] border-emerald-200">
                                Registered: {formatSafeDate(client.createdAt, 'MMM yyyy')}
                            </Badge>
                            <p className="text-[11px] font-semibold text-gray-500 mt-1.5">Audit Range: {reportRangeDisplay}</p>
                        </div>
                    </div>
                </CardHeader>
            </Card>

            {/* KPI Summary Cards */}
            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Projects"
                    value={auditData?.projects.length || 0}
                    icon={<FolderKanban className="h-4.5 w-4.5" />}
                    valueClassName="text-[#2e5b3e]"
                />
                <MatrixKpiCard
                    label="Active AMCs"
                    value={auditData?.amcs.length || 0}
                    icon={<Wrench className="h-4.5 w-4.5" />}
                    valueClassName="text-blue-700"
                    iconBgClassName="bg-blue-50 text-blue-600"
                />
                <MatrixKpiCard
                    label="Incidents & Repairs"
                    value={(auditData?.tickets.length || 0) + (auditData?.troubleshootings.length || 0)}
                    icon={<LifeBuoy className="h-4.5 w-4.5" />}
                    valueClassName="text-amber-700"
                    iconBgClassName="bg-amber-50 text-amber-600"
                />
                <MatrixKpiCard
                    label="Visits & Inspections"
                    value={(auditData?.siteVisits.length || 0) + (auditData?.inspections.length || 0)}
                    icon={<ClipboardCheck className="h-4.5 w-4.5" />}
                    valueClassName="text-emerald-700"
                    iconBgClassName="bg-emerald-50 text-emerald-600"
                />
            </MatrixKpiGrid>

            <div className="space-y-5">
                {/* 1. Sites Summary Section */}
                <section>
                    <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                    <MapPin className="h-4 w-4" />
                                </div>
                                Registered Site Inventory
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {auditData?.sites && auditData.sites.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4">Site Name</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Location / Address</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Type</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Cameras</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">NVRs</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Status</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {auditData.sites.map(s => (
                                                <TableRow key={s.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                                    <TableCell className="py-3 pl-4 font-bold text-xs sm:text-sm">{s.name}</TableCell>
                                                    <TableCell className="py-3 text-xs text-gray-500">{s.address || '---'}</TableCell>
                                                    <TableCell className="py-3 text-[10px] font-bold uppercase">{s.siteType || '---'}</TableCell>
                                                    <TableCell className="py-3 text-center text-xs font-bold">{s.totalCameras || 0}</TableCell>
                                                    <TableCell className="py-3 text-center text-xs font-bold">{s.totalNvrs || 0}</TableCell>
                                                    <TableCell className="py-3 pr-5">
                                                        <Badge variant={s.operationalStatus === 'Open' ? 'default' : 'destructive'} className="h-5 text-[9px] font-bold uppercase">{s.operationalStatus || 'Open'}</Badge>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-xs text-gray-500">No site inventory found.</div>
                            )}
                        </CardContent>
                    </Card>
                </section>

                {/* 2. Projects Section */}
                <section>
                    <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                    <FolderKanban className="h-4 w-4" />
                                </div>
                                Project Lifecycle Matrix
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {auditData?.projects && auditData.projects.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4">Project Name</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Category</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Start Date</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Current Completion</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Handover Status</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {auditData.projects.map(p => {
                                                const scopes = p.allowMultipleSites 
                                                  ? (p.projectSites || []).flatMap(s => s.workScopes || [])
                                                  : p.workScopes || [];
                                                const tasks = scopes.flatMap(ws => ws.tasks) || [];
                                                const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                                                const doneQty = tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
                                                const progress = totalQty > 0 ? Math.round((doneQty / totalQty) * 100) : (tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0);
                                                const handover = handovers?.find(h => h.projectId === p.id);
                                                
                                                return (
                                                    <TableRow key={p.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                                        <TableCell className="py-3 pl-4 font-bold text-xs sm:text-sm">{p.name}</TableCell>
                                                        <TableCell className="py-3 text-xs uppercase font-medium">{p.category}</TableCell>
                                                        <TableCell className="py-3 text-xs text-gray-600">{formatSafeDate(p.startDate, 'PPP')}</TableCell>
                                                        <TableCell className="py-3 w-[180px]">
                                                            <div className="flex items-center gap-2">
                                                                <Progress value={progress} className="h-1.5 flex-1" />
                                                                <span className="text-[10px] font-bold">{progress}%</span>
                                                            </div>
                                                        </TableCell>
                                                        <TableCell className="py-3 pr-5">
                                                            {handover ? (
                                                                <Badge className={cn(
                                                                    "h-5 text-[9px] font-bold uppercase",
                                                                    handover.status === 'accepted' || handover.status === 'acknowledged' ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"
                                                                )}>
                                                                    {handover.status}
                                                                </Badge>
                                                            ) : (
                                                                <span className="text-[11px] text-gray-400 italic">In Progress</span>
                                                            )}
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-xs text-gray-500">No project records found.</div>
                            )}
                        </CardContent>
                    </Card>
                </section>

                {/* 3. AMCs Section */}
                <section>
                    <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                    <Wrench className="h-4 w-4" />
                                </div>
                                Annual Maintenance Contracts (AMC)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {auditData?.amcs && auditData.amcs.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4">Contract Name</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Type</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Validity Period</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">PPM Level</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Service Status</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Account Status</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {auditData.amcs.map(a => {
                                                const totalPpm = a.ppmVisits?.length || 0;
                                                const donePpm = a.ppmVisits?.filter(v => v.status === 'Completed').length || 0;
                                                return (
                                                    <TableRow key={a.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                                        <TableCell className="py-3 pl-4 font-bold text-xs sm:text-sm">{a.name}</TableCell>
                                                        <TableCell className="py-3 text-[10px] font-bold uppercase">{a.amcType}</TableCell>
                                                        <TableCell className="py-3 text-xs whitespace-nowrap text-gray-600">{formatSafeDate(a.startDate, 'MMM yy')} - {formatSafeDate(a.endDate, 'MMM yy')}</TableCell>
                                                        <TableCell className="py-3 text-xs text-center">{a.ppmFrequency} Visits/Yr</TableCell>
                                                        <TableCell className="py-3 text-xs text-center font-bold">{donePpm} of {totalPpm} Verified</TableCell>
                                                        <TableCell className="py-3 pr-5">
                                                            <Badge variant={a.status === 'active' ? 'default' : 'destructive'} className="h-5 text-[9px] font-bold uppercase">{a.status}</Badge>
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-xs text-gray-500">No active maintenance contracts.</div>
                            )}
                        </CardContent>
                    </Card>
                </section>

                {/* 4. Incident Management Section */}
                <section>
                    <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                    <LifeBuoy className="h-4 w-4" />
                                </div>
                                Technical Incident &amp; Resolution Log
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {(auditData?.tickets && auditData.tickets.length > 0) || (auditData?.troubleshootings && auditData.troubleshootings.length > 0) ? (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4">Report Date</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Type</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Incident Title</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Severity / Level</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Resolution Status</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {auditData.tickets.map(t => (
                                                <TableRow key={t.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                                    <TableCell className="py-3 pl-4 text-xs text-gray-600">{formatSafeDate(t.createdAt, 'MMM dd, yyyy')}</TableCell>
                                                    <TableCell className="py-3 text-[10px] font-bold uppercase text-blue-600">Support Desk</TableCell>
                                                    <TableCell className="py-3 font-bold text-xs sm:text-sm">{t.title}</TableCell>
                                                    <TableCell className="py-3"><Badge variant="outline" className="h-5 text-[9px] font-bold uppercase">{t.priority}</Badge></TableCell>
                                                    <TableCell className="py-3 pr-5"><Badge className={cn("h-5 text-[9px] font-bold uppercase", statusStyles[t.status])}>{t.status}</Badge></TableCell>
                                                </TableRow>
                                            ))}
                                            {auditData.troubleshootings.map(ts => (
                                                <TableRow key={ts.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                                    <TableCell className="py-3 pl-4 text-xs text-gray-600">{formatSafeDate(ts.date, 'MMM dd, yyyy')}</TableCell>
                                                    <TableCell className="py-3 text-[10px] font-bold uppercase text-orange-600">Field Repair</TableCell>
                                                    <TableCell className="py-3 font-bold text-xs sm:text-sm">{ts.title}</TableCell>
                                                    <TableCell className="py-3"><span className="text-[10px] font-bold text-gray-500 uppercase">{ts.supportType} Support</span></TableCell>
                                                    <TableCell className="py-3 pr-5"><Badge variant="outline" className={cn("h-5 text-[9px] font-bold uppercase", statusStyles[ts.status])}>{ts.status}</Badge></TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-xs text-gray-500">No technical incidents recorded in this period.</div>
                            )}
                        </CardContent>
                    </Card>
                </section>

                {/* 5. Field Engagement Section */}
                <section>
                    <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                    <ClipboardCheck className="h-4 w-4" />
                                </div>
                                On-Site Engagement &amp; Inspections
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {auditData && (auditData.siteVisits.length > 0 || auditData.inspections.length > 0) ? (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4">Visit Date</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Engagement Type</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Summary / Purpose</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Technical Team</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Execution Status</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {auditData.siteVisits.map(sv => (
                                                <TableRow key={sv.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                                    <TableCell className="py-3 pl-4 text-xs text-gray-600">{formatSafeDate(sv.date, 'MMM dd, yyyy')}</TableCell>
                                                    <TableCell className="py-3 text-[10px] font-bold uppercase text-teal-600">Site Visit</TableCell>
                                                    <TableCell className="py-3 text-xs sm:text-sm font-bold">{sv.title}</TableCell>
                                                    <TableCell className="py-3 text-xs text-gray-500">{sv.members.map(m => m.displayName).join(', ')}</TableCell>
                                                    <TableCell className="py-3 pr-5"><Badge variant="outline" className="h-5 text-[9px] font-bold uppercase">{sv.status}</Badge></TableCell>
                                                </TableRow>
                                            ))}
                                            {auditData.inspections.map(i => (
                                                <TableRow key={i.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                                    <TableCell className="py-3 pl-4 text-xs text-gray-600">{formatSafeDate(i.date, 'MMM dd, yyyy')}</TableCell>
                                                    <TableCell className="py-3 text-[10px] font-bold uppercase text-green-600">Audit/Inspection</TableCell>
                                                    <TableCell className="py-3 text-xs sm:text-sm font-bold">{i.title}</TableCell>
                                                    <TableCell className="py-3 text-xs text-gray-500">{i.inspectors.map(ins => ins.displayName).join(', ')}</TableCell>
                                                    <TableCell className="py-3 pr-5"><Badge className={cn("h-5 text-[9px] font-bold uppercase", statusStyles[i.status])}>{i.status}</Badge></TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-xs text-gray-500">No field activity logged.</div>
                            )}
                        </CardContent>
                    </Card>
                </section>

                {/* 6. General Tasks Section */}
                <section>
                    <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                    <Activity className="h-4 w-4" />
                                </div>
                                General Service Tasks
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {auditData?.generalTasks && auditData.generalTasks.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4">Due Date</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Task Title</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Priority</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Team</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Status</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {auditData.generalTasks.map(gt => (
                                                <TableRow key={gt.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                                    <TableCell className="py-3 pl-4 text-xs text-gray-600">{formatSafeDate(gt.dueDate, 'MMM dd, yyyy')}</TableCell>
                                                    <TableCell className="py-3 font-bold text-xs sm:text-sm">{gt.title}</TableCell>
                                                    <TableCell className="py-3"><Badge variant="outline" className="h-5 text-[9px] font-bold uppercase">{gt.priority}</Badge></TableCell>
                                                    <TableCell className="py-3 text-xs text-gray-500">{gt.members?.map(m => m.displayName).join(', ') || 'N/A'}</TableCell>
                                                    <TableCell className="py-3 pr-5"><Badge className={cn("h-5 text-[9px] font-bold uppercase", statusStyles[gt.status])}>{gt.status}</Badge></TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-xs text-gray-500">No general tasks recorded in this period.</div>
                            )}
                        </CardContent>
                    </Card>
                </section>

                {/* 7. Procurement Section */}
                <section>
                    <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                    <ShoppingCart className="h-4 w-4" />
                                </div>
                                Associated Procurement Requests
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {auditData?.purchaseRequests && auditData.purchaseRequests.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4">Request Date</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Description</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Requested By</TableHead>
                                                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Status</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {auditData.purchaseRequests.map(pr => (
                                                <TableRow key={pr.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                                    <TableCell className="py-3 pl-4 text-xs text-gray-600">{formatSafeDate(pr.createdAt, 'MMM dd, yyyy')}</TableCell>
                                                    <TableCell className="py-3 font-bold text-xs sm:text-sm">{pr.title}</TableCell>
                                                    <TableCell className="py-3 text-xs text-gray-600">{pr.requestedByName}</TableCell>
                                                    <TableCell className="py-3 pr-5"><Badge variant="outline" className={cn("h-5 text-[9px] font-bold uppercase", pr.status === 'Rejected' ? "bg-red-50 text-red-700" : "")}>{pr.status}</Badge></TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-xs text-gray-500">No procurement transactions recorded.</div>
                            )}
                        </CardContent>
                    </Card>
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

export default function ClientTransactionAuditPage() {
    return (
        <Suspense fallback={<Skeleton className="h-screen w-full" />}>
            <ClientTransactionAuditContent />
        </Suspense>
    );
}

