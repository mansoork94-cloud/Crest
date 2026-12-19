'use client';

import React, { useState, useEffect } from 'react';
import type { UserProfile } from '@/lib/types';
import {
  DEFAULT_USER_NOTIFICATION_PREFS,
  getUserNotificationPreferences,
  mergeUserNotificationPreferencesIntoDashboardSettings,
  type UserNotificationPreferences,
} from '@/lib/user-notification-prefs';
import { apiUpdateDoc } from '@/lib/api-mutations';
import { useToast } from '@/hooks/use-toast';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { BellRing, BellOff, Save, Loader2, ShieldAlert, Briefcase, Clock, Megaphone, UserCheck, UserPlus, Award } from 'lucide-react';
import { cn } from '@/lib/utils';

interface UserNotificationSwitchesProps {
  prefs: UserNotificationPreferences;
  onChange: (next: UserNotificationPreferences) => void;
  userRole?: string;
}

const CATEGORY_ITEMS: Array<{
  key: keyof Omit<UserNotificationPreferences, 'enabled'>;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'assignedWork',
    label: 'Assigned Work & Schedule',
    description: 'Projects, troubleshooting, inspections, site visits, general tasks & daily schedule.',
    icon: Briefcase,
  },
  {
    key: 'attendanceAndOt',
    label: 'Attendance, Leave, OT & Missed Check-Out',
    description: 'Check-in/out reminders, leave & OT approvals, and post-duty missed check-out alerts.',
    icon: Clock,
  },
  {
    key: 'moduleUpdates',
    label: 'Team & Module Activity Alerts',
    description: 'Staff creating, updating, or completing jobs/reports (for Admin/Manager oversight).',
    icon: UserCheck,
  },
  {
    key: 'loginAlerts',
    label: 'User Login Alerts',
    description: 'Real-time alerts when staff sign in on PC or mobile devices (Admin/Manager).',
    icon: ShieldAlert,
  },
  {
    key: 'newUserSignups',
    label: 'New User Sign-Up Alerts',
    description: 'Instant alerts when a new user registers and is pending account approval (Admin/Manager by default).',
    icon: UserPlus,
  },
  {
    key: 'announcements',
    label: 'Announcements',
    description: 'Company broadcasts and targeted staff announcements.',
    icon: Megaphone,
  },
  {
    key: 'announcementsAndPoints',
    label: 'Points & Asset Verification',
    description: 'Monthly asset verification reminders and points achieved.',
    icon: Award,
  },
];

export function UserNotificationSwitches({ prefs, onChange }: UserNotificationSwitchesProps) {
  return (
    <div className="space-y-3">
      {/* Master Switch */}
      <div
        className={cn(
          'flex items-center justify-between p-3.5 rounded-xl border transition-colors',
          prefs.enabled ? 'bg-emerald-50/60 border-emerald-200' : 'bg-rose-50/50 border-rose-200'
        )}
      >
        <div className="flex items-center gap-3 pr-3">
          <div
            className={cn(
              'p-2 rounded-xl shrink-0',
              prefs.enabled ? 'bg-emerald-100 text-[#2e5b3e]' : 'bg-rose-100 text-rose-600'
            )}
          >
            {prefs.enabled ? <BellRing className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
          </div>
          <div>
            <Label className="text-xs font-bold text-gray-900">
              Enable Push &amp; App Notifications
            </Label>
            <p className="text-[11px] text-gray-500">
              {prefs.enabled
                ? 'Notifications are active for this user according to the toggles below.'
                : 'All FCM push and alert notifications are muted for this user.'}
            </p>
          </div>
        </div>
        <Switch
          checked={prefs.enabled}
          onCheckedChange={(v) => onChange({ ...prefs, enabled: v })}
        />
      </div>

      {/* Category Toggles */}
      <div className={cn('grid grid-cols-1 gap-2 transition-opacity', !prefs.enabled && 'opacity-50 pointer-events-none')}>
        {CATEGORY_ITEMS.map((item) => {
          const Icon = item.icon;
          const checked = prefs[item.key];
          return (
            <div
              key={item.key}
              className="flex items-center justify-between p-3 rounded-xl border border-gray-100 bg-white hover:bg-[#fafcfb]"
            >
              <div className="flex items-start gap-2.5 pr-3">
                <Icon className="h-4 w-4 text-[#52ab76] mt-0.5 shrink-0" />
                <div>
                  <Label className="text-xs font-semibold text-gray-800">{item.label}</Label>
                  <p className="text-[11px] text-gray-500 leading-snug">{item.description}</p>
                </div>
              </div>
              <Switch
                checked={checked}
                onCheckedChange={(v) => onChange({ ...prefs, [item.key]: v })}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface UserNotificationDialogProps {
  user: UserProfile | null;
  onClose: () => void;
}

export function UserNotificationDialog({ user, onClose }: UserNotificationDialogProps) {
  const { toast } = useToast();
  const [prefs, setPrefs] = useState<UserNotificationPreferences>(DEFAULT_USER_NOTIFICATION_PREFS);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setPrefs(getUserNotificationPreferences((user as any).dashboardSettings, user.role));
    }
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    const uid = (user as any).id || user.uid;
    setIsSaving(true);
    try {
      const nextDashboardSettings = mergeUserNotificationPreferencesIntoDashboardSettings(
        (user as any).dashboardSettings,
        prefs,
        user.role
      );
      await apiUpdateDoc(`users/${uid}`, {
        dashboardSettings: nextDashboardSettings,
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: 'Notification Settings Saved',
        description: `Updated notification controls for ${user.displayName || user.email}.`,
      });
      onClose();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err?.message || 'Could not update user notification settings.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(user)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-lg rounded-2xl p-0 overflow-hidden border-0 shadow-2xl bg-white [&>button]:text-white [&>button]:bg-white/15 [&>button]:hover:bg-white/25 [&>button]:rounded-full [&>button]:h-7 [&>button]:w-7 [&>button]:top-3 [&>button]:right-4 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100">
        <DialogHeader className="mx-0 mt-0 mb-0 bg-gradient-to-r from-[#1c4b2f] via-[#27603e] to-[#3f8a5b] text-white px-5 py-3 text-left">
          <div className="flex items-center gap-2.5 pr-9">
            <div className="p-1.5 rounded-lg bg-white/15 text-white shrink-0">
              <BellRing className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-sm font-bold text-white truncate">
                Notification Controls — {user?.displayName || user?.email}
              </DialogTitle>
              <DialogDescription className="text-[11px] text-emerald-100/90">
                Control which FCM push and system alerts this user receives.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-4 space-y-4 bg-white">
          <UserNotificationSwitches prefs={prefs} onChange={setPrefs} userRole={user?.role} />

          <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-gray-100">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="h-8 text-xs font-semibold rounded-lg"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="h-8 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white"
            >
              {isSaving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
              Save Controls
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
