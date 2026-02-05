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

export default function ReportByStaffPage() {
    const firestore = useFirestore();
    const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [selectedStaffId, setSelectedStaffId] = useState<string>('');

    // Fetch all necessary data
    const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
    const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

    const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
    const { data: projects, isLoading: isProjectsLoading } = useCollection<Project>(projectsCollection);

    const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
    const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

    const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
    const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

    const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
    const { data: siteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

    const ticketsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'tickets') : null), [firestore]);
    const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsCollection);
    
    const purchaseRequestsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'purchase-requests') : null), [firestore]);
    const { data: purchaseRequests, isLoading: isPurchaseRequestsLoading } = useCollection<PurchaseRequest>(purchaseRequestsCollection);

    const handoversCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'handovers') : null), [firestore]);
    const { data: allHandovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversCollection);
    
    const isLoading = isUsersLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isPurchaseRequestsLoading || isHandoversLoading;

    const staffUsers = useMemo(() => {
        if (!allUsers) return [];
        return allUsers.filter(u => ['admin', 'manager', 'staff'].includes(u.role));
    }, [allUsers]);

    const staffReportData = useMemo(() => {
        if (isLoading || !startDate || !endDate || !staffUsers || !projects || !amcs || !appointments || !tickets || !siteVisits || !purchaseRequests || !allHandovers) return [];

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

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;

        const report = staffToConsider.map(staff => {
            const userProjects = projects.filter(p => p.memberUids?.includes(staff.uid));

            let activeProjectsCount = 0;
            let accomplishedProjectsCount = 0;

            userProjects.forEach(project => {
                const allTasks = (project.workScopes || []).flatMap(ws => ws.tasks || []);
                let isAccomplishedByProgress = false;
                
                if (allTasks.length > 0) {
                    const totalProjectQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
                    if (totalProjectQuantity > 0) {
                        const totalProjectQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
                        const completionPercentage = (totalProjectQuantityDone / totalProjectQuantity) * 100;
                        if (completionPercentage >= 100) isAccomplishedByProgress = true;
                    } else {
                        if (allTasks.every(t => t.status === 'Done')) isAccomplishedByProgress = true;
                    }
                }
                
                const handoverAccepted = allHandovers?.some(h => h.projectId === project.id && (h.status === 'accepted' || h.status === 'acknowledged'));

                if (isAccomplishedByProgress && handoverAccepted) {
                    accomplishedProjectsCount++;
                } else {
                    activeProjectsCount++;
                }
            });

            const appointmentsCount = appointments.filter(appt => appt.memberUids?.includes(staff.uid) && appt.date && isWithinInterval(new Date(appt.date), range)).length;
            const siteVisitsCount = siteVisits.filter(visit => visit.memberUids?.includes(staff.uid) && visit.date && isWithinInterval(new Date(visit.date), range)).length;
            const ticketsAssignedCount = tickets.filter(ticket => ticket.assignedToUid === staff.uid && ticket.createdAt && isWithinInterval(new Date(ticket.createdAt), range)).length;
            const purchaseRequestsCount = purchaseRequests.filter(pr => pr.requestedByUid === staff.uid && pr.createdAt && isWithinInterval(new Date(pr.createdAt), range)).length;
            
            let hoursLogged = 0;
            userProjects.forEach(p => {
                (p.groupWorkLogs || []).forEach(log => {
                    if (isWithinInterval(new Date(log.date), range)) {
                        const isUserInLog = log.users.some(u => u.uid === staff.uid);
                        if (isUserInLog) {
                            const userCount = log.users.length || 1;
                            hoursLogged += (log.hours / userCount);
                        }
                    }
                });
            });

            return {
                staffId: staff.uid,
                staffName: staff.displayName || staff.email,
                totalProjects: userProjects.length,
                activeProjectsCount,
                accomplishedProjectsCount,
                appointmentsCount,
                siteVisitsCount,
                ticketsAssignedCount,
                purchaseRequestsCount,
                hoursLogged,
            };
        });

        return report.sort((a, b) => a.staffName.localeCompare(b.staffName));

    }, [staffUsers, projects, appointments, siteVisits, tickets, purchaseRequests, allHandovers, isLoading, startDate, endDate, selectedStaffId]);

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
                    <CardTitle>Report by Staff User</CardTitle>
                    <CardDescription>A summary of staff activity within the selected date range.</CardDescription>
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
                            <Label htmlFor="staff-select">Staff Member</Label>
                            <Select value={selectedStaffId} onValueChange={(value) => setSelectedStaffId(value === 'all' ? '' : value)}>
                                <SelectTrigger id="staff-select" className="w-[200px]">
                                    <SelectValue placeholder="All Staff" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Staff</SelectItem>
                                    {staffUsers?.map(staff => (
                                        <SelectItem key={staff.uid} value={staff.uid}>{staff.displayName || staff.email}</SelectItem>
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
                                        <TableHead>Staff Name</TableHead>
                                        <TableHead className="text-center">Hours Logged</TableHead>
                                        <TableHead className="text-center">Total Projects</TableHead>
                                        <TableHead className="text-center">Active Projects</TableHead>
                                        <TableHead className="text-center">Accomplished Projects</TableHead>
                                        <TableHead className="text-center">Appointments</TableHead>
                                        <TableHead className="text-center">Site Visits</TableHead>
                                        <TableHead className="text-center">Tickets Assigned</TableHead>
                                        <TableHead className="text-center">Purchase Requests</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {staffReportData.length > 0 ? staffReportData.map(data => (
                                        <TableRow key={data.staffId}>
                                            <TableCell className="font-medium">
                                                <Link href={`/reports/by-staff/${data.staffId}?startDate=${startDate}&endDate=${endDate}`} className="hover:underline">
                                                    {data.staffName}
                                                </Link>
                                            </TableCell>
                                            <TableCell className="text-center">{data.hoursLogged > 0 ? data.hoursLogged.toFixed(2) : '-'}</TableCell>
                                            <TableCell className="text-center">{data.totalProjects > 0 ? data.totalProjects : '-'}</TableCell>
                                            <TableCell className="text-center">{data.activeProjectsCount > 0 ? data.activeProjectsCount : '-'}</TableCell>
                                            <TableCell className="text-center">{data.accomplishedProjectsCount > 0 ? data.accomplishedProjectsCount : '-'}</TableCell>
                                            <TableCell className="text-center">{data.appointmentsCount > 0 ? data.appointmentsCount : '-'}</TableCell>
                                            <TableCell className="text-center">{data.siteVisitsCount > 0 ? data.siteVisitsCount : '-'}</TableCell>
                                            <TableCell className="text-center">{data.ticketsAssignedCount > 0 ? data.ticketsAssignedCount : '-'}</TableCell>
                                            <TableCell className="text-center">{data.purchaseRequestsCount > 0 ? data.purchaseRequestsCount : '-'}</TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow>
                                            <TableCell colSpan={9} className="text-center h-24">No activity found for the selected staff and period.</TableCell>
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
