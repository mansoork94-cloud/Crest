'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Client, Project, AMC, Appointment, Ticket } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { format, subDays, isWithinInterval } from 'date-fns';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';

export default function ReportByClientPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
    const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));


    const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
    const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

    const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
    const { data: projects, isLoading: isProjectsLoading } = useCollection<Project>(projectsCollection);

    const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
    const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

    const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
    const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

    const ticketsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'tickets') : null), [firestore]);
    const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsCollection);
    
    const isLoading = isClientsLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isTicketsLoading;

    const selectedClientData = useMemo(() => {
        if (!selectedClientId || isLoading || !startDate || !endDate) return null;

        const range = { start: new Date(startDate), end: new Date(endDate) };

        const clientProjects = projects?.filter(p => p.clientId === selectedClientId && p.updatedAt && isWithinInterval(new Date(p.updatedAt), range)) || [];
        
        const clientAmcs = amcs?.filter(a => a.clientId === selectedClientId && a.createdAt && isWithinInterval(new Date(a.createdAt), range)) || [];
        
        const clientAppointments = appointments?.filter(a => a.clientId === selectedClientId && isWithinInterval(new Date(a.date), range))
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()) || [];

        const clientTickets = tickets?.filter(t => t.clientId === selectedClientId && isWithinInterval(new Date(t.createdAt), range)) || [];

        return {
            projects: clientProjects,
            amcs: clientAmcs,
            appointments: clientAppointments,
            tickets: clientTickets
        };
    }, [selectedClientId, projects, amcs, appointments, tickets, isLoading, startDate, endDate]);
    
    const statusColors: Record<Ticket['status'], string> = {
        Open: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
        'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
        Resolved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
        Closed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
    };

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/reports">
                    <ArrowLeft />
                    Back to Reports
                </Link>
            </Button>
            <Card>
                <CardHeader>
                    <CardTitle>Report by Client</CardTitle>
                    <CardDescription>Select a client and date range to generate a report on their activities.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                        <div className="grid gap-2">
                            <Label>Client</Label>
                            <Select onValueChange={setSelectedClientId} disabled={isLoading}>
                                <SelectTrigger>
                                    <SelectValue placeholder={isLoading ? "Loading clients..." : "Select a client"} />
                                </SelectTrigger>
                                <SelectContent>
                                    {clients?.map(client => (
                                        <SelectItem key={client.id} value={client.id}>
                                            {client.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="start-date">Start Date</Label>
                            <Input id="start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="end-date">End Date</Label>
                            <Input id="end-date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                        </div>
                    </div>

                    <Separator />

                    {isLoading && selectedClientId && (
                        <div className="space-y-6 pt-6">
                            <Skeleton className="h-48 w-full" />
                            <Skeleton className="h-48 w-full" />
                        </div>
                    )}
                    
                    {selectedClientId && !isLoading && selectedClientData && (
                        <div className="space-y-8 pt-6">
                            <section>
                                <h2 className="text-xl font-semibold mb-4">Projects Updated ({selectedClientData.projects.length})</h2>
                                <div className="rounded-md border">
                                    <Table>
                                        <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Category</TableHead><TableHead>Progress</TableHead><TableHead>Last Updated</TableHead></TableRow></TableHeader>
                                        <TableBody>
                                            {selectedClientData.projects.length > 0 ? selectedClientData.projects.map(p => {
                                                const allTasks = (p.workScopes || []).flatMap(ws => ws.tasks || []);
                                                const totalQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
                                                const totalQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
                                                const progress = totalQuantity > 0 ? (totalQuantityDone / totalQuantity) * 100 : 0;
                                                return (
                                                    <TableRow key={p.id} className="cursor-pointer" onClick={() => router.push(`/projects/${p.id}`)}>
                                                        <TableCell>{p.name}</TableCell>
                                                        <TableCell>{p.category}</TableCell>
                                                        <TableCell>
                                                            <div className="flex items-center gap-2">
                                                                <Progress value={progress} className="h-2 w-24" />
                                                                <span>{progress.toFixed(0)}%</span>
                                                            </div>
                                                        </TableCell>
                                                        <TableCell>{p.updatedAt ? format(new Date(p.updatedAt), 'PPP') : 'N/A'}</TableCell>
                                                    </TableRow>
                                                )
                                            }) : <TableRow><TableCell colSpan={4} className="text-center h-24">No projects updated in this period.</TableCell></TableRow>}
                                        </TableBody>
                                    </Table>
                                </div>
                            </section>

                            <section>
                                <h2 className="text-xl font-semibold mb-4">AMCs Created ({selectedClientData.amcs.length})</h2>
                                <div className="rounded-md border">
                                     <Table>
                                        <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Type</TableHead><TableHead>Status</TableHead><TableHead>End Date</TableHead></TableRow></TableHeader>
                                        <TableBody>
                                            {selectedClientData.amcs.length > 0 ? selectedClientData.amcs.map(amc => (
                                                <TableRow key={amc.id} className="cursor-pointer" onClick={() => router.push(`/amc/${amc.id}`)}>
                                                    <TableCell>{amc.name}</TableCell>
                                                    <TableCell>{amc.amcType}</TableCell>
                                                    <TableCell><Badge variant={amc.status === 'active' ? 'default' : 'secondary'}>{amc.status}</Badge></TableCell>
                                                    <TableCell>{format(new Date(amc.endDate), 'PPP')}</TableCell>
                                                </TableRow>
                                            )) : <TableRow><TableCell colSpan={4} className="text-center h-24">No AMCs created in this period.</TableCell></TableRow>}
                                        </TableBody>
                                    </Table>
                                </div>
                            </section>

                             <section>
                                <h2 className="text-xl font-semibold mb-4">Appointments ({selectedClientData.appointments.length})</h2>
                                <div className="rounded-md border">
                                     <Table>
                                        <TableHeader><TableRow><TableHead>Title</TableHead><TableHead>Date</TableHead><TableHead>Time</TableHead></TableRow></TableHeader>
                                        <TableBody>
                                            {selectedClientData.appointments.length > 0 ? selectedClientData.appointments.map(appt => (
                                                <TableRow key={appt.id} className="cursor-pointer" onClick={() => router.push(`/appointment/${appt.id}/edit`)}>
                                                    <TableCell>{appt.title}</TableCell>
                                                    <TableCell>{format(new Date(appt.date), 'PPP')}</TableCell>
                                                    <TableCell>{appt.time}</TableCell>
                                                </TableRow>
                                            )) : <TableRow><TableCell colSpan={3} className="text-center h-24">No appointments in this period.</TableCell></TableRow>}
                                        </TableBody>
                                    </Table>
                                </div>
                            </section>

                            <section>
                                <h2 className="text-xl font-semibold mb-4">Tickets Created ({selectedClientData.tickets.length})</h2>
                                <div className="rounded-md border">
                                     <Table>
                                        <TableHeader><TableRow><TableHead>Title</TableHead><TableHead>Priority</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                                        <TableBody>
                                            {selectedClientData.tickets.length > 0 ? selectedClientData.tickets.map(ticket => (
                                                <TableRow key={ticket.id} className="cursor-pointer" onClick={() => router.push(`/tickets/${ticket.id}`)}>
                                                    <TableCell>{ticket.title}</TableCell>
                                                    <TableCell>{ticket.priority}</TableCell>
                                                    <TableCell><Badge className={statusColors[ticket.status]}>{ticket.status}</Badge></TableCell>
                                                </TableRow>
                                            )) : <TableRow><TableCell colSpan={3} className="text-center h-24">No tickets created in this period.</TableCell></TableRow>}
                                        </TableBody>
                                    </Table>
                                </div>
                            </section>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
