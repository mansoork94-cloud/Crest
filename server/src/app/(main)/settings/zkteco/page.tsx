'use client';

import { useEffect, useState, useCallback } from 'react';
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
} from 'lucide-react';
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

export default function ZktecoSettingsPage() {
  const { toast } = useToast();
  const [devices, setDevices] = useState<ZktecoDeviceInfo[]>([]);
  const [logs, setLogs] = useState<ZktecoPunchLog[]>([]);
  const [staffWithId, setStaffWithId] = useState(0);
  const [totalActiveStaff, setTotalActiveStaff] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [testPin, setTestPin] = useState('');
  const [testStatus, setTestStatus] = useState('0');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [originHost, setOriginHost] = useState('');
  const [originPort, setOriginPort] = useState('443');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOriginHost(window.location.hostname);
      setOriginPort(window.location.port || (window.location.protocol === 'https:' ? '443' : '80'));
    }
  }, []);

  const loadStatus = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/zkteco/status');
      if (!res.ok) throw new Error('Failed to load ZKTeco status');
      const data = await res.json();
      setDevices(data.devices || []);
      setLogs(data.logs || []);
      setStaffWithId(data.staffWithId || 0);
      setTotalActiveStaff(data.totalActiveStaff || 0);
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Unable to fetch ADMS status.' });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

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
              onClick={loadStatus}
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
    </div>
  );
}
