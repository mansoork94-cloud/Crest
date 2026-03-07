'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, Columns, ExternalLink, MapPin, ArrowUp, ArrowDown, Video, CheckCircle2, Clock } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Meeting } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { useRouter } from "next/navigation";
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
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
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
    return ['admin', 'manager', 'staff', 'sales'].includes(profile.role);
  }, [profile]);
  
  const visibleMeetings = useMemo(() => {
    if (!allMeetings || !profile) return [];
    if (canManageGlobal) {
        return allMeetings;
    }
    return allMeetings.filter(meeting => meeting.memberUids?.includes(profile.uid));
  }, [allMeetings, canManageGlobal, profile]);

  const filteredMeetings = useMemo(() => {
    if (!visibleMeetings) return [];
    if (!searchTerm) return visibleMeetings;

    const lowercasedFilter = searchTerm.toLowerCase();

    return visibleMeetings.filter(meeting => {
      const title = meeting.title?.toLowerCase() || '';
      const clientName = meeting.clientName?.toLowerCase() || '';
      const projectName = meeting.projectName?.toLowerCase() || '';
      const members = meeting.members?.map(m => m.displayName?.toLowerCase() || '').join(' ') || '';
      
      return title.includes(lowercasedFilter) ||
             clientName.includes(lowercasedFilter) ||
             projectName.includes(lowercasedFilter) ||
             members.includes(lowercasedFilter);
    });
  }, [visibleMeetings, searchTerm]);

  const sortedMeetings = useMemo(() => {
    let sortableItems = [...filteredMeetings];
    if (sortConfig !== null) {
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
  }, [filteredMeetings, sortConfig]);

  const { unattendedMeetings, attendedMeetings, postponedMeetings } = useMemo(() => {
    const unattended: Meeting[] = [];
    const attended: Meeting[] = [];
    const postponed: Meeting[] = [];

    sortedMeetings.forEach(meeting => {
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
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey, currentConfig: any) => {
    if (!currentConfig || currentConfig.key !== key) {
      return null;
    }
    return currentConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
  };

  const handleBatchDelete = async () => {
    if (!firestore || selectedMeetingIds.length === 0 || !canManageGlobal) return;

    const batch = writeBatch(firestore);
    selectedMeetingIds.forEach(meetingId => {
        const meetingDocRef = doc(firestore, 'meetings', meetingId);
        batch.delete(meetingDocRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedMeetingIds.length} meeting(s) have been deleted.`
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
    const meetingIds = meetings.map(m => m.id);
    if (checked === true) {
      setSelectedMeetingIds(prev => [...new Set([...prev, ...meetingIds])]);
    } else {
      setSelectedMeetingIds(prev => prev.filter(id => !meetingIds.includes(id)));
    }
  };

  const handleSelect = (meetingId: string, checked: boolean) => {
    setSelectedMeetingIds(prev =>
      checked ? [...prev, meetingId] : prev.filter(id => id !== meetingId)
    );
  };

  const numSelected = selectedMeetingIds.length;
  
  const getBadgeVariant = (status: Meeting['status']) => {
    switch (status) {
      case 'attended':
        return 'default';
      case 'unattended':
        return 'secondary';
      case 'postponed':
        return 'outline';
      default:
        return 'secondary';
    }
  };

  const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
  const colSpan = (canManageGlobal ? 1 : 0) + 2 + visibleColumnsCount;

  const renderMeetingTable = (meetings: Meeting[]) => {
    const allSelected = meetings.length > 0 && meetings.every(m => selectedMeetingIds.includes(m.id));
    const isIndeterminate = meetings.some(m => selectedMeetingIds.includes(m.id)) && !allSelected;

    return (
      <Table>
        <TableHeader>
          <TableRow>
            {canManageGlobal && (
              <TableHead className="w-[50px] px-4">
                <Checkbox
                  checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                  onCheckedChange={handleSelectAll(meetings)}
                  aria-label="Select all meetings in this tab"
                />
              </TableHead>
            )}
            <TableHead>
              <Button variant="ghost" onClick={() => requestSort('title')} className="hover:bg-transparent -ml-4">
                Title {getSortIndicator('title', sortConfig)}
              </Button>
            </TableHead>
            {columnVisibility.client && (
              <TableHead className="hidden md:table-cell">
                <Button variant="ghost" onClick={() => requestSort('clientName')} className="hover:bg-transparent -ml-4">
                  Client {getSortIndicator('clientName', sortConfig)}
                </Button>
              </TableHead>
            )}
            {columnVisibility.meetingType && (
              <TableHead className="hidden lg:table-cell">
                <Button variant="ghost" onClick={() => requestSort('meetingType')} className="hover:bg-transparent -ml-4">
                  Type {getSortIndicator('meetingType', sortConfig)}
                </Button>
              </TableHead>
            )}
            {columnVisibility.locationLink && <TableHead className="hidden lg:table-cell">Location/Link</TableHead>}
            <TableHead>
              <Button variant="ghost" onClick={() => requestSort('date')} className="hover:bg-transparent -ml-4">
                Date & Time {getSortIndicator('date', sortConfig)}
              </Button>
            </TableHead>
            {columnVisibility.rescheduledTo && <TableHead className="hidden xl:table-cell">Rescheduled To</TableHead>}
            {columnVisibility.status && (
              <TableHead>
                <Button variant="ghost" onClick={() => requestSort('status')} className="hover:bg-transparent -ml-4">
                  Status {getSortIndicator('status', sortConfig)}
                </Button>
              </TableHead>
            )}
            {columnVisibility.createdAt && (
              <TableHead>
                <Button variant="ghost" onClick={() => requestSort('createdAt')} className="hover:bg-transparent -ml-4">
                  Created At {getSortIndicator('createdAt', sortConfig)}
                </Button>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {meetings && meetings.length > 0 ? (
            meetings.map(meeting => {
              const currentUserMeetingRole = meeting.members.find(m => m.uid === profile?.uid)?.role;
              const canEditMeeting = canManageGlobal || currentUserMeetingRole === 'owner' || currentUserMeetingRole === 'editor';
              return (
              <TableRow 
                key={meeting.id} 
                data-state={selectedMeetingIds.includes(meeting.id) ? "selected" : ""}
                onClick={() => canEditMeeting && router.push(`/meeting/${meeting.id}/edit`)}
                className={canEditMeeting ? 'cursor-pointer' : ''}
              >
                {canManageGlobal && (
                  <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selectedMeetingIds.includes(meeting.id)}
                      onCheckedChange={(checked) => handleSelect(meeting.id, !!checked)}
                      aria-label={`Select meeting for ${meeting.title}`}
                    />
                  </TableCell>
                )}
                <TableCell className="font-medium">{meeting.title}</TableCell>
                {columnVisibility.client && <TableCell className="hidden md:table-cell">{meeting.clientName || 'N/A'}</TableCell>}
                {columnVisibility.meetingType && <TableCell className="hidden lg:table-cell">{meeting.meetingType || 'Offline'}</TableCell>}
                {columnVisibility.locationLink && (
                    <TableCell className="hidden lg:table-cell">
                        {meeting.latitude && meeting.longitude ? (
                             <a href={`https://www.google.com/maps/search/?api=1&query=${meeting.latitude},${meeting.longitude}`} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "ghost", size: "icon" })} onClick={(e) => e.stopPropagation()}>
                                <MapPin className="h-4 w-4" />
                            </a>
                        ) : meeting.meetingLink ? (
                        <a href={meeting.meetingLink} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "ghost", size: "icon" })} onClick={(e) => e.stopPropagation()}>
                            <ExternalLink className="h-4 w-4" />
                        </a>
                        ) : meeting.mapLocation ? (
                             <a href={meeting.mapLocation} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "ghost", size: "icon" })} onClick={(e) => e.stopPropagation()}>
                                <ExternalLink className="h-4 w-4" />
                            </a>
                        ) : (
                        'N/A'
                        )}
                    </TableCell>
                )}
                <TableCell>{meeting.date ? `${format(new Date(meeting.date), 'MMM dd, yyyy')}, ${meeting.time}` : 'N/A'}</TableCell>
                {columnVisibility.rescheduledTo && 
                  <TableCell className="hidden xl:table-cell">
                    {meeting.status === 'postponed' && meeting.rescheduledDate
                      ? `${format(new Date(meeting.rescheduledDate), 'MMM dd, yyyy')}, ${meeting.rescheduledTime || ''}`
                      : 'N/A'
                    }
                  </TableCell>
                }
                {columnVisibility.status &&
                  <TableCell>
                    <Badge variant={getBadgeVariant(meeting.status)} className="capitalize">
                      {meeting.status}
                    </Badge>
                  </TableCell>
                }
                {columnVisibility.createdAt && (
                  <TableCell className="text-sm">
                    {meeting.createdAt ? format(new Date(meeting.createdAt), 'MMM dd, yyyy p') : 'N/A'}
                  </TableCell>
                )}
              </TableRow>
            )})
          ) : (
            <TableRow>
              <TableCell colSpan={colSpan} className="text-center h-24">
                {searchTerm ? 'No results found.' : 'No meetings in this category.'}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    );
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Meetings</h1>
        {canCreateMeeting && (
          <Button asChild>
            <Link href="/meeting/new">
              <PlusCircle />
              Create Meeting
            </Link>
          </Button>
        )}
      </div>

      {canManageGlobal && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} Meeting{numSelected > 1 ? 's' : ''} selected</span>
            <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
            </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Meeting Management</CardTitle>
          <CardDescription>
            Manage all meetings organized by your team.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <>
              <div className="flex items-center py-4">
                  <div className="relative w-full max-w-sm">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                          placeholder="Search by title, client, project, or member..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
              </div>
              
              <Tabs defaultValue="unattended">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
                    <TabsList className="grid w-full grid-cols-3 max-w-[600px] bg-muted p-1">
                        <TabsTrigger value="unattended" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Clock className="h-4 w-4"/>Unattended <Badge variant="secondary" className="ml-1 h-5 px-1 bg-background/20 text-inherit border-none">{unattendedMeetings.length}</Badge></TabsTrigger>
                        <TabsTrigger value="attended" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><CheckCircle2 className="h-4 w-4"/>Attended <Badge variant="secondary" className="ml-1 h-5 px-1 bg-background/20 text-inherit border-none">{attendedMeetings.length}</Badge></TabsTrigger>
                        <TabsTrigger value="postponed" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Video className="h-4 w-4"/>Postponed <Badge variant="secondary" className="ml-1 h-5 px-1 bg-background/20 text-inherit border-none">{postponedMeetings.length}</Badge></TabsTrigger>
                    </TabsList>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline">
                                <Columns className="mr-2 h-4 w-4" /> Columns
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {Object.keys(columnVisibility).map((key) => {
                                if (key === 'members' && !canManageGlobal) return null;
                                return (
                                    <DropdownMenuCheckboxItem
                                        key={key}
                                        className="capitalize"
                                        checked={columnVisibility[key as keyof typeof columnVisibility]}
                                        onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                                    >
                                        {key === 'createdAt' ? 'Created At' : key === 'locationLink' ? 'Location/Link' : key === 'meetingType' ? 'Type' : key.replace(/([A-Z])/g, ' $1')}
                                    </DropdownMenuCheckboxItem>
                                );
                            })}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
                <TabsContent value="unattended" className="mt-4">
                  <div className="rounded-md border overflow-hidden">
                    {renderMeetingTable(unattendedMeetings)}
                  </div>
                </TabsContent>
                <TabsContent value="attended" className="mt-4">
                  <div className="rounded-md border overflow-hidden">
                    {renderMeetingTable(attendedMeetings)}
                  </div>
                </TabsContent>
                <TabsContent value="postponed" className="mt-4">
                  <div className="rounded-md border overflow-hidden">
                    {renderMeetingTable(postponedMeetings)}
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </CardContent>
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
            <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: "destructive" })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
