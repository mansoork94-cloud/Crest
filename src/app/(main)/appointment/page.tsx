
'use client';

import { useState, useMemo } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, Columns, ArrowUp, ArrowDown } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Appointment } from '@/lib/types';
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
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function AppointmentPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedAppointmentIds, setSelectedAppointmentIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  type SortableKey = keyof Appointment;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'date',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    client: true,
    rescheduledTo: false,
    status: true,
    createdAt: true,
  });

  const appointmentsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'appointments');
  }, [firestore]);

  const { data: allAppointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

  const canManageGlobal = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  const canCreateAppointment = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'staff', 'sales'].includes(profile.role);
  }, [profile]);
  
  const visibleAppointments = useMemo(() => {
    if (!allAppointments || !profile) return [];
    if (canManageGlobal) {
        return allAppointments;
    }
    return allAppointments.filter(appointment => appointment.memberUids?.includes(profile.uid));
  }, [allAppointments, canManageGlobal, profile]);

  const filteredAppointments = useMemo(() => {
    if (!visibleAppointments) return [];
    if (!searchTerm) return visibleAppointments;

    const lowercasedFilter = searchTerm.toLowerCase();

    return visibleAppointments.filter(appointment => {
      const title = appointment.title?.toLowerCase() || '';
      const clientName = appointment.clientName?.toLowerCase() || '';
      const projectName = appointment.projectName?.toLowerCase() || '';
      const members = appointment.members?.map(m => m.displayName?.toLowerCase() || '').join(' ') || '';
      
      return title.includes(lowercasedFilter) ||
             clientName.includes(lowercasedFilter) ||
             projectName.includes(lowercasedFilter) ||
             members.includes(lowercasedFilter);
    });
  }, [visibleAppointments, searchTerm]);

  const sortedAppointments = useMemo(() => {
    let sortableItems = [...filteredAppointments];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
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
  }, [filteredAppointments, sortConfig]);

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

  const isLoading = isAppointmentsLoading || isAuthLoading;

  const handleBatchDelete = async () => {
    if (!firestore || selectedAppointmentIds.length === 0 || !canManageGlobal) return;

    const batch = writeBatch(firestore);
    selectedAppointmentIds.forEach(appointmentId => {
        const appointmentDocRef = doc(firestore, 'appointments', appointmentId);
        batch.delete(appointmentDocRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedAppointmentIds.length} appointment(s) have been deleted.`
        });
        setSelectedAppointmentIds([]);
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
      setSelectedAppointmentIds(sortedAppointments?.map(c => c.id) || []);
    } else {
      setSelectedAppointmentIds([]);
    }
  };

  const handleSelect = (appointmentId: string, checked: boolean) => {
    setSelectedAppointmentIds(prev =>
      checked ? [...prev, appointmentId] : prev.filter(id => id !== appointmentId)
    );
  };

  const numSelected = selectedAppointmentIds.length;
  const allSelected = sortedAppointments && sortedAppointments.length > 0 && numSelected === sortedAppointments.length;
  const isIndeterminate = numSelected > 0 && numSelected < (sortedAppointments?.length || 0);
  
  const getBadgeVariant = (status: Appointment['status']) => {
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
  const colSpan = (canManageGlobal ? 2 : 1) + visibleColumnsCount;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Appointments</h1>
        {canCreateAppointment && (
          <Button asChild>
            <Link href="/appointment/new">
              <PlusCircle />
              Create Appointment
            </Link>
          </Button>
        )}
      </div>

      {canManageGlobal && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} Appointment{numSelected > 1 ? 's' : ''} selected</span>
            <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
            </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Appointment Management</CardTitle>
          <CardDescription>Manage all appointments.</CardDescription>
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
              <div className="flex items-center justify-between py-4">
                  <div className="relative w-full max-w-sm">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                          placeholder="Search by title, client, project, or member..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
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
                            setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                          }
                        >
                          {key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                        </DropdownMenuCheckboxItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    {canManageGlobal && (
                      <TableHead className="w-[50px] px-4">
                        <Checkbox
                          checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                          onCheckedChange={handleSelectAll}
                          aria-label="Select all appointments"
                        />
                      </TableHead>
                    )}
                    <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                    {columnVisibility.client && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>}
                    <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('date')}>Date & Time {getSortIndicator('date')}</Button></TableHead>
                    {columnVisibility.rescheduledTo && <TableHead className="hidden lg:table-cell">Rescheduled To</TableHead>}
                    {columnVisibility.status && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>}
                    {columnVisibility.createdAt && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('createdAt')}>Created At {getSortIndicator('createdAt')}</Button></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedAppointments && sortedAppointments.length > 0 ? (
                    sortedAppointments.map(appointment => {
                      const currentUserApptRole = appointment.members.find(m => m.uid === profile?.uid)?.role;
                      const canEditAppointment = canManageGlobal || currentUserApptRole === 'owner' || currentUserApptRole === 'editor';
                      return (
                      <TableRow 
                        key={appointment.id} 
                        data-state={selectedAppointmentIds.includes(appointment.id) ? "selected" : ""}
                        onClick={() => canEditAppointment && router.push(`/appointment/${appointment.id}/edit`)}
                        className={canEditAppointment ? 'cursor-pointer' : ''}
                      >
                        {canManageGlobal && (
                          <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedAppointmentIds.includes(appointment.id)}
                              onCheckedChange={(checked) => handleSelect(appointment.id, !!checked)}
                              aria-label={`Select appointment for ${appointment.title}`}
                            />
                          </TableCell>
                        )}
                        <TableCell className="font-medium">{appointment.title}</TableCell>
                        {columnVisibility.client && <TableCell className="hidden md:table-cell">{appointment.clientName || 'N/A'}</TableCell>}
                        <TableCell>{appointment.date ? `${format(new Date(appointment.date), 'MMM dd, yyyy')}, ${appointment.time}` : 'N/A'}</TableCell>
                        {columnVisibility.rescheduledTo && 
                          <TableCell className="hidden lg:table-cell">
                            {appointment.status === 'postponed' && appointment.rescheduledDate
                              ? `${format(new Date(appointment.rescheduledDate), 'MMM dd, yyyy')}, ${appointment.rescheduledTime || ''}`
                              : 'N/A'
                            }
                          </TableCell>
                        }
                        {columnVisibility.status &&
                          <TableCell>
                            <Badge variant={getBadgeVariant(appointment.status)} className="capitalize">
                              {appointment.status}
                            </Badge>
                          </TableCell>
                        }
                        {columnVisibility.createdAt && (
                          <TableCell className="text-sm">
                            {appointment.createdAt ? format(new Date(appointment.createdAt), 'MMM dd, yyyy p') : 'N/A'}
                          </TableCell>
                        )}
                      </TableRow>
                    )})
                  ) : (
                    <TableRow>
                      <TableCell colSpan={colSpan} className="text-center h-24">
                        {searchTerm ? 'No results found.' : 'No appointments have been created yet.'}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {numSelected} selected appointments. This action cannot be undone.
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
