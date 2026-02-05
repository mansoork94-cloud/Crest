'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Client, Project, AMC, Appointment, Ticket } from '@/lib/types';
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
    
    const isLoading = isClientsLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isTicketsLoading;

    const clientReportData = useMemo(() => {
        if (isLoading || !startDate || !endDate || !clients) return [];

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

        const clientsToReport = selectedClientId
            ? clients.filter(c => c.id === selectedClientId)
            : clients;
        
        const report = clientsToReport.map(client => {
            const projectsInRange = projects?.filter(p =>
                p.clientId === client.id &&
                p.updatedAt &&
                isWithinInterval(new Date(p.updatedAt), range)
            ) || [];

            const amcsInRange = amcs?.filter(a =>
                a.clientId === client.id &&
                a.createdAt &&
                isWithinInterval(new Date(a.createdAt), range)
            ) || [];

            const appointmentsInRange = appointments?.filter(a =>
                a.clientId === client.id &&
                isWithinInterval(new Date(a.date), range)
            ) || [];

            const ticketsInRange = tickets?.filter(t =>
                t.clientId === client.id &&
                t.createdAt &&
                isWithinInterval(new Date(t.createdAt), range)
            ) || [];

            return {
                clientName: client.name,
                clientId: client.id,
                projectsCount: projectsInRange.length,
                amcsCount: amcsInRange.length,
                appointmentsCount: appointmentsInRange.length,
                ticketsCount: ticketsInRange.length,
            };
        });

        return report.filter(d => d.projectsCount > 0 || d.amcsCount > 0 || d.appointmentsCount > 0 || d.ticketsCount > 0);

    }, [clients, projects, amcs, appointments, tickets, isLoading, startDate, endDate, selectedClientId]);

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
                            <Label htmlFor="client-select">Client</Label>
                            <Select value={selectedClientId || 'all'} onValueChange={(value) => setSelectedClientId(value === 'all' ? '' : value)}>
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
                        <div className="grid gap-2">
                            <Label htmlFor="start-date">Start Date</Label>
                            <Input id="start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="end-date">End Date</Label>
                            <Input id="end-date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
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
                                        <TableHead className="text-center">Projects Updated</TableHead>
                                        <TableHead className="text-center">AMCs Created</TableHead>
                                        <TableHead className="text-center">Appointments</TableHead>
                                        <TableHead className="text-center">Tickets Created</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {clientReportData.length > 0 ? clientReportData.map(data => (
                                        <TableRow key={data.clientId}>
                                            <TableCell className="font-medium">{data.clientName}</TableCell>
                                            <TableCell className="text-center">{data.projectsCount > 0 ? data.projectsCount : ''}</TableCell>
                                            <TableCell className="text-center">{data.amcsCount > 0 ? data.amcsCount : ''}</TableCell>
                                            <TableCell className="text-center">{data.appointmentsCount > 0 ? data.appointmentsCount : ''}</TableCell>
                                            <TableCell className="text-center">{data.ticketsCount > 0 ? data.ticketsCount : ''}</TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow>
                                            <TableCell colSpan={5} className="text-center h-24">No activity found for the selected period.</TableCell>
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
