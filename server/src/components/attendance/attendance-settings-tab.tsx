'use client';

import React, { useState, useEffect } from 'react';
import type { AttendancePolicy } from '@/lib/attendance-policy';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Clock, Timer, BellRing, Save, RotateCcw, Loader2 } from 'lucide-react';

interface AttendanceSettingsTabProps {
  policy: AttendancePolicy;
  updatedAt?: string | null;
  updatedBy?: string | null;
  canEdit: boolean;
  onPolicySaved: (next: AttendancePolicy, updatedAt?: string | null, updatedBy?: string | null) => void;
}

export function AttendanceSettingsTab({
  policy,
  updatedAt,
  updatedBy,
  canEdit,
  onPolicySaved,
}: AttendanceSettingsTabProps) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<AttendancePolicy>(policy);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDraft(policy);
  }, [policy]);

  const handleSave = async (reset = false) => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/attendance/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reset ? { action: 'reset' } : { policy: draft }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not save policy.');
      onPolicySaved(json.policy, json.updatedAt, json.updatedBy);
      toast({
        title: reset ? 'Policy Reset' : 'Attendance Policy Saved',
        description: 'Duty hours, OT multipliers, and missed check-out reminders updated.',
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Duty Hours & Shift Rules */}
        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4">
            <CardTitle className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#52ab76]" />
              Duty Hours &amp; Shift Rules
            </CardTitle>
            <CardDescription className="text-[11px]">
              Standard UAE (Asia/Dubai) shift schedule &amp; check-in rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Duty Start</Label>
                <Input
                  type="time"
                  disabled={!canEdit}
                  value={draft.dutyStartTime}
                  onChange={(e) => setDraft((p) => ({ ...p, dutyStartTime: e.target.value }))}
                  className="h-8 text-xs rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Duty End</Label>
                <Input
                  type="time"
                  disabled={!canEdit}
                  value={draft.dutyEndTime}
                  onChange={(e) => setDraft((p) => ({ ...p, dutyEndTime: e.target.value }))}
                  className="h-8 text-xs rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Standard Shift (hrs)</Label>
                <Input
                  type="number"
                  min="1"
                  max="24"
                  step="0.5"
                  disabled={!canEdit}
                  value={draft.standardShiftHours}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, standardShiftHours: Number(e.target.value) || 8 }))
                  }
                  className="h-8 text-xs rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Late Grace (mins)</Label>
                <Input
                  type="number"
                  min="0"
                  max="180"
                  disabled={!canEdit}
                  value={draft.lateGraceMinutes}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, lateGraceMinutes: Number(e.target.value) || 0 }))
                  }
                  className="h-8 text-xs rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Min Shift Before Out (m)</Label>
                <Input
                  type="number"
                  min="0"
                  max="720"
                  disabled={!canEdit}
                  value={draft.minShiftMinutesBeforeCheckout}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      minShiftMinutesBeforeCheckout: Number(e.target.value) || 0,
                    }))
                  }
                  className="h-8 text-xs rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Re-Check-In Cooldown (m)</Label>
                <Input
                  type="number"
                  min="0"
                  max="240"
                  disabled={!canEdit}
                  value={draft.reCheckInCooldownMinutes}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      reCheckInCooldownMinutes: Number(e.target.value) || 0,
                    }))
                  }
                  className="h-8 text-xs rounded-lg"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Overtime (OT) Policy */}
        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4">
            <CardTitle className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5 text-[#52ab76]" />
              Overtime (OT) Policy
            </CardTitle>
            <CardDescription className="text-[11px]">
              Auto-detection threshold, rate multipliers, and approval workflow.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-gray-700">Enable OT Tracking</Label>
              <Switch
                disabled={!canEdit}
                checked={draft.otEnabled}
                onCheckedChange={(v) => setDraft((p) => ({ ...p, otEnabled: v }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Min OT Threshold (m)</Label>
                <Input
                  type="number"
                  min="0"
                  max="240"
                  disabled={!canEdit}
                  value={draft.otMinThresholdMinutes}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, otMinThresholdMinutes: Number(e.target.value) || 0 }))
                  }
                  className="h-8 text-xs rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Normal OT Rate (x)</Label>
                <Input
                  type="number"
                  min="1"
                  max="5"
                  step="0.05"
                  disabled={!canEdit}
                  value={draft.otNormalMultiplier}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, otNormalMultiplier: Number(e.target.value) || 1.25 }))
                  }
                  className="h-8 text-xs rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Night OT Rate (x)</Label>
                <Input
                  type="number"
                  min="1"
                  max="5"
                  step="0.05"
                  disabled={!canEdit}
                  value={draft.otNightMultiplier}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, otNightMultiplier: Number(e.target.value) || 1.5 }))
                  }
                  className="h-8 text-xs rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-gray-700">Holiday / Sun Rate (x)</Label>
                <Input
                  type="number"
                  min="1"
                  max="5"
                  step="0.05"
                  disabled={!canEdit}
                  value={draft.otHolidayMultiplier}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, otHolidayMultiplier: Number(e.target.value) || 1.5 }))
                  }
                  className="h-8 text-xs rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <Label className="text-xs font-semibold text-gray-700">Require Admin/Manager Approval</Label>
              <Switch
                disabled={!canEdit}
                checked={draft.otRequireApproval}
                onCheckedChange={(v) => setDraft((p) => ({ ...p, otRequireApproval: v }))}
              />
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Reminders & Check-In Controls */}
        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4">
            <CardTitle className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
              <BellRing className="h-3.5 w-3.5 text-[#52ab76]" />
              Reminders &amp; Check-In Controls
            </CardTitle>
            <CardDescription className="text-[11px]">
              Post-duty push reminders, GPS enforcement, and holiday rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold text-gray-700">
                Missed Check-Out Alert Delay (mins after Duty End)
              </Label>
              <Input
                type="number"
                min="5"
                max="360"
                disabled={!canEdit}
                value={draft.missedCheckoutReminderMinutes}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    missedCheckoutReminderMinutes: Number(e.target.value) || 30,
                  }))
                }
                className="h-8 text-xs rounded-lg"
              />
              <p className="text-[10px] text-gray-400">
                Automatically sends an FCM push reminder if still checked in after Duty End + this delay.
              </p>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-semibold text-gray-700">Auto Check-Out</Label>
                <p className="text-[10px] text-gray-400">Keep Off so open shifts stay active until checked out.</p>
              </div>
              <Switch
                disabled={!canEdit}
                checked={draft.autoCheckoutEnabled}
                onCheckedChange={(v) => setDraft((p) => ({ ...p, autoCheckoutEnabled: v }))}
              />
            </div>

            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-gray-700">Block Unscheduled Holiday Check-In</Label>
              <Switch
                disabled={!canEdit}
                checked={draft.blockUnscheduledHolidayCheckIn}
                onCheckedChange={(v) => setDraft((p) => ({ ...p, blockUnscheduledHolidayCheckIn: v }))}
              />
            </div>

            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-gray-700">Require GPS on Web Check-In</Label>
              <Switch
                disabled={!canEdit}
                checked={draft.requireGpsForCheckIn}
                onCheckedChange={(v) => setDraft((p) => ({ ...p, requireGpsForCheckIn: v }))}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Footer Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-gray-100 rounded-xl px-4 py-3 shadow-xs">
        <div className="text-[11px] text-gray-500">
          {updatedAt ? (
            <>
              Last updated by <strong>{updatedBy || 'Admin'}</strong> on{' '}
              {new Date(updatedAt).toLocaleString()}
            </>
          ) : (
            'Using default company attendance policy.'
          )}
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => handleSave(true)}
              className="h-8 text-xs font-semibold rounded-lg border-gray-200"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset Defaults
            </Button>
            <Button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave(false)}
              className="h-8 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white"
            >
              {isSaving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
              Save Attendance Policy
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
