'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { AMC, Appointment, SiteVisit } from '@/lib/types';
import { ArrowLeft, Wrench, CalendarPlus, MapPin } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';

export default function CreateSchedulePage() {
  const router = useRouter();
  const { toast } = useToast();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const firestore = useFirestore();

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);
  
  const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
  const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

  const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
  const { data: siteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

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

  const selectableProjects = useMemo(() => {
    return projects.filter(project =>
        project.workScopes.some(ws =>
            ws.tasks.some(t => t.status !== 'Done')
        )
    );
  }, [projects]);

  const handleContinue = () => {
    if (selectableProjects.length === 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'No projects with remaining work found.' });
      return;
    }
    if (!date) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a date.' });
      return;
    }
    
    const projectIds = selectableProjects.map(p => p.id);

    const query = new URLSearchParams({
        date,
        projectIds: projectIds.join(','),
    });

    router.push(`/group-tasks-entry?${query.toString()}`);
  };
  
  const isLoading = isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading;

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/schedule">
          <ArrowLeft />
          Back to Schedule
        </Link>
      </Button>
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Create Schedule Entry</CardTitle>
            <CardDescription>Select a date to log daily work. This will apply to all projects with tasks that are not yet "Done".</CardDescription>
          </CardHeader>
          <CardContent>
              <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                  <Label htmlFor="date">Date</Label>
                  <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} />
              </div>
              </div>
          </CardContent>
          <CardFooter className="justify-end">
            <Button onClick={handleContinue} disabled={!date || isLoading}>Continue to Log Work</Button>
          </CardFooter>
        </Card>

        {scheduledVisitsForDate.length > 0 && (
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Wrench />PPM Visits for {format(new Date(date.replace(/-/g, '/')), 'MMM dd, yyyy')}</CardTitle>
                    <CardDescription>The following maintenance visits are scheduled for the selected date.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {scheduledVisitsForDate.map(visit => (
                            <div key={visit.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                                <div>
                                    <Link href={`/amc/${visit.amcId}`} className="font-semibold hover:underline">{visit.clientName}</Link>
                                    <p className="text-sm text-muted-foreground">
                                        Technicians: {visit.technicians?.map(t => t.displayName).join(', ') || 'Not assigned'}
                                    </p>
                                </div>
                                <Button size="sm" asChild variant="secondary">
                                    <Link href={`/amc/${visit.amcId}`}>View AMC</Link>
                                </Button>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        )}

        {scheduledAppointmentsForDate.length > 0 && (
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><CalendarPlus />Appointments for {format(new Date(date.replace(/-/g, '/')), 'MMM dd, yyyy')}</CardTitle>
                    <CardDescription>The following appointments are scheduled for the selected date.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {scheduledAppointmentsForDate.map(appointment => (
                            <div key={appointment.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                                <div>
                                    <Link href={`/appointment/${appointment.id}/edit`} className="font-semibold hover:underline">{appointment.title}</Link>
                                    <p className="text-sm text-muted-foreground">
                                        Client: {appointment.clientName || 'N/A'} | Time: {appointment.time}
                                    </p>
                                </div>
                                <Button size="sm" asChild variant="secondary">
                                    <Link href={`/appointment/${appointment.id}/edit`}>View</Link>
                                </Button>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        )}

        {scheduledSiteVisitsForDate.length > 0 && (
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><MapPin />Site Visits for {format(new Date(date.replace(/-/g, '/')), 'MMM dd, yyyy')}</CardTitle>
                    <CardDescription>The following site visits are scheduled for the selected date.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {scheduledSiteVisitsForDate.map(visit => (
                            <div key={visit.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                                <div>
                                    <Link href={`/site-visit/${visit.id}/edit`} className="font-semibold hover:underline">{visit.title}</Link>
                                    <p className="text-sm text-muted-foreground">
                                        Client: {visit.clientName || 'N/A'} | Time: {visit.time}
                                    </p>
                                </div>
                                <Button size="sm" asChild variant="secondary">
                                    <Link href={`/site-visit/${visit.id}/edit`}>View</Link>
                                </Button>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        )}
      </div>
    </>
  );
}
