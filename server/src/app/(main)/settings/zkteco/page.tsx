'use client';

import { useEffect, useState, useCallback } from 'react';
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
  Send,
  Copy,
  Clock,
  UserPlus,
  Download,
  Trash2,
  Terminal,
  Pencil,
  MapPin,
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
  const [testPin, setTestPin] = useState('');
  const [testStatus, setTestStatus] = useState('0');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [originHost, setOriginHost] = useState('');
  const [originPort, setOriginPort] = useState('443');

  // Push user & device user management state
  const [selectedDeviceSn, setSelectedDeviceSn] = useState('');
  const [pushPin, setPushPin] = useState('');
  const [pushName, setPushName] = useState('');
  const [pushCard, setPushCard] = useState('');
  const [pushPrivilege, setPushPrivilege] = useState('0');
  const [isPushingUser, setIsPushingUser] = useState(false);
  const [isDownloadingUsers, setIsDownloadingUsers] = useState(false);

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

  const handleSimulatePunch = async () => {
    if (!testPin.trim()) {
      toast({ variant: 'destructive', title: 'Enter a Staff ID / PIN to test.' });
      return;
    }
    setIsSendingTest(true);
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: testPin.trim(), statusCode: testStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Simulation failed');
      toast({ title: 'Test Punch Processed', description: `Recorded punch for PIN "${testPin.trim()}" at ${data.punchTime}.` });
      await loadStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Test Failed', description: err?.message || 'Could not simulate punch.' });
    } finally {
      setIsSendingTest(false);
    }
  };

  const copyText = (label: string, value: string) => {
    navigator.clipboard?.writeText(value);
    toast({ title: 'Copied', description: `${label} copied to clipboard.` });
  };

  const handleSelectStaffToPush = (staffIdValue: string) => {
    const found = staffList.find((s) => s.id === staffIdValue);
    if (!found) return;
    setPushPin(found.staffId || '');
    setPushName((found.displayName || found.email || '').slice(0, 24));
  };

  const handlePushUserToDevice = async () => {
    if (!selectedDeviceSn) {
      toast({ variant: 'destructive', title: 'Select a target ZKTeco device first.' });
      return;
    }
    if (!pushPin.trim() || !pushName.trim()) {
      toast({ variant: 'destructive', title: 'PIN and Name are required.' });
      return;
    }
    setIsPushingUser(true);
    try {
      const res = await fetch('/api/zkteco/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'push-user',
          sn: selectedDeviceSn,
          pin: pushPin.trim(),
          name: pushName.trim(),
          card: pushCard.trim(),
          privilege: pushPrivilege,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue push user command');
      toast({
        title: 'User Push Queued',
        description: `User ${pushPin.trim()} (${pushName.trim()}) will be added to ${selectedDeviceSn} on its next heartbeat (~10s).`,
      });
      setPushPin('');
      setPushName('');
      setPushCard('');
      await loadStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Push Failed', description: err?.message || 'Could not queue command.' });
    } finally {
      setIsPushingUser(false);
    }
  };

  const handleDownloadUsersFromDevice = async (snOverride?: string) => {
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
        body: JSON.stringify({ action: 'download-users', sn: targetSn }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue download users command');
      toast({
        title: 'Download Users Queued',
        description: `Requested user list from ${targetSn}. Wait 10–20 seconds and click Refresh.`,
      });
      await loadStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Download Failed', description: err?.message || 'Could not queue command.' });
    } finally {
      setIsDownloadingUsers(false);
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-7 rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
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

        <Card className="lg:col-span-5 rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
            <CardTitle className="text-sm font-bold text-gray-900">Test Simulated Punch</CardTitle>
            <CardDescription className="text-xs">
              Send a test ADMS punch to verify Staff ID matching and Attendance recording.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 space-y-3">
            <div className="space-y-2">
              <Input
                value={testPin}
                onChange={(e) => setTestPin(e.target.value)}
                placeholder="Enter Staff ID / ZKTeco PIN (e.g. 101)"
                className="h-9 text-xs rounded-lg"
              />
              <div className="flex items-center gap-2">
                <Select value={testStatus} onValueChange={setTestStatus}>
                  <SelectTrigger className="h-9 text-xs rounded-lg flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0" className="text-xs">0 — Check-In</SelectItem>
                    <SelectItem value="1" className="text-xs">1 — Check-Out</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  onClick={handleSimulatePunch}
                  disabled={isSendingTest || !testPin.trim()}
                  className="h-9 px-4 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white"
                >
                  <Send className="h-3.5 w-3.5 mr-1.5" />
                  {isSendingTest ? 'Sending...' : 'Send Test'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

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
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Serial Number (SN)</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Device Name &amp; Location</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">IP Address</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Last Event</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Total Punches</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Last Seen</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-right">Actions &amp; Status</TableHead>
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
                        <TableCell className="font-mono font-bold text-gray-900">{dev.sn}</TableCell>
                        <TableCell>
                          {dev.name || dev.branch || dev.location ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-gray-900 flex items-center gap-1.5 flex-wrap">
                                <span>{dev.name || 'Unnamed Device'}</span>
                                {dev.branch && (
                                  <Badge className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200 text-[10px] font-semibold">
                                    {dev.branch}
                                  </Badge>
                                )}
                              </div>
                              {dev.location && (
                                <div className="text-[11px] text-gray-500 flex items-center gap-1">
                                  <MapPin className="h-3 w-3 text-[#2e5b3e]" />
                                  {dev.location}
                                </div>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEditDevice(dev)}
                              className="text-[11px] text-[#2e5b3e] hover:underline font-medium"
                            >
                              + Assign Branch &amp; Name
                            </button>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-gray-600">{dev.ip || '—'}</TableCell>
                        <TableCell className="text-gray-600">{dev.lastTable || 'Heartbeat'}</TableCell>
                        <TableCell className="font-mono font-bold text-gray-800">{dev.totalPunches ?? 0}</TableCell>
                        <TableCell className="font-mono text-gray-600">
                          {dev.lastSeenAt ? new Date(dev.lastSeenAt).toLocaleString() : '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedDeviceSn(dev.sn);
                                handleDownloadUsersFromDevice(dev.sn);
                              }}
                              disabled={isDownloadingUsers}
                              className="h-7 px-2.5 text-[11px] font-semibold rounded-lg"
                            >
                              <Download className="h-3 w-3 mr-1" />
                              Download Users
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-5 rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#2e5b3e]" />
              Push / Add User to Device
            </CardTitle>
            <CardDescription className="text-xs">
              Send a new or updated user directly to your ZKTeco terminal over ADMS.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 space-y-3">
            <div className="space-y-2">
              <Select value={selectedDeviceSn} onValueChange={setSelectedDeviceSn}>
                <SelectTrigger className="h-9 text-xs rounded-lg">
                  <SelectValue placeholder="Select target ZKTeco device..." />
                </SelectTrigger>
                <SelectContent>
                  {devices.map((d) => (
                    <SelectItem key={d.sn} value={d.sn} className="text-xs">
                      {d.name ? `${d.name}${d.location ? ` — ${d.location}` : ''} (${d.sn})` : `${d.sn} (${d.ip || 'device'})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select onValueChange={handleSelectStaffToPush}>
                <SelectTrigger className="h-9 text-xs rounded-lg">
                  <SelectValue placeholder="Pick CREST staff to auto-fill (optional)..." />
                </SelectTrigger>
                <SelectContent>
                  {staffList.map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs">
                      {s.displayName || s.email} {s.staffId ? `(ID: ${s.staffId})` : '(No Staff ID)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="grid grid-cols-2 gap-2">
                <Input
                  value={pushPin}
                  onChange={(e) => setPushPin(e.target.value)}
                  placeholder="PIN / Staff ID *"
                  className="h-9 text-xs rounded-lg font-mono"
                />
                <Input
                  value={pushName}
                  onChange={(e) => setPushName(e.target.value)}
                  placeholder="User Name *"
                  className="h-9 text-xs rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Input
                  value={pushCard}
                  onChange={(e) => setPushCard(e.target.value)}
                  placeholder="Card Number (optional)"
                  className="h-9 text-xs rounded-lg font-mono"
                />
                <Select value={pushPrivilege} onValueChange={setPushPrivilege}>
                  <SelectTrigger className="h-9 text-xs rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0" className="text-xs">Normal User</SelectItem>
                    <SelectItem value="14" className="text-xs">Device Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button
                type="button"
                onClick={handlePushUserToDevice}
                disabled={isPushingUser || !selectedDeviceSn || !pushPin.trim() || !pushName.trim()}
                className="w-full h-9 text-xs font-bold rounded-lg bg-[#2e5b3e] hover:bg-[#234730] text-white"
              >
                <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                {isPushingUser ? 'Queueing...' : 'Push User to Device'}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7 rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5 flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold text-gray-900">
                Device Users {selectedDeviceSn ? `(${selectedDeviceSn})` : ''}
              </CardTitle>
              <CardDescription className="text-xs">
                Users downloaded from the selected ZKTeco terminal ({selectedDeviceUsers.length} synced).
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleDownloadUsersFromDevice()}
                disabled={isDownloadingUsers || !selectedDeviceSn}
                className="h-8 px-3 text-xs font-semibold rounded-lg"
              >
                <Download className="h-3.5 w-3.5 mr-1.5" />
                {isDownloadingUsers ? 'Requesting...' : 'Download from Device'}
              </Button>
              {selectedDeviceUsers.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportDeviceUsersCsv}
                  className="h-8 px-3 text-xs font-semibold rounded-lg"
                >
                  Export CSV
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto max-h-80">
              <Table>
                <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                  <TableRow className="hover:bg-transparent border-none">
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">PIN</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Device Name</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Role</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Matched CREST Staff</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedDeviceUsers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-xs text-gray-400">
                        Click <strong>Download from Device</strong> above, wait 10–20 seconds, then click <strong>Refresh</strong>.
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
                            <Badge variant="secondary" className="text-[10px]">
                              {u.privilege === '14' ? 'Admin' : 'User'}
                            </Badge>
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
      </div>

      {commands.length > 0 && (
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
            <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#2e5b3e]" />
              Recent Device Commands
            </CardTitle>
            <CardDescription className="text-xs">
              ADMS commands queued for your ZKTeco terminals (picked up automatically on heartbeat).
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto max-h-60">
              <Table>
                <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                  <TableRow className="hover:bg-transparent border-none">
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Cmd ID</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Device SN</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Action</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Queued At</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {commands.slice(0, 15).map((cmd) => (
                    <TableRow key={cmd.id} className="text-xs">
                      <TableCell className="font-mono text-gray-500">{cmd.id}</TableCell>
                      <TableCell className="font-mono font-bold text-gray-800">{cmd.sn}</TableCell>
                      <TableCell className="text-gray-800">{cmd.label}</TableCell>
                      <TableCell className="font-mono text-gray-500">{new Date(cmd.createdAt).toLocaleString()}</TableCell>
                      <TableCell className="text-right">
                        {cmd.status === 'ok' && (
                          <Badge className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200 text-[10px]">Completed</Badge>
                        )}
                        {cmd.status === 'sent' && (
                          <Badge className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px]">Sent to Device</Badge>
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

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
          <CardTitle className="text-sm font-bold text-gray-900">Recent ZKTeco Punch Logs</CardTitle>
          <CardDescription className="text-xs">Live punches received from connected ZKTeco ADMS terminals.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                <TableRow className="hover:bg-transparent border-none">
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Device SN</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">PIN / Staff ID</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Matched Staff</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Punch Time</TableHead>
                  <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-right">Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-xs text-gray-400">
                      <Clock className="h-5 w-5 mx-auto mb-1.5 opacity-40" />
                      No ZKTeco punches received yet. Configure your device or click Send Test above.
                    </TableCell>
                  </TableRow>
                ) : (
                  logs.map((log) => (
                    <TableRow key={log.id} className="text-xs">
                      <TableCell className="font-mono text-gray-600">{log.sn}</TableCell>
                      <TableCell className="font-mono font-bold text-gray-900">{log.pin}</TableCell>
                      <TableCell className="font-medium text-gray-800">{log.matchedUserName || '—'}</TableCell>
                      <TableCell className="font-mono text-gray-600">{log.punchTime}</TableCell>
                      <TableCell className="text-right">
                        {log.action === 'check-in' && (
                          <Badge className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200 text-[10px]">Check-In</Badge>
                        )}
                        {log.action === 'check-out' && (
                          <Badge className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px]">Check-Out</Badge>
                        )}
                        {log.action === 'ignored-duplicate' && (
                          <Badge variant="secondary" className="text-[10px]">Duplicate Ignored</Badge>
                        )}
                        {log.action === 'unmatched-pin' && (
                          <Badge className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px]">Unmatched PIN</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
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
