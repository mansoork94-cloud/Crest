'use client';

import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';

import { useMemo, useState } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Client } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Building, Search, ArrowRight, Users } from 'lucide-react';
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
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-28 w-full rounded-2xl" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[1, 2].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
                </div>
                <Skeleton className="h-80 w-full rounded-xl" />
            </div>
        );
    }

    const totalClientsCount = companies.reduce((sum, c) => sum + c.clientCount, 0);

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title="Companies"
                subtitle="View all unique companies associated with your enterprise clients."
                badge={`${companies.length} Companies`}
                icon={<Building className="h-5 w-5" />}
            />

            <MatrixKpiGrid className="lg:grid-cols-2">
                <MatrixKpiCard
                    label="Unique Companies"
                    value={companies.length}
                    icon={<Building className="h-4.5 w-4.5" />}
                />
                <MatrixKpiCard
                    label="Associated Clients"
                    value={totalClientsCount}
                    valueClassName="text-[#2e5b3e]"
                    iconBgClassName="bg-[#edf6f0] text-[#2e5b3e]"
                    icon={<Users className="h-4.5 w-4.5" />}
                />
            </MatrixKpiGrid>
            
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <CardTitle className="text-base font-bold text-gray-900">Company Directory</CardTitle>
                            <CardDescription className="text-xs text-gray-500">View all unique companies associated with your clients.</CardDescription>
                        </div>
                        <div className="relative w-full sm:w-64">
                            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                            <Input
                                placeholder="Search companies..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                            />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                <TableRow className="hover:bg-transparent border-none">
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-5">Company Name</TableHead>
                                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Associated Clients</TableHead>
                                    <TableHead className="text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {companies.length > 0 ? (
                                    companies.map(company => (
                                        <TableRow key={company.name} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                            <TableCell className="font-bold text-sm text-gray-900 pl-5">{company.name}</TableCell>
                                            <TableCell className="text-xs font-medium text-gray-700">{company.clientCount}</TableCell>
                                            <TableCell className="text-right pr-5">
                                                <Button variant="ghost" size="sm" onClick={() => router.push(`/clients?searchTerm=${encodeURIComponent(company.name)}`)} className="text-xs font-semibold text-[#2e5b3e] hover:bg-emerald-50">
                                                    View Clients <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={3} className="text-center h-24 text-muted-foreground italic text-xs">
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
