'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Loader2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface VerificationWindow {
  month: string;
  today: string;
  day: number;
  daysInMonth: number;
  windowStartDay: number;
  windowStartDate: string;
  deadlineDate: string;
  isVerificationWindow: boolean;
  daysUntilWindow: number;
}

interface AssignedAssetItem {
  assetId: string;
  assetType: 'tool' | 'vehicle';
  assetName: string;
  subtitle: string;
  serialOrPlate: string;
  currentCondition: string;
  currentStatus: string;
  verified: boolean;
  verification: {
    verificationStatus: 'Verified' | 'Damaged' | 'Missing';
    condition: string;
    note: string;
    verifiedAt: string;
  } | null;
}

interface StaffVerificationSummary {
  userId: string;
  userName: string;
  total: number;
  verified: number;
  pending: number;
  issuesCount: number;
  assets: AssignedAssetItem[];
}

interface DraftRow {
  verificationStatus: 'Verified' | 'Damaged' | 'Missing';
  condition: string;
  note: string;
}

export function MonthlyAssetVerificationPanel() {
  const { toast } = useToast();
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [windowInfo, setWindowInfo] = useState<VerificationWindow | null>(null);
  const [myAssets, setMyAssets] = useState<AssignedAssetItem[]>([]);
  const [staffSummary, setStaffSummary] = useState<StaffVerificationSummary[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);

  const [showVerifyDialog, setShowVerifyDialog] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReminding, setIsReminding] = useState(false);
  const [showTeamAudit, setShowTeamAudit] = useState(false);

  const loadData = useCallback(async (monthOverride?: string) => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ scope: 'all' });
      if (monthOverride) q.set('month', monthOverride);
      const res = await fetch(`/api/assets/verification?${q.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setWindowInfo(json.window || null);
        if (!monthOverride && json.window?.month) {
          setSelectedMonth(json.window.month);
        }
        const mine: AssignedAssetItem[] = Array.isArray(json.myAssets) ? json.myAssets : [];
        setMyAssets(mine);
        setCanManage(Boolean(json.canManage));
        setStaffSummary(Array.isArray(json.staffSummary) ? json.staffSummary : []);

        const initialDrafts: Record<string, DraftRow> = {};
        for (const a of mine) {
          const key = `${a.assetType}::${a.assetId}`;
          initialDrafts[key] = {
            verificationStatus: a.verification?.verificationStatus || 'Verified',
            condition: a.verification?.condition || a.currentCondition || 'Good',
            note: a.verification?.note || '',
          };
        }
        setDrafts(initialDrafts);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitVerification = async () => {
    if (myAssets.length === 0) return;
    setIsSubmitting(true);
    try {
      const items = myAssets.map((a) => {
        const key = `${a.assetType}::${a.assetId}`;
        const d = drafts[key] || {
          verificationStatus: 'Verified',
          condition: a.currentCondition || 'Good',
          note: '',
        };
        return {
          assetId: a.assetId,
          assetType: a.assetType,
          verificationStatus: d.verificationStatus,
          condition: d.condition,
          note: d.note,
        };
      });

      const res = await fetch('/api/assets/verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: selectedMonth || windowInfo?.month, items }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Verification failed.');

      toast({
        title: 'Assets Verified',
        description: `Verified ${json.verifiedCount ?? items.length} assigned asset(s) for ${json.month || windowInfo?.month}.`,
      });
      setShowVerifyDialog(false);
      await loadData(selectedMonth || undefined);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Verification Failed',
        description: err?.message || 'Could not save verification.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemindPending = async () => {
    setIsReminding(true);
    try {
      const res = await fetch('/api/assets/verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remind', month: selectedMonth || windowInfo?.month }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not send reminders.');
      toast({
        title: 'Verification Reminders Sent',
        description: `Sent push & in-app reminders to ${json.remindedCount ?? 0} staff member(s) with unverified assets.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Reminder Failed',
        description: err?.message || 'Could not send reminders.',
      });
    } finally {
      setIsReminding(false);
    }
  };

  if (loading && !windowInfo) return null;

  const pendingMine = myAssets.filter((a) => !a.verified).length;
  const verifiedMine = myAssets.length - pendingMine;
  const totalPendingStaff = staffSummary.filter((s) => s.pending > 0).length;
  const isDueNow = Boolean(windowInfo?.isVerificationWindow && pendingMine > 0);

  if (myAssets.length === 0 && !canManage) return null;

  return (
    <div className="space-y-3">
      {/* Personal Monthly Asset Verification Banner */}
      {myAssets.length > 0 && windowInfo && (
        <Card
          className={cn(
            'rounded-2xl border shadow-2xs',
            isDueNow
              ? 'border-amber-300 bg-amber-50/70'
              : pendingMine === 0
                ? 'border-emerald-200 bg-emerald-50/50'
                : 'border-slate-200 bg-white'
          )}
        >
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  'p-2.5 rounded-xl shrink-0',
                  isDueNow
                    ? 'bg-amber-100 text-amber-800'
                    : pendingMine === 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-700'
                )}
              >
                {pendingMine === 0 ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : isDueNow ? (
                  <AlertTriangle className="h-5 w-5" />
                ) : (
                  <ClipboardCheck className="h-5 w-5" />
                )}
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-extrabold text-gray-900">
                    Monthly Asset Verification ({windowInfo.month})
                  </p>
                  <Badge
                    className={cn(
                      'text-[10px] font-bold border',
                      pendingMine === 0
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                        : isDueNow
                          ? 'bg-rose-100 text-rose-800 border-rose-200 hover:bg-rose-100'
                          : 'bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100'
                    )}
                  >
                    {pendingMine === 0
                      ? `All ${myAssets.length} Verified`
                      : isDueNow
                        ? `Due Before ${windowInfo.deadlineDate} (${pendingMine} Pending)`
                        : `${verifiedMine}/${myAssets.length} Verified`}
                  </Badge>
                </div>
                <p className="text-xs text-gray-600">
                  All staff must verify their assigned tools &amp; vehicles during the last 2 days of every month (
                  <strong>
                    {windowInfo.windowStartDate} – {windowInfo.deadlineDate}
                  </strong>
                  ).
                </p>
              </div>
            </div>

            <Button
              size="sm"
              onClick={() => setShowVerifyDialog(true)}
              className={cn(
                'rounded-xl font-bold h-9 px-4 shrink-0',
                pendingMine === 0
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-[#2e5b3e] hover:bg-[#234730]'
              )}
            >
              <ShieldCheck className="mr-1.5 h-4 w-4" />
              {pendingMine === 0 ? 'Review Verification' : `Verify My Assets (${pendingMine})`}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Admin / Storekeeper Team Monthly Verification Audit */}
      {canManage && windowInfo && (
        <Card className="rounded-2xl border border-gray-200 bg-white shadow-2xs overflow-hidden">
          <div className="px-4 py-3 bg-[#fafcfb] border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowTeamAudit((v) => !v)}
              className="flex items-center gap-2 text-left"
            >
              <Users className="h-4 w-4 text-[#2e5b3e]" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-gray-800">
                Monthly Asset Verification Audit ({windowInfo.month})
              </span>
              <Badge variant="secondary" className="text-[10px] font-bold">
                {totalPendingStaff} Staff Pending
              </Badge>
              {showTeamAudit ? (
                <ChevronUp className="h-4 w-4 text-gray-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-gray-500" />
              )}
            </button>

            <div className="flex items-center gap-2 flex-wrap">
              <Input
                type="month"
                value={selectedMonth || windowInfo.month}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  loadData(e.target.value);
                }}
                className="h-8 w-36 text-xs rounded-lg"
              />
              {totalPendingStaff > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isReminding}
                  onClick={handleRemindPending}
                  className="h-8 text-xs font-bold rounded-lg border-amber-300 text-amber-800 hover:bg-amber-50"
                >
                  {isReminding ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BellRing className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Remind Pending ({totalPendingStaff})
                </Button>
              )}
            </div>
          </div>

          {showTeamAudit && (
            <CardContent className="p-0">
              {staffSummary.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-6">
                  No staff-assigned tools or vehicles found for {windowInfo.month}.
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {staffSummary.map((st) => (
                    <div
                      key={st.userId}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-bold text-gray-900">{st.userName}</p>
                        <p className="text-xs text-gray-500">
                          {st.assets.map((a) => a.assetName).join(', ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {st.issuesCount > 0 && (
                          <Badge className="bg-rose-100 text-rose-800 border border-rose-200 text-[10px]">
                            {st.issuesCount} Issue(s)
                          </Badge>
                        )}
                        <Badge
                          className={cn(
                            'text-[10px] font-bold border',
                            st.pending === 0
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          )}
                        >
                          {st.pending === 0
                            ? `Verified (${st.verified}/${st.total})`
                            : `Pending (${st.verified}/${st.total})`}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          )}
        </Card>
      )}

      {/* Verify My Assets Dialog */}
      <Dialog open={showVerifyDialog} onOpenChange={setShowVerifyDialog}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-extrabold">
              <ShieldCheck className="h-5 w-5 text-[#2e5b3e]" />
              Verify My Assigned Assets ({windowInfo?.month})
            </DialogTitle>
            <DialogDescription>
              Confirm each tool/vehicle in your custody and its current condition. Any Damaged or Missing item alerts Management immediately.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            {myAssets.map((asset) => {
              const key = `${asset.assetType}::${asset.assetId}`;
              const d = drafts[key] || {
                verificationStatus: 'Verified',
                condition: asset.currentCondition || 'Good',
                note: '',
              };
              return (
                <div
                  key={key}
                  className="p-3.5 rounded-xl border border-gray-200 bg-slate-50/60 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-gray-900">{asset.assetName}</p>
                      <p className="text-xs text-gray-500">
                        {asset.subtitle}
                        {asset.serialOrPlate ? ` • SN/Plate: ${asset.serialOrPlate}` : ''}
                      </p>
                    </div>
                    {asset.verified && (
                      <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px]">
                        Verified
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Select
                      value={d.verificationStatus}
                      onValueChange={(val) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [key]: { ...d, verificationStatus: val as DraftRow['verificationStatus'] },
                        }))
                      }
                    >
                      <SelectTrigger className="h-9 text-xs bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Verified">Verified (In Custody)</SelectItem>
                        <SelectItem value="Damaged">Damaged</SelectItem>
                        <SelectItem value="Missing">Missing / Lost</SelectItem>
                      </SelectContent>
                    </Select>

                    <Select
                      value={d.condition}
                      onValueChange={(val) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [key]: { ...d, condition: val },
                        }))
                      }
                    >
                      <SelectTrigger className="h-9 text-xs bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Good">Good Condition</SelectItem>
                        <SelectItem value="Fair">Fair Condition</SelectItem>
                        <SelectItem value="Needs Repair">Needs Repair</SelectItem>
                        <SelectItem value="Damaged">Damaged</SelectItem>
                      </SelectContent>
                    </Select>

                    <Input
                      value={d.note}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [key]: { ...d, note: e.target.value },
                        }))
                      }
                      placeholder="Optional note..."
                      className="h-9 text-xs bg-white"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowVerifyDialog(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmitVerification}
              disabled={isSubmitting}
              className="bg-[#2e5b3e] hover:bg-[#234730] font-bold"
            >
              {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
              Confirm &amp; Verify All ({myAssets.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
