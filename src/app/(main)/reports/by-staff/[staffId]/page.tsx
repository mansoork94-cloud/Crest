
'use client';

import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, Project, Appointment, SiteVisit, Ticket, PurchaseRequest, CompanyProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, isWithinInterval } from 'date-fns';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';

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

    const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
    const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

    const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
    const { data: siteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

    const ticketsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'tickets') : null), [firestore]);
    const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsCollection);
    
    const purchaseRequestsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'purchase-requests') : null), [firestore]);
    const { data: purchaseRequests, isLoading: isPurchaseRequestsLoading } = useCollection<PurchaseRequest>(purchaseRequestsCollection);

    const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
    const { data: companyProfile, isLoading: isCompanyLoading } = useDoc<CompanyProfile>(companyProfileRef);

    const isLoading = isStaffUserLoading || isProjectsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isPurchaseRequestsLoading || isCompanyLoading;

    const reportData = useMemo(() => {
        if (isLoading || !startDate || !endDate || !staffUser) return null;

        let range;
        try {
            const start = new Date(startDate);
            const end = new Date(endDate);
            if (start > end) return null;
            start.setUTCHours(0, 0, 0, 0);
            end.setUTCHours(23, 59, 59, 999);
            range = { start, end };
        } catch (e) {
            return null; // Invalid date string
        }

        const activities: {
            date: Date;
            type: string;
            title: string;
            details: string;
            link?: string;
        }[] = [];

        // Logged work from projects
        const userProjects = (projects || []).filter(p => p.memberUids?.includes(staffId));
        let hoursLogged = 0;
        userProjects.forEach(p => {
            (p.groupWorkLogs || []).forEach(log => {
                const logDate = new Date(log.date);
                logDate.setUTCHours(12,0,0,0);
                if (isWithinInterval(logDate, range)) {
                    const isUserInLog = log.users.some(u => u.uid === staffId);
                    if (isUserInLog) {
                        const userCount = log.users.length || 1;
                        hoursLogged += (log.hours / userCount);
                        activities.push({
                            date: logDate,
                            type: 'Project Work',
                            title: `Logged ${log.hours.toFixed(2)} hours`,
                            details: p.name,
                            link: `/projects/${p.id}`
                        });
                    }
                }
            });
        });
        
        // Appointments
        (appointments || []).forEach(item => {
            const itemDate = new Date(item.date);
            itemDate.setUTCHours(12,0,0,0);
            if (item.memberUids?.includes(staffId) && isWithinInterval(itemDate, range)) {
                activities.push({
                    date: itemDate,
                    type: 'Appointment',
                    title: item.title,
                    details: item.clientName || 'N/A',
                    link: `/appointment/${item.id}/edit`
                });
            }
        });
        
        // Site Visits
        (siteVisits || []).forEach(item => {
            const itemDate = new Date(item.date);
            itemDate.setUTCHours(12,0,0,0);
            if (item.memberUids?.includes(staffId) && isWithinInterval(itemDate, range)) {
                activities.push({
                    date: itemDate,
                    type: 'Site Visit',
                    title: item.title,
                    details: item.clientName || 'N/A',
                    link: `/site-visit/${item.id}/edit`
                });
            }
        });

        // Assigned Tickets
        (tickets || []).forEach(item => {
            const itemDate = new Date(item.createdAt);
            if (item.assignedToUid === staffId && isWithinInterval(itemDate, range)) {
                activities.push({
                    date: itemDate,
                    type: 'Ticket Assigned',
                    title: item.title,
                    details: item.clientName,
                    link: `/tickets/${item.id}`
                });
            }
        });
        
        // Purchase Requests
        (purchaseRequests || []).forEach(item => {
            const itemDate = new Date(item.createdAt);
            if (item.requestedByUid === staffId && isWithinInterval(itemDate, range)) {
                activities.push({
                    date: itemDate,
                    type: 'Purchase Request',
                    title: item.title,
                    details: item.projectName || 'N/A',
                    link: `/purchase-request/${item.id}`
                });
            }
        });
        
        const sortedActivities = activities.sort((a, b) => b.date.getTime() - a.date.getTime());

        return {
            activities: sortedActivities,
            hoursLogged: hoursLogged,
        };

    }, [isLoading, startDate, endDate, staffId, staffUser, projects, appointments, siteVisits, tickets, purchaseRequests]);

    if (isLoading) {
        return (
            <div>
                <Skeleton className="h-8 w-48 mb-6" />
                <Skeleton className="h-96 w-full" />
            </div>
        );
    }
    
    if (!staffUser) {
        return <div>Staff member not found.</div>
    }

    const reportRange = (startDate && endDate) ? `${format(new Date(startDate), 'PPP')} to ${format(new Date(endDate), 'PPP')}` : '...';

    return (
        <div className="max-w-5xl mx-auto pb-12">
            <style type="text/css" media="print">
            {`
                @page { size: portrait; margin: 15mm; }
                body { font-size: 10pt; background: white !important; color: black !important; }
                .no-print { display: none !important; }
                main { padding: 0 !important; overflow: visible !important; }
                .card { border: 1px solid #eee !important; box-shadow: none !important; margin-bottom: 5mm !important; }
                table { width: 100% !important; border-collapse: collapse !important; }
                th, td { border: 1px solid #ddd !important; padding: 6px !important; }
                th { background-color: #f9f9f9 !important; }
            `}
            </style>

            <div className="flex justify-between items-center mb-6 print:hidden">
                <Button variant="ghost" onClick={() => router.back()}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
                <Button onClick={() => window.print()} className="gap-2">
                    <Printer className="h-4 w-4" />
                    Print Detailed Report
                </Button>
            </div>

            <div className="hidden print:flex justify-between items-start mb-8 border-b pb-6">
                <div className="flex items-center gap-4">
                    {companyProfile?.logoUrl && (
                        <img src={companyProfile.logoUrl} alt={companyProfile.name} className="h-16 w-auto" />
                    )}
                    <div>
                        <h1 className="text-xl font-bold font-headline">{companyProfile?.name}</h1>
                        <p className="text-xs text-slate-500">{companyProfile?.address}</p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-lg font-black uppercase tracking-tighter text-primary">Staff Performance Audit</h2>
                    <p className="text-xs text-slate-500">Generated: {format(new Date(), 'PPP p')}</p>
                </div>
            </div>

            <Card className="mb-6">
                <CardHeader>
                    <div className="flex items-center gap-4">
                        <Avatar className="h-16 w-16">
                            <AvatarImage src={staffUser.photoURL || undefined} alt={staffUser.displayName || ''} />
                            <AvatarFallback>{staffUser.displayName?.charAt(0) || '?'}</AvatarFallback>
                        </Avatar>
                        <div>
                            <CardTitle className="text-2xl font-headline">{staffUser.displayName}</CardTitle>
                            <CardDescription>Activity from {reportRange}</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-2">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-muted/30 rounded-lg">
                        <div className="space-y-1">
                            <p className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Hours Logged</p>
                            <p className="text-xl font-bold">{reportData?.hoursLogged.toFixed(2) || '0.00'}</p>
                        </div>
                        <div className="space-y-1">
                            <p className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Total Activities</p>
                            <p className="text-xl font-bold">{reportData?.activities.length || 0}</p>
                        </div>
                        <div className="space-y-1">
                            <p className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Role</p>
                            <p className="text-xl font-bold capitalize">{staffUser.role}</p>
                        </div>
                        <div className="space-y-1">
                            <p className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Staff ID</p>
                            <p className="text-xl font-bold">{staffUser.staffId || 'N/A'}</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Activity Log</CardTitle>
                    <CardDescription>Comprehensive list of all tracked items for this period.</CardDescription>
                </CardHeader>
                <CardContent>
                    {reportData?.activities && reportData.activities.length > 0 ? (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="print:text-black font-bold">Date</TableHead>
                                    <TableHead className="print:text-black font-bold">Type</TableHead>
                                    <TableHead className="print:text-black font-bold">Title</TableHead>
                                    <TableHead className="print:text-black font-bold">Details</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                            {reportData.activities.map((item, index) => (
                                <TableRow key={index}>
                                    <TableCell className="print:text-black">{format(item.date, 'PPP')}</TableCell>
                                    <TableCell className="print:text-black font-medium">{item.type}</TableCell>
                                    <TableCell>
                                        <Link href={item.link || '#'} className="hover:underline text-primary print:text-black font-bold">
                                            {item.title}
                                        </Link>
                                    </TableCell>
                                    <TableCell className="print:text-black">{item.details}</TableCell>
                                </TableRow>
                            ))}
                            </TableBody>
                        </Table>
                    ) : <p className="text-muted-foreground text-center py-12">No activity found for this user in the selected period.</p>}
                </CardContent>
            </Card>
        </div>
    );
}
