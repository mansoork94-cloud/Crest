'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';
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
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-6 max-w-7xl mx-auto p-3 sm:p-4">
      <PageHeroBanner
        title="Points Configuration"
        subtitle="Configure staff involvement point weights and scoring period across web & mobile apps."
        badge={formData.isEnabled ? 'Active' : 'Paused'}
        icon={<Zap className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              asChild
              className="rounded-xl h-8 px-3 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
            >
              <Link href="/settings">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to Settings
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={resetToDefaults}
              className="rounded-xl h-8 px-3 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="rounded-xl h-8 px-3.5 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs gap-1.5"
            >
              {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Configuration
            </Button>
          </>
        }
      />

      {/* Section 1: Compact Master Toggle & Calculation Period */}
      <Card className="rounded-xl border border-gray-100 shadow-xs overflow-hidden bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-gray-100">
          <div className="lg:col-span-5 p-3 px-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-900">Points System Status</span>
                <span
                  className={cn(
                    'text-[10px] font-bold px-2 py-0.5 rounded-full',
                    formData.isEnabled
                      ? 'bg-emerald-50 text-[#2e5b3e]'
                      : 'bg-gray-100 text-gray-500'
                  )}
                >
                  {formData.isEnabled ? 'Active' : 'Paused'}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                {formData.isEnabled
                  ? 'Visible on Dashboard & Mobile Home for all staff.'
                  : 'Points cards & leaderboards hidden for all staff.'}
              </p>
            </div>
            <Switch
              checked={formData.isEnabled}
              onCheckedChange={(checked) => setFormData((prev) => ({ ...prev, isEnabled: checked }))}
            />
          </div>

          <div className="lg:col-span-7 p-3 px-4 flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#2e5b3e]" />
                Overall Calculation Start Date
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Input
                  type="date"
                  value={formData.calculationStartDate ? formData.calculationStartDate.slice(0, 10) : ''}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, calculationStartDate: e.target.value }))
                  }
                  className="h-7 w-36 text-xs rounded-lg"
                />
                <Button type="button" variant="outline" size="sm" onClick={setStartOfMonth} className="h-7 px-2.5 text-[11px] rounded-lg">
                  This Month
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={setStartOfYear} className="h-7 px-2.5 text-[11px] rounded-lg">
                  This Year
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSaving}
                  onClick={handleResetAllPointsToZero}
                  className="h-7 px-2 text-[11px] text-red-600 hover:bg-red-50 font-semibold rounded-lg"
                >
                  {isSaving ? 'Resetting...' : 'Clear All (0)'}
                </Button>
              </div>
            </div>
            {formData.calculationStartDate && formData.calculationStartDate.includes('T') && (
              <p className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-100 rounded-md px-2 py-1">
                All users reset to 0 from {new Date(formData.calculationStartDate).toLocaleString()}.
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Section 2: Categorized Point Weights */}
      <div
        className={cn(
          'space-y-3 transition-opacity duration-200',
          !formData.isEnabled && 'opacity-45 pointer-events-none'
        )}
      >
        {RULE_GROUPS.map((group) => (
          <Card key={group.title} className="rounded-xl border border-gray-100 shadow-xs overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2 px-3.5 flex flex-row items-center justify-between gap-2 space-y-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <CardTitle className="text-xs font-extrabold uppercase tracking-wider text-[#2e5b3e]">
                  {group.title}
                </CardTitle>
                <CardDescription className="text-[11px] text-gray-500">{group.subtitle}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-2.5 grid grid-cols-1 md:grid-cols-2 gap-2">
              {group.rules.map((rule) => {
                const value = Number(formData[rule.key]) || 0;
                return (
                  <div
                    key={rule.key}
                    className="rounded-lg border border-gray-100 bg-[#fcfdfc] px-3 py-2 flex items-center justify-between gap-2.5 hover:border-emerald-200 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-1.5 rounded-lg bg-emerald-50 text-[#2e5b3e] shrink-0">
                        <rule.icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Label className="text-xs font-bold text-gray-900 leading-tight">{rule.label}</Label>
                          <Badge variant="outline" className={cn('text-[9px] font-bold px-1.5 py-0 h-4 shrink-0', rule.badgeClass)}>
                            {rule.trigger}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-gray-500 leading-tight mt-0.5 truncate" title={rule.description}>
                          {rule.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-7 w-7 rounded-md"
                        onClick={() => setWeight(rule.key, value - 1)}
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <Input
                        type="number"
                        min={0}
                        value={value}
                        onChange={(e) => setWeight(rule.key, Number(e.target.value))}
                        className="h-7 w-12 px-1 text-center font-extrabold text-xs text-[#2e5b3e] rounded-md"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-7 w-7 rounded-md"
                        onClick={() => setWeight(rule.key, value + 1)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                      <span className="text-[11px] font-bold text-gray-500 ml-0.5">pts</span>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}

        {/* Live Balance Preview */}
        <Card className="rounded-xl border border-emerald-200/80 shadow-xs overflow-hidden bg-[#edf6f0]/70">
          <CardContent className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-[#2e5b3e] shrink-0" />
              <p className="text-xs text-[#1e3f2a]">
                <strong className="mr-1.5">Live Score Preview:</strong>
                1 Project Day ({formData.projectWork} pts) + 1 Resolved Ticket ({formData.troubleshooting} pts) + 1 Site Visit ({formData.siteVisit} pts) ={' '}
                <strong>{sampleDayScore} points</strong>
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={isSaving}
              className="h-7 px-3 bg-[#2e5b3e] hover:bg-[#234730] text-xs font-semibold gap-1.5 shrink-0 rounded-lg"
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
