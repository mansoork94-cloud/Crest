'use client';

import { useState, useMemo } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Search } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Troubleshooting } from '@/lib/types';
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
import { cn } from '@/lib/utils';

export default function TroubleshootingPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedTroubleshootingIds, setSelectedTroubleshootingIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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
        const isCreator = troubleshooting.members?.some(member => member.role === 'owner' && member.uid === profile.uid);
        const isAssistant = troubleshooting.assistanceUid === profile.uid;
        return isCreator || isAssistant;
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
      const assistanceName = troubleshooting.assistanceName?.toLowerCase() || '';
      const supportType = troubleshooting.supportType?.toLowerCase() || '';
      
      return title.includes(lowercasedFilter) ||
             clientName.includes(lowercasedFilter) ||
             projectName.includes(lowercasedFilter) ||
             assistanceName.includes(lowercasedFilter) ||
             supportType.includes(lowercasedFilter) ||
             members.includes(lowercasedFilter);
    });
  }, [visibleTroubleshootings, searchTerm]);

  const isLoading = isTroubleshootingsLoading || isAuthLoading;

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

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedTroubleshootingIds(filteredTroubleshootings?.map(c => c.id) || []);
    } else {
      setSelectedTroubleshootingIds([]);
    }
  };

  const handleSelect = (troubleshootingId: string, checked: boolean) => {
    setSelectedTroubleshootingIds(prev =>
      checked ? [...prev, troubleshootingId] : prev.filter(id => id !== troubleshootingId)
    );
  };

  const numSelected = selectedTroubleshootingIds.length;
  const allSelected = filteredTroubleshootings && filteredTroubleshootings.length > 0 && numSelected === filteredTroubleshootings.length;
  const isIndeterminate = numSelected > 0 && numSelected < (filteredTroubleshootings?.length || 0);
  
  const getBadgeVariant = (status: Troubleshooting['status']) => {
    switch (status) {
      case 'Resolved':
        return 'default';
      case 'Pending':
        return 'secondary';
      case 'In Progress':
        return 'outline';
      case 'Cancelled':
        return 'destructive';
      default:
        return 'secondary';
    }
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
          <CardTitle>Troubleshooting Sessions</CardTitle>
          <CardDescription>
            Manage all troubleshooting sessions.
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
                          placeholder="Search by title, client, member..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-8"
                      />
                  </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    {canManageGlobal && (
                      <TableHead className="w-[50px] px-4">
                        <Checkbox
                          checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                          onCheckedChange={handleSelectAll}
                          aria-label="Select all troubleshooting sessions"
                        />
                      </TableHead>
                    )}
                    <TableHead>Title</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead>Assigned To</TableHead>
                    {canManageGlobal && <TableHead>Members</TableHead>}
                    <TableHead>Date</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>Support Type</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTroubleshootings && filteredTroubleshootings.length > 0 ? (
                    filteredTroubleshootings.map(troubleshooting => {
                      const currentUserTroubleshootingRole = troubleshooting.members.find(m => m.uid === profile?.uid)?.role;
                      const isAssignedAssistant = troubleshooting.assistanceUid === profile?.uid;
                      const canEditTroubleshooting = canManageGlobal || currentUserTroubleshootingRole === 'owner' || currentUserTroubleshootingRole === 'editor' || isAssignedAssistant;
                      return (
                      <TableRow 
                        key={troubleshooting.id} 
                        data-state={selectedTroubleshootingIds.includes(troubleshooting.id) ? "selected" : ""}
                        onClick={() => canEditTroubleshooting && router.push(`/troubleshooting/${troubleshooting.id}/edit`)}
                        className={canEditTroubleshooting ? 'cursor-pointer' : ''}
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
                        <TableCell>{troubleshooting.clientName || 'N/A'}</TableCell>
                        <TableCell>{troubleshooting.projectName || 'N/A'}</TableCell>
                        <TableCell>{troubleshooting.assistanceName || 'N/A'}</TableCell>
                        {canManageGlobal && (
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
                        <TableCell>{troubleshooting.timeIn}{troubleshooting.timeOut ? ` - ${troubleshooting.timeOut}` : ''}</TableCell>
                        <TableCell>{troubleshooting.supportType || 'N/A'}</TableCell>
                         <TableCell>
                          <Badge variant={getBadgeVariant(troubleshooting.status)} className="capitalize">
                            {troubleshooting.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    )})
                  ) : (
                    <TableRow>
                      <TableCell colSpan={canManageGlobal ? 10 : 9} className="text-center h-24">
                        {searchTerm ? 'No results found.' : 'No troubleshooting sessions have been created yet.'}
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
