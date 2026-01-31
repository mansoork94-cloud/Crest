
'use client';

import { useState, useMemo } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search } from "lucide-react";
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

export default function AppointmentPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedAppointmentIds, setSelectedAppointmentIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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
    return ['admin', 'manager', 'staff', 'user'].includes(profile.role);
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
      setSelectedAppointmentIds(filteredAppointments?.map(c => c.id) || []);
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
  const allSelected = filteredAppointments && filteredAppointments.length > 0 && numSelected === filteredAppointments.length;
  const isIndeterminate = numSelected > 0 && numSelected < (filteredAppointments?.length || 0);
  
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
          <CardDescription>
            Manage all appointments.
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
                    <TableHead>Title</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Project</TableHead>
                    {canManageGlobal && <TableHead>Members</TableHead>}
                    <TableHead>Date & Time</TableHead>
                    <TableHead>Rescheduled To</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAppointments && filteredAppointments.length > 0 ? (
                    filteredAppointments.map(appointment => {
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
                        <TableCell>{appointment.clientName || 'N/A'}</TableCell>
                        <TableCell>{appointment.projectName || 'N/A'}</TableCell>
                        {canManageGlobal && (
                          <TableCell>
                            <div className="flex items-center -space-x-2">
                              {(appointment.members || []).slice(0, 3).map(member => (
                                <Avatar key={member.uid} className="h-8 w-8 border-2 border-background">
                                  <AvatarFallback>{member.displayName?.charAt(0) || '?'}</AvatarFallback>
                                </Avatar>
                              ))}
                              {appointment.members && appointment.members.length > 3 && (
                                 <Avatar className="h-8 w-8 border-2 border-background">
                                  <AvatarFallback>+{appointment.members.length - 3}</AvatarFallback>
                                </Avatar>
                              )}
                            </div>
                          </TableCell>
                        )}
                        <TableCell>{appointment.date ? `${format(new Date(appointment.date), 'MMM dd, yyyy')}, ${appointment.time}` : 'N/A'}</TableCell>
                        <TableCell>
                          {appointment.status === 'postponed' && appointment.rescheduledDate
                            ? `${format(new Date(appointment.rescheduledDate), 'MMM dd, yyyy')}, ${appointment.rescheduledTime || ''}`
                            : 'N/A'
                          }
                        </TableCell>
                         <TableCell>
                          <Badge variant={getBadgeVariant(appointment.status)} className="capitalize">
                            {appointment.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{appointment.notes || 'N/A'}</TableCell>
                      </TableRow>
                    )})
                  ) : (
                    <TableRow>
                      <TableCell colSpan={canManageGlobal ? 9 : 7} className="text-center h-24">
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
