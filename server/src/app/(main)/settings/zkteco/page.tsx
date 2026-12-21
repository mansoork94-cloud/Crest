'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRealtimeSubscription } from '@/lib/realtime-client';
import Link from 'next/link';
import {
  ArrowLeft,
  Fingerprint,
  RefreshCw,
  Server,
  Users,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Download,
  Upload,
  Trash2,
  Terminal,
  Pencil,
  MapPin,
  Activity,
  Clock,
  Power,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

function getDeviceTimezoneMeta(dev: { branch?: string; location?: string; name?: string }): {
  timeZone: string;
  label: string;
} {
  const combined = `${dev.branch || ''} ${dev.location || ''} ${dev.name || ''}`.toLowerCase();
  if (
    /\b(india|mumbai|delhi|bangalore|bengaluru|chennai|hyderabad|kochi|kerala|keralam|ernakulam|erakulam|pune|kolkata|ahmedabad|surat|jaipur)\b/.test(
      combined
    )
  ) {
    return { timeZone: 'Asia/Kolkata', label: 'IST (+05:30)' };
  }
  return { timeZone: 'Asia/Dubai', label: 'GST (+04:00)' };
}

function formatDeviceNow(nowMs: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(nowMs));
  } catch {
    return new Date(nowMs).toLocaleString();
  }
}

interface ZktecoDeviceInfo {
  sn: string;
  ip: string;
  lastSeenAt: string;
  totalPunches: number;
  lastTable?: string;
  name?: string;
  location?: string;
  branch?: string;
}

interface ZktecoPunchLog {
  id: string;
  sn: string;
  pin: string;
  punchTime: string;
  statusCode: string;
  matchedUserName?: string | null;
  action: 'check-in' | 'check-out' | 'ignored-duplicate' | 'unmatched-pin';
  receivedAt: string;
}

interface ZktecoCommand {
  id: string;
  sn: string;
  command: string;
  label: string;
  status: 'pending' | 'sent' | 'ok' | 'error';
  returnCode?: string;
  createdAt: string;
  sentAt?: string;
  completedAt?: string;
}

interface ZktecoDeviceUser {
  pin: string;
  name: string;
  privilege: string;
  card: string;
  updatedAt: string;
}

interface StaffOption {
  id: string;
  displayName: string | null;
  email: string;
  staffId: string | null;
  role: string;
  branch?: string | null;
}

export default function ZktecoSettingsPage() {
  const { toast } = useToast();
  const [devices, setDevices] = useState<ZktecoDeviceInfo[]>([]);
  const [logs, setLogs] = useState<ZktecoPunchLog[]>([]);
  const [commands, setCommands] = useState<ZktecoCommand[]>([]);
  const [deviceUsersMap, setDeviceUsersMap] = useState<Record<string, ZktecoDeviceUser[]>>({});
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  const [branchOptions, setBranchOptions] = useState<string[]>([]);
  const [staffWithId, setStaffWithId] = useState(0);
  const [totalActiveStaff, setTotalActiveStaff] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [originHost, setOriginHost] = useState('');
  const [originPort, setOriginPort] = useState('443');

  // Device user management state
  const [selectedDeviceSn, setSelectedDeviceSn] = useState('');
  const [isDownloadingUsers, setIsDownloadingUsers] = useState(false);
  const [isSyncingLatestUsers, setIsSyncingLatestUsers] = useState(false);
  const [isSyncingToMachine, setIsSyncingToMachine] = useState(false);
  const [checkingHeartbeatSn, setCheckingHeartbeatSn] = useState<string | null>(null);
  const syncPollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const heartbeatPollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (syncPollTimerRef.current) clearInterval(syncPollTimerRef.current);
      if (heartbeatPollTimerRef.current) clearInterval(heartbeatPollTimerRef.current);
    };
  }, []);

  // Edit device name, branch & location dialog state
  const [editingDevice, setEditingDevice] = useState<ZktecoDeviceInfo | null>(null);
  const [editDeviceName, setEditDeviceName] = useState('');
  const [editDeviceBranch, setEditDeviceBranch] = useState('');
  const [editDeviceLocation, setEditDeviceLocation] = useState('');
  const [isSavingDevice, setIsSavingDevice] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOriginHost(window.location.hostname);
      setOriginPort(window.location.port || (window.location.protocol === 'https:' ? '443' : '80'));
    }
  }, []);

  const loadStatus = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await fetch('/api/zkteco/status', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load ZKTeco status');
      const data = await res.json();
      const loadedDevices: ZktecoDeviceInfo[] = data.devices || [];
      setDevices(loadedDevices);
      setLogs(data.logs || []);
      setCommands(data.commands || []);
      setDeviceUsersMap(data.deviceUsers || {});
      setStaffList(data.staff || []);
      setBranchOptions(Array.isArray(data.branches) ? data.branches : ['Main Branch']);
      setStaffWithId(data.staffWithId || 0);
      setTotalActiveStaff(data.totalActiveStaff || 0);
      setSelectedDeviceSn((prev) => {
        if (prev && loadedDevices.some((d) => d.sn === prev)) return prev;
        const realDev = loadedDevices.find((d) => !d.sn.startsWith('SIMULATOR') && !d.sn.startsWith('TEST'));
        return realDev?.sn || loadedDevices[0]?.sn || '';
      });
    } catch (err: any) {
      if (!silent) {
        toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Unable to fetch ADMS status.' });
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useRealtimeSubscription(['zkteco', 'timeAttendance', 'users'], () => {
    loadStatus(true);
  });

  const copyText = (label: string, value: string) => {
    navigator.clipboard?.writeText(value);
    toast({ title: 'Copied', description: `${label} copied to clipboard.` });
  };

  const handleDownloadUsersFromDevice = async (snOverride?: string, replaceExisting = true) => {
    const targetSn = snOverride || selectedDeviceSn;
    if (!targetSn) {
      toast({ variant: 'destructive', title: 'Select a ZKTeco device first.' });
      return;
    }
    setIsDownloadingUsers(true);
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: replaceExisting ? 'sync-latest-users' : 'download-users',
          sn: targetSn,
          replace: replaceExisting,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue user sync command');
      toast({
        title: replaceExisting ? 'Updating Latest Machine Users' : 'Download Users Queued',
        description: replaceExisting
          ? `Cleared stale cache and requested the latest user list from ${targetSn}. Auto-refreshing as the device responds...`
          : `Requested user list from ${targetSn}. Wait 10–20 seconds and click Refresh.`,
      });
      await loadStatus(true);

      // Auto-poll every 3s for up to 30s so the latest users appear automatically once the machine uploads them
      if (syncPollTimerRef.current) clearInterval(syncPollTimerRef.current);
      setIsSyncingLatestUsers(true);
      let ticks = 0;
      syncPollTimerRef.current = setInterval(async () => {
        ticks += 1;
        await loadStatus(true);
        if (ticks >= 10) {
          if (syncPollTimerRef.current) {
            clearInterval(syncPollTimerRef.current);
            syncPollTimerRef.current = null;
          }
          setIsSyncingLatestUsers(false);
        }
      }, 3000);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: err?.message || 'Could not queue command.' });
    } finally {
      setIsDownloadingUsers(false);
    }
  };

  const handleSyncBranchToMachine = async (snOverride?: string) => {
    const targetSn = snOverride || selectedDeviceSn;
    if (!targetSn) {
      toast({ variant: 'destructive', title: 'Select a ZKTeco device first.' });
      return;
    }
    setIsSyncingToMachine(true);
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync-branch-to-device', sn: targetSn }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to sync branch staff to machine');
      if (data.queuedCount === 0) {
        toast({
          title: `No New Staff to Push (${data.branch})`,
          description:
            data.totalBranchStaff === 0
              ? `No active CREST staff are assigned to branch "${data.branch}".`
              : data.alreadyOnDeviceCount > 0
                ? `All ${data.alreadyOnDeviceCount} staff in "${data.branch}" are already on this machine.`
                : `All ${data.totalBranchStaff} staff in "${data.branch}" are missing a Staff ID.`,
        });
      } else {
        const extraNotes = [
          data.alreadyOnDeviceCount > 0 ? `${data.alreadyOnDeviceCount} already on machine` : '',
          data.skippedNoStaffId > 0 ? `${data.skippedNoStaffId} skipped without Staff ID` : '',
        ]
          .filter(Boolean)
          .join(', ');
        toast({
          title: `Pushed ${data.queuedCount} New User(s) to Machine`,
          description: `Queued ${data.queuedCount} new user(s) from "${data.branch}" to ${targetSn}${extraNotes ? ` (${extraNotes})` : ''}. The machine will receive them on its next heartbeat.`,
        });
      }
      await loadStatus(true);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Sync to Machine Failed',
        description: err?.message || 'Could not queue branch staff sync.',
      });
    } finally {
      setIsSyncingToMachine(false);
    }
  };

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSyncDeviceTime = async (sn: string) => {
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync-time', sn }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue time sync');
      toast({
        title: 'Time Sync Queued',
        description: `Queued clock sync (${data.tzOffset || '+04:00'}) to ${sn}.`,
      });
      await loadStatus(true);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Time Sync Failed',
        description: err?.message || 'Could not queue time sync command.',
      });
    }
  };

  const handleRebootDevice = async (sn: string) => {
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reboot', sn }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue reboot');
      toast({
        title: 'Reboot Queued',
        description: `${sn} will reboot on its next heartbeat and re-sync its timezone.`,
      });
      await loadStatus(true);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Reboot Failed',
        description: err?.message || 'Could not queue reboot command.',
      });
    }
  };

  const handleCheckHeartbeat = async (sn: string) => {
    if (!sn) return;
    if (heartbeatPollTimerRef.current) {
      clearInterval(heartbeatPollTimerRef.current);
      heartbeatPollTimerRef.current = null;
    }
    setCheckingHeartbeatSn(sn);
    const startedMs = Date.now();
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'check-heartbeat', sn }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue heartbeat check');

      const cmdId: string | undefined = data.command?.id;
      const requestedAtMs = data.requestedAt ? new Date(data.requestedAt).getTime() : startedMs;

      toast({
        title: 'Checking Heartbeat...',
        description: `Sent live heartbeat ping to ${sn}. Waiting for device response (up to 20s)...`,
      });

      let ticks = 0;
      heartbeatPollTimerRef.current = setInterval(async () => {
        ticks += 1;
        try {
          const pollRes = await fetch('/api/zkteco/status', { cache: 'no-store' });
          if (pollRes.ok) {
            const pollData = await pollRes.json();
            const polledDevices: ZktecoDeviceInfo[] = pollData.devices || [];
            const polledCommands: ZktecoCommand[] = pollData.commands || [];
            setDevices(polledDevices);
            setLogs(pollData.logs || []);
            setCommands(polledCommands);
            setDeviceUsersMap(pollData.deviceUsers || {});

            const dev = polledDevices.find((d) => d.sn === sn);
            const cmd = cmdId ? polledCommands.find((c) => c.id === cmdId) : null;
            const devSeenMs = dev?.lastSeenAt ? new Date(dev.lastSeenAt).getTime() : 0;

            if (cmd?.status === 'ok' || devSeenMs > requestedAtMs) {
              if (heartbeatPollTimerRef.current) {
                clearInterval(heartbeatPollTimerRef.current);
                heartbeatPollTimerRef.current = null;
              }
              setCheckingHeartbeatSn(null);
              const elapsedSec = Math.max(1, Math.round((Date.now() - startedMs) / 1000));
              toast({
                title: 'Heartbeat Confirmed',
                description: `${sn} is online and responded in ${elapsedSec}s.`,
              });
              return;
            }
          }
        } catch {
          // ignore transient poll error
        }

        if (ticks >= 10) {
          if (heartbeatPollTimerRef.current) {
            clearInterval(heartbeatPollTimerRef.current);
            heartbeatPollTimerRef.current = null;
          }
          setCheckingHeartbeatSn(null);
          toast({
            variant: 'destructive',
            title: 'No Heartbeat Response',
            description: `${sn} did not respond within 20 seconds. Check the device network or ADMS server settings.`,
          });
        }
      }, 2000);
    } catch (err: any) {
      setCheckingHeartbeatSn(null);
      toast({
        variant: 'destructive',
        title: 'Heartbeat Check Failed',
        description: err?.message || 'Could not queue heartbeat check.',
      });
    }
  };

  const handleChangeDeviceUserRole = async (
    sn: string,
    u: { pin: string; name?: string; card?: string; privilege?: string },
    newPrivilege: '0' | '14'
  ) => {
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set-user-role',
          sn,
          pin: u.pin,
          name: u.name || u.pin,
          card: u.card || '',
          privilege: newPrivilege,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to update role');
      toast({
        title: 'Role Updated',
        description: `${u.name || u.pin} set to ${newPrivilege === '14' ? 'Admin' : 'User'} (queued to ${sn}).`,
      });
      await loadStatus();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  const handleDeleteDeviceUser = async (sn: string, pin: string) => {
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete-user', sn, pin }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue delete command');
      toast({
        title: 'Delete User Queued',
        description: `Queued removal of PIN ${pin} from ${sn}.`,
      });
      await loadStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err?.message || 'Could not queue command.' });
    }
  };

  const handleExportDeviceUsersCsv = () => {
    const rows = deviceUsersMap[selectedDeviceSn] || [];
    if (rows.length === 0) return;
    const header = ['Device SN', 'PIN', 'Name', 'Privilege', 'Card', 'Matched CREST Staff'];
    const csvLines = [
      header.join(','),
      ...rows.map((u) => {
        const matched = staffList.find(
          (s) => s.staffId && s.staffId.trim().replace(/^0+/, '').toLowerCase() === u.pin.trim().replace(/^0+/, '').toLowerCase()
        );
        return [
          selectedDeviceSn,
          u.pin,
          `"${(u.name || '').replace(/"/g, '""')}"`,
          u.privilege === '14' ? 'Admin' : 'User',
          u.card || '',
          `"${(matched?.displayName || '').replace(/"/g, '""')}"`,
        ].join(',');
      }),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zkteco-users-${selectedDeviceSn || 'device'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteDevice = async (sn: string) => {
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete-device', sn }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete device');
      toast({ title: 'Device Removed', description: `Removed ${sn} from connected devices.` });
      await loadStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err?.message || 'Could not remove device.' });
    }
  };

  const openEditDevice = (dev: ZktecoDeviceInfo) => {
    setEditingDevice(dev);
    setEditDeviceName(dev.name || '');
    setEditDeviceBranch(dev.branch || '');
    setEditDeviceLocation(dev.location || '');
  };

  const handleSaveDeviceDetails = async () => {
    if (!editingDevice) return;
    setIsSavingDevice(true);
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-device',
          sn: editingDevice.sn,
          name: editDeviceName.trim(),
          branch: editDeviceBranch.trim(),
          location: editDeviceLocation.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save device');
      toast({
        title: 'Device Updated',
        description: `Saved name & location for ${editingDevice.sn}.`,
      });
      setEditingDevice(null);
      await loadStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message || 'Could not update device.' });
    } finally {
      setIsSavingDevice(false);
    }
  };

  const selectedDevice = devices.find((d) => d.sn === selectedDeviceSn) || null;
  const selectedDeviceUsers = selectedDeviceSn ? deviceUsersMap[selectedDeviceSn] || [] : [];

  const matchedCount = logs.filter((l) => l.action === 'check-in' || l.action === 'check-out').length;
  const unmatchedCount = logs.filter((l) => l.action === 'unmatched-pin').length;

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="ZKTeco ADMS Attendance Push"
        subtitle="Direct biometric attendance integration via ZKTeco Cloud / ADMS push protocol (/iclock/cdata)."
        badge={`${devices.length} Device${devices.length === 1 ? '' : 's'}`}
        icon={<Fingerprint className="h-5 w-5" />}
        actions={
          <>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
            >
              <Link href="/settings">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back to Settings
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => loadStatus()}
              disabled={isLoading}
              className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50"
            >
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </>
        }
      />

      <MatrixKpiGrid>
        <MatrixKpiCard label="Connected Devices" value={devices.length} icon={<Server className="h-4.5 w-4.5" />} />
        <MatrixKpiCard
          label="Staff with Staff ID"
          value={`${staffWithId} / ${totalActiveStaff}`}
          icon={<Users className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Synced Punches"
          value={matchedCount}
          valueClassName="text-[#2e5b3e]"
          icon={<CheckCircle2 className="h-4.5 w-4.5" />}
        />
        <MatrixKpiCard
          label="Unmatched PINs"
          value={unmatchedCount}
          valueClassName={unmatchedCount > 0 ? 'text-amber-700' : 'text-gray-900'}
          iconBgClassName={unmatchedCount > 0 ? 'bg-amber-50 text-amber-600' : undefined}
          icon={<AlertTriangle className="h-4.5 w-4.5" />}
        />
      </MatrixKpiGrid>

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
          <CardTitle className="text-sm font-bold text-gray-900">Connected ZKTeco Devices</CardTitle>
          <CardDescription className="text-xs">Terminals that have communicated with this server via ADMS (/iclock/cdata or /iclock/getrequest).</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                <TableRow className="hover:bg-transparent border-none">
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 px-3 whitespace-nowrap">Branch</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 px-3 whitespace-nowrap">Device &amp; Location</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 px-2.5 whitespace-nowrap">IP Address</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 px-2.5 whitespace-nowrap text-center">Punches</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 px-2.5 whitespace-nowrap">Device Time &amp; Date</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 px-2.5 whitespace-nowrap">Last Seen</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 px-3 whitespace-nowrap text-right">Actions &amp; Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {devices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-xs text-gray-400">
                      <Server className="h-5 w-5 mx-auto mb-1.5 opacity-40" />
                      No ZKTeco devices have connected yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  devices.map((dev) => {
                    const lastSeenMs = dev.lastSeenAt ? new Date(dev.lastSeenAt).getTime() : 0;
                    const isOnline = lastSeenMs > 0 && Date.now() - lastSeenMs < 5 * 60 * 1000;
                    return (
                      <TableRow key={dev.sn} className="text-xs">
                        <TableCell className="px-3 font-bold text-gray-900 whitespace-nowrap">
                          {dev.branch ? (
                            dev.branch
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEditDevice(dev)}
                              className="text-[11px] text-[#2e5b3e] hover:underline font-medium"
                            >
                              + Assign Branch
                            </button>
                          )}
                        </TableCell>
                        <TableCell className="px-3">
                          <div className="space-y-0.5">
                            <div className="font-semibold text-gray-900 flex items-center gap-1.5 flex-wrap">
                              <span>{dev.name || 'Unnamed Device'}</span>
                              <Badge className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200 text-[10px] font-mono font-semibold">
                                {dev.sn}
                              </Badge>
                            </div>
                            {dev.location && (
                              <div className="text-[11px] text-gray-500 flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-[#2e5b3e]" />
                                {dev.location}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="px-2.5 font-mono text-gray-600 whitespace-nowrap">{dev.ip || '—'}</TableCell>
                        <TableCell className="px-2.5 font-mono font-bold text-gray-800 text-center whitespace-nowrap">{dev.totalPunches ?? 0}</TableCell>
                        <TableCell className="px-2.5 whitespace-nowrap">
                          {(() => {
                            const tz = getDeviceTimezoneMeta(dev);
                            return (
                              <div className="space-y-0.5">
                                <div className="font-mono font-semibold text-gray-900 flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-[#2e5b3e]" />
                                  <span>{formatDeviceNow(nowMs, tz.timeZone)}</span>
                                </div>
                                <div className="text-[10px] font-semibold text-emerald-700">{tz.label}</div>
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell className="px-2.5 whitespace-nowrap">
                          {(() => {
                            const tz = getDeviceTimezoneMeta(dev);
                            const lastSeenMs = dev.lastSeenAt ? new Date(dev.lastSeenAt).getTime() : 0;
                            return (
                              <div className="space-y-0.5">
                                <div className="font-mono text-gray-700">
                                  {lastSeenMs > 0 ? formatDeviceNow(lastSeenMs, tz.timeZone) : '—'}
                                </div>
                                <div className="text-[10px] font-medium uppercase tracking-wide text-gray-400">
                                  {dev.lastTable || 'Heartbeat'}
                                </div>
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell className="px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleCheckHeartbeat(dev.sn)}
                              disabled={checkingHeartbeatSn !== null}
                              title={`Send a live heartbeat ping to ${dev.sn}`}
                              className="h-7 px-2 text-[11px] font-semibold rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50"
                            >
                              <Activity className={`h-3 w-3 mr-1 ${checkingHeartbeatSn === dev.sn ? 'animate-pulse' : ''}`} />
                              {checkingHeartbeatSn === dev.sn ? 'Checking...' : 'Heartbeat'}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedDeviceSn(dev.sn);
                                handleDownloadUsersFromDevice(dev.sn);
                              }}
                              disabled={isDownloadingUsers}
                              title="Download users from device"
                              className="h-7 px-2 text-[11px] font-semibold rounded-lg"
                            >
                              <Download className="h-3 w-3 mr-1" />
                              Users
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleSyncDeviceTime(dev.sn)}
                              title={`Sync clock to ${dev.sn}`}
                              className="h-7 w-7 text-sky-600 hover:text-sky-700 hover:bg-sky-50"
                            >
                              <Clock className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRebootDevice(dev.sn)}
                              title={`Reboot ${dev.sn}`}
                              className="h-7 w-7 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                            >
                              <Power className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDevice(dev)}
                              title="Edit Name & Location"
                              className="h-7 w-7 text-gray-600 hover:text-[#2e5b3e] hover:bg-emerald-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteDevice(dev.sn)}
                              title="Delete Device"
                              className="h-7 w-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                            {isOnline ? (
                              <Badge className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200 text-[10px]">Online</Badge>
                            ) : (
                              <Badge variant="secondary" className="text-[10px]">Idle</Badge>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <Card className={`${commands.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white flex flex-col`}>
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5 space-y-2.5">
            <div className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2 flex-wrap">
                  <span>
                    Device Users {selectedDevice?.branch ? `(${selectedDevice.branch})` : ''}
                  </span>
                  {selectedDeviceSn && (
                    <Badge className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200 text-[10px] font-mono font-semibold">
                      {selectedDeviceSn}
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {isSyncingLatestUsers
                    ? `Waiting for ${selectedDeviceSn} to upload its latest users (${selectedDeviceUsers.length} received so far)...`
                    : `Users synced from the selected ZKTeco terminal (${selectedDeviceUsers.length} in machine).`}
                </CardDescription>
              </div>
              {devices.length > 0 && (
                <Select value={selectedDeviceSn} onValueChange={setSelectedDeviceSn}>
                  <SelectTrigger className="h-8 w-full sm:w-[210px] text-xs rounded-lg bg-white border-emerald-200/80 shrink-0">
                    <SelectValue placeholder="Select branch..." />
                  </SelectTrigger>
                  <SelectContent>
                    {devices.map((d) => (
                      <SelectItem key={d.sn} value={d.sn} className="text-xs">
                        {d.branch
                          ? `${d.branch} (${d.sn})`
                          : d.name
                            ? `${d.name} (${d.sn})`
                            : d.sn}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="flex items-center flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => handleDownloadUsersFromDevice(undefined, true)}
                disabled={isDownloadingUsers || !selectedDeviceSn}
                className="h-7 px-2.5 text-[11px] font-bold rounded-lg bg-[#2e5b3e] hover:bg-[#234730] text-white"
              >
                <RefreshCw className={`h-3 w-3 mr-1.5 ${(isDownloadingUsers || isSyncingLatestUsers) ? 'animate-spin' : ''}`} />
                {isDownloadingUsers ? 'Requesting...' : isSyncingLatestUsers ? 'Updating...' : 'Update from Machine'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSyncBranchToMachine()}
                disabled={isSyncingToMachine || !selectedDeviceSn}
                title={
                  selectedDevice?.branch
                    ? `Push all active CREST staff in "${selectedDevice.branch}" to ${selectedDeviceSn}`
                    : 'Assign a branch to this device first to sync branch staff'
                }
                className="h-7 px-2.5 text-[11px] font-bold rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50"
              >
                <Upload className={`h-3 w-3 mr-1.5 ${isSyncingToMachine ? 'animate-pulse' : ''}`} />
                {isSyncingToMachine ? 'Syncing...' : 'Update to Machine'}
              </Button>
              {selectedDeviceUsers.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportDeviceUsersCsv}
                  className="h-7 px-2.5 text-[11px] font-semibold rounded-lg"
                >
                  Export CSV
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0 flex-1">
            <div className="overflow-auto h-[360px]">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                  <TableRow className="hover:bg-transparent border-none">
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 whitespace-nowrap">PIN</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 whitespace-nowrap">Device Name</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 whitespace-nowrap">Role</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 whitespace-nowrap">Matched Staff</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 whitespace-nowrap text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedDeviceUsers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-xs text-gray-400">
                        {isSyncingLatestUsers ? (
                          <>Waiting for <strong>{selectedDeviceSn}</strong> to upload its latest users (usually 10–20 seconds)...</>
                        ) : (
                          <>Click <strong>Update from Machine</strong> above to fetch the latest users directly from this ZKTeco terminal.</>
                        )}
                      </TableCell>
                    </TableRow>
                  ) : (
                    selectedDeviceUsers.map((u) => {
                      const matched = staffList.find(
                        (s) =>
                          s.staffId &&
                          s.staffId.trim().replace(/^0+/, '').toLowerCase() === u.pin.trim().replace(/^0+/, '').toLowerCase()
                      );
                      return (
                        <TableRow key={u.pin} className="text-xs">
                          <TableCell className="font-mono font-bold text-gray-900">{u.pin}</TableCell>
                          <TableCell className="font-medium text-gray-800">{u.name || '—'}</TableCell>
                          <TableCell>
                            <Select
                              value={u.privilege === '14' ? '14' : '0'}
                              onValueChange={(val) =>
                                handleChangeDeviceUserRole(
                                  selectedDeviceSn,
                                  u,
                                  val === '14' ? '14' : '0'
                                )
                              }
                            >
                              <SelectTrigger className="h-7 w-24 text-[11px] font-semibold rounded-lg bg-[#f8fbf9] border-emerald-200/80">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="0" className="text-xs">User</SelectItem>
                                <SelectItem value="14" className="text-xs">Admin</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-gray-700">
                            {matched ? (
                              <span className="text-[#2e5b3e] font-medium">{matched.displayName || matched.email}</span>
                            ) : (
                              <span className="text-amber-600">Unmatched</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                              title={`Remove PIN ${u.pin} from ${selectedDeviceSn}`}
                              onClick={() => handleDeleteDeviceUser(selectedDeviceSn, u.pin)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

      {commands.length > 0 && (
        <Card className="lg:col-span-5 rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white flex flex-col">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <Terminal className="h-4 w-4 text-[#2e5b3e]" />
                Recent Device Commands
              </CardTitle>
              <Badge variant="secondary" className="text-[10px] font-semibold">
                {commands.length} recent
              </Badge>
            </div>
            <CardDescription className="text-xs mt-0.5">
              ADMS commands queued for your ZKTeco terminals (picked up on heartbeat).
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 flex-1">
            <div className="overflow-auto h-[396px]">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                  <TableRow className="hover:bg-transparent border-none">
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Action &amp; Device</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 whitespace-nowrap">Time</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-right whitespace-nowrap">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {commands.slice(0, 15).map((cmd) => (
                    <TableRow key={cmd.id} className="text-xs">
                      <TableCell className="py-2.5">
                        <div className="font-medium text-gray-800 leading-snug">{cmd.label}</div>
                        <div className="text-[10px] font-mono text-gray-400 mt-0.5">
                          {cmd.sn} • #{cmd.id}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-gray-500 whitespace-nowrap py-2.5">
                        {new Date(cmd.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        <div className="text-[10px] text-gray-400">
                          {new Date(cmd.createdAt).toLocaleDateString()}
                        </div>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap py-2.5">
                        {cmd.status === 'ok' && (
                          <Badge className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200 text-[10px]">Completed</Badge>
                        )}
                        {cmd.status === 'sent' && (
                          <Badge className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px]">Sent</Badge>
                        )}
                        {cmd.status === 'pending' && (
                          <Badge className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px]">Pending</Badge>
                        )}
                        {cmd.status === 'error' && (
                          <Badge className="bg-red-50 text-red-700 border border-red-200 text-[10px]">
                            Error ({cmd.returnCode || '?'})
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
      </div>

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
          <CardTitle className="text-sm font-bold text-gray-900">ZKTeco Machine Setup (ADMS / Cloud Server)</CardTitle>
          <CardDescription className="text-xs">
            On your ZKTeco device, open <strong>Menu → Comm. → Cloud Server Settings</strong> and enter:
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-100 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase text-gray-500">Server Address / Domain</p>
                <p className="font-mono font-bold text-gray-900 mt-0.5">{originHost || 'your-server-ip'}</p>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => copyText('Server Address', originHost)}>
                <Copy className="h-3.5 w-3.5 text-[#2e5b3e]" />
              </Button>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-100 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase text-gray-500">Server Port</p>
                <p className="font-mono font-bold text-gray-900 mt-0.5">{originPort}</p>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => copyText('Server Port', originPort)}>
                <Copy className="h-3.5 w-3.5 text-[#2e5b3e]" />
              </Button>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 space-y-1 text-gray-600">
            <p><strong>ADMS Endpoint:</strong> <code className="font-mono text-[#2e5b3e]">/iclock/cdata</code> (automatic on ZKTeco devices)</p>
            <p><strong>Employee Matching:</strong> Set each employee&apos;s <strong>Staff ID</strong> in <em>Users</em> to match their User ID / PIN on the ZKTeco machine.</p>
            <p><strong>Check-In / Check-Out:</strong> First punch of the day logs Check-In; later punches (or Check-Out state) update Check-Out automatically.</p>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(editingDevice)} onOpenChange={(open) => !open && setEditingDevice(null)}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Assign Device Name &amp; Location</DialogTitle>
            <DialogDescription className="text-xs">
              Configure a friendly name and location for terminal <strong className="font-mono">{editingDevice?.sn}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="zk-dev-name" className="text-xs font-semibold">Device Name</Label>
              <Input
                id="zk-dev-name"
                value={editDeviceName}
                onChange={(e) => setEditDeviceName(e.target.value)}
                placeholder="e.g. Head Office BioPro SA20"
                className="h-9 text-xs rounded-lg"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Company Branch</Label>
              <Select value={editDeviceBranch} onValueChange={setEditDeviceBranch}>
                <SelectTrigger className="h-9 text-xs rounded-lg">
                  <SelectValue placeholder="Select company branch (including Main)..." />
                </SelectTrigger>
                <SelectContent>
                  {branchOptions.map((br) => (
                    <SelectItem key={br} value={br} className="text-xs">
                      {br}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="zk-dev-location" className="text-xs font-semibold">Location / Site</Label>
              <Input
                id="zk-dev-location"
                value={editDeviceLocation}
                onChange={(e) => setEditDeviceLocation(e.target.value)}
                placeholder="e.g. Abu Dhabi Main Office"
                className="h-9 text-xs rounded-lg"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setEditingDevice(null)} className="rounded-lg text-xs">
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveDeviceDetails}
              disabled={isSavingDevice}
              className="rounded-lg text-xs font-bold bg-[#2e5b3e] hover:bg-[#234730] text-white"
            >
              {isSavingDevice ? 'Saving...' : 'Save Device'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
