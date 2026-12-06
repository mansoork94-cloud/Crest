'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRealtimeSubscription } from '@/lib/realtime-client';
import {
  Banknote,
  Calculator,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  Save,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { useToast } from '@/hooks/use-toast';

interface StaffRow {
  id: string;
  staffId: string;
  displayName: string;
  email: string;
  jobTitle: string;
  branch: string;
  role: string;
}

interface SalaryStructure {
  userId: string;
  basicSalary: number;
  housingAllowance: number;
  transportAllowance: number;
  otherAllowance: number;
  standardShiftHours: number;
  overtimeHourlyRate: number;
  bankName?: string;
  iban?: string;
}

interface PayrollLineItem {
  userId: string;
  staffId: string;
  displayName: string;
  jobTitle: string;
  branch: string;
  workingDays: number;
  presentDays: number;
  paidLeaveDays: number;
  halfDays: number;
  absentDays: number;
  workedHours: number;
  overtimeHours: number;
  basicSalary: number;
  housingAllowance: number;
  transportAllowance: number;
  otherAllowance: number;
  grossSalary: number;
  overtimePay: number;
  bonus: number;
  bonusNote?: string;
  absenceDeduction: number;
  otherDeduction: number;
  netSalary: number;
  status: 'Draft' | 'Approved' | 'Paid';
  notes?: string;
}

function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatAed(val: number): string {
  return `AED ${(Number(val) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function PayrollPage() {
  const { toast } = useToast();
  const [month, setMonth] = useState(getCurrentMonth);
  const [calcMode, setCalcMode] = useState<'deduct-absent' | 'pro-rata' | 'fixed'>('pro-rata');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavingRun, setIsSavingRun] = useState(false);
  const [isHrManager, setIsHrManager] = useState(true);

  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [salaryMap, setSalaryMap] = useState<Record<string, SalaryStructure>>({});
  const [items, setItems] = useState<PayrollLineItem[]>([]);
  const [branches, setBranches] = useState<string[]>([]);
  const [company, setCompany] = useState<any>(null);

  // Salary structure edit modal
  const [editingStaff, setEditingStaff] = useState<StaffRow | null>(null);
  const [salForm, setSalForm] = useState<SalaryStructure>({
    userId: '',
    basicSalary: 0,
    housingAllowance: 0,
    transportAllowance: 0,
    otherAllowance: 0,
    standardShiftHours: 8,
    overtimeHourlyRate: 0,
    bankName: '',
    iban: '',
  });
  const [isSavingSalary, setIsSavingSalary] = useState(false);

  // Payslip preview modal
  const [payslipItem, setPayslipItem] = useState<PayrollLineItem | null>(null);

  const loadPayroll = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await fetch(`/api/payroll?month=${encodeURIComponent(month)}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load payroll');
      setIsHrManager(Boolean(data.isHrManager));
      setStaff(data.staff || []);
      setSalaryMap(data.salaryMap || {});
      setItems(data.items || []);
      setBranches(data.branches || []);
      setCompany(data.company || null);
    } catch (err: any) {
      if (!silent) {
        toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Unable to load payroll.' });
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [month, toast]);

  useEffect(() => {
    loadPayroll();
  }, [loadPayroll]);

  useRealtimeSubscription(['payroll', 'advances', 'timeAttendance', 'holidays', 'users'], () => {
    loadPayroll(true);
  });

  const handleGenerateRun = async () => {
    setIsGenerating(true);
    try {
      const res = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate-run', month, calcMode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate payroll');
      setItems(data.items || []);
      toast({
        title: 'Payroll Calculated',
        description: `Synced attendance, ZKTeco punches, leaves & overtime for ${month}.`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Calculation Failed', description: err?.message || 'Could not generate payroll.' });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveRun = async (itemsOverride?: PayrollLineItem[]) => {
    setIsSavingRun(true);
    try {
      const res = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save-run', month, items: itemsOverride || items }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save payroll run');
      setItems(data.items || []);
      toast({ title: 'Payroll Saved', description: `Saved payroll changes for ${month}.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message || 'Could not save payroll.' });
    } finally {
      setIsSavingRun(false);
    }
  };

  const handleMarkAllStatus = (status: 'Approved' | 'Paid') => {
    const updated = items.map((item) => {
      const matchesBranch = branchFilter === 'ALL' || item.branch === branchFilter;
      return matchesBranch ? { ...item, status } : item;
    });
    setItems(updated);
    handleSaveRun(updated);
  };

  const updateLineField = (userId: string, field: keyof PayrollLineItem, rawVal: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.userId !== userId) return item;
        const next: PayrollLineItem =
          field === 'status'
            ? { ...item, status: rawVal as PayrollLineItem['status'] }
            : field === 'notes' || field === 'bonusNote'
              ? { ...item, [field]: rawVal }
              : { ...item, [field]: Math.max(0, Number(rawVal) || 0) };
        const net =
          next.grossSalary + next.overtimePay + next.bonus - next.absenceDeduction - next.otherDeduction;
        next.netSalary = Math.max(0, Math.round(net * 100) / 100);
        return next;
      })
    );
  };

  const openSalaryModal = (s: StaffRow) => {
    const existing = salaryMap[s.id];
    setEditingStaff(s);
    setSalForm({
      userId: s.id,
      basicSalary: existing?.basicSalary || 0,
      housingAllowance: existing?.housingAllowance || 0,
      transportAllowance: existing?.transportAllowance || 0,
      otherAllowance: existing?.otherAllowance || 0,
      standardShiftHours: existing?.standardShiftHours || 8,
      overtimeHourlyRate: existing?.overtimeHourlyRate || 0,
      bankName: existing?.bankName || '',
      iban: existing?.iban || '',
    });
  };

  const handleSaveSalary = async () => {
    if (!editingStaff) return;
    setIsSavingSalary(true);
    try {
      const res = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save-salary', ...salForm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save salary structure');
      setSalaryMap((prev) => ({ ...prev, [editingStaff.id]: data.profile }));
      toast({
        title: 'Salary Saved',
        description: `Updated salary structure for ${editingStaff.displayName}.`,
      });
      setEditingStaff(null);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message || 'Could not save salary.' });
    } finally {
      setIsSavingSalary(false);
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (branchFilter !== 'ALL' && item.branch !== branchFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          item.displayName.toLowerCase().includes(q) ||
          item.staffId.toLowerCase().includes(q) ||
          item.jobTitle.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, branchFilter, searchTerm]);

  const filteredStaff = useMemo(() => {
    return staff.filter((s) => {
      if (branchFilter !== 'ALL' && s.branch !== branchFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          s.displayName.toLowerCase().includes(q) ||
          s.staffId.toLowerCase().includes(q) ||
          s.jobTitle.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [staff, branchFilter, searchTerm]);

  const totals = useMemo(() => {
    return filteredItems.reduce(
      (acc, i) => {
        acc.gross += i.grossSalary || 0;
        acc.otBonus += (i.overtimePay || 0) + (i.bonus || 0);
        acc.deductions += (i.absenceDeduction || 0) + (i.otherDeduction || 0);
        acc.net += i.netSalary || 0;
        return acc;
      },
      { gross: 0, otBonus: 0, deductions: 0, net: 0 }
    );
  }, [filteredItems]);

  const handleExportCsv = () => {
    if (filteredItems.length === 0) return;
    const headers = [
      'Staff ID',
      'Employee Name',
      'Branch',
      'Job Title',
      'Present Days',
      'Paid Leave',
      'OT Hours',
      'Basic (AED)',
      'Housing (AED)',
      'Transport (AED)',
      'Other Allow (AED)',
      'Gross (AED)',
      'OT Pay (AED)',
      'Bonus (AED)',
      'Bonus Note',
      'Deductions (AED)',
      'Deduction Note',
      'Net Salary (AED)',
      'Bank Name',
      'IBAN',
      'Status',
    ];
    const rows = filteredItems.map((i) => {
      const sal = salaryMap[i.userId];
      return [
        i.staffId,
        `"${i.displayName.replace(/"/g, '""')}"`,
        `"${(i.branch || '').replace(/"/g, '""')}"`,
        `"${(i.jobTitle || '').replace(/"/g, '""')}"`,
        i.presentDays,
        i.paidLeaveDays,
        i.overtimeHours,
        i.basicSalary,
        i.housingAllowance,
        i.transportAllowance,
        i.otherAllowance,
        i.grossSalary,
        i.overtimePay,
        i.bonus,
        `"${(i.bonusNote || '').replace(/"/g, '""')}"`,
        i.absenceDeduction + i.otherDeduction,
        `"${(i.notes || '').replace(/"/g, '""')}"`,
        i.netSalary,
        `"${(sal?.bankName || '').replace(/"/g, '""')}"`,
        sal?.iban || '',
        i.status,
      ].join(',');
    });
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crest-payroll-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isHrManager && !isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-5xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="My Payslips"
          subtitle="View and print your finalized monthly salary statements."
          icon={<Wallet className="h-5 w-5" />}
          actions={
            <Input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-9 w-40 rounded-xl bg-white text-gray-900 text-xs font-semibold"
            />
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-5">
            <CardTitle className="text-sm font-bold">Payslip for {month}</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            {items.length === 0 ? (
              <p className="text-xs text-gray-500 py-6 text-center">
                No finalized payslip available for {month} yet.
              </p>
            ) : (
              items.map((item) => (
                <div key={item.userId} className="flex items-center justify-between p-4 rounded-xl border bg-[#fafcfb]">
                  <div>
                    <p className="font-bold text-sm text-gray-900">{item.displayName}</p>
                    <p className="text-xs text-gray-500">
                      Net Pay: <strong className="text-[#2e5b3e]">{formatAed(item.netSalary)}</strong> • Status: {item.status}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => setPayslipItem(item)} className="bg-[#2e5b3e] text-white text-xs">
                    <Printer className="h-3.5 w-3.5 mr-1.5" />
                    View / Print Payslip
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="HR Payroll & Salary Management"
        subtitle="Integrated with Attendance, ZKTeco biometric punches, Approved Leaves, and Overtime."
        badge={month}
        icon={<Banknote className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-9 w-38 rounded-xl bg-white text-gray-900 text-xs font-semibold border-0"
            />
            <Button
              type="button"
              size="sm"
              onClick={handleGenerateRun}
              disabled={isGenerating}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-amber-950"
            >
              {isGenerating ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Calculator className="mr-1.5 h-3.5 w-3.5" />}
              {isGenerating ? 'Calculating...' : 'Sync Attendance & Calculate'}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => loadPayroll()}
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
        <MatrixKpiCard label="Staff in Run" value={filteredItems.length || filteredStaff.length} icon={<Users className="h-4.5 w-4.5" />} />
        <MatrixKpiCard label="Gross Payroll" value={formatAed(totals.gross)} icon={<Wallet className="h-4.5 w-4.5" />} />
        <MatrixKpiCard
          label="OT & Bonuses"
          value={formatAed(totals.otBonus)}
          valueClassName="text-blue-700"
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Net Payable"
          value={formatAed(totals.net)}
          valueClassName="text-[#2e5b3e]"
          icon={<Banknote className="h-4.5 w-4.5" />}
        />
      </MatrixKpiGrid>

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs defaultValue="run" className="w-full">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <TabsList className="bg-gray-100/80 p-1 rounded-xl border border-gray-200/60 h-9 w-fit">
                <TabsTrigger
                  value="run"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] rounded-lg text-xs font-bold px-3.5"
                >
                  Monthly Payroll ({month})
                </TabsTrigger>
                <TabsTrigger
                  value="structures"
                  className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] rounded-lg text-xs font-bold px-3.5"
                >
                  Salary Structures ({staff.length})
                </TabsTrigger>
              </TabsList>

              <div className="flex flex-wrap items-center gap-2">
                <Select value={calcMode} onValueChange={(v) => setCalcMode(v as any)}>
                  <SelectTrigger className="h-8.5 w-52 text-xs rounded-lg bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="deduct-absent" className="text-xs">Deduct Absent Days (to Today)</SelectItem>
                    <SelectItem value="pro-rata" className="text-xs">Pro-Rata (Present + Leave Only)</SelectItem>
                    <SelectItem value="fixed" className="text-xs">Fixed Monthly (No Absent Ded.)</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={branchFilter} onValueChange={setBranchFilter}>
                  <SelectTrigger className="h-8.5 w-48 text-xs rounded-lg bg-white">
                    <SelectValue placeholder="All Branches" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL" className="text-xs">All Branches</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b} value={b} className="text-xs">{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="relative w-48">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search staff..."
                    className="pl-8 h-8.5 text-xs rounded-lg bg-white"
                  />
                </div>
              </div>
            </div>
          </CardHeader>

          <TabsContent value="run" className="m-0">
            <div className="px-4 sm:px-5 py-2.5 bg-gray-50/70 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-gray-500">
                Click <strong>Sync Attendance &amp; Calculate</strong> to pull live attendance, ZKTeco punches, and leaves for {month}.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {items.length > 0 && (
                  <>
                    <Button type="button" variant="outline" size="sm" onClick={() => handleMarkAllStatus('Approved')} className="h-8 text-xs rounded-lg">
                      Approve All
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => handleMarkAllStatus('Paid')} className="h-8 text-xs rounded-lg">
                      Mark All Paid
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} className="h-8 text-xs rounded-lg">
                      <Download className="h-3.5 w-3.5 mr-1" />
                      Export WPS CSV
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleSaveRun()}
                      disabled={isSavingRun}
                      className="h-8 text-xs font-bold rounded-lg bg-[#2e5b3e] hover:bg-[#234730] text-white"
                    >
                      <Save className="h-3.5 w-3.5 mr-1" />
                      {isSavingRun ? 'Saving...' : 'Save Run'}
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div className="w-full">
              <Table className="w-full table-auto">
                <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
                  <TableRow className="hover:bg-transparent border-none">
                    <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase h-9 pl-4 pr-2">Employee</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase h-9 px-2">Attendance</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase h-9 px-2 text-right">Gross</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase h-9 px-2">OT Pay</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase h-9 px-2">Bonus</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase h-9 px-2">Absent Ded.</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase h-9 px-2">Other Ded.</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase h-9 px-2 text-right">Net Pay</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[10px] uppercase h-9 pl-2 pr-4 text-right">Status &amp; Slip</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-10 text-xs text-gray-400">
                        <FileText className="h-6 w-6 mx-auto mb-2 opacity-40" />
                        No payroll run generated for {month} yet. Set staff salaries in <strong>Salary Structures</strong> and click <strong>Sync Attendance &amp; Calculate</strong>.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredItems.map((item) => (
                      <TableRow key={item.userId} className="text-xs">
                        <TableCell className="pl-4 pr-2 py-2.5 max-w-[165px]">
                          <div className="font-semibold text-gray-900 truncate" title={item.displayName}>{item.displayName}</div>
                          <div className="text-[11px] text-gray-500 mt-0.5 truncate">
                            {item.staffId ? `ID: ${item.staffId}` : 'No ID'}
                            {item.branch ? ` • ${item.branch}` : ''}
                          </div>
                        </TableCell>
                        <TableCell className="px-2 py-2.5 whitespace-nowrap">
                          <div className="font-medium text-gray-800">
                            {item.presentDays}d • {item.workedHours}h
                          </div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            L:{item.paidLeaveDays}d • A:{item.absentDays}d • OT:{item.overtimeHours}h
                          </div>
                        </TableCell>
                        <TableCell className="px-2 py-2.5 text-right font-mono font-semibold text-gray-800 whitespace-nowrap">
                          {item.grossSalary.toLocaleString()}
                        </TableCell>
                        <TableCell className="px-2 py-2.5">
                          <Input
                            type="number"
                            value={item.overtimePay}
                            onChange={(e) => updateLineField(item.userId, 'overtimePay', e.target.value)}
                            className="h-7 text-xs font-mono w-[72px] px-2"
                          />
                        </TableCell>
                        <TableCell className="px-2 py-2.5">
                          <Input
                            type="number"
                            value={item.bonus}
                            onChange={(e) => updateLineField(item.userId, 'bonus', e.target.value)}
                            className="h-7 text-xs font-mono w-[78px] px-2"
                          />
                        </TableCell>
                        <TableCell className="px-2 py-2.5">
                          <Input
                            type="number"
                            value={item.absenceDeduction}
                            onChange={(e) => updateLineField(item.userId, 'absenceDeduction', e.target.value)}
                            className="h-7 text-xs font-mono w-[78px] px-2 text-rose-700"
                          />
                        </TableCell>
                        <TableCell className="px-2 py-2.5">
                          <Input
                            type="number"
                            value={item.otherDeduction}
                            onChange={(e) => updateLineField(item.userId, 'otherDeduction', e.target.value)}
                            className="h-7 text-xs font-mono w-[78px] px-2"
                          />
                        </TableCell>
                        <TableCell className="px-2 py-2.5 text-right font-mono font-bold text-[#2e5b3e] whitespace-nowrap">
                          {item.netSalary.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell className="pl-2 pr-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Select value={item.status} onValueChange={(v) => updateLineField(item.userId, 'status', v)}>
                              <SelectTrigger className="h-7 text-[11px] w-[84px] px-2">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Draft" className="text-xs">Draft</SelectItem>
                                <SelectItem value="Approved" className="text-xs">Approved</SelectItem>
                                <SelectItem value="Paid" className="text-xs">Paid</SelectItem>
                              </SelectContent>
                            </Select>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              title="View / Print Payslip"
                              onClick={() => setPayslipItem(item)}
                              className="h-7 w-7 rounded-lg shrink-0"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="structures" className="m-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
                  <TableRow className="hover:bg-transparent border-none">
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9">Staff</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9">Branch</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9 text-right">Basic</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9 text-right">Housing</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9 text-right">Transport</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9 text-right">Other</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9 text-right">Gross (AED)</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase h-9 text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStaff.map((s) => {
                    const sal = salaryMap[s.id];
                    const gross =
                      (sal?.basicSalary || 0) +
                      (sal?.housingAllowance || 0) +
                      (sal?.transportAllowance || 0) +
                      (sal?.otherAllowance || 0);
                    return (
                      <TableRow key={s.id} className="text-xs">
                        <TableCell>
                          <div className="font-semibold text-gray-900">{s.displayName}</div>
                          <div className="text-[11px] text-gray-500">
                            {s.staffId ? `ID: ${s.staffId}` : 'No Staff ID'} {s.jobTitle ? `• ${s.jobTitle}` : ''}
                          </div>
                        </TableCell>
                        <TableCell>
                          {s.branch ? (
                            <Badge className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200 text-[10px]">{s.branch}</Badge>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono">{(sal?.basicSalary || 0).toLocaleString()}</TableCell>
                        <TableCell className="text-right font-mono">{(sal?.housingAllowance || 0).toLocaleString()}</TableCell>
                        <TableCell className="text-right font-mono">{(sal?.transportAllowance || 0).toLocaleString()}</TableCell>
                        <TableCell className="text-right font-mono">{(sal?.otherAllowance || 0).toLocaleString()}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-[#2e5b3e]">{gross.toLocaleString()}</TableCell>
                        <TableCell className="text-right">
                          <Button type="button" variant="outline" size="sm" onClick={() => openSalaryModal(s)} className="h-7 px-2.5 text-[11px] rounded-lg">
                            Edit Salary
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </Card>

      {/* Edit Salary Structure Dialog */}
      <Dialog open={Boolean(editingStaff)} onOpenChange={(open) => !open && setEditingStaff(null)}>
        <DialogContent className="sm:max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Salary Structure — {editingStaff?.displayName}</DialogTitle>
            <DialogDescription className="text-xs">
              Configure monthly AED salary components and WPS bank details.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Basic Salary (AED)</Label>
              <Input
                type="number"
                value={salForm.basicSalary}
                onChange={(e) => setSalForm((p) => ({ ...p, basicSalary: Number(e.target.value) || 0 }))}
                className="h-9 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Housing Allowance (AED)</Label>
              <Input
                type="number"
                value={salForm.housingAllowance}
                onChange={(e) => setSalForm((p) => ({ ...p, housingAllowance: Number(e.target.value) || 0 }))}
                className="h-9 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Transport Allowance (AED)</Label>
              <Input
                type="number"
                value={salForm.transportAllowance}
                onChange={(e) => setSalForm((p) => ({ ...p, transportAllowance: Number(e.target.value) || 0 }))}
                className="h-9 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Other Allowances (AED)</Label>
              <Input
                type="number"
                value={salForm.otherAllowance}
                onChange={(e) => setSalForm((p) => ({ ...p, otherAllowance: Number(e.target.value) || 0 }))}
                className="h-9 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Standard Shift Hours / Day</Label>
              <Input
                type="number"
                value={salForm.standardShiftHours}
                onChange={(e) => setSalForm((p) => ({ ...p, standardShiftHours: Number(e.target.value) || 8 }))}
                className="h-9 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">OT Rate / Hour (0 = Auto 1.25x)</Label>
              <Input
                type="number"
                value={salForm.overtimeHourlyRate}
                onChange={(e) => setSalForm((p) => ({ ...p, overtimeHourlyRate: Number(e.target.value) || 0 }))}
                className="h-9 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Bank Name (WPS)</Label>
              <Input
                value={salForm.bankName || ''}
                onChange={(e) => setSalForm((p) => ({ ...p, bankName: e.target.value }))}
                placeholder="e.g. FAB / ADCB"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">IBAN (WPS)</Label>
              <Input
                value={salForm.iban || ''}
                onChange={(e) => setSalForm((p) => ({ ...p, iban: e.target.value }))}
                placeholder="AE00..."
                className="h-9 text-xs font-mono"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setEditingStaff(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveSalary}
              disabled={isSavingSalary}
              className="bg-[#2e5b3e] hover:bg-[#234730] text-white font-bold"
            >
              {isSavingSalary ? 'Saving...' : 'Save Salary'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payslip Print Dialog */}
      <Dialog open={Boolean(payslipItem)} onOpenChange={(open) => !open && setPayslipItem(null)}>
        <DialogContent className="sm:max-w-xl rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Salary Payslip — {month}</DialogTitle>
          </DialogHeader>
          {payslipItem && (
            <div className="space-y-4 text-xs border rounded-xl p-5 bg-white" id="printable-payslip">
              <div className="flex items-start justify-between border-b pb-3">
                <div>
                  <h2 className="text-sm font-bold text-gray-900">{company?.name || 'INFRATECH FOR INFORMATION TECHNOLOGY'}</h2>
                  <p className="text-[11px] text-gray-500">{company?.city || 'Abu Dhabi'}, {company?.country || 'UAE'}</p>
                </div>
                <Badge className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200">{payslipItem.status}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 bg-gray-50 p-3 rounded-lg">
                <div><strong>Employee:</strong> {payslipItem.displayName}</div>
                <div><strong>Staff ID:</strong> {payslipItem.staffId || '—'}</div>
                <div><strong>Job Title:</strong> {payslipItem.jobTitle || '—'}</div>
                <div><strong>Branch:</strong> {payslipItem.branch || '—'}</div>
                <div><strong>Present / Worked:</strong> {payslipItem.presentDays}d ({payslipItem.workedHours}h)</div>
                <div><strong>Paid Leave / OT:</strong> {payslipItem.paidLeaveDays}d / {payslipItem.overtimeHours}h</div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5 border rounded-lg p-3">
                  <p className="font-bold text-[#2e5b3e] uppercase text-[11px]">Earnings</p>
                  <div className="flex justify-between"><span>Basic Salary</span><span className="font-mono">{formatAed(payslipItem.basicSalary)}</span></div>
                  <div className="flex justify-between"><span>Housing Allowance</span><span className="font-mono">{formatAed(payslipItem.housingAllowance)}</span></div>
                  <div className="flex justify-between"><span>Transport Allowance</span><span className="font-mono">{formatAed(payslipItem.transportAllowance)}</span></div>
                  <div className="flex justify-between"><span>Other Allowances</span><span className="font-mono">{formatAed(payslipItem.otherAllowance)}</span></div>
                  <div className="flex justify-between"><span>Overtime Pay</span><span className="font-mono">{formatAed(payslipItem.overtimePay)}</span></div>
                  <div className="flex justify-between"><span>Bonus</span><span className="font-mono">{formatAed(payslipItem.bonus)}</span></div>
                  {payslipItem.bonusNote && (
                    <div className="pt-1 text-[11px] text-gray-500 border-t border-gray-100">
                      <strong>Bonus Note:</strong> {payslipItem.bonusNote}
                    </div>
                  )}
                </div>
                <div className="space-y-1.5 border rounded-lg p-3">
                  <p className="font-bold text-rose-700 uppercase text-[11px]">Deductions</p>
                  <div className="flex justify-between"><span>Half-Day / Absence</span><span className="font-mono">{formatAed(payslipItem.absenceDeduction)}</span></div>
                  <div className="flex justify-between"><span>Other Deductions</span><span className="font-mono">{formatAed(payslipItem.otherDeduction)}</span></div>
                  {payslipItem.notes && (
                    <div className="pt-1 text-[11px] text-gray-500 border-t border-gray-100">
                      <strong>Note:</strong> {payslipItem.notes}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between bg-[#edf6f0] p-3 rounded-lg font-bold text-sm text-[#2e5b3e]">
                <span>Net Payable Salary</span>
                <span className="font-mono">{formatAed(payslipItem.netSalary)}</span>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setPayslipItem(null)}>
              Close
            </Button>
            <Button type="button" size="sm" onClick={() => window.print()} className="bg-[#2e5b3e] text-white">
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              Print Payslip
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
