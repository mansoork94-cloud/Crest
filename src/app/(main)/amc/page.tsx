
'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, ArrowUp, ArrowDown, Columns, Wrench, History } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch, query, where } from 'firebase/firestore';
import type { AMC } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";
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
import { Input } from '@/components/ui/input';
import { format } from 'date-fns';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function AmcPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedAmcIds, setSelectedUserIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('active');
  
  type SortableKey = keyof AMC;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    amcType: true,
    siteType: true,
    mccId: true,
    ppmLevel: true,
    status: true,
    entityStatus: false,
    createdAt: true,
  });

  useEffect(() => {
    if (profile?.dashboardSettings?.amcColumns) {
      setColumnVisibility(profile.dashboardSettings.amcColumns);
    }
  }, [profile]);

  const handleColumnVisibilityChange = (key: keyof typeof columnVisibility, value: boolean) => {
    if (!profile || !firestore) return;

    const newVisibility = {
        ...columnVisibility,
        [key]: value,
    };
    setColumnVisibility(newVisibility);

    const userDocRef = doc(firestore, 'users', profile.uid);
    updateDocumentNonBlocking(userDocRef, {
        'dashboardSettings.amcColumns': newVisibility,
    });
  };

  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

  const amcCollection = useMemoFirebase(() => {
    if (!firestore || !profile) return null;

    const baseQuery = collection(firestore, 'amcs');

    if (profile.role === 'admin' || profile.role === 'manager') {
        return baseQuery;
    }

    return query(baseQuery, where('memberUids', 'array-contains', profile.uid));
  }, [firestore, profile]);

  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcCollection);
  
  const filteredAmcs = useMemo(() => {
    if (!amcs) return [];
    if (!searchTerm) return amcs;

    const lowercasedFilter = searchTerm.toLowerCase();

    return amcs.filter(amc => {
      const name = amc.name?.toLowerCase() || '';
      const clientName = amc.clientName?.toLowerCase() || '';
      const amcType = amc.amcType?.toLowerCase() || '';
      const siteType = amc.siteType?.toLowerCase() || '';
      const mccId = amc.mccId?.toLowerCase() || '';
      
      return name.includes(lowercasedFilter) ||
             clientName.includes(lowercasedFilter) ||
             amcType.includes(lowercasedFilter) ||
             siteType.includes(lowercasedFilter) ||
             mccId.includes(lowercasedFilter);
    });
  }, [amcs, searchTerm]);
  
  const sortedAmcs = useMemo(() => {
    let sortableItems = [...filteredAmcs];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        const aValue = a[sortConfig.key] || '';
        const bValue = b[sortConfig.key] || '';
        if (aValue < bValue) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableItems;
  }, [filteredAmcs, sortConfig]);

  const { activeAmcs, historicalAmcs } = useMemo(() => {
    const active: AMC[] = [];
    const historical: AMC[] = [];
    sortedAmcs.forEach(amc => {
      // Logic: AMC is active only if status is active AND it has at least one visit with status 'Scheduled'
      const hasScheduledVisits = (amc.ppmVisits || []).some(visit => visit.status === 'Scheduled');
      
      if (amc.status === 'active' && hasScheduledVisits) {
        active.push(amc);
      } else {
        historical.push(amc);
      }
    });
    return { activeAmcs: active, historicalAmcs: historical };
  }, [sortedAmcs]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) {
        return null;
    }
    return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
  }

  const isLoading = isAmcsLoading || isAuthLoading;

  const handleBatchDelete = async () => {
    if (!firestore || selectedAmcIds.length === 0) return;

    const batch = writeBatch(firestore);
    selectedAmcIds.forEach(amcId => {
        const amcDocRef = doc(firestore, 'amcs', amcId);
        batch.delete(amcDocRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedAmcIds.length} AMC(s) have been deleted.`
        });
        setSelectedUserIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Batch Delete Failed',
            description: error.message,
        });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAllInTab = (list: AMC[]) => (checked: boolean | 'indeterminate') => {
    const ids = list.map(a => a.id);
    if (checked === true) {
      setSelectedUserIds(prev => [...new Set([...prev, ...ids])]);
    } else {
      setSelectedUserIds(prev => prev.filter(id => !ids.includes(id)));
    }
  };

  const handleSelect = (amcId: string, checked: boolean) => {
    setSelectedUserIds(prev =>
      checked ? [...prev, amcId] : prev.filter(id => id !== amcId)
    );
  };

  const renderAmcTable = (amcList: AMC[]) => {
    const allInTabSelected = amcList.length > 0 && amcList.every(a => selectedAmcIds.includes(a.id));
    const isTabIndeterminate = amcList.some(a => selectedAmcIds.includes(a.id)) && !allInTabSelected;
    const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
    const colSpan = (canManage ? 1 : 0) + 2 + visibleColumnsCount;

    return (
      <Table>
        <TableHeader>
          <TableRow>
            {canManage && (
                <TableHead className="w-[50px] px-4">
                <Checkbox
                    checked={allInTabSelected ? true : isTabIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAllInTab(amcList)}
                    aria-label="Select all AMCs in tab"
                />
                </TableHead>
            )}
            <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('name')}>AMC Name {getSortIndicator('name')}</Button></TableHead>
            <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>
            {columnVisibility.amcType && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('amcType')}>AMC Type {getSortIndicator('amcType')}</Button></TableHead>}
            {columnVisibility.siteType && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('siteType')}>Site Type {getSortIndicator('siteType')}</Button></TableHead>}
            {columnVisibility.mccId && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('mccId')}>Entity ID {getSortIndicator('mccId')}</Button></TableHead>}
            {columnVisibility.ppmLevel && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('ppmFrequency')}>PPM Level {getSortIndicator('ppmFrequency')}</Button></TableHead>}
            {columnVisibility.status && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>}
            {columnVisibility.entityStatus && <TableHead className="hidden lg:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('entityStatus')}>Entity Status {getSortIndicator('entityStatus')}</Button></TableHead>}
            {columnVisibility.createdAt && <TableHead className="hidden xl:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('createdAt')}>Created At {getSortIndicator('createdAt')}</Button></TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {amcList.length > 0 ? (
            amcList.map(amc => (
              <TableRow 
                key={amc.id} 
                data-state={selectedAmcIds.includes(amc.id) ? "selected" : ""}
                onClick={() => router.push(`/amc/${amc.id}`)} 
                className="cursor-pointer"
              >
                {canManage && (
                    <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                        checked={selectedAmcIds.includes(amc.id)}
                        onCheckedChange={(checked) => handleSelect(amc.id, !!checked)}
                        aria-label={`Select AMC for ${amc.clientName}`}
                    />
                    </TableCell>
                )}
                <TableCell className="font-medium">{amc.name}</TableCell>
                <TableCell className="font-medium">{amc.clientName}</TableCell>
                {columnVisibility.amcType && <TableCell className="hidden md:table-cell">{amc.amcType}</TableCell>}
                {columnVisibility.siteType && <TableCell className="hidden md:table-cell">{amc.siteType || 'N/A'}</TableCell>}
                {columnVisibility.mccId && <TableCell className="hidden md:table-cell">{amc.mccId || 'N/A'}</TableCell>}
                {columnVisibility.ppmLevel && <TableCell>
                  {(() => {
                    const totalPpm = amc.ppmVisits?.length || 0;
                    const completedPpm = amc.ppmVisits?.filter(v => v.status === 'Completed').length || 0;
                    return totalPpm > 0 ? `${completedPpm} / ${totalPpm}` : 'N/A';
                  })()}
                </TableCell>}
                {columnVisibility.status &&
                  <TableCell>
                    <Badge variant={amc.status === 'active' ? 'default' : 'destructive'} className="capitalize">
                      {amc.status}
                    </Badge>
                  </TableCell>
                }
                {columnVisibility.entityStatus && <TableCell className="hidden lg:table-cell">{amc.entityStatus || 'N/A'}</TableCell>}
                {columnVisibility.createdAt && <TableCell className="hidden xl:table-cell text-xs">{amc.createdAt ? format(new Date(amc.createdAt), 'MMM dd, yyyy p') : 'N/A'}</TableCell>}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={colSpan} className="text-center h-24">
                {searchTerm ? 'No search results found.' : 'No AMCs found in this category.'}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    );
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">AMC</h1>
        <Button asChild>
          <Link href="/amc/new">
            <PlusCircle />
            Add AMC
          </Link>
        </Button>
      </div>

      {canManage && selectedAmcIds.length > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{selectedAmcIds.length} AMC{selectedAmcIds.length > 1 ? 's' : ''} selected</span>
            <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
            </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>AMC Management</CardTitle>
              <CardDescription>Manage all Annual Maintenance Contracts.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <>
              <div className="flex items-center py-4">
                  <div className="relative w-full max-w-sm">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                          placeholder="Search by name, client, type, or Entity ID..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
              </div>

              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
                    <TabsList className="grid w-full grid-cols-2 max-w-[400px] bg-muted p-1">
                        <TabsTrigger 
                            value="active" 
                            className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                        >
                            <Wrench className="h-4 w-4" />
                            Active
                            <Badge variant="secondary" className="ml-1 h-5 px-1.5 bg-background/20 text-inherit border-none">{activeAmcs.length}</Badge>
                        </TabsTrigger>
                        <TabsTrigger 
                            value="historical" 
                            className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                        >
                            <History className="h-4 w-4" />
                            Historical
                            <Badge variant="secondary" className="ml-1 h-5 px-1.5 bg-background/20 text-inherit border-none">{historicalAmcs.length}</Badge>
                        </TabsTrigger>
                    </TabsList>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                        <Button variant="outline">
                            <Columns className="mr-2 h-4 w-4" /> Columns
                        </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {Object.keys(columnVisibility).map((key) => (
                            <DropdownMenuCheckboxItem
                            key={key}
                            className="capitalize"
                            checked={columnVisibility[key as keyof typeof columnVisibility]}
                            onCheckedChange={(value) =>
                                handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)
                            }
                            >
                            {key === 'mccId' ? 'Entity ID' : key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                            </DropdownMenuCheckboxItem>
                        ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
                <TabsContent value="active" className="mt-0">
                  <div className="rounded-md border overflow-hidden">
                    {renderAmcTable(activeAmcs)}
                  </div>
                </TabsContent>
                <TabsContent value="historical" className="mt-0">
                  <div className="rounded-md border overflow-hidden">
                    {renderAmcTable(historicalAmcs)}
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {selectedAmcIds.length} selected AMCs. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: "destructive" })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
