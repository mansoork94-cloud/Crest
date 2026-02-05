'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { UserProfile, Project, AMC, Appointment, Ticket, ProjectHandover, SiteVisit, PurchaseRequest } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays, isWithinInterval } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function ReportByUserPage() {
    const firestore = useFirestore();
    const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [selectedUserId, setSelectedUserId] = useState<string>('');

    // Fetch all necessary data
    const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
    const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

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
    
    const isLoading = isUsersLoading || isProjectsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isPurchaseRequestsLoading;

    const userReportData = useMemo(() => {
        if (isLoading || !startDate || !endDate || !allUsers || !projects || !appointments || !tickets || !siteVisits || !purchaseRequests) return [];

        let range;
        try {
            const start = new Date(startDate);
            const end = new Date(endDate);
            if (start > end) return [];
            start.setHours(0, 0, 0, 0);
            end.setHours(23, 59, 59, 999);
            range = { start, end };
        } catch (e) {
            return []; // Invalid date string
        }

        const usersToConsider = selectedUserId ? allUsers.filter(s => s.uid === selectedUserId) : allUsers;

        const report = usersToConsider.map(user => {
            const userProjects = projects.filter(p => p.memberUids?.includes(user.uid));

            const appointmentsCount = appointments.filter(appt => appt.memberUids?.includes(user.uid) && appt.date && isWithinInterval(new Date(appt.date), range)).length;
            const siteVisitsCount = siteVisits.filter(visit => visit.memberUids?.includes(user.uid) && visit.date && isWithinInterval(new Date(visit.date), range)).length;
            const ticketsAssignedCount = tickets.filter(ticket => ticket.assignedToUid === user.uid && ticket.createdAt && isWithinInterval(new Date(ticket.createdAt), range)).length;
            const ticketsSubmittedCount = tickets.filter(ticket => ticket.submittedByUid === user.uid && ticket.createdAt && isWithinInterval(new Date(ticket.createdAt), range)).length;
            const purchaseRequestsCount = purchaseRequests.filter(pr => pr.requestedByUid === user.uid && pr.createdAt && isWithinInterval(new Date(pr.createdAt), range)).length;
            
            let hoursLogged = 0;
            userProjects.forEach(p => {
                (p.groupWorkLogs || []).forEach(log => {
                    if (isWithinInterval(new Date(log.date), range)) {
                        const isUserInLog = log.users.some(u => u.uid === user.uid);
                        if (isUserInLog) {
                            const userCount = log.users.length || 1;
                            hoursLogged += (log.hours / userCount);
                        }
                    }
                });
            });

            return {
                userId: user.uid,
                userName: user.displayName || user.email,
                role: user.role,
                totalProjects: userProjects.length,
                appointmentsCount,
                siteVisitsCount,
                ticketsAssignedCount,
                ticketsSubmittedCount,
                purchaseRequestsCount,
                hoursLogged,
            };
        });

        return report.sort((a, b) => a.userName.localeCompare(b.userName));

    }, [allUsers, projects, appointments, siteVisits, tickets, purchaseRequests, isLoading, startDate, endDate, selectedUserId]);

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/reports">
                    <ArrowLeft />
                    Back to Reports
                </Link>
            </Button>
            <Card>
                <CardHeader>
                    <CardTitle>Report by User</CardTitle>
                    <CardDescription>A summary of all user activity within the selected date range.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col md:flex-row items-end gap-4 mb-6">
                        <div className="grid gap-2">
                            <Label htmlFor="start-date">Start Date</Label>
                            <Input id="start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="end-date">End Date</Label>
                            <Input id="end-date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="user-select">User</Label>
                            <Select value={selectedUserId} onValueChange={(value) => setSelectedUserId(value === 'all' ? '' : value)}>
                                <SelectTrigger id="user-select" className="w-[200px]">
                                    <SelectValue placeholder="All Users" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Users</SelectItem>
                                    {allUsers?.map(user => (
                                        <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="space-y-2">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    ) : (
                        <div className="rounded-md border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>User Name</TableHead>
                                        <TableHead>Role</TableHead>
                                        <TableHead className="text-center">Hours Logged</TableHead>
                                        <TableHead className="text-center">Total Projects</TableHead>
                                        <TableHead className="text-center">Appointments</TableHead>
                                        <TableHead className="text-center">Site Visits</TableHead>
                                        <TableHead className="text-center">Tickets Assigned</TableHead>
                                        <TableHead className="text-center">Tickets Submitted</TableHead>
                                        <TableHead className="text-center">Purchase Requests</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {userReportData.length > 0 ? userReportData.map(data => (
                                        <TableRow key={data.userId}>
                                            <TableCell className="font-medium">
                                                <Link href={`/reports/by-user/${data.userId}?startDate=${startDate}&endDate=${endDate}`} className="hover:underline">
                                                    {data.userName}
                                                </Link>
                                            </TableCell>
                                            <TableCell className="capitalize">{data.role}</TableCell>
                                            <TableCell className="text-center">{data.hoursLogged > 0 ? data.hoursLogged.toFixed(2) : '-'}</TableCell>
                                            <TableCell className="text-center">{data.totalProjects > 0 ? data.totalProjects : '-'}</TableCell>
                                            <TableCell className="text-center">{data.appointmentsCount > 0 ? data.appointmentsCount : '-'}</TableCell>
                                            <TableCell className="text-center">{data.siteVisitsCount > 0 ? data.siteVisitsCount : '-'}</TableCell>
                                            <TableCell className="text-center">{data.ticketsAssignedCount > 0 ? data.ticketsAssignedCount : '-'}</TableCell>
                                            <TableCell className="text-center">{data.ticketsSubmittedCount > 0 ? data.ticketsSubmittedCount : '-'}</TableCell>
                                            <TableCell className="text-center">{data.purchaseRequestsCount > 0 ? data.purchaseRequestsCount : '-'}</TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow>
                                            <TableCell colSpan={9} className="text-center h-24">No activity found for the selected users and period.</TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
