'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { collection } from 'firebase/firestore';
import { useAuth, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import type { UserProfile } from '@/lib/types';
import {
  CREST_MODULES,
  CREST_ROLES,
  DEFAULT_PERMISSION_MATRIX,
  type CrestModuleKey,
  type CrestRoleKey,
  type PermissionLevel,
  type PermissionMatrix,
} from '@/lib/permissions';
import { usePermissionMatrix } from '@/hooks/use-permission-matrix';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import {
  ArrowLeft,
  Check,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const LEVEL_ORDER: PermissionLevel[] = ['full', 'assigned', 'view', 'none'];

const LEVEL_META: Record<
  PermissionLevel,
  { label: string; short: string; badgeClass: string; desc: string }
> = {
  full: {
    label: 'Full Access',
    short: 'Full',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
    desc: 'Create, edit, delete, and approve all records.',
  },
  assigned: {
    label: 'Assigned / Own',
    short: 'Assigned',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100',
    desc: 'Only assigned projects, tasks, or own records.',
  },
  view: {
    label: 'View Only',
    short: 'View',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
    desc: 'Read-only access without editing.',
  },
  none: {
    label: 'No Access',
    short: '—',
    badgeClass: 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100',
    desc: 'Hidden and blocked for this role.',
  },
};

export default function PermissionsMatrixPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { hasAccess, isLoading: isPermissionsLoading } = usePermissionMatrix();

  const [matrix, setMatrix] = useState<PermissionMatrix>(DEFAULT_PERMISSION_MATRIX);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [updatedInfo, setUpdatedInfo] = useState<{ at: string | null; by: string | null }>({
    at: null,
    by: null,
  });
  const [search, setSearch] = useState('');
  const [selectedRoleKey, setSelectedRoleKey] = useState<CrestRoleKey>('manager');

  const isAdmin = profile?.role === 'admin';
  const isAllowed = isAdmin || hasAccess('settings_permissions');

  const usersCol = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: users } = useCollection<UserProfile>(usersCol);

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (users || []).forEach((u) => {
      const r = String(u.role || '').toLowerCase();
      counts[r] = (counts[r] || 0) + 1;
    });
    return counts;
  }, [users]);

  useEffect(() => {
    if (!isAuthLoading && !isPermissionsLoading && profile && !isAllowed) {
      router.push('/dashboard');
    }
  }, [isAuthLoading, isPermissionsLoading, profile, isAllowed, router]);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    (async () => {
      setIsLoading(true);
      try {
        const res = await fetch('/api/settings/permissions');
        const json = await res.json().catch(() => ({}));
        if (active && res.ok && json.matrix) {
          setMatrix(json.matrix);
          setUpdatedInfo({ at: json.updatedAt || null, by: json.updatedBy || null });
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profile]);

  const cyclePermission = (roleKey: CrestRoleKey, modKey: CrestModuleKey) => {
    if (!isAdmin || roleKey === 'admin') return;
    setMatrix((prev) => {
      const curr = prev[roleKey][modKey];
      const next = LEVEL_ORDER[(LEVEL_ORDER.indexOf(curr) + 1) % LEVEL_ORDER.length];
      return {
        ...prev,
        [roleKey]: {
          ...prev[roleKey],
          [modKey]: next,
        },
      };
    });
    setIsDirty(true);
  };

  const setPermission = (roleKey: CrestRoleKey, modKey: CrestModuleKey, level: PermissionLevel) => {
    if (!isAdmin || roleKey === 'admin') return;
    setMatrix((prev) => ({
      ...prev,
      [roleKey]: {
        ...prev[roleKey],
        [modKey]: level,
      },
    }));
    setIsDirty(true);
  };

  const handleSave = async () => {
    if (!isAdmin) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/settings/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matrix }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not save permissions.');
      setMatrix(json.matrix);
      setUpdatedInfo({ at: json.updatedAt, by: json.updatedBy });
      setIsDirty(false);
      toast({
        title: 'Permission Matrix Saved',
        description: 'Role permissions have been saved to MySQL.',
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    if (!isAdmin) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/settings/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not reset permissions.');
      setMatrix(json.matrix);
      setUpdatedInfo({ at: json.updatedAt, by: json.updatedBy });
      setIsDirty(false);
      toast({
        title: 'Defaults Restored',
        description: 'Recommended CREST role permissions restored.',
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Reset Failed', description: err?.message });
    } finally {
      setIsSaving(false);
    }
  };

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CREST_MODULES;
    return CREST_MODULES.filter(
      (m) => m.label.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
    );
  }, [search]);

  if (isAuthLoading || isPermissionsLoading || isLoading || !isAllowed) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Header */}
      <PageHeroBanner
        title="Roles & Permission Matrix"
        subtitle="Configure module access levels across all CREST roles. Click any cell to cycle between Full, Assigned, View, and No Access."
        badge={isDirty ? 'Unsaved Changes' : `${CREST_ROLES.length} Roles`}
        icon={<ShieldCheck className="h-5 w-5" />}
        actions={
          <>
            <Button
              asChild
              variant="outline"
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
            >
              <Link href="/settings">
                <ArrowLeft className="h-3.5 w-3.5 mr-1.5" /> Back to Settings
              </Link>
            </Button>
            {isAdmin && (
              <>
                <Button
                  variant="outline"
                  onClick={handleResetDefaults}
                  disabled={isSaving}
                  className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                  Reset Defaults
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={isSaving || !isDirty}
                  className="rounded-xl h-9 px-4 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs"
                >
                  {isSaving ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Save Matrix
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Legend Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {LEVEL_ORDER.map((lvl) => (
          <div
            key={lvl}
            className="flex items-center gap-2.5 bg-white border border-gray-100 rounded-xl p-3 shadow-2xs"
          >
            <Badge variant="outline" className={cn('text-[11px] font-bold shrink-0', LEVEL_META[lvl].badgeClass)}>
              {LEVEL_META[lvl].short}
            </Badge>
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-800">{LEVEL_META[lvl].label}</p>
              <p className="text-[10px] text-gray-500 truncate">{LEVEL_META[lvl].desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Main Tabs: Full Matrix vs Per-Role Editor */}
      <Tabs defaultValue="matrix" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <TabsList className="bg-gray-100/70 p-1 rounded-xl border border-gray-200/50 h-9.5">
            <TabsTrigger
              value="matrix"
              className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 transition-all"
            >
              Full Permission Matrix
            </TabsTrigger>
            <TabsTrigger
              value="by-role"
              className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 transition-all"
            >
              Configure By Role
            </TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-2">
            <div className="relative w-56">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
              <Input
                placeholder="Filter modules..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-9 text-xs bg-white rounded-lg"
              />
            </div>
            <Button asChild variant="outline" size="sm" className="h-9 text-xs font-bold rounded-lg">
              <Link href="/users">
                <Users className="h-3.5 w-3.5 mr-1.5" /> Assign Users
              </Link>
            </Button>
          </div>
        </div>

        {/* TAB 1: FULL MATRIX TABLE */}
        <TabsContent value="matrix">
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-[#2e5b3e]">
                  Modules × Roles Access Matrix
                </CardTitle>
                <CardDescription className="text-xs text-gray-500">
                  {isAdmin
                    ? 'Click any role cell to cycle its access level. Admin is always locked to Full Access.'
                    : 'Read-only view. Only Super Admins can modify role permissions.'}
                </CardDescription>
              </div>
              {updatedInfo.by && (
                <span className="text-[11px] text-gray-400 hidden sm:inline">
                  Last saved by {updatedInfo.by}
                </span>
              )}
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-[230px] text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 sticky left-0 bg-[#edf6f0] z-10">
                      CREST Module
                    </TableHead>
                    {CREST_ROLES.map((role) => (
                      <TableHead key={role.key} className="text-center min-w-[96px] text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                        <div className="flex flex-col items-center gap-0.5 py-1">
                          <span className="text-[11px] font-bold text-[#2e5b3e] flex items-center gap-1">
                            {role.shortLabel}
                            {role.locked && <Lock className="h-2.5 w-2.5 text-[#2e5b3e]" />}
                          </span>
                          <span className="text-[10px] font-medium text-emerald-700/70 normal-case tracking-normal">
                            {roleCounts[role.key] || 0} user{(roleCounts[role.key] || 0) === 1 ? '' : 's'}
                          </span>
                        </div>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredModules.map((mod) => (
                    <TableRow key={mod.key} className="hover:bg-emerald-50/20">
                      <TableCell className="sticky left-0 bg-white z-10 border-r border-gray-50">
                        <p className="text-xs font-bold text-gray-900">{mod.label}</p>
                        <p className="text-[10px] text-gray-400">{mod.category}</p>
                      </TableCell>
                      {CREST_ROLES.map((role) => {
                        const lvl = matrix[role.key]?.[mod.key] || 'none';
                        const meta = LEVEL_META[lvl];
                        return (
                          <TableCell key={role.key} className="text-center p-2">
                            <button
                              type="button"
                              disabled={!isAdmin || role.locked}
                              onClick={() => cyclePermission(role.key, mod.key)}
                              className={cn(
                                'inline-flex items-center justify-center rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all min-w-[74px]',
                                meta.badgeClass,
                                isAdmin && !role.locked
                                  ? 'cursor-pointer active:scale-95'
                                  : 'cursor-default opacity-90'
                              )}
                              title={`${role.label} → ${mod.label}: ${meta.label}`}
                            >
                              {meta.short}
                            </button>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: CONFIGURE BY ROLE */}
        <TabsContent value="by-role" className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {CREST_ROLES.map((role) => (
              <button
                key={role.key}
                type="button"
                onClick={() => setSelectedRoleKey(role.key)}
                className={cn(
                  'text-left p-3.5 rounded-xl border transition-all bg-white',
                  selectedRoleKey === role.key
                    ? 'border-[#2e5b3e] ring-2 ring-emerald-200'
                    : 'border-gray-100 hover:border-gray-300'
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="text-xs font-bold text-gray-900">{role.label}</p>
                  <Badge variant="secondary" className="text-[10px]">
                    {roleCounts[role.key] || 0}
                  </Badge>
                </div>
                <p className="text-[11px] text-gray-500 mt-1 line-clamp-2">{role.description}</p>
              </button>
            ))}
          </div>

          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <CardTitle className="text-sm font-bold text-[#2e5b3e]">
                {CREST_ROLES.find((r) => r.key === selectedRoleKey)?.label} — Module Permissions
              </CardTitle>
              <CardDescription className="text-xs text-gray-500">
                {CREST_ROLES.find((r) => r.key === selectedRoleKey)?.description}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 divide-y divide-gray-100">
              {filteredModules.map((mod) => {
                const current = matrix[selectedRoleKey]?.[mod.key] || 'none';
                const locked = selectedRoleKey === 'admin';
                return (
                  <div
                    key={mod.key}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-gray-900">{mod.label}</p>
                      <p className="text-[11px] text-gray-400">{mod.category}</p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {LEVEL_ORDER.map((lvl) => {
                        const active = current === lvl;
                        return (
                          <button
                            key={lvl}
                            type="button"
                            disabled={!isAdmin || locked}
                            onClick={() => setPermission(selectedRoleKey, mod.key, lvl)}
                            className={cn(
                              'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1',
                              active
                                ? LEVEL_META[lvl].badgeClass + ' ring-1 ring-offset-1 ring-emerald-500/40'
                                : 'bg-white text-gray-400 border-gray-200 hover:bg-gray-50'
                            )}
                          >
                            {active && <Check className="h-3 w-3" />}
                            {LEVEL_META[lvl].label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
