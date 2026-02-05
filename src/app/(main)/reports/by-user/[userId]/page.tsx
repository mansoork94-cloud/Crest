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
        const userProjects = (projects || []).filter(p => p.memberUids?.includes(userId));
        let hoursLogged = 0;
        userProjects.forEach(p => {
            (p.groupWorkLogs || []).forEach(log => {
                const logDate = new Date(log.date);
                logDate.setUTCHours(12, 0, 0, 0);
                if (isWithinInterval(logDate, range)) {
                    const isUserInLog = log.users.some(u => u.uid === userId);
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
            itemDate.setUTCHours(12, 0, 0, 0);
            if (item.memberUids?.includes(userId) && isWithinInterval(itemDate, range)) {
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
            itemDate.setUTCHours(12, 0, 0, 0);
            if (item.memberUids?.includes(userId) && isWithinInterval(itemDate, range)) {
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
            if (item.assignedToUid === userId && isWithinInterval(itemDate, range)) {
                activities.push({
                    date: itemDate,
                    type: 'Ticket Assigned',
                    title: item.title,
                    details: item.clientName,
                    link: `/tickets/${item.id}`
                });
            }
        });
        
        // Submitted Tickets
        (tickets || []).forEach(item => {
            const itemDate = new Date(item.createdAt);
            if (item.submittedByUid === userId && isWithinInterval(itemDate, range)) {
                 activities.push({
                    date: itemDate,
                    type: 'Ticket Submitted',
                    title: item.title,
                    details: item.clientName,
                    link: `/tickets/${item.id}`
                });
            }
        });
        
        // Purchase Requests
        (purchaseRequests || []).forEach(item => {
            const itemDate = new Date(item.createdAt);
            if (item.requestedByUid === userId && isWithinInterval(itemDate, range)) {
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
            hoursLogged,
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

             <Card>
                <CardHeader>
                    <CardTitle>Activity Log</CardTitle>
                    <CardDescription>A log of all activities for this user in the selected period.</CardDescription>
                </CardHeader>
                <CardContent>
                    {reportData?.activities && reportData.activities.length > 0 ? (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Title</TableHead>
                                    <TableHead>Details</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                            {reportData.activities.map((item, index) => (
                                <TableRow key={index}>
                                    <TableCell>{format(item.date, 'PPP')}</TableCell>
                                    <TableCell>{item.type}</TableCell>
                                    <TableCell>
                                        {item.link ? (
                                            <Link href={item.link} className="hover:underline text-primary">
                                                {item.title}
                                            </Link>
                                        ) : (
                                            item.title
                                        )}
                                    </TableCell>
                                    <TableCell>{item.details}</TableCell>
                                </TableRow>
                            ))}
                            </TableBody>
                        </Table>
                    ) : <p className="text-muted-foreground text-center py-8">No activity found for this user in the selected period.</p>}
                </CardContent>
            </Card>
        </div>
    );
}
