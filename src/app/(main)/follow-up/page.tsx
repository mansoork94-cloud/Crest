
'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button, buttonVariants } from '@/components/ui/button';
import { Search, PlusCircle, FilterX, PhoneForwarded, CheckCircle2, Clock, X, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { FollowUp, FollowUpStatus, FollowUpResponse } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { format, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const statusStyles: Record<FollowUpStatus, string> = {
    'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Awarded: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
};

const responseStyles: Record<FollowUpResponse, string> = {
    Positive: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300 border-green-200',
    Negative: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border-red-200',
    Neither: 'bg-muted text-muted-foreground border-muted-foreground/10',
};

export default function FollowUpPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile } = useAuth();
    const { toast } = useToast();
    
    const [searchTerm, setSearchTerm] = useState('');
    const [activeTab, setActiveTab] = useState('in-progress');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
    
    const [startDate, setStartDate] = useState<string>('');
    const [endDate, setEndDate] = useState<string>('');

    type SortableKey = keyof FollowUp;
    const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
      key: 'createdAt',
      direction: 'descending'
    });

    const followUpsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'follow-ups') : null), [firestore]);
    const { data: followUps, isLoading } = useCollection<FollowUp>(followUpsCollection);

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
    };

    const filteredAndSortedFollowUps = useMemo(() => {
        if (!followUps) return [];
        let result = [...followUps];

        // 1. Date Range Filter
        if (startDate && endDate) {
            try {
                const range = {
                    start: startOfDay(new Date(startDate)),
                    end: endOfDay(new Date(endDate))
                };
                result = result.filter(f => {
                    const d = new Date(f.createdAt);
                    return !isNaN(d.getTime()) && isWithinInterval(d, range);
                });
            } catch (e) {
                console.error("Invalid date range", e);
            }
        }

        // 2. Keyword Search
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            result = result.filter(f => 
                f.title.toLowerCase().includes(lower) ||
                (f.leadName || '').toLowerCase().includes(lower) ||
                (f.companyName || '').toLowerCase().includes(lower) ||
                (f.enquiryTitle || '').toLowerCase().includes(lower) ||
                (f.clientResponse || '').toLowerCase().includes(lower)
            );
        }

        // 3. Sorting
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
    }, [followUps, searchTerm, sortConfig, startDate, endDate]);

    const { inProgress, awarded, cancelled } = useMemo(() => {
        return {
            inProgress: filteredAndSortedFollowUps.filter(f => f.status === 'In Progress'),
            awarded: filteredAndSortedFollowUps.filter(f => f.status === 'Awarded'),
            cancelled: filteredAndSortedFollowUps.filter(f => f.status === 'Cancelled'),
        };
    }, [filteredAndSortedFollowUps]);

    const activeList = useMemo(() => {
        if (activeTab === 'in-progress') return inProgress;
        if (activeTab === 'awarded') return awarded;
        return cancelled;
    }, [activeTab, inProgress, awarded, cancelled]);

    const handleSelectAll = (checked: boolean | 'indeterminate') => {
        if (checked === true) {
            setSelectedIds(activeList.map(f => f.id));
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
            batch.delete(doc(firestore, 'follow-ups', id));
        });

        try {
            await batch.commit();
            toast({ title: 'Success', description: `${selectedIds.length} follow-up record(s) deleted.` });
            setSelectedIds([]);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        }
        setShowBatchDeleteConfirm(false);
    };

    const handleResetFilters = () => {
        setSearchTerm('');
        setStartDate('');
        setEndDate('');
        setSortConfig({ key: 'createdAt', direction: 'descending' });
    };

    if (isLoading) {
        return <div className="p-8"><Skeleton className="h-screen w-full" /></div>;
    }

    const renderTable = (data: FollowUp[]) => {
        const allInTabSelected = data.length > 0 && data.every(f => selectedIds.includes(f.id));
        const isTabIndeterminate = data.some(f => selectedIds.includes(f.id)) && !allInTabSelected;

        return (
            <div className="rounded-md border overflow-hidden">
                <Table>
                    <TableHeader className="bg-muted/50">
                        <TableRow>
                            {canManage && (
                                <TableHead className="w-[50px] px-4">
                                    <Checkbox 
                                        checked={allInTabSelected ? true : isTabIndeterminate ? 'indeterminate' : false}
                                        onCheckedChange={handleSelectAll}
                                    />
                                </TableHead>
                            )}
                            <TableHead>
                                <Button variant="ghost" onClick={() => requestSort('createdAt')} className="-ml-4 hover:bg-transparent font-bold">
                                    Created At {getSortIndicator('createdAt')}
                                </Button>
                            </TableHead>
                            <TableHead className="font-bold">Type</TableHead>
                            <TableHead>
                                <div className="flex flex-col">
                                    <Button variant="ghost" onClick={() => requestSort('leadName')} className="-ml-4 hover:bg-transparent font-bold h-7 justify-start">
                                        Client {getSortIndicator('leadName')}
                                    </Button>
                                    <Button variant="ghost" onClick={() => requestSort('companyName')} className="-ml-4 hover:bg-transparent font-bold h-7 justify-start">
                                        Company {getSortIndicator('companyName')}
                                    </Button>
                                </div>
                            </TableHead>
                            <TableHead>
                                <Button variant="ghost" onClick={() => requestSort('title')} className="-ml-4 hover:bg-transparent font-bold">
                                    Enquiry {getSortIndicator('title')}
                                </Button>
                            </TableHead>
                            <TableHead className="font-bold">Follow up by</TableHead>
                            <TableHead className="font-bold">Response</TableHead>
                            <TableHead className="font-bold">Status</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {data.length > 0 ? (
                            data.map(f => (
                                <TableRow 
                                    key={f.id} 
                                    data-state={selectedIds.includes(f.id) ? "selected" : ""}
                                    onClick={() => router.push(`/follow-up/${f.id}/edit`)}
                                    className="cursor-pointer"
                                >
                                    {canManage && (
                                        <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                                            <Checkbox 
                                                checked={selectedIds.includes(f.id)} 
                                                onCheckedChange={(v) => handleSelect(f.id, !!v)} 
                                            />
                                        </TableCell>
                                    )}
                                    <TableCell className="text-xs">
                                        {format(new Date(f.createdAt), 'MMM dd, yyyy p')}
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="outline" className="h-5 text-[8px] font-black uppercase">
                                            {f.type}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-col">
                                            <span className="font-bold text-sm">{f.leadName || 'No Client'}</span>
                                            <span className="text-[10px] text-muted-foreground uppercase">{f.companyName || 'Individual'}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-sm font-medium">{f.title}</TableCell>
                                    <TableCell className="text-xs">{f.assignedToName}</TableCell>
                                    <TableCell>
                                        {f.clientResponse && (
                                            <Badge variant="outline" className={cn("h-5 text-[8px] font-black uppercase", responseStyles[f.clientResponse])}>
                                                {f.clientResponse}
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        <Badge className={cn("h-5 text-[8px] font-black uppercase", statusStyles[f.status])}>
                                            {f.status}
                                        </Badge>
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={canManage ? 8 : 7} className="text-center h-48 text-muted-foreground italic">
                                    No follow-ups match your criteria in this category.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        );
    }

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
                        <PhoneForwarded className="h-5 w-5 text-primary" />
                        Sales Activity Queue
                    </CardTitle>
                    <CardDescription>
                        Track and manage follow-up actions with your prospects and active enquiries.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* ENHANCED SORT & FILTER TOOLBAR */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-end bg-muted/20 p-4 rounded-lg border border-dashed">
                        <div className="grid gap-2">
                            <Label className="text-[10px] uppercase font-black text-muted-foreground flex items-center gap-1.5">
                                <ArrowUp className="h-3 w-3" /> Sort Records By
                            </Label>
                            <Select 
                                value={sortConfig?.key} 
                                onValueChange={(val: any) => setSortConfig({ key: val, direction: 'descending' })}
                            >
                                <SelectTrigger className="h-9 bg-background">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="createdAt">Created At</SelectItem>
                                    <SelectItem value="leadName">Client Name</SelectItem>
                                    <SelectItem value="companyName">Company Name</SelectItem>
                                    <SelectItem value="title">Enquiry</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="grid gap-2">
                            <Label className="text-[10px] uppercase font-black text-muted-foreground">From Date</Label>
                            <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-9 bg-background" />
                        </div>

                        <div className="grid gap-2">
                            <Label className="text-[10px] uppercase font-black text-muted-foreground">To Date</Label>
                            <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-9 bg-background" />
                        </div>

                        <div className="grid gap-2">
                            <Label className="text-[10px] uppercase font-black text-muted-foreground">Search keywords</Label>
                            <div className="relative">
                                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                                <Input
                                    placeholder="Filter list..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="pl-8 h-9 bg-background"
                                />
                            </div>
                        </div>

                        <div className="flex gap-2">
                            <Button variant="ghost" size="sm" onClick={handleResetFilters} className="h-9 px-3 text-muted-foreground">
                                <FilterX className="h-4 w-4 mr-2" />
                                Clear
                            </Button>
                        </div>
                    </div>

                    <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setSelectedIds([]); }}>
                        <TabsList className="grid w-full grid-cols-3 max-w-[400px] mb-4">
                            <TabsTrigger value="in-progress" className="flex items-center gap-2">
                                <Clock className="h-3.5 w-3.5" /> In Progress
                                <Badge variant="secondary" className="ml-1 h-4 px-1 text-[9px]">{inProgress.length}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="awarded" className="flex items-center gap-2">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Awarded
                                <Badge variant="secondary" className="ml-1 h-4 px-1 text-[9px]">{awarded.length}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="cancelled" className="flex items-center gap-2">
                                <X className="h-3.5 w-3.5" /> Cancelled
                                <Badge variant="secondary" className="ml-1 h-4 px-1 text-[9px]">{cancelled.length}</Badge>
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent value="in-progress">{renderTable(inProgress)}</TabsContent>
                        <TabsContent value="awarded">{renderTable(awarded)}</TabsContent>
                        <TabsContent value="cancelled">{renderTable(cancelled)}</TabsContent>
                    </Tabs>
                </CardContent>
            </Card>

            <footer className="text-center py-6 opacity-30">
                <p className="text-[10px] uppercase font-black tracking-[0.3em] text-muted-foreground">Crest CRM Lifecycle | Activity Module V1.1</p>
            </footer>

            <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete {selectedIds.length} follow-up record(s). This action cannot be undone.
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
