'use client';

import { isPrivilegedRole, isAssignedToRecord } from '@/lib/access-filter';

import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { 
  Trash2, 
  Search, 
  Wrench, 
  UserCheck, 
  Package, 
  Plus, 
  Pencil,
  Eye,
  Building2
} from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection } from 'firebase/firestore';
import { apiDeleteDoc } from '@/lib/api-mutations';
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
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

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
  const isStaffOrSales = useMemo(() => Boolean(profile) && !isPrivilegedRole(profile?.role), [profile]);

  const { generalTools, personalAssets } = useMemo(() => {
    if (!tools || !profile) {
      return { generalTools: [], personalAssets: [] };
    }
    
    const toolsWithDefaults = tools.map(t => ({...t, toolType: t.toolType || 'general'}));
    
    let filtered = toolsWithDefaults;

    if (isStaffOrSales) {
        filtered = toolsWithDefaults.filter(tool => isAssignedToRecord(tool, profile));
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
      if (!toolToDelete) return;
      try {
        await apiDeleteDoc(`generalTools/${toolToDelete.id}`);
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
    if (!canManage || selectedToolIds.length === 0) return;
    
    try {
      await Promise.all(selectedToolIds.map(id => apiDeleteDoc(`generalTools/${id}`)));
      toast({
        title: `${selectedToolIds.length} item(s) deleted.`
      });
      setSelectedToolIds([]);
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Error deleting items',
        description: e.message
      });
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
          <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              {canManage && <TableHead className="w-[44px] pl-4"></TableHead>}
              <TableHead className="py-2.5 pl-4 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
                Personnel / Assignee
              </TableHead>
              <TableHead className="py-2.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
                Total Assigned Assets
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedUsers.length > 0 ? (
              sortedUsers.map(([userId, { userName, assets }]) => {
                const initialLetter = userName ? userName.charAt(0).toUpperCase() : 'U';
                return (
                  <TableRow 
                    key={userId} 
                    data-state={assets.some(a => selectedToolIds.includes(a.id)) ? "selected" : undefined}
                    onClick={() => router.push(`/tools-and-assets/user/${userId}`)}
                    className="border-b border-gray-100/80 group transition-colors cursor-pointer hover:bg-[#f8fbf9]"
                  >
                    {canManage && (
                      <TableCell className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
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
                          className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                        />
                      </TableCell>
                    )}
                    <TableCell className="py-3 pl-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar className="h-8 w-8 bg-emerald-100 text-[#2e5b3e] font-bold text-xs">
                          <AvatarFallback>{initialLetter}</AvatarFallback>
                        </Avatar>
                        <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors">
                          {userName}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="py-3">
                      <Badge variant="outline" className="text-[10px] font-bold border-indigo-200 bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full">
                        {assets.length} item{assets.length !== 1 ? 's' : ''}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={canManage ? 3 : 2} className="text-center py-10">
                  <div className="flex flex-col items-center justify-center space-y-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                      <UserCheck className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-gray-900">No personal assets assigned</p>
                      <p className="text-xs text-gray-500">No equipment items allocated to staff members.</p>
                    </div>
                  </div>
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
        <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
          <TableRow className="hover:bg-transparent border-none">
            {canManage && (
              <TableHead className="w-[44px] pl-4">
                <Checkbox
                  checked={allSelectedInTab}
                  onCheckedChange={handleSelectAllInTab}
                  aria-label={`Select all ${type} tools`}
                  className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                />
              </TableHead>
            )}
            <TableHead className="py-2.5 pl-4 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
              Asset Name &amp; Type
            </TableHead>
            <TableHead className="py-2.5 hidden md:table-cell h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
              Brand
            </TableHead>
            <TableHead className="py-2.5 hidden lg:table-cell h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
              Model Number
            </TableHead>
            <TableHead className="py-2.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">
              Quantity
            </TableHead>
            {!isStaffOrSales && (
              <TableHead className="py-2.5 pr-5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider text-right h-9">
                Actions
              </TableHead>
            )}
          </TableRow>
        </TableHeader>

        <TableBody>
          {data.length > 0 ? (
            data.map(tool => {
              const isSelected = selectedToolIds.includes(tool.id);
              const initialLetter = tool.assetType ? tool.assetType.charAt(0).toUpperCase() : 'T';

              return (
                <TableRow 
                  key={tool.id} 
                  data-state={isSelected ? "selected" : undefined}
                  className={cn('border-b border-gray-100/80 group transition-colors cursor-pointer hover:bg-[#f8fbf9]')}
                  onClick={() => !isStaffOrSales && router.push(`/tools-and-assets/${tool.id}/edit`)}
                >
                  {canManage && (
                    <TableCell className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={(checked) => handleSelect(tool.id, !!checked)}
                        aria-label={`Select tool ${tool.assetType}`}
                        className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                      />
                    </TableCell>
                  )}

                  <TableCell className="py-3 pl-4">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                        {initialLetter}
                      </div>
                      <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors">
                        {tool.assetType}
                      </span>
                    </div>
                  </TableCell>

                  <TableCell className="py-3 hidden md:table-cell text-xs font-medium text-gray-600">
                    {tool.brand || <span className="text-gray-400">—</span>}
                  </TableCell>

                  <TableCell className="py-3 hidden lg:table-cell">
                    {tool.modelNumber ? (
                      <code className="text-[11px] font-mono font-bold bg-gray-100/80 text-gray-700 px-2 py-0.5 rounded-md border border-gray-200/60">
                        {tool.modelNumber}
                      </code>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </TableCell>

                  <TableCell className="py-3">
                    <Badge variant="outline" className="text-[10px] font-bold border-emerald-200 bg-emerald-50 text-[#2e5b3e] px-2.5 py-0.5 rounded-full">
                      {tool.quantity} Qty
                    </Badge>
                  </TableCell>

                  {!isStaffOrSales && (
                    <TableCell className="py-3 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-7 w-7 rounded-lg text-gray-400 hover:text-[#52ab76] hover:bg-emerald-50 opacity-80 group-hover:opacity-100 transition-all" 
                          onClick={() => router.push(`/tools-and-assets/${tool.id}/edit`)} 
                          title={canManage ? "Edit" : "View"}
                        >
                          {canManage ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </Button>

                        {canManage && (
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-7 w-7 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 opacity-80 group-hover:opacity-100 transition-all" 
                            onClick={() => setToolToDelete(tool)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })
          ) : (
            <TableRow>
              <TableCell colSpan={colSpan} className="text-center py-10">
                <div className="flex flex-col items-center justify-center space-y-2.5">
                  <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                    <Wrench className="h-5 w-5" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-gray-900">No assets found</p>
                    <p className="text-xs text-gray-500">
                      {searchTerm ? 'No assets match your search filter.' : 'No general tools or equipment recorded.'}
                    </p>
                  </div>
                  {canManage && !searchTerm && (
                    <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                      <Link href="/tools-and-assets/new">
                        <Plus className="mr-1 h-3.5 w-3.5" /> Add Tool/Asset
                      </Link>
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-5 p-3 sm:p-5 max-w-7xl mx-auto">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-48 rounded-lg" />
          <Skeleton className="h-9 w-36 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
        <Card className="rounded-xl border border-gray-100">
          <CardHeader className="py-4"><Skeleton className="h-6 w-36" /></CardHeader>
          <CardContent><Skeleton className="h-64 w-full rounded-xl" /></CardContent>
        </Card>
      </div>
    );
  }
  
  const numSelected = selectedToolIds.length;

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Tools &amp; Assets</h1>
            <Badge variant="outline" className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80">
              {tools?.length || 0} Total Items
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            {isStaffOrSales ? "View your personal assigned equipment." : "Manage inventory equipment, brands, model numbers, and staff allocations."}
          </p>
        </div>

        {canManage && (
          <Button asChild className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all">
            <Link href="/tools-and-assets/new">
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add Tool/Asset
            </Link>
          </Button>
        )}
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">General Tools</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{generalTools.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <Wrench className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Personal Assets</p>
              <p className="text-xl font-bold text-indigo-700">{personalAssets.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <UserCheck className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-cyan-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Quantity</p>
              <p className="text-xl font-bold text-cyan-700">
                {(tools || []).reduce((acc, t) => acc + (t.quantity || 1), 0)}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-cyan-50 text-cyan-600">
              <Package className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Batch Actions Toolbar */}
      {canManage && numSelected > 0 && (
        <div className="flex items-center justify-between bg-emerald-50/80 border border-emerald-200/80 px-4 py-2.5 rounded-xl shadow-2xs">
          <div className="flex items-center gap-2">
            <Badge className="bg-[#52ab76] text-white font-bold rounded-md px-2 py-0.5 text-xs">
              {numSelected} Selected
            </Badge>
            <span className="text-xs font-semibold text-[#2e5b3e]">
              Asset{numSelected > 1 ? 's' : ''} selected for batch management
            </span>
          </div>

          <Button 
            variant="destructive" 
            size="sm" 
            onClick={() => setShowBatchDeleteConfirm(true)} 
            className="h-8 text-xs font-bold rounded-lg px-3 gap-1.5 shadow-2xs"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete Selected
          </Button>
        </div>
      )}

      {/* Main Table Container */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs defaultValue={isStaffOrSales ? "personal" : "general"}>
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <TabsList className={cn("bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto", isStaffOrSales ? "grid-cols-1" : "grid-cols-2")}>
                {!isStaffOrSales && (
                  <TabsTrigger value="general" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                    <Wrench className="h-3.5 w-3.5" />
                    General Tools
                    <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                      {generalTools.length}
                    </Badge>
                  </TabsTrigger>
                )}
                <TabsTrigger value="personal" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <UserCheck className="h-3.5 w-3.5" />
                  Personal Assets
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-indigo-50 text-indigo-700">
                    {personalAssets.length}
                  </Badge>
                </TabsTrigger>
              </TabsList>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                <Input
                  placeholder={isStaffOrSales ? "Search your assets..." : "Search asset, brand, model, user..."}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8.5 h-8.5 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {!isStaffOrSales && (
              <TabsContent value="general" className="m-0">
                {renderToolsTable(generalTools, 'general')}
              </TabsContent>
            )}
            <TabsContent value="personal" className="m-0">
              {renderToolsTable(personalAssets, 'personal')}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      {/* Single Delete Confirmation */}
      <AlertDialog open={!!toolToDelete} onOpenChange={() => setToolToDelete(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-gray-900">Confirm Deletion</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-500">
              Are you sure you want to delete the item "{toolToDelete?.assetType}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg text-xs font-semibold">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white">
              Delete Item
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Batch Delete Confirmation */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-gray-900">Confirm Batch Delete</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-500">
              Are you sure you want to delete {numSelected} selected item(s)? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg text-xs font-semibold">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white">
              Delete Selected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
