
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button, buttonVariants } from '@/components/ui/button';
import { Search, PlusCircle, FilterX, Eye, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Enquiry } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { format } from 'date-fns';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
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

export default function EnquiryPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile } = useAuth();
    const { toast } = useToast();
    
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

    type SortableKey = keyof Enquiry;
    const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
      key: 'createdAt',
      direction: 'descending'
    });

    const enquiriesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'enquiries') : null), [firestore]);
    const { data: enquiries, isLoading } = useCollection<Enquiry>(enquiriesCollection);

    const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

    const requestSort = (key: SortableKey) => {
      let direction: 'ascending' | 'descending' = 'ascending';
      if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
        direction = 'descending';
      }
      setSortConfig({ key, direction });
    };

    const getSortIndicator = (key: SortableKey) => {
      if (!sortConfig || sortConfig.key !== key) return null;
      return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
    }

    const filteredAndSortedEnquiries = useMemo(() => {
        if (!enquiries) return [];
        let result = [...enquiries];

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            result = result.filter(e => 
                e.title.toLowerCase().includes(lower) ||
                e.prospectName.toLowerCase().includes(lower) ||
                (e.companyName || '').toLowerCase().includes(lower)
            );
        }

        if (sortConfig !== null) {
          result.sort((a, b) => {
            const aValue = (a[sortConfig.key] || '').toString().toLowerCase();
            const bValue = (b[sortConfig.key] || '').toString().toLowerCase();
            if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
            return 0;
          });
        }

        return result;
    }, [enquiries, searchTerm, sortConfig]);

    const handleSelectAll = (checked: boolean | 'indeterminate') => {
        if (checked === true) {
            setSelectedIds(filteredAndSortedEnquiries.map(e => e.id));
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
            batch.delete(doc(firestore, 'enquiries', id));
        });

        try {
            await batch.commit();
            toast({ title: 'Success', description: `${selectedIds.length} enquiry record(s) deleted.` });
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
                <h1 className="text-3xl font-headline font-bold">Enquiries</h1>
                <Button asChild className="gap-2">
                    <Link href="/enquiry/new">
                        <PlusCircle className="h-4 w-4" />
                        Create an Enquiry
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
                                    {canManage && (
                                        <TableHead className="w-[50px] px-4">
                                            <Checkbox 
                                                checked={filteredAndSortedEnquiries.length > 0 && selectedIds.length === filteredAndSortedEnquiries.length}
                                                onCheckedChange={handleSelectAll}
                                            />
                                        </TableHead>
                                    )}
                                    <TableHead>
                                        <Button variant="ghost" onClick={() => requestSort('createdAt')} className="-ml-4 hover:bg-transparent font-bold">
                                            Date Received {getSortIndicator('createdAt')}
                                        </Button>
                                    </TableHead>
                                    <TableHead>
                                        <div className="flex flex-col">
                                            <Button variant="ghost" onClick={() => requestSort('prospectName')} className="-ml-4 hover:bg-transparent font-bold h-7 justify-start">
                                                Prospect {getSortIndicator('prospectName')}
                                            </Button>
                                            <Button variant="ghost" onClick={() => requestSort('companyName')} className="-ml-4 hover:bg-transparent font-bold h-7 justify-start">
                                                Company {getSortIndicator('companyName')}
                                            </Button>
                                        </div>
                                    </TableHead>
                                    <TableHead>
                                        <Button variant="ghost" onClick={() => requestSort('title')} className="-ml-4 hover:bg-transparent font-bold">
                                            Topic {getSortIndicator('title')}
                                        </Button>
                                    </TableHead>
                                    <TableHead className="font-bold">Priority</TableHead>
                                    <TableHead className="font-bold">Assigned To</TableHead>
                                    <TableHead className="font-bold">Status</TableHead>
                                    <TableHead className="text-right font-bold">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredAndSortedEnquiries.length > 0 ? (
                                    filteredAndSortedEnquiries.map(enquiry => (
                                        <TableRow 
                                            key={enquiry.id} 
                                            data-state={selectedIds.includes(enquiry.id) ? "selected" : ""}
                                            onClick={() => router.push(`/enquiry/${enquiry.id}`)}
                                            className="cursor-pointer"
                                        >
                                            {canManage && (
                                                <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                                                    <Checkbox 
                                                        checked={selectedIds.includes(enquiry.id)} 
                                                        onCheckedChange={(v) => handleSelect(enquiry.id, !!v)} 
                                                    />
                                                </TableCell>
                                            )}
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
                                                    enquiry.priority === 'Urgent' ? "bg-red-50 text-red-600 border-red-200" :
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
                                        <TableCell colSpan={8} className="text-center h-48 text-muted-foreground italic">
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

            <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete {selectedIds.length} enquiry record(s). This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: 'destructive' })}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <footer className="text-center py-6 opacity-30">
                <p className="text-[10px] uppercase font-black tracking-[0.3em] text-muted-foreground">Crest Sales Intelligence | Intake Module V1.0</p>
            </footer>
        </div>
    );
}
