'use client';
import { apiFetch } from '@/lib/api-client';

import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import type { Schedule } from '@/lib/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { 
  PlusCircle, 
  Trash2, 
  Printer, 
  Columns, 
  ArrowUp, 
  ArrowDown, 
  Search, 
  CalendarDays, 
  Moon, 
  Clock, 
  Sparkles, 
  Users, 
  FolderKanban,
  Calendar,
  ArrowRightLeft,
  BellRing,
  Loader2
} from 'lucide-react';
import { LeaveSwapDialog } from '@/components/schedule/leave-swap-dialog';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { apiDeleteDoc } from '@/lib/api-mutations';

export default function SchedulePage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const { profile } = useAuth();
    const [selectedScheduleIds, setSelectedScheduleIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
    const [showLeaveSwapDialog, setShowLeaveSwapDialog] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [notifyingDate, setNotifyingDate] = useState<string | null>(null);

    const handleNotifyAllUsers = async (scheduleDate: string) => {
        if (!scheduleDate) return;
        setNotifyingDate(scheduleDate);
        try {
            const res = await apiFetch('/api/schedule/notify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ date: scheduleDate }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(json?.error || 'Failed to send notifications.');
            }
            toast({
                title: 'Notifications Sent',
                description: `Daily schedule notification for ${scheduleDate} sent to ${json.notifiedCount ?? 0} user(s).`,
            });
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Notification Failed',
                description: error?.message || 'Could not notify users.',
            });
        } finally {
            setNotifyingDate(null);
        }
    };

    type SortableKey = 'date' | 'createdBy' | 'createdAt';
    const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({ key: 'date', direction: 'descending' });

    const [columnVisibility, setColumnVisibility] = useState({
      createdAt: true,
    });

    const schedulesCollection = useMemoFirebase(() => {
        if (!firestore) return null;
        return collection(firestore, 'schedules');
    }, [firestore]);

    const { data: schedules, isLoading } = useCollection<Schedule>(schedulesCollection);

    const filteredSchedules = useMemo(() => {
        if (!schedules) return [];
        if (!searchTerm) return schedules;
        
        const lower = searchTerm.toLowerCase();
        return schedules.filter(s => 
            (s.date && s.date.toLowerCase().includes(lower)) || 
            (s.createdBy?.displayName && s.createdBy.displayName.toLowerCase().includes(lower))
        );
    }, [schedules, searchTerm]);

    const sortedSchedules = useMemo(() => {
        let sortableItems = [...filteredSchedules];
        if (sortConfig !== null) {
          sortableItems.sort((a, b) => {
            let aValue = '';
            let bValue = '';
            if (sortConfig.key === 'createdBy') {
              aValue = a.createdBy?.displayName || '';
              bValue = b.createdBy?.displayName || '';
            } else {
              aValue = a[sortConfig.key] || '';
              bValue = b[sortConfig.key] || '';
            }

            if (aValue < bValue) {
              return sortConfig.direction === 'ascending' ? -1 : 1;
            }
            if (aValue > bValue) {
              return sortConfig.direction === 'ascending' ? 1 : -1;
            }
            return 0;
          });
        }
        return sortableItems;
    }, [filteredSchedules, sortConfig]);

    const requestSort = (key: SortableKey) => {
      let direction: 'ascending' | 'descending' = 'ascending';
      if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
        direction = 'descending';
      }
      setSortConfig({ key, direction });
    };

    const getSortIndicator = (key: SortableKey) => {
      if (!sortConfig || sortConfig.key !== key) return null;
      return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" /> : <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />;
    };

    const handleBatchDelete = async () => {
        if (selectedScheduleIds.length === 0 || !profile) return;

        const schedulesToDelete = sortedSchedules.filter(s => selectedScheduleIds.includes(s.id));
        const authorizedDeletes: string[] = [];

        schedulesToDelete.forEach(schedule => {
            const canDelete = profile.role === 'admin' || profile.role === 'manager' || schedule.createdBy?.uid === profile.uid;
            if (canDelete) {
                authorizedDeletes.push(schedule.id);
            }
        });

        const unauthorizedCount = selectedScheduleIds.length - authorizedDeletes.length;
        if (unauthorizedCount > 0) {
            toast({
                variant: 'destructive',
                title: 'Permission Denied',
                description: `You do not have permission to delete ${unauthorizedCount} of the selected schedules.`
            });
        }

        if (authorizedDeletes.length === 0) {
            setShowBatchDeleteConfirm(false);
            return;
        }

        try {
            await Promise.all(
                authorizedDeletes.map((scheduleId) => apiDeleteDoc(`schedules/${encodeURIComponent(scheduleId)}`))
            );
            toast({
                title: 'Delete Successful',
                description: `${authorizedDeletes.length} schedule(s) have been deleted.`
            });
            setSelectedScheduleIds(ids => ids.filter(id => !authorizedDeletes.includes(id)));
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Delete Failed',
                description: error?.message || 'Could not delete schedule(s).',
            });
        }
        setShowBatchDeleteConfirm(false);
    };

    const handleSelectAll = (checked: boolean | 'indeterminate') => {
        if (checked === true) {
            setSelectedScheduleIds(sortedSchedules?.map(s => s.id) || []);
        } else {
            setSelectedScheduleIds([]);
        }
    };

    const handleSelect = (scheduleId: string, checked: boolean) => {
        setSelectedScheduleIds(prev =>
            checked ? [...prev, scheduleId] : prev.filter(id => id !== scheduleId)
        );
    };

    const canEditSchedules = useMemo(() => {
        if (!profile) return false;
        return profile.role === 'admin' || profile.role === 'manager';
    }, [profile]);
    
    const numSelected = selectedScheduleIds.length;
    const allSelected = sortedSchedules && sortedSchedules.length > 0 && numSelected === sortedSchedules.length;
    const isIndeterminate = numSelected > 0 && numSelected < sortedSchedules.length;

    const visibleColumns = Object.keys(columnVisibility).filter(key => columnVisibility[key as keyof typeof columnVisibility]);
    const colSpan = (canEditSchedules ? 3 : 2) + visibleColumns.length;

    const formatSafeDate = (dateStr: string | undefined, formatStr: string) => {
        if (!dateStr) return 'N/A';
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return 'N/A';
            return format(d, formatStr);
        } catch (e) {
            return 'N/A';
        }
    };

    // Calculate statistics
    const thisMonthPrefix = useMemo(() => format(new Date(), 'yyyy-MM'), []);
    const thisMonthCount = useMemo(() => {
        if (!schedules) return 0;
        return schedules.filter(s => s.date?.startsWith(thisMonthPrefix)).length;
    }, [schedules, thisMonthPrefix]);

    const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
    const todaySchedule = useMemo(() => {
        if (!schedules) return null;
        return schedules.find(s => s.date === todayStr);
    }, [schedules, todayStr]);

    const uniqueCreatorsCount = useMemo(() => {
        if (!schedules) return 0;
        const creators = new Set(schedules.map(s => s.createdBy?.uid || s.createdBy?.displayName).filter(Boolean));
        return creators.size;
    }, [schedules]);

    if (isLoading) {
      return (
        <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
          <div className="flex justify-between items-center">
            <Skeleton className="h-8 w-44 rounded-xl" />
            <Skeleton className="h-9 w-32 rounded-xl" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
            {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
          </div>
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      );
    }

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            {/* Top Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Schedule Matrix</h1>
                        <Badge variant="outline" className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80">
                            {schedules?.length || 0} Total
                        </Badge>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Manage, schedule, and track daily staff operational plans.
                    </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    {canEditSchedules && (
                        <>
                            <Button variant="outline" size="sm" onClick={() => setShowLeaveSwapDialog(true)} className="rounded-lg h-8.5 text-xs font-bold border-emerald-200 text-[#2e5b3e] bg-emerald-50/50 hover:bg-emerald-100/80 transition-colors">
                                <ArrowRightLeft className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" />
                                Leave Day Swap
                            </Button>
                            <Button asChild variant="outline" size="sm" className="rounded-lg h-8.5 text-xs font-bold border-gray-200">
                                <Link href="/attendance/manage-leaves">
                                    <CalendarDays className="mr-1.5 h-3.5 w-3.5" />
                                    Manage Leaves
                                </Link>
                            </Button>
                            <Button asChild variant="outline" size="sm" className="rounded-lg h-8.5 text-xs font-bold border-gray-200">
                                <Link href="/attendance">
                                    <Moon className="mr-1.5 h-3.5 w-3.5" />
                                    Off-Day Cancellation
                                </Link>
                            </Button>
                            <Button asChild className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all">
                                <Link href="/schedule/new">
                                    <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                                    Add Schedule Entry
                                </Link>
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
                    <CardContent className="p-3.5 flex items-center justify-between">
                        <div className="space-y-0.5">
                            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Schedules</p>
                            <p className="text-xl font-bold text-gray-900">{schedules?.length || 0}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
                            <CalendarDays className="h-4.5 w-4.5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
                    <CardContent className="p-3.5 flex items-center justify-between">
                        <div className="space-y-0.5">
                            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">This Month</p>
                            <p className="text-xl font-bold text-[#2e5b3e]">{thisMonthCount}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
                            <Clock className="h-4.5 w-4.5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-cyan-200 transition-colors bg-white">
                    <CardContent className="p-3.5 flex items-center justify-between">
                        <div className="space-y-0.5">
                            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Today's Plan</p>
                            <p className="text-xl font-bold text-cyan-700">{todaySchedule ? 'Configured' : 'Not Set'}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-cyan-50 text-cyan-600">
                            <Sparkles className="h-4.5 w-4.5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
                    <CardContent className="p-3.5 flex items-center justify-between">
                        <div className="space-y-0.5">
                            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active Planners</p>
                            <p className="text-xl font-bold text-indigo-700">{uniqueCreatorsCount}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
                            <Users className="h-4.5 w-4.5" />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Batch Action Toolbar */}
            {canEditSchedules && numSelected > 0 && (
                <div className="flex items-center justify-between bg-emerald-50/80 p-3 rounded-xl border border-emerald-200 shadow-2xs">
                    <span className="text-xs font-bold text-[#2e5b3e] pl-2">{numSelected} schedule{numSelected > 1 ? 's' : ''} selected</span>
                    <Button variant="destructive" size="sm" className="rounded-lg text-xs font-bold h-8" onClick={() => setShowBatchDeleteConfirm(true)}>
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Delete Selected
                    </Button>
                </div>
            )}

            {/* Main Table Card */}
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">Saved Daily Schedules</CardTitle>
                            <CardDescription className="text-xs text-gray-500">Overview of all saved staff allocations and operational site schedules.</CardDescription>
                        </div>
                        <div className="flex items-center gap-2.5">
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                                <Input
                                    placeholder="Search by date or planner..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="pl-8.5 h-8.5 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                                />
                            </div>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-8.5 rounded-lg text-xs gap-1.5 border-gray-200 font-medium shrink-0">
                                        <Columns className="h-3.5 w-3.5" /> Columns
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="rounded-xl">
                                    <DropdownMenuLabel className="text-xs font-bold">Toggle columns</DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    {Object.keys(columnVisibility).map((key) => (
                                        <DropdownMenuCheckboxItem
                                            key={key}
                                            className="capitalize text-xs rounded-lg"
                                            checked={columnVisibility[key as keyof typeof columnVisibility]}
                                            onCheckedChange={(value) =>
                                                setColumnVisibility(prev => ({ ...prev, [key]: !!value }))
                                            }
                                        >
                                            {key.replace(/([A-Z])/g, ' $1')}
                                        </DropdownMenuCheckboxItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                <TableRow className="hover:bg-transparent border-none">
                                    {canEditSchedules && (
                                        <TableHead className="w-[45px] py-2.5 pl-4 h-9">
                                            <Checkbox
                                                checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                                                onCheckedChange={handleSelectAll}
                                                aria-label="Select all schedules"
                                            />
                                        </TableHead>
                                    )}
                                    <TableHead className="py-2.5 pl-4 h-9">
                                        <Button variant="ghost" size="sm" onClick={() => requestSort('date')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                                            Scheduled Date
                                            {getSortIndicator('date')}
                                        </Button>
                                    </TableHead>
                                    <TableHead className="py-2.5 h-9">
                                        <Button variant="ghost" size="sm" onClick={() => requestSort('createdBy')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                                            Created By
                                            {getSortIndicator('createdBy')}
                                        </Button>
                                    </TableHead>
                                    {columnVisibility.createdAt && (
                                        <TableHead className="py-2.5 hidden md:table-cell h-9">
                                            <Button variant="ghost" size="sm" onClick={() => requestSort('createdAt')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                                                Created At
                                                {getSortIndicator('createdAt')}
                                            </Button>
                                        </TableHead>
                                    )}
                                    <TableHead className="py-2.5 pr-5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider text-right h-9">
                                        Actions
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortedSchedules.length > 0 ? (
                                    sortedSchedules.map(schedule => {
                                        const isSelected = canEditSchedules && selectedScheduleIds.includes(schedule.id);
                                        const initial = schedule.createdBy?.displayName?.charAt(0).toUpperCase() || '?';

                                        return (
                                            <TableRow 
                                                key={schedule.id}
                                                data-state={isSelected ? "selected" : undefined}
                                                onClick={() => canEditSchedules && router.push(`/schedule/new?date=${schedule.date}`)}
                                                className={cn(
                                                    "cursor-pointer hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80 group",
                                                    isSelected && "bg-emerald-50/50"
                                                )}
                                            >
                                                {canEditSchedules && (
                                                    <TableCell className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                                                        <Checkbox
                                                            checked={selectedScheduleIds.includes(schedule.id)}
                                                            onCheckedChange={(checked) => handleSelect(schedule.id, !!checked)}
                                                            aria-label={`Select schedule for ${formatSafeDate(schedule.date, 'PPP')}`}
                                                        />
                                                    </TableCell>
                                                )}
                                                <TableCell className="py-3 pl-4">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                                                            <Calendar className="h-4 w-4 text-white" />
                                                        </div>
                                                        <div>
                                                            <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors block">
                                                                {formatSafeDate(schedule.date, 'PPP')}
                                                            </span>
                                                            <span className="text-[10px] text-gray-400 block sm:hidden font-mono">
                                                                {schedule.date}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="py-3 text-xs text-gray-800 font-semibold">
                                                    <div className="flex items-center gap-2">
                                                        <Avatar className="h-7 w-7 border border-emerald-100">
                                                            <AvatarFallback className="bg-emerald-50 text-[#2e5b3e] text-[10px] font-bold">
                                                                {initial}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        <span className="truncate">{schedule.createdBy?.displayName || 'Unknown Staff'}</span>
                                                    </div>
                                                </TableCell>
                                                {columnVisibility.createdAt && (
                                                    <TableCell className="py-3 hidden md:table-cell text-xs text-gray-500 font-medium">
                                                        {formatSafeDate(schedule.createdAt, 'PP p')}
                                                    </TableCell>
                                                )}
                                                <TableCell className="py-3 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                                                    <div className="flex items-center justify-end gap-1">
                                                        {canEditSchedules && (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                disabled={notifyingDate === schedule.date}
                                                                onClick={() => handleNotifyAllUsers(schedule.date)}
                                                                className="h-8 rounded-lg px-2.5 text-xs font-bold text-amber-700 hover:bg-amber-50 hover:text-amber-800 transition-colors"
                                                                title="Send daily schedule notification to all users"
                                                            >
                                                                {notifyingDate === schedule.date ? (
                                                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                                                ) : (
                                                                    <BellRing className="mr-1.5 h-3.5 w-3.5" />
                                                                )}
                                                                Notify Staff
                                                            </Button>
                                                        )}
                                                        <Button variant="ghost" size="sm" asChild className="h-8 rounded-lg px-2.5 text-xs font-bold text-[#2e5b3e] hover:bg-emerald-50 hover:text-[#2e5b3e] transition-colors">
                                                            <Link href={`/schedule/report?date=${schedule.date}`}>
                                                                <Printer className="mr-1.5 h-3.5 w-3.5" />
                                                                View Report
                                                            </Link>
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={colSpan} className="text-center py-10">
                                            <div className="flex flex-col items-center justify-center space-y-2.5">
                                                <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                                                    <CalendarDays className="h-5 w-5" />
                                                </div>
                                                <div className="space-y-0.5">
                                                    <p className="text-sm font-bold text-gray-900">No schedule entries found</p>
                                                    <p className="text-xs text-gray-500">
                                                        {searchTerm ? 'No entries match your search criteria.' : 'Get started by creating your first daily schedule.'}
                                                    </p>
                                                </div>
                                                {canEditSchedules && !searchTerm && (
                                                    <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                                                        <Link href="/schedule/new">
                                                            <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Create Schedule Entry
                                                        </Link>
                                                    </Button>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="font-bold text-gray-900">Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-gray-500">
                            This will permanently delete the {numSelected} selected schedule(s). This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-xl text-xs font-bold">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: "destructive", className: "rounded-xl text-xs font-bold" })}>
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <LeaveSwapDialog open={showLeaveSwapDialog} onOpenChange={setShowLeaveSwapDialog} />
        </div>
    );
}
