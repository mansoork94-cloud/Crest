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
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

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

  const canManage = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  const visibleAppointments = useMemo(() => {
    if (!allAppointments || !profile) return [];
    if (canManage) {
      return allAppointments;
    }
    return allAppointments.filter(appt => appt.assignedUsers?.some(user => user.uid === profile.uid));
  }, [allAppointments, profile, canManage]);

  const filteredAppointments = useMemo(() => {
    if (!visibleAppointments) return [];
    if (!searchTerm) return visibleAppointments;

    const lowercasedFilter = searchTerm.toLowerCase();

    return visibleAppointments.filter(appointment => {
      const title = appointment.title?.toLowerCase() || '';
      const clientName = appointment.clientName?.toLowerCase() || '';
      const assignedUsers = (appointment.assignedUsers || []).map(u => u.displayName?.toLowerCase() || '').join(' ');
      
      return title.includes(lowercasedFilter) ||
             clientName.includes(lowercasedFilter) ||
             assignedUsers.includes(lowercasedFilter);
    });
  }, [visibleAppointments, searchTerm]);

  const isLoading = isAppointmentsLoading || isAuthLoading;

  const handleBatchDelete = async () => {
    if (!firestore || selectedAppointmentIds.length === 0 || !canManage) return;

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

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Appointments</h1>
        {canManage && (
          <Button asChild>
            <Link href="/appointment/new">
              <PlusCircle />
              Create Appointment
            </Link>
          </Button>
        )}
      </div>

      {canManage && numSelected > 0 && (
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
            {canManage ? 'Manage all appointments.' : 'Your assigned appointments.'}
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
                          placeholder="Search by title, client, or user..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    {canManage && (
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
                    <TableHead>Date</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Assigned To</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAppointments && filteredAppointments.length > 0 ? (
                    filteredAppointments.map(appointment => (
                      <TableRow 
                        key={appointment.id} 
                        data-state={selectedAppointmentIds.includes(appointment.id) ? "selected" : ""}
                        onClick={() => router.push(`/appointment/${appointment.id}/edit`)}
                        className="cursor-pointer"
                      >
                        {canManage && (
                          <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedAppointmentIds.includes(appointment.id)}
                              onCheckedChange={(checked) => handleSelect(appointment.id, !!checked)}
                              aria-label={`Select appointment for ${appointment.title}`}
                            />
                          </TableCell>
                        )}
                        <TableCell className="font-medium">{appointment.title}</TableCell>
                        <TableCell>{appointment.clientName}</TableCell>
                        <TableCell>{appointment.date ? format(new Date(appointment.date), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                        <TableCell>{appointment.time || 'N/A'}</TableCell>
                         <TableCell>
                          <Badge variant={appointment.status === 'attended' ? 'default' : 'secondary'} className="capitalize">
                            {appointment.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                            {appointment.assignedUsers && appointment.assignedUsers.length > 0 ? (
                                <div className="flex items-center -space-x-2">
                                    <TooltipProvider>
                                        {appointment.assignedUsers.slice(0, 3).map(user => (
                                            <Tooltip key={user.uid}>
                                                <TooltipTrigger>
                                                    <Avatar className="h-8 w-8 border-2 border-background">
                                                        <AvatarFallback>
                                                            {user.displayName?.charAt(0) || '?'}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p>{user.displayName}</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        ))}
                                        {appointment.assignedUsers.length > 3 && (
                                            <Tooltip>
                                                <TooltipTrigger>
                                                    <Avatar className="h-8 w-8 border-2 border-background">
                                                        <AvatarFallback>+{appointment.assignedUsers.length - 3}</AvatarFallback>
                                                    </Avatar>
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p>{appointment.assignedUsers.slice(3).map(m => m.displayName).join(', ')}</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        )}
                                    </TooltipProvider>
                                </div>
                            ) : (
                                'N/A'
                            )}
                        </TableCell>
                        <TableCell>{appointment.notes || 'N/A'}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={canManage ? 8 : 7} className="text-center h-24">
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
