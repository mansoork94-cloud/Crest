'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, Save } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { GeneralTool, UserProfile } from '@/lib/types';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function ToolsAndAssetsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  
  const [editableTools, setEditableTools] = useState<GeneralTool[]>([]);
  const [originalTools, setOriginalTools] = useState<GeneralTool[]>([]);
  const [toolToDelete, setToolToDelete] = useState<GeneralTool | null>(null);

  const toolsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'generalTools');
  }, [firestore]);

  const { data: tools, isLoading: isToolsLoading } = useCollection<GeneralTool>(toolsCollection);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffAndUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager')
  ), [allUsers]);

  useEffect(() => {
      if (tools) {
          const toolsWithDefaults = tools.map(t => ({...t, toolType: t.toolType || 'general'}));
          setEditableTools(toolsWithDefaults);
          setOriginalTools(toolsWithDefaults);
      }
  }, [tools]);
  
  const filteredTools = useMemo(() => {
    if (!editableTools) return [];
    if (!searchTerm) return editableTools;

    const lowercasedFilter = searchTerm.toLowerCase();
    return editableTools.filter(tool => 
      tool.assetType.toLowerCase().includes(lowercasedFilter) ||
      (tool.brand || '').toLowerCase().includes(lowercasedFilter) ||
      (tool.modelNumber || '').toLowerCase().includes(lowercasedFilter) ||
      (tool.assignedToName || '').toLowerCase().includes(lowercasedFilter)
    );
  }, [editableTools, searchTerm]);

  const isLoading = isToolsLoading || isAuthLoading || isUsersLoading;
  
  const canManage = profile?.role === 'admin' || profile?.role === 'manager';

  const handleInputChange = (id: string, field: keyof GeneralTool, value: any) => {
      setEditableTools(prevTools =>
          prevTools.map(tool => {
              if (tool.id === id) {
                  const updatedTool = { ...tool, [field]: value };
                  if (field === 'toolType' && value === 'personal') {
                      updatedTool.quantity = 1;
                  }
                  if (field === 'toolType' && value === 'general') {
                      updatedTool.assignedToUid = undefined;
                      updatedTool.assignedToName = undefined;
                  }
                  if (field === 'assignedToUid' && value === 'unassign') {
                      updatedTool.assignedToUid = undefined;
                  }
                  return updatedTool;
              }
              return tool;
          })
      );
  };
  
  const handleSaveChanges = async () => {
    if (!firestore || !canManage) return;
    
    const batch = writeBatch(firestore);
    let changesCount = 0;

    editableTools.forEach(tool => {
        const originalTool = originalTools.find(o => o.id === tool.id);
        if (originalTool && JSON.stringify(tool) !== JSON.stringify(originalTool)) {
            const toolRef = doc(firestore, 'generalTools', tool.id);
            const { id, ...dataToSave } = tool;

            if (dataToSave.toolType === 'personal') {
                dataToSave.quantity = 1;
                if (dataToSave.assignedToUid) {
                    const assignedUser = staffAndUsers.find(u => u.uid === dataToSave.assignedToUid);
                    dataToSave.assignedToName = assignedUser?.displayName || assignedUser?.email;
                }
            } else { // general
                dataToSave.assignedToUid = undefined;
                dataToSave.assignedToName = undefined;
            }
            
            batch.update(toolRef, dataToSave as any);
            changesCount++;
        }
    });

    if (changesCount > 0) {
        try {
            await batch.commit();
            toast({
                title: "Changes Saved",
                description: `${changesCount} item(s) have been successfully updated.`
            });
            setOriginalTools(editableTools); // Re-sync original state
        } catch (error: any) {
             toast({
                variant: "destructive",
                title: "Error Saving",
                description: error.message,
            });
        }
    } else {
        toast({
            title: "No Changes",
            description: "There were no changes to save.",
        });
    }
  };

  const handleDelete = async () => {
      if (!firestore || !toolToDelete) return;
      const toolRef = doc(firestore, 'generalTools', toolToDelete.id);
      try {
        await writeBatch(firestore).delete(toolRef).commit();
        toast({
          title: 'Item Deleted',
          description: `"${toolToDelete.assetType}" has been deleted.`,
        });
        setEditableTools(prev => prev.filter(t => t.id !== toolToDelete.id));
        setOriginalTools(prev => prev.filter(t => t.id !== toolToDelete.id));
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
            <Button onClick={handleSaveChanges}><Save className="mr-2 h-4 w-4" /> Save Changes</Button>
            <Button asChild>
              <Link href="/tools-and-assets/new">
                <PlusCircle />
                Add Tool/Asset
              </Link>
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tools &amp; Assets Management</CardTitle>
          <CardDescription>
            Manage all general tools and assets. Click on a cell to edit.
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
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Asset Type</TableHead>
                    <TableHead>Brand</TableHead>
                    <TableHead>Model Number</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead>Assigned To</TableHead>
                    {canManage && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTools && filteredTools.length > 0 ? (
                    filteredTools.map(tool => (
                      <TableRow key={tool.id}>
                        <TableCell className="w-[150px]">
                           <Select value={tool.toolType || 'general'} onValueChange={(value) => handleInputChange(tool.id, 'toolType', value)} disabled={!canManage}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="general">General Tool</SelectItem>
                                <SelectItem value="personal">Personal Asset</SelectItem>
                              </SelectContent>
                           </Select>
                        </TableCell>
                        <TableCell>
                          <Input value={tool.assetType} onChange={e => handleInputChange(tool.id, 'assetType', e.target.value)} disabled={!canManage} />
                        </TableCell>
                        <TableCell>
                          <Input value={tool.brand || ''} onChange={e => handleInputChange(tool.id, 'brand', e.target.value)} disabled={!canManage} />
                        </TableCell>
                        <TableCell>
                          <Input value={tool.modelNumber || ''} onChange={e => handleInputChange(tool.id, 'modelNumber', e.target.value)} disabled={!canManage} />
                        </TableCell>
                        <TableCell className="w-[100px]">
                          <Input type="number" value={tool.quantity ?? ''} onChange={e => handleInputChange(tool.id, 'quantity', e.target.value)} disabled={!canManage} />
                        </TableCell>
                        <TableCell className="w-[200px]">
                           <Select value={tool.assignedToUid || ''} onValueChange={(value) => handleInputChange(tool.id, 'assignedToUid', value)} disabled={!canManage || tool.toolType !== 'personal' || isUsersLoading}>
                              <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="unassign">Unassigned</SelectItem>
                                {staffAndUsers.map(user => (
                                    <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                ))}
                              </SelectContent>
                           </Select>
                        </TableCell>
                        {canManage && 
                          <TableCell className="text-right">
                              <Button variant="ghost" size="icon" onClick={() => setToolToDelete(tool)}>
                                  <Trash2 className="text-destructive h-4 w-4" />
                              </Button>
                          </TableCell>
                        }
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
    </div>
  );
}
