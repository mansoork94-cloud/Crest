'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, Edit, Eye } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { GeneralTool } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useRouter } from "next/navigation";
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
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

export default function ToolsAndAssetsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  
  const [toolToDelete, setToolToDelete] = useState<GeneralTool | null>(null);
  const [selectedToolIds, setSelectedToolIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  const toolsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'generalTools');
  }, [firestore]);

  const { data: tools, isLoading: isToolsLoading } = useCollection<GeneralTool>(toolsCollection);
  
  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);
  const isStaffOrSales = useMemo(() => profile?.role === 'staff' || profile?.role === 'sales', [profile]);

  const { generalTools, personalAssets } = useMemo(() => {
    if (!tools || !profile) {
      return { generalTools: [], personalAssets: [] };
    }
    
    const toolsWithDefaults = tools.map(t => ({...t, toolType: t.toolType || 'general'}));
    
    let filtered = toolsWithDefaults;

    // Visibility filtering for staff/sales
    if (isStaffOrSales) {
        filtered = toolsWithDefaults.filter(tool => 
            tool.toolType === 'personal' && tool.assignedToUid === profile.uid
        );
    }

    if (searchTerm) {
      const lowercasedFilter = searchTerm.toLowerCase();
      filtered = filtered.filter(tool => 
        tool.assetType.toLowerCase().includes(lowercasedFilter) ||
        (tool.brand || '').toLowerCase().includes(lowercasedFilter) ||
        (tool.modelNumber || '').toLowerCase().includes(lowercasedFilter) ||
        (tool.assignedToName || '').toLowerCase().includes(lowercasedFilter)
      );
    }
    
    const general = filtered.filter(t => t.toolType === 'general');
    const personal = filtered.filter(t => t.toolType === 'personal');
    
    return { generalTools: general, personalAssets: personal };
  }, [tools, searchTerm, profile, isStaffOrSales]);

  const isLoading = isToolsLoading || isAuthLoading;

  const handleDelete = async () => {
      if (!firestore || !toolToDelete) return;
      const toolRef = doc(firestore, 'generalTools', toolToDelete.id);
      try {
        await writeBatch(firestore).delete(toolRef).commit();
        toast({
          title: 'Item Deleted',
          description: `"${toolToDelete.assetType}" has been deleted.`,
        });
      } catch (error: any) {
        toast({
          variant: 'destructive',
          title: 'Error Deleting Item',
          description: error.message,
        });
      } finally {
        setToolToDelete(null);
      }
  };
  
  const handleBatchDelete = async () => {
    if (!firestore || !canManage || selectedToolIds.length === 0) return;
    
    const batch = writeBatch(firestore);
    selectedToolIds.forEach(id => {
      const docRef = doc(firestore, 'generalTools', id);
      batch.delete(docRef);
    });

    try {
      await batch.commit();
      toast({
        title: `${selectedToolIds.length} item(s) deleted.`
      });
      setSelectedToolIds([]);
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Error deleting items',
        description: e.message
      })
    } finally {
      setShowBatchDeleteConfirm(false);
    }
  };

  const handleSelect = (toolId: string, checked: boolean) => {
    setSelectedToolIds(prev =>
      checked ? [...prev, toolId] : prev.filter(id => id !== toolId)
    );
  };
  
  const renderToolsTable = (data: GeneralTool[], type: 'general' | 'personal') => {
    if (type === 'personal' && !isStaffOrSales) {
      const personalAssetsByUser = data.reduce((acc, asset) => {
        const userId = asset.assignedToUid || 'unassigned';
        if (!acc[userId]) {
          acc[userId] = {
            userName: asset.assignedToName || 'Unassigned',
            assets: []
          };
        }
        acc[userId].assets.push(asset);
        return acc;
      }, {} as Record<string, { userName: string; assets: GeneralTool[] }>);

      const sortedUsers = Object.entries(personalAssetsByUser).sort((a, b) => a[1].userName.localeCompare(b[1].userName));

      return (
        <Table>
          <TableHeader>
            <TableRow>
              {canManage && <TableHead className="w-[50px] px-4"></TableHead>}
              <TableHead>Assigned To</TableHead>
              <TableHead>Total Assets</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedUsers.length > 0 ? (
              sortedUsers.map(([userId, { userName, assets }]) => (
                <TableRow 
                  key={userId} 
                  data-state={assets.some(a => selectedToolIds.includes(a.id)) ? "selected" : ""}
                  onClick={() => router.push(`/tools-and-assets/user/${userId}`)}
                  className='cursor-pointer'
                >
                  {canManage && (
                    <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={assets.every(a => selectedToolIds.includes(a.id))}
                        onCheckedChange={(checked) => {
                            const assetIds = assets.map(a => a.id);
                            if (checked) {
                              setSelectedToolIds(prev => [...new Set([...prev, ...assetIds])]);
                            } else {
                              setSelectedToolIds(prev => prev.filter(id => !assetIds.includes(id)));
                            }
                        }}
                      />
                    </TableCell>
                  )}
                  <TableCell className="font-medium">{userName}</TableCell>
                  <TableCell>{assets.length}</TableCell>
                </TableRow>
              ))
            ) : (
                <TableRow>
                    <TableCell colSpan={canManage ? 3 : 2} className="text-center h-24">
                        {searchTerm ? 'No results found.' : `No personal assets found.`}
                    </TableCell>
                </TableRow>
            )}
          </TableBody>
        </Table>
      )
    }

    const allSelectedInTab = data.length > 0 && data.every(t => selectedToolIds.includes(t.id));
    
    const handleSelectAllInTab = (checked: boolean | 'indeterminate') => {
        const ids = data.map(t => t.id);
        if (checked) {
            setSelectedToolIds(prev => [...new Set([...prev, ...ids])]);
        } else {
            setSelectedToolIds(prev => prev.filter(id => !ids.includes(id)));
        }
    };
    
    const colSpan = (canManage ? 1 : 0) + 4 + (!isStaffOrSales ? 1 : 0);

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    {canManage && (
                        <TableHead className="w-[50px] px-4">
                            <Checkbox
                                checked={allSelectedInTab}
                                onCheckedChange={handleSelectAllInTab}
                                aria-label={`Select all ${type} tools`}
                            />
                        </TableHead>
                    )}
                    <TableHead>Asset Type</TableHead>
                    <TableHead className="hidden md:table-cell">Brand</TableHead>
                    <TableHead className="hidden lg:table-cell">Model Number</TableHead>
                    <TableHead>Quantity</TableHead>
                    {!isStaffOrSales && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
            </TableHeader>
            <TableBody>
                {data.length > 0 ? (
                    data.map(tool => (
                        <TableRow 
                            key={tool.id} 
                            data-state={selectedToolIds.includes(tool.id) ? "selected" : ""}
                            className={cn(!isStaffOrSales && 'cursor-pointer')}
                            onClick={() => !isStaffOrSales && router.push(`/tools-and-assets/${tool.id}/edit`)}
                        >
                            {canManage && (
                                <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                                    <Checkbox
                                        checked={selectedToolIds.includes(tool.id)}
                                        onCheckedChange={(checked) => handleSelect(tool.id, !!checked)}
                                        aria-label={`Select tool ${tool.assetType}`}
                                    />
                                </TableCell>
                            )}
                            <TableCell className="font-medium">{tool.assetType}</TableCell>
                            <TableCell className="hidden md:table-cell">{tool.brand || '-'}</TableCell>
                            <TableCell className="hidden lg:table-cell">{tool.modelNumber || '-'}</TableCell>
                            <TableCell>{tool.quantity}</TableCell>
                            {!isStaffOrSales && (
                                <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                                    <div className="flex justify-end gap-2">
                                    <Button variant="ghost" size="icon" asChild title={canManage ? "Edit" : "View"}>
                                        <Link href={`/tools-and-assets/${tool.id}/edit`}>
                                            {canManage ? <Edit className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                        </Link>
                                    </Button>
                                    {canManage && (
                                        <Button variant="ghost" size="icon" onClick={() => setToolToDelete(tool)}>
                                            <Trash2 className="text-destructive h-4 w-4" />
                                        </Button>
                                    )}
                                    </div>
                                </TableCell>
                            )}
                        </TableRow>
                    ))
                ) : (
                    <TableRow>
                        <TableCell colSpan={colSpan} className="text-center h-24">
                            {searchTerm ? 'No results found.' : `No ${type} tools or assets found.`}
                        </TableCell>
                    </TableRow>
                )}
            </TableBody>
        </Table>
    );
  };


  if (isLoading) {
       return (
        <div>
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-headline font-bold">Tools &amp; Assets</h1>
            <Skeleton className="h-10 w-36" />
          </div>
          <Card>
            <CardHeader>
              <Skeleton className="h-7 w-64" />
              <Skeleton className="h-4 w-80 mt-2" />
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Skeleton key="loading-1" className="h-12 w-full" />
                <Skeleton key="loading-2" className="h-12 w-full" />
                <Skeleton key="loading-3" className="h-12 w-full" />
              </div>
            </CardContent>
          </Card>
        </div>
      );
  }
  
  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Tools &amp; Assets</h1>
        {canManage && (
          <div className="flex gap-2">
            <Button asChild>
              <Link href="/tools-and-assets/new">
                <PlusCircle />
                Add Tool/Asset
              </Link>
            </Button>
          </div>
        )}
      </div>

       {canManage && selectedToolIds.length > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{selectedToolIds.length} item{selectedToolIds.length > 1 ? 's' : ''} selected</span>
            <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
            </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Tools &amp; Assets Management</CardTitle>
          <CardDescription>
            {isStaffOrSales ? "View your assigned tools and assets." : "Manage all general tools and assets."}
          </CardDescription>
        </CardHeader>
        <CardContent>
            <>
              <div className="flex items-center py-4">
                  <div className="relative w-full max-w-sm">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                          placeholder={isStaffOrSales ? "Search your assets..." : "Search by asset type, brand, model, or user..."}
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
              </div>
              <Tabs defaultValue={isStaffOrSales ? "personal" : "general"}>
                  <TabsList className={cn("grid w-full", isStaffOrSales ? "grid-cols-1" : "grid-cols-2")}>
                      {!isStaffOrSales && <TabsTrigger value="general">General Tools</TabsTrigger>}
                      <TabsTrigger value="personal">Personal Assets</TabsTrigger>
                  </TabsList>
                  {!isStaffOrSales && (
                    <TabsContent value="general" className="mt-4">
                        {renderToolsTable(generalTools, 'general')}
                    </TabsContent>
                  )}
                  <TabsContent value="personal" className="mt-4">
                      {renderToolsTable(personalAssets, 'personal')}
                  </TabsContent>
              </Tabs>
            </>
        </CardContent>
      </Card>

      <AlertDialog open={!!toolToDelete} onOpenChange={() => setToolToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the item "{toolToDelete?.assetType}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className={buttonVariants({ variant: "destructive" })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {selectedToolIds.length} item(s). This action cannot be undone.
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
