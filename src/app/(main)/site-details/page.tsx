
'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, MapPin, Columns, ArrowUp, ArrowDown, CheckCircle2, CircleAlert } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, deleteDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { SiteDetail } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import { Badge } from '@/components/ui/badge';

export default function SiteDetailsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  type SortableKey = keyof SiteDetail;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    clientName: true,
    projectName: true,
    siteType: true,
    entityStatus: false,
    verificationStatus: true,
    address: true,
    createdAt: true,
  });

  useEffect(() => {
    if (profile?.dashboardSettings?.siteDetailsColumns) {
      setColumnVisibility(profile.dashboardSettings.siteDetailsColumns);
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
        'dashboardSettings.siteDetailsColumns': newVisibility,
    });
  };

  const siteDetailsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'siteDetails');
  }, [firestore]);

  const { data: siteDetails, isLoading: isSiteDetailsLoading } = useCollection<SiteDetail>(siteDetailsCollection);
  
  const filteredSiteDetails = useMemo(() => {
    if (!siteDetails) return [];
    let filtered = siteDetails;
    if (searchTerm) {
        const lowercasedFilter = searchTerm.toLowerCase();
        filtered = filtered.filter(detail => 
          detail.name.toLowerCase().includes(lowercasedFilter) ||
          detail.clientName.toLowerCase().includes(lowercasedFilter) ||
          (detail.projectName || '').toLowerCase().includes(lowercasedFilter) ||
          (detail.address || '').toLowerCase().includes(lowercasedFilter) ||
          (detail.mccId || '').toLowerCase().includes(lowercasedFilter)
        );
    }

    if (sortConfig !== null) {
        filtered = [...filtered].sort((a, b) => {
            const aValue = a[sortConfig.key] || '';
            const bValue = b[sortConfig.key] || '';
            if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
            return 0;
        });
    }

    return filtered;
  }, [siteDetails, searchTerm, sortConfig]);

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

  const isLoading = isSiteDetailsLoading || isAuthLoading;
  
  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'staff', [profile]);
  const canBatchManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

  const handleBatchDelete = async () => {
    if (!firestore || selectedIds.length === 0) return;

    const batch = writeBatch(firestore);
    selectedIds.forEach(id => {
        const docRef = doc(firestore, 'siteDetails', id);
        batch.delete(docRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedIds.length} site detail(s) have been deleted.`
        });
        setSelectedIds([]);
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
      setSelectedIds(filteredSiteDetails?.map(d => d.id) || []);
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: string, checked: boolean) => {
    setSelectedIds(prev =>
      checked ? [...prev, id] : prev.filter(item => item !== id)
    );
  };

  const numSelected = selectedIds.length;
  const allSelected = filteredSiteDetails && filteredSiteDetails.length > 0 && numSelected === filteredSiteDetails.length;
  const isIndeterminate = numSelected > 0 && numSelected < (filteredSiteDetails?.length || 0);

  const colSpan = (canBatchManage ? 1 : 0) + 1 + Object.values(columnVisibility).filter(Boolean).length;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Site Details</h1>
        {canManage && (
          <Button asChild>
            <Link href="/site-details/new">
              <PlusCircle />
              Add Site Detail
            </Link>
          </Button>
        )}
      </div>

      {canBatchManage && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} site detail{numSelected > 1 ? 's' : ''} selected</span>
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
              <CardTitle>Site Detail Management</CardTitle>
              <CardDescription>Manage all site-specific details.</CardDescription>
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
                    {key === 'createdAt' ? 'Created At' : key === 'clientName' ? 'Client' : key === 'projectName' ? 'Project' : key === 'siteType' ? 'Type' : key === 'entityStatus' ? 'Entity Status' : key === 'verificationStatus' ? 'Verification' : key.replace(/([A-Z])/g, ' $1')}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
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
                          placeholder="Search by name, client, project, Entity ID or address..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    {canBatchManage && (
                      <TableHead className="w-[50px] px-4">
                        <Checkbox
                          checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                          onCheckedChange={handleSelectAll}
                          aria-label="Select all site details"
                        />
                      </TableHead>
                    )}
                    <TableHead>
                      <Button variant="ghost" onClick={() => requestSort('name')} className="-ml-4 hover:bg-transparent">
                        Site Name {getSortIndicator('name')}
                      </Button>
                    </TableHead>
                    {columnVisibility.clientName && (
                      <TableHead>
                        <Button variant="ghost" onClick={() => requestSort('clientName')} className="-ml-4 hover:bg-transparent">
                          Client {getSortIndicator('clientName')}
                        </Button>
                      </TableHead>
                    )}
                    {columnVisibility.projectName && (
                      <TableHead>
                        <Button variant="ghost" onClick={() => requestSort('projectName')} className="-ml-4 hover:bg-transparent">
                          Project {getSortIndicator('projectName')}
                        </Button>
                      </TableHead>
                    )}
                    {columnVisibility.siteType && (
                      <TableHead>
                        <Button variant="ghost" onClick={() => requestSort('siteType')} className="-ml-4 hover:bg-transparent">
                          Site Type {getSortIndicator('siteType')}
                        </Button>
                      </TableHead>
                    )}
                    {columnVisibility.entityStatus && (
                      <TableHead>
                        <Button variant="ghost" onClick={() => requestSort('entityStatus')} className="-ml-4 hover:bg-transparent">
                          Status {getSortIndicator('entityStatus')}
                        </Button>
                      </TableHead>
                    )}
                    {columnVisibility.verificationStatus && (
                      <TableHead>
                        <Button variant="ghost" onClick={() => requestSort('verificationStatus')} className="-ml-4 hover:bg-transparent">
                          Verification {getSortIndicator('verificationStatus')}
                        </Button>
                      </TableHead>
                    )}
                    {columnVisibility.address && <TableHead>Location</TableHead>}
                    {columnVisibility.createdAt && (
                      <TableHead>
                        <Button variant="ghost" onClick={() => requestSort('createdAt')} className="-ml-4 hover:bg-transparent">
                          Created At {getSortIndicator('createdAt')}
                        </Button>
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSiteDetails && filteredSiteDetails.length > 0 ? (
                    filteredSiteDetails.map(detail => (
                      <TableRow 
                        key={detail.id} 
                        data-state={selectedIds.includes(detail.id) ? "selected" : ""}
                        onClick={() => router.push(`/site-details/${detail.id}`)}
                        className="cursor-pointer"
                      >
                        {canBatchManage && (
                          <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedIds.includes(detail.id)}
                              onCheckedChange={(checked) => handleSelect(detail.id, !!checked)}
                              aria-label={`Select site ${detail.name}`}
                            />
                          </TableCell>
                        )}
                        <TableCell className="font-medium">{detail.name}</TableCell>
                        {columnVisibility.clientName && <TableCell>{detail.clientName}</TableCell>}
                        {columnVisibility.projectName && <TableCell>{detail.projectName || 'N/A'}</TableCell>}
                        {columnVisibility.siteType && <TableCell>{detail.siteType || 'N/A'}</TableCell>}
                        {columnVisibility.entityStatus && <TableCell className="capitalize">{detail.entityStatus || 'N/A'}</TableCell>}
                        {columnVisibility.verificationStatus && (
                          <TableCell>
                            <Badge variant={detail.verificationStatus === 'Verified' ? 'default' : 'secondary'} className="gap-1">
                                {detail.verificationStatus === 'Verified' ? <CheckCircle2 className="h-3 w-3" /> : <CircleAlert className="h-3 w-3" />}
                                {detail.verificationStatus || 'Unverified'}
                            </Badge>
                          </TableCell>
                        )}
                        {columnVisibility.address && (
                          <TableCell>
                              {detail.latitude && detail.longitude ? (
                                  <a
                                      href={`https://www.google.com/maps/search/?api=1&query=${detail.latitude},${detail.longitude}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1 text-primary hover:underline"
                                      onClick={(e) => e.stopPropagation()}
                                  >
                                      <MapPin className="h-4 w-4" />
                                      View Map
                                  </a>
                              ) : (
                                  detail.address || 'N/A'
                              )}
                          </TableCell>
                        )}
                        {columnVisibility.createdAt && (
                          <TableCell className="text-sm">
                            {detail.createdAt ? format(new Date(detail.createdAt), 'MMM dd, yyyy p') : 'N/A'}
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={colSpan} className="text-center h-24">
                        {searchTerm ? 'No results found.' : 'No site details have been created yet.'}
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
              This will permanently delete the {numSelected} selected site details. This action cannot be undone.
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
