'use client';

import { useState, useMemo } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { GeneralTool } from '@/lib/types';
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
import { Badge } from '@/components/ui/badge';

export default function ToolsAndAssetsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const toolsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'generalTools');
  }, [firestore]);

  const { data: tools, isLoading: isToolsLoading } = useCollection<GeneralTool>(toolsCollection);
  
  const filteredTools = useMemo(() => {
    if (!tools) return [];
    if (!searchTerm) return tools;

    const lowercasedFilter = searchTerm.toLowerCase();
    return tools.filter(tool => 
      tool.assetType.toLowerCase().includes(lowercasedFilter) ||
      (tool.brand || '').toLowerCase().includes(lowercasedFilter) ||
      (tool.modelNumber || '').toLowerCase().includes(lowercasedFilter) ||
      (tool.assignedToName || '').toLowerCase().includes(lowercasedFilter)
    );
  }, [tools, searchTerm]);

  const isLoading = isToolsLoading || isAuthLoading;

  const handleBatchDelete = async () => {
    if (!firestore || selectedIds.length === 0) return;

    const batch = writeBatch(firestore);
    selectedIds.forEach(id => {
        const docRef = doc(firestore, 'generalTools', id);
        batch.delete(docRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedIds.length} tool(s)/asset(s) have been deleted.`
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
      setSelectedIds(filteredTools?.map(d => d.id) || []);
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
  const allSelected = filteredTools && filteredTools.length > 0 && numSelected === filteredTools.length;
  const isIndeterminate = numSelected > 0 && numSelected < (filteredTools?.length || 0);

  const canManage = profile?.role === 'admin' || profile?.role === 'manager';

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Tools & Assets</h1>
        {canManage && (
          <Button asChild>
            <Link href="/tools-and-assets/new">
              <PlusCircle />
              Add Tool/Asset
            </Link>
          </Button>
        )}
      </div>

      {canManage && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} item{numSelected > 1 ? 's' : ''} selected</span>
            <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
            </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Tools & Assets Management</CardTitle>
          <CardDescription>
            Manage all general tools and assets.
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
                          placeholder="Search by asset type, brand, model, or user..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    {canManage && (
                      <TableHead className="w-[50px] px-4">
                        <Checkbox
                          checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                          onCheckedChange={handleSelectAll}
                          aria-label="Select all tools and assets"
                        />
                      </TableHead>
                    )}
                    <TableHead>Type</TableHead>
                    <TableHead>Asset Type</TableHead>
                    <TableHead>Brand</TableHead>
                    <TableHead>Model Number</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead>Assigned To</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTools && filteredTools.length > 0 ? (
                    filteredTools.map(tool => (
                      <TableRow 
                        key={tool.id} 
                        data-state={selectedIds.includes(tool.id) ? "selected" : ""}
                        onClick={() => router.push(`/tools-and-assets/${tool.id}/edit`)}
                        className="cursor-pointer"
                      >
                        {canManage && (
                          <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedIds.includes(tool.id)}
                              onCheckedChange={(checked) => handleSelect(tool.id, !!checked)}
                              aria-label={`Select tool ${tool.assetType}`}
                            />
                          </TableCell>
                        )}
                        <TableCell>
                          <Badge variant={tool.toolType === 'personal' ? 'secondary' : 'outline'} className="capitalize">{tool.toolType}</Badge>
                        </TableCell>
                        <TableCell className="font-medium">{tool.assetType}</TableCell>
                        <TableCell>{tool.brand || 'N/A'}</TableCell>
                        <TableCell>{tool.modelNumber || 'N/A'}</TableCell>
                        <TableCell>{tool.quantity ?? 'N/A'}</TableCell>
                        <TableCell>{tool.assignedToName || 'N/A'}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={canManage ? 7 : 6} className="text-center h-24">
                        {searchTerm ? 'No results found.' : 'No tools or assets have been created yet.'}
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
              This will permanently delete the {numSelected} selected item(s). This action cannot be undone.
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
