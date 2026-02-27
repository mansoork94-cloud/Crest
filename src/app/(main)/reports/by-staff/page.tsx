
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, ArrowUp, ArrowDown, Printer } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { UserProfile, Project, AMC, Appointment, Ticket, SiteVisit, PurchaseRequest, TimeAttendance, Troubleshooting, TicketStatus, Meeting, GeneralTask, Inspection } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays, isWithinInterval } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export default function ReportByStaffPage() {
    const firestore = useFirestore();
    const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [selectedStaffId, setSelectedStaffId] = useState<string>('');
    const [reportType, setReportType] = useState('summary');
    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'ascending' | 'descending' } | null>(null);

    // Fetch all necessary data
    const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
    const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

    const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
    const { data: projects, isLoading: isProjectsLoading } = useCollection<Project>(projectsCollection);

    const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
    const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

    const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
    const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

    const meetingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'meetings') : null), [firestore]);
    const { data: meetings, isLoading: isMeetingsLoading } = useCollection<Meeting>(meetingsCollection);

    const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
    const { data: siteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

    const ticketsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'tickets') : null), [firestore]);
    const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsCollection);
    
    const purchaseRequestsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'purchase-requests') : null), [firestore]);
    const { data: purchaseRequests, isLoading: isPurchaseRequestsLoading } = useCollection<PurchaseRequest>(purchaseRequestsCollection);

    const timeAttendanceCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'timeAttendance') : null), [firestore]);
    const { data: allAttendances, isLoading: isAttendanceLoading } = useCollection<TimeAttendance>(timeAttendanceCollection);

    const troubleshootingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
    const { data: troubleshootings, isLoading: isTroubleshootingsLoading } = useCollection<Troubleshooting>(troubleshootingsCollection);

    const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
    const { data: generalTasks, isLoading: isGeneralTasksLoading } = useCollection<GeneralTask>(generalTasksCollection);

    const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
    const { data: inspections, isLoading: isInspectionsLoading } = useCollection<Inspection>(inspectionsCollection);
    
    const isLoading = isUsersLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isPurchaseRequestsLoading || isAttendanceLoading || isTroubleshootingsLoading || isMeetingsLoading || isGeneralTasksLoading || isInspectionsLoading;

    const staffUsers = useMemo(() => {
        if (!allUsers) return [];
        return allUsers.filter(u => ['manager', 'staff', 'sales'].includes(u.role));
    }, [allUsers]);

    const dateRange = useMemo(() => {
        try {
            const start = new Date(startDate);
            const end = new Date(endDate);
            if (start > end) return null;
            start.setHours(0, 0, 0, 0);
            end.setHours(23, 59, 59, 999);
            return { start, end };
        } catch (e) {
            return null; // Invalid date string
        }
    }, [startDate, endDate]);

    const requestSort = (key: string) => {
        let direction: 'ascending' | 'descending' = 'ascending';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
          direction = 'descending';
        }
        setSortConfig({ key, direction });
    };
    
    const getSortIndicator = (key: string) => {
        if (!sortConfig || sortConfig.key !== key) return null;
        return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
    };

    const sortData = (data: any[]) => {
        if (!sortConfig) return data;
        return [...data].sort((a, b) => {
            const aValue = a[sortConfig.key];
            const bValue = b[sortConfig.key];
            if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
            return 0;
        });
    };

    const staffReportData = useMemo(() => {
        if (isLoading || !dateRange || !staffUsers || !projects || !appointments || !tickets || !siteVisits || !purchaseRequests || !troubleshootings || !amcs || !meetings || !generalTasks || !inspections) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;

        const report = staffToConsider.map(staff => {
            const userProjects = projects.filter(p => p.memberUids?.includes(staff.uid));

            const appointmentsCount = appointments.filter(appt => appt.memberUids?.includes(staff.uid) && appt.date && isWithinInterval(new Date(appt.date), dateRange)).length;
            const siteVisitsCount = siteVisits.filter(visit => visit.memberUids?.includes(staff.uid) && visit.date && isWithinInterval(new Date(visit.date), dateRange)).length;
            const ticketsAssignedCount = tickets.filter(ticket => ticket.assignedToUid === staff.uid && ticket.createdAt && isWithinInterval(new Date(ticket.createdAt), dateRange)).length;
            const purchaseRequestsCount = purchaseRequests.filter(pr => pr.requestedByUid === staff.uid && pr.createdAt && isWithinInterval(new Date(pr.createdAt), dateRange)).length;
            const troubleshootingCount = troubleshootings.filter(ts => ts.memberUids?.includes(staff.uid) && isWithinInterval(new Date(ts.date), dateRange)).length;
            
            const ppmVisitsCount = amcs.reduce((acc, amc) => {
                const visitsInRange = (amc.ppmVisits || []).filter(v => 
                    v.members?.some(m => m.uid === staff.uid) && 
                    isWithinInterval(new Date(v.scheduledDate), dateRange)
                ).length;
                return acc + visitsInRange;
            }, 0);

            const meetingsCount = meetings.filter(m => m.memberUids?.includes(staff.uid) && isWithinInterval(new Date(m.date), dateRange)).length;
            const generalTasksCount = generalTasks.filter(gt => (gt.memberUids?.includes(staff.uid) || gt.assistanceUids?.includes(staff.uid)) && isWithinInterval(new Date(gt.dueDate), dateRange)).length;
            const inspectionsCount = inspections.filter(i => i.inspectorUids?.includes(staff.uid) && isWithinInterval(new Date(i.date), dateRange)).length;

            let hoursLogged = 0;
            userProjects.forEach(p => {
                (p.groupWorkLogs || []).forEach(log => {
                    if (isWithinInterval(new Date(log.date), dateRange)) {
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
                appointmentsCount,
                siteVisitsCount,
                ticketsAssignedCount,
                purchaseRequestsCount,
                hoursLogged,
                troubleshootingCount,
                ppmVisitsCount,
                meetingsCount,
                generalTasksCount,
                inspectionsCount,
            };
        });

        return report;

    }, [staffUsers, projects, appointments, siteVisits, tickets, purchaseRequests, troubleshootings, amcs, meetings, generalTasks, inspections, isLoading, dateRange, selectedStaffId]);
    
    const attendanceReportData = useMemo(() => {
        if (isLoading || !allAttendances || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = staffToConsider.map(u => u.uid);

        return allAttendances
            .filter(att => staffIdsToConsider.includes(att.userId) && isWithinInterval(new Date(att.date), dateRange))
            .map(att => {
                const user = staffUsers.find(u => u.uid === att.userId);
                let duration = '-';
                if (att.checkInTime && att.checkOutTime) {
                    const checkIn = new Date(att.checkInTime);
                    const checkOut = new Date(att.checkOutTime);
                    const diffMs = checkOut.getTime() - checkIn.getTime();
                    const hours = Math.floor(diffMs / 3600000);
                    const minutes = Math.floor((diffMs % 3600000) / 60000);
                    duration = `${hours}h ${minutes}m`;
                }
                return {
                    ...att,
                    userName: user?.displayName || user?.email || 'Unknown',
                    duration
                };
            });
    }, [allAttendances, isLoading, dateRange, selectedStaffId, staffUsers]);

    const projectsReportData = useMemo(() => {
        if (isLoading || !projects || !staffUsers) return [];
    
        const staffIdsToConsider = selectedStaffId 
            ? new Set([selectedStaffId])
            : new Set(staffUsers.map(u => u.uid));
        
        return projects.filter(p => p.memberUids?.some(uid => staffIdsToConsider.has(uid)));
    
    }, [projects, isLoading, selectedStaffId, staffUsers]);

    const appointmentsReportData = useMemo(() => {
        if (isLoading || !appointments || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = new Set(staffToConsider.map(u => u.uid));

        return appointments
            .filter(appt => 
                appt.memberUids?.some(uid => staffIdsToConsider.has(uid)) &&
                isWithinInterval(new Date(appt.date), dateRange)
            )
            .map(appt => {
                const members = appt.members
                    .filter(m => staffIdsToConsider.has(m.uid))
                    .map(m => m.displayName)
                    .join(', ');
                return {
                    ...appt,
                    staffMembers: members
                };
            });

    }, [appointments, isLoading, dateRange, selectedStaffId, staffUsers]);
    
    const troubleshootingReportData = useMemo(() => {
        if (isLoading || !troubleshootings || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = new Set(staffToConsider.map(u => u.uid));

        return troubleshootings
            .filter(ts => 
                ts.memberUids?.some(uid => staffIdsToConsider.has(uid)) &&
                isWithinInterval(new Date(ts.date), dateRange)
            )
            .map(ts => {
                const members = ts.members
                    .filter(m => staffIdsToConsider.has(m.uid))
                    .map(m => m.displayName)
                    .join(', ');
                return {
                    ...ts,
                    staffMembers: members
                };
            });

    }, [troubleshootings, isLoading, dateRange, selectedStaffId, staffUsers]);

    const siteVisitsReportData = useMemo(() => {
        if (isLoading || !siteVisits || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = new Set(staffToConsider.map(u => u.uid));

        return siteVisits
            .filter(visit => 
                visit.memberUids?.some(uid => staffIdsToConsider.has(uid)) &&
                isWithinInterval(new Date(visit.date), dateRange)
            )
            .map(visit => {
                const members = visit.members
                    .filter(m => staffIdsToConsider.has(m.uid))
                    .map(m => m.displayName)
                    .join(', ');
                return {
                    ...visit,
                    staffMembers: members
                };
            });

    }, [siteVisits, isLoading, dateRange, selectedStaffId, staffUsers]);

    const ticketsReportData = useMemo(() => {
        if (isLoading || !tickets || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = new Set(staffToConsider.map(u => u.uid));

        return tickets
            .filter(ticket => 
                ticket.assignedToUid &&
                staffIdsToConsider.has(ticket.assignedToUid) &&
                isWithinInterval(new Date(ticket.createdAt), dateRange)
            );

    }, [tickets, isLoading, dateRange, selectedStaffId, staffUsers]);

    const ppmVisitsReportData = useMemo(() => {
        if (isLoading || !amcs || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = new Set(staffToConsider.map(u => u.uid));

        const result: any[] = [];
        amcs.forEach(amc => {
            (amc.ppmVisits || []).forEach(visit => {
                if (visit.members?.some(m => staffIdsToConsider.has(m.uid)) && isWithinInterval(new Date(visit.scheduledDate), dateRange)) {
                    result.push({
                        ...visit,
                        amcName: amc.name,
                        clientName: amc.clientName,
                        staffMembers: visit.members?.filter(m => staffIdsToConsider.has(m.uid)).map(m => m.displayName).join(', ')
                    });
                }
            });
        });
        return result;
    }, [amcs, isLoading, dateRange, selectedStaffId, staffUsers]);

    const meetingsReportData = useMemo(() => {
        if (isLoading || !meetings || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = new Set(staffToConsider.map(u => u.uid));

        return meetings
            .filter(m => 
                m.memberUids?.some(uid => staffIdsToConsider.has(uid)) &&
                isWithinInterval(new Date(m.date), dateRange)
            )
            .map(m => ({
                ...m,
                staffMembers: m.members.filter(mem => staffIdsToConsider.has(mem.uid)).map(mem => mem.displayName).join(', ')
            }));
    }, [meetings, isLoading, dateRange, selectedStaffId, staffUsers]);

    const generalTasksReportData = useMemo(() => {
        if (isLoading || !generalTasks || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = new Set(staffToConsider.map(u => u.uid));

        return generalTasks
            .filter(gt => 
                (gt.memberUids?.some(uid => staffIdsToConsider.has(uid)) || gt.assistanceUids?.some(uid => staffIdsToConsider.has(uid))) &&
                isWithinInterval(new Date(gt.dueDate), dateRange)
            )
            .map(gt => ({
                ...gt,
                staffMembers: gt.members.filter(m => staffIdsToConsider.has(m.uid)).map(m => m.displayName).join(', ')
            }));
    }, [generalTasks, isLoading, dateRange, selectedStaffId, staffUsers]);

    const inspectionsReportData = useMemo(() => {
        if (isLoading || !inspections || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = new Set(staffToConsider.map(u => u.uid));

        return inspections
            .filter(i => 
                i.inspectorUids?.some(uid => staffIdsToConsider.has(uid)) &&
                isWithinInterval(new Date(i.date), dateRange)
            )
            .map(i => ({
                ...i,
                staffMembers: i.inspectors.filter(ins => staffIdsToConsider.has(ins.uid)).map(ins => ins.displayName).join(', ')
            }));
    }, [inspections, isLoading, dateRange, selectedStaffId, staffUsers]);

    const getTroubleshootingBadgeVariant = (status: Troubleshooting['status']) => {
        switch (status) {
            case 'Resolved':
                return 'default';
            case 'Pending':
                return 'destructive';
            case 'In Progress':
                return 'outline';
            case 'Cancelled':
                return 'destructive';
            default:
                return 'secondary';
        }
    };
    
    const statusColors: Record<TicketStatus, string> = {
        Open: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
        'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
        Resolved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
        Closed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
    };

    const renderContent = () => {
        if (isLoading) {
             return (
                <div className="space-y-2 pt-4">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            );
        }

        switch(reportType) {
            case 'attendance':
                return (
                    <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('userName')}>Staff Name {getSortIndicator('userName')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('checkInTime')}>Check-in {getSortIndicator('checkInTime')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('checkOutTime')}>Check-out {getSortIndicator('checkOutTime')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('duration')}>Duration {getSortIndicator('duration')}</Button></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(attendanceReportData).length > 0 ? sortData(attendanceReportData).map((att: any) => (
                                    <TableRow key={att.id}>
                                        <TableCell className="print:text-black">{att.userName}</TableCell>
                                        <TableCell className="print:text-black">{format(new Date(att.date), 'PPP')}</TableCell>
                                        <TableCell className="print:text-black">{format(new Date(att.checkInTime), 'p')}</TableCell>
                                        <TableCell className="print:text-black">{att.checkOutTime ? format(new Date(att.checkOutTime), 'p') : 'Still checked in'}</TableCell>
                                        <TableCell className="print:text-black">{att.duration}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center h-24">No attendance records found for this period.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
            case 'projects':
                 return (
                    <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('name')}>Project {getSortIndicator('name')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                    <TableHead className="print:text-black font-bold">Members</TableHead>
                                    <TableHead className="print:text-black font-bold">Progress</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(projectsReportData).length > 0 ? sortData(projectsReportData).map((project: any) => {
                                    const allTasks = (project.workScopes || []).flatMap((ws: any) => ws.tasks || []);
                                    const totalProjectQuantity = allTasks.reduce((acc: number, task: any) => acc + (task.quantity || 0), 0);
                                    const totalProjectQuantityDone = allTasks.reduce((acc: number, task: any) => acc + (task.quantityDone || 0), 0);
                                    const completionPercentage = totalProjectQuantity > 0 ? (totalProjectQuantityDone / totalProjectQuantity) * 100 : 0;
                                    const projectStaffMembers = project.members?.filter((m: any) => {
                                        if (selectedStaffId) return m.uid === selectedStaffId;
                                        return staffUsers.some(su => su.uid === m.uid);
                                    });
                                    
                                    return (
                                        <TableRow key={project.id}>
                                            <TableCell>
                                                <Link href={`/projects/${project.id}`} className="hover:underline text-primary print:text-black print:font-bold">{project.name}</Link>
                                            </TableCell>
                                            <TableCell className="print:text-black">{project.clientName}</TableCell>
                                            <TableCell className="print:text-black">{projectStaffMembers.map((m: any) => m.displayName).join(', ')}</TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                <Progress value={completionPercentage} className="h-2 w-24 print:bg-slate-200" />
                                                <span className="print:text-black">{completionPercentage.toFixed(0)}%</span>
                                            </div>
                                            </TableCell>
                                        </TableRow>
                                    )
                                }) : (
                                     <TableRow>
                                        <TableCell colSpan={4} className="text-center h-24">No projects found for the selected staff.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
            case 'appointments':
                return (
                    <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('title')}>Appointment {getSortIndicator('title')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('time')}>Time {getSortIndicator('time')}</Button></TableHead>
                                    <TableHead className="print:text-black font-bold">Members</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(appointmentsReportData).length > 0 ? sortData(appointmentsReportData).map((appt: any) => (
                                    <TableRow key={appt.id}>
                                        <TableCell>
                                            <Link href={`/appointment/${appt.id}/edit`} className="hover:underline text-primary print:text-black print:font-bold">{appt.title}</Link>
                                        </TableCell>
                                        <TableCell className="print:text-black">{appt.clientName || 'N/A'}</TableCell>
                                        <TableCell className="print:text-black">{format(new Date(appt.date), 'PPP')}</TableCell>
                                        <TableCell className="print:text-black">{appt.time}</TableCell>
                                        <TableCell className="print:text-black">{appt.staffMembers}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center h-24">No appointments found for this period.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
            case 'site-visits':
                return (
                    <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('time')}>Time {getSortIndicator('time')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                    <TableHead className="print:text-black font-bold">Members</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(siteVisitsReportData).length > 0 ? sortData(siteVisitsReportData).map((visit: any) => (
                                    <TableRow key={visit.id}>
                                        <TableCell>
                                            <Link href={`/site-visit/${visit.id}/edit`} className="hover:underline text-primary print:text-black print:font-bold">{visit.title}</Link>
                                        </TableCell>
                                        <TableCell className="print:text-black">{visit.clientName || 'N/A'}</TableCell>
                                        <TableCell className="print:text-black">{format(new Date(visit.date), 'PPP')}</TableCell>
                                        <TableCell className="print:text-black">{visit.time}</TableCell>
                                        <TableCell><Badge variant={visit.status === 'completed' ? 'default' : 'secondary'} className="capitalize print:border-slate-400 print:text-black">{visit.status}</Badge></TableCell>
                                        <TableCell className="print:text-black">{visit.staffMembers}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={6} className="text-center h-24">No site visits found for this period.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
            case 'tickets':
                return (
                     <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('priority')}>Priority {getSortIndicator('priority')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('createdAt')}>Created At {getSortIndicator('createdAt')}</Button></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(ticketsReportData).length > 0 ? sortData(ticketsReportData).map((ticket: any) => (
                                    <TableRow key={ticket.id}>
                                        <TableCell>
                                            <Link href={`/tickets/${ticket.id}`} className="hover:underline text-primary print:text-black print:font-bold">{ticket.title}</Link>
                                        </TableCell>
                                        <TableCell className="print:text-black">{ticket.clientName}</TableCell>
                                        <TableCell className="print:text-black">{ticket.priority}</TableCell>
                                        <TableCell><Badge className={cn(statusColors[ticket.status], "print:border-slate-400 print:text-black")}>{ticket.status}</Badge></TableCell>
                                        <TableCell className="print:text-black">{format(new Date(ticket.createdAt), 'PPP')}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center h-24">No tickets assigned in this period.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
            case 'troubleshooting':
                return (
                    <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('supportType')}>Support Type {getSortIndicator('supportType')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                    <TableHead className="print:text-black font-bold">Members</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(troubleshootingReportData).length > 0 ? sortData(troubleshootingReportData).map((ts: any) => (
                                    <TableRow key={ts.id}>
                                        <TableCell>
                                            <Link href={`/troubleshooting/${ts.id}/edit`} className="hover:underline text-primary print:text-black print:font-bold">{ts.title}</Link>
                                        </TableCell>
                                        <TableCell className="print:text-black">{ts.clientName || 'N/A'}</TableCell>
                                        <TableCell className="print:text-black">{format(new Date(ts.date), 'PPP')}</TableCell>
                                        <TableCell className="print:text-black">{ts.supportType || 'N/A'}</TableCell>
                                        <TableCell>
                                            <Badge variant={getTroubleshootingBadgeVariant(ts.status)} className="capitalize print:border-slate-400 print:text-black">
                                                {ts.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="print:text-black">{ts.staffMembers}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={6} className="text-center h-24">No troubleshooting sessions found for this period.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
            case 'ppm-visits':
                return (
                    <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('scheduledDate')}>Date {getSortIndicator('scheduledDate')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('amcName')}>AMC {getSortIndicator('amcName')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                    <TableHead className="print:text-black font-bold">Staff</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(ppmVisitsReportData).length > 0 ? sortData(ppmVisitsReportData).map((visit: any) => (
                                    <TableRow key={visit.id}>
                                        <TableCell className="print:text-black">{format(new Date(visit.scheduledDate), 'PPP')}</TableCell>
                                        <TableCell className="print:text-black">{visit.amcName}</TableCell>
                                        <TableCell className="print:text-black">{visit.clientName}</TableCell>
                                        <TableCell><Badge variant={visit.status === 'Completed' ? 'default' : 'secondary'} className="print:border-slate-400 print:text-black">{visit.status}</Badge></TableCell>
                                        <TableCell className="print:text-black">{visit.staffMembers}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center h-24">No PPM visits found for this period.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
            case 'meetings':
                return (
                    <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                    <TableHead className="print:text-black font-bold">Members</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(meetingsReportData).length > 0 ? sortData(meetingsReportData).map((m: any) => (
                                    <TableRow key={m.id}>
                                        <TableCell>
                                            <Link href={`/meeting/${m.id}/edit`} className="hover:underline text-primary print:text-black print:font-bold">{m.title}</Link>
                                        </TableCell>
                                        <TableCell className="print:text-black">{m.clientName || 'Internal'}</TableCell>
                                        <TableCell className="print:text-black">{format(new Date(m.date), 'PPP')}</TableCell>
                                        <TableCell><Badge variant={m.status === 'attended' ? 'default' : 'secondary'} className="print:border-slate-400 print:text-black">{m.status}</Badge></TableCell>
                                        <TableCell className="print:text-black">{m.staffMembers}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center h-24">No meetings found for this period.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
            case 'general-tasks':
                return (
                    <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('priority')}>Priority {getSortIndicator('priority')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('dueDate')}>Due Date {getSortIndicator('dueDate')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                    <TableHead className="print:text-black font-bold">Staff</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(generalTasksReportData).length > 0 ? sortData(generalTasksReportData).map((gt: any) => (
                                    <TableRow key={gt.id}>
                                        <TableCell>
                                            <Link href={`/general-tasks/${gt.id}/edit`} className="hover:underline text-primary print:text-black print:font-bold">{gt.title}</Link>
                                        </TableCell>
                                        <TableCell className="print:text-black">{gt.priority}</TableCell>
                                        <TableCell className="print:text-black">{format(new Date(gt.dueDate), 'PPP')}</TableCell>
                                        <TableCell><Badge variant={gt.status === 'Done' ? 'default' : 'secondary'} className="print:border-slate-400 print:text-black">{gt.status}</Badge></TableCell>
                                        <TableCell className="print:text-black">{gt.staffMembers}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center h-24">No general tasks found for this period.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
            case 'inspections':
                return (
                    <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('siteName')}>Site {getSortIndicator('siteName')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                    <TableHead className="print:text-black font-bold">Inspectors</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(inspectionsReportData).length > 0 ? sortData(inspectionsReportData).map((i: any) => (
                                    <TableRow key={i.id}>
                                        <TableCell>
                                            <Link href={`/inspection/${i.id}/edit`} className="hover:underline text-primary print:text-black print:font-bold">{i.title}</Link>
                                        </TableCell>
                                        <TableCell className="print:text-black">{i.siteName}</TableCell>
                                        <TableCell className="print:text-black">{format(new Date(i.date), 'PPP')}</TableCell>
                                        <TableCell><Badge variant={i.status === 'Completed' ? 'default' : 'secondary'} className="print:border-slate-400 print:text-black">{i.status}</Badge></TableCell>
                                        <TableCell className="print:text-black">{i.staffMembers}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center h-24">No inspections found for this period.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
            case 'summary':
            default:
                return (
                     <div className="rounded-md border print:border-slate-300">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('staffName')}>Staff Name {getSortIndicator('staffName')}</Button></TableHead>
                                    <TableHead className="text-center"><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('hoursLogged')}>Hours {getSortIndicator('hoursLogged')}</Button></TableHead>
                                    <TableHead className="text-center"><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('ppmVisitsCount')}>PPM {getSortIndicator('ppmVisitsCount')}</Button></TableHead>
                                    <TableHead className="text-center"><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('meetingsCount')}>Meetings {getSortIndicator('meetingsCount')}</Button></TableHead>
                                    <TableHead className="text-center"><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('appointmentsCount')}>Appt {getSortIndicator('appointmentsCount')}</Button></TableHead>
                                    <TableHead className="text-center"><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('siteVisitsCount')}>Site Visits {getSortIndicator('siteVisitsCount')}</Button></TableHead>
                                    <TableHead className="text-center"><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('ticketsAssignedCount')}>Tickets {getSortIndicator('ticketsAssignedCount')}</Button></TableHead>
                                    <TableHead className="text-center"><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('troubleshootingCount')}>Troubleshoot {getSortIndicator('troubleshootingCount')}</Button></TableHead>
                                    <TableHead className="text-center"><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('generalTasksCount')}>G. Tasks {getSortIndicator('generalTasksCount')}</Button></TableHead>
                                    <TableHead className="text-center"><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('inspectionsCount')}>Inspect {getSortIndicator('inspectionsCount')}</Button></TableHead>
                                    <TableHead className="text-center"><Button variant="ghost" className="print:text-black font-bold" onClick={() => requestSort('purchaseRequestsCount')}>PR {getSortIndicator('purchaseRequestsCount')}</Button></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortData(staffReportData).length > 0 ? sortData(staffReportData).map((data: any) => (
                                    <TableRow key={data.staffId}>
                                        <TableCell className="font-medium">
                                            <Link href={`/reports/by-staff/${data.staffId}?startDate=${startDate}&endDate=${endDate}`} className="hover:underline print:text-black">
                                                {data.staffName}
                                            </Link>
                                        </TableCell>
                                        <TableCell className="text-center print:text-black">{data.hoursLogged > 0 ? data.hoursLogged.toFixed(2) : '-'}</TableCell>
                                        <TableCell className="text-center print:text-black">{data.ppmVisitsCount > 0 ? data.ppmVisitsCount : '-'}</TableCell>
                                        <TableCell className="text-center print:text-black">{data.meetingsCount > 0 ? data.meetingsCount : '-'}</TableCell>
                                        <TableCell className="text-center print:text-black">{data.appointmentsCount > 0 ? data.appointmentsCount : '-'}</TableCell>
                                        <TableCell className="text-center print:text-black">{data.siteVisitsCount > 0 ? data.siteVisitsCount : '-'}</TableCell>
                                        <TableCell className="text-center print:text-black">{data.ticketsAssignedCount > 0 ? data.ticketsAssignedCount : '-'}</TableCell>
                                        <TableCell className="text-center print:text-black">{data.troubleshootingCount > 0 ? data.troubleshootingCount : '-'}</TableCell>
                                        <TableCell className="text-center print:text-black">{data.generalTasksCount > 0 ? data.generalTasksCount : '-'}</TableCell>
                                        <TableCell className="text-center print:text-black">{data.inspectionsCount > 0 ? data.inspectionsCount : '-'}</TableCell>
                                        <TableCell className="text-center print:text-black">{data.purchaseRequestsCount > 0 ? data.purchaseRequestsCount : '-'}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={11} className="text-center h-24">No activity found for the selected staff and period.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                );
        }
    };

    return (
        <div>
            <style type="text/css" media="print">
            {`
                @page { size: landscape; margin: 10mm; }
                body { font-size: 9pt; background: white !important; color: black !important; }
                .print-header { display: block !important; margin-bottom: 5mm; }
                .no-print, .print-hide { display: none !important; }
                main { padding: 0 !important; overflow: visible !important; }
                .card { border: none !important; box-shadow: none !important; }
                .card-header { padding: 0 !important; margin-bottom: 5mm; }
                .card-content { padding: 0 !important; }
                table { width: 100% !important; border-collapse: collapse !important; }
                th, td { border: 1px solid #ddd !important; padding: 4px !important; }
                th { background-color: #f9f9f9 !important; }
            `}
            </style>

            <div className="flex justify-between items-center mb-6 print:hidden">
                <Button variant="ghost" asChild>
                    <Link href="/reports">
                        <ArrowLeft />
                        Back to Reports
                    </Link>
                </Button>
                <Button onClick={() => window.print()} className="gap-2">
                    <Printer className="h-4 w-4" />
                    Print Report
                </Button>
            </div>

            <div className="hidden print:block print-header border-b pb-4 mb-6">
                <h1 className="text-2xl font-bold font-headline uppercase text-primary">Staff Activity Report</h1>
                <div className="flex justify-between mt-2 text-sm text-slate-600">
                    <p>Period: {format(new Date(startDate), 'PPP')} to {format(new Date(endDate), 'PPP')}</p>
                    <p>Report Type: <span className="capitalize font-bold">{reportType.replace('-', ' ')}</span></p>
                </div>
            </div>

            <Card className="print:border-none print:shadow-none">
                <CardHeader className="print:hidden">
                    <CardTitle>Report by Staff User</CardTitle>
                    <CardDescription>A summary of staff activity within the selected date range.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col md:flex-row items-end gap-4 mb-6 print:hidden">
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
                        <div className="grid gap-2">
                            <Label htmlFor="report-type">Report Type</Label>
                            <Select value={reportType} onValueChange={setReportType}>
                                <SelectTrigger id="report-type" className="w-[200px]">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="summary">Summary</SelectItem>
                                    <SelectItem value="attendance">Attendance</SelectItem>
                                    <SelectItem value="projects">Projects</SelectItem>
                                    <SelectItem value="ppm-visits">PPM Visits</SelectItem>
                                    <SelectItem value="meetings">Meetings</SelectItem>
                                    <SelectItem value="appointments">Appointments</SelectItem>
                                    <SelectItem value="site-visits">Site Visits</SelectItem>
                                    <SelectItem value="tickets">Tickets</SelectItem>
                                    <SelectItem value="troubleshooting">Troubleshooting</SelectItem>
                                    <SelectItem value="general-tasks">General Tasks</SelectItem>
                                    <SelectItem value="inspections">Inspections</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {renderContent()}
                </CardContent>
            </Card>
        </div>
    );
}
