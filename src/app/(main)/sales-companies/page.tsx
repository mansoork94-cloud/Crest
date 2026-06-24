
'use client';

import { useState, useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useAuth, deleteDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { SalesCompany, SalesCompanyStatus } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { PlusCircle, Search, Trash2, Edit, Building, Eye, FilterX } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { Checkbox } from '@/components/ui/checkbox';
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
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { cn } from '@/lib/utils';

const statusStyles: Record<SalesCompanyStatus, string> = {
    Lead: 'bg-blue-100 text-blue-800 border-blue-200',
    Prospect: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    Qualified: 'bg-green-100 text-green-800 border-green-200',
    Lost: 'bg-red-100 text-red-800 border-red-200',
};

export default function SalesCompaniesPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const { profile } = useAuth();
    
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

    const companiesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'salesCompanies') : null), [firestore]);
    const { data: companies, isLoading } = useCollection<SalesCompany>(companiesCollection);

    const filteredCompanies = useMemo(() => {
        if (!companies) return [];
        let filtered = [...companies];
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            filtered = filtered.filter(c => 
                c.name.toLowerCase().includes(lower) ||
                (c.email || '').toLowerCase().includes(lower) ||
                (c.sector || '').toLowerCase().includes(lower) ||
                (c.notes || '').toLowerCase().includes(lower)
            );
        }
        return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }, [companies, searchTerm]);

    const handleSelect = (id: string, checked: boolean) => {
        setSelectedIds(prev => checked ? [...prev, id] : prev.filter(item => item !== id));
    };

    const handleSelectAll = (checked: boolean | 'indeterminate') => {
        setSelectedIds(checked ? filteredCompanies.map(c => c.id) : []);
    };

    const handleBatchDelete = async () => {
        if (!firestore || selectedIds.length === 0 || !companiesCollection) return;
        const batch = writeBatch(firestore);
        selectedIds.forEach(id => batch.delete(doc(companiesCollection, id)));
        try {
            await batch.commit();
            toast({ title: 'Success', description: `${selectedIds.length} company records deleted.` });
            setSelectedIds([]);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        }
        setShowBatchDeleteConfirm(false);
    };

    if (isLoading) {
        return <div className="p-8"><Skeleton className="h-screen w-full" /></div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-headline font-bold">Sales Companies</h1>
                <Button asChild>
                    <Link href="/sales-companies/new">
                        <PlusCircle className="mr-2 h-4 w-4" /> Add Company
                    </Link>
                </Button>
            </div>

            {selectedIds.length > 0 && (
                <div className="flex items-center justify-between bg-muted p-2 rounded-md border animate-in fade-in slide-in-from-top-1">
                    <span className="text-sm font-medium pl-2">{selectedIds.length} item(s) selected</span>
                    <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                        <Trash2 className="mr-2 h-4 w-4" /> Delete Selected
                    </Button>
                </div>
            )}

            <Card>
                <CardHeader>
                    <CardTitle>Sales Pipeline Inventory</CardTitle>
                    <CardDescription>Manage leads and prospects in the sales cycle.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center py-4">
                        <div className="relative w-full max-w-sm">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search companies, sectors, emails..."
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
                                    <TableHead className="w-[50px] px-4">
                                        <Checkbox 
                                            checked={filteredCompanies.length > 0 && selectedIds.length === filteredCompanies.length}
                                            onCheckedChange={handleSelectAll}
                                        />
                                    </TableHead>
                                    <TableHead>Company Name</TableHead>
                                    <TableHead>Sector</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="hidden md:table-cell">Contact</TableHead>
                                    <TableHead className="hidden lg:table-cell">Registered</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredCompanies.length > 0 ? (
                                    filteredCompanies.map(company => (
                                        <TableRow key={company.id} data-state={selectedIds.includes(company.id) ? "selected" : ""}>
                                            <TableCell className="px-4">
                                                <Checkbox 
                                                    checked={selectedIds.includes(company.id)} 
                                                    onCheckedChange={(v) => handleSelect(company.id, !!v)} 
                                                />
                                            </TableCell>
                                            <TableCell className="font-bold">{company.name}</TableCell>
                                            <TableCell>
                                                {company.sector ? (
                                                    <Badge variant="secondary" className="h-5 text-[9px] font-black uppercase bg-muted/50">
                                                        {company.sector}
                                                    </Badge>
                                                ) : '---'}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className={cn("uppercase font-black text-[10px] tracking-widest", statusStyles[company.status])}>
                                                    {company.status}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                                                {company.email || company.phone || '---'}
                                            </TableCell>
                                            <TableCell className="hidden lg:table-cell text-xs">
                                                {format(new Date(company.createdAt), 'MMM dd, yyyy')}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="icon" asChild>
                                                    <Link href={`/sales-companies/${company.id}/edit`}>
                                                        <Edit className="h-4 w-4" />
                                                    </Link>
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={7} className="text-center h-24 text-muted-foreground italic">
                                            {searchTerm ? 'No search matches.' : 'No sales companies found.'}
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
                            This will permanently delete {selectedIds.length} company records. This action cannot be undone.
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
