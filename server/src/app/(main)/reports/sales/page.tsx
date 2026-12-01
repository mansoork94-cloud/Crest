'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { ArrowLeft, Search, PhoneCall, Mail, MessageSquare, Video, MapPin, FileText, TrendingUp, Printer, FilterX, ChevronLeft, CheckCircle2, Building, User, Info, Activity, Clock } from 'lucide-react';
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
        <div className="space-y-6 pb-20">
            <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" onClick={() => router.back()}>
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <h1 className="text-3xl font-headline font-black text-primary tracking-tight">Sales Audit</h1>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={handleClearFilters} size="sm" className="h-9 px-4">
                        <FilterX className="h-4 w-4 mr-2" />
                        Reset Matrix
                    </Button>
                    <Button onClick={() => setIsPreviewMode(true)} className="gap-2 h-9 px-6 shadow-md">
                        <Printer className="h-4 w-4" />
                        Generate Document
                    </Button>
                </div>
            </div>

            <Card className="border-primary/10 shadow-sm">
                <CardHeader className="bg-primary/5 py-4">
                    <div className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        <CardTitle className="text-sm font-black uppercase tracking-[0.2em] text-foreground/80">Audit Configuration</CardTitle>
                    </div>
                </CardHeader>
                <CardContent className="pt-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
                        <div className="grid gap-2">
                            <Label htmlFor="start" className="text-[10px] uppercase font-black text-muted-foreground">From Date</Label>
                            <Input id="start" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-9 bg-background font-medium" />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="end" className="text-[10px] uppercase font-black text-muted-foreground">To Date</Label>
                            <Input id="end" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-9 bg-background font-medium" />
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-[10px] uppercase font-black text-muted-foreground">Company</Label>
                            <Select value={companyFilter} onValueChange={(val) => { setCompanyFilter(val); setClientFilter('all'); }}>
                                <SelectTrigger className="h-9">
                                    <SelectValue placeholder="All Companies" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Companies</SelectItem>
                                    {uniqueCompanyNames.map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-[10px] uppercase font-black text-muted-foreground">Client</Label>
                            <Select value={clientFilter} onValueChange={setClientFilter}>
                                <SelectTrigger className="h-9">
                                    <SelectValue placeholder="All Clients" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Clients</SelectItem>
                                    {uniqueClientNames.map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-[10px] uppercase font-black text-muted-foreground">Status</Label>
                            <Select value={statusFilter} onValueChange={setStatusFilter}>
                                <SelectTrigger className="h-9">
                                    <SelectValue placeholder="All Statuses" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Statuses</SelectItem>
                                    {followUpStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="relative w-full">
                            <Label className="text-[10px] uppercase font-black text-muted-foreground mb-2 block">Quick Filter</Label>
                            <Search className="absolute left-2.5 top-8 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Filter list..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-8 h-9" />
                        </div>
                    </div>
                </CardContent>
            </Card>

            <div className="grid gap-4 md:grid-cols-4">
                {[
                    { label: 'Total Logs', val: reportData?.total || 0, icon: <FileText className="h-3.5 w-3.5" />, color: 'bg-primary/5 text-primary' },
                    { label: 'Awarded', val: reportData?.awarded || 0, icon: <CheckCircle2 className="h-3.5 w-3.5" />, color: 'bg-green-50 text-green-700' },
                    { label: 'In Progress', val: reportData?.inProgress || 0, icon: <Clock className="h-3.5 w-3.5" />, color: 'bg-blue-50 text-blue-700' },
                    { label: 'Success Rate', val: `${reportData?.conversionRate || 0}%`, icon: <TrendingUp className="h-3.5 w-3.5" />, color: 'bg-primary/10 text-primary border-primary/20' }
                ].map((kpi, i) => (
                    <Card key={i} className={cn("shadow-none border-none", kpi.color)}>
                        <CardHeader className="p-4 pb-2">
                            <CardDescription className="text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 opacity-70">
                                {kpi.icon} {kpi.label}
                            </CardDescription>
                            <CardTitle className="text-2xl font-black">{kpi.val}</CardTitle>
                        </CardHeader>
                    </Card>
                ))}
            </div>

            <Card className="shadow-lg border-primary/5">
                <CardHeader className="border-b bg-muted/20">
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                            <div className="h-8 w-8 bg-primary rounded flex items-center justify-center text-primary-foreground">
                                <Activity className="h-4 w-4" />
                            </div>
                            <div>
                                <CardTitle className="text-lg font-black uppercase tracking-tight">Detailed Activity Audit</CardTitle>
                                <CardDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Showing {filteredList.length} unique interactions</CardDescription>
                            </div>
                        </div>
                        <Badge variant="outline" className="h-6 font-black uppercase tracking-tighter bg-background">Record Log V4.2</Badge>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="rounded-md overflow-hidden">
                        <Table>
                            <TableHeader>
                                <TableRow className="h-12">
                                    <TableHead className="font-black uppercase text-[10px] px-6">Interaction Date</TableHead>
                                    <TableHead className="font-black uppercase text-[10px]">Company Context</TableHead>
                                    <TableHead className="font-black uppercase text-[10px]">Client / Lead</TableHead>
                                    <TableHead className="font-black uppercase text-[10px]">Activity Note</TableHead>
                                    <TableHead className="font-black uppercase text-[10px] text-center">Method</TableHead>
                                    <TableHead className="font-black uppercase text-[10px] text-right px-6">Resolution Status</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredList.length > 0 ? (
                                    filteredList.map(f => (
                                        <TableRow key={f.id} className="cursor-pointer hover:bg-primary/5 transition-colors h-14 group" onClick={() => router.push(`/follow-up/${f.id}/edit`)}>
                                            <TableCell className="px-6 text-xs font-bold text-muted-foreground">{format(new Date(f.createdAt), 'MMM dd, yyyy')}</TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <Building className="h-3.5 w-3.5 text-primary opacity-40" />
                                                    <span className="font-black text-xs text-foreground/80">{f.companyName || 'N/A'}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <User className="h-3.5 w-3.5 text-primary opacity-40" />
                                                    <span className="font-bold text-xs">{f.leadName}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs italic text-muted-foreground max-w-[200px] truncate group-hover:text-primary transition-colors">{f.notes || '---'}</TableCell>
                                            <TableCell className="text-center">
                                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-muted/50 text-[10px] font-black uppercase text-muted-foreground border">
                                                    {typeIcons[f.type]}
                                                    {f.type}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right px-6">
                                                <Badge variant="outline" className={cn("h-6 px-3 text-[9px] font-black uppercase border-dashed shadow-sm", statusStyles[f.status])}>
                                                    {f.status}
                                                </Badge>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={6} className="text-center h-64 text-muted-foreground italic">
                                            <div className="flex flex-col items-center gap-4">
                                                <div className="h-16 w-16 bg-muted rounded-full flex items-center justify-center">
                                                    <Search className="h-8 w-8 opacity-20" />
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="text-sm font-black uppercase tracking-widest">No activity detected</p>
                                                    <p className="text-xs">Adjust your filters to scan a wider period or different accounts.</p>
                                                </div>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
                <CardFooter className="bg-muted/5 py-3 px-6 border-t">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
                        <Info className="h-3 w-3" /> Audit integrity verified for current session
                    </p>
                </CardFooter>
            </Card>

            <footer className="text-center py-10 opacity-30">
                <p className="text-[10px] uppercase font-black tracking-[0.5em] text-muted-foreground">Crest CRM Analytics | High-Fidelity Data Auditor V5.0</p>
            </footer>
        </div>
    );
}
