
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Eye, FileText, Search, ChevronsUpDown, Check } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Client, Project, AMC, Appointment, Ticket, ProjectHandover, Inspection, SiteDetail, GeneralTask, Troubleshooting } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays, isWithinInterval } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';

export default function ReportByClientPage() {
    const firestore = useFirestore();
    const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [selectedClientId, setSelectedClientId] = useState<string>('');
    const [searchTerm, setSearchTerm] = useState('');
    const [openClientPopover, setOpenClientPopover] = useState(false);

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

    const troubleshootingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
    const { data: troubleshootings, isLoading: isTroubleshootingsLoading } = useCollection<Troubleshooting>(troubleshootingsCollection);

    const handoversCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'handovers') : null), [firestore]);
    const { data: allHandovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversCollection);
    
    const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
    const { data: inspections, isLoading: isInspectionsLoading } = useCollection<Inspection>(inspectionsCollection);

    const siteDetailsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
    const { data: siteDetails, isLoading: isSitesLoading } = useCollection<SiteDetail>(siteDetailsCollection);

    const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
    const { data: generalTasks, isLoading: isGeneralTasksLoading } = useCollection<GeneralTask>(generalTasksCollection);

    const isLoading = isClientsLoading || isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isTicketsLoading || isHandoversLoading || isInspectionsLoading || isSitesLoading || isGeneralTasksLoading || isTroubleshootingsLoading;

    const clientReportData = useMemo(() => {
        if (isLoading || !startDate || !endDate || !clients || !projects || !amcs || !appointments || !tickets || !allHandovers || !inspections || !generalTasks || !troubleshootings) return [];

        let range: Interval;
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
            const clientAmcs = amcs.filter(a => a.clientId === client.id);
            const clientAmcIds = new Set(clientAmcs.map(a => a.id));
            const clientSites = (siteDetails || []).filter(s => s.clientId === client.id);
            const clientSiteIds = new Set(clientSites.map(s => s.id));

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
            const troubleshootingCount = troubleshootings.filter(ts => ts.clientId === client.id && ts.date && isWithinInterval(new Date(ts.date), range)).length;

            const inspectionsCount = inspections.filter(i => 
                (i.clientId === client.id || clientSiteIds.has(i.siteId) || clientAmcIds.has(i.siteId)) && 
                i.date && isWithinInterval(new Date(i.date), range)
            ).length;

            const generalTasksCount = generalTasks.filter(gt => gt.clientId === client.id && gt.dueDate && isWithinInterval(new Date(gt.dueDate), range)).length;

            if (!selectedClientId && clientProjects.length === 0 && amcsCount === 0 && appointmentsCount === 0 && ticketsCount === 0 && inspectionsCount === 0 && generalTasksCount === 0 && troubleshootingCount === 0) {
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
                inspectionsCount,
                generalTasksCount,
                troubleshootingCount,
            };
        }).filter((item): item is NonNullable<typeof item> => item !== null);

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            return report.filter(r => r.clientName.toLowerCase().includes(lower)).sort((a, b) => a.clientName.localeCompare(b.clientName));
        }

        return report.sort((a, b) => a.clientName.localeCompare(b.clientName));

    }, [clients, projects, amcs, appointments, tickets, troubleshootings, siteDetails, inspections, generalTasks, isLoading, startDate, endDate, selectedClientId, allHandovers, searchTerm]);

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <Button variant="ghost" asChild>
                    <Link href="/reports">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Reports
                    </Link>
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <FileText className="h-5 w-5 text-primary" />
                        Client Operational Audit
                    </CardTitle>
                    <CardDescription>Generate and view full transaction details for client organizations.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                        <div className="grid gap-2">
                            <Label htmlFor="start-date">Start Date</Label>
                            <Input id="start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="end-date">End Date</Label>
                            <Input id="end-date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label>Specific Client</Label>
                            <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        className={cn("w-full justify-between h-10 px-3 font-normal", !selectedClientId && "text-muted-foreground")}
                                    >
                                        {selectedClientId
                                            ? clients?.find((c) => c.id === selectedClientId)?.name
                                            : "All Clients"}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                    <Command>
                                        <CommandInput placeholder="Search client name..." />
                                        <CommandList>
                                            <CommandEmpty>No client found.</CommandEmpty>
                                            <CommandGroup>
                                                <CommandItem
                                                    value="all"
                                                    onSelect={() => {
                                                        setSelectedClientId('');
                                                        setOpenClientPopover(false);
                                                        // Reset start date to default
                                                        setStartDate(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
                                                    }}
                                                >
                                                    <Check className={cn("mr-2 h-4 w-4", !selectedClientId ? "opacity-100" : "opacity-0")} />
                                                    All Clients
                                                </CommandItem>
                                                {clients?.map((client) => (
                                                    <CommandItem
                                                        key={client.id}
                                                        value={client.name}
                                                        onSelect={() => {
                                                            setSelectedClientId(client.id);
                                                            setOpenClientPopover(false);
                                                            
                                                            // AUTO-FILL START DATE BASED ON CONTRACT
                                                            const clientAmcs = amcs?.filter(a => a.clientId === client.id);
                                                            if (clientAmcs && clientAmcs.length > 0) {
                                                                const earliest = [...clientAmcs].sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
                                                                setStartDate(earliest.startDate);
                                                            } else if (client.createdAt) {
                                                                setStartDate(client.createdAt.split('T')[0]);
                                                            }
                                                        }}
                                                    >
                                                        <Check className={cn("mr-2 h-4 w-4", selectedClientId === client.id ? "opacity-100" : "opacity-0")} />
                                                        {client.name}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>
                        <div className="relative w-full">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Filter table by keyword..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-8"
                            />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="space-y-2">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    ) : (
                        <div className="rounded-md border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow>
                                        <TableHead className="font-bold">Client Name</TableHead>
                                        <TableHead className="text-center font-bold">Projects</TableHead>
                                        <TableHead className="text-center font-bold">Active / Done</TableHead>
                                        <TableHead className="text-center font-bold">AMC</TableHead>
                                        <TableHead className="text-center font-bold">Appt</TableHead>
                                        <TableHead className="text-center font-bold">Inspect</TableHead>
                                        <TableHead className="text-center font-bold">G. Tasks</TableHead>
                                        <TableHead className="text-center font-bold">Troubleshoot</TableHead>
                                        <TableHead className="text-center font-bold">Tickets</TableHead>
                                        <TableHead className="text-right font-bold">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {clientReportData.length > 0 ? clientReportData.map(data => (
                                        <TableRow key={data.clientId}>
                                            <TableCell className="font-bold">{data.clientName}</TableCell>
                                            <TableCell className="text-center">{data.totalProjects}</TableCell>
                                            <TableCell className="text-center">
                                                <span className="text-blue-600 font-bold">{data.activeProjectsCount}</span>
                                                <span className="mx-1 text-muted-foreground">/</span>
                                                <span className="text-green-600 font-bold">{data.accomplishedProjectsCount}</span>
                                            </TableCell>
                                            <TableCell className="text-center">{data.amcsCount}</TableCell>
                                            <TableCell className="text-center">{data.appointmentsCount}</TableCell>
                                            <TableCell className="text-center font-bold">{data.inspectionsCount}</TableCell>
                                            <TableCell className="text-center">{data.generalTasksCount}</TableCell>
                                            <TableCell className="text-center">{data.troubleshootingCount}</TableCell>
                                            <TableCell className="text-center">{data.ticketsCount}</TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="sm" asChild>
                                                    <Link href={`/reports/by-client/${data.clientId}?startDate=${startDate}&endDate=${endDate}`}>
                                                        <Eye className="h-4 w-4 mr-2" />
                                                        View Full Audit
                                                    </Link>
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow>
                                            <TableCell colSpan={10} className="text-center h-24 text-muted-foreground italic">No client transactions found for the selected criteria.</TableCell>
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
