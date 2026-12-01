'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Database,
  Loader2,
  Send,
  Smartphone,
  Trash2,
  Upload,
  AlertCircle,
} from 'lucide-react';

interface PushStatusData {
  configured: boolean;
  source: 'database' | 'env' | 'file' | 'none';
  projectId: string | null;
  clientEmail: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  registeredDevicesCount: number;
  registeredUsers: Array<{
    uid: string;
    displayName: string;
    email: string;
    role: string;
    tokenCount: number;
  }>;
}

export default function PushSettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();

  const [status, setStatus] = useState<PushStatusData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [jsonInput, setJsonInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testUserId, setTestUserId] = useState('');

  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    if (!isAuthLoading && profile && !isAdmin) {
      router.push('/dashboard');
    }
  }, [isAuthLoading, profile, isAdmin, router]);

  const loadStatus = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/settings/push');
      const json = await res.json().catch(() => null);
      if (res.ok && json) {
        setStatus(json);
        if (json.registeredUsers?.length > 0 && !testUserId) {
          setTestUserId(json.registeredUsers[0].uid);
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, [testUserId]);

  useEffect(() => {
    if (isAdmin) loadStatus();
  }, [isAdmin, loadStatus]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setJsonInput(reader.result);
        toast({ title: 'File Loaded', description: `Loaded ${file.name}. Click Save to Database to activate.` });
      }
    };
    reader.readAsText(file);
  };

  const handleSave = async () => {
    if (!jsonInput.trim()) {
      toast({ variant: 'destructive', title: 'Empty JSON', description: 'Upload or paste your Firebase service account JSON first.' });
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch('/api/settings/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save', serviceAccountJson: jsonInput }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not save credentials.');
      setJsonInput('');
      toast({
        title: 'Firebase Credentials Saved to MySQL',
        description: `Push notifications are now active for project ${json.projectId || ''}.`,
      });
      await loadStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleClear = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/settings/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear' }),
      });
      if (!res.ok) throw new Error('Failed to remove credentials');
      toast({ title: 'Removed', description: 'Stored database Firebase credentials cleared.' });
      await loadStatus();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!testUserId) {
      toast({ variant: 'destructive', title: 'Select User', description: 'Choose a user with a registered device token.' });
      return;
    }
    setIsTesting(true);
    try {
      const res = await fetch('/api/settings/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test', userId: testUserId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Test push failed.');
      toast({ title: 'Test Push Sent', description: json.message || 'Check the mobile device!' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Test Failed', description: err?.message });
    } finally {
      setIsTesting(false);
    }
  };

  if (isAuthLoading || isLoading || !isAdmin) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto p-4 sm:p-6">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-4xl mx-auto p-3 sm:p-5">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#1c3d28] via-[#265035] to-[#2e6342] text-white p-5 rounded-2xl shadow-sm">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-emerald-100 hover:text-white hover:bg-white/10 -ml-2 mb-1"
        >
          <Link href="/settings">
            <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Settings
          </Link>
        </Button>
        <div className="flex items-center gap-2.5 flex-wrap">
          <BellRing className="h-6 w-6 text-amber-300" />
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Push Notifications (Firebase FCM)
          </h1>
          <Badge
            className={
              status?.configured
                ? 'bg-emerald-400 text-slate-950 font-bold'
                : 'bg-rose-400 text-slate-950 font-bold'
            }
          >
            {status?.configured ? `Active (${status.source.toUpperCase()})` : 'Not Configured'}
          </Badge>
        </div>
        <p className="text-xs sm:text-sm text-emerald-100/90 mt-1">
          Store your Firebase Admin service account directly in MySQL so cloud deployments (Hostinger) and local servers send push notifications automatically.
        </p>
      </div>

      {/* Status KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="rounded-xl border border-gray-100 bg-white">
          <CardContent className="p-4">
            <p className="text-[11px] font-bold uppercase text-gray-400">Credential Source</p>
            <div className="flex items-center gap-1.5 mt-1">
              {status?.configured ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-500" />
              )}
              <span className="text-sm font-bold text-gray-900 capitalize">
                {status?.source === 'database'
                  ? 'MySQL Database'
                  : status?.source === 'env'
                  ? 'Environment Vars'
                  : status?.source === 'file'
                  ? 'Local JSON File'
                  : 'Not Configured'}
              </span>
            </div>
            {status?.projectId && (
              <p className="text-[11px] text-gray-500 mt-1 truncate">Project: {status.projectId}</p>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 bg-white">
          <CardContent className="p-4">
            <p className="text-[11px] font-bold uppercase text-gray-400">Service Account</p>
            <p className="text-xs font-semibold text-gray-800 mt-1.5 truncate">
              {status?.clientEmail || 'Not configured'}
            </p>
            {status?.updatedBy && (
              <p className="text-[10px] text-gray-400 mt-1">Saved by {status.updatedBy}</p>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 bg-white">
          <CardContent className="p-4">
            <p className="text-[11px] font-bold uppercase text-gray-400">Registered Devices</p>
            <div className="flex items-center gap-1.5 mt-1">
              <Smartphone className="h-4 w-4 text-[#2e5b3e]" />
              <span className="text-xl font-black text-gray-900">
                {status?.registeredDevicesCount ?? 0}
              </span>
            </div>
            <p className="text-[10px] text-gray-500 mt-0.5">
              {status?.registeredUsers?.length ?? 0} active staff with FCM tokens
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Upload / Save Service Account Card */}
      <Card className="rounded-xl border border-gray-100 bg-white shadow-xs">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Database className="h-4 w-4 text-[#2e5b3e]" />
            Firebase Admin Service Account (Stored in MySQL)
          </CardTitle>
          <CardDescription className="text-xs">
            Upload your <code>firebase-adminsdk-*.json</code> file from Firebase Console → Project Settings → Service Accounts. The private key is never sent back to the browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-[#2e5b3e] text-xs font-bold cursor-pointer hover:bg-emerald-100 transition-colors">
              <Upload className="h-3.5 w-3.5" />
              Upload Service Account .json File
              <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
            </label>
            {status?.source === 'database' && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleClear}
                disabled={isSaving}
                className="text-xs text-rose-700 border-rose-200 hover:bg-rose-50 rounded-xl"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" /> Clear Stored Credentials
              </Button>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Or Paste Service Account JSON</Label>
            <Textarea
              rows={6}
              placeholder='{"type": "service_account", "project_id": "...", "private_key": "...", "client_email": "..."}'
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              className="font-mono text-xs"
            />
          </div>

          <div className="flex justify-end">
            <Button
              onClick={handleSave}
              disabled={isSaving || !jsonInput.trim()}
              className="bg-[#2e5b3e] hover:bg-[#244931] rounded-xl text-xs font-bold"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
              Save Credentials to MySQL
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Send Test Push Card */}
      <Card className="rounded-xl border border-gray-100 bg-white shadow-xs">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Send className="h-4 w-4 text-amber-600" />
            Test Live Push Notification
          </CardTitle>
          <CardDescription className="text-xs">
            Verify end-to-end delivery from this server to a registered mobile device.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5">
          {!status?.registeredUsers || status.registeredUsers.length === 0 ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3.5">
              No mobile devices have registered an FCM token yet. Sign out and sign back in on the Android app connected to this server to register your phone.
            </p>
          ) : (
            <div className="flex flex-col sm:flex-row gap-3">
              <Select value={testUserId} onValueChange={setTestUserId}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Select a registered user" />
                </SelectTrigger>
                <SelectContent>
                  {status.registeredUsers.map((u) => (
                    <SelectItem key={u.uid} value={u.uid}>
                      {u.displayName} ({u.role}) — {u.tokenCount} device{u.tokenCount > 1 ? 's' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                onClick={handleSendTest}
                disabled={isTesting || !status.configured}
                className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl"
              >
                {isTesting ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <BellRing className="h-4 w-4 mr-1.5" />
                )}
                Send Test Push
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
