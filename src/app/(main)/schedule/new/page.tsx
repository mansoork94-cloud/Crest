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
import type { AMC, Appointment, SiteVisit, Schedule, UserProfile, WorkLogUser, Ticket, Client, Project, ProjectMember, ProjectHandover } from '@/lib/types';
import { ArrowLeft, Wrench, CalendarPlus, MapPin, LifeBuoy, ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useProjects } from '@/context/projects-context';

function getOrdinalSuffix(i: number) {
    const j = i % 10,
        k = i % 100;
    if (j === 1 && k !== 11) {
        return "st";
    }
    if (j === 2 && k !== 12) {
        return "nd";
    }
    if (j === 3 && k !== 13) {
        return "rd";
    }
    return "th";
}

export default function CreateSchedulePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const initialDate = searchParams.get('date');
  const [date, setDate] = useState(initialDate || new Date().toISOString().split('T')[0]);
  const firestore = useFirestore();
  const { profile } = useAuth();
  const { projects, isLoading: isProjectsLoading, updateProject } = useProjects();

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

  const handoversCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'handovers') : null), [firestore]);
  const { data: allHandovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversCollection);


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
    
    const visitsForDate: any[] = [];
    amcs.forEach(amc => {
        const sortedAmcVisits = (amc.ppmVisits || []).sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
        
        sortedAmcVisits.forEach((visit, index) => {
            if (visit.scheduledDate === date) {
                visitsForDate.push({
                    ...visit,
                    amcId: amc.id,
                    clientName: amc.clientName,
                    title: `${index + 1}${getOrdinalSuffix(index + 1)} PPM`
                });
            }
        });
    });

    return visitsForDate;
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
  
  const activeProjects = useMemo(() => {
    if (!projects || !allHandovers) return [];
    return projects.filter(project => {
        const allTasks = (project.workScopes || []).flatMap(ws => ws.tasks || []);
        let isAccomplishedByProgress = false;
        
        if (allTasks.length > 0) {
          const totalProjectQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
          
          if (totalProjectQuantity > 0) {
            const totalProjectQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
            const completionPercentage = (totalProjectQuantityDone / totalProjectQuantity) * 100;
            if (completionPercentage >= 100) {
                isAccomplishedByProgress = true;
            }
          } else {
            if (allTasks.every(t => t.status === 'Done')) {
                isAccomplishedByProgress = true;
            }
          }
        }
        
        const handoverAccepted = allHandovers.some(h => h.projectId === project.id && (h.status === 'accepted' || h.status === 'acknowledged'));

        return !(isAccomplishedByProgress && handoverAccepted);
    });
  }, [projects, allHandovers]);

  const scheduledTasksForDate = useMemo(() => {
    if (!activeProjects || !date) return [];
    const tasksForDate: any[] = [];
    for (const project of activeProjects) {
        for (const scope of project.workScopes) {
            for (const task of scope.tasks) {
                if (task.dueDate === date) {
                    tasksForDate.push({
                        ...task,
                        projectId: project.id,
                        workScopeId: scope.id,
                        clientName: project.clientName,
                        workScopeName: scope.name,
                        projectMembers: project.members || [],
                    });
                }
            }
        }
    }
    return tasksForDate;
  }, [activeProjects, date]);
  
  const scheduledTasksByClient = useMemo(() => {
    if (!scheduledTasksForDate) return {};
    return scheduledTasksForDate.reduce((acc, task) => {
      const clientName = task.clientName || 'No Client Assigned';
      if (!acc[clientName]) {
        acc[clientName] = {
          projectId: task.projectId,
          projectMembers: task.projectMembers || [],
          tasks: [],
        };
      }
      acc[clientName].tasks.push(task);
      return acc;
    }, {} as Record<string, { projectId: string; projectMembers: ProjectMember[]; tasks: any[] }>);
  }, [scheduledTasksForDate]);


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

  const handleProjectMembersChange = (projectId: string, newMemberIds: string[]) => {
    if (!firestore || !allUsers) return;
    const project = projects.find(p => p.id === projectId);
    if (!project) return;
    
    const owners = project.members.filter(m => m.role === 'owner');
    const ownerIds = owners.map(o => o.uid);

    const finalMemberIds = [...new Set([...ownerIds, ...newMemberIds])];

    if (ownerIds.some(id => !newMemberIds.includes(id))) {
      toast({
        title: 'Info',
        description: 'Project owners cannot be removed from this view.',
      });
    }

    const newMembers = finalMemberIds.map(uid => {
      const user = allUsers.find(u => u.uid === uid);
      const existingMember = project.members.find(m => m.uid === uid);
      return {
        uid,
        email: user?.email || '',
        displayName: user?.displayName || user?.email || '',
        role: existingMember?.role || 'viewer',
      };
    });

    const updatedProject = { ...project, members: newMembers, memberUids: newMembers.map(m => m.uid) };
    updateProject(updatedProject);

    toast({
      title: 'Project Members Updated',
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
  
  const isLoading = isSchedulesLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading || isUsersLoading || isTicketsLoading || isClientsLoading || isProjectsLoading || isHandoversLoading;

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
                                        <TableHead>Client Name</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Members</TableHead>
                                        <TableHead>Date</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {scheduledVisitsForDate.map(visit => (
                                        <TableRow key={visit.id}>
                                            <TableCell>{visit.clientName}</TableCell>
                                            <TableCell className="font-medium">{visit.title}</TableCell>
                                            <TableCell>
                                                <MultiSelect
                                                    options={staffUserOptions}
                                                    selected={visit.members?.map((m: WorkLogUser) => m.uid) || []}
                                                    onChange={(newMemberIds) => handlePpmVisitMembersChange(visit.amcId, visit.id, newMemberIds)}
                                                    placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                                    className="w-full"
                                                    disabled={isUsersLoading}
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Input 
                                                    type="date" 
                                                    value={visit.scheduledDate} 
                                                    onChange={(e) => handlePpmVisitDateChange(visit.amcId, visit.id, e.target.value)}
                                                    className="w-fit"
                                                />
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
                                        <TableHead>Client Name</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Members</TableHead>
                                        <TableHead>Date</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {scheduledAppointmentsForDate.map(appointment => (
                                    <TableRow key={appointment.id}>
                                        <TableCell>{appointment.clientName || 'N/A'}</TableCell>
                                        <TableCell className="font-medium">
                                            <Link href={`/appointment/${appointment.id}/edit`} className="hover:underline">
                                                {appointment.title}
                                            </Link>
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
                                        <TableCell>
                                            <Input
                                                type="date"
                                                value={appointment.date}
                                                onChange={(e) => handleAppointmentDateChange(appointment.id, e.target.value)}
                                                className="w-fit"
                                            />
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
                                        <TableHead>Client Name</TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Members</TableHead>
                                        <TableHead>Date</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {scheduledSiteVisitsForDate.map(visit => (
                                    <TableRow key={visit.id}>
                                        <TableCell>{visit.clientName || 'N/A'}</TableCell>
                                        <TableCell className="font-medium">
                                            <Link href={`/site-visit/${visit.id}/edit`} className="hover:underline">
                                                {visit.title}
                                            </Link>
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
                                        <TableCell>
                                            <Input
                                                type="date"
                                                value={visit.date}
                                                onChange={(e) => handleSiteVisitDateChange(visit.id, e.target.value)}
                                                className="w-fit"
                                            />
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
                    <h3 className="font-semibold flex items-center gap-2"><ClipboardList className="h-4 w-4 text-muted-foreground"/> Project Tasks</h3>
                    <div className="border rounded-lg">
                        {scheduledTasksForDate.length > 0 ? (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Client Name</TableHead>
                                        <TableHead>Tasks</TableHead>
                                        <TableHead>Members</TableHead>
                                        <TableHead>Due Date</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {Object.entries(scheduledTasksByClient).map(([clientName, data]) => (
                                    <TableRow key={clientName}>
                                        <TableCell>{clientName}</TableCell>
                                        <TableCell>
                                            <div className="flex flex-col gap-1">
                                                {data.tasks.map(task => (
                                                    <div key={task.id}>
                                                        <Link href={`/projects/${task.projectId}/work-scopes/${task.workScopeId}/tasks/${task.id}`} className="hover:underline text-sm font-medium">
                                                            {task.name}
                                                        </Link>
                                                        <span className="text-xs text-muted-foreground ml-2">({task.workScopeName})</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <MultiSelect
                                                options={staffUserOptions}
                                                selected={data.projectMembers.map((m: ProjectMember) => m.uid)}
                                                onChange={(newMemberIds) => handleProjectMembersChange(data.projectId, newMemberIds)}
                                                placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                                className="w-full"
                                                disabled={isUsersLoading}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <Input
                                                type="date"
                                                value={date}
                                                className="w-fit"
                                                disabled
                                            />
                                        </TableCell>
                                    </TableRow>
                                ))}
                                </TableBody>
                            </Table>
                        ) : (
                            <p className="text-muted-foreground text-center py-8">No project tasks due on this date.</p>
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
                                        <TableHead>Title</TableHead>
                                        <TableHead>Assigned To</TableHead>
                                        <TableHead>Date</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                {scheduledTicketsForDate.map(ticket => (
                                    <TableRow key={ticket.id}>
                                        <TableCell>{ticket.clientName}</TableCell>
                                        <TableCell className="font-medium">
                                            <Link href={`/tickets/${ticket.id}`} className="hover:underline">
                                                {ticket.title}
                                            </Link>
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
                                            <Input
                                                type="date"
                                                value={ticket.scheduledDate || ''}
                                                onChange={(e) => handleTicketDateChange(ticket.id, e.target.value)}
                                                className="w-fit"
                                            />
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
