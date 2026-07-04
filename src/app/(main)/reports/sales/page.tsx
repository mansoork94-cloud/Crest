
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { ArrowLeft, Search, PhoneCall, Mail, MessageSquare, Video, MapPin, FileText, TrendingUp } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { FollowUp } from '@/lib/types';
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

const chartConfig = {
  count: {
    label: "Follow-ups",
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

export default function SalesReportPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
    const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [searchTerm, setSearchTerm] = useState('');

    const followUpsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'follow-ups') : null), [firestore]);
    const { data: followUps, isLoading } = useCollection<FollowUp>(followUpsCollection);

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

        const filtered = followUps.filter(f => 
            f.createdAt && isWithinInterval(new Date(f.createdAt), range)
        );

        const total = filtered.length;
        const awarded = filtered.filter(f => f.status === 'Awarded').length;
        const cancelled = filtered.filter(f => f.status === 'Cancelled').length;
        const inProgress = filtered.filter(f => f.status === 'In Progress').length;
        
        const conversionRate = (awarded + cancelled) > 0 
            ? ((awarded / (awarded + cancelled)) * 100).toFixed(1) 
            : '0';

        const typesMap: Record<string, number> = {};
        filtered.forEach(f => {
            typesMap[f.type] = (typesMap[f.type] || 0) + 1;
        });

        const chartData = Object.entries(typesMap).map(([name, count]) => ({
            name,
            count
        })).sort((a, b) => b.count - a.count);

        return {
            total,
            awarded,
            cancelled,
            inProgress,
            conversionRate,
            chartData,
            list: filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        };
    }, [followUps, startDate, endDate]);

    const filteredList = useMemo(() => {
        if (!reportData) return [];
        if (!searchTerm) return reportData.list;
        const lower = searchTerm.toLowerCase();
        return reportData.list.filter(f => 
            f.title.toLowerCase().includes(lower) ||
            (f.leadName || '').toLowerCase().includes(lower) ||
            (f.companyName || '').toLowerCase().includes(lower) ||
            (f.assignedToName || '').toLowerCase().includes(lower)
        );
    }, [reportData, searchTerm]);

    if (isLoading) return <Skeleton className="h-screen w-full" />;

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center mb-6">
                <Button variant="ghost" onClick={() => router.back()}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
                <div className="flex items-center gap-4">
                    <div className="grid gap-1">
                        <Label htmlFor="start" className="text-[10px] uppercase font-bold text-muted-foreground text-right">From Date</Label>
                        <Input id="start" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-9 w-40" />
                    </div>
                    <div className="grid gap-1">
                        <Label htmlFor="end" className="text-[10px] uppercase font-bold text-muted-foreground text-right">To Date</Label>
                        <Input id="end" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-9 w-40" />
                    </div>
                </div>
            </div>

            <div className="grid gap-4 md:grid-cols-4">
                <Card className="bg-primary/5 border-primary/20">
                    <CardHeader className="pb-2">
                        <CardDescription className="text-[10px] font-black uppercase tracking-widest text-primary">Total Activities</CardDescription>
                        <CardTitle className="text-3xl font-black">{reportData?.total || 0}</CardTitle>
                    </CardHeader>
                </Card>
                <Card className="bg-green-50 border-green-200">
                    <CardHeader className="pb-2">
                        <CardDescription className="text-[10px] font-black uppercase tracking-widest text-green-600">Awarded Deals</CardDescription>
                        <CardTitle className="text-3xl font-black text-green-700">{reportData?.awarded || 0}</CardTitle>
                    </CardHeader>
                </Card>
                <Card className="bg-red-50 border-red-200">
                    <CardHeader className="pb-2">
                        <CardDescription className="text-[10px] font-black uppercase tracking-widest text-red-600">Cancelled/Lost</CardDescription>
                        <CardTitle className="text-3xl font-black text-red-700">{reportData?.cancelled || 0}</CardTitle>
                    </CardHeader>
                </Card>
                <Card className="bg-blue-50 border-blue-200">
                    <CardHeader className="pb-2">
                        <CardDescription className="text-[10px] font-black uppercase tracking-widest text-blue-600">Conversion Rate</CardDescription>
                        <CardTitle className="text-3xl font-black text-blue-700">{reportData?.conversionRate || 0}%</CardTitle>
                    </CardHeader>
                </Card>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
                <Card className="md:col-span-1">
                    <CardHeader>
                        <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                            <TrendingUp className="h-4 w-4 text-primary" />
                            Activity Mix
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="h-[300px]">
                        <ChartContainer config={chartConfig} className="h-full w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={reportData?.chartData || []} layout="vertical" margin={{ left: 10, right: 30 }}>
                                    <CartesianGrid horizontal={false} strokeDasharray="3 3" opacity={0.2} />
                                    <XAxis type="number" hide />
                                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700 }} width={80} />
                                    <ChartTooltip content={<ChartTooltipContent />} />
                                    <Bar dataKey="count" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]}>
                                        {reportData?.chartData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={`hsl(var(--primary) / ${1 - (index * 0.15)})`} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartContainer>
                    </CardContent>
                </Card>

                <Card className="md:col-span-2">
                    <CardHeader>
                        <div className="flex justify-between items-center">
                            <div>
                                <CardTitle className="text-sm font-black uppercase tracking-widest">Activity Audit Log</CardTitle>
                                <CardDescription>Tracking {filteredList.length} interactions.</CardDescription>
                            </div>
                            <div className="relative w-full max-w-[240px]">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input placeholder="Search within log..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-8 h-9" />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader className="bg-muted/50">
                                <TableRow>
                                    <TableHead className="font-bold">Date</TableHead>
                                    <TableHead className="font-bold">Type</TableHead>
                                    <TableHead className="font-bold">Client / Company</TableHead>
                                    <TableHead className="font-bold">Staff</TableHead>
                                    <TableHead className="font-bold">Status</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredList.length > 0 ? (
                                    filteredList.map(f => (
                                        <TableRow key={f.id} className="cursor-pointer hover:bg-muted/30" onClick={() => router.push(`/follow-up/${f.id}/edit`)}>
                                            <TableCell className="text-xs whitespace-nowrap">{format(new Date(f.createdAt), 'MMM dd, yyyy')}</TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground uppercase">
                                                    {typeIcons[f.type]}
                                                    {f.type}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-col">
                                                    <span className="font-bold text-xs">{f.leadName || '---'}</span>
                                                    <span className="text-[10px] text-muted-foreground uppercase">{f.companyName}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs font-medium">{f.assignedToName}</TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className={cn("h-5 text-[8px] font-black uppercase border-dashed", statusStyles[f.status])}>
                                                    {f.status}
                                                </Badge>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center h-48 text-muted-foreground italic">
                                            No sales activity found for this period.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            <footer className="text-center py-10 opacity-30">
                <p className="text-[10px] uppercase font-black tracking-[0.4em] text-muted-foreground">Crest CRM Analytics | Conversion Audit V2.0</p>
            </footer>
        </div>
    );
}
