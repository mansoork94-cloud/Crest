'use client';

import { isAssignedToRecord } from '@/lib/access-filter';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Plus,
  Trash2,
  Search,
  Columns,
  ExternalLink,
  MapPin,
  ArrowUp,
  ArrowDown,
  Video,
  CheckCircle2,
  Clock,
  CalendarClock,
  Building2,
} from 'lucide-react';
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Meeting } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { useRouter } from 'next/navigation';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function MeetingPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedMeetingIds, setSelectedMeetingIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  type SortableKey = keyof Meeting;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' }>({
    key: 'date',
    direction: 'descending',
  });

  const [columnVisibility, setColumnVisibility] = useState({
    client: true,
    meetingType: true,
    locationLink: true,
    rescheduledTo: false,
    status: true,
    createdAt: true,
  });

  useEffect(() => {
    if (profile?.dashboardSettings?.meetingColumns) {
      setColumnVisibility(profile.dashboardSettings.meetingColumns);
    }
  }, [profile]);

  const handleColumnVisibilityChange = (key: keyof typeof columnVisibility, value: boolean) => {
    if (!profile || !firestore) return;

    const newVisibility = {
      ...columnVisibility,
      [key]: value,
    };
    setColumnVisibility(newVisibility);

    const userDocRef = doc(firestore, 'users', profile.uid);
    updateDocumentNonBlocking(userDocRef, {
      'dashboardSettings.meetingColumns': newVisibility,
    });
  };

  const meetingsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'meetings');
  }, [firestore]);

  const { data: allMeetings, isLoading: isMeetingsLoading } = useCollection<Meeting>(meetingsCollection);

  const canManageGlobal = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const canCreateMeeting = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'staff', 'sales', 'office-staff'].includes(profile.role);
  }, [profile]);

  const visibleMeetings = useMemo(() => {
    if (!allMeetings || !profile) return [];
    return allMeetings.filter((meeting) => isAssignedToRecord(meeting, profile));
  }, [allMeetings, profile]);

  const filteredMeetings = useMemo(() => {
    if (!visibleMeetings) return [];
    if (!searchTerm) return visibleMeetings;

    const lowercasedFilter = searchTerm.toLowerCase();

    return visibleMeetings.filter((meeting) => {
      const title = meeting.title?.toLowerCase() || '';
      const clientName = meeting.clientName?.toLowerCase() || '';
      const projectName = meeting.projectName?.toLowerCase() || '';
      const members = meeting.members?.map((m) => m.displayName?.toLowerCase() || '').join(' ') || '';

      return (
        title.includes(lowercasedFilter) ||
        clientName.includes(lowercasedFilter) ||
        projectName.includes(lowercasedFilter) ||
        members.includes(lowercasedFilter)
      );
    });
  }, [visibleMeetings, searchTerm]);

  const sortedMeetings = useMemo(() => {
    const sortableItems = [...filteredMeetings];
    sortableItems.sort((a, b) => {
      if (sortConfig.key === 'date') {
        const dateTimeA = `${a.date}T${a.time}`;
        const dateTimeB = `${b.date}T${b.time}`;
        if (dateTimeA < dateTimeB) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (dateTimeA > dateTimeB) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      }

      const aValue = a[sortConfig.key] || '';
      const bValue = b[sortConfig.key] || '';
      if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
      return 0;
    });
    return sortableItems;
  }, [filteredMeetings, sortConfig]);

  const { unattendedMeetings, attendedMeetings, postponedMeetings } = useMemo(() => {
    const unattended: Meeting[] = [];
    const attended: Meeting[] = [];
    const postponed: Meeting[] = [];

    sortedMeetings.forEach((meeting) => {
      if (meeting.status === 'attended') {
        attended.push(meeting);
      } else if (meeting.status === 'postponed') {
        postponed.push(meeting);
      } else {
        unattended.push(meeting);
      }
    });

    return { unattendedMeetings: unattended, attendedMeetings: attended, postponedMeetings: postponed };
  }, [sortedMeetings]);

  const isLoading = isMeetingsLoading || isAuthLoading;

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey) => {
    if (sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending' ? (
      <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" />
    ) : (
      <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />
    );
  };

  const handleBatchDelete = async () => {
    if (!firestore || selectedMeetingIds.length === 0 || !canManageGlobal) return;

    const batch = writeBatch(firestore);
    selectedMeetingIds.forEach((meetingId) => {
      const meetingDocRef = doc(firestore, 'meetings', meetingId);
      batch.delete(meetingDocRef);
    });

    try {
      await batch.commit();
      toast({
        title: 'Batch Delete Successful',
        description: `${selectedMeetingIds.length} meeting(s) have been deleted.`,
      });
      setSelectedMeetingIds([]);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Batch Delete Failed',
        description: error.message,
      });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAll = (meetings: Meeting[]) => (checked: boolean | 'indeterminate') => {
    const meetingIds = meetings.map((m) => m.id);
    if (checked === true) {
      setSelectedMeetingIds((prev) => [...new Set([...prev, ...meetingIds])]);
    } else {
      setSelectedMeetingIds((prev) => prev.filter((id) => !meetingIds.includes(id)));
    }
  };

  const handleSelect = (meetingId: string, checked: boolean) => {
    setSelectedMeetingIds((prev) =>
      checked ? [...prev, meetingId] : prev.filter((id) => id !== meetingId)
    );
  };

  const numSelected = selectedMeetingIds.length;

  const getStatusStyle = (status: Meeting['status']) => {
    switch (status) {
      case 'attended':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'postponed':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      default:
        return 'bg-cyan-50 text-cyan-800 border-cyan-200';
    }
  };

  const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
  const colSpan = (canManageGlobal ? 1 : 0) + 2 + visibleColumnsCount;

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-44 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const renderMeetingTable = (meetings: Meeting[]) => {
    const allSelected = meetings.length > 0 && meetings.every((m) => selectedMeetingIds.includes(m.id));
    const isIndeterminate = meetings.some((m) => selectedMeetingIds.includes(m.id)) && !allSelected;

    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              {canManageGlobal && (
                <TableHead className="w-[46px] py-2.5 pl-5 h-9">
                  <Checkbox
                    checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAll(meetings)}
                    aria-label="Select all meetings in this tab"
                  />
                </TableHead>
              )}
              <TableHead className={canManageGlobal ? 'py-2.5 h-9' : 'py-2.5 pl-5 h-9'}>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('title')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Title
                  {getSortIndicator('title')}
                </Button>
              </TableHead>
              {columnVisibility.client && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => requestSort('clientName')}
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Client
                    {getSortIndicator('clientName')}
                  </Button>
                </TableHead>
              )}
              {columnVisibility.meetingType && (
                <TableHead className="py-2.5 hidden lg:table-cell h-9">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => requestSort('meetingType')}
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Type
                    {getSortIndicator('meetingType')}
                  </Button>
                </TableHead>
              )}
              {columnVisibility.locationLink && (
                <TableHead className="py-2.5 hidden lg:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                  Location / Link
                </TableHead>
              )}
              <TableHead className="py-2.5 h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('date')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Date & Time
                  {getSortIndicator('date')}
                </Button>
              </TableHead>
              {columnVisibility.rescheduledTo && (
                <TableHead className="py-2.5 hidden xl:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                  Rescheduled To
                </TableHead>
              )}
              {columnVisibility.status && (
                <TableHead className="py-2.5 h-9">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => requestSort('status')}
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Status
                    {getSortIndicator('status')}
                  </Button>
                </TableHead>
              )}
              {columnVisibility.createdAt && (
                <TableHead className="py-2.5 pr-5 text-right h-9">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => requestSort('createdAt')}
                    className="hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Created At
                    {getSortIndicator('createdAt')}
                  </Button>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {meetings.length > 0 ? (
              meetings.map((meeting) => {
                const currentUserMeetingRole = meeting.members?.find((m) => m.uid === profile?.uid)?.role;
                const canEditMeeting =
                  canManageGlobal || currentUserMeetingRole === 'owner' || currentUserMeetingRole === 'editor';
                return (
                  <TableRow
                    key={meeting.id}
                    data-state={selectedMeetingIds.includes(meeting.id) ? 'selected' : ''}
                    onClick={() => canEditMeeting && router.push(`/meeting/${meeting.id}/edit`)}
                    className={cn(
                      'hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80 group',
                      canEditMeeting && 'cursor-pointer'
                    )}
                  >
                    {canManageGlobal && (
                      <TableCell className="py-3 pl-5" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selectedMeetingIds.includes(meeting.id)}
                          onCheckedChange={(checked) => handleSelect(meeting.id, !!checked)}
                          aria-label={`Select meeting for ${meeting.title}`}
                        />
                      </TableCell>
                    )}
                    <TableCell className={canManageGlobal ? 'py-3' : 'py-3 pl-5'}>
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                          {(meeting.title || 'M').charAt(0).toUpperCase()}
                        </div>
                        <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors">
                          {meeting.title}
                        </span>
                      </div>
                    </TableCell>
                    {columnVisibility.client && (
                      <TableCell className="py-3 hidden md:table-cell text-xs font-semibold text-gray-800">
                        {meeting.clientName ? (
                          <div className="flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                            <span>{meeting.clientName}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                    )}
                    {columnVisibility.meetingType && (
                      <TableCell className="py-3 hidden lg:table-cell">
                        <Badge
                          variant="outline"
                          className="text-[10px] font-semibold bg-emerald-50/80 text-emerald-800 border border-emerald-200/60 px-2.5 py-0.5 rounded-full"
                        >
                          {meeting.meetingType || 'Offline'}
                        </Badge>
                      </TableCell>
                    )}
                    {columnVisibility.locationLink && (
                      <TableCell className="py-3 hidden lg:table-cell">
                        {meeting.latitude && meeting.longitude ? (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${meeting.latitude},${meeting.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'h-7 w-7 text-[#52ab76] hover:bg-emerald-50')}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MapPin className="h-3.5 w-3.5" />
                          </a>
                        ) : meeting.meetingLink ? (
                          <a
                            href={meeting.meetingLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'h-7 w-7 text-[#52ab76] hover:bg-emerald-50')}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : meeting.mapLocation ? (
                          <a
                            href={meeting.mapLocation}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'h-7 w-7 text-[#52ab76] hover:bg-emerald-50')}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="py-3 text-xs font-medium text-gray-700">
                      {meeting.date ? `${format(new Date(meeting.date), 'MMM dd, yyyy')}, ${meeting.time}` : 'N/A'}
                    </TableCell>
                    {columnVisibility.rescheduledTo && (
                      <TableCell className="py-3 hidden xl:table-cell text-xs text-gray-500">
                        {meeting.status === 'postponed' && meeting.rescheduledDate
                          ? `${format(new Date(meeting.rescheduledDate), 'MMM dd, yyyy')}, ${meeting.rescheduledTime || ''}`
                          : '—'}
                      </TableCell>
                    )}
                    {columnVisibility.status && (
                      <TableCell className="py-3">
                        <Badge
                          variant="outline"
                          className={cn(
                            'capitalize text-[10px] font-semibold px-2.5 py-0.5 rounded-full',
                            getStatusStyle(meeting.status)
                          )}
                        >
                          {meeting.status}
                        </Badge>
                      </TableCell>
                    )}
                    {columnVisibility.createdAt && (
                      <TableCell className="py-3 pr-5 text-right text-xs text-gray-500 font-medium">
                        {meeting.createdAt ? format(new Date(meeting.createdAt), 'MMM dd, yyyy') : 'N/A'}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-center py-10">
                  <div className="flex flex-col items-center justify-center space-y-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                      <Video className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-gray-900">No meetings found</p>
                      <p className="text-xs text-gray-500">
                        {searchTerm
                          ? 'No meetings match your search criteria.'
                          : 'Get started by scheduling your first meeting.'}
                      </p>
                    </div>
                    {canCreateMeeting && !searchTerm && (
                      <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                        <Link href="/meeting/new">
                          <Plus className="mr-1 h-3.5 w-3.5" /> Create Meeting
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
    );
  };

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Meetings</h1>
            <Badge
              variant="outline"
              className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80"
            >
              {visibleMeetings.length} Total
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Organize, track, and manage online and offline meetings with your clients and team.
          </p>
        </div>

        {canCreateMeeting && (
          <Button
            asChild
            className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
          >
            <Link href="/meeting/new">
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Create Meeting
            </Link>
          </Button>
        )}
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Meetings</p>
              <p className="text-xl font-bold text-gray-900">{visibleMeetings.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
              <Video className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Attended</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{attendedMeetings.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-cyan-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Unattended</p>
              <p className="text-xl font-bold text-cyan-700">{unattendedMeetings.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-cyan-50 text-cyan-600">
              <Clock className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Postponed</p>
              <p className="text-xl font-bold text-indigo-700">{postponedMeetings.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <CalendarClock className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {canManageGlobal && numSelected > 0 && (
        <div className="flex items-center justify-between bg-[#edf6f0]/80 px-4 py-2.5 rounded-xl border border-emerald-200 animate-in fade-in slide-in-from-top-1">
          <span className="text-xs font-bold text-[#2e5b3e]">
            {numSelected} Meeting{numSelected > 1 ? 's' : ''} selected
          </span>
          <Button variant="destructive" size="sm" className="h-8 rounded-lg text-xs" onClick={() => setShowBatchDeleteConfirm(true)}>
            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete Selected
          </Button>
        </div>
      )}

      {/* Main Table Card */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs defaultValue="unattended" onValueChange={() => setSelectedMeetingIds([])}>
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto">
                <TabsTrigger
                  value="unattended"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Unattended
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {unattendedMeetings.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger
                  value="attended"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Attended
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {attendedMeetings.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger
                  value="postponed"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  Postponed
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {postponedMeetings.length}
                  </Badge>
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    placeholder="Search title, client, project, member..."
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
                          handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)
                        }
                      >
                        {key === 'createdAt'
                          ? 'Created At'
                          : key === 'locationLink'
                          ? 'Location/Link'
                          : key === 'meetingType'
                          ? 'Type'
                          : key.replace(/([A-Z])/g, ' $1')}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="unattended" className="m-0">
              {renderMeetingTable(unattendedMeetings)}
            </TabsContent>
            <TabsContent value="attended" className="m-0">
              {renderMeetingTable(attendedMeetings)}
            </TabsContent>
            <TabsContent value="postponed" className="m-0">
              {renderMeetingTable(postponedMeetings)}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {numSelected} selected meetings. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: 'destructive' })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
