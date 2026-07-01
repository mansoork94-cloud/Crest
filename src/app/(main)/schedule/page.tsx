
'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import type { Schedule } from '@/lib/types';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { PlusCircle, Trash2, Printer, Columns, ArrowUp, ArrowDown, Search, CalendarDays, Moon } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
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

export default function SchedulePage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const { profile } = useAuth();
    const [selectedScheduleIds, setSelectedScheduleIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');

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
            s.date.toLowerCase().includes(lower) || 
            s.createdBy.displayName.toLowerCase().includes(lower)
        );
    }, [schedules, searchTerm]);

    const sortedSchedules = useMemo(() => {
        let sortableItems = [...filteredSchedules];
        if (sortConfig !== null) {
          sortableItems.sort((a, b) => {
            let aValue, bValue;
            if (sortConfig.key === 'createdBy') {
              aValue = a.createdBy.displayName;
              bValue = b.createdBy.displayName;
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
      if (!sortConfig || sortConfig.key !== key) {
          return null;
      }
      return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
    }

    const handleBatchDelete = async () => {
        if (!firestore || selectedScheduleIds.length === 0 || !profile) return;

        const batch = writeBatch(firestore);

        const schedulesToDelete = sortedSchedules.filter(s => selectedScheduleIds.includes(s.id));
        const authorizedDeletes: string[] = [];
        
        schedulesToDelete.forEach(schedule => {
            const canDelete = profile.role === 'admin' || profile.role === 'manager' || schedule.createdBy.uid === profile.uid;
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

        authorizedDeletes.forEach(scheduleId => {
            const scheduleDocRef = doc(firestore, 'schedules', scheduleId);
            batch.delete(scheduleDocRef);
        });

        try {
            await batch.commit();
            toast({
                title: 'Batch Delete Successful',
                description: `${authorizedDeletes.length} schedule(s) have been deleted.`
            });
            setSelectedScheduleIds(ids => ids.filter(id => !authorizedDeletes.includes(id)));
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Batch Delete Failed',
                description: error.message,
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

    if (isLoading) {
        return (
            <div>
                 <div className="flex justify-between items-center mb-6">
                    <h1 className="text-3xl font-headline font-bold">Schedule</h1>
                    <Skeleton className="h-10 w-44" />
                </div>
                <Card>
                    <CardHeader>
                        <Skeleton className="h-7 w-48" />
                        <Skeleton className="h-4 w-64 mt-2" />
                    </CardHeader>
                    <CardContent className="space-y-4 pt-6">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <h1 className="text-3xl font-headline font-bold">Schedule</h1>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    {canEditSchedules && (
                        <>
                            <Button asChild variant="outline" size="sm">
                                <Link href="/attendance/manage-leaves">
                                    <CalendarDays className="mr-2 h-4 w-4" />
                                    Manage Leaves
                                </Link>
                            </Button>
                            <Button asChild variant="outline" size="sm">
                                <Link href="/attendance">
                                    <Moon className="mr-2 h-4 w-4" />
                                    Off-Day Cancellation
                                </Link>
                            </Button>
                            <Button asChild size="sm">
                                <Link href="/schedule/new">
                                    <PlusCircle className="mr-2 h-4 w-4" />
                                    Add Schedule Entry
                                </Link>
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {canEditSchedules && numSelected > 0 && (
                <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
                    <span className="text-sm font-medium pl-2">{numSelected} schedule{numSelected > 1 ? 's' : ''} selected</span>
                    <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete Selected
                    </Button>
                </div>
            )}

            <Card>
                <CardHeader>
                  <div className="flex justify-between items-center">
                    <div>
                      <CardTitle>Saved Schedules</CardTitle>
                      <CardDescription>A list of all saved daily schedules.</CardDescription>
                    </div>
                     <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline">
                            <Columns className="mr-2 h-4 w-4" /> Columns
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
                                handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)
                              }
                            >
                              {key.replace(/([A-Z])/g, ' $1')}
                            </DropdownMenuCheckboxItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                  </div>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center py-4">
                        <div className="relative w-full max-w-sm">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by date or creator..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-8"
                            />
                        </div>
                    </div>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                {canEditSchedules && (
                                    <TableHead className="w-[50px] px-4">
                                        <Checkbox
                                            checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                                            onCheckedChange={handleSelectAll}
                                            aria-label="Select all schedules"
                                        />
                                    </TableHead>
                                )}
                                <TableHead><Button variant="ghost" onClick={() => requestSort('date')}>Date {getSortIndicator('date')}</Button></TableHead>
                                <TableHead><Button variant="ghost" onClick={() => requestSort('createdBy')}>Created By {getSortIndicator('createdBy')}</Button></TableHead>
                                {columnVisibility.createdAt && <TableHead className="hidden md:table-cell"><Button variant="ghost" onClick={() => requestSort('createdAt')}>Created At {getSortIndicator('createdAt')}</Button></TableHead>}
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortedSchedules.length > 0 ? (
                                sortedSchedules.map(schedule => (
                                    <TableRow 
                                        key={schedule.id}
                                        data-state={canEditSchedules && selectedScheduleIds.includes(schedule.id) ? "selected" : ""}
                                        onClick={() => canEditSchedules && router.push(`/schedule/new?date=${schedule.date}`)}
                                        className={canEditSchedules ? "cursor-pointer" : ""}
                                    >
                                        {canEditSchedules && (
                                            <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                                                <Checkbox
                                                    checked={selectedScheduleIds.includes(schedule.id)}
                                                    onCheckedChange={(checked) => handleSelect(schedule.id, !!checked)}
                                                    aria-label={`Select schedule for ${formatSafeDate(schedule.date, 'PPP')}`}
                                                />
                                            </TableCell>
                                        )}
                                        <TableCell>
                                            <span className="font-medium">{formatSafeDate(schedule.date, 'PPP')}</span>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Avatar className="h-8 w-8">
                                                    <AvatarFallback>
                                                        {schedule.createdBy.displayName?.charAt(0) || '?'}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <span>{schedule.createdBy.displayName}</span>
                                            </div>
                                        </TableCell>
                                        {columnVisibility.createdAt && <TableCell className="hidden md:table-cell">{formatSafeDate(schedule.createdAt, 'PP p')}</TableCell>}
                                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                                            <Button variant="ghost" size="icon" asChild>
                                                <Link href={`/schedule/report?date=${schedule.date}`}>
                                                    <Printer className="h-4 w-4" />
                                                    <span className="sr-only">Generate Report</span>
                                                </Link>
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={colSpan} className="text-center text-muted-foreground h-24">
                                        {searchTerm ? 'No results found.' : 'No schedules have been saved yet.'}
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

             <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the {numSelected} selected schedules. This action cannot be undone.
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
