'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';

import { useMemo, useState } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Client } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Building, Search, ArrowRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';

export default function CompaniesPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const [searchTerm, setSearchTerm] = useState('');

    const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
    const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

    const companies = useMemo(() => {
        if (!clients) return [];
        const uniqueCompanies = new Map<string, { name: string, clientCount: number }>();
        
        clients.forEach(client => {
            if (client.companyName) {
                const existing = uniqueCompanies.get(client.companyName);
                if (existing) {
                    existing.clientCount += 1;
                } else {
                    uniqueCompanies.set(client.companyName, { name: client.companyName, clientCount: 1 });
                }
            }
        });

        const list = Array.from(uniqueCompanies.values());
        
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            return list.filter(c => c.name.toLowerCase().includes(lower));
        }
        
        return list.sort((a, b) => a.name.localeCompare(b.name));
    }, [clients, searchTerm]);

    const isLoading = isAuthLoading || isClientsLoading;

    if (isLoading) {
        return <div className="p-8"><Skeleton className="h-screen w-full" /></div>;
    }

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title="Companies"
                subtitle="View all unique companies associated with your enterprise clients."
            />
            
            <Card>
                <CardHeader>
                    <CardTitle>Company Directory</CardTitle>
                    <CardDescription>View all unique companies associated with your clients.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center py-4">
                        <div className="relative w-full max-w-sm">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search companies..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-8"
                            />
                        </div>
                    </div>
                    
                    <div className="rounded-md border overflow-hidden">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Company Name</TableHead>
                                    <TableHead>Associated Clients</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {companies.length > 0 ? (
                                    companies.map(company => (
                                        <TableRow key={company.name}>
                                            <TableCell className="font-bold">{company.name}</TableCell>
                                            <TableCell>{company.clientCount}</TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="sm" onClick={() => router.push(`/clients?searchTerm=${encodeURIComponent(company.name)}`)}>
                                                    View Clients <ArrowRight className="ml-2 h-4 w-4" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={3} className="text-center h-24 text-muted-foreground italic">
                                            No companies found.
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
