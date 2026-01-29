'use client';

import { useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase, useAuth, addDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { AMC, Appointment, SiteVisit, Schedule, UserProfile, WorkLogUser, Ticket, Client } from '@/lib/types';
import { ArrowLeft, Wrench, CalendarPlus, MapPin, LifeBuoy } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function CreateSchedulePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const initialDate = searchParams.get('date');
  const [date, setDate] = useState(initialDate || new Date().toISOString().split('T')[0]);
  const firestore = useFirestore();
  const { profile } = useAuth();

  const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
  const { data: existingSchedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);
  
  const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
  const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

  const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
  const { data: siteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

  const ticketsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'tickets') : null), [firestore]);
  const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const isEditing = useMemo(() => {
    if (!date || !existingSchedules) return false;
    return existingSchedules.some(s => s.date === date);
  }, [date, existingSchedules]);

  const userOptions: OptionType[] = useMemo(() => {
    if (!allUsers) return [];
    return allUsers
        .filter(user => user.status === 'active')
        .map(user => ({
            value: user.uid,
            label: user.displayName || user.email || '',
        }));
  }, [allUsers]);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => user.role === 'staff' || user.role === 'admin' || user.role === 'manager');
  }, [allUsers]);

  const staffUserOptions: OptionType[] = useMemo(() => {
    return staffUsers.map(user => ({
            value: user.uid,
            label: user.displayName || user.email || '',
        }));
  }, [staffUsers]);

  const scheduledVisitsForDate = useMemo(() => {
    if (!amcs || !date) return [];
    
    const allVisits = amcs.flatMap(amc => 
        (amc.ppmVisits || []).map(visit => ({
            ...visit,
            amcId: amc.id,
            clientName: amc.clientName
        }))
    );

    return allVisits.filter(visit => visit.scheduledDate === date);
  }, [amcs, date]);

  const scheduledAppointmentsForDate = useMemo(() => {
    if (!appointments || !date) return [];
    return appointments.filter(appointment => appointment.date === date);
  }, [appointments, date]);

  const scheduledSiteVisitsForDate = useMemo(() => {
    if (!siteVisits || !date) return [];
    return siteVisits.filter(visit => visit.date === date);
  }, [siteVisits, date]);

  const scheduledTicketsForDate = useMemo(() => {
    if (!tickets || !date) return [];
    return tickets.filter(ticket => ticket.scheduledDate === date);
  }, [tickets, date]);

  const handlePpmVisitDateChange = (amcId: string, visitId: string, newDate: string) => {
    if (!firestore || !amcs) return;
    const amc = amcs.find(a => a.id === amcId);
    if (!amc) return;

    const updatedVisits = amc.ppmVisits?.map(v => 
        v.id === visitId ? { ...v, scheduledDate: newDate } : v
    );

    if (updatedVisits) {
        const amcRef = doc(firestore, 'amcs', amcId);
        updateDocumentNonBlocking(amcRef, { ppmVisits: updatedVisits });
        toast({
            title: "PPM Visit Rescheduled",
            description: `The visit has been moved to ${newDate}.`,
        });
    }
  };
  
  const handlePpmVisitMembersChange = (amcId: string, visitId: string, newMemberIds: string[]) => {
    if (!firestore || !amcs || !allUsers) return;
    const amc = amcs.find(a => a.id === amcId);
    if (!amc) return;

    const newMembers: WorkLogUser[] = newMemberIds.map(uid => {
      const user = allUsers.find(u => u.uid === uid);
      return {
        uid,
        displayName: user?.displayName || user?.email || '',
      }
    });

    const updatedVisits = amc.ppmVisits?.map(v => 
        v.id === visitId ? { ...v, members: newMembers } : v
    );

    if (updatedVisits) {
        const amcRef = doc(firestore, 'amcs', amcId);
        updateDocumentNonBlocking(amcRef, { ppmVisits: updatedVisits });
        toast({
            title: "PPM Visit Members Updated",
        });
    }
  };

  const handleAppointmentDateChange = (appointmentId: string, newDate: string) => {
    if (!firestore) return;
    const appointmentRef = doc(firestore, 'appointments', appointmentId);
    updateDocumentNonBlocking(appointmentRef, { date: newDate });
    toast({
        title: "Appointment Rescheduled",
        description: `The appointment has been moved to ${newDate}.`,
    });
  };

  const handleAppointmentMembersChange = (appointmentId: string, newMemberIds: string[]) => {
    if (!firestore || !allUsers || !appointments) return;
    
    const appointment = appointments.find(a => a.id === appointmentId);
    if (!appointment) return;
    
    const appointmentRef = doc(firestore, 'appointments', appointmentId);
    
    const newMembers = newMemberIds.map(uid => {
      const user = allUsers.find(u => u.uid === uid);
      const existingMember = appointment.members.find(m => m.uid === uid);
      return {
        uid,
        displayName: user?.displayName || user?.email || '',
        role: existingMember?.role || 'viewer'
      }
    });

    updateDocumentNonBlocking(appointmentRef, { members: newMembers, memberUids: newMemberIds });
    toast({
        title: "Appointment Members Updated",
    });
  };

  const handleSiteVisitDateChange = (visitId: string, newDate: string) => {
      if (!firestore) return;
      const siteVisitRef = doc(firestore, 'site-visits', visitId);
      updateDocumentNonBlocking(siteVisitRef, { date: newDate });
      toast({
          title: "Site Visit Rescheduled",
          description: `The site visit has been moved to ${newDate}.`,
      });
  };

  const handleSiteVisitMembersChange = (visitId: string, newMemberIds: string[]) => {
      if (!firestore || !allUsers || !siteVisits) return;

      const siteVisit = siteVisits.find(sv => sv.id === visitId);
      if (!siteVisit) return;
      
      const siteVisitRef = doc(firestore, 'site-visits', visitId);

      const newMembers = newMemberIds.map(uid => {
        const user = allUsers.find(u => u.uid === uid);
        const existingMember = siteVisit.members.find(m => m.uid === uid);
        return {
          uid,
          displayName: user?.displayName || user?.email || '',
          role: existingMember?.role || 'viewer'
        }
      });

      updateDocumentNonBlocking(siteVisitRef, { members: newMembers, memberUids: newMemberIds });
      toast({
          title: "Site Visit Members Updated",
      });
  };

  const handleTicketDateChange = (ticketId: string, newDate: string) => {
    if (!firestore) return;
    const ticketRef = doc(firestore, 'tickets', ticketId);
    updateDocumentNonBlocking(ticketRef, { scheduledDate: newDate, updatedAt: new Date().toISOString() });
    toast({
        title: "Ticket Rescheduled",
        description: `The ticket has been moved to ${newDate}.`,
    });
  };

  const handleTicketAssignmentChange = (ticketId: string, newAssigneeId: string) => {
      if (!firestore || !staffUsers) return;
      const ticketRef = doc(firestore, 'tickets', ticketId);
      const assignedUser = staffUsers.find(u => u.uid === newAssigneeId);

      const updateData = {
          assignedToUid: newAssigneeId,
          assignedToName: assignedUser?.displayName || assignedUser?.email || '',
          updatedAt: new Date().toISOString(),
      };

      updateDocumentNonBlocking(ticketRef, updateData);
      toast({
          title: "Ticket Reassigned",
      });
  };


  const handleSaveOrUpdate = () => {
    if (!date) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a date.' });
      return;
    }
    if (!firestore || !profile) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not save schedule. User not found.' });
      return;
    }

    if (isEditing) {
      toast({
        title: 'Schedule Updated',
        description: `Changes for ${date} have been saved.`,
      });
      router.push('/schedule');
    } else {
      const schedulesRef = collection(firestore, 'schedules');
      const newScheduleData = {
        date,
        createdAt: new Date().toISOString(),
        createdBy: {
            uid: profile.uid,
            displayName: profile.displayName || profile.email,
        }
      };

      addDocumentNonBlocking(schedulesRef, newScheduleData);

      toast({
        title: 'Schedule Entry Saved',
        description: `The schedule entry for ${date} has been saved.`,
      });
      router.push('/schedule');
    }
  };
  
  const isLoading = isSchedulesLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading || isUsersLoading || isTicketsLoading || isClientsLoading;

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/schedule">
          <ArrowLeft />
          Back to Schedule
        </Link>
      </Button>
      <Card>
        <CardHeader>
          <CardTitle>{isEditing ? 'Edit Schedule Entry' : 'Create Schedule Entry'}</CardTitle>
          <CardDescription>
            {isEditing ? `Viewing schedule for ${date}. Any event changes are saved automatically.` : 'Select a date to see scheduled events and save the daily schedule.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
            <div className="grid gap-2 max-w-sm">
                <Label htmlFor="date">Date</Label>
                <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            
            <div className="space-y-6">
                <div className="space-y-2">
                    <h3 className="font-semibold flex items-center gap-2"><Wrench className="h-4 w-4 text-muted-foreground"/> PPM Visits</h3>
                    <div className="border rounded-lg">
                        {scheduledVisitsForDate.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Client</TableHead>
                                        <TableHead>Members</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead className="text-right">Action</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {scheduledVisitsForDate.map(visit => (
                                        <TableRow key={visit.id}>
                                            <TableCell className="font-medium">
                                                <Link href={`/amc/${visit.amcId}`} className="hover:underline">{visit.clientName}</Link>
                                            </TableCell>
                                            <TableCell>
                                                <MultiSelect
                                                    options={staffUserOptions}
                                                    selected={visit.members?.map(m => m.uid) || []}
                                                    onChange={(newMemberIds) => handlePpmVisitMembersChange(visit.amcId, visit.id, newMemberIds)}
                                                    placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                                    className="w-full"
                                                    disabled={isUsersLoading}
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={visit.status === 'Completed' ? 'default' : 'secondary'} className="capitalize">{visit.status}</Badge>
                                            </TableCell>
                                            <TableCell>
                                                <Input 
                                                    type="date" 
                                                    value={visit.scheduledDate} 
                                                    onChange={(e) => handlePpmVisitDateChange(visit.amcId, visit.id, e.target.value)}
                                                    className="w-fit"
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button size="sm" asChild variant="ghost">
                                                    <Link href={`/amc/${visit.amcId}`}>View AMC</Link>
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        ) : (
                            <p className="text-muted-foreground text-center py-8">No PPM visits scheduled for this date.</p>
                        )}
                    </div>
                </div>

                 <div className="space-y-2">
                    <h3 className="font-semibold flex items-center gap-2"><CalendarPlus className="h-4 w-4 text-muted-foreground"/> Appointments</h3>
                    <div className="border rounded-lg">
                        {scheduledAppointmentsForDate.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Client</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Members</TableHead>
                                        <TableHead>Time</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead className="text-right">Action</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {scheduledAppointmentsForDate.map(appointment => (
                                    <TableRow key={appointment.id}>
                                        <TableCell>{appointment.clientName || 'N/A'}</TableCell>
                                        <TableCell className="font-medium">
                                            <Link href={`/appointment/${appointment.id}/edit`} className="hover:underline">{appointment.title}</Link>
                                        </TableCell>
                                        <TableCell>
                                            <MultiSelect
                                                options={userOptions}
                                                selected={appointment.members?.map(m => m.uid) || []}
                                                onChange={(newMemberIds) => handleAppointmentMembersChange(appointment.id, newMemberIds)}
                                                placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                                className="w-full"
                                                disabled={isUsersLoading}
                                            />
                                        </TableCell>
                                        <TableCell>{appointment.time}</TableCell>
                                        <TableCell>
                                            <Input
                                                type="date"
                                                value={appointment.date}
                                                onChange={(e) => handleAppointmentDateChange(appointment.id, e.target.value)}
                                                className="w-fit"
                                                onClick={(e) => e.stopPropagation()}
                                            />
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button size="sm" asChild variant="ghost">
                                                <Link href={`/appointment/${appointment.id}/edit`}>View</Link>
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        ) : (
                            <p className="text-muted-foreground text-center py-8">No appointments scheduled for this date.</p>
                        )}
                    </div>
                </div>

                <div className="space-y-2">
                    <h3 className="font-semibold flex items-center gap-2"><MapPin className="h-4 w-4 text-muted-foreground"/> Site Visits</h3>
                     <div className="border rounded-lg">
                         {scheduledSiteVisitsForDate.length > 0 ? (
                             <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Client</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Members</TableHead>
                                        <TableHead>Time</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead className="text-right">Action</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {scheduledSiteVisitsForDate.map(visit => (
                                    <TableRow key={visit.id}>
                                        <TableCell>{visit.clientName || 'N/A'}</TableCell>
                                        <TableCell className="font-medium">
                                            <Link href={`/site-visit/${visit.id}/edit`} className="hover:underline">{visit.title}</Link>
                                        </TableCell>
                                        <TableCell>
                                            <MultiSelect
                                                options={userOptions}
                                                selected={visit.members?.map(m => m.uid) || []}
                                                onChange={(newMemberIds) => handleSiteVisitMembersChange(visit.id, newMemberIds)}
                                                placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                                className="w-full"
                                                disabled={isUsersLoading}
                                            />
                                        </TableCell>
                                        <TableCell>{visit.time}</TableCell>
                                        <TableCell>
                                            <Input
                                                type="date"
                                                value={visit.date}
                                                onChange={(e) => handleSiteVisitDateChange(visit.id, e.target.value)}
                                                className="w-fit"
                                                onClick={(e) => e.stopPropagation()}
                                            />
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button size="sm" asChild variant="ghost">
                                                <Link href={`/site-visit/${visit.id}/edit`}>View</Link>
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        ) : (
                             <p className="text-muted-foreground text-center py-8">No site visits scheduled for this date.</p>
                        )}
                    </div>
                </div>

                <div className="space-y-2">
                    <h3 className="font-semibold flex items-center gap-2"><LifeBuoy className="h-4 w-4 text-muted-foreground"/> Tickets</h3>
                    <div className="border rounded-lg">
                        {scheduledTicketsForDate.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Client Name</TableHead>
                                        <TableHead>User Name</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Assigned To</TableHead>
                                        <TableHead>Priority</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead className="text-right">Action</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {scheduledTicketsForDate.map(ticket => (
                                    <TableRow key={ticket.id}>
                                        <TableCell>{clients?.find(c => c.id === ticket.clientId)?.name || ticket.clientName || 'N/A'}</TableCell>
                                        <TableCell>{ticket.submittedByName}</TableCell>
                                        <TableCell className="font-medium">
                                            <Link href={`/tickets/${ticket.id}`} className="hover:underline">{ticket.title}</Link>
                                        </TableCell>
                                        <TableCell>
                                            <Select
                                                value={ticket.assignedToUid}
                                                onValueChange={(value) => handleTicketAssignmentChange(ticket.id, value)}
                                                disabled={isUsersLoading}
                                            >
                                                <SelectTrigger className="w-[180px]">
                                                    <SelectValue placeholder="Unassigned" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {staffUsers.map(user => (
                                                        <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className="capitalize">{ticket.priority}</Badge>
                                        </TableCell>
                                        <TableCell>
                                            <Input
                                                type="date"
                                                value={ticket.scheduledDate || ''}
                                                onChange={(e) => handleTicketDateChange(ticket.id, e.target.value)}
                                                className="w-fit"
                                                onClick={(e) => e.stopPropagation()}
                                            />
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button size="sm" asChild variant="ghost">
                                                <Link href={`/tickets/${ticket.id}`}>View</Link>
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        ) : (
                             <p className="text-muted-foreground text-center py-8">No tickets scheduled for this date.</p>
                        )}
                    </div>
                </div>
            </div>
        </CardContent>
        <CardFooter className="justify-end">
          <Button onClick={handleSaveOrUpdate} disabled={!date || isLoading}>
            {isEditing ? 'Update' : 'Save'}
          </Button>
        </CardFooter>
      </Card>
    </>
  );
}
