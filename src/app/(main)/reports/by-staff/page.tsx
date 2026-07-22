'use client';

import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, ArrowUp, ArrowDown, Printer, FileText, ChevronLeft, Eye, FolderKanban, Wrench, ShieldQuestion, LifeBuoy, MapPin, Video, ClipboardList, ClipboardCheck, Moon, CalendarPlus, Search, FilterX } from 'lucide-react';
import { useFirestore, useCollection, useDoc, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, Project, Appointment, Ticket, SiteVisit, TimeAttendance, Troubleshooting, TicketStatus, Meeting, GeneralTask, Inspection, CompanyProfile, AMC } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays, isWithinInterval } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { useRouter } from 'next/navigation';

const statusColors: Record<TicketStatus, string> = {
    Open: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Resolved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Closed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

const activityCategories = [
    'Project Work',
    'PPM Visit',
    'Troubleshooting',
    'Meeting',
    'Appointment',
    'Site Visit',
    'Ticket Task',
    'General Task',
    'Inspection'
];

export default function ReportByStaffPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [selectedStaffId, setSelectedStaffId] = useState<string>('');
    const [searchTerm, setSearchTerm] = useState('');
    const [categoryFilter, setCategoryFilter] = useState<string>('all');
    const [reportType, setReportType] = useState('summary');
    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'ascending' | 'descending' } | null>(null);
    const [isPreviewMode, setIsPreviewMode] = useState(false);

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
    
    const timeAttendanceCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'timeAttendance') : null), [firestore]);
    const { data: allAttendances, isLoading: isAttendanceLoading } = useCollection<TimeAttendance>(timeAttendanceCollection);

    const troubleshootingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
    const { data: troubleshootings, isLoading: isTroubleshootingsLoading } = useCollection<Troubleshooting>(troubleshootingsCollection);

    const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
    const { data: generalTasks, isLoading: isGeneralTasksLoading } = useCollection<GeneralTask>(generalTasksCollection);

    const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
    const { data: inspections, isLoading: isInspectionsLoading } = useCollection<Inspection>(inspectionsCollection);

    const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
    const { data: companyProfile, isLoading: isCompanyLoading } = useDoc<CompanyProfile>(companyProfileRef);
    
    const isLoading = isUsersLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isAttendanceLoading || isTroubleshootingsLoading || isMeetingsLoading || isGeneralTasksLoading || isInspectionsLoading || isCompanyLoading;

    const staffUsers = useMemo(() => {
        if (!allUsers) return [];
        return allUsers.filter(u => ['manager', 'project staff', 'sales'].includes(u.role));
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

    const handleClearFilters = () => {
        setStartDate(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
        setEndDate(format(new Date(), 'yyyy-MM-dd'));
        setSelectedStaffId('');
        setSearchTerm('');
        setCategoryFilter('all');
        setReportType('summary');
        setSortConfig(null);
    };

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
        if (isLoading || !dateRange || !staffUsers || !projects || !appointments || !tickets || !siteVisits || !troubleshootings || !amcs || !meetings || !generalTasks || !inspections) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;

        const report = staffToConsider.map(staff => {
            const userProjects = projects.filter(p => p.memberUids?.includes(staff.uid));

            const appointmentsCount = appointments.filter(appt => appt.memberUids?.includes(staff.uid) && appt.date && isWithinInterval(new Date(appt.date), dateRange)).length;
            const siteVisitsCount = siteVisits.filter(visit => visit.memberUids?.includes(staff.uid) && visit.date && isWithinInterval(new Date(visit.date), dateRange)).length;
            const ticketsAssignedCount = tickets.filter(ticket => ticket.assignedToUid === staff.uid && ticket.createdAt && isWithinInterval(new Date(ticket.createdAt), dateRange)).length;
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
                hoursLogged,
                troubleshootingCount,
                ppmVisitsCount,
                meetingsCount,
                generalTasksCount,
                inspectionsCount,
            };
        });

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            return report.filter(r => r.staffName.toLowerCase().includes(lower));
        }

        return report;

    }, [staffUsers, projects, appointments, siteVisits, tickets, troubleshootings, amcs, meetings, generalTasks, inspections, isLoading, dateRange, selectedStaffId, searchTerm]);
    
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

    const consolidatedAuditData = useMemo(() => {
        if (isLoading || !dateRange || !staffUsers) return [];

        const staffToConsider = selectedStaffId ? staffUsers.filter(s => s.uid === selectedStaffId) : staffUsers;
        const staffIdsToConsider = new Set(staffToConsider.map(u => u.uid));

        const activities: any[] = [];

        const addActivity = (date: Date, type: string, title: string, details: string, staffName: string, icon: React.ReactNode) => {
            if (categoryFilter !== 'all' && type !== categoryFilter) return;
            activities.push({ date, type, title, details, staffName, icon });
        };

        // Project Work
        (projects || []).forEach(p => {
            (p.groupWorkLogs || []).forEach(log => {
                const logDate = new Date(log.date);
                if (isWithinInterval(logDate, dateRange)) {
                    log.users.forEach(u => {
                        if (staffIdsToConsider.has(u.uid)) {
                            addActivity(logDate, 'Project Work', `Logged ${log.hours.toFixed(2)} hrs`, `Project: ${p.name}`, u.displayName, <FolderKanban className="h-4 w-4 text-blue-500" />);
                        }
                    });
                }
            });
        });

        // PPM Visits
        amcs?.forEach(amc => {
            amc.ppmVisits?.forEach(visit => {
                const vDate = new Date(visit.scheduledDate);
                if (isWithinInterval(vDate, dateRange)) {
                    visit.members?.forEach(m => {
                        if (staffIdsToConsider.has(m.uid)) {
                            addActivity(vDate, 'PPM Visit', 'Scheduled Service', `AMC: ${amc.name} | Client: ${amc.clientName}`, m.displayName, <Wrench className="h-4 w-4 text-orange-500" />);
                        }
                    });
                }
            });
        });

        // Troubleshooting
        troubleshootings?.forEach(ts => {
            const tsDate = new Date(ts.date);
            if (isWithinInterval(tsDate, dateRange)) {
                ts.members?.forEach(m => {
                    if (staffIdsToConsider.has(m.uid)) {
                        addActivity(tsDate, 'Troubleshooting', ts.title, `Client: ${ts.clientName || 'Internal'}`, m.displayName, <ShieldQuestion className="h-4 w-4 text-orange-600" />);
                    }
                });
                ts.assistanceUids?.forEach(uid => {
                    if (staffIdsToConsider.has(uid)) {
                        const user = allUsers?.find(u => u.uid === uid);
                        addActivity(tsDate, 'Troubleshooting', `Assistance for ${ts.title}`, `Lead: ${ts.members[0]?.displayName}`, user?.displayName || user?.email || 'Unknown', <ShieldQuestion className="h-4 w-4 text-orange-600" />);
                    }
                });
            }
        });

        // Meetings & Appointments
        [...(meetings || []), ...(appointments || [])].forEach((item: any) => {
            const itemDate = new Date(item.date);
            if (isWithinInterval(itemDate, dateRange)) {
                item.memberUids?.forEach((uid: string) => {
                    if (staffIdsToConsider.has(uid)) {
                        const user = allUsers?.find(u => u.uid === uid);
                        const isMeeting = item.id.startsWith('meeting');
                        addActivity(itemDate, isMeeting ? 'Meeting' : 'Appointment', item.title, `With: ${item.clientName || 'Internal'}`, user?.displayName || user?.email || 'Unknown', isMeeting ? <Video className="h-4 w-4 text-cyan-500" /> : <CalendarPlus className="h-4 w-4 text-purple-500" />);
                    }
                });
            }
        });

        // Tickets
        tickets?.forEach(t => {
            const tDate = new Date(t.createdAt);
            if (isWithinInterval(tDate, dateRange) && t.assignedToUid && staffIdsToConsider.has(t.assignedToUid)) {
                const user = allUsers?.find(u => u.uid === t.assignedToUid);
                addActivity(tDate, 'Ticket Task', t.title, `Client: ${t.clientName}`, user?.displayName || user?.email || 'Unknown', <LifeBuoy className="h-4 w-4 text-yellow-500" />);
            }
        });

        // General Tasks
        generalTasks?.forEach(gt => {
            const gtDate = new Date(gt.dueDate);
            if (isWithinInterval(gtDate, dateRange)) {
                gt.memberUids?.forEach(uid => {
                    if (staffIdsToConsider.has(uid)) {
                        const user = allUsers?.find(u => u.uid === uid);
                        addActivity(gtDate, 'General Task', gt.title, `Priority: ${gt.priority}`, user?.displayName || user?.email || 'Unknown', <ClipboardList className="h-4 w-4 text-indigo-500" />);
                    }
                });
            }
        });

        // Inspections
        inspections?.forEach(i => {
            const iDate = new Date(i.date);
            if (isWithinInterval(iDate, dateRange)) {
                i.inspectorUids?.forEach(uid => {
                    if (staffIdsToConsider.has(uid)) {
                        const user = allUsers?.find(u => u.uid === uid);
                        addActivity(iDate, 'Inspection', i.title, `Site: ${i.siteName}`, user?.displayName || user?.email || 'Unknown', <ClipboardCheck className="h-4 w-4 text-green-500" />);
                    }
                });
            }
        });

        return activities.sort((a, b) => b.date.getTime() - a.date.getTime());
    }, [isLoading, dateRange, staffUsers, selectedStaffId, projects, amcs, troubleshootings, meetings, appointments, tickets, generalTasks, inspections, allUsers, categoryFilter]);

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

    const renderTable = () => {
        switch(reportType) {
            case 'attendance':
                return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('userName')}>Staff Name {getSortIndicator('userName')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('checkInTime')}>Check-in {getSortIndicator('checkInTime')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('checkOutTime')}>Check-out {getSortIndicator('checkOutTime')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('duration')}>Duration {getSortIndicator('duration')}</Button></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(attendanceReportData).length > 0 ? sortData(attendanceReportData).map((att: any) => (
                                <TableRow key={att.id}>
                                    <TableCell>{att.userName}</TableCell>
                                    <TableCell>{format(new Date(att.date), 'PPP')}</TableCell>
                                    <TableCell>{format(new Date(att.checkInTime), 'p')}</TableCell>
                                    <TableCell>{att.checkOutTime ? format(new Date(att.checkOutTime), 'p') : 'Still checked in'}</TableCell>
                                    <TableCell>{att.duration}</TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24">No attendance records found for this period.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
            case 'projects':
                 return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('name')}>Project {getSortIndicator('name')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                <TableHead className="font-bold">Members</TableHead>
                                <TableHead className="font-bold">Progress</TableHead>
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
                                            <Link href={`/projects/${project.id}`} className="hover:underline text-primary font-bold">{project.name}</Link>
                                        </TableCell>
                                        <TableCell>{project.clientName}</TableCell>
                                        <TableCell>{projectStaffMembers.map((m: any) => m.displayName).join(', ')}</TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Progress value={completionPercentage} className="h-2 w-24" />
                                                <span>{completionPercentage.toFixed(0)}%</span>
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
                );
            case 'appointments':
                return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('title')}>Appointment {getSortIndicator('title')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('time')}>Time {getSortIndicator('time')}</Button></TableHead>
                                <TableHead className="font-bold">Members</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(appointmentsReportData).length > 0 ? sortData(appointmentsReportData).map((appt: any) => (
                                <TableRow key={appt.id}>
                                    <TableCell>
                                        <Link href={`/appointment/${appt.id}/edit`} className="hover:underline text-primary font-bold">{appt.title}</Link>
                                    </TableCell>
                                    <TableCell>{appt.clientName || 'N/A'}</TableCell>
                                    <TableCell>{format(new Date(appt.date), 'PPP')}</TableCell>
                                    <TableCell>{appt.time}</TableCell>
                                    <TableCell>{appt.staffMembers}</TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24">No appointments found for this period.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
            case 'site-visits':
                return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('time')}>Time {getSortIndicator('time')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                <TableHead className="font-bold">Members</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(siteVisitsReportData).length > 0 ? sortData(siteVisitsReportData).map((visit: any) => (
                                <TableRow key={visit.id}>
                                    <TableCell>
                                        <Link href={`/site-visit/${visit.id}/edit`} className="hover:underline text-primary font-bold">{visit.title}</Link>
                                    </TableCell>
                                    <TableCell>{visit.clientName || 'N/A'}</TableCell>
                                    <TableCell>{format(new Date(visit.date), 'PPP')}</TableCell>
                                    <TableCell>{visit.time}</TableCell>
                                    <TableCell><Badge variant={visit.status === 'completed' ? 'default' : 'secondary'} className="capitalize">{visit.status}</Badge></TableCell>
                                    <TableCell>{visit.staffMembers}</TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center h-24">No site visits found for this period.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
            case 'tickets':
                return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('priority')}>Priority {getSortIndicator('priority')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('createdAt')}>Created At {getSortIndicator('createdAt')}</Button></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(ticketsReportData).length > 0 ? sortData(ticketsReportData).map((ticket: any) => (
                                <TableRow key={ticket.id}>
                                    <TableCell>
                                        <Link href={`/tickets/${ticket.id}`} className="hover:underline text-primary font-bold">{ticket.title}</Link>
                                    </TableCell>
                                    <TableCell>{ticket.clientName}</TableCell>
                                    <TableCell>{ticket.priority}</TableCell>
                                    <TableCell><Badge className={cn(statusColors[ticket.status as TicketStatus])}>{ticket.status}</Badge></TableCell>
                                    <TableCell>{format(new Date(ticket.createdAt), 'PPP')}</TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24">No tickets assigned in this period.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
            case 'troubleshooting':
                return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('supportType')}>Support Type {getSortIndicator('supportType')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                <TableHead className="font-bold">Members</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(troubleshootingReportData).length > 0 ? sortData(troubleshootingReportData).map((ts: any) => (
                                <TableRow key={ts.id}>
                                    <TableCell>
                                        <Link href={`/troubleshooting/${ts.id}/edit`} className="hover:underline text-primary font-bold">{ts.title}</Link>
                                    </TableCell>
                                    <TableCell>{ts.clientName || 'N/A'}</TableCell>
                                    <TableCell>{format(new Date(ts.date), 'PPP')}</TableCell>
                                    <TableCell>{ts.supportType || 'N/A'}</TableCell>
                                    <TableCell>
                                        <Badge variant={getTroubleshootingBadgeVariant(ts.status)} className="capitalize">
                                            {ts.status}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>{ts.staffMembers}</TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center h-24">No troubleshooting sessions found for this period.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
            case 'ppm-visits':
                return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('scheduledDate')}>Date {getSortIndicator('scheduledDate')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('amcName')}>AMC {getSortIndicator('amcName')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>
                                <TableHead className="font-bold">Staff</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(ppmVisitsReportData).length > 0 ? sortData(ppmVisitsReportData).map((visit: any) => (
                                <TableRow key={visit.id}>
                                    <TableCell>{format(new Date(visit.scheduledDate), 'PPP')}</TableCell>
                                    <TableCell>{visit.amcName}</TableCell>
                                    <TableCell>{visit.clientName}</TableCell>
                                    <TableCell><Badge variant={visit.status === 'Completed' ? 'default' : 'secondary'}>{visit.status}</Badge></TableCell>
                                    <TableCell>{visit.staffMembers}</TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24">No PPM visits found for this period.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
            case 'consolidated-audit':
                return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-[140px]">Date</TableHead>
                                <TableHead className="w-[120px]">Category</TableHead>
                                <TableHead>Title</TableHead>
                                <TableHead>Context</TableHead>
                                <TableHead>Staff Member</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {consolidatedAuditData.length > 0 ? consolidatedAuditData.map((item, index) => (
                                <TableRow key={index}>
                                    <TableCell className="text-xs font-medium">{format(item.date, 'MMM dd, yyyy')}</TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            {item.icon}
                                            <span className="text-[10px] font-black uppercase text-muted-foreground">{item.type}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="font-bold text-sm">{item.title}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground italic">{item.details}</TableCell>
                                    <TableCell className="font-medium text-xs">{item.staffName}</TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24">No activity found for the selected criteria.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
            case 'summary':
            default:
                return (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('staffName')}>Staff Name {getSortIndicator('staffName')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('hoursLogged')}>Hours {getSortIndicator('hoursLogged')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('ppmVisitsCount')}>PPM {getSortIndicator('ppmVisitsCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('meetingsCount')}>Meetings {getSortIndicator('meetingsCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('appointmentsCount')}>Appt {getSortIndicator('appointmentsCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('siteVisitsCount')}>Site Visits {getSortIndicator('siteVisitsCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('ticketsAssignedCount')}>Tickets {getSortIndicator('ticketsAssignedCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('troubleshootingCount')}>Troubleshoot {getSortIndicator('troubleshootingCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('generalTasksCount')}>G. Tasks {getSortIndicator('generalTasksCount')}</Button></TableHead>
                                <TableHead className="text-center"><Button variant="ghost" className="p-0 font-bold" onClick={() => requestSort('inspectionsCount')}>Inspect {getSortIndicator('inspectionsCount')}</Button></TableHead>
                                {!isPreviewMode && <TableHead className="text-right">Actions</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortData(staffReportData).length > 0 ? sortData(staffReportData).map((data: any) => (
                                <TableRow key={data.staffId}>
                                    <TableCell className="font-medium">
                                        {data.staffName}
                                    </TableCell>
                                    <TableCell className="text-center">{data.hoursLogged > 0 ? data.hoursLogged.toFixed(2) : '-'}</TableCell>
                                    <TableCell className="text-center">{data.ppmVisitsCount > 0 ? data.ppmVisitsCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.meetingsCount > 0 ? data.meetingsCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.appointmentsCount > 0 ? data.appointmentsCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.siteVisitsCount > 0 ? data.siteVisitsCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.ticketsAssignedCount > 0 ? data.ticketsAssignedCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.troubleshootingCount > 0 ? data.troubleshootingCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.generalTasksCount > 0 ? data.generalTasksCount : '-'}</TableCell>
                                    <TableCell className="text-center">{data.inspectionsCount > 0 ? data.inspectionsCount : '-'}</TableCell>
                                    {!isPreviewMode && (
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="sm" asChild>
                                                <Link href={`/reports/by-staff/${data.staffId}?startDate=${startDate}&endDate=${endDate}`}>
                                                    <Eye className="h-4 w-4 mr-2" />
                                                    View Audit
                                                </Link>
                                            </Button>
                                        </TableCell>
                                    )}
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={11} className="text-center h-24">No activity found for the selected criteria.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                );
        }
    };

    if (isLoading) {
        return <Skeleton className="h-screen w-full" />;
    }

    if (isPreviewMode) {
        return (
            <div className="max-w-6xl mx-auto space-y-6">
                <div className="flex justify-between items-center mb-6 print:hidden">
                    <Button variant="ghost" onClick={() => setIsPreviewMode(false)}>
                        <ChevronLeft className="mr-2 h-4 w-4" />
                        Back to Edit
                    </Button>
                    <Button onClick={() => window.print()} className="gap-2">
                        <Printer className="mr-2 h-4 w-4" />
                        Print Document
                    </Button>
                </div>

                <style type="text/css" media="print">
                {`
                    @page { size: landscape; margin: 10mm; }
                    body { font-size: 9pt; background: white !important; color: black !important; -webkit-print-color-adjust: exact; }
                    .print-header { display: block !important; margin-bottom: 5mm; }
                    .no-print, .print-hide { display: none !important; }
                    main { padding: 0 !important; overflow: visible !important; }
                    .card { border: none !important; box-shadow: none !important; }
                    .card-header { padding: 0 !important; margin-bottom: 5mm; }
                    .card-content { padding: 0 !important; }
                    table { width: 100% !important; border-collapse: collapse !important; border: 1px solid #ddd !important; }
                    th, td { border: 1px solid #ddd !important; padding: 4px !important; }
                    th { background-color: #f9f9f9 !important; font-weight: bold !important; }
                `}
                </style>

                <div className="print-header border-b-2 pb-6 mb-8 flex justify-between items-start">
                    <div className="flex items-center gap-4">
                        {companyProfile?.logoUrl && (
                            <img src={companyProfile.logoUrl} alt={companyProfile.name} className="h-16 w-auto object-contain" />
                        )}
                        <div>
                            <h1 className="text-2xl font-black font-headline uppercase text-primary">{companyProfile?.name}</h1>
                            <p className="text-sm text-muted-foreground">{companyProfile?.address}</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <h2 className="text-xl font-black uppercase tracking-tighter">Staff Operations Report</h2>
                        <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            Type: {reportType.replace('-', ' ')}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                            Period: {format(new Date(startDate), 'PPP')} to {format(new Date(endDate), 'PPP')}
                        </p>
                    </div>
                </div>

                <Card className="border-none shadow-none">
                    <CardContent className="p-0">
                        {renderTable()}
                    </CardContent>
                </Card>

                <div className="hidden print:block mt-12 pt-8 border-t border-dashed">
                    <p className="text-[8pt] text-slate-400 italic text-center uppercase tracking-widest">
                        End of Generated Report | {format(new Date(), 'PPP p')}
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center mb-6">
                <Button variant="ghost" onClick={() => router.back()}>
                    <ArrowLeft />
                    Back
                </Button>
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={handleClearFilters} size="sm">
                        <FilterX className="h-4 w-4 mr-2" />
                        Clear All
                    </Button>
                    <Button onClick={() => setIsPreviewMode(true)} className="gap-2">
                        <FileText className="h-4 w-4" />
                        Generate Report
                    </Button>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Staff Performance Filters</CardTitle>
                    <CardDescription>Select parameters to generate a detailed staff activity report.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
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
                                <SelectTrigger id="staff-select">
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
                                <SelectTrigger id="report-type">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="summary">Overall Summary</SelectItem>
                                    <SelectItem value="consolidated-audit">Consolidated Activity Audit</SelectItem>
                                    <SelectItem value="attendance">Attendance Logs</SelectItem>
                                    <SelectItem value="projects">Active Projects</SelectItem>
                                    <SelectItem value="ppm-visits">PPM Visits</SelectItem>
                                    <SelectItem value="meetings">Meetings</SelectItem>
                                    <SelectItem value="appointments">Appointments</SelectItem>
                                    <SelectItem value="site-visits">Site Visits</SelectItem>
                                    <SelectItem value="tickets">Support Tickets</SelectItem>
                                    <SelectItem value="troubleshooting">Troubleshooting</SelectItem>
                                    <SelectItem value="general-tasks">General Tasks</SelectItem>
                                    <SelectItem value="inspections">Inspections</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <Separator />

                    <div className="flex flex-col md:flex-row gap-4 items-center">
                        <div className="relative flex-1 w-full">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input 
                                placeholder="Search staff members by name..." 
                                value={searchTerm} 
                                onChange={(e) => setSearchTerm(e.target.value)} 
                                className="pl-8"
                            />
                        </div>
                        {reportType === 'consolidated-audit' && (
                            <div className="flex items-center gap-2 w-full md:w-auto">
                                <Label className="whitespace-nowrap text-sm font-medium">Audit Category:</Label>
                                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                                    <SelectTrigger className="w-[200px]">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Categories</SelectItem>
                                        {activityCategories.map(cat => (
                                            <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <div className="flex justify-between items-center">
                        <div>
                            <CardTitle className="capitalize">{reportType.replace('-', ' ')} Data</CardTitle>
                            {reportType === 'consolidated-audit' && (
                                <CardDescription>Showing {consolidatedAuditData.length} tracked activities.</CardDescription>
                            )}
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="rounded-md border">
                        {renderTable()}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
