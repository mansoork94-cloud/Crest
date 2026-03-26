'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search, MapPin, Columns, ArrowUp, ArrowDown, Clock, CheckCircle2, X, FileText, Edit } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Troubleshooting } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, differenceInMinutes } from 'date-fns';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

const statusStyles: Record<string, string> = {
  'Pending': 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border-red-200',
  'In Progress': 'bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300 border-orange-200',
  'Resolved': 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300 border-green-200',
  'Cancelled': 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

export default function TroubleshootingPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedTroubleshootingIds, setSelectedTroubleshootingIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  type SortableKey = keyof Troubleshooting;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    client: true,
    project: true,
    members: false,
    time: true,
    duration: true,
    supportType: true,
    status: true,
    createdAt: true,
  });

  useEffect(() => {
    if (profile?.dashboardSettings?.troubleshootingColumns) {
      setColumnVisibility(profile.dashboardSettings.troubleshootingColumns);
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
        'dashboardSettings.troubleshootingColumns': newVisibility,
    });
  };

  const troubleshootingsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'troubleshooting');
  }, [firestore]);

  const { data: allTroubleshootings, isLoading: isTroubleshootingsLoading } = useCollection<Troubleshooting>(troubleshootingsCollection);

  const canManageGlobal = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin';
  }, [profile]);
  
  const canCreateTroubleshooting = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'staff'].includes(profile.role);
  }, [profile]);
  
  const visibleTroubleshootings = useMemo(() => {
    if (!allTroubleshootings || !profile) return [];
    if (profile.role === 'admin') {
        return allTroubleshootings;
    }
    return allTroubleshootings.filter(troubleshooting => {
        const isMember = troubleshooting.memberUids?.includes(profile.uid);
        const isAssistant = troubleshooting.assistanceUids?.includes(profile.uid);
        return isMember || isAssistant;
    });
  }, [allTroubleshootings, profile]);

  const filteredTroubleshootings = useMemo(() => {
    if (!visibleTroubleshootings) return [];
    if (!searchTerm) return visibleTroubleshootings;

    const lowercasedFilter = searchTerm.toLowerCase();

    return visibleTroubleshootings.filter(troubleshooting => {
      const title = troubleshooting.title?.toLowerCase() || '';
      const clientName = troubleshooting.clientName?.toLowerCase() || '';
      const projectName = troubleshooting.projectName?.toLowerCase() || '';
      const members = troubleshooting.members?.map(m => m.displayName?.toLowerCase() || '').join(' ') || '';
      const supportType = troubleshooting.supportType?.toLowerCase() || '';
      
      return title.includes(lowercasedFilter) ||
             clientName.includes(lowercasedFilter) ||
             projectName.includes(lowercasedFilter) ||
             supportType.includes(lowercasedFilter) ||
             members.includes(lowercasedFilter);
    });
  }, [visibleTroubleshootings, searchTerm]);

  const sortedTroubleshootings = useMemo(() => {
    let sortableItems = [...filteredTroubleshootings];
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
  }, [filteredTroubleshootings, sortConfig]);

  const { openTroubleshootings, resolvedTroubleshootings, cancelledTroubleshootings } = useMemo(() => {
    const open: Troubleshooting[] = [];
    const resolved: Troubleshooting[] = [];
    const cancelled: Troubleshooting[] = [];

    sortedTroubleshootings.forEach(item => {
      if (item.status === 'Resolved') {
        resolved.push(item);
      } else if (item.status === 'Cancelled') {
        cancelled.push(item);
      } else { // 'Pending' or 'In Progress'
        open.push(item);
      }
    });

    return { openTroubleshootings: open, resolvedTroubleshootings: resolved, cancelledTroubleshootings: cancelled };
  }, [sortedTroubleshootings]);

  const isLoading = isTroubleshootingsLoading || isAuthLoading;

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

  const handleBatchDelete = async () => {
    if (!firestore || selectedTroubleshootingIds.length === 0 || !canManageGlobal) return;

    const batch = writeBatch(firestore);
    selectedTroubleshootingIds.forEach(troubleshootingId => {
        const troubleshootingDocRef = doc(firestore, 'troubleshooting', troubleshootingId);
        batch.delete(troubleshootingDocRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedTroubleshootingIds.length} troubleshooting session(s) have been deleted.`
        });
        setSelectedTroubleshootingIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Batch Delete Failed',
            description: error.message,
        });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAll = (sessions: Troubleshooting[]) => (checked: boolean | 'indeterminate') => {
    const sessionIds = sessions.map(s => s.id);
    if (checked === true) {
      setSelectedTroubleshootingIds(prev => [...new Set([...prev, ...sessionIds])]);
    } else {
      setSelectedTroubleshootingIds(prev => prev.filter(id => !sessionIds.includes(id)));
    }
  };

  const handleSelect = (troubleshootingId: string, checked: boolean) => {
    setSelectedTroubleshootingIds(prev =>
      checked ? [...prev, troubleshootingId] : prev.filter(id => id !== troubleshootingId)
    );
  };

  const numSelected = selectedTroubleshootingIds.length;
  
  const visibleColumnsCount = Object.keys(columnVisibility).filter(key => {
    if (key === 'members' && !canManageGlobal) return false;
    return columnVisibility[key as keyof typeof columnVisibility];
  }).length;
  const colSpan = (canManageGlobal ? 1 : 0) + 1 + visibleColumnsCount;

  const formatDateTime = (val: string | undefined) => {
    if (!val) return 'N/A';
    try {
        return format(new Date(val), 'MMM dd, p');
    } catch (e) {
        return val;
    }
  }

  const calculateDuration = (timeIn?: string, timeOut?: string) => {
    if (!timeIn || !timeOut) return 'N/A';
    try {
        const start = new Date(timeIn);
        const end = new Date(timeOut);
        const diff = differenceInMinutes(end, start);
        if (diff < 0) return 'N/A';
        
        const hours = Math.floor(diff / 60);
        const mins = diff % 60;
        return `${hours}h ${mins}m`;
    } catch (e) {
        return 'N/A';
    }
  }

  const renderTroubleshootingTable = (sessions: Troubleshooting[]) => {
    const allSelected = sessions.length > 0 && sessions.every(s => selectedTroubleshootingIds.includes(s.id));
    const isIndeterminate = sessions.some(s => selectedTroubleshootingIds.includes(s.id)) && !allSelected;

    return (
      <Table>
        <TableHeader>
          <TableRow>
            {canManageGlobal && (
              <TableHead className="w-[50px] px-4">
                <Checkbox
                  checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                  onCheckedChange={handleSelectAll(sessions)}
                  aria-label="Select all troubleshooting sessions in this tab"
                />
              </TableHead>
            )}
            <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
            {columnVisibility.client && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('clientName')}>Client {getSortIndicator('clientName')}</Button></TableHead>}
            {columnVisibility.project && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('projectName')}>Project {getSortIndicator('projectName')}</Button></TableHead>}
            {canManageGlobal && columnVisibility.members && <TableHead>Members</TableHead>}
            <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('date')}>Due Date {getSortIndicator('date')}</Button></TableHead>
            {columnVisibility.time && <TableHead className="hidden xl:table-cell">Time In - Out</TableHead>}
            {columnVisibility.duration && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('timeIn')}>On-Site Time {getSortIndicator('timeIn')}</Button></TableHead>}
            {columnVisibility.supportType && <TableHead className="hidden md:table-cell">Support Type</TableHead>}
            {columnVisibility.status && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>}
            {columnVisibility.createdAt && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('createdAt')}>Created At {getSortIndicator('createdAt')}</Button></TableHead>}
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions && sessions.length > 0 ? (
            sessions.map(troubleshooting => {
              const currentUserTroubleshootingRole = troubleshooting.members.find(m => m.uid === profile?.uid)?.role;
              const isAssignedAssistant = troubleshooting.assistanceUids?.includes(profile?.uid || '');
              const canAccessTroubleshooting = canManageGlobal || currentUserTroubleshootingRole === 'owner' || currentUserTroubleshootingRole === 'editor' || isAssignedAssistant;
              return (
              <TableRow 
                key={troubleshooting.id} 
                data-state={selectedTroubleshootingIds.includes(troubleshooting.id) ? "selected" : ""}
                onClick={() => canAccessTroubleshooting && router.push(`/troubleshooting/${troubleshooting.id}/edit`)}
                className={canAccessTroubleshooting ? 'cursor-pointer' : ''}
              >
                {canManageGlobal && (
                  <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selectedTroubleshootingIds.includes(troubleshooting.id)}
                      onCheckedChange={(checked) => handleSelect(troubleshooting.id, !!checked)}
                      aria-label={`Select session for ${troubleshooting.title}`}
                    />
                  </TableCell>
                )}
                <TableCell className="font-medium">{troubleshooting.title}</TableCell>
                {columnVisibility.client && <TableCell>{troubleshooting.clientName || 'N/A'}</TableCell>}
                {columnVisibility.project && <TableCell className="hidden md:table-cell">{troubleshooting.projectName || 'N/A'}</TableCell>}
                {canManageGlobal && columnVisibility.members && (
                  <TableCell>
                    <div className="flex items-center -space-x-2">
                      {(troubleshooting.members || []).slice(0, 3).map(member => (
                        <Avatar key={member.uid} className="h-8 w-8 border-2 border-background">
                          <AvatarFallback>{member.displayName?.charAt(0) || '?'}</AvatarFallback>
                        </Avatar>
                      ))}
                      {troubleshooting.members && troubleshooting.members.length > 3 && (
                          <Avatar className="h-8 w-8 border-2 border-background">
                          <AvatarFallback>+{troubleshooting.members.length - 3}</AvatarFallback>
                        </Avatar>
                      )}
                    </div>
                  </TableCell>
                )}
                <TableCell>{troubleshooting.date ? format(new Date(troubleshooting.date), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                {columnVisibility.time && (
                    <TableCell className="hidden xl:table-cell text-xs">
                        {formatDateTime(troubleshooting.timeIn)}
                        {troubleshooting.timeOut ? ` - ${formatDateTime(troubleshooting.timeOut)}` : ''}
                    </TableCell>
                )}
                {columnVisibility.duration && (
                    <TableCell>
                        <Badge variant="outline" className="font-mono">
                            {calculateDuration(troubleshooting.timeIn, troubleshooting.timeOut)}
                        </Badge>
                    </TableCell>
                )}
                {columnVisibility.supportType && <TableCell className="hidden md:table-cell">{troubleshooting.supportType || 'N/A'}</TableCell>}
                  {columnVisibility.status && <TableCell>
                  <Badge variant="outline" className={cn("capitalize", statusStyles[troubleshooting.status])}>
                    {troubleshooting.status}
                  </Badge>
                </TableCell>}
                {columnVisibility.createdAt && (
                  <TableCell className="text-sm">
                    {troubleshooting.createdAt ? format(new Date(troubleshooting.createdAt), 'MMM dd, yyyy p') : 'N/A'}
                  </TableCell>
                )}
                <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end gap-2">
                        {troubleshooting.status === 'Resolved' && (
                            <Button variant="ghost" size="icon" asChild title="View Service Report">
                                <Link href={`/troubleshooting/${troubleshooting.id}/report`}>
                                    <FileText className="h-4 w-4" />
                                </Link>
                            </Button>
                        )}
                        <Button variant="ghost" size="icon" asChild title="Edit Details">
                            <Link href={`/troubleshooting/${troubleshooting.id}/edit`}>
                                <Edit className="h-4 w-4" />
                            </Link>
                        </Button>
                    </div>
                </TableCell>
              </TableRow>
            )})
          ) : (
            <TableRow>
              <TableCell colSpan={colSpan} className="text-center h-24">
                {searchTerm ? 'No results found.' : 'No sessions in this category.'}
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
        <h1 className="text-3xl font-headline font-bold">Troubleshooting</h1>
        {canCreateTroubleshooting && (
          <Button asChild>
            <Link href="/troubleshooting/new">
              <PlusCircle />
              Create Session
            </Link>
          </Button>
        )}
      </div>

      {canManageGlobal && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} Session{numSelected > 1 ? 's' : ''} selected</span>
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
              <CardTitle>Troubleshooting Sessions</CardTitle>
              <CardDescription>
                Manage all troubleshooting sessions.
              </CardDescription>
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
                          placeholder="Search by title, client, member..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
              </div>
              
              <Tabs defaultValue="open">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
                    <TabsList className="grid w-full grid-cols-3 max-w-[600px] bg-muted p-1">
                        <TabsTrigger 
                            value="open" 
                            className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                        >
                            <Clock className="h-4 w-4" />
                            Open
                            <Badge variant="secondary" className="ml-1 h-5 px-1 bg-background/20 text-inherit border-none">{openTroubleshootings.length}</Badge>
                        </TabsTrigger>
                        <TabsTrigger 
                            value="resolved" 
                            className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                        >
                            <CheckCircle2 className="h-4 w-4" />
                            Resolved
                            <Badge variant="secondary" className="ml-1 h-5 px-1 bg-background/20 text-inherit border-none">{resolvedTroubleshootings.length}</Badge>
                        </TabsTrigger>
                        <TabsTrigger 
                            value="cancelled" 
                            className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                        >
                            <X className="h-4 w-4" />
                            Cancelled
                            <Badge variant="secondary" className="ml-1 h-5 px-1 bg-background/20 text-inherit border-none">{cancelledTroubleshootings.length}</Badge>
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
                            {Object.keys(columnVisibility).map((key) => {
                                if (key === 'members' && !canManageGlobal) return null;
                                return (
                                    <DropdownMenuCheckboxItem
                                        key={key}
                                        className="capitalize"
                                        checked={columnVisibility[key as keyof typeof columnVisibility]}
                                        onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                                    >
                                        {key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                                    </DropdownMenuCheckboxItem>
                                );
                            })}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
                <TabsContent value="open" className="mt-4">
                  <div className="rounded-md border overflow-hidden">
                    {renderTroubleshootingTable(openTroubleshootings)}
                  </div>
                </TabsContent>
                <TabsContent value="resolved" className="mt-4">
                  <div className="rounded-md border overflow-hidden">
                    {renderTroubleshootingTable(resolvedTroubleshootings)}
                  </div>
                </TabsContent>
                <TabsContent value="cancelled" className="mt-4">
                  <div className="rounded-md border overflow-hidden">
                    {renderTroubleshootingTable(cancelledTroubleshootings)}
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
              This will permanently delete the {numSelected} selected sessions. This action cannot be undone.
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
