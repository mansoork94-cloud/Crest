'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, Project, Appointment, SiteVisit, Ticket, PurchaseRequest } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, isWithinInterval } from 'date-fns';

export default function UserMemberReportPage() {
    const params = useParams<{ userId: string }>();
    const searchParams = useSearchParams();
    const userId = params.userId;
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const firestore = useFirestore();

    const userRef = useMemoFirebase(() => (firestore && userId ? doc(firestore, 'users', userId) : null), [firestore, userId]);
    const { data: user, isLoading: isUserLoading } = useDoc<UserProfile>(userRef);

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

    const isLoading = isUserLoading || isProjectsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isPurchaseRequestsLoading;

    const reportData = useMemo(() => {
        if (isLoading || !startDate || !endDate || !user) return null;

        let range;
        try {
            const start = new Date(startDate);
            const end = new Date(endDate);
            if (start > end) return null;
            start.setHours(0, 0, 0, 0);
            end.setHours(23, 59, 59, 999);
            range = { start, end };
        } catch (e) {
            return null; // Invalid date string
        }

        const userProjects = (projects || []).filter(p => p.memberUids?.includes(userId));
        
        const userAppointments = (appointments || []).filter(appt => appt.memberUids?.includes(userId) && appt.date && isWithinInterval(new Date(appt.date), range));
        
        const userSiteVisits = (siteVisits || []).filter(visit => visit.memberUids?.includes(userId) && visit.date && isWithinInterval(new Date(visit.date), range));

        const userAssignedTickets = (tickets || []).filter(ticket => ticket.assignedToUid === userId && ticket.createdAt && isWithinInterval(new Date(ticket.createdAt), range));
        
        const userSubmittedTickets = (tickets || []).filter(ticket => ticket.submittedByUid === userId && ticket.createdAt && isWithinInterval(new Date(ticket.createdAt), range));
        
        const userPurchaseRequests = (purchaseRequests || []).filter(pr => pr.requestedByUid === userId && pr.createdAt && isWithinInterval(new Date(pr.createdAt), range));

        let hoursLogged = 0;
        userProjects.forEach(p => {
            (p.groupWorkLogs || []).forEach(log => {
                if (isWithinInterval(new Date(log.date), range)) {
                    const isUserInLog = log.users.some(u => u.uid === userId);
                    if (isUserInLog) {
                        const userCount = log.users.length || 1;
                        hoursLogged += (log.hours / userCount);
                    }
                }
            });
        });

        return {
            projects: userProjects,
            appointments: userAppointments,
            siteVisits: userSiteVisits,
            assignedTickets: userAssignedTickets,
            submittedTickets: userSubmittedTickets,
            purchaseRequests: userPurchaseRequests,
            hoursLogged: hoursLogged,
        };

    }, [isLoading, startDate, endDate, userId, user, projects, appointments, siteVisits, tickets, purchaseRequests]);

    if (isLoading) {
        return (
            <div>
                <Skeleton className="h-8 w-48 mb-6" />
                <Skeleton className="h-96 w-full" />
            </div>
        );
    }
    
    if (!user) {
        return <div>User not found.</div>
    }

    const reportRange = (startDate && endDate) ? `${format(new Date(startDate), 'PPP')} to ${format(new Date(endDate), 'PPP')}` : '...';

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/reports/by-user">
                    <ArrowLeft />
                    Back to User Report
                </Link>
            </Button>
            <Card className="mb-6">
                <CardHeader>
                    <CardTitle>Detailed Report for {user.displayName}</CardTitle>
                    <CardDescription>Activity from {reportRange}</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="text-lg">
                        <span className="font-semibold">Total Hours Logged:</span> {reportData?.hoursLogged.toFixed(2) || '0.00'}
                    </div>
                </CardContent>
            </Card>

            <div className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle>Projects</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {reportData?.projects && reportData.projects.length > 0 ? (
                             <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Project</TableHead>
                                        <TableHead>Client</TableHead>
                                        <TableHead>Category</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {reportData.projects.map(project => (
                                    <TableRow key={project.id}>
                                        <TableCell>{project.name}</TableCell>
                                        <TableCell>{project.clientName}</TableCell>
                                        <TableCell>{project.category}</TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        ) : <p className="text-muted-foreground">No projects in this period.</p>}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Appointments</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {reportData?.appointments && reportData.appointments.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Client</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {reportData.appointments.map(item => (
                                    <TableRow key={item.id}>
                                        <TableCell>{item.date ? format(new Date(item.date), 'PPP') : ''}</TableCell>
                                        <TableCell>{item.title}</TableCell>
                                        <TableCell>{item.clientName || 'N/A'}</TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        ) : <p className="text-muted-foreground">No appointments in this period.</p>}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Site Visits</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {reportData?.siteVisits && reportData.siteVisits.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Client</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {reportData.siteVisits.map(item => (
                                    <TableRow key={item.id}>
                                        <TableCell>{item.date ? format(new Date(item.date), 'PPP') : ''}</TableCell>
                                        <TableCell>{item.title}</TableCell>
                                        <TableCell>{item.clientName || 'N/A'}</TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        ) : <p className="text-muted-foreground">No site visits in this period.</p>}
                    </CardContent>
                </Card>
                
                <Card>
                    <CardHeader>
                        <CardTitle>Assigned Tickets</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {reportData?.assignedTickets && reportData.assignedTickets.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Created</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Client</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {reportData.assignedTickets.map(item => (
                                    <TableRow key={item.id}>
                                        <TableCell>{item.createdAt ? format(new Date(item.createdAt), 'PPP') : ''}</TableCell>
                                        <TableCell>{item.title}</TableCell>
                                        <TableCell>{item.clientName}</TableCell>
                                        <TableCell>{item.status}</TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        ) : <p className="text-muted-foreground">No tickets assigned in this period.</p>}
                    </CardContent>
                </Card>

                 <Card>
                    <CardHeader>
                        <CardTitle>Submitted Tickets</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {reportData?.submittedTickets && reportData.submittedTickets.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Created</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Client</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {reportData.submittedTickets.map(item => (
                                    <TableRow key={item.id}>
                                        <TableCell>{item.createdAt ? format(new Date(item.createdAt), 'PPP') : ''}</TableCell>
                                        <TableCell>{item.title}</TableCell>
                                        <TableCell>{item.clientName}</TableCell>
                                        <TableCell>{item.status}</TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        ) : <p className="text-muted-foreground">No tickets submitted in this period.</p>}
                    </CardContent>
                </Card>
                
                <Card>
                    <CardHeader>
                        <CardTitle>Purchase Requests</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {reportData?.purchaseRequests && reportData.purchaseRequests.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Created</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {reportData.purchaseRequests.map(item => (
                                    <TableRow key={item.id}>
                                        <TableCell>{item.createdAt ? format(new Date(item.createdAt), 'PPP') : ''}</TableCell>
                                        <TableCell>{item.title}</TableCell>
                                        <TableCell>{item.status}</TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        ) : <p className="text-muted-foreground">No purchase requests made in this period.</p>}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
