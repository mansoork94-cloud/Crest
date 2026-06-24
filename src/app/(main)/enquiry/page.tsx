
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Search, PlusCircle, FilterX, Eye, ArrowUp, ArrowDown } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Enquiry } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { format } from 'date-fns';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

/**
 * Enquiry Management Page
 * Serves as the initial entry point for sales interests before they qualify as leads.
 */
export default function EnquiryPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const [searchTerm, setSearchTerm] = useState('');

    const enquiriesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'enquiries') : null), [firestore]);
    const { data: enquiries, isLoading } = useCollection<Enquiry>(enquiriesCollection);

    const filteredEnquiries = useMemo(() => {
        if (!enquiries) return [];
        let filtered = [...enquiries];

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            filtered = filtered.filter(e => 
                e.title.toLowerCase().includes(lower) ||
                e.prospectName.toLowerCase().includes(lower) ||
                (e.companyName || '').toLowerCase().includes(lower)
            );
        }

        return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }, [enquiries, searchTerm]);

    if (isLoading) {
        return <div className="p-8"><Skeleton className="h-screen w-full" /></div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-headline font-bold">Enquiries</h1>
                <Button asChild className="gap-2">
                    <Link href="/enquiry/new">
                        <PlusCircle className="h-4 w-4" />
                        Create an Enquiry
                    </Link>
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Search className="h-5 w-5 text-primary" />
                        Discovery Intake
                    </CardTitle>
                    <CardDescription>
                        Track initial interests, service requests, and technical discovery queries.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center gap-4 py-4">
                        <div className="relative w-full max-w-sm">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by prospect or company..."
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

                    <div className="rounded-md border overflow-hidden">
                        <Table>
                            <TableHeader className="bg-muted/50">
                                <TableRow>
                                    <TableHead className="font-bold">Date Received</TableHead>
                                    <TableHead className="font-bold">Prospect / Client</TableHead>
                                    <TableHead className="font-bold">Topic</TableHead>
                                    <TableHead className="font-bold">Priority</TableHead>
                                    <TableHead className="font-bold">Assigned To</TableHead>
                                    <TableHead className="font-bold">Status</TableHead>
                                    <TableHead className="text-right font-bold">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredEnquiries.length > 0 ? (
                                    filteredEnquiries.map(enquiry => (
                                        <TableRow 
                                            key={enquiry.id} 
                                            onClick={() => router.push(`/enquiry/${enquiry.id}`)}
                                            className="cursor-pointer"
                                        >
                                            <TableCell className="text-xs">
                                                {format(new Date(enquiry.createdAt), 'MMM dd, yyyy')}
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-col">
                                                    <span className="font-bold text-sm">{enquiry.prospectName}</span>
                                                    <span className="text-[10px] text-muted-foreground uppercase">{enquiry.companyName || 'Individual'}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-sm font-medium">{enquiry.title}</TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className={cn(
                                                    "h-5 text-[8px] font-black uppercase",
                                                    enquiry.priority === 'Urgent' ? "bg-red-50 text-red-700 border-red-200" :
                                                    enquiry.priority === 'High' ? "bg-orange-50 text-orange-700 border-orange-200" :
                                                    "bg-white"
                                                )}>
                                                    {enquiry.priority}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-xs font-medium">
                                                {enquiry.assignedToName || 'Unassigned'}
                                            </TableCell>
                                            <TableCell>
                                                <Badge className="h-5 text-[8px] font-black uppercase">
                                                    {enquiry.status}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="sm" asChild onClick={(e) => e.stopPropagation()}>
                                                    <Link href={`/enquiry/${enquiry.id}`}>
                                                        <Eye className="h-4 w-4 mr-2" />
                                                        Details
                                                    </Link>
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={7} className="text-center h-48 text-muted-foreground italic">
                                            <div className="flex flex-col items-center gap-2">
                                                <div className="bg-muted p-4 rounded-full">
                                                    <Search className="h-8 w-8 opacity-20" />
                                                </div>
                                                <p className="text-sm font-bold uppercase tracking-widest">Inflow Stream Clear</p>
                                                <p className="text-xs">No active enquiries recorded in this period.</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            <footer className="text-center py-6 opacity-30">
                <p className="text-[10px] uppercase font-black tracking-[0.3em] text-muted-foreground">Crest Sales Intelligence | Intake Module V1.0</p>
            </footer>
        </div>
    );
}
