'use client';

import { useState, useMemo } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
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

export default function AmcPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedAmcIds, setSelectedAmcIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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
      const mccId = amc.mccId?.toLowerCase() || '';
      
      return name.includes(lowercasedFilter) ||
             clientName.includes(lowercasedFilter) ||
             amcType.includes(lowercasedFilter) ||
             mccId.includes(lowercasedFilter);
    });
  }, [amcs, searchTerm]);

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
      setSelectedAmcIds(filteredAmcs?.map(c => c.id) || []);
    } else {
      setSelectedAmcIds([]);
    }
  };

  const handleSelect = (amcId: string, checked: boolean) => {
    setSelectedAmcIds(prev =>
      checked ? [...prev, amcId] : prev.filter(id => id !== amcId)
    );
  };

  const numSelected = selectedAmcIds.length;
  const allSelected = filteredAmcs && filteredAmcs.length > 0 && numSelected === filteredAmcs.length;
  const isIndeterminate = numSelected > 0 && numSelected < (filteredAmcs?.length || 0);

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">AMC</h1>
        <Button asChild>
          <Link href="/amc/new">
            <PlusCircle />
            Create AMC
          </Link>
        </Button>
      </div>

      {numSelected > 0 && (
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
          <CardTitle>AMC Management</CardTitle>
          <CardDescription>
            Manage all Annual Maintenance Contracts.
          </CardDescription>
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
                          placeholder="Search by name, client, type, or MCC ID..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[50px] px-4">
                      <Checkbox
                        checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                        onCheckedChange={handleSelectAll}
                        aria-label="Select all AMCs"
                      />
                    </TableHead>
                    <TableHead>AMC Name</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>AMC Type</TableHead>
                    <TableHead>MCC ID</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Entity Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAmcs && filteredAmcs.length > 0 ? (
                    filteredAmcs.map(amc => (
                      <TableRow 
                        key={amc.id} 
                        data-state={selectedAmcIds.includes(amc.id) ? "selected" : ""}
                        onClick={() => router.push(`/amc/${amc.id}`)} 
                        className="cursor-pointer"
                      >
                        <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={selectedAmcIds.includes(amc.id)}
                            onCheckedChange={(checked) => handleSelect(amc.id, !!checked)}
                            aria-label={`Select AMC for ${amc.clientName}`}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{amc.name}</TableCell>
                        <TableCell className="font-medium">{amc.clientName}</TableCell>
                        <TableCell>{amc.amcType}</TableCell>
                        <TableCell>{amc.mccId || 'N/A'}</TableCell>
                        <TableCell>
                          <Badge variant={amc.status === 'active' ? 'default' : 'secondary'} className="capitalize">
                            {amc.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{amc.entityStatus || 'N/A'}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center">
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
