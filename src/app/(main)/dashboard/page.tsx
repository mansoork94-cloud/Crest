'use client';

import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Client, AMC, Appointment } from '@/lib/types';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { FolderKanban, AlertTriangle, CheckCircle2, Building, ArrowRight, Calendar, CalendarPlus } from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { Table, TableBody, TableCell, TableRow, TableHeader, TableHead } from '@/components/ui/table';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';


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

  const isLoading = isProjectsLoading || isClientsLoading || isAmcsLoading || isAppointmentsLoading || isAuthLoading;

  const allTasks = projects.flatMap(p => p.workScopes?.flatMap(ws => ws.tasks) || []);
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter(t => t.status === 'Done').length;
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
    // Filter for appointments that are today or in the future and are 'unattended'
    return appointments
      .filter(appt => {
          const apptDate = new Date(`${appt.date}T${appt.time}`);
          let isAssigned = true;
          if (profile.role !== 'admin') {
              isAssigned = appt.assignedUsers?.some(user => user.uid === profile.uid) ?? false;
          }
          return isAssigned && apptDate >= today && appt.status === 'unattended';
      })
      .sort((a, b) => new Date(`${a.date}T${a.time}`).getTime() - new Date(`${b.date}T${b.time}`).getTime());
  }, [appointments, profile]);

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

  return (
    <div>
        <h1 className="text-3xl font-headline font-bold mb-6">Dashboard</h1>
        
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
                           <TableRow>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-3"><Building className="text-muted-foreground" /> Total Clients</div>
                            </TableCell>
                            <TableCell className="font-bold text-2xl">{clients?.length || 0}</TableCell>
                            <TableCell className="text-right">
                              <Link href="/clients" className="text-sm text-primary hover:underline flex items-center justify-end gap-2">Manage clients <ArrowRight/></Link>
                            </TableCell>
                          </TableRow>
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
            <section>
                <h2 className="text-xl font-headline font-semibold mb-4 flex items-center gap-2"><CalendarPlus /> 
                  {profile?.role === 'admin' ? 'All Upcoming Appointments' : 'Your Upcoming Appointments'}
                </h2>
                <Card>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Title</TableHead>
                          <TableHead>Client</TableHead>
                          <TableHead>Date & Time</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {upcomingAppointments.length > 0 ? (
                          upcomingAppointments.slice(0, 5).map(appt => (
                            <TableRow key={appt.id}>
                              <TableCell className="font-medium">{appt.title}</TableCell>
                              <TableCell>{appt.clientName}</TableCell>
                              <TableCell>{format(new Date(`${appt.date}T${appt.time}`), 'MMM dd, yyyy, p')}</TableCell>
                              <TableCell className="text-right">
                                <Link href={`/appointment/${appt.id}/edit`} className="text-sm text-primary hover:underline flex items-center justify-end gap-2">View Appointment <ArrowRight/></Link>
                              </TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell colSpan={4} className="text-center text-muted-foreground h-24">
                              {profile?.role === 'admin' ? 'No upcoming appointments scheduled.' : 'You have no upcoming appointments.'}
                            </TableCell>
                          </TableRow>
                        )}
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
        </div>
    </div>
  );
}
