'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRealtimeSubscription } from '@/lib/realtime-client';
import { format } from 'date-fns';
import {
  AlertTriangle,
  Bell,
  Loader2,
  Megaphone,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  priority: 'normal' | 'important' | 'urgent';
  targetRoles: string[];
  createdByUid: string;
  createdByName: string;
  createdByRole: string;
  notifiedCount: number;
  createdAt: string;
}

const ROLE_OPTIONS = [
  { value: 'all', label: 'All Staff' },
  { value: 'project staff', label: 'Project Staff' },
  { value: 'sales', label: 'Sales' },
  { value: 'office-staff', label: 'Office Staff' },
  { value: 'supervisor', label: 'Supervisor' },
  { value: 'storekeeper', label: 'Storekeeper' },
  { value: 'manager', label: 'Manager' },
  { value: 'admin', label: 'Admin' },
  { value: 'client', label: 'Client' },
];

function roleLabel(role: string): string {
  const found = ROLE_OPTIONS.find((r) => r.value === role.toLowerCase());
  if (found) return found.label;
  return role
    .split(/[-_\s]+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function formatDateTime(iso: string): string {
  try {
    return format(new Date(iso), 'dd MMM yyyy, hh:mm a');
  } catch {
    return iso;
  }
}

export default function AnnouncementsPage() {
  const { profile } = useAuth();
  const { toast } = useToast();

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [canPublish, setCanPublish] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'urgent' | 'important' | 'normal'>('all');

  // Composer dialog state
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<'normal' | 'important' | 'urgent'>('normal');
  const [selectedRoles, setSelectedRoles] = useState<string[]>(['all']);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadAnnouncements = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await fetch('/api/announcements', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setAnnouncements(Array.isArray(json.announcements) ? json.announcements : []);
        setCanPublish(Boolean(json.canPublish));
      }
    } catch {
      // ignore
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (profile) {
      loadAnnouncements();
    }
  }, [profile, loadAnnouncements]);

  useRealtimeSubscription(['announcements'], () => {
    if (profile) loadAnnouncements(true);
  });

  const toggleRole = (roleVal: string) => {
    if (roleVal === 'all') {
      setSelectedRoles(['all']);
      return;
    }
    setSelectedRoles((prev) => {
      const withoutAll = prev.filter((r) => r !== 'all');
      const exists = withoutAll.includes(roleVal);
      const next = exists ? withoutAll.filter((r) => r !== roleVal) : [...withoutAll, roleVal];
      return next.length === 0 ? ['all'] : next;
    });
  };

  const handlePublish = async () => {
    if (title.trim().length < 2 || message.trim().length < 3) {
      toast({
        variant: 'destructive',
        title: 'Missing Information',
        description: 'Please enter both a title and announcement message.',
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          message: message.trim(),
          priority,
          targetRoles: selectedRoles,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to publish announcement.');
      }
      toast({
        title: 'Announcement Published',
        description: `Sent as in-app & push notification to ${json.notifiedCount ?? 0} user(s).`,
      });
      setTitle('');
      setMessage('');
      setPriority('normal');
      setSelectedRoles(['all']);
      setShowCreate(false);
      await loadAnnouncements();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Publish Failed',
        description: err?.message || 'Could not publish announcement.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/announcements?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to delete announcement.');
      }
      toast({ title: 'Announcement Deleted' });
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: err?.message || 'Could not delete announcement.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((a) => {
      if (priorityFilter !== 'all' && a.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.message.toLowerCase().includes(q) ||
        a.createdByName.toLowerCase().includes(q) ||
        a.targetRoles.some((r) => roleLabel(r).toLowerCase().includes(q))
      );
    });
  }, [announcements, search, priorityFilter]);

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Header */}
      <PageHeroBanner
        title="Announcements"
        subtitle="Company broadcasts & role-targeted updates with instant mobile push notifications."
        badge={`${announcements.length} Broadcasts`}
        icon={<Megaphone className="h-5 w-5" />}
        actions={
          canPublish ? (
            <Button
              onClick={() => setShowCreate(true)}
              className="rounded-xl bg-white text-[#1d442d] hover:bg-emerald-50 font-bold h-9 px-4 shadow-xs text-xs"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              New Announcement
            </Button>
          ) : undefined
        }
      />

      {/* Filter bar */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search announcements, roles, or sender..."
              className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
            />
          </div>
          <div className="inline-flex items-center gap-1 bg-gray-100/70 p-1 rounded-xl border border-gray-200/50 flex-wrap">
            {(['all', 'urgent', 'important', 'normal'] as const).map((p) => (
              <Button
                key={p}
                size="sm"
                variant="ghost"
                onClick={() => setPriorityFilter(p)}
                className={cn(
                  'rounded-lg h-7.5 px-3 text-xs font-bold capitalize transition-all',
                  priorityFilter === p
                    ? 'bg-white text-[#2e5b3e] shadow-2xs hover:bg-white'
                    : 'text-gray-600 hover:text-gray-900'
                )}
              >
                {p}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Announcements List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-gray-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm font-medium">Loading announcements...</span>
        </div>
      ) : filtered.length === 0 ? (
        <Card className="rounded-xl border-dashed border-2 border-gray-200 bg-white shadow-sm overflow-hidden">
          <CardContent className="py-16 text-center space-y-2">
            <Megaphone className="h-10 w-10 text-gray-300 mx-auto" />
            <p className="text-base font-bold text-gray-700">No announcements yet</p>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              {canPublish
                ? 'Click "New Announcement" to broadcast a message to all staff or specific roles.'
                : 'Announcements targeted to your role will appear here.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const isUrgent = item.priority === 'urgent';
            const isImportant = item.priority === 'important';
            return (
              <Card
                key={item.id}
                className={cn(
                  'rounded-xl border shadow-sm overflow-hidden transition-shadow hover:shadow-md bg-white',
                  isUrgent
                    ? 'border-rose-200'
                    : isImportant
                      ? 'border-amber-200'
                      : 'border-gray-100'
                )}
              >
                <CardHeader className={cn(
                  'border-b py-3.5 px-4 sm:px-5',
                  isUrgent
                    ? 'bg-rose-50/50 border-rose-100'
                    : isImportant
                      ? 'bg-amber-50/50 border-amber-100'
                      : 'bg-[#fafcfb] border-gray-100'
                )}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          className={cn(
                            'text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 border',
                            isUrgent
                              ? 'bg-rose-100 text-rose-800 border-rose-200 hover:bg-rose-100'
                              : isImportant
                                ? 'bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-50'
                          )}
                        >
                          {isUrgent ? '🚨 Urgent' : isImportant ? '📌 Important' : '📢 Announcement'}
                        </Badge>
                        {item.targetRoles.map((role) => (
                          <Badge
                            key={role}
                            variant="secondary"
                            className="text-[10px] font-semibold bg-slate-100 text-slate-700"
                          >
                            <Users className="h-3 w-3 mr-1" />
                            {roleLabel(role)}
                          </Badge>
                        ))}
                      </div>
                      <CardTitle className="text-lg font-extrabold text-gray-900">
                        {item.title}
                      </CardTitle>
                    </div>

                    {canPublish && (
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={deletingId === item.id}
                        onClick={() => handleDelete(item.id)}
                        className="text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl h-8 w-8 shrink-0"
                        title="Delete announcement"
                      >
                        {deletingId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="p-4 sm:p-5 space-y-3">
                  <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                    {item.message}
                  </p>
                  <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-700">{item.createdByName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-bold uppercase">
                        {roleLabel(item.createdByRole)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <Bell className="h-3.5 w-3.5" />
                        Notified {item.notifiedCount}
                      </span>
                      <span>{formatDateTime(item.createdAt)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* New Announcement Modal */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-extrabold">
              <Megaphone className="h-5 w-5 text-[#2e5b3e]" />
              Publish New Announcement
            </DialogTitle>
            <DialogDescription>
              Choose target roles and broadcast an instant in-app & push notification.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="ann-title" className="text-xs font-bold uppercase text-gray-600">
                Title
              </Label>
              <Input
                id="ann-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Monthly Safety Briefing Tomorrow at 9 AM"
                className="rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ann-msg" className="text-xs font-bold uppercase text-gray-600">
                Message
              </Label>
              <Textarea
                id="ann-msg"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write the full announcement details..."
                rows={4}
                className="rounded-xl resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-gray-600">Priority</Label>
              <div className="flex gap-2">
                {(['normal', 'important', 'urgent'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={cn(
                      'flex-1 py-2 px-3 rounded-xl border text-xs font-bold capitalize transition-all',
                      priority === p
                        ? p === 'urgent'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : p === 'important'
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-[#2e5b3e] text-white border-[#2e5b3e]'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                    )}
                  >
                    {p === 'urgent' ? '🚨 Urgent' : p === 'important' ? '📌 Important' : '📢 Normal'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase text-gray-600">
                Target Roles (Who receives this notification)
              </Label>
              <div className="flex flex-wrap gap-2">
                {ROLE_OPTIONS.map((opt) => {
                  const active = selectedRoles.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleRole(opt.value)}
                      className={cn(
                        'px-3 py-1.5 rounded-full text-xs font-bold border transition-all',
                        active
                          ? 'bg-[#2e5b3e] text-white border-[#2e5b3e] shadow-xs'
                          : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-300 hover:bg-emerald-50/40'
                      )}
                    >
                      {active ? '✓ ' : ''}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-gray-500 flex items-center gap-1 pt-1">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                In-app and mobile push notifications will be sent to all active users matching the selected role(s).
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setShowCreate(false)}
              disabled={isSubmitting}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              onClick={handlePublish}
              disabled={isSubmitting}
              className="rounded-xl bg-[#2e5b3e] hover:bg-[#244931] font-bold"
            >
              {isSubmitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Publish & Notify
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
