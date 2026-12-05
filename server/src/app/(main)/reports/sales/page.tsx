'use client';

import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { ArrowLeft, Search, PhoneCall, Mail, MessageSquare, Video, MapPin, FileText, TrendingUp, Printer, FilterX, ChevronLeft, CheckCircle2, Building, User, Info, Activity, Clock } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { FollowUp, CompanyProfile, FollowUpStatus } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const statusStyles: Record<string, string> = {
    'In Progress': 'bg-yellow-100 text-yellow-800 border-yellow-200',
    'Awarded': 'bg-green-100 text-green-800 border-green-200',
    'Cancelled': 'bg-red-100 text-red-800 border-red-200',
};

const typeIcons: Record<string, React.ReactNode> = {
    Call: <PhoneCall className="h-3 w-3" />,
    Email: <Mail className="h-3 w-3" />,
    WhatsApp: <MessageSquare className="h-3 w-3" />,
    Meeting: <Video className="h-3 w-3" />,
    Visit: <MapPin className="h-3 w-3" />,
    Other: <FileText className="h-3 w-3" />,
};

const followUpStatuses: FollowUpStatus[] = ['In Progress', 'Awarded', 'Cancelled'];

export default function SalesReportPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [searchTerm, setSearchTerm] = useState('');
    const [companyFilter, setCompanyFilter] = useState<string>('all');
    const [clientFilter, setClientFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [isPreviewMode, setIsPreviewMode] = useState(false);

    const followUpsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'follow-ups') : null), [firestore]);
    const { data: followUps, isLoading: isFollowUpsLoading } = useCollection<FollowUp>(followUpsCollection);

    const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
    const { data: companyProfile, isLoading: isCompanyLoading } = useDoc<CompanyProfile>(companyProfileRef);

    const uniqueCompanyNames = useMemo(() => {
        if (!followUps) return [];
        const names = followUps.map(f => f.companyName).filter(Boolean) as string[];
        return [...new Set(names)].sort();
    }, [followUps]);

    const uniqueClientNames = useMemo(() => {
        if (!followUps) return [];
        let filtered = followUps;
        if (companyFilter !== 'all') {
            filtered = filtered.filter(f => f.companyName === companyFilter);
        }
        const names = filtered.map(f => f.leadName).filter(Boolean) as string[];
        return [...new Set(names)].sort();
    }, [followUps, companyFilter]);

    const reportData = useMemo(() => {
        if (!followUps || !startDate || !endDate) return null;

        let range: { start: Date, end: Date };
        try {
            const start = startOfDay(new Date(startDate));
            const end = endOfDay(new Date(endDate));
            if (start > end) return null;
            range = { start, end };
        } catch (e) {
            return null;
        }

        let filtered = followUps.filter(f => 
            f.createdAt && isWithinInterval(new Date(f.createdAt), range)
        );

        if (companyFilter !== 'all') {
            filtered = filtered.filter(f => f.companyName === companyFilter);
        }

        if (clientFilter !== 'all') {
            filtered = filtered.filter(f => f.leadName === clientFilter);
        }

        if (statusFilter !== 'all') {
            filtered = filtered.filter(f => f.status === statusFilter);
        }

        const total = filtered.length;
        const awarded = filtered.filter(f => f.status === 'Awarded').length;
        const cancelled = filtered.filter(f => f.status === 'Cancelled').length;
        const inProgress = filtered.filter(f => f.status === 'In Progress').length;
        
        const conversionRate = (awarded + cancelled) > 0 
            ? ((awarded / (awarded + cancelled)) * 100).toFixed(1) 
            : '0';

        return {
            total,
            awarded,
            cancelled,
            inProgress,
            conversionRate,
            list: filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        };
    }, [followUps, startDate, endDate, companyFilter, clientFilter, statusFilter]);

    const filteredList = useMemo(() => {
        if (!reportData) return [];
        if (!searchTerm) return reportData.list;
        const lower = searchTerm.toLowerCase();
        return reportData.list.filter(f => 
            f.title.toLowerCase().includes(lower) ||
            (f.notes || '').toLowerCase().includes(lower) ||
            (f.leadName || '').toLowerCase().includes(lower) ||
            (f.companyName || '').toLowerCase().includes(lower) ||
            (f.enquiryTitle || '').toLowerCase().includes(lower) ||
            (f.assignedToName || '').toLowerCase().includes(lower)
        );
    }, [reportData, searchTerm]);

    const handleClearFilters = () => {
        setStartDate(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
        setEndDate(format(new Date(), 'yyyy-MM-dd'));
        setSearchTerm('');
        setCompanyFilter('all');
        setClientFilter('all');
        setStatusFilter('all');
    };

    const isLoading = isFollowUpsLoading || isCompanyLoading;

    if (isLoading) return <Skeleton className="h-screen w-full" />;

    if (isPreviewMode && reportData) {
        const hasActiveFilters = companyFilter !== 'all' || clientFilter !== 'all' || statusFilter !== 'all';

        return (
            <div className="max-w-6xl mx-auto space-y-6">
                <div className="flex justify-between items-center mb-6 print:hidden">
                    <Button variant="ghost" onClick={() => setIsPreviewMode(false)}>
                        <ChevronLeft className="mr-2 h-4 w-4" />
                        Back to Filters
                    </Button>
                    <Button onClick={() => window.print()} className="gap-2">
                        <Printer className="mr-2 h-4 w-4" />
                        Print Document
                    </Button>
                </div>

                <style type="text/css" media="print">
                {`
                    @page { size: portrait; margin: 10mm; }
                    body { font-size: 8.5pt; background: white !important; color: black !important; -webkit-print-color-adjust: exact; line-height: 1.1; }
                    .print-header { display: block !important; margin-bottom: 5mm; }
                    .no-print, .print-hide { display: none !important; }
                    main { padding: 0 !important; overflow: visible !important; }
                    .card { border: none !important; box-shadow: none !important; }
                    .card-header { padding: 0 !important; margin-bottom: 5mm; }
                    .card-content { padding: 0 !important; }
                    table { width: 100% !important; border-collapse: collapse !important; border: 1px solid #eee !important; }
                    th, td { border: 1px solid #eee !important; padding: 4px 6px !important; text-align: left !important; }
                    th { background-color: #f8fafc !important; color: #475569 !important; font-weight: 900 !important; text-transform: uppercase !important; font-size: 7pt !important; letter-spacing: 0.05em; }
                    .text-primary { color: hsl(var(--primary)) !important; }
                    .kpi-container { grid-template-columns: repeat(4, 1fr) !important; gap: 4px !important; display: grid !important; }
                    .kpi-card { border: 1px solid #eee !important; border-radius: 4px !important; padding: 8px !important; text-align: center !important; }
                `}
                </style>

                <div className="print-header border-b-2 pb-6 mb-8 flex justify-between items-start">
                    <div className="flex items-center gap-4">
                        {companyProfile?.logoUrl && (
                            <img src={companyProfile.logoUrl} alt="Logo" className="h-14 w-auto object-contain" />
                        )}
                        <div>
                            <h1 className="text-xl font-black font-headline uppercase text-primary leading-none">{companyProfile?.name}</h1>
                            <p className="text-[8pt] text-muted-foreground mt-1">{companyProfile?.address}</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <h2 className="text-lg font-black uppercase tracking-tighter text-foreground/80">Sales Audit Protocol</h2>
                        <p className="text-[7pt] font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            Period: {format(new Date(startDate), 'PPP')} – {format(new Date(endDate), 'PPP')}
                        </p>
                        {hasActiveFilters && (
                            <div className="mt-2 flex flex-col items-end gap-0.5">
                                <p className="text-[6pt] font-black uppercase text-muted-foreground tracking-tighter">Audit Scope:</p>
                                <div className="flex gap-2 text-[7pt] font-bold text-primary">
                                    {companyFilter !== 'all' && <span>Org: {companyFilter}</span>}
                                    {clientFilter !== 'all' && <span>Client: {clientFilter}</span>}
                                    {statusFilter !== 'all' && <span>Status: {statusFilter}</span>}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="kpi-container grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                    <div className="kpi-card bg-muted/5">
                        <p className="text-[7pt] font-black uppercase text-muted-foreground tracking-widest leading-none mb-1">Total Activities</p>
                        <p className="text-xl font-black">{reportData.total}</p>
                    </div>
                    <div className="kpi-card bg-green-50/30">
                        <p className="text-[7pt] font-black uppercase text-green-600 tracking-widest leading-none mb-1">Awarded</p>
                        <p className="text-xl font-black text-green-700">{reportData.awarded}</p>
                    </div>
                    <div className="kpi-card bg-blue-50/30">
                        <p className="text-[7pt] font-black uppercase text-blue-600 tracking-widest leading-none mb-1">In Progress</p>
                        <p className="text-xl font-black text-blue-700">{reportData.inProgress}</p>
                    </div>
                    <div className="kpi-card bg-primary/5">
                        <p className="text-[7pt] font-black uppercase text-primary tracking-widest leading-none mb-1">Conversion</p>
                        <p className="text-xl font-black text-primary">{reportData.conversionRate}%</p>
                    </div>
                </div>

                <div className="space-y-4">
                    <div className="flex items-center gap-2 border-b-2 border-primary/20 pb-1">
                        <FileText className="h-4 w-4 text-primary" />
                        <h3 className="text-[9pt] font-black uppercase tracking-widest text-primary">Detailed Sales Activity Audit</h3>
                    </div>
                    <table className="w-full">
                        <thead>
                            <tr>
                                <th className="w-[80px]">Date</th>
                                <th className="w-[150px]">Company Name</th>
                                <th className="w-[120px]">Client Name</th>
                                <th>Activity Note</th>
                                <th className="w-[100px]">Method</th>
                                <th className="w-[80px]">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredList.map(f => (
                                <tr key={f.id} className="hover:bg-muted/5 transition-colors">
                                    <td className="text-[8pt] whitespace-nowrap">{format(new Date(f.createdAt), 'MMM dd, yyyy')}</td>
                                    <td className="text-[8pt] font-bold text-primary">{f.companyName || '---'}</td>
                                    <td className="text-[8pt] font-medium">{f.leadName}</td>
                                    <td className="text-[8pt] italic text-slate-700 leading-tight">{f.notes || '---'}</td>
                                    <td className="text-[7pt] font-black uppercase text-muted-foreground">{f.type}</td>
                                    <td className="text-[7pt] font-black uppercase text-right">{f.status}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="hidden print:block mt-16 pt-10 border-t border-dashed text-center opacity-30">
                    <p className="text-[6pt] text-slate-500 italic uppercase tracking-[0.4em] font-black">
                        Generated via Crest Project Solutions | End of Internal Audit Log
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title="Sales Audit"
                subtitle="Enquiries, follow-ups, pipeline status, and sales conversion metrics."
                badge={`${filteredList.length} Interactions`}
                icon={<TrendingUp className="h-5 w-5" />}
                actions={
                    <>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.back()}
                            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 text-xs font-bold gap-1.5"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Back
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleClearFilters}
                            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 text-xs font-bold gap-1.5"
                        >
                            <FilterX className="h-3.5 w-3.5" />
                            Reset Matrix
                        </Button>
                        <Button
                            size="sm"
                            onClick={() => setIsPreviewMode(true)}
                            className="bg-white text-[#1d442d] hover:bg-emerald-50 rounded-xl h-9 text-xs font-bold gap-1.5 shadow-xs"
                        >
                            <Printer className="h-3.5 w-3.5" />
                            Generate Document
                        </Button>
                    </>
                }
            />

            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Total Logs"
                    value={reportData?.total || 0}
                    icon={<FileText className="h-4.5 w-4.5" />}
                    valueClassName="text-[#2e5b3e]"
                />
                <MatrixKpiCard
                    label="Awarded"
                    value={reportData?.awarded || 0}
                    icon={<CheckCircle2 className="h-4.5 w-4.5" />}
                    valueClassName="text-emerald-700"
                    iconBgClassName="bg-emerald-50 text-emerald-600"
                />
                <MatrixKpiCard
                    label="In Progress"
                    value={reportData?.inProgress || 0}
                    icon={<Clock className="h-4.5 w-4.5" />}
                    valueClassName="text-blue-700"
                    iconBgClassName="bg-blue-50 text-blue-600"
                />
                <MatrixKpiCard
                    label="Success Rate"
                    value={`${reportData?.conversionRate || 0}%`}
                    icon={<TrendingUp className="h-4.5 w-4.5" />}
                    valueClassName="text-purple-700"
                    iconBgClassName="bg-purple-50 text-purple-600"
                />
            </MatrixKpiGrid>

            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                            <Activity className="h-4.5 w-4.5" />
                        </div>
                        Audit Configuration
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-4 sm:p-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
                        <div className="grid gap-1.5">
                            <Label htmlFor="start" className="text-[11px] font-bold uppercase tracking-wider text-gray-500">From Date</Label>
                            <Input id="start" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-9 rounded-lg text-xs" />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="end" className="text-[11px] font-bold uppercase tracking-wider text-gray-500">To Date</Label>
                            <Input id="end" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-9 rounded-lg text-xs" />
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Company</Label>
                            <Select value={companyFilter} onValueChange={(val) => { setCompanyFilter(val); setClientFilter('all'); }}>
                                <SelectTrigger className="h-9 rounded-lg text-xs">
                                    <SelectValue placeholder="All Companies" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Companies</SelectItem>
                                    {uniqueCompanyNames.map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Client</Label>
                            <Select value={clientFilter} onValueChange={setClientFilter}>
                                <SelectTrigger className="h-9 rounded-lg text-xs">
                                    <SelectValue placeholder="All Clients" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Clients</SelectItem>
                                    {uniqueClientNames.map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Status</Label>
                            <Select value={statusFilter} onValueChange={setStatusFilter}>
                                <SelectTrigger className="h-9 rounded-lg text-xs">
                                    <SelectValue placeholder="All Statuses" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Statuses</SelectItem>
                                    {followUpStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="relative w-full">
                            <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">Quick Filter</Label>
                            <Search className="absolute left-3 top-8 h-3.5 w-3.5 text-gray-400" />
                            <Input placeholder="Filter list..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-9 h-9 rounded-lg text-xs" />
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                <Activity className="h-4.5 w-4.5" />
                            </div>
                            <div>
                                <CardTitle className="text-base font-bold text-gray-900">Detailed Activity Audit</CardTitle>
                                <CardDescription className="text-xs text-gray-500">Showing {filteredList.length} unique interactions</CardDescription>
                            </div>
                        </div>
                        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
                            <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto overflow-x-auto justify-start">
                                <TabsTrigger value="all" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 transition-all">
                                    All
                                </TabsTrigger>
                                {followUpStatuses.map(s => (
                                    <TabsTrigger key={s} value={s} className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 transition-all">
                                        {s}
                                    </TabsTrigger>
                                ))}
                            </TabsList>
                        </Tabs>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                <TableRow className="hover:bg-transparent border-none">
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4">Interaction Date</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Company Context</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Client / Lead</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Activity Note</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Method</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-right pr-5">Resolution Status</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredList.length > 0 ? (
                                    filteredList.map(f => (
                                        <TableRow key={f.id} className="border-b border-gray-100/80 cursor-pointer hover:bg-[#f8fbf9] transition-colors group" onClick={() => router.push(`/follow-up/${f.id}/edit`)}>
                                            <TableCell className="py-3 pl-4 text-xs font-semibold text-gray-600">{format(new Date(f.createdAt), 'MMM dd, yyyy')}</TableCell>
                                            <TableCell className="py-3">
                                                <div className="flex items-center gap-1.5">
                                                    <Building className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                                                    <span className="font-bold text-xs text-gray-900">{f.companyName || 'N/A'}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-3">
                                                <div className="flex items-center gap-1.5">
                                                    <User className="h-3.5 w-3.5 text-[#52ab76] shrink-0" />
                                                    <span className="font-semibold text-xs text-gray-800">{f.leadName}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-3 text-xs italic text-gray-500 max-w-[220px] truncate group-hover:text-[#2e5b3e] transition-colors">{f.notes || '---'}</TableCell>
                                            <TableCell className="py-3 text-center">
                                                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-gray-50 text-[10px] font-bold uppercase text-gray-700 border border-gray-200">
                                                    {typeIcons[f.type]}
                                                    {f.type}
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-3 pr-5 text-right">
                                                <Badge variant="outline" className={cn("h-5 px-2.5 text-[10px] font-bold uppercase rounded-full", statusStyles[f.status])}>
                                                    {f.status}
                                                </Badge>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={6} className="text-center py-12 text-gray-500 italic">
                                            <div className="flex flex-col items-center gap-2">
                                                <Search className="h-6 w-6 text-gray-300" />
                                                <p className="text-xs font-bold text-gray-700">No activity detected</p>
                                                <p className="text-[11px] text-gray-400">Adjust your filters to scan a wider period or different accounts.</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
                <CardFooter className="bg-[#fafcfb] py-3 px-5 border-t border-gray-100">
                    <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                        <Info className="h-3.5 w-3.5 text-[#52ab76]" /> Audit integrity verified for current session
                    </p>
                </CardFooter>
            </Card>
        </div>
    );
}
