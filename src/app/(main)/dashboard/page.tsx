'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import type { Client, AMC, Appointment, SiteVisit, ProjectHandover } from '@/lib/types';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { FolderKanban, AlertTriangle, CheckCircle2, Building, ArrowRight, Calendar, CalendarPlus, MapPin, ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { Table, TableBody, TableCell, TableRow, TableHeader, TableHead } from '@/components/ui/table';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import HandoverNotification from '@/components/dashboard/handover-notification';
import AdminHandoverNotification from '@/components/dashboard/admin-handover-notification';
import DeclinedHandoverNotification from '@/components/dashboard/declined-handover-notification';


export default function DashboardPage() {
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const firestore = useFirestore();
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000); // update every minute
    return () => clearInterval(timer);
  }, []);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const amcsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'amcs');
  }, [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

  const appointmentsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'appointments');
  }, [firestore]);
  const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

  const siteVisitsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'site-visits');
  }, [firestore]);
  const { data: allSiteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const handoversQuery = useMemoFirebase(() => {
    if (!firestore || !profile || profile.role !== 'client') return null;
    return query(collection(firestore, 'handovers'), where('representativeUid', '==', profile.uid), where('status', '==', 'pending'));
  }, [firestore, profile]);
  const { data: pendingHandovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversQuery);
  
  const acceptedHandoversQuery = useMemoFirebase(() => {
      if (!firestore || !isManagerOrAdmin) return null;
      return query(collection(firestore, 'handovers'), where('status', '==', 'accepted'));
  }, [firestore, isManagerOrAdmin]);
  const { data: acceptedHandovers, isLoading: isAcceptedHandoversLoading } = useCollection<ProjectHandover>(acceptedHandoversQuery);

  const declinedHandoversQuery = useMemoFirebase(() => {
      if (!firestore || !isManagerOrAdmin) return null;
      return query(collection(firestore, 'handovers'), where('status', '==', 'declined'));
  }, [firestore, isManagerOrAdmin]);
  const { data: declinedHandovers, isLoading: isDeclinedHandoversLoading } = useCollection<ProjectHandover>(declinedHandoversQuery);

  const isLoading = isProjectsLoading || isClientsLoading || isAmcsLoading || isAppointmentsLoading || isAuthLoading || isSiteVisitsLoading || isHandoversLoading || isAcceptedHandoversLoading || isDeclinedHandoversLoading;

  const allTasks = projects.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []);
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter(t => t.status === 'Done').length;
  const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
  const overdueTasks = allTasks.filter(t => new Date(t.dueDate) < now && t.status !== 'Done').length;

  const upcomingVisits = useMemo(() => {
    if (!amcs) return [];
    const today = new Date();
    const allVisits = amcs.flatMap(amc =>
      (amc.ppmVisits || []).map(visit => ({ ...visit, clientName: amc.clientName, amcId: amc.id }))
    );
    return allVisits
      .filter(visit => visit.status === 'Scheduled' && new Date(visit.scheduledDate) >= today)
      .sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
  }, [amcs]);
  
  const upcomingAppointments = useMemo(() => {
    if (!appointments || !profile) return [];
    const today = new Date();

    const userAppointments = isManagerOrAdmin
        ? appointments
        : appointments.filter(appt => appt.memberUids?.includes(profile.uid));

    return userAppointments
      .filter(appt => {
          const apptDate = new Date(`${appt.date}T${appt.time}`);
          return apptDate >= today && appt.status === 'unattended';
      })
      .sort((a, b) => new Date(`${a.date}T${a.time}`).getTime() - new Date(`${b.date}T${b.time}`).getTime());
  }, [appointments, profile, isManagerOrAdmin]);

  const scheduleItems = useMemo(() => {
    if (!profile || isLoading) return [];

    const items: any[] = [];
    const today = new Date();
    today.setHours(0,0,0,0);

    // Upcoming tasks from projects
    projects.forEach(project => {
        project.workScopes?.forEach(ws => {
            (ws.tasks || []).forEach(task => {
                const dueDate = new Date(task.dueDate);
                if (dueDate >= today && task.status !== 'Done') {
                    items.push({
                        key: `task-${task.id}`,
                        date: dueDate,
                        type: 'Task',
                        title: task.name,
                        context: project.name,
                        link: `/projects/${project.id}/work-scopes/${ws.id}/tasks/${task.id}`,
                        sortDate: dueDate,
                    });
                }
            });
        });
    });

    // Upcoming appointments
    const userAppointments = isManagerOrAdmin
        ? appointments
        : appointments?.filter(appt => appt.memberUids?.includes(profile.uid));
    
    (userAppointments || []).forEach(appt => {
        const apptDateTime = new Date(`${appt.date}T${appt.time}`);
        if (apptDateTime >= today && appt.status === 'unattended') {
            items.push({
                key: `appt-${appt.id}`,
                date: apptDateTime,
                type: 'Appointment',
                title: appt.title,
                context: appt.clientName || 'N/A',
                link: `/appointment/${appt.id}/edit`,
                sortDate: apptDateTime,
            });
        }
    });

    // Upcoming site visits
    const userSiteVisits = isManagerOrAdmin
        ? allSiteVisits
        : allSiteVisits?.filter(visit => visit.memberUids?.includes(profile.uid));
    
    (userSiteVisits || []).forEach(visit => {
        const visitDateTime = new Date(`${visit.date}T${visit.time}`);
        if (visitDateTime >= today && visit.status === 'planned') {
            items.push({
                key: `visit-${visit.id}`,
                date: visitDateTime,
                type: 'Site Visit',
                title: visit.title,
                context: visit.clientName || 'N/A',
                link: `/site-visit/${visit.id}/edit`,
                sortDate: visitDateTime,
            });
        }
    });
    
    return items.sort((a, b) => a.sortDate.getTime() - b.sortDate.getTime());

  }, [profile, projects, appointments, allSiteVisits, isLoading, isManagerOrAdmin]);


  if (isLoading) {
    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-headline font-bold mb-6">Dashboard</h1>
            <div className="grid gap-8">
                <section>
                    <h2 className="text-xl font-headline font-semibold mb-4">
                        <Skeleton className="h-7 w-32" />
                    </h2>
                    <Card>
                        <div className="p-6 space-y-4">
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-8 w-full" />
                        </div>
                    </Card>
                </section>
                <section>
                    <h2 className="text-xl font-headline font-semibold mb-4">
                        <Skeleton className="h-7 w-32" />
                    </h2>
                    <Card>
                        <div className="p-6 space-y-4">
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-8 w-full" />
                        </div>
                    </Card>
                </section>
                 <section>
                    <h2 className="text-xl font-headline font-semibold mb-4">
                        <Skeleton className="h-7 w-48" />
                    </h2>
                    <Card>
                        <div className="p-6 space-y-4">
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-8 w-full" />
                        </div>
                    </Card>
                </section>
                 <section>
                    <h2 className="text-xl font-headline font-semibold mb-4">
                        <Skeleton className="h-7 w-48" />
                    </h2>
                    <Card>
                        <div className="p-6 space-y-4">
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-8 w-full" />
                        </div>
                    </Card>
                </section>
            </div>
        </div>
    )
  }

  if (isManagerOrAdmin) {
    // Original dashboard for Admin/Manager
    return (
      <div>
          <h1 className="text-3xl font-headline font-bold mb-6">Dashboard</h1>
          <DeclinedHandoverNotification handovers={declinedHandovers || []} />
          <AdminHandoverNotification handovers={acceptedHandovers || []} />
          <div className="grid gap-8">
              <section>
                  <h2 className="text-xl font-headline font-semibold mb-4">Overview</h2>
                  <Card>
                      <CardContent className="p-0">
                        <Table>
                          <TableBody>
                            <TableRow>
                              <TableCell className="font-medium">
                                <div className="flex items-center gap-3"><FolderKanban className="text-muted-foreground" /> Total Projects</div>
                              </TableCell>
                              <TableCell className="font-bold text-2xl">{projects?.length || 0}</TableCell>
                              <TableCell className="text-right">
                                <Link href="/projects" className="text-sm text-primary hover:underline flex items-center justify-end gap-2">View projects <ArrowRight/></Link>
                              </TableCell>
                            </TableRow>
                            {isManagerOrAdmin && (
                            <TableRow>
                              <TableCell className="font-medium">
                                <div className="flex items-center gap-3"><Building className="text-muted-foreground" /> Total Clients</div>
                              </TableCell>
                              <TableCell className="font-bold text-2xl">{clients?.length || 0}</TableCell>
                              <TableCell className="text-right">
                                <Link href="/clients" className="text-sm text-primary hover:underline flex items-center justify-end gap-2">Manage clients <ArrowRight/></Link>
                              </TableCell>
                            </TableRow>
                          )}
                          </TableBody>
                        </Table>
                      </CardContent>
                  </Card>
              </section>
              <section>
                  <h2 className="text-xl font-headline font-semibold mb-4">Project Health</h2>
                  <Card>
                    <CardContent className="p-0">
                      <Table>
                        <TableBody>
                          <TableRow>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-3"><CheckCircle2 className="text-muted-foreground" /> Total Tasks</div>
                              <p className="text-xs text-muted-foreground pl-9">{completedTasks} completed</p>
                            </TableCell>
                            <TableCell className="text-right font-bold text-2xl">{totalTasks}</TableCell>
                          </TableRow>
                          <TableRow className={overdueTasks > 0 ? 'text-destructive' : ''}>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-3"><AlertTriangle /> Overdue Tasks</div>
                              <p className="text-xs text-muted-foreground pl-9">across all projects</p>
                            </TableCell>
                            <TableCell className="text-right font-bold text-2xl">{overdueTasks}</TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>
              </section>
              <section>
                  <h2 className="text-xl font-headline font-semibold mb-4 flex items-center gap-2"><Calendar /> Upcoming PPM Visits</h2>
                  <Card>
                    <CardContent className="p-0">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Client</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {upcomingVisits.length > 0 ? (
                            upcomingVisits.slice(0, 5).map(visit => (
                              <TableRow key={visit.id}>
                                <TableCell className="font-medium">{visit.clientName}</TableCell>
                                <TableCell>{format(new Date(visit.scheduledDate), 'MMM dd, yyyy')}</TableCell>
                                <TableCell className="text-right">
                                  <Link href={`/amc/${visit.amcId}`} className="text-sm text-primary hover:underline flex items-center justify-end gap-2">View AMC <ArrowRight/></Link>
                                </TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={3} className="text-center text-muted-foreground h-24">
                                No upcoming PPM visits scheduled.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </CardContent>
                     <CardFooter className="p-2 border-t">
                        <Button variant="ghost" size="sm" asChild className="w-full">
                            <Link href="/schedule">View Full Schedule</Link>
                        </Button>
                    </CardFooter>
                  </Card>
              </section>
              {upcomingAppointments.length > 0 && (
                <section>
                    <h2 className="text-xl font-headline font-semibold mb-4 flex items-center gap-2"><CalendarPlus /> 
                      Upcoming Appointments
                    </h2>
                    <Card>
                      <CardContent className="p-0">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Title</TableHead>
                              <TableHead>Client</TableHead>
                              <TableHead>Members</TableHead>
                              <TableHead>Date & Time</TableHead>
                              <TableHead className="text-right">Action</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {upcomingAppointments.slice(0, 5).map(appt => {
                              const currentUserApptRole = appt.members.find(m => m.uid === profile?.uid)?.role;
                              const canEditAppointment = currentUserApptRole === 'owner' || currentUserApptRole === 'editor';
                              return (
                                <TableRow key={appt.id}>
                                  <TableCell className="font-medium">{appt.title}</TableCell>
                                  <TableCell>{appt.clientName || 'N/A'}</TableCell>
                                  <TableCell>
                                    <div className="flex items-center -space-x-2">
                                      {(appt.members || []).slice(0, 3).map(member => (
                                        <Avatar key={member.uid} className="h-8 w-8 border-2 border-background">
                                            <AvatarFallback>{member.displayName?.charAt(0) || '?'}</AvatarFallback>
                                        </Avatar>
                                      ))}
                                      {appt.members && appt.members.length > 3 && (
                                        <Avatar className="h-8 w-8 border-2 border-background">
                                            <AvatarFallback>+{appt.members.length - 3}</AvatarFallback>
                                        </Avatar>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell>{format(new Date(`${appt.date}T${appt.time}`), 'MMM dd, yyyy, p')}</TableCell>
                                  <TableCell className="text-right">
                                    {canEditAppointment && (
                                      <Link href={`/appointment/${appt.id}/edit`} className="text-sm text-primary hover:underline flex items-center justify-end gap-2">
                                        View Appointment <ArrowRight/>
                                      </Link>
                                    )}
                                  </TableCell>
                                </TableRow>
                              )})}
                          </TableBody>
                        </Table>
                      </CardContent>
                       <CardFooter className="p-2 border-t">
                          <Button variant="ghost" size="sm" asChild className="w-full">
                              <Link href="/appointment">View All Appointments</Link>
                          </Button>
                      </CardFooter>
                    </Card>
                </section>
              )}
          </div>
      </div>
    );
  }

  // Compact dashboard for User/Staff/Client
  return (
    <div>
        <h1 className="text-3xl font-headline font-bold mb-6">Dashboard</h1>
        
        <HandoverNotification handovers={pendingHandovers || []} />
        
        <div className="grid gap-8">
            <section>
              <h2 className="text-xl font-headline font-semibold mb-4 flex items-center gap-2"><Calendar /> My Schedule</h2>
              <Card>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Title</TableHead>
                        <TableHead>Context</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {scheduleItems.length > 0 ? (
                        scheduleItems.slice(0, 10).map(item => (
                          <TableRow key={item.key}>
                            <TableCell>{format(item.date, 'MMM dd, yyyy')}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="flex items-center gap-1.5">
                                {item.type === 'Task' && <ClipboardList className="h-3 w-3" />}
                                {item.type === 'Appointment' && <CalendarPlus className="h-3 w-3" />}
                                {item.type === 'Site Visit' && <MapPin className="h-3 w-3" />}
                                <span>{item.type}</span>
                              </Badge>
                            </TableCell>
                            <TableCell className="font-medium">{item.title}</TableCell>
                            <TableCell>{item.context}</TableCell>
                            <TableCell className="text-right">
                              <Button variant="ghost" size="sm" asChild>
                                <Link href={item.link}>
                                  View Details
                                </Link>
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center h-24">
                            You have no upcoming items on your schedule.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </section>

            <section>
                <h2 className="text-xl font-headline font-semibold mb-4">Your Overview</h2>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Your Projects</CardTitle>
                      <FolderKanban className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{projects?.length || 0}</div>
                      <Link href="/projects" className="text-xs text-muted-foreground hover:underline">View all your projects</Link>
                    </CardContent>
                  </Card>
                   <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Task Completion</CardTitle>
                      <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{completedTasks} / {totalTasks}</div>
                      <p className="text-xs text-muted-foreground">tasks completed across your projects</p>
                      <Progress value={completionPercentage} className="mt-2 h-2" />
                    </CardContent>
                  </Card>
                  <Card className={overdueTasks > 0 ? 'border-destructive/50 text-destructive' : ''}>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Overdue Tasks</CardTitle>
                      <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{overdueTasks}</div>
                      <p className="text-xs text-muted-foreground">tasks are past their due date</p>
                    </CardContent>
                  </Card>
                </div>
            </section>
        </div>
    </div>
  );
}
