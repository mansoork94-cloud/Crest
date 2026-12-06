'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRealtimeSubscription } from '@/lib/realtime-client';
import {
  Check,
  Clock,
  HandCoins,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
  AlertTriangle,
} from 'lucide-react';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';

type AdvanceType = 'Salary Advance' | 'Loan' | 'Fine / Penalty' | 'Other Deduction';
type AdvanceStatus = 'Pending' | 'Approved' | 'Deducted' | 'Rejected';

interface AdvanceRecord {
  id: string;
  userId: string;
  staffId: string;
  displayName: string;
  branch: string;
  type: AdvanceType;
  amount: number;
  installments: number;
  monthlyAmount: number;
  startMonth: string;
  reason: string;
  status: AdvanceStatus;
  createdByName?: string;
  approvedByName?: string;
  createdAt: string;
}

interface StaffOption {
  id: string;
  staffId: string;
  displayName: string;
  branch: string;
  jobTitle: string;
}

function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatAed(val: number): string {
  return `AED ${(Number(val) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function HrAdvancesPage() {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isHrManager, setIsHrManager] = useState(true);
  const [records, setRecords] = useState<AdvanceRecord[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [branches, setBranches] = useState<string[]>([]);

  const [branchFilter, setBranchFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Add / Request dialog
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [formUserId, setFormUserId] = useState('');
  const [formType, setFormType] = useState<AdvanceType>('Salary Advance');
  const [formAmount, setFormAmount] = useState('');
  const [formInstallments, setFormInstallments] = useState('1');
  const [formStartMonth, setFormStartMonth] = useState(getCurrentMonth);
  const [formReason, setFormReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await fetch('/api/hr/advances', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load advances & deductions');
      setIsHrManager(Boolean(data.isHrManager));
      setRecords(data.records || []);
      setStaff(data.staff || []);
      setBranches(data.branches || []);
    } catch (err: any) {
      if (!silent) {
        toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Unable to load records.' });
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeSubscription(['advances', 'users'], () => {
    loadData(true);
  });

  const handleCreate = async () => {
    if (isHrManager && !formUserId) {
      toast({ variant: 'destructive', title: 'Select an employee.' });
      return;
    }
    if (!formAmount || Number(formAmount) <= 0) {
      toast({ variant: 'destructive', title: 'Enter a valid positive amount.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/hr/advances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          userId: formUserId,
          type: formType,
          amount: Number(formAmount),
          installments: Number(formInstallments) || 1,
          startMonth: formStartMonth,
          reason: formReason.trim(),
          autoApprove: isHrManager,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save record');
      toast({
        title: isHrManager ? 'Advance / Deduction Added' : 'Advance Request Submitted',
        description: isHrManager
          ? 'Approved and queued for automatic deduction in Payroll.'
          : 'Sent to HR / Management for approval.',
      });
      setShowAddDialog(false);
      setFormUserId('');
      setFormAmount('');
      setFormInstallments('1');
      setFormReason('');
      await loadData();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message || 'Could not save record.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStatus = async (id: string, status: AdvanceStatus) => {
    try {
      const res = await fetch('/api/hr/advances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update-status', id, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      toast({ title: `Marked ${status}` });
      await loadData();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: err?.message || 'Could not update status.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch('/api/hr/advances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete record');
      toast({ title: 'Record Deleted' });
      await loadData();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err?.message || 'Could not delete record.' });
    }
  };

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (branchFilter !== 'ALL' && r.branch !== branchFilter) return false;
      if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          r.displayName.toLowerCase().includes(q) ||
          (r.staffId || '').toLowerCase().includes(q) ||
          (r.reason || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [records, branchFilter, typeFilter, statusFilter, searchTerm]);

  const kpis = useMemo(() => {
    const pendingCount = filtered.filter((r) => r.status === 'Pending').length;
    const approvedTotal = filtered
      .filter((r) => r.status === 'Approved')
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const deductedTotal = filtered
      .filter((r) => r.status === 'Deducted')
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    return { total: filtered.length, pendingCount, approvedTotal, deductedTotal };
  }, [filtered]);

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="HR Advances & Deductions"
        subtitle="Manage salary advances, loans, fines, and monthly payroll deductions (auto-synced to HR Payroll)."
        badge={`${records.length} Records`}
        icon={<HandCoins className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setShowAddDialog(true)}
              className="rounded-xl px-4 h-9 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-amber-950"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              {isHrManager ? 'Add Advance / Deduction' : 'Request Salary Advance'}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => loadData()}
              disabled={isLoading}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50"
            >
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        }
      />

      <MatrixKpiGrid>
        <MatrixKpiCard label="Total Entries" value={kpis.total} icon={<HandCoins className="h-4.5 w-4.5" />} />
        <MatrixKpiCard
          label="Pending Approval"
          value={kpis.pendingCount}
          valueClassName={kpis.pendingCount > 0 ? 'text-amber-700' : 'text-gray-900'}
          icon={<Clock className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Active Approved"
          value={formatAed(kpis.approvedTotal)}
          valueClassName="text-[#2e5b3e]"
          icon={<Wallet className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Deducted / Settled"
          value={formatAed(kpis.deductedTotal)}
          valueClassName="text-blue-700"
          icon={<AlertTriangle className="h-4.5 w-4.5" />}
        />
      </MatrixKpiGrid>

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-bold text-gray-900">Advances &amp; Deductions Register</CardTitle>
              <CardDescription className="text-xs">
                Approved items are automatically pulled into <strong>HR → Payroll</strong> for their scheduled deduction month(s).
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isHrManager && (
                <Select value={branchFilter} onValueChange={setBranchFilter}>
                  <SelectTrigger className="h-8.5 w-44 text-xs rounded-lg bg-white">
                    <SelectValue placeholder="All Branches" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL" className="text-xs">All Branches</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b} value={b} className="text-xs">{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="h-8.5 w-40 text-xs rounded-lg bg-white">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" className="text-xs">All Types</SelectItem>
                  <SelectItem value="Salary Advance" className="text-xs">Salary Advance</SelectItem>
                  <SelectItem value="Loan" className="text-xs">Loan</SelectItem>
                  <SelectItem value="Fine / Penalty" className="text-xs">Fine / Penalty</SelectItem>
                  <SelectItem value="Other Deduction" className="text-xs">Other Deduction</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8.5 w-36 text-xs rounded-lg bg-white">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" className="text-xs">All Statuses</SelectItem>
                  <SelectItem value="Pending" className="text-xs">Pending</SelectItem>
                  <SelectItem value="Approved" className="text-xs">Approved</SelectItem>
                  <SelectItem value="Deducted" className="text-xs">Deducted</SelectItem>
                  <SelectItem value="Rejected" className="text-xs">Rejected</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative w-44">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search staff/reason..."
                  className="pl-8 h-8.5 text-xs rounded-lg bg-white"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table className="w-full table-auto">
            <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
              <TableRow className="hover:bg-transparent border-none">
                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9 pl-4">Employee</TableHead>
                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9">Type &amp; Reason</TableHead>
                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9 text-right">Total (AED)</TableHead>
                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9">Schedule</TableHead>
                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9 text-right">Monthly Ded.</TableHead>
                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9">Status</TableHead>
                <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9 text-right pr-4">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-xs text-gray-400">
                    No advance or deduction records found.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((rec) => (
                  <TableRow key={rec.id} className="text-xs">
                    <TableCell className="pl-4 py-3">
                      <div className="font-semibold text-gray-900">{rec.displayName}</div>
                      <div className="text-[11px] text-gray-500">
                        {rec.staffId ? `ID: ${rec.staffId}` : 'No ID'}
                        {rec.branch ? ` • ${rec.branch}` : ''}
                      </div>
                    </TableCell>
                    <TableCell className="py-3">
                      <Badge variant="secondary" className="text-[10px] mb-1">{rec.type}</Badge>
                      <div className="text-[11px] text-gray-600">{rec.reason || '—'}</div>
                    </TableCell>
                    <TableCell className="py-3 text-right font-mono font-bold text-gray-900">
                      {rec.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </TableCell>
                    <TableCell className="py-3">
                      <div className="font-mono font-medium text-gray-800">{rec.startMonth}</div>
                      <div className="text-[11px] text-gray-500">
                        {rec.installments} {rec.installments === 1 ? 'month' : 'months'}
                      </div>
                    </TableCell>
                    <TableCell className="py-3 text-right font-mono font-semibold text-rose-700">
                      {rec.monthlyAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </TableCell>
                    <TableCell className="py-3">
                      {rec.status === 'Approved' && (
                        <Badge className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200 text-[10px]">Approved</Badge>
                      )}
                      {rec.status === 'Pending' && (
                        <Badge className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px]">Pending</Badge>
                      )}
                      {rec.status === 'Deducted' && (
                        <Badge className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px]">Deducted</Badge>
                      )}
                      {rec.status === 'Rejected' && (
                        <Badge className="bg-rose-50 text-rose-700 border border-rose-200 text-[10px]">Rejected</Badge>
                      )}
                    </TableCell>
                    <TableCell className="py-3 pr-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {isHrManager && rec.status === 'Pending' && (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title="Approve"
                              onClick={() => handleUpdateStatus(rec.id, 'Approved')}
                              className="h-7 w-7 text-emerald-700 hover:bg-emerald-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title="Reject"
                              onClick={() => handleUpdateStatus(rec.id, 'Rejected')}
                              className="h-7 w-7 text-rose-600 hover:bg-rose-50"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                        {isHrManager && rec.status === 'Approved' && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleUpdateStatus(rec.id, 'Deducted')}
                            className="h-7 px-2 text-[10px] rounded-lg"
                          >
                            Mark Deducted
                          </Button>
                        )}
                        {(isHrManager || rec.status === 'Pending') && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Delete"
                            onClick={() => handleDelete(rec.id)}
                            className="h-7 w-7 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              {isHrManager ? 'Add Advance / Deduction' : 'Request Salary Advance'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Approved entries automatically deduct from the selected month&apos;s HR Payroll run.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {isHrManager && (
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Employee *</Label>
                <Select value={formUserId} onValueChange={setFormUserId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select employee..." />
                  </SelectTrigger>
                  <SelectContent>
                    {staff.map((s) => (
                      <SelectItem key={s.id} value={s.id} className="text-xs">
                        {s.displayName} {s.staffId ? `(${s.staffId})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Type *</Label>
                <Select
                  value={formType}
                  onValueChange={(v) => setFormType(v as AdvanceType)}
                  disabled={!isHrManager}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Salary Advance" className="text-xs">Salary Advance</SelectItem>
                    <SelectItem value="Loan" className="text-xs">Loan</SelectItem>
                    <SelectItem value="Fine / Penalty" className="text-xs">Fine / Penalty</SelectItem>
                    <SelectItem value="Other Deduction" className="text-xs">Other Deduction</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Total Amount (AED) *</Label>
                <Input
                  type="number"
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  placeholder="e.g. 1000"
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Start Deduction Month *</Label>
                <Input
                  type="month"
                  value={formStartMonth}
                  onChange={(e) => setFormStartMonth(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Installments (Months)</Label>
                <Input
                  type="number"
                  min={1}
                  max={36}
                  value={formInstallments}
                  onChange={(e) => setFormInstallments(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            {Number(formAmount) > 0 && (
              <div className="text-xs bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2 text-[#2e5b3e]">
                Monthly Payroll Deduction:{' '}
                <strong className="font-mono">
                  {formatAed(Number(formAmount) / Math.max(1, Number(formInstallments) || 1))}
                </strong>
                {' '}for {Math.max(1, Number(formInstallments) || 1)} month(s) starting {formStartMonth}.
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Reason / Description</Label>
              <Textarea
                value={formReason}
                onChange={(e) => setFormReason(e.target.value)}
                placeholder="e.g. Salary advance, visa fee, traffic fine..."
                rows={2}
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setShowAddDialog(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleCreate}
              disabled={isSubmitting}
              className="bg-[#2e5b3e] hover:bg-[#234730] text-white font-bold"
            >
              {isSubmitting ? 'Saving...' : isHrManager ? 'Save & Approve' : 'Submit Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
