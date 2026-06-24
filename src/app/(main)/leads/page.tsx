
'use client';

import { useState, useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { SalesCompany } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { UserCheck, Search, Mail, Phone, Building, Briefcase, PlusCircle, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button, buttonVariants } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function LeadsPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const { toast } = useToast();
    
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

    const salesCompaniesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'salesCompanies') : null), [firestore]);
    const { data: leads, isLoading: isLeadsLoading } = useCollection<SalesCompany>(salesCompaniesCollection);

    const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

    const filteredLeads = useMemo(() => {
        if (!leads) return [];
        let filtered = [...leads];
        
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            filtered = filtered.filter(lead => 
                lead.clientName.toLowerCase().includes(lower) ||
                lead.name.toLowerCase().includes(lower) ||
                (lead.primaryContactDesignation || '').toLowerCase().includes(lower) ||
                (lead.email || '').toLowerCase().includes(lower)
            );
        }
        
        return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }, [leads, searchTerm]);

    const handleSelectAll = (checked: boolean | 'indeterminate') => {
        if (checked === true) {
            setSelectedIds(filteredLeads.map(l => l.id));
        } else {
            setSelectedIds([]);
        }
    };

    const handleSelect = (id: string, checked: boolean) => {
        setSelectedIds(prev => checked ? [...prev, id] : prev.filter(item => item !== id));
    };

    const handleBatchDelete = async () => {
        if (!firestore || selectedIds.length === 0) return;
        const batch = writeBatch(firestore);
        selectedIds.forEach(id => {
            batch.delete(doc(firestore, 'salesCompanies', id));
        });

        try {
            await batch.commit();
            toast({ title: 'Success', description: `${selectedIds.length} lead(s) deleted.` });
            setSelectedIds([]);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        }
        setShowBatchDeleteConfirm(false);
    };

    const isLoading = isAuthLoading || isLeadsLoading;

    if (isLoading) {
        return <div className="p-8"><Skeleton className="h-screen w-full" /></div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-headline font-bold">Leads</h1>
                <Button asChild>
                    <Link href="/sales-companies/new">
                        <PlusCircle className="mr-2 h-4 w-4" /> Add Lead
                    </Link>
                </Button>
            </div>

            {canManage && selectedIds.length > 0 && (
                <div className="flex items-center justify-between bg-muted p-2 rounded-md border animate-in fade-in slide-in-from-top-1">
                    <span className="text-sm font-medium pl-2">{selectedIds.length} item(s) selected</span>
                    <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                        <Trash2 className="mr-2 h-4 w-4" /> Delete Selected
                    </Button>
                </div>
            )}
            
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <UserCheck className="h-5 w-5 text-primary" />
                        Sales Pipeline Contacts
                    </CardTitle>
                    <CardDescription>Manage individual prospects and primary stakeholders in the sales cycle.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center py-4">
                        <div className="relative w-full max-w-sm">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by lead name, company, designation..."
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
                                    {canManage && (
                                        <TableHead className="w-[50px] px-4">
                                            <Checkbox 
                                                checked={filteredLeads.length > 0 && selectedIds.length === filteredLeads.length}
                                                onCheckedChange={handleSelectAll}
                                            />
                                        </TableHead>
                                    )}
                                    <TableHead>Lead Client Name</TableHead>
                                    <TableHead>Company</TableHead>
                                    <TableHead>Designation</TableHead>
                                    <TableHead>Sector</TableHead>
                                    <TableHead>Contact Information</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredLeads.length > 0 ? (
                                    filteredLeads.map(lead => (
                                        <TableRow key={lead.id} data-state={selectedIds.includes(lead.id) ? "selected" : ""} className="group">
                                            {canManage && (
                                                <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                                                    <Checkbox 
                                                        checked={selectedIds.includes(lead.id)} 
                                                        onCheckedChange={(v) => handleSelect(lead.id, !!v)} 
                                                    />
                                                </TableCell>
                                            )}
                                            <TableCell className="font-bold">
                                                <div className="flex items-center gap-2">
                                                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-black text-xs">
                                                        {lead.clientName.charAt(0)}
                                                    </div>
                                                    {lead.clientName}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-1.5 text-muted-foreground">
                                                    <Building className="h-3.5 w-3.5" />
                                                    {lead.name}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-1.5 text-xs">
                                                    <Briefcase className="h-3.5 w-3.5 opacity-50" />
                                                    {lead.primaryContactDesignation || 'Stakeholder'}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="secondary" className="text-[9px] uppercase font-black px-1.5 h-5 bg-muted/50">
                                                    {lead.sector || 'Uncategorized'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-col gap-1">
                                                    {lead.primaryContactEmail && (
                                                        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                                            <Mail className="h-3 w-3" />
                                                            {lead.primaryContactEmail}
                                                        </div>
                                                    )}
                                                    {lead.primaryContactPhone && (
                                                        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                                            <Phone className="h-3 w-3" />
                                                            {lead.primaryContactPhone}
                                                        </div>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="sm" asChild>
                                                    <Link href={`/sales-companies/${lead.id}/edit`}>
                                                        View Details
                                                    </Link>
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={7} className="text-center h-24 text-muted-foreground italic">
                                            No leads found matching your criteria.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete {selectedIds.length} lead record(s). This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: 'destructive' })}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
