
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Search, PlusCircle, FilterX, PhoneForwarded, Calendar, CheckCircle2, Clock, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { FollowUp, FollowUpStatus } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { format } from 'date-fns';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const statusStyles: Record<FollowUpStatus, string> = {
    Pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Completed: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};

export default function FollowUpPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const [searchTerm, setSearchTerm] = useState('');
    const [activeTab, setActiveTab] = useState('pending');

    const followUpsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'follow-ups') : null), [firestore]);
    const { data: followUps, isLoading } = useCollection<FollowUp>(followUpsCollection);

    const filteredFollowUps = useMemo(() => {
        if (!followUps) return [];
        let filtered = [...followUps];

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            filtered = filtered.filter(f => 
                f.title.toLowerCase().includes(lower) ||
                (f.leadName || '').toLowerCase().includes(lower) ||
                (f.enquiryTitle || '').toLowerCase().includes(lower)
            );
        }

        return filtered.sort((a, b) => a.date.localeCompare(b.date));
    }, [followUps, searchTerm]);

    const { pending, completed, cancelled } = useMemo(() => {
        return {
            pending: filteredFollowUps.filter(f => f.status === 'Pending'),
            completed: filteredFollowUps.filter(f => f.status === 'Completed'),
            cancelled: filteredFollowUps.filter(f => f.status === 'Cancelled'),
        };
    }, [filteredFollowUps]);

    if (isLoading) {
        return <div className="p-8"><Skeleton className="h-screen w-full" /></div>;
    }

    const renderTable = (data: FollowUp[]) => (
        <div className="rounded-md border overflow-hidden">
            <Table>
                <TableHeader className="bg-muted/50">
                    <TableRow>
                        <TableHead className="font-bold">Scheduled Date</TableHead>
                        <TableHead className="font-bold">Type</TableHead>
                        <TableHead className="font-bold">Lead / Enquiry</TableHead>
                        <TableHead className="font-bold">Task Title</TableHead>
                        <TableHead className="font-bold">Assigned To</TableHead>
                        <TableHead className="font-bold">Status</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {data.length > 0 ? (
                        data.map(f => (
                            <TableRow 
                                key={f.id} 
                                onClick={() => router.push(`/follow-up/${f.id}/edit`)}
                                className="cursor-pointer"
                            >
                                <TableCell className="text-xs font-bold">
                                    {format(new Date(f.date), 'MMM dd, yyyy p')}
                                </TableCell>
                                <TableCell>
                                    <Badge variant="outline" className="h-5 text-[8px] font-black uppercase">
                                        {f.type}
                                    </Badge>
                                </TableCell>
                                <TableCell>
                                    <div className="flex flex-col">
                                        <span className="font-bold text-sm">{f.leadName || 'No Lead'}</span>
                                        <span className="text-[10px] text-muted-foreground uppercase truncate max-w-[150px]">{f.enquiryTitle || 'Standalone'}</span>
                                    </div>
                                </TableCell>
                                <TableCell className="text-sm font-medium">{f.title}</TableCell>
                                <TableCell className="text-xs">{f.assignedToName}</TableCell>
                                <TableCell>
                                    <Badge className={cn("h-5 text-[8px] font-black uppercase", statusStyles[f.status])}>
                                        {f.status}
                                    </Badge>
                                </TableCell>
                            </TableRow>
                        ))
                    ) : (
                        <TableRow>
                            <TableCell colSpan={6} className="text-center h-48 text-muted-foreground italic">
                                No follow-ups found in this category.
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
        </div>
    );

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-headline font-bold">Follow up</h1>
                <Button asChild className="gap-2">
                    <Link href="/follow-up/new">
                        <PlusCircle className="h-4 w-4" />
                        Create Follow up
                    </Link>
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <PhoneForwarded className="h-5 w-5 text-primary" />
                        Sales Activity Queue
                    </CardTitle>
                    <CardDescription>
                        Track and schedule follow-up actions with your prospects and active enquiries.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center gap-4 py-4">
                        <div className="relative w-full max-w-sm">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by lead, title, or organization..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-8 h-9"
                            />
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => setSearchTerm('')} className="text-muted-foreground">
                            <FilterX className="h-4 w-4 mr-2" />
                            Clear
                        </Button>
                    </div>

                    <Tabs value={activeTab} onValueChange={setActiveTab}>
                        <TabsList className="grid w-full grid-cols-3 max-w-[400px] mb-4">
                            <TabsTrigger value="pending" className="flex items-center gap-2">
                                <Clock className="h-3.5 w-3.5" /> Pending
                                <Badge variant="secondary" className="ml-1 h-4 px-1 text-[9px]">{pending.length}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="completed" className="flex items-center gap-2">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Done
                            </TabsTrigger>
                            <TabsTrigger value="cancelled" className="flex items-center gap-2">
                                <X className="h-3.5 w-3.5" /> Cancelled
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent value="pending">{renderTable(pending)}</TabsContent>
                        <TabsContent value="completed">{renderTable(completed)}</TabsContent>
                        <TabsContent value="cancelled">{renderTable(cancelled)}</TabsContent>
                    </Tabs>
                </CardContent>
            </Card>

            <footer className="text-center py-6 opacity-30">
                <p className="text-[10px] uppercase font-black tracking-[0.3em] text-muted-foreground">Crest CRM Lifecycle | Activity Module V1.0</p>
            </footer>
        </div>
    );
}
