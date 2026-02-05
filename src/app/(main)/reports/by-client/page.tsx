'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Client, Project, AMC, Appointment, Ticket, ProjectHandover } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays, isWithinInterval } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function ReportByClientPage() {
    const firestore = useFirestore();
    const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [selectedClientId, setSelectedClientId] = useState<string>('');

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

    const handoversCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'handovers') : null), [firestore]);
    const { data: allHandovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversCollection);
    
    const isLoading = isClientsLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isTicketsLoading || isHandoversLoading;

    const clientReportData = useMemo(() => {
        if (isLoading || !startDate || !endDate || !clients || !projects || !amcs || !appointments || !tickets || !allHandovers) return [];

        let range;
        try {
            const start = new Date(startDate);
            const end = new Date(endDate);
            if (start > end) return [];
            start.setHours(0, 0, 0, 0);
            end.setHours(23, 59, 59, 999);
            range = { start, end };
        } catch (e) {
            return []; // Invalid date string
        }

        const clientsToConsider = selectedClientId ? clients.filter(c => c.id === selectedClientId) : clients;

        const report = clientsToConsider.map(client => {
            const clientProjects = projects.filter(p => p.clientId === client.id);

            let activeProjectsCount = 0;
            let accomplishedProjectsCount = 0;

            clientProjects.forEach(project => {
                const allTasks = (project.workScopes || []).flatMap(ws => ws.tasks || []);
                let isAccomplishedByProgress = false;
                
                if (allTasks.length > 0) {
                    const totalProjectQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
                    if (totalProjectQuantity > 0) {
                        const totalProjectQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
                        const completionPercentage = (totalProjectQuantityDone / totalProjectQuantity) * 100;
                        if (completionPercentage >= 100) isAccomplishedByProgress = true;
                    } else {
                        if (allTasks.every(t => t.status === 'Done')) isAccomplishedByProgress = true;
                    }
                }
                
                const handoverAccepted = allHandovers?.some(h => h.projectId === project.id && (h.status === 'accepted' || h.status === 'acknowledged'));

                if (isAccomplishedByProgress && handoverAccepted) {
                    accomplishedProjectsCount++;
                } else {
                    activeProjectsCount++;
                }
            });
            
            const amcsCount = amcs.filter(amc => amc.clientId === client.id && amc.createdAt && isWithinInterval(new Date(amc.createdAt), range)).length;
            const appointmentsCount = appointments.filter(appt => appt.clientId === client.id && appt.date && isWithinInterval(new Date(appt.date), range)).length;
            const ticketsCount = tickets.filter(ticket => ticket.clientId === client.id && ticket.createdAt && isWithinInterval(new Date(ticket.createdAt), range)).length;

            if (!selectedClientId && clientProjects.length === 0 && amcsCount === 0 && appointmentsCount === 0 && ticketsCount === 0) {
                return null;
            }

            return {
                clientId: client.id,
                clientName: client.name,
                totalProjects: clientProjects.length,
                activeProjectsCount,
                accomplishedProjectsCount,
                amcsCount,
                appointmentsCount,
                ticketsCount,
            };
        }).filter((item): item is NonNullable<typeof item> => item !== null);

        return report.sort((a, b) => a.clientName.localeCompare(b.clientName));

    }, [clients, projects, amcs, appointments, tickets, isLoading, startDate, endDate, selectedClientId, allHandovers]);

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
                    <CardDescription>A summary of client activity within the selected date range.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col md:flex-row items-end gap-4 mb-6">
                        <div className="grid gap-2">
                            <Label htmlFor="start-date">Start Date</Label>
                            <Input id="start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="end-date">End Date</Label>
                            <Input id="end-date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-select">Client</Label>
                            <Select value={selectedClientId} onValueChange={(value) => setSelectedClientId(value === 'all' ? '' : value)}>
                                <SelectTrigger id="client-select" className="w-[200px]">
                                    <SelectValue placeholder="All Clients" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Clients</SelectItem>
                                    {clients?.map(client => (
                                        <SelectItem key={client.id} value={client.id}>{client.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="space-y-2">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    ) : (
                        <div className="rounded-md border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Client Name</TableHead>
                                        <TableHead className="text-center">Total Projects</TableHead>
                                        <TableHead className="text-center">Active Projects</TableHead>
                                        <TableHead className="text-center">Accomplished Projects</TableHead>
                                        <TableHead className="text-center">AMC</TableHead>
                                        <TableHead className="text-center">Appointments</TableHead>
                                        <TableHead className="text-center">Tickets Created</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {clientReportData.length > 0 ? clientReportData.map(data => (
                                        <TableRow key={data.clientId}>
                                            <TableCell className="font-medium">{data.clientName}</TableCell>
                                            <TableCell className="text-center">{data.totalProjects > 0 ? data.totalProjects : 'NO'}</TableCell>
                                            <TableCell className="text-center">{data.activeProjectsCount > 0 ? data.activeProjectsCount : 'NO'}</TableCell>
                                            <TableCell className="text-center">{data.accomplishedProjectsCount > 0 ? data.accomplishedProjectsCount : 'NO'}</TableCell>
                                            <TableCell className="text-center">{data.amcsCount > 0 ? data.amcsCount : 'NO'}</TableCell>
                                            <TableCell className="text-center">{data.appointmentsCount > 0 ? data.appointmentsCount : 'NO'}</TableCell>
                                            <TableCell className="text-center">{data.ticketsCount > 0 ? data.ticketsCount : 'NO'}</TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow>
                                            <TableCell colSpan={7} className="text-center h-24">No activity found for the selected period.</TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
