'use client';

import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Eye, Search, ChevronsUpDown, Check, Building2, FolderKanban, Wrench, ClipboardCheck } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Client, Project, AMC, Ticket, ProjectHandover, Inspection, SiteDetail, GeneralTask, Troubleshooting } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';

export default function ReportByClientPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile, isLoading: isAuthLoading } = useAuth();
    
    const [startDate, setStartDate] = useState<string>('');
    const [endDate, setEndDate] = useState<string>('');
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setStartDate(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
        setEndDate(format(new Date(), 'yyyy-MM-dd'));
        setMounted(true);
    }, []);

    const [selectedClientId, setSelectedClientId] = useState<string>('');
    const [searchTerm, setSearchTerm] = useState('');
    const [openClientPopover, setOpenClientPopover] = useState(false);

    useEffect(() => {
        if (!isAuthLoading && profile && !['admin', 'manager'].includes(profile.role)) {
            router.push('/dashboard');
        }
    }, [profile, isAuthLoading, router]);

    const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
    const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

    const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
    const { data: projects, isLoading: isProjectsLoading } = useCollection<Project>(projectsCollection);

    const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
    const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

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

    const isLoading = isAuthLoading || isClientsLoading || isProjectsLoading || isAmcsLoading || isTicketsLoading || isHandoversLoading || isInspectionsLoading || isSitesLoading || isGeneralTasksLoading || isTroubleshootingsLoading;

    const clientReportData = useMemo(() => {
        if (!mounted || isLoading || !startDate || !endDate || !clients || !projects || !amcs || !tickets || !allHandovers || !inspections || !generalTasks || !troubleshootings) return [];

        let range: Interval;
        try {
            const start = startOfDay(new Date(startDate));
            const end = endOfDay(new Date(endDate));
            if (start > end) return [];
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
                let completionPercentage = 0;
                if (!project.allowMultipleSites) {
                    const tasks = project.workScopes.flatMap(ws => ws.tasks || []);
                    const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                    if (totalQty > 0) completionPercentage = (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
                    else completionPercentage = tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
                } else {
                    const sites = project.projectSites || [];
                    if (sites.length > 0) {
                        const siteProgresses = sites.map(s => {
                            const tasks = (s.workScopes || []).flatMap(ws => ws.tasks || []);
                            const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                            if (totalQty > 0) return (tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0) / totalQty) * 100;
                            return tasks.length > 0 && tasks.every(t => t.status === 'Done') ? 100 : 0;
                        });
                        completionPercentage = siteProgresses.reduce((acc, val) => acc + val, 0) / siteProgresses.length;
                    }
                }
                
                const handoverAccepted = allHandovers?.some(h => h.projectId === project.id && (h.status === 'accepted' || h.status === 'acknowledged'));

                if (completionPercentage >= 100 && handoverAccepted) {
                    accomplishedProjectsCount++;
                } else {
                    activeProjectsCount++;
                }
            });
            
            const amcsCount = amcs.filter(amc => amc.clientId === client.id && amc.createdAt && isWithinInterval(new Date(amc.createdAt), range)).length;
            const ticketsCount = tickets.filter(ticket => ticket.clientId === client.id && ticket.createdAt && isWithinInterval(new Date(ticket.createdAt), range)).length;
            const troubleshootingCount = troubleshootings.filter(ts => ts.clientId === client.id && ts.date && isWithinInterval(new Date(ts.date), range)).length;

            const inspectionsCount = inspections.filter(i => 
                (i.clientId === client.id || clientSiteIds.has(i.siteId) || clientAmcIds.has(i.siteId)) && 
                i.date && isWithinInterval(new Date(i.date), range)
            ).length;

            const generalTasksCount = generalTasks.filter(gt => gt.clientId === client.id && gt.dueDate && isWithinInterval(new Date(gt.dueDate), range)).length;

            if (!selectedClientId && clientProjects.length === 0 && amcsCount === 0 && ticketsCount === 0 && inspectionsCount === 0 && generalTasksCount === 0 && troubleshootingCount === 0) {
                return null;
            }

            return {
                clientId: client.id,
                clientName: client.name,
                totalProjects: clientProjects.length,
                activeProjectsCount,
                accomplishedProjectsCount,
                amcsCount,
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

    }, [mounted, clients, projects, amcs, tickets, troubleshootings, siteDetails, inspections, generalTasks, isLoading, startDate, endDate, selectedClientId, allHandovers, searchTerm]);

    const kpis = useMemo(() => ({
        clients: clientReportData.length,
        projects: clientReportData.reduce((sum, c) => sum + c.totalProjects, 0),
        amcs: clientReportData.reduce((sum, c) => sum + c.amcsCount, 0),
        activities: clientReportData.reduce((sum, c) => sum + c.inspectionsCount + c.generalTasksCount + c.troubleshootingCount + c.ticketsCount, 0),
    }), [clientReportData]);

    if (!mounted || isLoading || (profile && !['admin', 'manager'].includes(profile.role))) {
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-24 w-full rounded-2xl" />
                <MatrixKpiGrid>
                    {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
                </MatrixKpiGrid>
                <Skeleton className="h-80 w-full rounded-xl" />
            </div>
        );
    }

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title="Client Operational Audit"
                subtitle="Generate and view full transaction details, projects, AMCs, and field activity for client organizations."
                badge={`${clientReportData.length} Clients`}
                icon={<Building2 className="h-5 w-5" />}
                actions={
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.back()}
                        className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 text-xs font-bold gap-1.5"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back
                    </Button>
                }
            />

            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Clients in Audit"
                    value={kpis.clients}
                    icon={<Building2 className="h-4.5 w-4.5" />}
                    valueClassName="text-[#2e5b3e]"
                />
                <MatrixKpiCard
                    label="Total Projects"
                    value={kpis.projects}
                    icon={<FolderKanban className="h-4.5 w-4.5" />}
                    valueClassName="text-blue-700"
                    iconBgClassName="bg-blue-50 text-blue-600"
                />
                <MatrixKpiCard
                    label="AMCs in Period"
                    value={kpis.amcs}
                    icon={<Wrench className="h-4.5 w-4.5" />}
                    valueClassName="text-emerald-700"
                    iconBgClassName="bg-emerald-50 text-emerald-600"
                />
                <MatrixKpiCard
                    label="Service Activities"
                    value={kpis.activities}
                    icon={<ClipboardCheck className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-amber-50 text-amber-600"
                />
            </MatrixKpiGrid>

            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                    <Building2 className="h-4.5 w-4.5" />
                                </div>
                                Client Transaction Matrix
                            </CardTitle>
                            <CardDescription className="text-xs text-gray-500 mt-0.5">
                                Filter by date range, client organization, or keyword.
                            </CardDescription>
                        </div>
                        <div className="relative w-full sm:w-64">
                            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                            <Input
                                placeholder="Filter table by keyword..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                            />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="p-4 sm:px-5 border-b border-gray-100 bg-white grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                        <div className="grid gap-1.5">
                            <Label htmlFor="start-date" className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Start Date</Label>
                            <Input id="start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-9 rounded-lg text-xs" />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="end-date" className="text-[11px] font-bold uppercase tracking-wider text-gray-500">End Date</Label>
                            <Input id="end-date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-9 rounded-lg text-xs" />
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Specific Client</Label>
                            <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        className={cn("w-full justify-between h-9 rounded-lg px-3 text-xs font-normal border-gray-200", !selectedClientId && "text-muted-foreground")}
                                    >
                                        {selectedClientId
                                            ? clients?.find((c) => c.id === selectedClientId)?.name
                                            : "All Clients"}
                                        <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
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
                    </div>

                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                <TableRow className="hover:bg-transparent border-none">
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4">Client Name</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Projects</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Active / Done</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">AMC</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Inspect</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">G. Tasks</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Troubleshoot</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Tickets</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-right pr-5">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {clientReportData.length > 0 ? clientReportData.map(data => (
                                    <TableRow key={data.clientId} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                        <TableCell className="py-3 pl-4 font-bold text-xs sm:text-sm text-gray-900">{data.clientName}</TableCell>
                                        <TableCell className="py-3 text-center text-xs font-semibold">{data.totalProjects}</TableCell>
                                        <TableCell className="py-3 text-center text-xs">
                                            <span className="text-blue-600 font-bold">{data.activeProjectsCount}</span>
                                            <span className="mx-1 text-gray-400">/</span>
                                            <span className="text-emerald-700 font-bold">{data.accomplishedProjectsCount}</span>
                                        </TableCell>
                                        <TableCell className="py-3 text-center text-xs font-semibold">{data.amcsCount}</TableCell>
                                        <TableCell className="py-3 text-center text-xs font-bold">{data.inspectionsCount}</TableCell>
                                        <TableCell className="py-3 text-center text-xs font-semibold">{data.generalTasksCount}</TableCell>
                                        <TableCell className="py-3 text-center text-xs font-semibold">{data.troubleshootingCount}</TableCell>
                                        <TableCell className="py-3 text-center text-xs font-semibold">{data.ticketsCount}</TableCell>
                                        <TableCell className="py-3 pr-5 text-right">
                                            <Button variant="ghost" size="sm" asChild className="h-7 text-xs font-bold text-[#2e5b3e] hover:bg-emerald-50">
                                                <Link href={`/reports/by-client/${data.clientId}?startDate=${startDate}&endDate=${endDate}`}>
                                                    <Eye className="h-3.5 w-3.5 mr-1.5" />
                                                    View Full Audit
                                                </Link>
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow>
                                        <TableCell colSpan={9} className="text-center py-10">
                                            <div className="flex flex-col items-center justify-center space-y-2">
                                                <Building2 className="h-6 w-6 text-gray-300" />
                                                <p className="text-xs font-bold text-gray-700">No client transactions found</p>
                                                <p className="text-[11px] text-gray-400">Adjust the date range or client filter to view audit results.</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
