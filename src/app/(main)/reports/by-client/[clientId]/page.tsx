
'use client';

import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Printer, FolderKanban, Wrench, LifeBuoy, MapPin, ShieldQuestion, Calendar, CheckCircle2, Clock, Globe } from 'lucide-react';
import { useFirestore, useCollection, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import type { Client, Project, AMC, Appointment, Ticket, Troubleshooting, CompanyProfile, SiteDetail } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, isWithinInterval } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Progress } from '@/components/ui/progress';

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

    const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
    const { data: companyProfile, isLoading: isCompanyLoading } = useDoc<CompanyProfile>(companyProfileRef);

    const isLoading = isClientLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isTicketsLoading || isTroubleshootingsLoading || isSitesLoading || isCompanyLoading;

    const auditData = useMemo(() => {
        if (isLoading || !startDate || !endDate || !client) return null;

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

        const clientProjects = (projects || []).filter(p => p.clientId === clientId);
        const clientAmcs = (amcs || []).filter(a => a.clientId === clientId);
        const clientTickets = (tickets || []).filter(t => t.clientId === clientId && isWithinInterval(new Date(t.createdAt), range));
        const clientTroubleshootings = (troubleshootings || []).filter(ts => ts.clientId === clientId && isWithinInterval(new Date(ts.date), range));
        const clientAppointments = (appointments || []).filter(appt => appt.clientId === clientId && isWithinInterval(new Date(appt.date), range));
        const clientSites = (siteDetails || []).filter(s => s.clientId === clientId);

        return {
            projects: clientProjects,
            amcs: clientAmcs,
            tickets: clientTickets,
            troubleshootings: clientTroubleshootings,
            appointments: clientAppointments,
            sites: clientSites,
        };

    }, [isLoading, startDate, endDate, clientId, client, projects, amcs, tickets, troubleshootings, appointments, siteDetails]);

    if (isLoading) {
        return <Skeleton className="h-screen w-full" />;
    }
    
    if (!client) {
        return <div className="p-12 text-center">Client information not found.</div>;
    }

    const reportRange = (startDate && endDate) ? `${format(new Date(startDate), 'PPP')} to ${format(new Date(endDate), 'PPP')}` : 'Full History';

    return (
        <div className="max-w-6xl mx-auto pb-12">
            <style type="text/css" media="print">
            {`
                @page { size: portrait; margin: 12mm; }
                body { font-size: 9pt; background: white !important; color: black !important; }
                .no-print { display: none !important; }
                main { padding: 0 !important; overflow: visible !important; }
                .card { border: 1px solid #e2e8f0 !important; box-shadow: none !important; margin-bottom: 4mm !important; }
                table { width: 100% !important; border-collapse: collapse !important; border: 1px solid #e2e8f0 !important; }
                th, td { border: 1px solid #e2e8f0 !important; padding: 6px !important; text-align: left !important; }
                th { background-color: #f8fafc !important; color: #475569 !important; font-weight: 800 !important; text-transform: uppercase !important; font-size: 7pt !important; }
                .badge { border: 1px solid #e2e8f0 !important; padding: 1px 4px !important; border-radius: 4px !important; }
                .text-primary { color: hsl(var(--primary)) !important; }
                section { break-inside: avoid; }
            `}
            </style>

            <div className="flex justify-between items-center mb-6 print:hidden">
                <Button variant="ghost" onClick={() => router.back()}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Report List
                </Button>
                <Button onClick={() => window.print()} className="gap-2">
                    <Printer className="h-4 w-4" />
                    Print Transaction Audit
                </Button>
            </div>

            {/* Header Branding */}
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
                    <p className="text-[8pt] text-slate-500 font-bold uppercase tracking-widest">Date Range: {reportRange}</p>
                    <p className="text-[7pt] text-slate-400 mt-1">Generated: {format(new Date(), 'PPP p')}</p>
                </div>
            </div>

            {/* Client Profile Summary */}
            <Card className="mb-6 overflow-hidden">
                <CardHeader className="bg-muted/30 pb-6">
                    <div className="flex justify-between items-start">
                        <div>
                            <CardTitle className="text-3xl font-black tracking-tight">{client.name}</CardTitle>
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
                                Registered: {format(new Date(client.createdAt), 'MMM yyyy')}
                            </Badge>
                        </div>
                    </div>
                </CardHeader>
            </Card>

            <div className="grid grid-cols-1 gap-8">
                {/* 1. Projects Section */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <FolderKanban className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">Project Portfolio</h3>
                    </div>
                    {auditData?.projects && auditData.projects.length > 0 ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Project Name</TableHead>
                                        <TableHead>Category</TableHead>
                                        <TableHead>Commenced</TableHead>
                                        <TableHead>Completion Progress</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditData.projects.map(p => {
                                        const tasks = p.workScopes?.flatMap(ws => ws.tasks) || [];
                                        const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                                        const doneQty = tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
                                        const progress = totalQty > 0 ? Math.round((doneQty / totalQty) * 100) : (tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0);
                                        
                                        return (
                                            <TableRow key={p.id}>
                                                <TableCell className="font-bold text-sm">{p.name}</TableCell>
                                                <TableCell className="text-xs uppercase font-medium">{p.category}</TableCell>
                                                <TableCell className="text-xs">{p.startDate ? format(new Date(p.startDate), 'PPP') : 'N/A'}</TableCell>
                                                <TableCell className="w-[200px]">
                                                    <div className="flex items-center gap-2">
                                                        <Progress value={progress} className="h-1.5 flex-1" />
                                                        <span className="text-[10px] font-black">{progress}%</span>
                                                    </div>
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

                {/* 2. AMCs Section */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <Wrench className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">Maintenance Contracts (AMC)</h3>
                    </div>
                    {auditData?.amcs && auditData.amcs.length > 0 ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Contract Name</TableHead>
                                        <TableHead>Type</TableHead>
                                        <TableHead>Validity</TableHead>
                                        <TableHead>PPM Frequency</TableHead>
                                        <TableHead>PPM Completion</TableHead>
                                        <TableHead>Status</TableHead>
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
                                                <TableCell className="text-xs">{format(new Date(a.startDate), 'MMM yy')} - {format(new Date(a.endDate), 'MMM yy')}</TableCell>
                                                <TableCell className="text-xs text-center">{a.ppmFrequency} / Year</TableCell>
                                                <TableCell className="text-xs text-center font-bold">{donePpm} of {totalPpm} Done</TableCell>
                                                <TableCell>
                                                    <Badge variant={a.status === 'active' ? 'default' : 'secondary'} className="h-5 text-[9px] font-black uppercase">{a.status}</Badge>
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

                {/* 3. Support Tickets */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <LifeBuoy className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">Support Desk History</h3>
                    </div>
                    {auditData?.tickets && auditData.tickets.length > 0 ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Ticket Date</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Priority</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Assigned To</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditData.tickets.map(t => (
                                        <TableRow key={t.id}>
                                            <TableCell className="text-xs">{format(new Date(t.createdAt), 'PPP')}</TableCell>
                                            <TableCell className="font-bold text-sm">{t.title}</TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className="h-5 text-[9px] font-black uppercase">{t.priority}</Badge>
                                            </TableCell>
                                            <TableCell>
                                                <Badge className="h-5 text-[9px] font-black uppercase">{t.status}</Badge>
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground italic">
                                                {t.assignedTo?.map(a => a.displayName).join(', ') || 'Unassigned'}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="p-8 text-center bg-muted/5 rounded-lg border border-dashed text-xs text-muted-foreground">No support tickets recorded in this period.</div>
                    )}
                </section>

                {/* 4. Troubleshooting & Activity Section */}
                <section>
                    <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                        <ShieldQuestion className="h-5 w-5 text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">Engagement & Resolution Log</h3>
                    </div>
                    {auditData && (auditData.troubleshootings.length > 0 || auditData.appointments.length > 0) ? (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Category</TableHead>
                                        <TableHead>Activity / Description</TableHead>
                                        <TableHead>Technical Personnel</TableHead>
                                        <TableHead>Resolution Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {/* Troubleshootings */}
                                    {auditData.troubleshootings.map(ts => (
                                        <TableRow key={ts.id}>
                                            <TableCell className="text-xs font-medium">{format(new Date(ts.date), 'MMM dd, yyyy')}</TableCell>
                                            <TableCell><span className="text-[10px] font-black text-orange-600 uppercase tracking-tighter">Troubleshooting</span></TableCell>
                                            <TableCell className="text-sm font-bold">{ts.title}</TableCell>
                                            <TableCell className="text-xs">{ts.members.map(m => m.displayName).join(', ')}</TableCell>
                                            <TableCell><Badge variant="outline" className="h-5 text-[9px] font-black uppercase border-orange-200 text-orange-700">{ts.status}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                    {/* Appointments */}
                                    {auditData.appointments.map(a => (
                                        <TableRow key={a.id}>
                                            <TableCell className="text-xs font-medium">{format(new Date(a.date), 'MMM dd, yyyy')}</TableCell>
                                            <TableCell><span className="text-[10px] font-black text-blue-600 uppercase tracking-tighter">Field Engagement</span></TableCell>
                                            <TableCell className="text-sm font-bold">{a.title}</TableCell>
                                            <TableCell className="text-xs">{a.members.map(m => m.displayName).join(', ')}</TableCell>
                                            <TableCell><Badge variant="outline" className="h-5 text-[9px] font-black uppercase">{a.status}</Badge></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="p-8 text-center bg-muted/5 rounded-lg border border-dashed text-xs text-muted-foreground">No field activity logged.</div>
                    )}
                </section>
            </div>

            {/* Official Footer */}
            <div className="hidden print:block mt-16 pt-12 border-t-2 border-slate-100">
                <div className="grid grid-cols-2 gap-20">
                    <div className="space-y-12">
                        <div className="border-b border-slate-300 pb-1"></div>
                        <p className="text-[8pt] font-black uppercase tracking-[0.2em] text-slate-400">Technical Department Head</p>
                    </div>
                    <div className="space-y-12 text-right">
                        <div className="border-b border-slate-300 pb-1"></div>
                        <p className="text-[8pt] font-black uppercase tracking-[0.2em] text-slate-400">Client Representative Sign-off</p>
                    </div>
                </div>
                <div className="text-center mt-12 opacity-30">
                    <p className="text-[7pt] text-slate-500 uppercase tracking-[0.4em] font-black">Crest Project Solutions Audit Protocol | Confidential</p>
                </div>
            </div>
        </div>
    );
}
