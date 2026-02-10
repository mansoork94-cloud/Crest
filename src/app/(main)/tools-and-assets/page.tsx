'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, Edit, ChevronDown, ChevronRight } from "lucide-react";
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
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import React from 'react';


export default function ToolsAndAssetsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  
  const [toolToDelete, setToolToDelete] = useState<GeneralTool | null>(null);
  const [selectedToolIds, setSelectedToolIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [expandedUserIds, setExpandedUserIds] = useState<string[]>([]);

  const toolsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'generalTools');
  }, [firestore]);

  const { data: tools, isLoading: isToolsLoading } = useCollection<GeneralTool>(toolsCollection);
  
  const { generalTools, personalAssets } = useMemo(() => {
    if (!tools) {
      return { generalTools: [], personalAssets: [] };
    }
    
    const toolsWithDefaults = tools.map(t => ({...t, toolType: t.toolType || 'general'}));
    
    let filtered = toolsWithDefaults;
    if (searchTerm) {
      const lowercasedFilter = searchTerm.toLowerCase();
      filtered = toolsWithDefaults.filter(tool => 
        tool.assetType.toLowerCase().includes(lowercasedFilter) ||
        (tool.brand || '').toLowerCase().includes(lowercasedFilter) ||
        (tool.modelNumber || '').toLowerCase().includes(lowercasedFilter) ||
        (tool.assignedToName || '').toLowerCase().includes(lowercasedFilter)
      );
    }
    
    const general = filtered.filter(t => t.toolType === 'general');
    const personal = filtered.filter(t => t.toolType === 'personal');
    
    return { generalTools: general, personalAssets: personal };
  }, [tools, searchTerm]);

  const isLoading = isToolsLoading || isAuthLoading;
  
  const canManage = profile?.role === 'admin' || profile?.role === 'manager';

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

  const numSelected = selectedToolIds.length;

  const toggleExpandUser = (userId: string) => {
    setExpandedUserIds(prev => 
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };
  
  const handleSelect = (toolId: string, checked: boolean) => {
    setSelectedToolIds(prev =>
      checked ? [...prev, toolId] : prev.filter(id => id !== toolId)
    );
  };
  
  const renderToolsTable = (data: GeneralTool[], type: 'general' | 'personal') => {
    if (type === 'personal') {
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
              <TableHead className="w-[50px] px-2"></TableHead>
              <TableHead>Assigned To</TableHead>
              <TableHead>Total Assets</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedUsers.length > 0 ? (
              sortedUsers.map(([userId, { userName, assets }]) => {
                const isExpanded = expandedUserIds.includes(userId);
                return (
                  <React.Fragment key={userId}>
                    <TableRow onClick={() => toggleExpandUser(userId)} className="cursor-pointer">
                      <TableCell className="px-2">
                        <Button variant="ghost" size="icon">
                          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </Button>
                      </TableCell>
                      <TableCell className="font-medium">{userName}</TableCell>
                      <TableCell>{assets.length}</TableCell>
                    </TableRow>
                    {isExpanded && (
                      <TableRow>
                        <TableCell colSpan={3} className="p-0 bg-muted/50">
                          <div className="p-4">
                            <h4 className="font-semibold mb-2">Assets for {userName}</h4>
                            <div className="rounded-md border bg-card">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    {canManage && <TableHead className="w-[50px] px-4"></TableHead>}
                                    <TableHead>Asset Type</TableHead>
                                    <TableHead>Brand</TableHead>
                                    <TableHead>Model Number</TableHead>
                                    {canManage && <TableHead className="text-right">Actions</TableHead>}
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {assets.map(asset => (
                                    <TableRow key={asset.id} data-state={selectedToolIds.includes(asset.id) ? "selected" : ""}>
                                      {canManage && (
                                        <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                                          <Checkbox
                                            checked={selectedToolIds.includes(asset.id)}
                                            onCheckedChange={(checked) => handleSelect(asset.id, !!checked)}
                                          />
                                        </TableCell>
                                      )}
                                      <TableCell>{asset.assetType}</TableCell>
                                      <TableCell>{asset.brand || '-'}</TableCell>
                                      <TableCell>{asset.modelNumber || '-'}</TableCell>
                                      {canManage && (
                                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                                          <div className="flex justify-end">
                                            <Button variant="ghost" size="icon" asChild>
                                              <Link href={`/tools-and-assets/${asset.id}/edit`}>
                                                <Edit className="h-4 w-4" />
                                              </Link>
                                            </Button>
                                            <Button variant="ghost" size="icon" onClick={() => setToolToDelete(asset)}>
                                              <Trash2 className="text-destructive h-4 w-4" />
                                            </Button>
                                          </div>
                                        </TableCell>
                                      )}
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                )
              })
            ) : (
                <TableRow>
                    <TableCell colSpan={3} className="text-center h-24">
                        {searchTerm ? 'No results found.' : `No personal assets have been created yet.`}
                    </TableCell>
                </TableRow>
            )}
          </TableBody>
        </Table>
      )
    }

    const allSelectedInTab = data.length > 0 && data.every(t => selectedToolIds.includes(t.id));
    const isIndeterminateInTab = data.some(t => selectedToolIds.includes(t.id)) && !allSelectedInTab;
    
    const handleSelectAllInTab = (checked: boolean | 'indeterminate') => {
        const ids = data.map(t => t.id);
        if (checked) {
            setSelectedToolIds(prev => [...new Set([...prev, ...ids])]);
        } else {
            setSelectedToolIds(prev => prev.filter(id => !ids.includes(id)));
        }
    };
    
    const colSpan = (canManage ? 1 : 0) + 4 + (canManage ? 1 : 0);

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
                    <TableHead>Brand</TableHead>
                    <TableHead>Model Number</TableHead>
                    <TableHead>Quantity</TableHead>
                    {canManage && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
            </TableHeader>
            <TableBody>
                {data.length > 0 ? (
                    data.map(tool => (
                        <TableRow 
                            key={tool.id} 
                            data-state={selectedToolIds.includes(tool.id) ? "selected" : ""}
                            className={canManage ? 'cursor-pointer' : ''}
                            onClick={() => canManage && router.push(`/tools-and-assets/${tool.id}/edit`)}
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
                            <TableCell>{tool.brand || '-'}</TableCell>
                            <TableCell>{tool.modelNumber || '-'}</TableCell>
                            <TableCell>{tool.quantity}</TableCell>
                            {canManage && 
                                <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                                    <div className="flex justify-end">
                                      <Button variant="ghost" size="icon" asChild>
                                          <Link href={`/tools-and-assets/${tool.id}/edit`}>
                                              <Edit className="h-4 w-4" />
                                          </Link>
                                      </Button>
                                      <Button variant="ghost" size="icon" onClick={() => setToolToDelete(tool)}>
                                          <Trash2 className="text-destructive h-4 w-4" />
                                      </Button>
                                    </div>
                                </TableCell>
                            }
                        </TableRow>
                    ))
                ) : (
                    <TableRow>
                        <TableCell colSpan={colSpan} className="text-center h-24">
                            {searchTerm ? 'No results found.' : `No ${type} tools or assets have been created yet.`}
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
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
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
          <CardTitle>Tools &amp; Assets Management</CardTitle>
          <CardDescription>
            Manage all general tools and assets.
          </CardDescription>
        </CardHeader>
        <CardContent>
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
              <Tabs defaultValue="general">
                  <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="general">General Tools</TabsTrigger>
                      <TabsTrigger value="personal">Personal Assets</TabsTrigger>
                  </TabsList>
                  <TabsContent value="general" className="mt-4">
                      {renderToolsTable(generalTools, 'general')}
                  </TabsContent>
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
              This will permanently delete {numSelected} item(s). This action cannot be undone.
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
