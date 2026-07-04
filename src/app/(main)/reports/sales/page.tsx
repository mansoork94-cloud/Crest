
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { ArrowLeft, Search, PhoneCall, Mail, MessageSquare, Video, MapPin, FileText, TrendingUp, Printer, FilterX, ChevronLeft, CheckCircle2, Building } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { FollowUp, CompanyProfile, FollowUpStatus, Client } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays, isWithinInterval } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import {
  Bar,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Cell,
} from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';

const chartConfig = {
  count: {
    label: "Activities",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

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

        let range: Interval;
        try {
            const start = new Date(startDate);
            const end = new Date(endDate);
            if (start > end) return null;
            start.setHours(0, 0, 0, 0);
            end.setHours(23, 59, 59, 999);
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

        // Group by Client Name for Chart
        const clientsMap: Record<string, number> = {};
        filtered.forEach(f => {
            const clientName = f.leadName || 'Unknown Client';
            clientsMap[clientName] = (clientsMap[clientName] || 0) + 1;
        });

        const chartData = Object.entries(clientsMap).map(([name, count]) => ({
            name,
            count
        })).sort((a, b) => b.count - a.count).slice(0, 10); 

        return {
            total,
            awarded,
            cancelled,
            inProgress,
            conversionRate,
            chartData,
            list: filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        };
    }, [followUps, startDate, endDate, companyFilter, clientFilter, statusFilter]);

    const filteredList = useMemo(() => {
        if (!reportData) return [];
        if (!searchTerm) return reportData.list;
        const lower = searchTerm.toLowerCase();
        return reportData.list.filter(f => 
            f.title.toLowerCase().includes(lower) ||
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
                    body { font-size: 9pt; background: white !important; color: black !important; -webkit-print-color-adjust: exact; }
                    .print-header { display: block !important; margin-bottom: 5mm; }
                    .no-print, .print-hide { display: none !important; }
                    main { padding: 0 !important; overflow: visible !important; }
                    .card { border: none !important; box-shadow: none !important; }
                    .card-header { padding: 0 !important; margin-bottom: 5mm; }
                    .card-content { padding: 0 !important; }
                    table { width: 100% !important; border-collapse: collapse !important; border: 1px solid #ddd !important; }
                    th, td { border: 1px solid #ddd !important; padding: 4px !important; text-align: left !important; }
                    th { background-color: #f9f9f9 !important; font-weight: bold !important; font-size: 8pt !important; }
                    .text-primary { color: hsl(var(--primary)) !important; }
                `}
                </style>

                <div className="print-header border-b-2 pb-6 mb-8 flex justify-between items-start">
                    <div className="flex items-center gap-4">
                        {companyProfile?.logoUrl && (
                            <img src={companyProfile.logoUrl} alt={companyProfile.name} className="h-14 w-auto object-contain" />
                        )}
                        <div>
                            <h1 className="text-xl font-black font-headline uppercase text-primary">{companyProfile?.name}</h1>
                            <p className="text-[8pt] text-muted-foreground">{companyProfile?.address}</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <h2 className="text-lg font-black uppercase tracking-tighter">Sales Activity Report</h2>
                        <p className="text-[8pt] font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            Range: {format(new Date(startDate), 'PPP')} to {format(new Date(endDate), 'PPP')}
                        </p>
                        {companyFilter !== 'all' && (
                            <p className="text-[8pt] font-black text-primary mt-1">Company: {companyFilter}</p>
                        )}
                        {clientFilter !== 'all' && (
                            <p className="text-[8pt] font-black text-primary mt-1">Client: {clientFilter}</p>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-4 gap-4 mb-8">
                    <div className="p-4 border rounded text-center">
                        <p className="text-[7pt] font-black uppercase text-muted-foreground mb-1">Total Activities</p>
                        <p className="text-xl font-black">{reportData.total}</p>
                    </div>
                    <div className="p-4 border rounded text-center">
                        <p className="text-[7pt] font-black uppercase text-muted-foreground mb-1">Awarded Deals</p>
                        <p className="text-xl font-black text-green-600">{reportData.awarded}</p>
                    </div>
                    <div className="p-4 border rounded text-center">
                        <p className="text-[7pt] font-black uppercase text-muted-foreground mb-1">In Progress</p>
                        <p className="text-xl font-black text-blue-600">{reportData.inProgress}</p>
                    </div>
                    <div className="p-4 border rounded text-center">
                        <p className="text-[7pt] font-black uppercase text-muted-foreground mb-1">Conversion</p>
                        <p className="text-xl font-black text-primary">{reportData.conversionRate}%</p>
                    </div>
                </div>

                <div className="mb-8">
                    <h3 className="text-xs font-black uppercase tracking-widest mb-3 border-b pb-1">Top Clients by Activity</h3>
                    <div className="h-[250px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={reportData.chartData} layout="vertical" margin={{ left: 10, right: 30 }}>
                                <XAxis type="number" hide />
                                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 8, fontWeight: 700 }} width={120} />
                                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[0, 2, 2, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="space-y-2">
                    <h3 className="text-xs font-black uppercase tracking-widest mb-3 border-b pb-1">Detailed Audit Log</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Client Name</th>
                                <th>Enquiry Topic</th>
                                <th>Interaction</th>
                                <th>Assigned Staff</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredList.map(f => (
                                <tr key={f.id}>
                                    <td className="text-[8pt]">{format(new Date(f.createdAt), 'MMM dd, yyyy')}</td>
                                    <td className="text-[8pt] font-bold">{f.leadName}</td>
                                    <td className="text-[8pt] italic text-slate-600">{f.enquiryTitle || '---'}</td>
                                    <td className="text-[8pt] font-bold text-primary">{f.type}</td>
                                    <td className="text-[8pt]">{f.assignedToName}</td>
                                    <td className="text-[8pt] font-black">{f.status}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="hidden print:block mt-20 pt-10 border-t border-dashed text-center">
                    <p className="text-[7pt] text-slate-400 italic uppercase tracking-widest">
                        End of Sales Performance Document | Crest Intelligence System
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center mb-6">
                <Button variant="ghost" onClick={() => router.back()}>
                    <ArrowLeft />
                    Back
                </Button>
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={handleClearFilters} size="sm">
                        <FilterX className="h-4 w-4 mr-2" />
                        Clear All
                    </Button>
                    <Button onClick={() => setIsPreviewMode(true)} className="gap-2">
                        <FileText className="h-4 w-4" />
                        Generate Report
                    </Button>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-primary" />
                        Sales Activity & Client Performance Analytics
                    </CardTitle>
                    <CardDescription>Monitor interactions and conversion rates grouped by lead engagement.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 items-end bg-muted/20 p-4 rounded-lg border border-dashed">
                        <div className="grid gap-2">
                            <Label htmlFor="start" className="text-[10px] uppercase font-bold text-muted-foreground">From Date</Label>
                            <Input id="start" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-9" />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="end" className="text-[10px] uppercase font-bold text-muted-foreground">To Date</Label>
                            <Input id="end" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-9" />
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Company Name</Label>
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
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Client Name</Label>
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
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Status</Label>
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
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground mb-2 block">Search Intake/Topic</Label>
                            <Search className="absolute left-2.5 top-8 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Filter list..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-8 h-9" />
                        </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-4">
                        <Card className="bg-primary/5 border-primary/10 shadow-none">
                            <CardHeader className="p-4 pb-2">
                                <CardDescription className="text-[10px] font-black uppercase tracking-widest text-primary">Total Activities</CardDescription>
                                <CardTitle className="text-2xl font-black">{reportData?.total || 0}</CardTitle>
                            </CardHeader>
                        </Card>
                        <Card className="bg-green-50/50 border-green-200 shadow-none">
                            <CardHeader className="p-4 pb-2">
                                <CardDescription className="text-[10px] font-black uppercase tracking-widest text-green-600">Awarded Deals</CardDescription>
                                <CardTitle className="text-2xl font-black text-green-700">{reportData?.awarded || 0}</CardTitle>
                            </CardHeader>
                        </Card>
                        <Card className="bg-blue-50/50 border-blue-200 shadow-none">
                            <CardHeader className="p-4 pb-2">
                                <CardDescription className="text-[10px] font-black uppercase tracking-widest text-blue-600">In Progress</CardDescription>
                                <CardTitle className="text-2xl font-black text-blue-700">{reportData?.inProgress || 0}</CardTitle>
                            </CardHeader>
                        </Card>
                        <Card className="bg-primary/10 border-primary/20 shadow-none">
                            <CardHeader className="p-4 pb-2">
                                <CardDescription className="text-[10px] font-black uppercase tracking-widest text-primary">Conversion Rate</CardDescription>
                                <CardTitle className="text-2xl font-black text-primary">{reportData?.conversionRate || 0}%</CardTitle>
                            </CardHeader>
                        </Card>
                    </div>

                    <div className="grid gap-6 md:grid-cols-3">
                        <Card className="md:col-span-1 shadow-none">
                            <CardHeader className="flex flex-row items-center gap-2">
                                <Building className="h-4 w-4 text-primary" />
                                <CardTitle className="text-sm font-black uppercase tracking-widest">Lead Engagement</CardTitle>
                            </CardHeader>
                            <CardContent className="h-[300px]">
                                <ChartContainer config={chartConfig} className="h-full w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={reportData?.chartData || []} layout="vertical" margin={{ left: 10, right: 30 }}>
                                            <CartesianGrid horizontal={false} strokeDasharray="3 3" opacity={0.2} />
                                            <XAxis type="number" hide />
                                            <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 9, fontWeight: 700 }} width={100} />
                                            <ChartTooltip content={<ChartTooltipContent />} />
                                            <Bar dataKey="count" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]}>
                                                {reportData?.chartData.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={`hsl(var(--primary) / ${1 - (index * 0.1)})`} />
                                                ))}
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                </ChartContainer>
                            </CardContent>
                        </Card>

                        <Card className="md:col-span-2 shadow-none">
                            <CardHeader>
                                <CardTitle className="text-sm font-black uppercase tracking-widest">Audit Activity Feed</CardTitle>
                            </CardHeader>
                            <CardContent className="p-0">
                                <div className="rounded-md border overflow-hidden">
                                    <Table>
                                        <TableHeader className="bg-muted/50">
                                            <TableRow>
                                                <TableHead className="font-bold">Date</TableHead>
                                                <TableHead className="font-bold">Client Name</TableHead>
                                                <TableHead className="font-bold">Topic</TableHead>
                                                <TableHead className="font-bold">Interaction</TableHead>
                                                <TableHead className="font-bold text-right">Status</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredList.length > 0 ? (
                                                filteredList.map(f => (
                                                    <TableRow key={f.id} className="cursor-pointer hover:bg-muted/30" onClick={() => router.push(`/follow-up/${f.id}/edit`)}>
                                                        <TableCell className="text-xs whitespace-nowrap">{format(new Date(f.createdAt), 'MMM dd')}</TableCell>
                                                        <TableCell className="text-xs font-bold">{f.leadName || '---'}</TableCell>
                                                        <TableCell className="text-xs italic text-muted-foreground max-w-[150px] truncate">{f.enquiryTitle || '---'}</TableCell>
                                                        <TableCell>
                                                            <div className="flex items-center gap-1.5 text-[9px] font-bold text-muted-foreground uppercase">
                                                                {typeIcons[f.type]}
                                                                {f.type}
                                                            </div>
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                            <Badge variant="outline" className={cn("h-5 text-[8px] font-black uppercase border-dashed", statusStyles[f.status])}>
                                                                {f.status}
                                                            </Badge>
                                                        </TableCell>
                                                    </TableRow>
                                                ))
                                            ) : (
                                                <TableRow>
                                                    <TableCell colSpan={5} className="text-center h-48 text-muted-foreground italic">
                                                        No sales activity found for this selection.
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </CardContent>
            </Card>

            <footer className="text-center py-10 opacity-30">
                <p className="text-[10px] uppercase font-black tracking-[0.4em] text-muted-foreground">Crest CRM Analytics | Client Focus Audit V4.1</p>
            </footer>
        </div>
    );
}
