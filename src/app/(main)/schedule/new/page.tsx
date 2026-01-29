'use client';

import { useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase, useAuth, addDocumentNonBlocking } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { AMC, Appointment, SiteVisit, Schedule } from '@/lib/types';
import { ArrowLeft, Wrench, CalendarPlus, MapPin } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

export default function CreateSchedulePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const initialDate = searchParams.get('date');
  const [date, setDate] = useState(initialDate || new Date().toISOString().split('T')[0]);
  const firestore = useFirestore();
  const { profile } = useAuth();

  const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
  const { data: existingSchedules } = useCollection<Schedule>(schedulesCollection);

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

  const handleSave = () => {
    if (!date) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a date.' });
      return;
    }
     if (!firestore || !profile) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not save schedule. User not found.' });
      return;
    }

    if (existingSchedules?.some(s => s.date === date)) {
        toast({
            variant: 'destructive',
            title: 'Schedule Exists',
            description: `A schedule for ${date} has already been saved.`,
        });
        return;
    }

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
  };
  
  const isLoading = isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading;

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
          <CardTitle>Create Schedule Entry</CardTitle>
          <CardDescription>Select a date to see scheduled events.</CardDescription>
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
                                        <TableHead>Technicians</TableHead>
                                        <TableHead>Status</TableHead>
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
                                                {visit.technicians?.map(t => t.displayName).join(', ') || 'Not assigned'}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={visit.status === 'Completed' ? 'default' : 'secondary'} className="capitalize">{visit.status}</Badge>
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
                                        <TableHead>Users</TableHead>
                                        <TableHead>Time</TableHead>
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
                                        <TableCell>{appointment.members?.map(m => m.displayName).join(', ') || 'N/A'}</TableCell>
                                        <TableCell>{appointment.time}</TableCell>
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
                                        <TableHead>Users</TableHead>
                                        <TableHead>Time</TableHead>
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
                                        <TableCell>{visit.members?.map(m => m.displayName).join(', ') || 'N/A'}</TableCell>
                                        <TableCell>{visit.time}</TableCell>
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
            </div>
        </CardContent>
        <CardFooter className="justify-end">
          <Button onClick={handleSave} disabled={!date || isLoading}>Save</Button>
        </CardFooter>
      </Card>
    </>
  );
}
