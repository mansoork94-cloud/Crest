import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  AdminMobileSummary,
  AmcItem,
  AppNotificationItem,
  AttendanceRecord,
  AttendanceRequestItem,
  CompanyProfileInfo,
  DailyScheduleSummary,
  DailyTaskLogEntry,
  GeneralTaskItem,
  GroupWorkLogItem,
  InspectionItemData,
  InspectionUpdatePayload,
  LeaveBalanceSummary,
  PpmVisitItem,
  ProjectItem,
  ProjectTaskItem,
  ProjectWorkScope,
  SiteVisitItem,
  SiteDetailItem,
  StaffUser,
  ToolItem,
  ToolTransferLog,
  TroubleshootingItem,
  UserPointsSummary,
  UserProfileDetails,
  UserSession,
  SavedAccount,
} from '../types';

const STORAGE_KEYS = {
  BASE_URL: 'crest_ios_base_url',
  COOKIE: 'crest_ios_session_cookie',
  USER: 'crest_ios_user_session',
  SAVED_ACCOUNTS: 'crest_ios_saved_accounts',
};

export const DEFAULT_SERVER_URL = 'https://crestapi.infratechme.com';

function safeArray(raw: any): any[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function cleanStr(v: any): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s && s !== 'null' && s !== 'undefined' ? s : null;
}

export class CrestApiClient {
  baseUrl: string = DEFAULT_SERVER_URL;
  private sessionCookie: string | null = null;

  async init(): Promise<{ baseUrl: string; savedUser: UserSession | null }> {
    const [storedUrl, storedCookie, storedUserJson] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.BASE_URL),
      AsyncStorage.getItem(STORAGE_KEYS.COOKIE),
      AsyncStorage.getItem(STORAGE_KEYS.USER),
    ]);
    if (storedUrl) this.baseUrl = storedUrl.replace(/\/+$/, '');
    this.sessionCookie = storedCookie;
    let savedUser: UserSession | null = null;
    if (storedUserJson) {
      try {
        savedUser = JSON.parse(storedUserJson);
      } catch {
        savedUser = null;
      }
    }
    return { baseUrl: this.baseUrl, savedUser };
  }

  async setBaseUrl(url: string) {
    this.baseUrl = url.trim().replace(/\/+$/, '') || DEFAULT_SERVER_URL;
    await AsyncStorage.setItem(STORAGE_KEYS.BASE_URL, this.baseUrl);
  }

  async getSavedAccounts(): Promise<SavedAccount[]> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEYS.SAVED_ACCOUNTS);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter((a: any) => a?.uid && a?.sessionCookie) : [];
    } catch {
      return [];
    }
  }

  private async persistSavedAccounts(accounts: SavedAccount[]) {
    await AsyncStorage.setItem(STORAGE_KEYS.SAVED_ACCOUNTS, JSON.stringify(accounts));
  }

  async upsertSavedAccount(session: UserSession) {
    if (!this.sessionCookie) return;
    const current = await this.getSavedAccounts();
    const entry: SavedAccount = {
      uid: session.uid,
      email: session.email,
      displayName: session.displayName,
      role: session.role,
      photoURL: session.photoURL,
      serverUrl: this.baseUrl,
      sessionCookie: this.sessionCookie,
    };
    const idx = current.findIndex((a) => a.uid === session.uid);
    if (idx >= 0) current[idx] = entry;
    else current.unshift(entry);
    await this.persistSavedAccounts(current);
  }

  async removeSavedAccount(uid: string): Promise<SavedAccount[]> {
    const next = (await this.getSavedAccounts()).filter((a) => a.uid !== uid);
    await this.persistSavedAccounts(next);
    return next;
  }

  async switchAccount(account: SavedAccount): Promise<UserSession> {
    const prevUrl = this.baseUrl;
    const prevCookie = this.sessionCookie;

    this.baseUrl = account.serverUrl || DEFAULT_SERVER_URL;
    this.sessionCookie = account.sessionCookie;
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.BASE_URL, this.baseUrl),
      AsyncStorage.setItem(STORAGE_KEYS.COOKIE, this.sessionCookie),
    ]);

    const liveUser = await this.checkSession();
    if (!liveUser) {
      this.baseUrl = prevUrl;
      this.sessionCookie = prevCookie;
      await AsyncStorage.setItem(STORAGE_KEYS.BASE_URL, prevUrl);
      if (prevCookie) await AsyncStorage.setItem(STORAGE_KEYS.COOKIE, prevCookie);
      throw new Error(`Session expired for ${account.email}. Please sign in again.`);
    }
    await this.upsertSavedAccount(liveUser);
    return liveUser;
  }

  private async request(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: any,
    timeoutMs: number = 12000,
    overrideBaseUrl?: string,
    overrideCookie?: string
  ): Promise<{ ok: boolean; status: number; json: any }> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const effectiveCookie = overrideCookie !== undefined ? overrideCookie : this.sessionCookie;
    if (effectiveCookie) {
      headers['Cookie'] = effectiveCookie;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const targetBase = (overrideBaseUrl || this.baseUrl).replace(/\/+$/, '');

    try {
      const res = await fetch(`${targetBase}${path}`, {
        method,
        headers,
        credentials: effectiveCookie ? 'omit' : 'include',
        signal: controller.signal,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      if (!overrideCookie) {
        const setCookie = res.headers.get('set-cookie');
        if (setCookie && setCookie.includes('crest_session=')) {
          const match = setCookie.match(/crest_session=[^;]+/);
          if (match) {
            this.sessionCookie = match[0];
            await AsyncStorage.setItem(STORAGE_KEYS.COOKIE, this.sessionCookie);
          }
        }
      }

      const json = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, json };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error('Request timed out. Please check your internet connection and try again.');
      }
      if (String(err?.message || '').toLowerCase().includes('network request failed')) {
        throw new Error('Unable to reach the server. Check your internet connection or Server URL.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async login(email: string, password: string): Promise<UserSession> {
    const isIos = Platform.OS === 'ios';
    const deviceModel = Platform.OS === 'ios' ? (Platform.isPad ? 'iPad' : 'iPhone') : 'Android Device';
    const res = await this.request(
      'POST',
      '/api/auth/login',
      {
        email: email.trim().toLowerCase(),
        password,
        deviceInfo: {
          platform: isIos ? 'iOS' : 'Android',
          deviceModel,
          osVersion: `${isIos ? 'iOS' : 'Android'} ${Platform.Version}`,
          appVersion: '4.7',
        },
      },
      15000,
      undefined,
      ''
    );
    if (!res.ok || !res.json?.user) {
      throw new Error(res.json?.error || `Login failed (${res.status})`);
    }
    if (typeof res.json?.sessionToken === 'string' && res.json.sessionToken.trim()) {
      this.sessionCookie = `crest_session=${res.json.sessionToken.trim()}`;
      await AsyncStorage.setItem(STORAGE_KEYS.COOKIE, this.sessionCookie);
    }
    const u = res.json.user;
    const session: UserSession = {
      uid: u.uid || u.id,
      email: u.email,
      displayName: u.displayName || u.email,
      role: u.role || 'project staff',
      status: u.status || 'active',
      photoURL: cleanStr(u.photoURL),
    };
    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(session));
    await this.upsertSavedAccount(session);
    return session;
  }

  async checkSessionDetailed(): Promise<{ user: UserSession | null; unauthorized: boolean }> {
    try {
      const res = await this.request('GET', '/api/auth/me', undefined, 10000);
      if (res.ok && res.json?.user) {
        const u = res.json.user;
        const session: UserSession = {
          uid: u.uid || u.id,
          email: u.email,
          displayName: u.displayName || u.email,
          role: u.role || 'project staff',
          status: u.status || 'active',
          photoURL: cleanStr(u.photoURL),
        };
        await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(session));
        await this.upsertSavedAccount(session);
        return { user: session, unauthorized: false };
      }
      return { user: null, unauthorized: res.status === 401 || res.status === 403 };
    } catch {
      return { user: null, unauthorized: false };
    }
  }

  async checkSession(): Promise<UserSession | null> {
    const res = await this.checkSessionDetailed();
    return res.user;
  }

  async signup(payload: {
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    password: string;
  }): Promise<string> {
    const res = await this.request('POST', '/api/auth/signup', {
      firstName: payload.firstName.trim(),
      lastName: payload.lastName.trim(),
      email: payload.email.trim().toLowerCase(),
      phoneNumber: payload.phoneNumber.trim(),
      password: payload.password,
    });
    if (!res.ok) {
      throw new Error(res.json?.error || 'Sign up failed');
    }
    return (
      res.json?.message ||
      'Account created successfully! Your account is pending administrator approval.'
    );
  }

  async logout(currentUid?: string): Promise<void> {
    await this.request('POST', '/api/auth/logout').catch(() => {});
    if (currentUid) {
      await this.removeSavedAccount(currentUid);
    }
    this.sessionCookie = null;
    await Promise.all([
      AsyncStorage.removeItem(STORAGE_KEYS.COOKIE),
      AsyncStorage.removeItem(STORAGE_KEYS.USER),
    ]);
  }

  async getCompanyProfile(): Promise<CompanyProfileInfo> {
    try {
      const res = await this.request('GET', '/api/db/companyProfile/main', undefined, 4000);
      const d = res.json?.data || res.json;
      return {
        name: cleanStr(d?.name) || 'CREST',
        logoUrl: cleanStr(d?.logoUrl),
      };
    } catch {
      return { name: 'CREST', logoUrl: null };
    }
  }

  async getUserPoints(): Promise<UserPointsSummary> {
    try {
      const res = await this.request('GET', '/api/points');
      if (!res.ok || !res.json) {
        return { totalPoints: 0, monthlyPoints: 0, isEnabled: true };
      }
      return {
        totalPoints: Number(res.json.totalPoints) || 0,
        monthlyPoints: Number(res.json.monthlyPoints) || 0,
        isEnabled: res.json.isEnabled !== false,
      };
    } catch {
      return { totalPoints: 0, monthlyPoints: 0, isEnabled: true };
    }
  }

  async getMyDailySchedule(): Promise<DailyScheduleSummary | null> {
    try {
      const res = await this.request('GET', '/api/schedule/my-daily');
      if (!res.ok || !res.json) return null;
      const sd = res.json.specialDay;
      return {
        date: res.json.date || new Date().toISOString().slice(0, 10),
        isToday: Boolean(res.json.isToday),
        dayStatus: cleanStr(res.json.dayStatus),
        offDayNote: cleanStr(res.json.offDayNote),
        specialDay:
          sd && sd.title
            ? {
                title: String(sd.title),
                badge: String(sd.badge || 'SPECIAL DAY'),
                emoji: String(sd.emoji || '🎉'),
                message: String(sd.message || ''),
                isPublicHoliday: Boolean(sd.isPublicHoliday),
              }
            : null,
        items: Array.isArray(res.json.items) ? res.json.items : [],
      };
    } catch {
      return null;
    }
  }

  async getMyLeaveBalance(): Promise<LeaveBalanceSummary | null> {
    try {
      const res = await this.request('GET', '/api/leave/my-balance');
      if (!res.ok || !res.json) return null;
      return {
        leaveBalanceDays: Number(res.json.leaveBalanceDays || 0),
        advanceLeaveDays: Number(res.json.advanceLeaveDays || 0),
        leavesTakenDays: Number(res.json.leavesTakenDays || 0),
        holidaysWorkedCount: Number(res.json.holidaysWorkedCount || 0),
        lieuPendingCount: Number(res.json.lieuPendingCount || 0),
      };
    } catch {
      return null;
    }
  }

  async getAnnouncements(): Promise<any[]> {
    try {
      const res = await this.request('GET', '/api/announcements?limit=20');
      if (!res.ok || !Array.isArray(res.json?.announcements)) return [];
      return res.json.announcements.map((a: any) => ({
        id: String(a.id || ''),
        title: String(a.title || ''),
        message: String(a.message || ''),
        priority: a.priority === 'urgent' || a.priority === 'important' ? a.priority : 'normal',
        targetRoles: Array.isArray(a.targetRoles) && a.targetRoles.length > 0 ? a.targetRoles : ['all'],
        targetUserIds: Array.isArray(a.targetUserIds) ? a.targetUserIds : [],
        targetUserNames: Array.isArray(a.targetUserNames) ? a.targetUserNames : [],
        createdByName: String(a.createdByName || 'Management'),
        createdByRole: String(a.createdByRole || 'admin'),
        notifiedCount: Number(a.notifiedCount || 0),
        createdAt: String(a.createdAt || ''),
      }));
    } catch {
      return [];
    }
  }

  async publishAnnouncement(payload: {
    title: string;
    message: string;
    priority: 'normal' | 'important' | 'urgent';
    targetRoles: string[];
    targetUserIds?: string[];
  }): Promise<number> {
    const res = await this.request('POST', '/api/announcements', payload);
    if (!res.ok) throw new Error(res.json?.error || 'Failed to publish announcement');
    return Number(res.json?.notifiedCount || 0);
  }

  async deleteAnnouncement(id: string): Promise<void> {
    const res = await this.request('DELETE', `/api/announcements?id=${encodeURIComponent(id)}`);
    if (!res.ok) throw new Error(res.json?.error || 'Failed to delete announcement');
  }

  async getMyAssetVerification(): Promise<import('../types').MonthlyAssetVerificationSummary | null> {
    try {
      const res = await this.request('GET', '/api/assets/verification');
      if (!res.ok || !res.json) return null;
      const win = res.json.window || {};
      const arr = Array.isArray(res.json.myAssets) ? res.json.myAssets : [];
      return {
        month: String(win.month || ''),
        windowStartDate: String(win.windowStartDate || ''),
        deadlineDate: String(win.deadlineDate || ''),
        isVerificationWindow: Boolean(win.isVerificationWindow),
        daysUntilWindow: Number(win.daysUntilWindow || 0),
        totalAssigned: Number(res.json.totalAssigned || arr.length),
        verifiedCount: Number(res.json.verifiedCount || 0),
        pendingCount: Number(res.json.pendingCount || 0),
        myAssets: arr.map((a: any) => ({
          assetId: String(a.assetId || ''),
          assetType: a.assetType === 'vehicle' ? 'vehicle' : 'tool',
          assetName: String(a.assetName || 'Asset'),
          subtitle: String(a.subtitle || ''),
          serialOrPlate: String(a.serialOrPlate || ''),
          currentCondition: String(a.currentCondition || 'Good'),
          verified: Boolean(a.verified),
          verificationStatus:
            a.verification?.verificationStatus === 'Damaged' ||
            a.verification?.verificationStatus === 'Missing'
              ? a.verification.verificationStatus
              : 'Verified',
          verifiedCondition: String(
            a.verification?.condition || a.currentCondition || 'Good'
          ),
          note: String(a.verification?.note || ''),
        })),
      };
    } catch {
      return null;
    }
  }

  async submitAssetVerification(
    month: string,
    items: import('../types').AssignedAssetVerificationItem[]
  ): Promise<number> {
    const res = await this.request('POST', '/api/assets/verification', {
      month,
      items: items.map((i) => ({
        assetId: i.assetId,
        assetType: i.assetType,
        verificationStatus: i.verificationStatus,
        condition: i.verifiedCondition,
        note: i.note,
      })),
    });
    if (!res.ok) throw new Error(res.json?.error || 'Asset verification failed');
    return Number(res.json?.verifiedCount || items.length);
  }

  async getStaffUsers(): Promise<StaffUser[]> {
    const res = await this.request('GET', '/api/db/users');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    return arr
      .filter((u: any) => {
        const status = String(u.status || '').trim().toLowerCase();
        const jobType = String(u.jobType || '').trim().toLowerCase();
        const dutyStatus = String(u.dutyStatus || '').trim().toLowerCase();
        const role = String(u.role || '').trim().toLowerCase();
        return (
          status === 'active' &&
          jobType !== 'resigned' &&
          jobType !== 'terminated' &&
          dutyStatus !== 'on-vacation' &&
          role !== 'client'
        );
      })
      .map((u: any) => ({
        uid: u.id || u.uid || '',
        displayName:
          cleanStr(u.displayName) ||
          `${u.firstName || ''} ${u.lastName || ''}`.trim() ||
          u.email ||
          'Staff',
        email: u.email || '',
        role: u.role || 'project staff',
        photoURL: cleanStr(u.photoURL),
      }))
      .filter((u) => u.uid);
  }

  async getAttendances(userId: string): Promise<AttendanceRecord[]> {
    const res = await this.request('GET', '/api/db/timeAttendance');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    return arr
      .filter((o: any) => o.userId === userId)
      .map((o: any) => ({
        id: o.id,
        userId: o.userId,
        date: o.date || '',
        checkInTime: o.checkInTime || '',
        checkOutTime: cleanStr(o.checkOutTime),
        checkInLatitude: typeof o.checkInLatitude === 'number' ? o.checkInLatitude : null,
        checkInLongitude: typeof o.checkInLongitude === 'number' ? o.checkInLongitude : null,
        checkOutLatitude: typeof o.checkOutLatitude === 'number' ? o.checkOutLatitude : null,
        checkOutLongitude: typeof o.checkOutLongitude === 'number' ? o.checkOutLongitude : null,
      }))
      .sort((a, b) => b.checkInTime.localeCompare(a.checkInTime));
  }

  async checkIn(userId: string, lat: number | null, lng: number | null): Promise<void> {
    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const payload: any = {
      userId,
      date: dateStr,
      checkInTime: now.toISOString(),
    };
    if (lat !== null) payload.checkInLatitude = lat;
    if (lng !== null) payload.checkInLongitude = lng;
    const res = await this.request('POST', '/api/db/timeAttendance', payload);
    if (!res.ok) throw new Error(res.json?.error || 'Check-in failed');
  }

  async checkOut(recordId: string, lat: number | null, lng: number | null): Promise<void> {
    const payload: any = {
      checkOutTime: new Date().toISOString(),
    };
    if (lat !== null) payload.checkOutLatitude = lat;
    if (lng !== null) payload.checkOutLongitude = lng;
    const res = await this.request('PATCH', `/api/db/timeAttendance/${recordId}`, payload);
    if (!res.ok) throw new Error(res.json?.error || 'Check-out failed');
  }

  private isPrivilegedRole(role?: string): boolean {
    const r = String(role || '').trim().toLowerCase();
    return r === 'admin' || r === 'administrator' || r === 'manager';
  }

  private collectAssignedUids(o: any): Set<string> {
    const uids = new Set<string>();
    if (!o || typeof o !== 'object') return uids;
    const arrayFields = [
      'memberUids',
      'members',
      'inspectorUids',
      'inspectors',
      'assistanceUids',
      'assistance',
      'assignedToUids',
      'assignedTo',
      'technicianUids',
    ];
    for (const field of arrayFields) {
      for (const item of safeArray(o[field])) {
        if (typeof item === 'string' && item && item !== 'null') {
          uids.add(item);
        } else if (item && typeof item === 'object') {
          for (const key of ['uid', 'id', 'userId']) {
            const v = item[key];
            if (typeof v === 'string' && v && v !== 'null') uids.add(v);
          }
        }
      }
    }
    const scalarFields = [
      'assignedToUid',
      'assistanceUid',
      'inspectorUid',
      'requestedByUid',
      'submittedByUid',
      'userId',
    ];
    for (const field of scalarFields) {
      const v = o[field];
      if (typeof v === 'string' && v && v !== 'null') uids.add(v);
    }
    return uids;
  }

  async getProjects(userId: string, userRole = ''): Promise<ProjectItem[]> {
    const res = await this.request('GET', '/api/db/projects');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    const isPrivileged = this.isPrivilegedRole(userRole);
    const results: ProjectItem[] = [];

    for (const o of arr) {
      const assignedUids = this.collectAssignedUids(o);
      const sites = safeArray(o.projectSites);
      for (const site of sites) {
        this.collectAssignedUids(site).forEach((uid) => assignedUids.add(uid));
      }

      if (!isPrivileged && !assignedUids.has(userId)) continue;

      const scopes: ProjectWorkScope[] = [];
      let totalTasks = 0;
      let doneTasks = 0;
      let totalQty = 0;
      let doneQty = 0;

      const parseScopes = (rawScopes: any[], prefix?: string) => {
        for (const ws of rawScopes) {
          if (!ws) continue;
          const tasks: ProjectTaskItem[] = [];
          for (const tk of safeArray(ws.tasks)) {
            if (!tk) continue;
            const status = tk.status || 'To-do';
            const qty = tk.quantity != null ? Number(tk.quantity) : null;
            const qDone = tk.quantityDone != null ? Number(tk.quantityDone) : null;
            totalTasks++;
            if (String(status).toLowerCase() === 'done') doneTasks++;
            if (qty && qty > 0) {
              totalQty += qty;
              doneQty += qDone || 0;
            }
            tasks.push({
              id: tk.id || '',
              name: tk.name || 'Task',
              status,
              priority: tk.priority || 'Medium',
              quantity: qty,
              quantityDone: qDone,
              dueDate: tk.dueDate || '',
            });
          }
          const baseName = ws.name || 'Work Scope';
          scopes.push({
            id: ws.id || '',
            name: prefix ? `${prefix} • ${baseName}` : baseName,
            description: ws.description || '',
            tasks,
          });
        }
      };

      parseScopes(safeArray(o.workScopes));
      if (scopes.length === 0) {
        for (const site of sites) {
          parseScopes(safeArray(site?.workScopes), cleanStr(site?.name) || undefined);
        }
      }

      const taskNameById = new Map<string, string>();
      scopes.forEach((ws) => ws.tasks.forEach((t) => taskNameById.set(t.id, t.name)));

      const groupWorkLogs: GroupWorkLogItem[] = safeArray(o.groupWorkLogs).map((gl: any) => {
        const userNames = safeArray(gl.users)
          .map((u: any) => u?.displayName)
          .filter(Boolean)
          .join(', ');
        const taskNames = safeArray(gl.loggedTasks)
          .map((lt: any) => {
            const name = lt?.taskName || taskNameById.get(lt?.taskId) || lt?.description;
            const qty = Number(lt?.quantityDone || 0);
            if (name && qty > 0) return `${name} (x${qty})`;
            return name || null;
          })
          .filter(Boolean)
          .join(', ');
        return {
          id: gl.id || '',
          date: gl.date || '',
          timeIn: gl.timeIn || '',
          timeOut: gl.timeOut || '',
          hours: Number(gl.hours) || 0,
          usersSummary: userNames || 'Field Team',
          taskSummary: taskNames || 'Field work logged',
        };
      });

      const progressPercent =
        totalQty > 0
          ? Math.min(100, Math.max(0, Math.round((doneQty / totalQty) * 100)))
          : totalTasks > 0
            ? Math.min(100, Math.max(0, Math.round((doneTasks / totalTasks) * 100)))
            : 0;

      const membersArr = safeArray(o.members);
      const leadMember = membersArr.find(
        (m: any) => String(m?.role || '').toLowerCase() === 'lead'
      );
      const leadName = cleanStr(leadMember?.displayName) || cleanStr(leadMember?.email) || null;
      const leadPhotoUrl = cleanStr(leadMember?.photoURL) || null;

      results.push({
        id: o.id,
        name: o.name || 'Project',
        clientName: o.clientName || '',
        category: o.category || 'General',
        description: o.description || '',
        startDate: cleanStr(o.startDate),
        workScopes: scopes,
        groupWorkLogs,
        progressPercent,
        leadName,
        leadPhotoUrl,
        isScheduledToday: Boolean(o.isScheduledToday),
      });
    }

    return results;
  }

  async logProjectWork(
    projectId: string,
    date: string,
    timeIn: string,
    timeOut: string,
    hours: number,
    selectedStaff: StaffUser[],
    loggedTasks: DailyTaskLogEntry[],
    currentUser: UserSession
  ): Promise<void> {
    const getRes = await this.request('GET', `/api/db/projects/${projectId}`);
    if (!getRes.ok || !getRes.json?.data) {
      throw new Error('Could not load project details');
    }
    const proj = getRes.json.data;
    const existingScopes: any[] = safeArray(proj.workScopes);
    const existingLogs: any[] = safeArray(proj.groupWorkLogs);

    const groupLogId = `gwl-${Date.now()}`;
    const usersJson = (selectedStaff.length > 0
      ? selectedStaff
      : [{ uid: currentUser.uid, displayName: currentUser.displayName }]
    ).map((u) => ({ uid: u.uid, displayName: u.displayName }));

    const loggedTasksJson = loggedTasks.map((entry) => ({
      taskId: entry.taskId,
      workScopeId: entry.workScopeId,
      quantityDone: entry.quantityDone,
      logStatus: entry.logStatus || 'Complete',
      showAgainInList: entry.showAgainInList,
      ...(entry.note?.trim() ? { note: entry.note.trim() } : {}),
    }));

    loggedTasks.forEach((entry, idx) => {
      for (const ws of existingScopes) {
        if (ws.id !== entry.workScopeId) continue;
        for (const task of safeArray(ws.tasks)) {
          if (task.id !== entry.taskId) continue;
          const workLogs = safeArray(task.workLogs);
          workLogs.push({
            id: `wl-${Date.now()}-${idx}`,
            groupWorkLogId: groupLogId,
            date,
            timeIn,
            timeOut,
            hours,
            quantityDone: entry.quantityDone,
            logStatus: entry.logStatus || 'Complete',
            users: usersJson,
            description: entry.note?.trim() || `From group log on ${date}`,
          });
          task.workLogs = workLogs;
          const totalLoggedHours = workLogs.reduce((acc, w) => acc + (Number(w.hours) || 0), 0);
          const totalCompleteQty = workLogs
            .filter((w) => String(w.logStatus || 'Complete').toLowerCase() === 'complete')
            .reduce((acc, w) => acc + (Number(w.quantityDone) || 0), 0);
          task.loggedHours = totalLoggedHours;
          task.quantityDone = totalCompleteQty;
          if (!task.startDate && workLogs.length > 0) task.startDate = date;
          const targetQty = task.quantity != null ? Number(task.quantity) : null;
          if (targetQty != null && totalCompleteQty >= targetQty) {
            task.status = 'Done';
          } else if (
            (totalCompleteQty > 0 || workLogs.length > 0) &&
            String(task.status || '').toLowerCase() === 'to-do'
          ) {
            task.status = 'In Progress';
          }
        }
      }
    });

    const newLog = {
      id: groupLogId,
      date,
      timeIn,
      timeOut,
      hours,
      createdByUid: currentUser.uid,
      users: usersJson,
      loggedTasks: loggedTasksJson,
    };

    const patchRes = await this.request('PATCH', `/api/db/projects/${projectId}`, {
      workScopes: existingScopes,
      groupWorkLogs: [...existingLogs, newLog],
    });
    if (!patchRes.ok) {
      throw new Error(patchRes.json?.error || 'Failed to save daily task log');
    }
  }

  async getTroubleshooting(userId: string, userRole = ''): Promise<TroubleshootingItem[]> {
    const res = await this.request('GET', '/api/db/troubleshooting');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    const isPrivileged = this.isPrivilegedRole(userRole);
    return arr
      .filter((o: any) => isPrivileged || this.collectAssignedUids(o).has(userId))
      .map((o: any) => ({
        id: o.id,
        title: o.title || 'Troubleshooting',
        clientName: cleanStr(o.clientName),
        projectName: cleanStr(o.projectName),
        concernPerson: cleanStr(o.concernPerson),
        contactNumber: cleanStr(o.contactNumber),
        date: o.sessionDate || o.date || '',
        timeIn: o.timeIn || '',
        timeOut: cleanStr(o.timeOut),
        issueNotes: cleanStr(o.issueNotes),
        resolvedSummary: cleanStr(o.resolvedSummary),
        status: o.status || 'Pending',
        supportType: cleanStr(o.supportType),
        assistanceUids: safeArray(o.assistanceUids).filter((u: any) => typeof u === 'string'),
        assistanceNames: cleanStr(o.assistanceName) || '',
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  async updateTroubleshooting(
    id: string,
    status: string,
    timeIn: string,
    timeOut: string | null,
    resolvedSummary: string,
    assistanceUids: string[],
    assistanceName: string,
    updatedByUid: string
  ): Promise<void> {
    const res = await this.request('PATCH', `/api/db/troubleshooting/${id}`, {
      status,
      timeIn,
      timeOut: timeOut || null,
      resolvedSummary,
      assistanceUids,
      assistanceName,
      updatedByUid,
      updatedAt: new Date().toISOString(),
    });
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update troubleshooting');
  }

  async remindTroubleshooting(
    troubleshootingId?: string
  ): Promise<{ notifiedUsers: number; unresolvedCount: number }> {
    const res = await this.request(
      'POST',
      '/api/troubleshooting/remind',
      troubleshootingId ? { troubleshootingId } : {}
    );
    if (!res.ok) throw new Error(res.json?.error || 'Failed to send reminder');
    return {
      notifiedUsers: Number(res.json?.notifiedUsers) || 0,
      unresolvedCount: Number(res.json?.unresolvedCount) || 0,
    };
  }

  async remindModule(
    module: 'troubleshooting' | 'generalTasks' | 'siteVisits' | 'inspections',
    itemId?: string
  ): Promise<{ notifiedUsers: number; unresolvedCount: number }> {
    const res = await this.request(
      'POST',
      '/api/reminders/send',
      itemId ? { module, itemId } : { module }
    );
    if (!res.ok) throw new Error(res.json?.error || 'Failed to send reminder');
    return {
      notifiedUsers: Number(res.json?.notifiedUsers) || 0,
      unresolvedCount: Number(res.json?.unresolvedCount) || 0,
    };
  }

  async getGeneralTasks(userId: string, userRole = ''): Promise<GeneralTaskItem[]> {
    const res = await this.request('GET', '/api/db/generalTasks');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    const isPrivileged = this.isPrivilegedRole(userRole);
    return arr
      .filter((o: any) => isPrivileged || this.collectAssignedUids(o).has(userId))
      .map((o: any) => {
        const assistUidSet = new Set<string>();
        const assistNameList: string[] = [];
        for (const u of safeArray(o.assistanceUids)) {
          if (typeof u === 'string' && u.trim()) assistUidSet.add(u.trim());
        }
        for (const a of safeArray(o.assistance)) {
          if (a && typeof a === 'object') {
            if (typeof a.uid === 'string' && a.uid.trim()) assistUidSet.add(a.uid.trim());
            if (typeof a.displayName === 'string' && a.displayName.trim()) {
              assistNameList.push(a.displayName.trim());
            }
          }
        }
        return {
          id: o.id,
          title: o.title || 'General Task',
          description: o.description || '',
          clientName: cleanStr(o.clientName),
          projectName: cleanStr(o.projectName),
          status: o.status || 'To-do',
          priority: o.priority || 'Medium',
          taskDate: cleanStr(o.taskDate),
          dueDate: o.dueDate || '',
          timeIn: cleanStr(o.timeIn),
          timeOut: cleanStr(o.timeOut),
          assistanceUids: Array.from(assistUidSet),
          assistanceNames: assistNameList.join(', '),
        };
      })
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  }

  async updateGeneralTask(
    id: string,
    status: string,
    timeIn: string | null,
    timeOut: string | null,
    description: string,
    updatedByUid: string,
    assistanceStaff: { uid: string; displayName: string }[] = []
  ): Promise<void> {
    const res = await this.request('PATCH', `/api/db/generalTasks/${id}`, {
      status,
      timeIn: timeIn || null,
      timeOut: timeOut || null,
      description,
      assistanceUids: assistanceStaff.map((s) => s.uid),
      assistance: assistanceStaff.map((s) => ({
        uid: s.uid,
        displayName: s.displayName,
      })),
      updatedByUid,
      updatedAt: new Date().toISOString(),
    });
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update general task');
  }

  async getAmcs(userId: string, userRole = ''): Promise<AmcItem[]> {
    const res = await this.request('GET', '/api/db/amcs');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    const isPrivileged = this.isPrivilegedRole(userRole);
    const results: AmcItem[] = [];
    for (const o of arr) {
      const assignedUids = this.collectAssignedUids(o);
      const visits: PpmVisitItem[] = safeArray(o.ppmVisits).map((v: any) => {
        const visitUids = this.collectAssignedUids(v);
        visitUids.forEach((uid) => assignedUids.add(uid));
        const isAssigned = visitUids.has(userId);
        const members = safeArray(v.members);
        const techNames = members
          .map((m: any) => (typeof m === 'string' ? m : m?.displayName))
          .filter(Boolean)
          .join(', ');
        return {
          id: v.id || '',
          scheduledDate: v.scheduledDate || '',
          status: v.status || 'Scheduled',
          notes: cleanStr(v.notes),
          technicianNames: techNames,
          isAssignedToMe: isAssigned,
        };
      });
      if (!isPrivileged && !assignedUids.has(userId)) continue;
      const visibleVisits = isPrivileged ? visits : visits.filter((v) => v.isAssignedToMe);
      results.push({
        id: o.id,
        name: o.name || 'AMC',
        clientName: o.clientName || '',
        amcType: o.amcType || 'AMC',
        siteType: cleanStr(o.siteType),
        mccId: cleanStr(o.mccId),
        startDate: o.startDate || '',
        endDate: o.endDate || '',
        status: o.status || 'active',
        ppmVisits: visibleVisits,
      });
    }
    return results;
  }

  async updatePpmVisit(
    amcId: string,
    visitId: string,
    status: string,
    notes: string,
    updatedByUid: string
  ): Promise<void> {
    const getRes = await this.request('GET', `/api/db/amcs/${amcId}`);
    if (!getRes.ok || !getRes.json?.data) throw new Error('Could not load AMC');
    const amc = getRes.json.data;
    const visits = safeArray(amc.ppmVisits).map((v: any) =>
      v.id === visitId ? { ...v, status, notes } : v
    );
    const res = await this.request('PATCH', `/api/db/amcs/${amcId}`, {
      ppmVisits: visits,
      updatedByUid,
    });
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update PPM visit');
  }

  async getSiteVisits(userId: string, userRole = ''): Promise<SiteVisitItem[]> {
    const res = await this.request('GET', '/api/db/siteVisits');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    const isPrivileged = this.isPrivilegedRole(userRole);
    return arr
      .filter((o: any) => isPrivileged || this.collectAssignedUids(o).has(userId))
      .map((o: any) => ({
        id: o.id,
        title: o.title || 'Site Visit',
        clientName: cleanStr(o.clientName),
        projectName: cleanStr(o.projectName),
        date: o.date || '',
        time: o.time || '',
        status: o.status || 'planned',
        notes: cleanStr(o.notes),
        mapLocation: cleanStr(o.mapLocation),
        latitude: typeof o.latitude === 'number' ? o.latitude : null,
        longitude: typeof o.longitude === 'number' ? o.longitude : null,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  async updateSiteVisit(
    visitId: string,
    updates: { status?: string; notes?: string; mapLocation?: string }
  ): Promise<void> {
    const res = await this.request('PATCH', `/api/db/siteVisits/${visitId}`, updates);
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update site visit');
  }

  async getInspections(userId: string, userRole = ''): Promise<InspectionItemData[]> {
    const res = await this.request('GET', '/api/db/inspections');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    const isPrivileged = this.isPrivilegedRole(userRole);
    return arr
      .filter((o: any) => isPrivileged || this.collectAssignedUids(o).has(userId))
      .map((o: any) => ({
        id: o.id,
        title: o.title || 'Inspection',
        siteId: o.siteId || '',
        siteName: o.siteName || '',
        clientId: cleanStr(o.clientId),
        date: o.date || '',
        status: o.status || 'Scheduled',
        result: cleanStr(o.result),
        inspectionType: cleanStr(o.inspectionType),
        admccInspectorName: cleanStr(o.admccInspectorName),
        admccInspectorMobile: cleanStr(o.admccInspectorMobile),
        summary: o.summary || '',
        itemsCount: safeArray(o.items).length,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  async updateInspection(
    inspectionId: string,
    updates: InspectionUpdatePayload,
    updatedByUid: string
  ): Promise<void> {
    const isCompleted = updates.status.toLowerCase() === 'completed';
    const res = await this.request('PATCH', `/api/db/inspections/${inspectionId}`, {
      title: updates.title,
      siteId: updates.siteId || updates.title,
      siteName: updates.siteName || updates.title,
      ...(updates.clientId ? { clientId: updates.clientId } : {}),
      date: updates.date,
      status: updates.status,
      result: isCompleted ? updates.result || null : null,
      inspectionType: updates.inspectionType,
      admccInspectorName: updates.admccInspectorName,
      admccInspectorMobile: updates.admccInspectorMobile,
      summary: updates.summary,
      updatedByUid,
      updatedAt: new Date().toISOString(),
    });
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update inspection');
  }

  async getSiteDetails(): Promise<SiteDetailItem[]> {
    const res = await this.request('GET', '/api/db/siteDetails');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    return arr
      .map((o: any) => {
        const cameras = safeArray(o.cameras).map((c: any) => ({
          id: c.id || '',
          name: c.name || 'Camera',
          level: c.level || '',
          drawingNumber: c.drawingNumber || '',
          brand: c.brand || '',
          model: c.model || '',
          ipAddress: c.ipAddress || '',
          nvr: c.nvr || '',
          frameRate: c.frameRate != null ? Number(c.frameRate) : undefined,
          bitrate: c.bitrate != null ? Number(c.bitrate) : undefined,
          encoding: c.encoding || '',
          resolution: c.resolution || '',
          location: c.location || '',
          username: c.username || '',
          password: c.password || '',
        }));
        const nvrs = safeArray(o.nvrs).map((n: any) => ({
          id: n.id || '',
          nvrNumber: n.nvrNumber || 'NVR',
          brand: n.brand || '',
          model: n.model || '',
          firmwareVersion: n.firmwareVersion || '',
          ipAddress: n.ipAddress || '',
          totalChannels: n.totalChannels != null ? Number(n.totalChannels) : undefined,
          username: n.username || '',
          password: n.password || '',
          hdds: safeArray(n.hdds).map((h: any) => ({
            size: h.size || '',
            count: Number(h.count || 1),
          })),
        }));
        const otherDevices = safeArray(o.otherDevices).map((d: any) => ({
          id: d.id || '',
          name: d.device || d.name || d.deviceName || 'Device',
          deviceType: d.deviceType || '',
          brand: d.brand || '',
          model: d.model || '',
          quantity: d.quantity != null ? Number(d.quantity) : undefined,
          firmware: d.firmware || '',
          ipAddress: d.ipAddress || '',
          location: d.location || '',
          username: d.username || '',
          password: d.password || '',
        }));
        const attachments = safeArray(o.attachments)
          .filter((a: any) => Boolean(a?.url))
          .map((a: any) => ({
            id: a.id || '',
            name: a.name || 'Attachment',
            url: a.url,
            type: a.type || '',
          }));
        return {
          id: o.id,
          name: o.name || 'Site',
          clientId: o.clientId || '',
          clientName: o.clientName || '',
          projectId: cleanStr(o.projectId),
          projectName: cleanStr(o.projectName),
          address: o.address || '',
          latitude: o.latitude != null ? Number(o.latitude) : null,
          longitude: o.longitude != null ? Number(o.longitude) : null,
          contactPerson: o.contactPerson || '',
          contactPhone: o.contactPhone || '',
          notes: o.notes || '',
          mccId: o.mccId || '',
          totalCameras: Number(o.totalCameras ?? cameras.length),
          totalNvrs: Number(o.totalNvrs ?? nvrs.length),
          siteType: o.siteType || '',
          amcType: o.amcType || '',
          entityStatus: o.entityStatus || '',
          verificationStatus: o.verificationStatus || 'Unverified',
          operationalStatus: o.operationalStatus || 'Open',
          cameras,
          nvrs,
          otherDevices,
          attachments,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async updateSiteDetail(
    siteId: string,
    verificationStatus: string,
    operationalStatus: string,
    notes: string
  ): Promise<void> {
    const res = await this.request('PATCH', `/api/db/siteDetails/${siteId}`, {
      verificationStatus,
      operationalStatus,
      notes,
    });
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update site details');
  }

  async updateSiteDeviceCredentials(
    siteId: string,
    subcollection: 'nvrs' | 'cameras' | 'otherDevices',
    deviceId: string,
    username: string,
    password: string
  ): Promise<void> {
    const res = await this.request(
      'PATCH',
      `/api/db/siteDetails/${siteId}/${subcollection}/${deviceId}`,
      { username, password }
    );
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update credentials');
  }

  async saveSiteDevice(
    siteId: string,
    subcollection: 'nvrs' | 'cameras' | 'otherDevices',
    deviceId: string | null,
    payload: Record<string, any>
  ): Promise<void> {
    const method = deviceId ? 'PATCH' : 'POST';
    const path = deviceId
      ? `/api/db/siteDetails/${siteId}/${subcollection}/${deviceId}`
      : `/api/db/siteDetails/${siteId}/${subcollection}`;
    const res = await this.request(method, path, payload);
    if (!res.ok) throw new Error(res.json?.error || 'Failed to save device');
  }

  async registerPushTokenForAccounts(
    pushToken: string,
    accounts: SavedAccount[],
    activeUid?: string
  ): Promise<{ ok: boolean; error?: string }> {
    const clean = pushToken.trim();
    if (!clean) return { ok: false, error: 'Empty push token' };
    // Register for active session
    const activeRes = await this.request('POST', '/api/push/register', {
      fcmToken: clean,
      keepOtherAccounts: true,
    }).catch((err: any) => ({ ok: false, status: 0, json: { error: err?.message || 'Network error' } }));

    // Also register for any other saved accounts on this device
    for (const acc of accounts) {
      if (activeUid && acc.uid === activeUid) continue;
      if (!acc.sessionCookie) continue;
      await this.request(
        'POST',
        '/api/push/register',
        { fcmToken: clean, keepOtherAccounts: true },
        12000,
        acc.serverUrl,
        acc.sessionCookie
      ).catch(() => {});
    }

    if (!activeRes.ok) {
      return {
        ok: false,
        error: `HTTP ${activeRes.status}: ${activeRes.json?.error || 'Register failed'}`,
      };
    }
    return { ok: true };
  }

  async getNotifications(userId: string): Promise<AppNotificationItem[]> {
    const res = await this.request('GET', '/api/db/appNotifications');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    return arr
      .filter((o: any) => o.userId === userId)
      .map((o: any) => ({
        id: o.id,
        userId: o.userId,
        title: o.title || 'Update',
        body: o.body || '',
        url: cleanStr(o.url),
        read: Boolean(o.read),
        createdAt: o.createdAt || '',
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getNotificationsForAccounts(
    accounts: SavedAccount[],
    activeUser: UserSession
  ): Promise<AppNotificationItem[]> {
    const nameByUid = new Map<string, string>();
    nameByUid.set(activeUser.uid, activeUser.displayName || activeUser.email);
    accounts.forEach((acc) => {
      nameByUid.set(acc.uid, acc.displayName || acc.email);
    });

    const targets: Array<{ serverUrl: string; cookie?: string }> = [
      { serverUrl: this.baseUrl.replace(/\/+$/, '') },
    ];
    for (const acc of accounts) {
      const accBase = (acc.serverUrl || DEFAULT_SERVER_URL).replace(/\/+$/, '');
      if (!targets.some((t) => t.serverUrl.toLowerCase() === accBase.toLowerCase())) {
        targets.push({ serverUrl: accBase, cookie: acc.sessionCookie });
      }
    }

    const byId = new Map<string, AppNotificationItem>();
    for (const t of targets) {
      const res = await this.request('GET', '/api/db/appNotifications', undefined, 12000, t.serverUrl, t.cookie).catch(() => null);
      if (!res || !res.ok) continue;
      for (const o of safeArray(res.json?.data)) {
        if (!o?.id || !nameByUid.has(o.userId)) continue;
        byId.set(o.id, {
          id: o.id,
          userId: o.userId,
          title: o.title || 'Update',
          body: o.body || '',
          url: cleanStr(o.url),
          read: Boolean(o.read),
          createdAt: o.createdAt || '',
          accountName: nameByUid.get(o.userId) || '',
        });
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async markNotificationRead(id: string, targetAccount?: SavedAccount): Promise<void> {
    await this.request(
      'PATCH',
      `/api/db/appNotifications/${id}`,
      { read: true },
      12000,
      targetAccount?.serverUrl,
      targetAccount?.sessionCookie
    ).catch(() => {});
  }

  async clearNotificationsForAccounts(accounts: SavedAccount[], activeUid?: string): Promise<void> {
    const res = await this.request('DELETE', '/api/notifications/clear');
    if (!res.ok) throw new Error('Failed to clear notifications');
    for (const acc of accounts) {
      if (acc.uid === activeUid || !acc.sessionCookie) continue;
      await this.request(
        'DELETE',
        '/api/notifications/clear',
        undefined,
        12000,
        acc.serverUrl,
        acc.sessionCookie
      ).catch(() => {});
    }
  }

  async clearNotifications(): Promise<void> {
    const res = await this.request('DELETE', '/api/notifications/clear');
    if (!res.ok) throw new Error('Failed to clear notifications');
  }

  async getMyProfile(): Promise<UserProfileDetails> {
    const res = await this.request('GET', '/api/profile');
    if (!res.ok || !res.json?.profile) {
      throw new Error(res.json?.error || 'Could not load profile');
    }
    return res.json.profile;
  }

  async updateMyProfile(updates: {
    firstName?: string;
    lastName?: string;
    phoneNumber?: string;
    emiratesId?: string;
    dateOfBirth?: string;
    gender?: string;
    photoURL?: string | null;
  }): Promise<UserProfileDetails> {
    const res = await this.request('PATCH', '/api/profile', updates);
    if (!res.ok || !res.json?.profile) {
      throw new Error(res.json?.error || 'Could not save profile');
    }
    const p = res.json.profile as UserProfileDetails;
    const updatedSession: UserSession = {
      uid: p.uid,
      email: p.email,
      displayName: p.displayName,
      role: p.role,
      status: p.status,
      photoURL: p.photoURL,
    };
    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(updatedSession));
    return p;
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const res = await this.request('POST', '/api/auth/change-password', {
      currentPassword,
      newPassword,
    });
    if (!res.ok) {
      throw new Error(res.json?.error || 'Failed to change password');
    }
  }

  async getAllToolsUnfiltered(): Promise<ToolItem[]> {
    const res = await this.request('GET', '/api/db/generalTools');
    if (!res.ok) return [];
    const arr = safeArray(res.json?.data);
    return arr.map((o: any): ToolItem => {
      const projectId = cleanStr(o.projectId);
      const assignedToUid = cleanStr(o.assignedToUid);
      const rawStatus = cleanStr(o.status);
      const status = rawStatus || (projectId || assignedToUid ? 'In Use' : 'Available');
      return {
        id: o.id,
        assetType: o.assetType || 'Tool',
        brand: cleanStr(o.brand),
        modelNumber: cleanStr(o.modelNumber),
        serialNumber: cleanStr(o.serialNumber),
        quantity: Math.max(1, Number(o.quantity) || 1),
        status,
        condition: cleanStr(o.condition) || 'Good',
        projectId,
        projectName: cleanStr(o.projectName),
        assignedToUid,
        assignedToName: cleanStr(o.assignedToName),
        assignedDate: cleanStr(o.assignedDate),
        returnDate: cleanStr(o.returnDate),
        description: cleanStr(o.description),
        history: safeArray(o.history) as ToolTransferLog[],
      };
    });
  }

  filterToolsForUser(
    allTools: ToolItem[],
    userId: string,
    role: string,
    assignedProjectIds: string[]
  ): ToolItem[] {
    const isPrivileged = ['admin', 'administrator', 'manager', 'office-staff'].includes(role.toLowerCase());
    if (isPrivileged) return allTools;
    const projSet = new Set(assignedProjectIds);
    return allTools.filter(
      (t) => t.assignedToUid === userId || (t.projectId ? projSet.has(t.projectId) : false)
    );
  }

  async getTools(
    userId: string,
    role: string,
    assignedProjectIds: string[]
  ): Promise<ToolItem[]> {
    const allTools = await this.getAllToolsUnfiltered();
    return this.filterToolsForUser(allTools, userId, role, assignedProjectIds);
  }

  async updateToolAllocation(
    toolId: string,
    updates: {
      projectId: string | null;
      projectName: string | null;
      assignedToUid: string | null;
      assignedToName: string | null;
      toolType: 'general' | 'project' | 'personal';
      status: string;
      condition: string;
      assignedDate?: string | null;
      returnDate?: string | null;
      history: ToolTransferLog[];
    }
  ): Promise<void> {
    const res = await this.request('PATCH', `/api/db/generalTools/${toolId}`, updates);
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update tool');
  }

  async getAttendanceRequests(): Promise<{ data: AttendanceRequestItem[]; canApprove: boolean }> {
    const res = await this.request('GET', '/api/attendance/requests?scope=auto');
    if (!res.ok) return { data: [], canApprove: false };
    return {
      data: safeArray(res.json?.data) as AttendanceRequestItem[],
      canApprove: Boolean(res.json?.canApprove),
    };
  }

  async submitAttendanceRequest(payload: {
    requestType: string;
    startDate: string;
    endDate: string;
    requestedTimeIn?: string | null;
    requestedTimeOut?: string | null;
    swapWithDate?: string | null;
    reason: string;
  }): Promise<{ notifiedAdmins: number }> {
    const res = await this.request('POST', '/api/attendance/requests', payload);
    if (!res.ok) throw new Error(res.json?.error || 'Failed to submit request');
    return { notifiedAdmins: Number(res.json?.notifiedAdmins) || 0 };
  }

  async reviewAttendanceRequest(
    requestId: string,
    status: 'Approved' | 'Rejected',
    adminNote?: string
  ): Promise<void> {
    const res = await this.request('PATCH', `/api/attendance/requests/${requestId}`, {
      status,
      adminNote: adminNote || null,
    });
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update request');
  }

  async getAdminMobileSummary(): Promise<AdminMobileSummary | null> {
    try {
      const res = await this.request('GET', '/api/admin/mobile-summary');
      if (!res.ok || !res.json) return null;
      return res.json as AdminMobileSummary;
    } catch {
      return null;
    }
  }

  async getScheduleDraft(date: string): Promise<import('../types').ScheduleDraft> {
    const targetDate = String(date || '').trim().slice(0, 10);
    let isExisting = false;
    let offDayUids: string[] = [];
    let dayInLieuUids: string[] = [];
    let restDaySwapUids: string[] = [];
    let offDayNote = '';
    let assignments: Record<string, Record<string, string[]>> = {};
    let times: Record<string, Record<string, string>> = {};
    let notes: Record<string, Record<string, string>> = {};

    const parseJson = (val: any, fallback: any) => {
      if (val == null) return fallback;
      if (typeof val === 'string') {
        try {
          return JSON.parse(val);
        } catch {
          return fallback;
        }
      }
      return val;
    };

    try {
      const schedRes = await this.request('GET', `/api/db/schedules/${encodeURIComponent(targetDate)}`);
      const d = schedRes.ok ? schedRes.json?.data : null;
      if (d && typeof d === 'object') {
        isExisting = true;
        offDayUids = safeArray(parseJson(d.offDayUids, [])).filter((x: any) => typeof x === 'string');
        dayInLieuUids = safeArray(parseJson(d.dayInLieuUids, [])).filter((x: any) => typeof x === 'string');
        restDaySwapUids = safeArray(parseJson(d.restDaySwapUids, [])).filter((x: any) => typeof x === 'string');
        offDayNote = cleanStr(d.offDayNote) || '';
        const rawAssign = parseJson(d.assignments, {});
        if (rawAssign && typeof rawAssign === 'object') assignments = rawAssign;
        const rawTimes = parseJson(d.times, {});
        if (rawTimes && typeof rawTimes === 'object') times = rawTimes;
        const rawNotes = parseJson(d.notes, {});
        if (rawNotes && typeof rawNotes === 'object') notes = rawNotes;
      }
    } catch {}

    const approvedLeaveUidSet = new Set<string>();
    try {
      const leaveRes = await this.request('GET', '/api/attendance/requests?scope=all&status=Approved');
      if (leaveRes.ok) {
        const list = safeArray(leaveRes.json?.data);
        for (const req of list) {
          const rType = String(req?.requestType || 'Leave').trim().toLowerCase();
          if (rType && rType !== 'leave') continue;
          const start = String(req?.startDate || '').trim().slice(0, 10);
          const end = String(req?.endDate || start).trim().slice(0, 10) || start;
          const uid = String(req?.userId || '').trim();
          if (uid && start && targetDate >= start && targetDate <= end) {
            approvedLeaveUidSet.add(uid);
          }
        }
      }
    } catch {}

    const approvedLeaveUids = Array.from(approvedLeaveUidSet);
    return {
      date: targetDate,
      offDayUids: Array.from(new Set([...offDayUids, ...approvedLeaveUids])),
      dayInLieuUids,
      restDaySwapUids,
      offDayNote,
      assignments,
      times,
      notes,
      approvedLeaveUids,
      isExisting,
    };
  }

  async saveScheduleDraft(
    draft: import('../types').ScheduleDraft,
    createdByUid: string,
    createdByName: string,
    notifyStaff: boolean
  ): Promise<{ notifiedCount: number | null }> {
    const targetDate = String(draft.date || '').trim().slice(0, 10);
    const mergedOff = Array.from(new Set([...draft.offDayUids, ...draft.approvedLeaveUids]));
    const blocked = new Set(mergedOff);

    const cleanedAssignments: Record<string, Record<string, string[]>> = {};
    for (const [cat, catMap] of Object.entries(draft.assignments || {})) {
      cleanedAssignments[cat] = {};
      for (const [entityId, uids] of Object.entries(catMap || {})) {
        cleanedAssignments[cat][entityId] = (uids || []).filter((uid) => !blocked.has(uid));
      }
    }

    const res = await this.request('PATCH', `/api/db/schedules/${encodeURIComponent(targetDate)}`, {
      date: targetDate,
      offDayUids: mergedOff,
      dayInLieuUids: draft.dayInLieuUids || [],
      restDaySwapUids: draft.restDaySwapUids || [],
      offDayNote: draft.offDayNote || '',
      assignments: cleanedAssignments,
      times: draft.times || {},
      notes: draft.notes || {},
      createdBy: { uid: createdByUid, displayName: createdByName },
      updatedAt: new Date().toISOString(),
    });
    if (!res.ok) throw new Error(res.json?.error || 'Failed to save schedule');

    let notifiedCount: number | null = null;
    if (notifyStaff) {
      try {
        const notifyRes = await this.request('POST', '/api/schedule/notify', { date: targetDate });
        if (notifyRes.ok && typeof notifyRes.json?.notifiedCount === 'number') {
          notifiedCount = notifyRes.json.notifiedCount;
        }
      } catch {}
    }
    return { notifiedCount };
  }

  async broadcastSchedulePush(date: string): Promise<number> {
    const res = await this.request('POST', '/api/schedule/notify', { date });
    if (!res.ok) throw new Error(res.json?.error || 'Failed to send schedule push');
    return Number(res.json?.notifiedCount) || 0;
  }

  async sendCheckInReminderPush(userIds: string[]): Promise<number> {
    const res = await this.request('POST', '/api/attendance/manual', {
      action: 'remind-checkin',
      userIds,
    });
    if (!res.ok) throw new Error(res.json?.error || 'Failed to send reminder push');
    return Number(res.json?.remindedCount) || userIds.length;
  }

  async toggleUserStatus(uid: string, nextStatus: 'active' | 'inactive'): Promise<void> {
    const res = await this.request('PATCH', `/api/db/users/${uid}`, { status: nextStatus });
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update user status');
  }

  async createAdminUser(payload: {
    displayName: string;
    email: string;
    password: string;
    role: string;
    phoneNumber: string;
    status: string;
  }): Promise<void> {
    const res = await this.request('POST', '/api/admin/users', payload);
    if (!res.ok) throw new Error(res.json?.error || 'Failed to create user');
  }

  async updateAdminUser(payload: {
    uid: string;
    displayName: string;
    role: string;
    phoneNumber: string;
    status: string;
    password?: string;
  }): Promise<void> {
    const res = await this.request('PATCH', '/api/admin/users', payload);
    if (!res.ok) throw new Error(res.json?.error || 'Failed to update user');
  }

  async createModuleEntry(
    moduleType: 'troubleshooting' | 'generalTasks' | 'siteVisits' | 'inspections',
    payload: any,
    createdByUid: string,
    createdByName: string
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const staff: StaffUser[] = payload.assignedStaff || [];
    const assist: StaffUser[] = payload.assistanceStaff || [];
    const memberObjs = staff.map((s) => ({ uid: s.uid, displayName: s.displayName || s.email, role: 'member' }));
    const memberUids = staff.map((s) => s.uid);

    if (moduleType === 'troubleshooting') {
      const res = await this.request('POST', '/api/db/troubleshooting', {
        title: payload.title,
        date: payload.date,
        sessionDate: payload.date,
        clientName: payload.clientName || undefined,
        projectName: payload.projectName || undefined,
        concernPerson: payload.concernPerson || undefined,
        contactNumber: payload.contactNumber || undefined,
        supportType: payload.supportType || 'Onsite',
        status: 'Pending',
        issueNotes: payload.notes || '',
        members: memberObjs,
        memberUids,
        createdByUid,
        createdByName,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      if (!res.ok) throw new Error(res.json?.error || 'Failed to create troubleshooting');
    } else if (moduleType === 'generalTasks') {
      const res = await this.request('POST', '/api/db/generalTasks', {
        title: payload.title,
        taskDate: payload.date,
        dueDate: payload.date,
        priority: payload.priority || 'Medium',
        status: 'To-do',
        description: payload.notes || '',
        timeIn: payload.timeIn || undefined,
        timeOut: payload.timeOut || undefined,
        assignedTo: staff.map((s) => ({ uid: s.uid, displayName: s.displayName || s.email })),
        assignedToUids: memberUids,
        assistance: assist.map((s) => ({ uid: s.uid, displayName: s.displayName || s.email })),
        assistanceUids: assist.map((s) => s.uid),
        createdByUid,
        createdByName,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      if (!res.ok) throw new Error(res.json?.error || 'Failed to create general task');
    } else if (moduleType === 'siteVisits') {
      const res = await this.request('POST', '/api/db/site-visits', {
        title: payload.title,
        date: payload.date,
        time: payload.time || undefined,
        clientName: payload.clientName || undefined,
        status: 'planned',
        notes: payload.notes || '',
        members: memberObjs,
        memberUids,
        createdByUid,
        createdByName,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      if (!res.ok) throw new Error(res.json?.error || 'Failed to create site visit');
    } else {
      const res = await this.request('POST', '/api/db/inspections', {
        title: payload.title,
        siteName: payload.siteName,
        inspectionType: payload.inspectionType || 'ADMCC',
        date: payload.date,
        status: 'Scheduled',
        admccInspectorName: payload.concernPerson || undefined,
        admccInspectorMobile: payload.contactNumber || undefined,
        summary: payload.notes || '',
        inspectors: staff.map((s) => ({ uid: s.uid, displayName: s.displayName || s.email })),
        inspectorUids: memberUids,
        createdByUid,
        createdByName,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      if (!res.ok) throw new Error(res.json?.error || 'Failed to create inspection');
    }
  }
}

export const crestApi = new CrestApiClient();
