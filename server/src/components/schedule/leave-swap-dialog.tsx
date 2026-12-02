'use client';

import React, { useState, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase, useAuth, setDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase';
import { collection, doc, arrayUnion, arrayRemove } from 'firebase/firestore';
import type { LeaveDaySwap, UserProfile, Schedule } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { ArrowRightLeft, Calendar, Loader2, RefreshCw, Trash2, UserCheck, Plus } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface LeaveSwapDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultOriginalDate?: string;
}

export function LeaveSwapDialog({ open, onOpenChange, defaultOriginalDate }: LeaveSwapDialogProps) {
  const firestore = useFirestore();
  const { profile, user } = useAuth();
  const { toast } = useToast();

  const [userId, setUserId] = useState('');
  const [originalLeaveDate, setOriginalLeaveDate] = useState(defaultOriginalDate || new Date().toISOString().split('T')[0]);
  const [swappedLeaveDate, setSwappedLeaveDate] = useState('');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<'create' | 'list'>('create');

  // Fetch users for staff selection
  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  // Fetch existing leave swaps
  const leaveSwapsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'leave-swaps') : null), [firestore]);
  const { data: leaveSwaps, isLoading: isSwapsLoading } = useCollection<LeaveDaySwap>(leaveSwapsCollection);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(u => u.status === 'active' && u.role !== 'client');
  }, [allUsers]);

  const sortedLeaveSwaps = useMemo(() => {
    if (!leaveSwaps) return [];
    return [...leaveSwaps].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [leaveSwaps]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firestore) return;
    if (!userId) {
      toast({ variant: 'destructive', title: 'Validation Error', description: 'Please select a staff member.' });
      return;
    }
    if (!originalLeaveDate || !swappedLeaveDate) {
      toast({ variant: 'destructive', title: 'Validation Error', description: 'Please select both original and replacement dates.' });
      return;
    }
    if (originalLeaveDate === swappedLeaveDate) {
      toast({ variant: 'destructive', title: 'Validation Error', description: 'Original date and replacement date cannot be the same.' });
      return;
    }

    setIsSubmitting(true);

    try {
      const selectedUser = staffUsers.find(u => u.uid === userId);
      const userName = selectedUser?.displayName || selectedUser?.email || 'Unknown Staff';
      const swapId = `swap_${Date.now()}`;
      const nowStr = new Date().toISOString();

      const newSwapRecord: LeaveDaySwap = {
        id: swapId,
        userId,
        userName,
        originalLeaveDate,
        swappedLeaveDate,
        reason: reason || 'Rest Day / Leave Swap',
        createdByUid: profile?.uid || user?.uid || 'planner',
        createdByName: profile?.displayName || profile?.email || user?.displayName || user?.email || 'Planner',
        createdAt: nowStr,
      };

      // 1. Save swap record
      const swapDocRef = doc(firestore, 'leave-swaps', swapId);
      setDocumentNonBlocking(swapDocRef, newSwapRecord);

      // 2. Update Original Date Schedule (staff works on original rest day -> mark restDaySwapUids)
      const origScheduleRef = doc(firestore, 'schedules', originalLeaveDate);
      setDocumentNonBlocking(
        origScheduleRef,
        {
          date: originalLeaveDate,
          updatedAt: nowStr,
          restDaySwapUids: arrayUnion(userId),
          offDayUids: arrayRemove(userId),
        },
        { merge: true }
      );

      // 3. Update Swapped Date Schedule (staff takes leave on swapped day -> add to offDayUids & dayInLieuUids)
      const swappedScheduleRef = doc(firestore, 'schedules', swappedLeaveDate);
      setDocumentNonBlocking(
        swappedScheduleRef,
        {
          date: swappedLeaveDate,
          updatedAt: nowStr,
          offDayUids: arrayUnion(userId),
          dayInLieuUids: arrayUnion(userId),
          offDayNote: `Leave swapped from ${originalLeaveDate}${reason ? `: ${reason}` : ''}`,
        },
        { merge: true }
      );

      // 4. Notify the staff member about the leave swap
      await fetch('/api/schedule/leave-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          action: 'swapped',
          leaveType: 'Rest Day Swap',
          startDate: originalLeaveDate,
          replacementDate: swappedLeaveDate,
          reason: reason || '',
        }),
      }).catch(() => {});

      toast({
        title: 'Leave Swap Applied & Notified',
        description: `Leave for ${userName} on ${originalLeaveDate} was moved to ${swappedLeaveDate} and push notification sent.`,
      });

      // Reset form
      setUserId('');
      setSwappedLeaveDate('');
      setReason('');
      setActiveTab('list');
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Swap Failed',
        description: err.message || 'Failed to apply leave swap.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteSwap = (swap: LeaveDaySwap) => {
    if (!firestore) return;
    try {
      const swapDocRef = doc(firestore, 'leave-swaps', swap.id);
      deleteDocumentNonBlocking(swapDocRef);

      // Clean up original date schedule
      const origScheduleRef = doc(firestore, 'schedules', swap.originalLeaveDate);
      setDocumentNonBlocking(
        origScheduleRef,
        { restDaySwapUids: arrayRemove(swap.userId) },
        { merge: true }
      );

      // Clean up swapped date schedule
      const swappedScheduleRef = doc(firestore, 'schedules', swap.swappedLeaveDate);
      setDocumentNonBlocking(
        swappedScheduleRef,
        {
          offDayUids: arrayRemove(swap.userId),
          dayInLieuUids: arrayRemove(swap.userId),
        },
        { merge: true }
      );

      toast({
        title: 'Leave Swap Removed',
        description: `Leave swap for ${swap.userName} was deleted and schedules were updated.`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err.message });
    }
  };

  const formatSafeDate = (dStr: string) => {
    try {
      return format(new Date(dStr), 'PPP');
    } catch {
      return dStr;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl rounded-2xl shadow-xl">
        <DialogHeader className="border-b pb-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
              <ArrowRightLeft className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="font-headline text-xl font-bold">Leave & Rest Day Swap Manager</DialogTitle>
              <DialogDescription className="text-xs">
                Manage leave for a particular day and transfer/offset that leave to another day.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="pt-2">
          <TabsList className="bg-muted p-1 rounded-xl h-9.5 mb-4 border w-full justify-start">
            <TabsTrigger value="create" className="rounded-lg text-xs font-bold px-4 gap-1.5">
              <Plus className="h-3.5 w-3.5" /> Apply New Day Swap
            </TabsTrigger>
            <TabsTrigger value="list" className="rounded-lg text-xs font-bold px-4 gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" /> Active Swaps History ({leaveSwaps?.length || 0})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="create" className="m-0 space-y-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-gray-700">Staff Member</Label>
                <Select value={userId} onValueChange={setUserId}>
                  <SelectTrigger className="rounded-xl h-10 text-xs">
                    <SelectValue placeholder="Select staff member..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {staffUsers.map(u => (
                      <SelectItem key={u.uid} value={u.uid} className="text-xs">
                        {u.displayName || u.email} ({u.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-gray-700">Particular Leave / Rest Day (Original)</Label>
                  <Input
                    type="date"
                    value={originalLeaveDate}
                    onChange={e => setOriginalLeaveDate(e.target.value)}
                    className="rounded-xl h-10 text-xs font-medium"
                    required
                  />
                  <p className="text-[10px] text-muted-foreground">The day staff was supposed to take leave or off-day.</p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-gray-700">Replacement Leave Day (Swapped To)</Label>
                  <Input
                    type="date"
                    value={swappedLeaveDate}
                    onChange={e => setSwappedLeaveDate(e.target.value)}
                    className="rounded-xl h-10 text-xs font-medium"
                    required
                  />
                  <p className="text-[10px] text-muted-foreground">The new day staff will take off instead.</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-gray-700">Reason / Operational Context</Label>
                <Input
                  placeholder="e.g. Worked on Sunday emergency site visit, taking leave on Tuesday instead"
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  className="rounded-xl h-10 text-xs"
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" size="default" disabled={isSubmitting} className="rounded-xl text-xs font-bold px-6 bg-[#52ab76] hover:bg-[#439663] text-white">
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Confirm Leave Swap
                </Button>
              </div>
            </form>
          </TabsContent>

          <TabsContent value="list" className="m-0">
            {isSwapsLoading ? (
              <div className="p-8 text-center">
                <Loader2 className="animate-spin mx-auto h-6 w-6 text-primary" />
              </div>
            ) : sortedLeaveSwaps.length > 0 ? (
              <div className="border rounded-xl overflow-hidden max-h-[350px] overflow-y-auto">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="text-[11px] font-bold uppercase">Staff</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase">Original Leave Day</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase">Swapped To Day</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase">Reason</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedLeaveSwaps.map(swap => (
                      <TableRow key={swap.id} className="text-xs">
                        <TableCell className="font-bold">{swap.userName}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-[10px]">
                            {formatSafeDate(swap.originalLeaveDate)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-emerald-50 text-[#2e5b3e] border-emerald-200 text-[10px]">
                            {formatSafeDate(swap.swappedLeaveDate)}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-gray-500">{swap.reason || 'Leave Swap'}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                            onClick={() => handleDeleteSwap(swap)}
                            title="Revert Leave Swap"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="p-8 text-center space-y-2 border rounded-xl bg-muted/20">
                <RefreshCw className="mx-auto h-6 w-6 text-muted-foreground opacity-50" />
                <p className="text-xs font-bold text-gray-700">No leave swaps recorded yet</p>
                <p className="text-[11px] text-gray-500">Use the "Apply New Day Swap" tab above to shift leave dates.</p>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
