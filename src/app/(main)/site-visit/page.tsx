
'use client';

import { useState, useMemo } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, MapPin, Columns, ArrowUp, ArrowDown } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { SiteVisit } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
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
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function SiteVisitPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedSiteVisitIds, setSelectedSiteVisitIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  type SortableKey = keyof SiteVisit;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'date',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    client: true,
    project: true,
    members: true,
    location: false,
    status: true,
    createdAt: true,
  });

  const siteVisitsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'site-visits');
  }, [firestore]);

  const { data: allSiteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

  const canManageGlobal = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const canCreate = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager' || profile.role === 'staff';
  }, [profile]);
  
  const visibleSiteVisits = useMemo(() => {
    if (!allSiteVisits || !profile) return [];
    if (canManageGlobal) {
        return allSiteVisits;
    }
    return allSiteVisits.filter(visit => visit.memberUids?.includes(profile.uid));
  }, [allSiteVisits, canManageGlobal, profile]);

  const filteredSiteVisits = useMemo(() => {
    if (!visibleSiteVisits) return [];
    if (!searchTerm) return visibleSiteVisits;

    const lowercasedFilter = searchTerm.toLowerCase();

    return visibleSiteVisits.filter(visit => {
      const title = visit.title?.toLowerCase() || '';
      const clientName = visit.clientName?.toLowerCase() || '';
      const projectName = visit.projectName?.toLowerCase() || '';
      const members = visit.members?.map(m => m.displayName?.toLowerCase() || '').join(' ') || '';
      
      return title.includes(lowercasedFilter) ||
             clientName.includes(lowercasedFilter) ||
             projectName.includes(lowercasedFilter) ||
             members.includes(lowercasedFilter);
    });
  }, [visibleSiteVisits, searchTerm]);

  const sortedSiteVisits = useMemo(() => {
    let sortableItems = [...filteredSiteVisits];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        const aValue = a[sortConfig.key] || '';
        const bValue = b[sortConfig.key] || '';
        if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      });
    }
    return sortableItems;
  }, [filteredSiteVisits, sortConfig]);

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

  const isLoading = isSiteVisitsLoading || isAuthLoading;

  const handleBatchDelete = async () => {
    if (!firestore || selectedSiteVisitIds.length === 0) return;

    if (!canManageGlobal) {
        toast({
            variant: 'destructive',
            title: 'Permission Denied',
            description: 'You do not have permission to delete site visits.'
        });
        return;
    }
    
    const batch = writeBatch(firestore);
    selectedSiteVisitIds.forEach(visitId => {
        const visitDocRef = doc(firestore, 'site-visits', visitId);
        batch.delete(visitDocRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedSiteVisitIds.length} site visit(s) have been deleted.`
        });
        setSelectedSiteVisitIds([]);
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
      setSelectedSiteVisitIds(sortedSiteVisits?.map(c => c.id) || []);
    } else {
      setSelectedSiteVisitIds([]);
    }
  };

  const handleSelect = (visitId: string, checked: boolean) => {
    setSelectedSiteVisitIds(prev =>
      checked ? [...prev, visitId] : prev.filter(id => id !== visitId)
    );
  };

  const numSelected = selectedSiteVisitIds.length;
  const allSelected = sortedSiteVisits && sortedSiteVisits.length > 0 && numSelected === sortedSiteVisits.length;
  const isIndeterminate = numSelected > 0 && numSelected < (sortedSiteVisits?.length || 0);

  const visibleColumnsCount = Object.values(columnVisibility).filter(Boolean).length;
  const colSpan = (canManageGlobal ? 1 : 0) + 2 + visibleColumnsCount;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Site Visits</h1>
        {canCreate && (
          <Button asChild>
            <Link href="/site-visit/new">
              <PlusCircle />
              Create Site Visit
            </Link>
          </Button>
        )}
      </div>

      {canManageGlobal && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} Site Visit{numSelected > 1 ? 's' : ''} selected</span>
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
              <CardTitle>Site Visit Management</CardTitle>
              <CardDescription>Manage all site visits.</CardDescription>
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
                          placeholder="Search by title, client, project or member..."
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
                            setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                          }
                        >
                          {key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                        </DropdownMenuCheckboxItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    {canManageGlobal && (
                      <TableHead className="w-[50px] px-4">
                        <Checkbox
                          checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                          onCheckedChange={handleSelectAll}
                          aria-label="Select all site visits"
                        />
                      </TableHead>
                    )}
                    <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                    {columnVisibility.client && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>}
                    {columnVisibility.project && <TableHead className="hidden lg:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('projectName')}>Project {getSortIndicator('projectName')}</Button></TableHead>}
                    {columnVisibility.members && <TableHead className="hidden lg:table-cell">Members</TableHead>}
                    <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('date')}>Date & Time {getSortIndicator('date')}</Button></TableHead>
                    {columnVisibility.location && <TableHead className="hidden xl:table-cell">Location</TableHead>}
                    {columnVisibility.status && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>}
                    {columnVisibility.createdAt && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent -ml-4" onClick={() => requestSort('createdAt')}>Created At {getSortIndicator('createdAt')}</Button></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedSiteVisits && sortedSiteVisits.length > 0 ? (
                    sortedSiteVisits.map(visit => {
                      const currentUserRole = visit.members.find(m => m.uid === profile?.uid)?.role;
                      const canEdit = currentUserRole === 'owner' || currentUserRole === 'editor' || canManageGlobal;
                      return (
                      <TableRow 
                        key={visit.id} 
                        data-state={selectedSiteVisitIds.includes(visit.id) ? "selected" : ""}
                        onClick={() => canEdit && router.push(`/site-visit/${visit.id}/edit`)}
                        className={canEdit ? 'cursor-pointer' : ''}
                      >
                        {canManageGlobal && (
                          <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedSiteVisitIds.includes(visit.id)}
                              onCheckedChange={(checked) => handleSelect(visit.id, !!checked)}
                              aria-label={`Select site visit for ${visit.title}`}
                            />
                          </TableCell>
                        )}
                        <TableCell className="font-medium">{visit.title}</TableCell>
                        {columnVisibility.client && <TableCell className="hidden md:table-cell">{visit.clientName || 'N/A'}</TableCell>}
                        {columnVisibility.project && <TableCell className="hidden lg:table-cell">{visit.projectName || 'N/A'}</TableCell>}
                        {columnVisibility.members &&
                          <TableCell className="hidden lg:table-cell">
                            <div className="flex items-center -space-x-2">
                              {(visit.members || []).slice(0, 3).map(member => (
                                <Avatar key={member.uid} className="h-8 w-8 border-2 border-background">
                                  <AvatarFallback>{member.displayName?.charAt(0) || '?'}</AvatarFallback>
                                </Avatar>
                              ))}
                              {visit.members && visit.members.length > 3 && (
                                <Avatar className="h-8 w-8 border-2 border-background">
                                  <AvatarFallback>+{visit.members.length - 3}</AvatarFallback>
                                </Avatar>
                              )}
                            </div>
                          </TableCell>
                        }
                        <TableCell>{visit.date ? `${format(new Date(visit.date), 'MMM dd, yyyy')}, ${visit.time}` : 'N/A'}</TableCell>
                        {columnVisibility.location && (
                            <TableCell className="hidden xl:table-cell">
                                {visit.latitude && visit.longitude ? (
                                     <a
                                        href={`https://www.google.com/maps/search/?api=1&query=${visit.latitude},${visit.longitude}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-1 text-primary hover:underline"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <MapPin className="h-4 w-4" />
                                        View Map
                                    </a>
                                ) : (
                                    visit.mapLocation ? <a href={visit.mapLocation} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline" onClick={(e) => e.stopPropagation()}>View Link</a> : 'N/A'
                                )}
                            </TableCell>
                        )}
                        {columnVisibility.status &&
                          <TableCell>
                            <Badge variant={visit.status === 'completed' ? 'default' : 'secondary'} className="capitalize">
                              {visit.status}
                            </Badge>
                          </TableCell>
                        }
                        {columnVisibility.createdAt && (
                          <TableCell className="text-sm">
                            {visit.createdAt ? format(new Date(visit.createdAt), 'MMM dd, yyyy p') : 'N/A'}
                          </TableCell>
                        )}
                      </TableRow>
                    )})
                  ) : (
                    <TableRow>
                      <TableCell colSpan={colSpan} className="text-center h-24">
                        {searchTerm ? 'No results found.' : 'No site visits have been created yet.'}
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
              This will permanently delete the {numSelected} selected site visits. This action cannot be undone.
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
