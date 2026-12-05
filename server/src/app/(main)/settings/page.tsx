'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { collection, doc } from 'firebase/firestore';
import { useAuth, useCollection, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { usePermissionMatrix } from '@/hooks/use-permission-matrix';
import type { CrestModuleKey } from '@/lib/permissions';
import type { CompanyProfile, PointWeights, TaskTemplate, UserProfile, WorkScopeTemplate } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import {
  Activity,
  BellRing,
  Building,
  ChevronRight,
  ClipboardList,
  Database,
  FolderKanban,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';

interface SettingCardItem {
  id: string;
  title: string;
  description: string;
  href: string;
  icon: any;
  badge?: string;
  adminOnly?: boolean;
  highlight?: boolean;
  permissionModule: CrestModuleKey;
}

interface SettingSection {
  id: string;
  title: string;
  subtitle: string;
  items: SettingCardItem[];
}

export default function SettingsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { hasAccess, isLoading: isPermissionsLoading } = usePermissionMatrix();

  const [search, setSearch] = useState('');
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [serverHealth, setServerHealth] = useState<{ status: string; latencyMs: number } | null>(null);

  const isAdmin = profile?.role === 'admin';
  const hasAnySettingsAccess =
    isAdmin ||
    hasAccess('settings') ||
    hasAccess('settings_company_profile') ||
    hasAccess('settings_permissions') ||
    hasAccess('settings_points') ||
    hasAccess('settings_projects') ||
    hasAccess('settings_work_scopes') ||
    hasAccess('settings_task_templates') ||
    hasAccess('settings_devices') ||
    hasAccess('settings_push') ||
    hasAccess('settings_database') ||
    hasAccess('settings_server_port');

  useEffect(() => {
    if (!isAuthLoading && !isPermissionsLoading && profile && !hasAnySettingsAccess) {
      router.push('/dashboard');
    }
  }, [profile, isAuthLoading, isPermissionsLoading, hasAnySettingsAccess, router]);

  const isAllowed = !isPermissionsLoading && hasAnySettingsAccess;

  // Live system stats
  const companyRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'companyProfile', 'main') : null),
    [firestore]
  );
  const pointsRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'pointWeights', 'main') : null),
    [firestore]
  );
  const usersCol = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const scopesCol = useMemoFirebase(
    () => (firestore ? collection(firestore, 'workScopeTemplates') : null),
    [firestore]
  );
  const tasksCol = useMemoFirebase(
    () => (firestore ? collection(firestore, 'taskTemplates') : null),
    [firestore]
  );

  const { data: company } = useDoc<CompanyProfile>(companyRef);
  const { data: pointWeights } = useDoc<PointWeights>(pointsRef);
  const { data: users } = useCollection<UserProfile>(usersCol);
  const { data: scopeTemplates } = useCollection<WorkScopeTemplate>(scopesCol);
  const { data: taskTemplates } = useCollection<TaskTemplate>(tasksCol);

  const activeUsersCount = useMemo(
    () => (users || []).filter((u) => u.status !== 'disabled').length,
    [users]
  );

  const sections: SettingSection[] = useMemo(
    () => [
      {
        id: 'organization',
        title: 'Organization & People',
        subtitle: 'Company branding, staff accounts, access roles, and performance points.',
        items: [
          {
            id: 'company-profile',
            title: 'Company Profile',
            description: 'Company name, logo, stamp, trade license, TRN, address, and bank details used on reports & mobile apps.',
            href: '/settings/company-profile',
            icon: Building,
            badge: company?.name || 'Configured',
            permissionModule: 'settings_company_profile',
          },
          {
            id: 'users',
            title: 'Users & Passwords',
            description: 'Manage staff accounts, roles, active/duty status, and reset user passwords.',
            href: '/users',
            icon: Users,
            badge: `${activeUsersCount} Active`,
            adminOnly: true,
            permissionModule: 'users',
          },
          {
            id: 'permissions',
            title: 'Roles & Permission Matrix',
            description: 'View and configure module access levels (Full, Assigned, View, None) for every CREST role.',
            href: '/settings/permissions',
            icon: ShieldCheck,
            badge: '8 Roles',
            highlight: true,
            permissionModule: 'settings_permissions',
          },
          {
            id: 'points',
            title: 'Involvement & Points',
            description: 'Configure staff gamification point weights and calculation start date.',
            href: '/settings/points',
            icon: Zap,
            badge: pointWeights?.isEnabled === false ? 'Paused' : 'Active',
            permissionModule: 'settings_points',
          },
        ],
      },
      {
        id: 'templates',
        title: 'Projects, Templates & Catalogs',
        subtitle: 'Standardize work scopes, deliverable tasks, and technical device catalogs.',
        items: [
          {
            id: 'projects',
            title: 'Project Management',
            description: 'Master overview to create, edit, or clean up projects across the organization.',
            href: '/settings/projects',
            icon: FolderKanban,
            permissionModule: 'settings_projects',
          },
          {
            id: 'work-scopes',
            title: 'Work Scope Templates',
            description: 'Reusable work scope blueprints (e.g. CCTV, Access Control, Networking).',
            href: '/settings/work-scopes',
            icon: Wrench,
            badge: `${(scopeTemplates || []).length} Templates`,
            permissionModule: 'settings_work_scopes',
          },
          {
            id: 'task-templates',
            title: 'Task Templates',
            description: 'Pre-defined deliverable tasks and default durations for project scopes.',
            href: '/settings/task-templates',
            icon: ClipboardList,
            badge: `${(taskTemplates || []).length} Tasks`,
            permissionModule: 'settings_task_templates',
          },
          {
            id: 'devices',
            title: 'Device Brand & Model Catalog',
            description: 'Manage Camera, NVR, and other ELV equipment brands and model lists.',
            href: '/settings/devices',
            icon: Database,
            permissionModule: 'settings_devices',
          },
        ],
      },
      {
        id: 'system',
        title: 'System, Server & Data Backup',
        subtitle: 'On-premise server port configuration and full SQLite database backup & restore.',
        items: [
          {
            id: 'push-notifications',
            title: 'Push Notifications (Firebase FCM)',
            description: 'Store Firebase Admin credentials in MySQL for cloud & local push alerts, and send test pushes.',
            href: '/settings/push',
            icon: BellRing,
            badge: 'Cloud Ready',
            adminOnly: true,
            highlight: true,
            permissionModule: 'settings_push',
          },
          {
            id: 'database',
            title: 'Database Backup & Restore',
            description: 'Export complete JSON backups, restore records safely, or perform factory resets.',
            href: '/settings/database',
            icon: HardDrive,
            badge: 'Admin Only',
            adminOnly: true,
            highlight: true,
            permissionModule: 'settings_database',
          },
          {
            id: 'zkteco-adms',
            title: 'ZKTeco Attendance (ADMS Push)',
            description: 'Direct ZKTeco biometric machine push integration (/iclock/cdata), device status, and punch logs.',
            href: '/settings/zkteco',
            icon: Server,
            badge: 'ADMS Live',
            adminOnly: true,
            highlight: true,
          },
          {
            id: 'server-port',
            title: 'Server Port & Network',
            description: 'Configure on-premise HTTP port and local network access for desktop & mobile apps.',
            href: '/settings/server-port',
            icon: Server,
            badge: 'Admin Only',
            adminOnly: true,
            highlight: true,
            permissionModule: 'settings_server_port',
          },
        ],
      },
    ],
    [company?.name, activeUsersCount, pointWeights?.isEnabled, scopeTemplates, taskTemplates]
  );

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sections
      .map((sec) => ({
        ...sec,
        items: sec.items.filter((item) => {
          if (!isAdmin && !hasAccess(item.permissionModule)) return false;
          if (!q) return true;
          return (
            item.title.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q) ||
            sec.title.toLowerCase().includes(q)
          );
        }),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [sections, search, isAdmin, hasAccess]);

  const handleCheckServerHealth = async () => {
    setCheckingHealth(true);
    const start = performance.now();
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const latencyMs = Math.round(performance.now() - start);
      if (res.ok) {
        setServerHealth({ status: 'Online', latencyMs });
        toast({
          title: 'Server Online',
          description: `Connected to CREST server cleanly in ${latencyMs} ms.`,
        });
      } else {
        setServerHealth({ status: `HTTP ${res.status}`, latencyMs });
        toast({
          variant: 'destructive',
          title: 'Server Returned Error',
          description: `Status HTTP ${res.status} (${latencyMs} ms).`,
        });
      }
    } catch (e: any) {
      setServerHealth({ status: 'Unreachable', latencyMs: 0 });
      toast({
        variant: 'destructive',
        title: 'Server Unreachable',
        description: e?.message || 'Could not reach CREST server.',
      });
    } finally {
      setCheckingHealth(false);
    }
  };

  if (isAuthLoading || !isAllowed) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Header & Search */}
      <PageHeroBanner
        title="System Settings"
        subtitle={`Centralized configuration for ${company?.name || 'CREST'}, project templates, user accounts, and server backups.`}
        badge={profile?.role ? String(profile.role).toUpperCase() : undefined}
        icon={<Settings className="h-5 w-5" />}
        actions={
          <div className="relative w-full md:w-72">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-emerald-200" />
            <Input
              placeholder="Search settings..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs rounded-xl bg-white/15 border-white/20 text-white placeholder:text-emerald-100/70 focus-visible:ring-white/40"
            />
          </div>
        }
      />

      {/* Categorized Settings Sections */}
      <div className="space-y-7">
        {filteredSections.map((section) => (
          <div key={section.id} className="space-y-3">
            <div className="border-b border-gray-100 pb-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#2e5b3e]">
                {section.title}
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">{section.subtitle}</p>
            </div>

            <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
              {section.items.map((item) => (
                <Link key={item.id} href={item.href} className="block group">
                  <Card
                    className={`rounded-xl border shadow-sm overflow-hidden bg-white h-full transition-all hover:shadow-md ${
                      item.highlight
                        ? 'border-emerald-200/90 hover:border-[#2e5b3e]'
                        : 'border-gray-100 hover:border-[#52ab76]'
                    }`}
                  >
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-row items-start gap-3.5 space-y-0">
                      <div
                        className={`p-2.5 rounded-xl shrink-0 transition-colors ${
                          item.highlight
                            ? 'bg-[#2e5b3e] text-white'
                            : 'bg-emerald-50 text-[#2e5b3e] group-hover:bg-[#2e5b3e] group-hover:text-white'
                        }`}
                      >
                        <item.icon className="h-5 w-5" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="text-sm font-bold text-gray-900 group-hover:text-[#2e5b3e] truncate">
                            {item.title}
                          </CardTitle>
                          {item.badge && (
                            <Badge
                              variant="outline"
                              className="text-[10px] font-bold bg-emerald-50/80 text-[#2e5b3e] border-emerald-200 shrink-0"
                            >
                              {item.badge}
                            </Badge>
                          )}
                        </div>
                        <CardDescription className="text-xs text-gray-500 mt-1 line-clamp-2">
                          {item.description}
                        </CardDescription>
                        <div className="mt-2.5 flex items-center text-[11px] font-bold text-[#52ab76] group-hover:text-[#2e5b3e]">
                          Open Setting
                          <ChevronRight className="h-3.5 w-3.5 ml-0.5 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </div>
                    </CardHeader>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        ))}

        {filteredSections.length === 0 && (
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardContent className="py-10 text-center text-xs text-gray-500">
              No settings match &quot;{search}&quot;.
            </CardContent>
          </Card>
        )}
      </div>

      {/* Live System Health & Maintenance Strip */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardContent className="p-4 sm:p-5 bg-[#fafcfb] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-100/80 text-[#2e5b3e]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900 flex items-center gap-2">
                On-Premise Server Health
                {serverHealth && (
                  <Badge
                    variant="outline"
                    className={
                      serverHealth.status === 'Online'
                        ? 'text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'text-[10px] bg-red-50 text-red-700 border-red-200'
                    }
                  >
                    {serverHealth.status} {serverHealth.latencyMs > 0 ? `(${serverHealth.latencyMs} ms)` : ''}
                  </Badge>
                )}
              </p>
              <p className="text-[11px] text-gray-500">
                Verify live API responsiveness or force-reload fresh data from the SQLite database.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs font-semibold gap-1.5 bg-white"
              onClick={handleCheckServerHealth}
              disabled={checkingHealth}
            >
              {checkingHealth ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Activity className="h-3.5 w-3.5 text-[#52ab76]" />
              )}
              Test Server Ping
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs font-semibold gap-1.5 bg-white"
              onClick={() => window.location.reload()}
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#2e5b3e]" />
              Reload App
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
