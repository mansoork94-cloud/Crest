'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Search, PlusCircle, FilterX, Clock } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

/**
 * Enquiry Management Page
 * Serves as the initial entry point for sales interests before they qualify as leads.
 */
export default function EnquiryPage() {
    const [searchTerm, setSearchTerm] = useState('');

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-headline font-bold">Enquiries</h1>
                <Button className="gap-2">
                    <PlusCircle className="h-4 w-4" />
                    Record New Enquiry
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
                                    <TableHead className="font-bold">Inquiry Topic</TableHead>
                                    <TableHead className="font-bold">Assigned To</TableHead>
                                    <TableHead className="font-bold">Status</TableHead>
                                    <TableHead className="text-right font-bold">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center h-48 text-muted-foreground italic">
                                        <div className="flex flex-col items-center gap-2">
                                            <div className="bg-muted p-4 rounded-full">
                                                <Search className="h-8 w-8 opacity-20" />
                                            </div>
                                            <p className="text-sm font-bold uppercase tracking-widest">Inflow Stream Clear</p>
                                            <p className="text-xs">No active enquiries recorded in this period.</p>
                                        </div>
                                    </TableCell>
                                </TableRow>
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
