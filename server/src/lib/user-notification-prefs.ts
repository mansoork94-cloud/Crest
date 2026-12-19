export interface UserNotificationPreferences {
  enabled: boolean;
  loginAlerts: boolean;
  newUserSignups: boolean;
  moduleUpdates: boolean;
  assignedWork: boolean;
  attendanceAndOt: boolean;
  announcements: boolean;
  announcementsAndPoints: boolean;
}

export type NotificationCategory = keyof Omit<UserNotificationPreferences, 'enabled'>;

export const DEFAULT_USER_NOTIFICATION_PREFS: UserNotificationPreferences = {
  enabled: true,
  loginAlerts: true,
  newUserSignups: true,
  moduleUpdates: true,
  assignedWork: true,
  attendanceAndOt: true,
  announcements: true,
  announcementsAndPoints: true,
};

export function parseDashboardSettingsObject(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return { ...raw };
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

export function isAdminOrManagerNotificationRole(role?: string | null): boolean {
  const r = String(role || '').trim().toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'manager';
}

export function getDefaultNotificationPreferencesForRole(
  role?: string | null
): UserNotificationPreferences {
  const isPriv = isAdminOrManagerNotificationRole(role);
  return {
    enabled: true,
    loginAlerts: isPriv,
    newUserSignups: isPriv,
    moduleUpdates: isPriv,
    assignedWork: true,
    attendanceAndOt: true,
    announcements: true,
    announcementsAndPoints: true,
  };
}

export function getUserNotificationPreferences(
  dashboardSettingsRaw: any,
  role?: string | null
): UserNotificationPreferences {
  const defaults = getDefaultNotificationPreferencesForRole(role);
  const obj = parseDashboardSettingsObject(dashboardSettingsRaw);
  const rawPrefs = obj.notifications && typeof obj.notifications === 'object' ? obj.notifications : {};
  const boolOrDefault = (v: any, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  return {
    enabled: boolOrDefault(rawPrefs.enabled, defaults.enabled),
    loginAlerts: boolOrDefault(rawPrefs.loginAlerts, defaults.loginAlerts),
    newUserSignups: boolOrDefault(rawPrefs.newUserSignups, defaults.newUserSignups),
    moduleUpdates: boolOrDefault(rawPrefs.moduleUpdates, defaults.moduleUpdates),
    assignedWork: boolOrDefault(rawPrefs.assignedWork, defaults.assignedWork),
    attendanceAndOt: boolOrDefault(rawPrefs.attendanceAndOt, defaults.attendanceAndOt),
    announcements: boolOrDefault(
      rawPrefs.announcements,
      boolOrDefault(rawPrefs.announcementsAndPoints, defaults.announcements)
    ),
    announcementsAndPoints: boolOrDefault(
      rawPrefs.announcementsAndPoints,
      defaults.announcementsAndPoints
    ),
  };
}

export function mergeUserNotificationPreferencesIntoDashboardSettings(
  dashboardSettingsRaw: any,
  prefs: Partial<UserNotificationPreferences>,
  role?: string | null
): string {
  const existing = parseDashboardSettingsObject(dashboardSettingsRaw);
  const current = getUserNotificationPreferences(existing, role);
  const next: UserNotificationPreferences = {
    enabled: typeof prefs.enabled === 'boolean' ? prefs.enabled : current.enabled,
    loginAlerts: typeof prefs.loginAlerts === 'boolean' ? prefs.loginAlerts : current.loginAlerts,
    newUserSignups:
      typeof prefs.newUserSignups === 'boolean' ? prefs.newUserSignups : current.newUserSignups,
    moduleUpdates: typeof prefs.moduleUpdates === 'boolean' ? prefs.moduleUpdates : current.moduleUpdates,
    assignedWork: typeof prefs.assignedWork === 'boolean' ? prefs.assignedWork : current.assignedWork,
    attendanceAndOt:
      typeof prefs.attendanceAndOt === 'boolean' ? prefs.attendanceAndOt : current.attendanceAndOt,
    announcements:
      typeof prefs.announcements === 'boolean' ? prefs.announcements : current.announcements,
    announcementsAndPoints:
      typeof prefs.announcementsAndPoints === 'boolean'
        ? prefs.announcementsAndPoints
        : current.announcementsAndPoints,
  };
  return JSON.stringify({
    ...existing,
    notifications: next,
  });
}

export function inferNotificationCategory(
  title?: string | null,
  url?: string | null
): NotificationCategory {
  const t = String(title || '').toLowerCase();
  const u = String(url || '').toLowerCase();

  if (t.startsWith('user login:')) {
    return 'loginAlerts';
  }
  if (t.includes('sign-up') || t.includes('signup')) {
    return 'newUserSignups';
  }
  if (
    u.includes('/attendance') ||
    u.includes('/staff-requests') ||
    u.includes('/hr-leave') ||
    t.includes('check-in') ||
    t.includes('check-out') ||
    t.includes('overtime') ||
    t.includes('leave') ||
    t.includes('attendance') ||
    t.includes('off-day') ||
    t.includes('swap')
  ) {
    return 'attendanceAndOt';
  }
  if (
    t.includes('updated by ') ||
    t.includes('added by ') ||
    t.includes('completed by ') ||
    t.includes('resolved by ') ||
    /^new .+ by /.test(t)
  ) {
    return 'moduleUpdates';
  }
  if (
    t.includes('announcement') ||
    u.includes('/announcements')
  ) {
    return 'announcements';
  }
  if (
    t.includes('points achieved') ||
    t.includes('asset verification') ||
    u.includes('/tools-and-assets') ||
    u.includes('/profile')
  ) {
    return 'announcementsAndPoints';
  }
  return 'assignedWork';
}

export function shouldSendNotificationToUser(
  dashboardSettingsRaw: any,
  title?: string | null,
  url?: string | null,
  explicitCategory?: NotificationCategory,
  role?: string | null
): boolean {
  const prefs = getUserNotificationPreferences(dashboardSettingsRaw, role);
  if (!prefs.enabled) return false;
  const cat = explicitCategory || inferNotificationCategory(title, url);
  return prefs[cat] !== false;
}
