
'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { useFirestore, useCollection, useMemoFirebase, useAuth, addDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase';
import { collection, query, where, doc, writeBatch } from 'firebase/firestore';
import type { TimeAttendance, UserProfile, LeaveRequest, LeaveRequestStatus, Schedule } from '@/lib/types';
import { format, subDays, eachDayOfInterval, getDay } from 'date-fns';
import { Button, buttonVariants } from '@/components/ui/button';
import { Clock, Clock4, Trash2, Columns, CalendarPlus, CalendarDays, ChevronDown, ChevronRight, MapPin, FileText, AlertCircle, Moon, Filter, RefreshCw, Replace, History, List } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useRouter } from 'next/navigation';
import { cn, formatTime12h } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';


const statusColors: Record<LeaveRequestStatus, string> = {
    Pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Approved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Rejected: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};

export default function AttendancePage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const { toast } = useToast();
    const [now, setNow] = useState(new Date());
    const [isClearing, setIsClearing] = useState(false);
    const [canCheckOut, setCanCheckOut] = useState(false);
    const [activeTab, setActiveTab] = useState('live');
    const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [selectedReportUserId, setSelectedReportUserId] = useState<string>('all');
    const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');
    const [expandedUsers, setExpandedUsers] = useState<string[]>([]);

    const [columnVisibility, setColumnVisibility] = useState({
        checkInLocation: false,
        checkOutLocation: false,
        duration: true,
    });
    
    const canDoAttendance = useMemo(() => ['staff', 'sales', 'manager', 'office-staff'].includes(profile?.role || ''), [profile]);
    const isClient = profile?.role === 'client';
    const isAdmin = profile?.role === 'admin';
    const isManager = profile?.role === 'manager';
    const isOfficeStaff = profile?.role === 'office-staff';
    const isSystemAdmin = isAdmin || isManager;
    const isPrivileged = isSystemAdmin || isOfficeStaff;

    useEffect(() => {
        if (!isAuthLoading && isClient) {
            router.push('/dashboard');
        }
    }, [isAuthLoading, isClient, router]);

    const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  
    const myAttendanceQuery = useMemoFirebase(() => {
        if (!firestore || !profile || !canDoAttendance) return null;
        return query(collection(firestore, 'timeAttendance'), where('userId', '==', profile.uid));
    }, [firestore, profile, canDoAttendance]);

    const { data: myAttendances, isLoading: isMyAttendancesLoading } = useCollection<TimeAttendance>(myAttendanceQuery);
    
    const myLeaveRequestsQuery = useMemoFirebase(() => {
        if (!firestore || !profile) return null;
        return query(collection(firestore, 'leave-requests'), where('userId', '==', profile.uid));
    }, [firestore, profile]);
    const { data: myLeaveRequests, isLoading: isMyLeavesLoading } = useCollection<LeaveRequest>(myLeaveRequestsQuery);

    const sortedLeaveRequests = useMemo(() => {
        if (!myLeaveRequests) return [];
        return [...myLeaveRequests].sort((a,b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
    }, [myLeaveRequests]);

    const latestAttendance = useMemo(() => {
        if (!myAttendances || myAttendances.length === 0) return null;
        const todayAttendance = myAttendances.filter(att => att.date === todayStr);
        if (todayAttendance.length === 0) return null;
        return [...todayAttendance].sort((a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime())[0];
    }, [myAttendances, todayStr]);

    const lastCheckoutRecord = useMemo(() => {
        if (!myAttendances || myAttendances.length === 0) return null;
        const recordsWithCheckout = myAttendances.filter(att => att.checkOutTime);
        if (recordsWithCheckout.length === 0) return null;
        return recordsWithCheckout.sort((a, b) => new Date(b.checkOutTime!).getTime() - new Date(a.checkOutTime!).getTime())[0];
    }, [myAttendances]);

    const isCheckedIn = latestAttendance && !latestAttendance.checkOutTime;

    const [canCheckIn, setCanCheckIn] = useState(false);
    const [checkInAvailableTime, setCheckInAvailableTime] = useState<Date | null>(null);

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        if (!canDoAttendance) return;

        if (isCheckedIn && latestAttendance) {
            const checkInTime = new Date(latestAttendance.checkInTime);
            const oneHourLater = new Date(checkInTime.getTime() + 60 * 60 * 1000);
            setCanCheckOut(new Date() >= oneHourLater);
        } else {
            setCanCheckOut(false);
        }

        if (!isCheckedIn) {
            if (lastCheckoutRecord && lastCheckoutRecord.checkOutTime) {
                const lastCheckoutTime = new Date(lastCheckoutRecord.checkOutTime);
                const fifteenMinutesLater = new Date(lastCheckoutTime.getTime() + 15 * 60 * 1000);
                setCheckInAvailableTime(fifteenMinutesLater);
                setCanCheckIn(new Date() >= fifteenMinutesLater);
            } else {
                setCanCheckIn(true);
                setCheckInAvailableTime(null);
            }
        } else {
            setCanCheckIn(false);
        }

    }, [now, isCheckedIn, lastCheckoutRecord, latestAttendance, canDoAttendance]);

    const handleCheckIn = () => {
        if (!firestore || !profile || !canDoAttendance) return;
        if (!navigator.geolocation) {
            toast({
                variant: 'destructive',
                title: 'Geolocation not supported',
                description: 'Your browser does not support geolocation.',
            });
            return;
        }

        if (!canCheckIn) {
             toast({
                variant: 'destructive',
                title: 'Check-in Not Allowed',
                description: `You can check in again after ${checkInAvailableTime ? format(checkInAvailableTime, 'p') : 'some time'}.`,
            });
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                const newAttendance = {
                    userId: profile.uid,
                    checkInTime: new Date().toISOString(),
                    date: todayStr,
                    checkInLatitude: latitude,
                    checkInLongitude: longitude,
                };
                addDocumentNonBlocking(collection(firestore, 'timeAttendance'), newAttendance);
                toast({ title: "Checked In", description: `You checked in at ${format(new Date(), 'p')}`});
            },
            (error) => {
                toast({
                    variant: 'destructive',
                    title: 'Location Error',
                    description: `Could not get location: ${error.message}. Please check your browser permissions. Check-in aborted.`,
                });
            }
        );
    };

    const handleCheckOut = () => {
        if (!firestore || !latestAttendance || !canDoAttendance) return;

        if (!canCheckOut) {
            const checkInTime = new Date(latestAttendance.checkInTime);
            const oneHourLater = new Date(checkInTime.getTime() + 60 * 60 * 1000);
            toast({
                variant: 'destructive',
                title: 'Check-out Not Allowed',
                description: `You can check out after ${format(oneHourLater, 'p')}.`,
            });
            return;
        }

        if (!navigator.geolocation) {
            toast({
                variant: 'destructive',
                title: 'Geolocation not supported',
                description: 'Your browser does not support geolocation.',
            });
            return;
        }
    
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                updateDocumentNonBlocking(doc(firestore, 'timeAttendance', latestAttendance.id), {
                    checkOutTime: new Date().toISOString(),
                    checkOutLatitude: latitude,
                    checkOutLongitude: longitude,
                });
                toast({ title: "Checked Out", description: `You checked out at ${format(new Date(), 'p')}`});
            },
            (error) => {
                 toast({
                    variant: 'destructive',
                    title: 'Location Error',
                    description: `Could not get location: ${error.message}. Please check your browser permissions. Check-out aborted.`,
                });
            }
        );
    };

    const allAttendanceCollection = useMemoFirebase(() => {
        if (!firestore || !profile || !isPrivileged) return null;
        return collection(firestore, 'timeAttendance');
    }, [firestore, profile, isPrivileged]);
    const { data: allAttendances, isLoading: isAllAttendancesLoading } = useCollection<TimeAttendance>(allAttendanceCollection);

    const usersCollection = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'users');
    }, [firestore]);
    const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

    const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
    const { data: allSchedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

    const isLoading = isAuthLoading || isMyAttendancesLoading || isAllAttendancesLoading || isUsersLoading || isMyLeavesLoading || isSchedulesLoading;

    const handleClearAll = async () => {
        if (!firestore || !allAttendances || !isSystemAdmin) return;
        setIsClearing(true);
        const batch = writeBatch(firestore);
        allAttendances.forEach(att => {
            const docRef = doc(firestore, 'timeAttendance', att.id);
            batch.delete(docRef);
        });

        try {
            await batch.commit();
            toast({
                title: 'Records Cleared',
                description: 'All attendance records have been deleted.'
            });
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Error',
                description: `Could not clear records: ${error.message}`
            });
        } finally {
            setIsClearing(false);
        }
    };
    
    const enrichedAttendances = useMemo(() => {
        if (!allAttendances || !users) return [];
        let filtered;

        if (activeTab === 'live') {
            const todayStr = new Date().toISOString().split('T')[0];
            filtered = allAttendances.filter(att => att.date === todayStr);
        } else if (activeTab === 'history' || activeTab === 'all') {
            if (startDate && endDate) {
                // Robust string-based date range comparison
                filtered = allAttendances.filter(att => att.date >= startDate && att.date <= endDate);
            } else {
                filtered = [];
            }
        } else {
            filtered = [];
        }

        return filtered.map(att => {
            const user = users.find(u => u.uid === att.userId);
            return {
                ...att,
                userName: user?.displayName || user?.email || 'Unknown User',
            };
        }).sort((a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime());
    }, [allAttendances, users, activeTab, startDate, endDate]);

    const attendanceReportData = useMemo(() => {
        if (activeTab !== 'report' || !users || !allAttendances || !startDate || !endDate) return [];

        const trackedRoles = ['staff', 'sales', 'manager', 'office-staff'];
        const targetUsers = users.filter(u => {
            const matchesRole = trackedRoles.includes(u.role);
            // REQUIREMENT: Filter out Resigned and Terminated staff from report
            const isActiveJob = u.jobType !== 'Terminated' && u.jobType !== 'Resigned';
            const matchesSelection = selectedReportUserId === 'all' || u.uid === selectedReportUserId;
            return matchesRole && isActiveJob && matchesSelection;
        });

        // Use string comparison for date parsing to avoid timezone shift errors
        const getDaysInInterval = () => {
            const [startY, startM, startD] = startDate.split('-').map(Number);
            const [endY, endM, endD] = endDate.split('-').map(Number);
            return eachDayOfInterval({ 
                start: new Date(startY, startM - 1, startD), 
                end: new Date(endY, endM - 1, endD) 
            });
        };
        
        const daysInRange = getDaysInInterval();

        return targetUsers.map(user => {
            // Robust string-based range filter
            const userLogs = allAttendances
                .filter(att => att.userId === user.uid && att.date >= startDate && att.date <= endDate)
                .sort((a, b) => b.date.localeCompare(a.date));
            
            const totalHours = userLogs.reduce((acc, log) => {
                if (log.checkInTime && log.checkOutTime) {
                    const diff = new Date(log.checkOutTime).getTime() - new Date(log.checkInTime).getTime();
                    return acc + (diff / 3600000);
                }
                return acc;
            }, 0);

            const presentDates = new Set(userLogs.map(l => l.date));
            const daysPresent = presentDates.size;

            const dailyLogs = daysInRange.map(day => {
                const dayStr = format(day, 'yyyy-MM-dd');
                const logsForDay = userLogs.filter(l => l.date === dayStr);
                const isSunday = getDay(day) === 0;
                
                const daySchedule = allSchedules?.find(s => s.date === dayStr);
                const isScheduledOff = daySchedule?.offDayUids?.includes(user.uid);
                const isScheduledDayInLieu = daySchedule?.dayInLieuUids?.includes(user.uid);
                const isScheduledRestDaySwap = daySchedule?.restDaySwapUids?.includes(user.uid);
                
                if (logsForDay.length > 0) {
                    return logsForDay.map(log => ({ ...log, status: 'Present' as const }));
                } else if (isScheduledRestDaySwap) {
                    return [{ id: `swap-${user.uid}-${dayStr}`, date: dayStr, userId: user.uid, status: 'Rest Day Swap' as const, checkInTime: null, checkOutTime: null }];
                } else if (isScheduledDayInLieu) {
                    return [{ id: `lieu-${user.uid}-${dayStr}`, date: dayStr, userId: user.uid, status: 'Day in Lieu' as const, checkInTime: null, checkOutTime: null }];
                } else if (isScheduledOff) {
                    return [{ id: `off-day-${user.uid}-${dayStr}`, date: dayStr, userId: user.uid, status: 'Off Day' as const, checkInTime: null, checkOutTime: null }];
                } else if (isSunday) {
                    return [{ id: `weekend-${user.uid}-${dayStr}`, date: dayStr, userId: user.uid, status: 'Weekend' as const, checkInTime: null, checkOutTime: null }];
                } else {
                    return [{ id: `absent-${user.uid}-${dayStr}`, date: dayStr, userId: user.uid, status: 'Absent' as const, checkInTime: null, checkOutTime: null }];
                }
            }).flat();

            const daysAbsent = dailyLogs.filter(l => l.status === 'Absent').length;
            const daysOff = dailyLogs.filter(l => l.status === 'Off Day').length;
            const daysInLieu = dailyLogs.filter(l => l.status === 'Day in Lieu').length;
            const daysRestDaySwap = dailyLogs.filter(l => l.status === 'Rest Day Swap').length;

            const filteredLogs = selectedStatusFilter === 'all' 
                ? dailyLogs 
                : dailyLogs.filter(log => log.status === selectedStatusFilter);

            if (selectedStatusFilter !== 'all' && filteredLogs.length === 0) {
                return null;
            }

            return {
                userId: user.uid,
                userName: user.displayName || user.email,
                role: user.role === 'office-staff' ? 'Office staff' : user.role,
                daysPresent,
                daysAbsent,
                daysOff,
                daysInLieu,
                daysRestDaySwap,
                totalHours,
                logs: filteredLogs.sort((a, b) => b.date.localeCompare(a.date))
            };
        }).filter((item): item is NonNullable<typeof item> => item !== null)
          .sort((a, b) => a.userName.localeCompare(b.userName));
    }, [activeTab, users, allAttendances, allSchedules, startDate, endDate, selectedReportUserId, selectedStatusFilter]);

    const mySortedAttendances = useMemo(() => {
        if (!myAttendances) return [];
        return [...myAttendances].sort((a,b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime());
    }, [myAttendances]);

    const toggleUserExpansion = (userId: string) => {
        setExpandedUsers(prev => 
            prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
        );
    };

    if (isLoading || isClient) {
        return (
            <div>
                <h1 className="text-3xl font-headline font-bold mb-6">Attendance</h1>
                <Card>
                    <CardHeader><Skeleton className="h-7 w-48" /></CardHeader>
                    <CardContent className="space-y-4 pt-6"><Skeleton className="h-48 w-full" /></CardContent>
                </Card>
            </div>
        );
    }
    
    if (isPrivileged) {
        const visibleColumns = Object.keys(columnVisibility).filter(key => columnVisibility[key as keyof typeof columnVisibility]);
        const colSpan = 4 + visibleColumns.length;

        const getDescription = () => {
            switch(activeTab) {
                case 'live': return `Showing records for today, ${format(new Date(), 'PPP')}`;
                case 'history': return 'A log of all user check-ins and check-outs for the selected date range.';
                case 'report': return 'Aggregated performance summary showing presence, absences, and total hours.';
                case 'all': return 'A complete log of all user check-ins and check-outs.';
                default: return 'A log of all user check-ins and check-outs.';
            }
        };

        const renderAdminTable = () => (
            <div className="rounded-md border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>User</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Check-in Time</TableHead>
                            {columnVisibility.checkInLocation && <TableHead>Check-in Location</TableHead>}
                            <TableHead>Check-out Time</TableHead>
                            {columnVisibility.checkOutLocation && <TableHead>Check-out Location</TableHead>}
                            {columnVisibility.duration && <TableHead>Duration</TableHead>}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {enrichedAttendances.length > 0 ? (
                            enrichedAttendances.map(att => {
                                let duration = 'N/A';
                                if (att.checkInTime && att.checkOutTime) {
                                    const checkIn = new Date(att.checkInTime);
                                    const checkOut = new Date(att.checkOutTime);
                                    const diffMs = checkOut.getTime() - checkIn.getTime();
                                    const hours = Math.floor(diffMs / 3600000);
                                    const minutes = Math.floor((diffMs % 3600000) / 60000);
                                    duration = `${hours}h ${minutes}m`;
                                }

                                return (
                                    <TableRow key={att.id}>
                                        <TableCell className="font-medium">{att.userName}</TableCell>
                                        <TableCell>{format(new Date(att.date), 'PPP')}</TableCell>
                                        <TableCell>{format(new Date(att.checkInTime), 'p')}</TableCell>
                                        {columnVisibility.checkInLocation &&
                                            <TableCell>
                                                {att.checkInLatitude && att.checkInLongitude ? (
                                                    <a href={`https://www.google.com/maps/search/?api=1&query=${att.checkInLatitude},${att.checkInLongitude}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                                        View Map
                                                    </a>
                                                ) : 'N/A'}
                                            </TableCell>
                                        }
                                        <TableCell>{att.checkOutTime ? format(new Date(att.checkOutTime), 'p') : 'Still checked in'}</TableCell>
                                        {columnVisibility.checkOutLocation &&
                                            <TableCell>
                                                {att.checkOutLatitude && att.checkOutLongitude ? (
                                                    <a href={`https://www.google.com/maps/search/?api=1&query=${att.checkOutLatitude},${att.checkOutLongitude}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                                        View Map
                                                    </a>
                                                ) : 'N/A'}
                                            </TableCell>
                                        }
                                        {columnVisibility.duration && <TableCell>{duration}</TableCell>}
                                    </TableRow>
                                );
                            })
                        ) : (
                            <TableRow>
                                <TableCell colSpan={colSpan} className="text-center h-24">No attendance records found.</TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        );

        return (
            <div>
                 <div className="flex justify-between items-center mb-6">
                    <h1 className="text-3xl font-headline font-bold">Attendance</h1>
                    <div className="flex items-center gap-2">
                        {isSystemAdmin && (
                            <Button asChild variant="outline">
                                <Link href="/attendance/manage-leaves">
                                    <CalendarDays className="mr-2 h-4 w-4" />
                                    Manage Leaves
                                </Link>
                            </Button>
                        )}
                        {isAdmin && (
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="destructive" disabled={isClearing || !allAttendances || allAttendances.length === 0}>
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        {isClearing ? 'Clearing...' : 'Clear All Records'}
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            This action cannot be undone. This will permanently delete all attendance records.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction 
                                        onClick={handleClearAll}
                                        className={buttonVariants({ variant: "destructive" })}
                                        >
                                            Yes, clear all records
                                        </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        )}
                    </div>
                </div>
                 <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 mb-4">
                        <TabsList className="grid grid-cols-2 md:flex bg-muted p-1">
                            <TabsTrigger value="live" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Clock className="h-4 w-4" /> Live Monitoring</TabsTrigger>
                            <TabsTrigger value="report" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><FileText className="h-4 w-4" /> Attendance Report</TabsTrigger>
                            <TabsTrigger value="history" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><History className="h-4 w-4" /> Log History</TabsTrigger>
                            <TabsTrigger value="all" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><List className="h-4 w-4" /> All Records</TabsTrigger>
                        </TabsList>
                        {(activeTab === 'history' || activeTab === 'report') && (
                             <div className="flex flex-wrap items-center gap-4">
                                {activeTab === 'report' && (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="staff-filter" className="text-sm whitespace-nowrap">Member:</Label>
                                            <Select value={selectedReportUserId} onValueChange={setSelectedReportUserId}>
                                                <SelectTrigger id="staff-filter" className="w-[180px] h-9">
                                                    <SelectValue placeholder="All Members" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">All Members</SelectItem>
                                                    {users?.filter(u => ['manager', 'staff', 'sales', 'office-staff'].includes(u.role) && u.jobType !== 'Terminated' && u.jobType !== 'Resigned').map(user => (
                                                        <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor="status-filter" className="text-sm whitespace-nowrap">Status:</Label>
                                            <Select value={selectedStatusFilter} onValueChange={setSelectedStatusFilter}>
                                                <SelectTrigger id="status-filter" className="w-[150px] h-9">
                                                    <SelectValue placeholder="All Statuses" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">All Statuses</SelectItem>
                                                    <SelectItem value="Present">Present</SelectItem>
                                                    <SelectItem value="Absent">Absent</SelectItem>
                                                    <SelectItem value="Off Day">Off Day</SelectItem>
                                                    <SelectItem value="Day in Lieu">Day in Lieu</SelectItem>
                                                    <SelectItem value="Rest Day Swap">Rest Day Swap</SelectItem>
                                                    <SelectItem value="Weekend">Weekend</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </>
                                )}
                                <div className="flex items-center gap-2">
                                    <Label htmlFor="start-date" className="text-sm">From:</Label>
                                    <Input id="start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-fit h-9" />
                                </div>
                                <div className="flex items-center gap-2">
                                    <Label htmlFor="end-date" className="text-sm">To:</Label>
                                    <Input id="end-date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-fit h-9" />
                                </div>
                            </div>
                        )}
                    </div>
                    
                    <Card>
                        <CardHeader>
                            <div className="flex justify-between items-center">
                                <div>
                                    <CardTitle className="text-lg">{activeTab === 'report' ? 'Presence & Absence Report' : 'Records'}</CardTitle>
                                    <CardDescription>{getDescription()}</CardDescription>
                                </div>
                                {activeTab !== 'report' && (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                        <Button variant="outline" className="ml-auto">
                                            Columns <Columns className="ml-2 h-4 w-4" />
                                        </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                        <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                                        <DropdownMenuSeparator />
                                        {Object.keys(columnVisibility).map((key) => (
                                            <DropdownMenuCheckboxItem
                                            key={key}
                                            className="capitalize"
                                            checked={columnVisibility[key as keyof typeof columnVisibility]}
                                            onCheckedChange={(value) =>
                                                setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                                            }
                                            >
                                            {key.replace(/([A-Z])/g, ' $1')}
                                            </DropdownMenuCheckboxItem>
                                        ))}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                )}
                            </div>
                        </CardHeader>
                        <CardContent>
                            <TabsContent value="live" className="mt-0">{renderAdminTable()}</TabsContent>
                            <TabsContent value="history" className="mt-0">{renderAdminTable()}</TabsContent>
                            <TabsContent value="all" className="mt-0">{renderAdminTable()}</TabsContent>
                            <TabsContent value="report" className="mt-0">
                                <div className="rounded-md border">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="w-[40px]"></TableHead>
                                                <TableHead>Member</TableHead>
                                                <TableHead>Role</TableHead>
                                                <TableHead className="text-center">Days Present</TableHead>
                                                <TableHead className="text-center">Days Absent</TableHead>
                                                <TableHead className="text-center">Off Days</TableHead>
                                                <TableHead className="text-center">Day in Lieu</TableHead>
                                                <TableHead className="text-center">Rest Day Swap</TableHead>
                                                <TableHead className="text-center">Total Hours</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {attendanceReportData.length > 0 ? (
                                                attendanceReportData.map(data => (
                                                    <React.Fragment key={data.userId}>
                                                        <TableRow 
                                                            className="cursor-pointer hover:bg-muted/50"
                                                            onClick={() => toggleUserExpansion(data.userId)}
                                                        >
                                                            <TableCell>
                                                                {expandedUsers.includes(data.userId) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                            </TableCell>
                                                            <TableCell className="font-bold">{data.userName}</TableCell>
                                                            <TableCell className="capitalize">{data.role}</TableCell>
                                                            <TableCell className="text-center font-medium">
                                                                <Badge variant="secondary" className="bg-green-50 text-green-700 border-green-200">
                                                                    {data.daysPresent}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell className="text-center font-medium">
                                                                <Badge variant="secondary" className={cn("bg-red-50 text-red-700 border-red-200", data.daysAbsent === 0 && "opacity-30")}>
                                                                    {data.daysAbsent}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell className="text-center font-medium">
                                                                <Badge variant="secondary" className={cn("bg-purple-50 text-purple-700 border-purple-200", data.daysOff === 0 && "opacity-30")}>
                                                                    {data.daysOff}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell className="text-center font-medium">
                                                                <Badge variant="secondary" className={cn("bg-indigo-50 text-indigo-700 border-indigo-200", data.daysInLieu === 0 && "opacity-30")}>
                                                                    {data.daysInLieu}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell className="text-center font-medium">
                                                                <Badge variant="secondary" className={cn("bg-sky-50 text-sky-700 border-sky-200", data.daysRestDaySwap === 0 && "opacity-30")}>
                                                                    {data.daysRestDaySwap}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell className="text-center font-medium">{data.totalHours.toFixed(2)}</TableCell>
                                                        </TableRow>
                                                        {expandedUsers.includes(data.userId) && (
                                                            <TableRow className="bg-muted/30">
                                                                <TableCell colSpan={9} className="p-0">
                                                                    <div className="px-12 py-4">
                                                                        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                                                                            <FileText className="h-3 w-3" /> Chronological Daily Log
                                                                        </h4>
                                                                        <div className="rounded-md border bg-background overflow-hidden">
                                                                            <Table>
                                                                                <TableHeader className="bg-muted/20">
                                                                                    <TableRow className="h-8">
                                                                                        <TableHead className="text-[10px] h-8">Date</TableHead>
                                                                                        <TableHead className="text-[10px] h-8">Status</TableHead>
                                                                                        <TableHead className="text-[10px] h-8">In</TableHead>
                                                                                        <TableHead className="text-[10px] h-8">Out</TableHead>
                                                                                        <TableHead className="text-[10px] h-8">Duration</TableHead>
                                                                                        <TableHead className="text-[10px] h-8">Location</TableHead>
                                                                                    </TableRow>
                                                                                </TableHeader>
                                                                                <TableBody>
                                                                                    {data.logs.map(log => {
                                                                                        let duration = '---';
                                                                                        if (log.checkInTime && log.checkOutTime) {
                                                                                            const diff = new Date(log.checkOutTime).getTime() - new Date(log.checkInTime).getTime();
                                                                                            const h = Math.floor(diff / 3600000);
                                                                                            const m = Math.floor((diff % 3600000) / 60000);
                                                                                            duration = `${h}h ${m}m`;
                                                                                        }
                                                                                        
                                                                                        const isAbsent = log.status === 'Absent';
                                                                                        const isWeekend = log.status === 'Weekend';
                                                                                        const isOffDay = log.status === 'Off Day';
                                                                                        const isDayInLieu = log.status === 'Day in Lieu';
                                                                                        const isRestDaySwap = log.status === 'Rest Day Swap';

                                                                                        return (
                                                                                            <TableRow key={log.id} className={cn("h-8 text-xs hover:bg-transparent", isAbsent && "bg-red-50/30 opacity-80", (isWeekend || isOffDay || isDayInLieu || isRestDaySwap) && "bg-muted/30 opacity-60")}>
                                                                                                <TableCell className="py-1">{format(new Date(log.date), 'MMM dd, yyyy')}</TableCell>
                                                                                                <TableCell className="py-1">
                                                                                                    <Badge variant="outline" className={cn(
                                                                                                        "text-[9px] h-4 uppercase tracking-tighter font-bold",
                                                                                                        isAbsent ? "text-destructive border-destructive/30" : 
                                                                                                        isWeekend ? "text-muted-foreground border-muted-foreground/30" :
                                                                                                        isOffDay ? "text-purple-600 border-purple-600/30 bg-purple-50/50" :
                                                                                                        isDayInLieu ? "text-indigo-600 border-indigo-600/30 bg-indigo-50/50" :
                                                                                                        isRestDaySwap ? "text-sky-600 border-sky-600/30 bg-sky-50/50" :
                                                                                                        "text-green-600 border-green-600/30"
                                                                                                    )}>
                                                                                                        {isOffDay ? <span className="flex items-center gap-1"><Moon className="h-2 w-2"/>Off Day</span> : 
                                                                                                         isDayInLieu ? <span className="flex items-center gap-1"><RefreshCw className="h-2 w-2"/>Lieu</span> :
                                                                                                         isRestDaySwap ? <span className="flex items-center gap-1"><Replace className="h-2 w-2"/>Swap</span> :
                                                                                                         log.status}
                                                                                                    </Badge>
                                                                                                </TableCell>
                                                                                                <TableCell className={cn("py-1", (isAbsent || isWeekend || isOffDay || isDayInLieu || isRestDaySwap) && "text-muted-foreground/40")}>
                                                                                                    {log.checkInTime ? format(new Date(log.checkInTime), 'p') : '---'}
                                                                                                </TableCell>
                                                                                                <TableCell className={cn("py-1", (isAbsent || isWeekend || isOffDay || isDayInLieu || isRestDaySwap) && "text-muted-foreground/40")}>
                                                                                                    {log.checkOutTime ? format(new Date(log.checkOutTime), 'p') : '---'}
                                                                                                </TableCell>
                                                                                                <TableCell className={cn("py-1", (isAbsent || isWeekend || isOffDay || isDayInLieu || isRestDaySwap) && "text-muted-foreground/40")}>{duration}</TableCell>
                                                                                                <TableCell className="py-1">
                                                                                                    {log.checkInLatitude ? (
                                                                                                        <a href={`https://www.google.com/maps/search/?api=1&query=${log.checkInLatitude},${log.checkInLongitude}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                                                                                                            <MapPin className="h-3 w-3" /> Map
                                                                                                        </a>
                                                                                                    ) : (isAbsent || isWeekend || isOffDay || isDayInLieu || isRestDaySwap) ? (
                                                                                                        <span className="flex items-center gap-1 text-muted-foreground/40 italic"><AlertCircle className="h-2.5 w-2.5" /> No Data</span>
                                                                                                    ) : '---'}
                                                                                                </TableCell>
                                                                                            </TableRow>
                                                                                        );
                                                                                    })}
                                                                                </TableBody>
                                                                            </Table>
                                                                        </div>
                                                                    </div>
                                                                </TableCell>
                                                            </TableRow>
                                                        )}
                                                    </React.Fragment>
                                                ))
                                            ) : (
                                                <TableRow>
                                                    <TableCell colSpan={9} className="text-center h-24 text-muted-foreground italic">No data available for the selected period.</TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </div>
                            </TabsContent>
                        </CardContent>
                    </Card>
                 </Tabs>
            </div>
        );
    }
    
    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-3xl font-headline font-bold">Attendance</h1>
                <div className="flex items-center gap-2">
                    {!isClient && (
                        <Button asChild>
                            <Link href="/attendance/request-leave">
                                <CalendarPlus />
                                Request Leave
                            </Link>
                        </Button>
                    )}
                </div>
            </div>
            {canDoAttendance && (
                <Card className="mb-6">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Clock4 /> Time Attendance
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col items-center justify-center gap-4">
                        <div className="text-6xl font-bold font-mono">
                            {format(now, 'HH:mm:ss')}
                        </div>
                        <div className="text-lg text-muted-foreground">
                            {format(now, 'PPP')}
                        </div>
                        {isCheckedIn ? (
                            <div className="text-center">
                                <p>Checked in at {format(new Date(latestAttendance.checkInTime), 'p')}.</p>
                                <Button onClick={handleCheckOut} className="mt-4" size="lg" disabled={!canCheckOut}>Check Out</Button>
                                {!canCheckOut && (
                                    <p className="text-sm text-muted-foreground mt-2">
                                        You can check out after {format(new Date(new Date(latestAttendance.checkInTime).getTime() + 60 * 60 * 1000), 'p')}.
                                    </p>
                                )}
                            </div>
                        ) : (
                            <div className="text-center">
                                <p>You are currently checked out.</p>
                                {lastCheckoutRecord && lastCheckoutRecord.checkOutTime && <p className="text-sm text-muted-foreground">Last check out: {format(new Date(lastCheckoutRecord.checkOutTime), 'p')}</p>}
                                <Button onClick={handleCheckIn} className="mt-4" size="lg" disabled={!canCheckIn}>Check In</Button>
                                {!canCheckIn && checkInAvailableTime && (
                                     <p className="text-sm text-muted-foreground mt-2">
                                        You can check in again after {format(checkInAvailableTime, 'p')}.
                                    </p>
                                )}
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            <Tabs defaultValue="attendance-history" className="mt-6">
                <TabsList className="grid w-full grid-cols-2 bg-muted p-1">
                    <TabsTrigger value="attendance-history" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><History className="h-4 w-4" /> Attendance History</TabsTrigger>
                    <TabsTrigger value="leave-requests" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><CalendarDays className="h-4 w-4" /> Leave Requests</TabsTrigger>
                </TabsList>
                <TabsContent value="attendance-history">
                    <Card className="mt-4">
                        <CardHeader>
                            <CardTitle>Your Attendance History</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Check-in Time</TableHead>
                                        <TableHead>Check-out Time</TableHead>
                                        <TableHead>Duration</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {mySortedAttendances.length > 0 ? (
                                        mySortedAttendances.map(att => {
                                            let duration = 'N/A';
                                            if (att.checkInTime && att.checkOutTime) {
                                                const checkIn = new Date(att.checkInTime);
                                                const checkOut = new Date(att.checkOutTime);
                                                const diffMs = checkOut.getTime() - checkIn.getTime();
                                                const hours = Math.floor(diffMs / 3600000);
                                                const minutes = Math.floor((diffMs % 3600000) / 60000);
                                                duration = `${hours}h ${minutes}m`;
                                            }

                                            return (
                                                <TableRow key={att.id}>
                                                    <TableCell>{format(new Date(att.date), 'PPP')}</TableCell>
                                                    <TableCell>{format(new Date(att.checkInTime), 'p')}</TableCell>
                                                    <TableCell>{att.checkOutTime ? format(new Date(att.checkOutTime), 'p') : 'Still checked in'}</TableCell>
                                                    <TableCell>{duration}</TableCell>
                                                </TableRow>
                                            );
                                        })
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={4} className="text-center h-24">No attendance records found.</TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
                <TabsContent value="leave-requests">
                    <Card className="mt-4">
                        <CardHeader>
                            <CardTitle>Your Leave Requests</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Request Date</TableHead>
                                        <TableHead>Leave Dates</TableHead>
                                        <TableHead>Reason</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {sortedLeaveRequests.length > 0 ? (
                                        sortedLeaveRequests.map(req => (
                                            <TableRow 
                                                key={req.id}
                                                className="cursor-pointer"
                                                onClick={() => router.push(`/attendance/manage-leaves/${req.id}`)}
                                            >
                                                <TableCell>{format(new Date(req.requestedAt), 'PPP')}</TableCell>
                                                <TableCell>{format(new Date(req.startDate), 'PPP')} - {format(new Date(req.endDate), 'PPP')}</TableCell>
                                                <TableCell>{req.reason}</TableCell>
                                                <TableCell><Badge className={statusColors[req.status]}>{req.status}</Badge></TableCell>
                                            </TableRow>
                                        ))
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={4} className="text-center h-24">No leave requests found.</TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
