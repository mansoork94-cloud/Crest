'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { doc, setDoc } from 'firebase/firestore';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import type { PointWeights } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  ArrowLeft,
  Award,
  Calendar,
  ClipboardCheck,
  ClipboardList,
  FolderKanban,
  Info,
  Loader2,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Save,
  ShieldQuestion,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';

type WeightKey =
  | 'projectWork'
  | 'projectLead'
  | 'troubleshooting'
  | 'ppmVisit'
  | 'inspection'
  | 'siteVisit'
  | 'generalTask'
  | 'appUpdate';

const DEFAULT_WEIGHTS: Omit<PointWeights, 'id' | 'updatedAt'> = {
  isEnabled: true,
  calculationStartDate: '',
  projectWork: 10,
  troubleshooting: 15,
  ppmVisit: 12,
  inspection: 20,
  generalTask: 5,
  siteVisit: 10,
  appUpdate: 2,
  projectLead: 5,
};

interface RuleMeta {
  key: WeightKey;
  label: string;
  trigger: string;
  description: string;
  icon: any;
  badgeClass: string;
}

const RULE_GROUPS: { title: string; subtitle: string; rules: RuleMeta[] }[] = [
  {
    title: 'Project Delivery',
    subtitle: 'Daily involvement and leadership rewards on active projects.',
    rules: [
      {
        key: 'projectWork',
        label: 'Project Work',
        trigger: 'Per Project Day',
        description: 'Awarded for each day of logged project work involvement.',
        icon: FolderKanban,
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      },
      {
        key: 'projectLead',
        label: 'Project Lead Bonus',
        trigger: 'Leadership Bonus',
        description: 'Extra daily points awarded to designated Project Leads.',
        icon: Award,
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      },
    ],
  },
  {
    title: 'Field Operations & Maintenance',
    subtitle: 'Points earned on completed field visits, maintenance, audits, and repairs.',
    rules: [
      {
        key: 'troubleshooting',
        label: 'Troubleshooting',
        trigger: 'Resolved Ticket',
        description: 'Awarded per troubleshooting session marked as Resolved.',
        icon: ShieldQuestion,
        badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
      },
      {
        key: 'ppmVisit',
        label: 'PPM Maintenance',
        trigger: 'Completed Visit',
        description: 'Awarded per scheduled AMC preventive maintenance visit completed.',
        icon: Wrench,
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      },
      {
        key: 'inspection',
        label: 'Inspections & Audits',
        trigger: 'Report Submitted',
        description: 'Awarded per technical or ADMCC inspection completed.',
        icon: ClipboardCheck,
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
      },
      {
        key: 'siteVisit',
        label: 'Site Visits',
        trigger: 'Visit Completed',
        description: 'Awarded per field site survey or visit marked as Completed.',
        icon: MapPin,
        badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
      },
    ],
  },
  {
    title: 'General & Office Operations',
    subtitle: 'Standalone tasks and system data maintenance rewards.',
    rules: [
      {
        key: 'generalTask',
        label: 'General Tasks',
        trigger: 'Task Done',
        description: 'Awarded per general service task marked as Done.',
        icon: ClipboardList,
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      },
      {
        key: 'appUpdate',
        label: 'Application Update',
        trigger: 'Data Entry',
        description: 'Awarded per system record update (Data Entry / Office Staff).',
        icon: Sparkles,
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      },
    ],
  },
];

export default function PointConfigurationPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  const weightsRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'pointWeights', 'main') : null),
    [firestore]
  );
  const { data: weights, isLoading } = useDoc<PointWeights>(weightsRef);

  const [formData, setFormData] = useState<Omit<PointWeights, 'id' | 'updatedAt'>>(DEFAULT_WEIGHTS);

  useEffect(() => {
    if (weights) {
      setFormData({
        isEnabled: weights.isEnabled ?? DEFAULT_WEIGHTS.isEnabled,
        calculationStartDate: weights.calculationStartDate || '',
        projectWork: weights.projectWork ?? DEFAULT_WEIGHTS.projectWork,
        troubleshooting: weights.troubleshooting ?? DEFAULT_WEIGHTS.troubleshooting,
        ppmVisit: weights.ppmVisit ?? DEFAULT_WEIGHTS.ppmVisit,
        inspection: weights.inspection ?? DEFAULT_WEIGHTS.inspection,
        generalTask: weights.generalTask ?? DEFAULT_WEIGHTS.generalTask,
        siteVisit: weights.siteVisit ?? DEFAULT_WEIGHTS.siteVisit,
        appUpdate: weights.appUpdate ?? DEFAULT_WEIGHTS.appUpdate,
        projectLead: weights.projectLead ?? DEFAULT_WEIGHTS.projectLead,
      });
    }
  }, [weights]);

  const setWeight = (key: WeightKey, val: number) => {
    setFormData((prev) => ({ ...prev, [key]: Math.max(0, Number.isFinite(val) ? val : 0) }));
  };

  const sampleDayScore = useMemo(
    () =>
      (Number(formData.projectWork) || 0) +
      (Number(formData.troubleshooting) || 0) +
      (Number(formData.siteVisit) || 0),
    [formData.projectWork, formData.troubleshooting, formData.siteVisit]
  );

  const handleSave = async () => {
    if (!firestore || !weightsRef) return;
    setIsSaving(true);
    try {
      await setDoc(
        weightsRef,
        {
          ...formData,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      toast({
        title: 'Points Configuration Saved',
        description: 'Updated point weights and calculation period are now active.',
      });
      router.push('/settings');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: error.message || 'Could not save configuration.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const resetToDefaults = () => {
    setFormData(DEFAULT_WEIGHTS);
    toast({
      title: 'Reset to Defaults',
      description: 'Default weights loaded. Click Save Configuration to apply.',
    });
  };

  const setStartOfMonth = () => {
    const now = new Date();
    const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    setFormData((prev) => ({ ...prev, calculationStartDate: d }));
  };

  const setStartOfYear = () => {
    const now = new Date();
    setFormData((prev) => ({ ...prev, calculationStartDate: `${now.getFullYear()}-01-01` }));
  };

  const handleResetAllPointsToZero = async () => {
    const resetIso = new Date().toISOString();
    const nextData = { ...formData, calculationStartDate: resetIso };
    setFormData(nextData);
    if (!firestore || !weightsRef) return;
    setIsSaving(true);
    try {
      await setDoc(
        weightsRef,
        {
          ...nextData,
          updatedAt: resetIso,
        },
        { merge: true }
      );
      toast({
        title: 'All Points Cleared (Reset to 0)',
        description: 'Every user now starts from 0 points (Overall & This Month). Only new work completed from now onward will earn points.',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Reset Failed',
        description: error.message || 'Could not reset points.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto p-4 space-y-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5 p-3 sm:p-5 pb-12">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="text-gray-600 hover:text-[#2e5b3e] hover:bg-emerald-50 h-8 px-2 -ml-2"
          >
            <Link href="/settings">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back to Settings
            </Link>
          </Button>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-50 text-[#2e5b3e]">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Points Configuration</h1>
                <Badge
                  variant="outline"
                  className={cn(
                    'text-[10px] font-bold uppercase',
                    formData.isEnabled
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-gray-100 text-gray-600 border-gray-200'
                  )}
                >
                  {formData.isEnabled ? 'Active' : 'Paused'}
                </Badge>
              </div>
              <p className="text-xs text-gray-500">
                Configure staff involvement point weights and scoring period across web &amp; mobile apps.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={resetToDefaults}
            className="h-9 text-xs font-semibold gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={isSaving}
            className="h-9 bg-[#2e5b3e] hover:bg-[#234730] text-xs font-semibold gap-1.5 px-4"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Configuration
          </Button>
        </div>
      </div>

      {/* Section 1: Master Toggle & Calculation Period */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-gray-900">Points System Status</CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  Turn staff points and leaderboard visibility on or off globally.
                </CardDescription>
              </div>
              <Switch
                checked={formData.isEnabled}
                onCheckedChange={(checked) => setFormData((prev) => ({ ...prev, isEnabled: checked }))}
              />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <div className="rounded-lg bg-[#fafcfb] border border-gray-100 p-3 text-xs text-gray-600">
              {formData.isEnabled
                ? 'Active: Staff see their monthly & overall points on Dashboard and Mobile Home.'
                : 'Paused: Points hero cards and leaderboards are hidden for all staff.'}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-xs bg-white">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-[#2e5b3e]" />
              Overall Calculation Start Date
            </CardTitle>
            <CardDescription className="text-xs">
              Count overall points only from this date onward (leave blank for lifetime totals).
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-2.5">
            <Input
              type="date"
              value={formData.calculationStartDate ? formData.calculationStartDate.slice(0, 10) : ''}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, calculationStartDate: e.target.value }))
              }
              className="h-9 text-xs"
            />
            {formData.calculationStartDate && formData.calculationStartDate.includes('T') && (
              <p className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-100 rounded-lg px-2.5 py-1.5">
                All users reset to 0 from {new Date(formData.calculationStartDate).toLocaleString()}.
              </p>
            )}
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" variant="outline" size="sm" onClick={setStartOfMonth} className="h-7 text-[11px]">
                This Month
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={setStartOfYear} className="h-7 text-[11px]">
                This Year
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSaving}
                onClick={handleResetAllPointsToZero}
                className="h-7 text-[11px] text-red-600 hover:bg-red-50 font-semibold"
              >
                {isSaving ? 'Resetting...' : 'Clear All Points (Reset to 0)'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Section 2: Categorized Point Weights */}
      <div
        className={cn(
          'space-y-5 transition-opacity duration-200',
          !formData.isEnabled && 'opacity-45 pointer-events-none'
        )}
      >
        {RULE_GROUPS.map((group) => (
          <Card key={group.title} className="rounded-xl border border-gray-100 shadow-xs bg-white overflow-hidden">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5">
              <CardTitle className="text-sm font-extrabold uppercase tracking-wider text-[#2e5b3e]">
                {group.title}
              </CardTitle>
              <CardDescription className="text-xs">{group.subtitle}</CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {group.rules.map((rule) => {
                const value = Number(formData[rule.key]) || 0;
                return (
                  <div
                    key={rule.key}
                    className="rounded-xl border border-gray-100 bg-[#fcfdfc] p-4 flex flex-col justify-between gap-3 hover:border-emerald-200 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-emerald-50 text-[#2e5b3e]">
                          <rule.icon className="h-4 w-4" />
                        </div>
                        <div>
                          <Label className="text-xs font-bold text-gray-900">{rule.label}</Label>
                          <p className="text-[11px] text-gray-500 mt-0.5">{rule.description}</p>
                        </div>
                      </div>
                      <Badge variant="outline" className={cn('text-[10px] font-bold shrink-0', rule.badgeClass)}>
                        {rule.trigger}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                      <span className="text-[11px] font-semibold text-gray-500">Points Value</span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 rounded-lg"
                          onClick={() => setWeight(rule.key, value - 1)}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <Input
                          type="number"
                          min={0}
                          value={value}
                          onChange={(e) => setWeight(rule.key, Number(e.target.value))}
                          className="h-8 w-16 text-center font-extrabold text-sm text-[#2e5b3e]"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 rounded-lg"
                          onClick={() => setWeight(rule.key, value + 1)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                        <span className="text-xs font-bold text-gray-500 ml-1">pts</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}

        {/* Live Balance Preview */}
        <Card className="rounded-xl border border-emerald-200/80 bg-[#edf6f0]/70 shadow-2xs">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Info className="h-4 w-4 text-[#2e5b3e] mt-0.5 shrink-0" />
              <div className="text-xs text-[#1e3f2a]">
                <p className="font-bold">Live Score Preview (Typical Field Day)</p>
                <p className="text-[#2e5b3e]/90 mt-0.5">
                  1 Project Day ({formData.projectWork} pts) + 1 Resolved Ticket ({formData.troubleshooting} pts) + 1 Site Visit ({formData.siteVisit} pts) ={' '}
                  <strong>{sampleDayScore} points</strong>
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={isSaving}
              className="bg-[#2e5b3e] hover:bg-[#234730] text-xs font-semibold gap-1.5 shrink-0"
            >
              {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Apply &amp; Save
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
