
'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, ArrowUp, ArrowDown, Columns } from "lucide-react";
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

export default function AmcPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedAmcIds, setSelectedAmcIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  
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
        setSelectedAmcIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Batch Delete Failed',
            description: error.message,
        });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedAmcIds(sortedAmcs?.map(c => c.id) || []);
    } else {
      setSelectedAmcIds([]);
    }
  };

  const handleSelect = (amcId: string, checked: boolean) => {
    setSelectedAmcIds(prev =>
      checked ? [...prev, amcId] : prev.filter(id => id !== id)
    );
  };

  const numSelected = selectedAmcIds.length;
  const allSelected = sortedAmcs && sortedAmcs.length > 0 && numSelected === sortedAmcs.length;
  const isIndeterminate = numSelected > 0 && numSelected < (sortedAmcs?.length || 0);
  
  const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
  const colSpan = (canManage ? 1 : 0) + 2 + visibleColumnsCount;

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

      {canManage && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} AMC{numSelected > 1 ? 's' : ''} selected</span>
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
              <div className="flex items-center justify-between py-4">
                  <div className="relative w-full max-w-sm">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                          placeholder="Search by name, client, type, or Entity ID..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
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
              <Table>
                <TableHeader>
                  <TableRow>
                    {canManage && (
                        <TableHead className="w-[50px] px-4">
                        <Checkbox
                            checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                            onCheckedChange={handleSelectAll}
                            aria-label="Select all AMCs"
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
                  {sortedAmcs && sortedAmcs.length > 0 ? (
                    sortedAmcs.map(amc => (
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
                            <Badge variant={amc.status === 'active' ? 'default' : 'secondary'} className="capitalize">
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
                      <TableCell colSpan={colSpan} className="text-center">
                        No AMCs found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {numSelected} selected AMCs. This action cannot be undone.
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
