import { db } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { ensureStaleRecordsAutoDeleted } from '@/lib/auto-delete-stale';

export class DataService {
  private static parseJsonIfNeeded(value: any, fallback: any) {
    if (value === null || value === undefined) return fallback;
    if (typeof value === 'object') return value;
    if (typeof value === 'string') {
      try {
        return JSON.parse(value);
      } catch {
        return fallback;
      }
    }
    return fallback;
  }

  private static toValidDate(value: any): Date | undefined {
    if (!value) return undefined;
    if (value instanceof Date) return isNaN(value.getTime()) ? undefined : value;
    if (typeof value === 'string' || typeof value === 'number') {
      const d = new Date(value);
      return isNaN(d.getTime()) ? undefined : d;
    }
    if (typeof value === 'object') {
      const secs = value.seconds ?? value._seconds;
      if (typeof secs === 'number') {
        const d = new Date(secs * 1000);
        return isNaN(d.getTime()) ? undefined : d;
      }
    }
    return undefined;
  }

  private static pickFields(data: any, allowedKeys: string[], dateKeys: string[] = ['createdAt', 'updatedAt']): Record<string, any> {
    const out: Record<string, any> = {};
    if (!data || typeof data !== 'object') return out;
    for (const key of allowedKeys) {
      if (key in data && data[key] !== undefined) {
        if (dateKeys.includes(key)) {
          const parsed = this.toValidDate(data[key]);
          if (parsed) out[key] = parsed;
        } else {
          out[key] = data[key];
        }
      }
    }
    return out;
  }

  private static toJsonStr(val: any, fallback = '[]'): string {
    if (val === null || val === undefined) return fallback;
    return typeof val === 'string' ? val : JSON.stringify(val);
  }

  private static async ensureClientExists(clientId?: string | null, clientName?: string | null): Promise<string> {
    const cid = clientId && String(clientId).trim() ? String(clientId).trim() : 'default-restored-client';
    const existing = await db.client.findUnique({ where: { id: cid } }).catch(() => null);
    if (existing) return existing.id;
    const name = (clientName && String(clientName).trim()) || 'Restored Client';
    await db.client.create({
      data: {
        id: cid,
        name,
        companyName: name,
        status: 'Open',
      },
    }).catch(() => {});
    return cid;
  }

  private static async ensureUserExists(userId?: string | null, displayName?: string | null): Promise<string> {
    if (userId && String(userId).trim()) {
      const existing = await db.user.findUnique({ where: { id: String(userId).trim() } }).catch(() => null);
      if (existing) return existing.id;
      const placeholderHash = await hashPassword('crest123');
      const created = await db.user.create({
        data: {
          id: String(userId).trim(),
          email: `${String(userId).trim().toLowerCase().replace(/[^a-z0-9._-]/g, '')}@restored.local`,
          passwordHash: placeholderHash,
          displayName: (displayName && String(displayName).trim()) || 'Restored User',
          role: 'project staff',
          status: 'inactive',
        },
      }).catch(() => null);
      if (created) return created.id;
    }
    const admin = await db.user.findFirst({ where: { role: 'admin' } }).catch(() => null)
      || await db.user.findFirst().catch(() => null);
    return admin?.id || 'system-admin';
  }

  public static normalizeUser(user: any) {
    if (!user) return null;
    const clientIds = this.parseJsonIfNeeded(user.clientIds, user.clientId ? [user.clientId] : []);
    const projectIds = this.parseJsonIfNeeded(user.projectIds, []);
    const dashboardSettings = this.parseJsonIfNeeded(user.dashboardSettings, {});

    return {
      ...user,
      id: user.id || user.uid,
      uid: user.uid || user.id,
      clientIds: Array.isArray(clientIds) ? clientIds : (user.clientId ? [user.clientId] : []),
      projectIds: Array.isArray(projectIds) ? projectIds : [],
      dashboardSettings: typeof dashboardSettings === 'object' ? dashboardSettings : {},
    };
  }

  public static normalizeProject(project: any) {
    if (!project) return null;
    const members = this.parseJsonIfNeeded(project.members, []);
    const memberUids = this.parseJsonIfNeeded(project.memberUids, []);
    const siteIds = this.parseJsonIfNeeded(project.siteIds, []);
    const rawWorkScopes = this.parseJsonIfNeeded(project.workScopes, []);
    const rawSites = this.parseJsonIfNeeded(project.projectSites, []);
    const rawGroupLogs = this.parseJsonIfNeeded(project.groupWorkLogs, []);

    const workScopes = (Array.isArray(rawWorkScopes) ? rawWorkScopes : []).map(ws => ({
      ...ws,
      tasks: Array.isArray(ws?.tasks) ? ws.tasks : this.parseJsonIfNeeded(ws?.tasks, []),
    }));

    const projectSites = (Array.isArray(rawSites) ? rawSites : []).map(site => ({
      ...site,
      workScopes: Array.isArray(site?.workScopes) ? site.workScopes : this.parseJsonIfNeeded(site?.workScopes, []),
      groupWorkLogs: (Array.isArray(site?.groupWorkLogs) ? site.groupWorkLogs : this.parseJsonIfNeeded(site?.groupWorkLogs, [])).map((gl: any) => ({
        ...gl,
        users: Array.isArray(gl?.users) ? gl.users : this.parseJsonIfNeeded(gl?.users, []),
        loggedTasks: Array.isArray(gl?.loggedTasks) ? gl.loggedTasks : this.parseJsonIfNeeded(gl?.loggedTasks, []),
      })),
    }));

    const groupWorkLogs = (Array.isArray(rawGroupLogs) ? rawGroupLogs : []).map((gl: any) => ({
      ...gl,
      users: Array.isArray(gl?.users) ? gl.users : this.parseJsonIfNeeded(gl?.users, []),
      loggedTasks: Array.isArray(gl?.loggedTasks) ? gl.loggedTasks : this.parseJsonIfNeeded(gl?.loggedTasks, []),
    }));

    return {
      ...project,
      id: project.id,
      allowMultipleSites: Boolean(project.allowMultipleSites),
      siteIds: Array.isArray(siteIds) ? siteIds : [],
      members: Array.isArray(members) ? members : [],
      memberUids: Array.isArray(memberUids) ? memberUids : [],
      workScopes,
      projectSites,
      groupWorkLogs,
    };
  }

  public static normalizeSiteDetail(siteDetail: any) {
    if (!siteDetail) return null;
    const rawWorkScopes = this.parseJsonIfNeeded(siteDetail.workScopes, []);
    const attachments = this.parseJsonIfNeeded(siteDetail.attachments, []);
    const groupWorkLogs = this.parseJsonIfNeeded(siteDetail.groupWorkLogs, []);

    const workScopes = (Array.isArray(rawWorkScopes) ? rawWorkScopes : []).map(ws => ({
      ...ws,
      tasks: Array.isArray(ws?.tasks) ? ws.tasks : this.parseJsonIfNeeded(ws?.tasks, []),
    }));

    const nvrs = Array.isArray(siteDetail.nvrs)
      ? siteDetail.nvrs.map((n: any) => ({
          ...n,
          hdds: this.safeParseHdds(n.hdds),
        }))
      : undefined;

    return {
      ...siteDetail,
      id: siteDetail.id,
      attachments: Array.isArray(attachments) ? attachments : [],
      groupWorkLogs: Array.isArray(groupWorkLogs) ? groupWorkLogs : [],
      workScopes,
      ...(nvrs !== undefined ? { nvrs } : {}),
    };
  }

  public static normalizeTroubleshooting(ts: any) {
    if (!ts) return null;
    const members = this.parseJsonIfNeeded(ts.members, []);
    const memberUids = this.parseJsonIfNeeded(ts.memberUids, []);
    const assistanceUids = this.parseJsonIfNeeded(ts.assistanceUids, []);

    return {
      ...ts,
      id: ts.id,
      members: Array.isArray(members) ? members : [],
      memberUids: Array.isArray(memberUids) ? memberUids : [],
      assistanceUids: Array.isArray(assistanceUids) ? assistanceUids : [],
    };
  }

  public static normalizeInspection(insp: any) {
    if (!insp) return null;
    const inspectors = this.parseJsonIfNeeded(insp.inspectors, []);
    const inspectorUids = this.parseJsonIfNeeded(insp.inspectorUids, []);
    const items = this.parseJsonIfNeeded(insp.items, []);

    return {
      ...insp,
      id: insp.id,
      inspectors: Array.isArray(inspectors) ? inspectors : [],
      members: Array.isArray(inspectors) ? inspectors : [],
      inspectorUids: Array.isArray(inspectorUids) ? inspectorUids : [],
      items: Array.isArray(items) ? items : [],
    };
  }

  public static normalizeGeneralTask(gt: any) {
    if (!gt) return null;
    const memberUids = this.parseJsonIfNeeded(gt.memberUids, []);
    const assistance = this.parseJsonIfNeeded(gt.assistance, []);
    const assistanceUids = this.parseJsonIfNeeded(gt.assistanceUids, []);
    const members = Array.isArray(gt.members) ? gt.members : this.parseJsonIfNeeded(gt.members, []);

    return {
      ...gt,
      id: gt.id,
      members: Array.isArray(members) ? members : [],
      memberUids: Array.isArray(memberUids) ? memberUids : [],
      assistance: Array.isArray(assistance) ? assistance : [],
      assistanceUids: Array.isArray(assistanceUids) ? assistanceUids : [],
    };
  }

  public static normalizeAMC(amc: any) {
    if (!amc) return null;
    const ppmVisits = this.parseJsonIfNeeded(amc.ppmVisits, []);
    const memberUids = this.parseJsonIfNeeded(amc.memberUids, []);

    return {
      ...amc,
      id: amc.id,
      ppmVisits: Array.isArray(ppmVisits) ? ppmVisits : [],
      memberUids: Array.isArray(memberUids) ? memberUids : [],
    };
  }

  public static normalizeSiteVisit(sv: any) {
    if (!sv) return null;
    const members = this.parseJsonIfNeeded(sv.members, []);
    const memberUids = this.parseJsonIfNeeded(sv.memberUids, []);

    return {
      ...sv,
      id: sv.id,
      dateTime: sv.dateTime || (sv.date ? `${sv.date}T${sv.time || '09:00'}` : ''),
      members: Array.isArray(members) ? members : [],
      memberUids: Array.isArray(memberUids) ? memberUids : [],
    };
  }

  public static normalizeAppointment(app: any) {
    if (!app) return null;
    const members = this.parseJsonIfNeeded(app.members, []);
    const memberUids = this.parseJsonIfNeeded(app.memberUids, []);

    return {
      ...app,
      id: app.id,
      members: Array.isArray(members) ? members : [],
      memberUids: Array.isArray(memberUids) ? memberUids : [],
    };
  }

  public static normalizeMeeting(m: any) {
    if (!m) return null;
    const members = this.parseJsonIfNeeded(m.members, []);
    const memberUids = this.parseJsonIfNeeded(m.memberUids, []);

    return {
      ...m,
      id: m.id,
      members: Array.isArray(members) ? members : [],
      memberUids: Array.isArray(memberUids) ? memberUids : [],
    };
  }

  public static normalizeSchedule(sched: any) {
    if (!sched) return null;
    const createdBy = this.parseJsonIfNeeded(sched.createdBy, {});
    const assignments = this.parseJsonIfNeeded(sched.assignments, {});
    const times = this.parseJsonIfNeeded(sched.times, {});
    const notes = this.parseJsonIfNeeded(sched.notes, {});
    const offDayUids = this.parseJsonIfNeeded(sched.offDayUids, []);
    const dayInLieuUids = this.parseJsonIfNeeded(sched.dayInLieuUids, []);
    const restDaySwapUids = this.parseJsonIfNeeded(sched.restDaySwapUids, []);

    return {
      ...sched,
      id: sched.id || sched.date,
      date: sched.date || sched.id,
      createdBy: typeof createdBy === 'object' ? createdBy : {},
      assignments: typeof assignments === 'object' ? assignments : {},
      times: typeof times === 'object' ? times : {},
      notes: typeof notes === 'object' ? notes : {},
      offDayUids: Array.isArray(offDayUids) ? offDayUids : [],
      dayInLieuUids: Array.isArray(dayInLieuUids) ? dayInLieuUids : [],
      restDaySwapUids: Array.isArray(restDaySwapUids) ? restDaySwapUids : [],
    };
  }

  // Helper to find Prisma model property on db instance
  private static getModel(collectionName: string) {
    const raw = collectionName.toLowerCase().replace(/[-_]/g, '');
    const singular = raw.endsWith('s') ? raw.slice(0, -1) : raw;

    const aliases: Record<string, string> = {
      'handovers': 'projectHandover',
      'handover': 'projectHandover',
      'projecthandovers': 'projectHandover',
      'projecthandover': 'projectHandover',
      'tools': 'generalTool',
      'tool': 'generalTool',
      'generaltools': 'generalTool',
      'generaltool': 'generalTool',
      'leads': 'salesCompany',
      'lead': 'salesCompany',
      'salescompanies': 'salesCompany',
      'salescompany': 'salesCompany',
      'ppmreports': 'pPMReport',
      'ppmreport': 'pPMReport',
    };

    const aliasMatch = aliases[raw] || aliases[singular];
    if (aliasMatch && (db as any)[aliasMatch]) {
      return (db as any)[aliasMatch];
    }

    const knownModels = [
      'cameraBrand', 'nVRBrand', 'otherDeviceBrand', 'otherDeviceType',
      'taskTemplate', 'workScopeTemplate', 'generalTool',
      'projectHandover', 'ticketComment', 'purchaseRequestComment',
      'leaveRequestComment', 'inspectionItem', 'siteVisit', 'appointment',
      'meetingMember', 'generalTaskMember', 'workLogUser', 'groupWorkLog',
      'workScope', 'projectSite', 'salesCompany', 'enquiry', 'followUp',
      'pPMReport', 'pointWeights', 'companyProfile', 'appNotification',
      'timeAttendance', 'schedule', 'user', 'client', 'project', 'task', 'workLog',
      'aMC', 'inspection', 'meeting', 'ticket', 'troubleshooting',
      'generalTask', 'purchaseRequest', 'leaveRequest', 'siteDetail',
      'camera', 'nVR', 'otherDevice'
    ];

    for (const prop of knownModels) {
      const pLower = prop.toLowerCase().replace(/[-_]/g, '');
      if (pLower === raw || pLower === singular || pLower + 's' === raw) {
        if ((db as any)[prop]) {
          return (db as any)[prop];
        }
      }
    }
    return null;
  }

  // Verify and auto-create database table for dynamic or unmapped collections
  public static async ensureCollectionTableExists(collectionName: string, sampleData?: any) {
    if (this.parseSiteDetailSubcollection(collectionName)) {
      return { exists: true, isPrisma: true };
    }
    const model = this.getModel(collectionName);
    if (model) {
      return { exists: true, isPrisma: true };
    }

    const safeTableName = `dyn_${collectionName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
    try {
      await db.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`${safeTableName}\` (
          id VARCHAR(191) PRIMARY KEY,
          data LONGTEXT NOT NULL,
          createdAt VARCHAR(64) NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
      return { exists: true, isDynamic: true, tableName: safeTableName };
    } catch (err: any) {
      console.warn(`Dynamic table creation error for ${collectionName}:`, err?.message || err);
      return { exists: false, isDynamic: false };
    }
  }

  // --- USERS ---
  static async getUsers() {
    try {
      const users = await db.user.findMany({ orderBy: { createdAt: 'desc' } });
      if (users.length > 0 && !('branch' in users[0])) {
        const branchRows: Array<{ id: string; branch: string | null }> = await db
          .$queryRawUnsafe('SELECT `id`, `branch` FROM `User`')
          .catch(() => []);
        const branchById = new Map(branchRows.map((r) => [r.id, r.branch]));
        return users.map((u) => this.normalizeUser({ ...u, branch: branchById.get(u.id) ?? null }));
      }
      return users.map((u) => this.normalizeUser(u));
    } catch (e: any) {
      console.error('getUsers error:', e);
      return [];
    }
  }

  static async getUserById(id: string) {
    try {
      const user = await db.user.findUnique({ where: { id } });
      if (user && !('branch' in user)) {
        const rows: Array<{ branch: string | null }> = await db
          .$queryRawUnsafe('SELECT `branch` FROM `User` WHERE `id` = ? LIMIT 1', id)
          .catch(() => []);
        return this.normalizeUser({ ...user, branch: rows[0]?.branch ?? null });
      }
      return this.normalizeUser(user);
    } catch {
      return null;
    }
  }

  static async getUserByEmail(email: string) {
    try {
      const user = await db.user.findUnique({ where: { email } });
      return this.normalizeUser(user);
    } catch (e: any) {
      const msg = String(e?.message || e || '');
      if (
        msg.includes('max_connections_per_hour') ||
        msg.includes('1226') ||
        msg.includes("Can't reach database server") ||
        msg.includes('ECONNREFUSED')
      ) {
        throw e;
      }
      return null;
    }
  }

  private static readonly USER_ALLOWED_KEYS = [
    'id', 'email', 'passwordHash', 'firstName', 'lastName', 'displayName',
    'photoURL', 'signatureURL', 'phoneNumber', 'staffId', 'emiratesId',
    'jobTitle', 'dateOfBirth', 'gender', 'jobType', 'joinDate', 'branch',
    'role', 'status', 'dutyStatus', 'clientId', 'clientIds', 'projectIds',
    'dashboardSettings', 'fcmToken', 'lastLoginAt', 'createdAt', 'updatedAt',
  ];

  static async createUser(data: any) {
    try {
      const rawId = data?.id || data?.uid || undefined;
      const payload = this.pickFields({ ...data, id: rawId }, this.USER_ALLOWED_KEYS);
      delete payload.passwordHash; // handled explicitly below

      if (payload.clientIds !== undefined) {
        payload.clientIds = this.toJsonStr(payload.clientIds, '[]');
      }
      if (payload.projectIds !== undefined) {
        payload.projectIds = this.toJsonStr(payload.projectIds, '[]');
      }
      if (payload.dashboardSettings !== undefined) {
        payload.dashboardSettings = this.toJsonStr(payload.dashboardSettings, '{}');
      }

      if (payload.email && typeof payload.email === 'string') {
        payload.email = payload.email.trim();
      }
      if (!payload.email) {
        const fallbackSlug = (payload.id || `user-${Date.now()}`).toString().toLowerCase().replace(/[^a-z0-9._-]/g, '');
        payload.email = `${fallbackSlug}@restored.local`;
      }

      // Check existing by ID first
      if (payload.id) {
        const existingById = await db.user.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existingById) {
          return await this.updateUser(existingById.id, data);
        }
      }

      // Check existing by Email (handle UID mismatch between local seed and Firebase backup)
      const existingByEmail = await db.user.findUnique({ where: { email: payload.email } }).catch(() => null);
      if (existingByEmail) {
        if (payload.id && existingByEmail.id !== payload.id) {
          // Preserve existing passwordHash & fcmToken if incoming backup record doesn't supply them
          const finalPasswordHash = data?.password
            ? await hashPassword(data.password)
            : data?.passwordHash
              ? await hashPassword(data.passwordHash)
              : existingByEmail.passwordHash;
          const finalFcmToken = payload.fcmToken || existingByEmail.fcmToken || null;

          // Migrate existing record to the backup UID so restored projects/schedules/tickets match
          const tempEmail = `__migrating_${existingByEmail.id}@temp.local`;
          await db.user.update({ where: { id: existingByEmail.id }, data: { email: tempEmail } });
          try {
            const migrated = await db.user.create({
              data: {
                ...payload,
                passwordHash: finalPasswordHash,
                fcmToken: finalFcmToken,
                status: payload.status || existingByEmail.status || 'active',
                role: payload.role || existingByEmail.role || 'project staff',
              },
            });
            // Re-point child relational rows from old ID to restored ID
            await db.ticket.updateMany({ where: { submittedByUid: existingByEmail.id }, data: { submittedByUid: migrated.id } }).catch(() => {});
            await db.workLogUser.updateMany({ where: { userId: existingByEmail.id }, data: { userId: migrated.id } }).catch(() => {});
            await db.generalTaskMember.updateMany({ where: { userId: existingByEmail.id }, data: { userId: migrated.id } }).catch(() => {});
            await db.meetingMember.updateMany({ where: { userId: existingByEmail.id }, data: { userId: migrated.id } }).catch(() => {});
            await db.user.delete({ where: { id: existingByEmail.id } }).catch(() => {});
            return this.normalizeUser(migrated);
          } catch (migErr) {
            // Rollback email and update existing record in-place
            await db.user.update({ where: { id: existingByEmail.id }, data: { email: payload.email } }).catch(() => {});
            return await this.updateUser(existingByEmail.id, data);
          }
        }
        return await this.updateUser(existingByEmail.id, data);
      }

      // Compute passwordHash (Firebase backups omit passwords; default to 'crest123')
      if (data?.password) {
        payload.passwordHash = await hashPassword(data.password);
      } else if (data?.passwordHash) {
        payload.passwordHash = await hashPassword(data.passwordHash);
      } else {
        payload.passwordHash = await hashPassword('crest123');
      }

      if (!payload.status) {
        payload.status = 'inactive';
      }
      if (!payload.role) {
        payload.role = 'project staff';
      }

      const created = await db.user.create({ data: payload });
      return this.normalizeUser(created);
    } catch (e: any) {
      console.warn('DB createUser error:', e?.message || e);
      return null;
    }
  }

  static async updateUser(id: string, data: any) {
    try {
      const allowedUpdateKeys = this.USER_ALLOWED_KEYS.filter(k => k !== 'id' && k !== 'passwordHash' && k !== 'createdAt');
      const payload = this.pickFields(data, allowedUpdateKeys);

      if (data?.password) {
        payload.passwordHash = await hashPassword(data.password);
      } else if (data?.passwordHash) {
        payload.passwordHash = await hashPassword(data.passwordHash);
      }

      if (payload.clientIds !== undefined) {
        payload.clientIds = this.toJsonStr(payload.clientIds, '[]');
      }
      if (payload.projectIds !== undefined) {
        payload.projectIds = this.toJsonStr(payload.projectIds, '[]');
      }

      // Support both nested `dashboardSettings` objects AND Firestore-style dot-notation keys
      // like `'dashboardSettings.amcColumns'`, `'dashboardSettings.projectColumns'`, etc.
      const dotDashboardEntries = Object.entries(data || {}).filter(([k]) =>
        k.startsWith('dashboardSettings.')
      );
      if (dotDashboardEntries.length > 0 || payload.dashboardSettings !== undefined) {
        const existingUser = await db.user
          .findUnique({ where: { id }, select: { dashboardSettings: true } })
          .catch(() => null);
        const mergedSettings: Record<string, any> = {
          ...(this.parseJsonIfNeeded(existingUser?.dashboardSettings, {}) || {}),
        };
        if (payload.dashboardSettings !== undefined) {
          const incomingObj =
            typeof payload.dashboardSettings === 'string'
              ? this.parseJsonIfNeeded(payload.dashboardSettings, {})
              : payload.dashboardSettings;
          if (incomingObj && typeof incomingObj === 'object') {
            Object.assign(mergedSettings, incomingObj);
          }
        }
        for (const [dotKey, val] of dotDashboardEntries) {
          const subPath = dotKey.slice('dashboardSettings.'.length).split('.').filter(Boolean);
          if (subPath.length === 0) continue;
          let cursor: Record<string, any> = mergedSettings;
          for (let i = 0; i < subPath.length - 1; i++) {
            const seg = subPath[i];
            if (!cursor[seg] || typeof cursor[seg] !== 'object') {
              cursor[seg] = {};
            }
            cursor = cursor[seg];
          }
          cursor[subPath[subPath.length - 1]] = val;
        }
        payload.dashboardSettings = this.toJsonStr(mergedSettings, '{}');
      }

      if (payload.email && typeof payload.email === 'string') {
        payload.email = payload.email.trim();
      }

      const hasBranch = 'branch' in payload;
      const branchVal = hasBranch ? (payload.branch || null) : undefined;
      if (hasBranch) {
        delete payload.branch;
      }

      const updated = await db.user.update({ where: { id }, data: payload });
      if (hasBranch) {
        await db.$executeRawUnsafe('UPDATE `User` SET `branch` = ? WHERE `id` = ?', branchVal, id).catch(() => {});
      }
      this.invalidateCache('users');
      return this.normalizeUser(hasBranch ? { ...updated, branch: branchVal } : updated);
    } catch (e: any) {
      console.warn('DB updateUser error:', e?.message || e);
      return null;
    }
  }

  static async deleteUser(id: string) {
    try {
      await db.workLogUser.deleteMany({ where: { userId: id } }).catch(() => {});
      await db.generalTaskMember.deleteMany({ where: { userId: id } }).catch(() => {});
      await db.meetingMember.deleteMany({ where: { userId: id } }).catch(() => {});
      return await db.user.delete({ where: { id } });
    } catch (e: any) {
      console.error('deleteUser error:', e);
      return null;
    }
  }

  // --- CLIENTS ---
  static async getClients() {
    try {
      return await db.client.findMany({ orderBy: { createdAt: 'desc' } });
    } catch (e: any) {
      console.error('getClients error:', e);
      return [];
    }
  }

  static async getClientById(id: string) {
    try {
      return await db.client.findUnique({ where: { id } });
    } catch {
      return null;
    }
  }

  private static readonly CLIENT_ALLOWED_KEYS = [
    'id', 'name', 'email', 'companyName', 'clientRepresentative', 'mobileNumber',
    'place', 'emirates', 'mapLocation', 'amcType', 'mccId', 'status', 'createdAt', 'updatedAt',
  ];

  static async createClient(data: any) {
    try {
      const payload = this.pickFields(data, this.CLIENT_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.client.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          const updateData = { ...payload };
          delete updateData.id;
          return await db.client.update({ where: { id: payload.id }, data: updateData });
        }
      }
      if (!payload.name) payload.name = payload.companyName || 'Unnamed Client';
      if (!payload.companyName) payload.companyName = payload.name;
      return await db.client.create({ data: payload });
    } catch (e: any) {
      console.warn('DB createClient error:', e?.message || e);
      return null;
    }
  }

  static async updateClient(id: string, data: any) {
    try {
      const payload = this.pickFields(data, this.CLIENT_ALLOWED_KEYS.filter(k => k !== 'id'));
      return await db.client.update({ where: { id }, data: payload });
    } catch (e: any) {
      console.warn('DB updateClient error:', e?.message || e);
      return null;
    }
  }

  static async deleteClient(id: string) {
    try {
      return await db.client.delete({ where: { id } });
    } catch {
      return null;
    }
  }

  // --- PROJECTS ---
  static async getProjects() {
    try {
      const [projects, users] = await Promise.all([
        db.project.findMany({
          include: {
            workScopes: {
              include: {
                tasks: {
                  include: {
                    workLogs: true,
                  },
                },
              },
            },
            projectSites: true,
            groupWorkLogs: true,
          },
          orderBy: { createdAt: 'desc' },
        }),
        db.user.findMany({
          select: { id: true, email: true, displayName: true, firstName: true, lastName: true, photoURL: true },
        }),
      ]);
      const userById = new Map(users.map((u) => [u.id, u]));
      const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
      return projects.map((p) => {
        const normalized = this.normalizeProject(p);
        if (normalized && Array.isArray(normalized.members)) {
          normalized.members = normalized.members.map((m: any) => {
            const u =
              userById.get(m?.uid || m?.id) ||
              (m?.email ? userByEmail.get(String(m.email).toLowerCase()) : undefined);
            if (!u) return m;
            return {
              ...m,
              displayName:
                m.displayName ||
                u.displayName ||
                `${u.firstName || ''} ${u.lastName || ''}`.trim() ||
                u.email,
              photoURL: u.photoURL || m.photoURL || null,
            };
          });
        }
        return normalized;
      });
    } catch (e: any) {
      console.error('getProjects error:', e);
      return [];
    }
  }

  static async getProjectById(id: string) {
    try {
      const project = await db.project.findUnique({
        where: { id },
        include: {
          workScopes: {
            include: {
              tasks: {
                include: {
                  workLogs: true,
                },
              },
            },
          },
          projectSites: true,
          groupWorkLogs: true,
        },
      });
      return this.normalizeProject(project);
    } catch {
      return null;
    }
  }

  static async createProject(data: any) {
    try {
      const payload = { ...data };
      if (payload.id) {
        const existing = await db.project.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateProject(payload.id, payload);
        }
      }

      const incomingWorkScopes = payload.workScopes;
      const incomingSites = payload.projectSites;
      const incomingGroupLogs = payload.groupWorkLogs;

      const projectAllowedKeys = [
        'id', 'name', 'description', 'category', 'startDate', 'clientId', 'clientName',
        'allowMultipleSites', 'siteIds', 'memberUids', 'members',
        'createdAt', 'updatedAt', 'createdByUid', 'createdByName', 'updatedByUid', 'updatedByName',
      ];
      const cleanPayload = this.pickFields(payload, projectAllowedKeys);

      cleanPayload.clientId = await this.ensureClientExists(cleanPayload.clientId, cleanPayload.clientName);
      if (!cleanPayload.clientName) cleanPayload.clientName = 'Client';
      if (!cleanPayload.name) cleanPayload.name = 'Unnamed Project';

      if (cleanPayload.allowMultipleSites !== undefined) {
        cleanPayload.allowMultipleSites = Boolean(cleanPayload.allowMultipleSites);
      }
      if (cleanPayload.siteIds !== undefined) {
        cleanPayload.siteIds = this.toJsonStr(cleanPayload.siteIds, '[]');
      }
      if (cleanPayload.members !== undefined) {
        cleanPayload.members = this.toJsonStr(cleanPayload.members, '[]');
      }
      if (cleanPayload.memberUids !== undefined) {
        cleanPayload.memberUids = this.toJsonStr(cleanPayload.memberUids, '[]');
      }

      const created = await db.project.create({ data: cleanPayload });

      if (Array.isArray(incomingGroupLogs)) {
        for (const gl of incomingGroupLogs) {
          if (!gl) continue;
          const glId = gl.id || `gwl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
          const glUsers = this.toJsonStr(gl.users, '[]');
          const glLoggedTasks = this.toJsonStr(gl.loggedTasks, '[]');
          await db.groupWorkLog.upsert({
            where: { id: glId },
            update: {
              date: gl.date || new Date().toISOString().split('T')[0],
              timeIn: gl.timeIn || '09:00',
              timeOut: gl.timeOut || '17:00',
              hours: Number(gl.hours) || 0,
              users: glUsers,
              loggedTasks: glLoggedTasks,
              createdByUid: gl.createdByUid || null,
            },
            create: {
              id: glId,
              projectId: created.id,
              date: gl.date || new Date().toISOString().split('T')[0],
              timeIn: gl.timeIn || '09:00',
              timeOut: gl.timeOut || '17:00',
              hours: Number(gl.hours) || 0,
              users: glUsers,
              loggedTasks: glLoggedTasks,
              createdByUid: gl.createdByUid || null,
            },
          }).catch(e => console.warn('GroupWorkLog upsert error:', e?.message || e));
        }
      }

      if (Array.isArray(incomingWorkScopes)) {
        for (const ws of incomingWorkScopes) {
          if (!ws || !ws.name) continue;
          const wsId = ws.id || `ws-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
          
          await db.workScope.upsert({
            where: { id: wsId },
            update: {
              name: ws.name,
              description: ws.description || '',
            },
            create: {
              id: wsId,
              projectId: created.id,
              name: ws.name,
              description: ws.description || '',
            },
          }).catch(e => console.warn('WorkScope upsert error:', e?.message || e));

          if (Array.isArray(ws.tasks)) {
            for (const t of ws.tasks) {
              if (!t || !t.name) continue;
              const taskId = t.id || `task-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
              
              const taskPayload = {
                name: t.name,
                priority: t.priority || 'Medium',
                status: t.status || 'To-do',
                dueDate: t.dueDate || '',
                startDate: t.startDate || null,
                minutesPerQty: Number(t.minutesPerQty) || 0,
                quantity: t.quantity != null ? Number(t.quantity) : null,
                quantityDone: t.quantityDone != null ? Number(t.quantityDone) : null,
                notes: t.notes || null,
              };

              await db.task.upsert({
                where: { id: taskId },
                update: taskPayload,
                create: {
                  id: taskId,
                  workScopeId: wsId,
                  ...taskPayload,
                },
              }).catch(e => console.warn('Task upsert error:', e?.message || e));

              if (Array.isArray(t.workLogs)) {
                for (const wl of t.workLogs) {
                  if (!wl) continue;
                  const wlId = wl.id || `wl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
                  await db.workLog.upsert({
                    where: { id: wlId },
                    update: {
                      groupWorkLogId: wl.groupWorkLogId || null,
                      date: wl.date || '',
                      timeIn: wl.timeIn || '',
                      timeOut: wl.timeOut || '',
                      hours: Number(wl.hours) || 0,
                      quantityDone: wl.quantityDone != null ? Number(wl.quantityDone) : null,
                      logStatus: wl.logStatus != null ? String(wl.logStatus) : null,
                      description: wl.description || null,
                    },
                    create: {
                      id: wlId,
                      taskId: taskId,
                      groupWorkLogId: wl.groupWorkLogId || null,
                      date: wl.date || '',
                      timeIn: wl.timeIn || '',
                      timeOut: wl.timeOut || '',
                      hours: Number(wl.hours) || 0,
                      quantityDone: wl.quantityDone != null ? Number(wl.quantityDone) : null,
                      logStatus: wl.logStatus != null ? String(wl.logStatus) : null,
                      description: wl.description || null,
                    },
                  }).catch(e => console.warn('WorkLog upsert error:', e?.message || e));
                }
              }
            }
          }
        }
      }

      if (Array.isArray(incomingSites)) {
        for (const s of incomingSites) {
          if (!s || !s.name) continue;
          const sId = s.id || `site-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
          const sWorkScopes = typeof s.workScopes === 'string' ? s.workScopes : JSON.stringify(s.workScopes || []);
          const sGroupLogs = typeof s.groupWorkLogs === 'string' ? s.groupWorkLogs : JSON.stringify(s.groupWorkLogs || []);

          await db.projectSite.upsert({
            where: { id: sId },
            update: {
              name: s.name,
              description: s.description || '',
              workScopes: sWorkScopes,
              groupWorkLogs: sGroupLogs,
            },
            create: {
              id: sId,
              projectId: created.id,
              name: s.name,
              description: s.description || '',
              workScopes: sWorkScopes,
              groupWorkLogs: sGroupLogs,
            },
          }).catch(e => console.warn('ProjectSite upsert error:', e?.message || e));
        }
      }

      return await this.getProjectById(created.id);
    } catch (e: any) {
      console.warn('DB createProject error:', e?.message || e);
      return null;
    }
  }

  static async updateProject(id: string, data: any) {
    try {
      const incomingWorkScopes = data?.workScopes;
      const incomingSites = data?.projectSites;
      const incomingGroupLogs = data?.groupWorkLogs;

      const projectAllowedUpdateKeys = [
        'name', 'description', 'category', 'startDate', 'clientId', 'clientName',
        'allowMultipleSites', 'siteIds', 'memberUids', 'members',
        'updatedAt', 'createdByUid', 'createdByName', 'updatedByUid', 'updatedByName',
      ];
      const payload = this.pickFields(data, projectAllowedUpdateKeys);

      if (payload.allowMultipleSites !== undefined) {
        payload.allowMultipleSites = Boolean(payload.allowMultipleSites);
      }
      if (payload.siteIds !== undefined) {
        payload.siteIds = this.toJsonStr(payload.siteIds, '[]');
      }

      if (!payload.clientId) {
        delete payload.clientId;
      }

      if (payload.members !== undefined && typeof payload.members !== 'string') {
        payload.members = JSON.stringify(payload.members);
      }
      if (payload.memberUids !== undefined && typeof payload.memberUids !== 'string') {
        payload.memberUids = JSON.stringify(payload.memberUids);
      }

      if (Object.keys(payload).length > 0) {
        await db.project.update({
          where: { id },
          data: payload,
        }).catch(e => console.warn('db.project.update error:', e?.message || e));
      }

      if (Array.isArray(incomingGroupLogs)) {
        const keepIds = incomingGroupLogs.map(gl => gl?.id).filter(Boolean);
        const removedLogs = await db.groupWorkLog.findMany({
          where: { projectId: id, id: { notIn: keepIds } },
          select: { id: true }
        }).catch(() => []);
        
        if (removedLogs.length > 0) {
          const removedIds = removedLogs.map(l => l.id);
          await db.workLog.deleteMany({ where: { groupWorkLogId: { in: removedIds } } }).catch(() => {});
          await db.groupWorkLog.deleteMany({ where: { id: { in: removedIds } } }).catch(() => {});
        }

        for (const gl of incomingGroupLogs) {
          if (!gl) continue;
          const glId = gl.id || `gwl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
          const glUsers = typeof gl.users === 'string' ? gl.users : JSON.stringify(gl.users || []);
          const glLoggedTasks = typeof gl.loggedTasks === 'string' ? gl.loggedTasks : JSON.stringify(gl.loggedTasks || []);

          await db.groupWorkLog.upsert({
            where: { id: glId },
            update: {
              date: gl.date || new Date().toISOString().split('T')[0],
              timeIn: gl.timeIn || '09:00',
              timeOut: gl.timeOut || '17:00',
              hours: Number(gl.hours) || 0,
              users: glUsers,
              loggedTasks: glLoggedTasks,
              createdByUid: gl.createdByUid || null,
            },
            create: {
              id: glId,
              projectId: id,
              date: gl.date || new Date().toISOString().split('T')[0],
              timeIn: gl.timeIn || '09:00',
              timeOut: gl.timeOut || '17:00',
              hours: Number(gl.hours) || 0,
              users: glUsers,
              loggedTasks: glLoggedTasks,
              createdByUid: gl.createdByUid || null,
            },
          }).catch(e => console.warn('GroupWorkLog upsert error:', e?.message || e));
        }
      }

      if (Array.isArray(incomingWorkScopes)) {
        const keepWsIds = incomingWorkScopes.map((ws: any) => ws?.id).filter(Boolean);
        const removedWorkScopes = await db.workScope.findMany({
          where: { projectId: id, id: { notIn: keepWsIds } },
          select: { id: true }
        }).catch(() => []);

        if (removedWorkScopes.length > 0) {
          const removedWsIds = removedWorkScopes.map(ws => ws.id);
          const removedTasks = await db.task.findMany({
            where: { workScopeId: { in: removedWsIds } },
            select: { id: true }
          }).catch(() => []);
          const removedTaskIds = removedTasks.map(t => t.id);
          if (removedTaskIds.length > 0) {
            await db.workLog.deleteMany({ where: { taskId: { in: removedTaskIds } } }).catch(() => {});
            await db.task.deleteMany({ where: { id: { in: removedTaskIds } } }).catch(() => {});
          }
          await db.workScope.deleteMany({ where: { id: { in: removedWsIds } } }).catch(() => {});
        }

        for (const ws of incomingWorkScopes) {
          if (!ws || !ws.name) continue;
          const wsId = ws.id || `ws-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
          
          await db.workScope.upsert({
            where: { id: wsId },
            update: {
              name: ws.name,
              description: ws.description || '',
            },
            create: {
              id: wsId,
              projectId: id,
              name: ws.name,
              description: ws.description || '',
            },
          }).catch(e => console.warn('WorkScope upsert error:', e?.message || e));

          if (Array.isArray(ws.tasks)) {
            const keepTaskIds = ws.tasks.map((t: any) => t?.id).filter(Boolean);
            const removedTasksInWs = await db.task.findMany({
              where: { workScopeId: wsId, id: { notIn: keepTaskIds } },
              select: { id: true }
            }).catch(() => []);
            if (removedTasksInWs.length > 0) {
              const removedTIds = removedTasksInWs.map(t => t.id);
              await db.workLog.deleteMany({ where: { taskId: { in: removedTIds } } }).catch(() => {});
              await db.task.deleteMany({ where: { id: { in: removedTIds } } }).catch(() => {});
            }

            for (const t of ws.tasks) {
              if (!t || !t.name) continue;
              const taskId = t.id || `task-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
              
              const taskPayload = {
                name: t.name,
                priority: t.priority || 'Medium',
                status: t.status || 'To-do',
                dueDate: t.dueDate || '',
                startDate: t.startDate || null,
                minutesPerQty: Number(t.minutesPerQty) || 0,
                quantity: t.quantity != null ? Number(t.quantity) : null,
                quantityDone: t.quantityDone != null ? Number(t.quantityDone) : null,
                notes: t.notes || null,
              };

              await db.task.upsert({
                where: { id: taskId },
                update: taskPayload,
                create: {
                  id: taskId,
                  workScopeId: wsId,
                  ...taskPayload,
                },
              }).catch(e => console.warn('Task upsert error:', e?.message || e));

              if (Array.isArray(t.workLogs)) {
                const keepWorkLogIds = t.workLogs.map((wl: any) => wl?.id).filter(Boolean);
                await db.workLog.deleteMany({
                  where: {
                    taskId: taskId,
                    id: { notIn: keepWorkLogIds }
                  }
                }).catch(() => {});

                for (const wl of t.workLogs) {
                  if (!wl) continue;
                  const wlId = wl.id || `wl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
                  await db.workLog.upsert({
                    where: { id: wlId },
                    update: {
                      groupWorkLogId: wl.groupWorkLogId || null,
                      date: wl.date || '',
                      timeIn: wl.timeIn || '',
                      timeOut: wl.timeOut || '',
                      hours: Number(wl.hours) || 0,
                      quantityDone: wl.quantityDone != null ? Number(wl.quantityDone) : null,
                      logStatus: wl.logStatus != null ? String(wl.logStatus) : null,
                      description: wl.description || null,
                    },
                    create: {
                      id: wlId,
                      taskId: taskId,
                      groupWorkLogId: wl.groupWorkLogId || null,
                      date: wl.date || '',
                      timeIn: wl.timeIn || '',
                      timeOut: wl.timeOut || '',
                      hours: Number(wl.hours) || 0,
                      quantityDone: wl.quantityDone != null ? Number(wl.quantityDone) : null,
                      logStatus: wl.logStatus != null ? String(wl.logStatus) : null,
                      description: wl.description || null,
                    },
                  }).catch(e => console.warn('WorkLog upsert error:', e?.message || e));
                }
              }
            }
          }
        }
      }

      if (Array.isArray(incomingSites)) {
        const keepSiteIds = incomingSites.map((s: any) => s?.id).filter(Boolean);
        await db.projectSite.deleteMany({
          where: { projectId: id, id: { notIn: keepSiteIds } }
        }).catch(() => {});

        for (const s of incomingSites) {
          if (!s || !s.name) continue;
          const sId = s.id || `site-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
          const sWorkScopes = typeof s.workScopes === 'string' ? s.workScopes : JSON.stringify(s.workScopes || []);
          const sGroupLogs = typeof s.groupWorkLogs === 'string' ? s.groupWorkLogs : JSON.stringify(s.groupWorkLogs || []);

          await db.projectSite.upsert({
            where: { id: sId },
            update: {
              name: s.name,
              description: s.description || '',
              workScopes: sWorkScopes,
              groupWorkLogs: sGroupLogs,
            },
            create: {
              id: sId,
              projectId: id,
              name: s.name,
              description: s.description || '',
              workScopes: sWorkScopes,
              groupWorkLogs: sGroupLogs,
            },
          }).catch(e => console.warn('ProjectSite upsert error:', e?.message || e));
        }
      }

      return await this.getProjectById(id);
    } catch (e: any) {
      console.warn('DB updateProject error:', e?.message || e);
      return null;
    }
  }

  static async deleteProject(id: string) {
    try {
      return await db.project.delete({ where: { id } });
    } catch {
      return null;
    }
  }

  // --- TICKETS ---
  static normalizeTicket(t: any) {
    if (!t) return t;
    const item = { ...t };
    if (typeof item.assignedTo === 'string') {
      try { item.assignedTo = JSON.parse(item.assignedTo); } catch { item.assignedTo = []; }
    }
    if (typeof item.assignedToUids === 'string') {
      try { item.assignedToUids = JSON.parse(item.assignedToUids); } catch { item.assignedToUids = []; }
    }
    return item;
  }

  static async getTickets() {
    try {
      const items = await db.ticket.findMany({ orderBy: { createdAt: 'desc' } });
      return items.map(t => this.normalizeTicket(t));
    } catch (e: any) {
      console.error('getTickets error:', e);
      return [];
    }
  }

  private static readonly TICKET_ALLOWED_KEYS = [
    'id', 'title', 'description', 'clientId', 'clientName', 'projectId', 'projectName',
    'status', 'priority', 'submittedByUid', 'submittedByName', 'assignedTo', 'assignedToUids',
    'scheduledDate', 'createdByUid', 'createdByName', 'updatedByUid', 'updatedByName',
    'createdAt', 'updatedAt',
  ];

  static async createTicket(data: any) {
    try {
      const payload = this.pickFields(data, this.TICKET_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.ticket.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateTicket(payload.id, data);
        }
      }

      if (payload.assignedTo !== undefined) {
        payload.assignedTo = this.toJsonStr(payload.assignedTo, '[]');
      }
      if (payload.assignedToUids !== undefined) {
        payload.assignedToUids = this.toJsonStr(payload.assignedToUids, '[]');
      }
      payload.clientId = await this.ensureClientExists(payload.clientId, payload.clientName);
      if (!payload.clientName) payload.clientName = 'Client';
      payload.submittedByUid = await this.ensureUserExists(payload.submittedByUid, payload.submittedByName);
      if (!payload.submittedByName) payload.submittedByName = 'User';
      if (!payload.title) payload.title = 'Ticket';
      if (payload.description === undefined || payload.description === null) payload.description = '';

      const created = await db.ticket.create({ data: payload });
      return this.normalizeTicket(created);
    } catch (e: any) {
      console.warn('DB createTicket error:', e?.message || e);
      return null;
    }
  }

  static async updateTicket(id: string, data: any) {
    try {
      const payload = this.pickFields(data, this.TICKET_ALLOWED_KEYS.filter(k => k !== 'id'));

      if (payload.assignedTo !== undefined) {
        payload.assignedTo = this.toJsonStr(payload.assignedTo, '[]');
      }
      if (payload.assignedToUids !== undefined) {
        payload.assignedToUids = this.toJsonStr(payload.assignedToUids, '[]');
      }

      const updated = await db.ticket.update({ where: { id }, data: payload });
      return this.normalizeTicket(updated);
    } catch (e: any) {
      console.warn('DB updateTicket error:', e?.message || e);
      return null;
    }
  }

  // --- AMC ---
  static async getAMCs() {
    try {
      const items = await db.aMC.findMany({ orderBy: { createdAt: 'desc' } });
      return items.map(amc => this.normalizeAMC(amc));
    } catch (e: any) {
      console.error('getAMCs error:', e);
      return [];
    }
  }

  private static readonly AMC_ALLOWED_KEYS = [
    'id', 'name', 'clientId', 'clientName', 'amcType', 'siteType', 'mccId',
    'totalCamera', 'totalNVR', 'startDate', 'endDate', 'contractValue', 'details',
    'status', 'entityStatus', 'ppmFrequency', 'ppmVisits', 'memberUids',
    'updatedByUid', 'createdAt', 'updatedAt',
  ];

  static async createAMC(data: any) {
    try {
      const payload = this.pickFields(data, this.AMC_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.aMC.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateAMC(payload.id, data);
        }
      }
      payload.clientId = await this.ensureClientExists(payload.clientId, payload.clientName);
      if (!payload.clientName) payload.clientName = 'Client';
      if (!payload.name) payload.name = payload.clientName;
      if (!payload.amcType) payload.amcType = 'Standard';
      if (!payload.startDate) payload.startDate = '';
      if (!payload.endDate) payload.endDate = '';
      if (payload.contractValue !== undefined) payload.contractValue = Number(payload.contractValue) || 0;
      if (payload.ppmFrequency !== undefined) payload.ppmFrequency = Number(payload.ppmFrequency) || 1;
      if (payload.totalCamera != null) payload.totalCamera = Number(payload.totalCamera);
      if (payload.totalNVR != null) payload.totalNVR = Number(payload.totalNVR);
      if (payload.ppmVisits !== undefined) {
        payload.ppmVisits = this.toJsonStr(payload.ppmVisits, '[]');
      }
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      const created = await db.aMC.create({ data: payload });
      return this.normalizeAMC(created);
    } catch (e: any) {
      console.warn('DB createAMC error:', e?.message || e);
      return null;
    }
  }

  static async updateAMC(id: string, data: any) {
    try {
      const payload = this.pickFields(data, this.AMC_ALLOWED_KEYS.filter(k => k !== 'id'));
      if (payload.contractValue !== undefined) payload.contractValue = Number(payload.contractValue) || 0;
      if (payload.ppmFrequency !== undefined) payload.ppmFrequency = Number(payload.ppmFrequency) || 1;
      if (payload.totalCamera != null) payload.totalCamera = Number(payload.totalCamera);
      if (payload.totalNVR != null) payload.totalNVR = Number(payload.totalNVR);
      if (payload.ppmVisits !== undefined) {
        payload.ppmVisits = this.toJsonStr(payload.ppmVisits, '[]');
      }
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      const updated = await db.aMC.update({ where: { id }, data: payload });
      return this.normalizeAMC(updated);
    } catch (e: any) {
      console.warn('DB updateAMC error:', e?.message || e);
      return null;
    }
  }

  // --- INSPECTIONS ---
  static async getInspections() {
    try {
      const items = await db.inspection.findMany({ orderBy: { createdAt: 'desc' } });
      return items.map(insp => this.normalizeInspection(insp));
    } catch (e: any) {
      console.error('getInspections error:', e);
      return [];
    }
  }

  private static readonly INSPECTION_ALLOWED_KEYS = [
    'id', 'title', 'siteId', 'siteName', 'clientId', 'date', 'status', 'result',
    'inspectionType', 'admccInspectorName', 'admccInspectorMobile',
    'inspectors', 'inspectorUids', 'items', 'summary',
    'createdAt', 'updatedAt', 'createdByUid', 'createdByName', 'updatedByUid', 'updatedByName',
  ];

  static async createInspection(data: any) {
    try {
      const merged = { ...data };
      if (!merged.inspectors && merged.members) {
        merged.inspectors = merged.members;
      }
      // Preserve legacy single inspectorUid/inspectorName if inspectorUids is empty
      if (merged.inspectorUid) {
        const uids = this.parseJsonIfNeeded(merged.inspectorUids, []);
        if (Array.isArray(uids) && !uids.includes(merged.inspectorUid)) {
          uids.push(merged.inspectorUid);
          merged.inspectorUids = uids;
        }
        const insps = this.parseJsonIfNeeded(merged.inspectors, []);
        if (Array.isArray(insps) && !insps.some((i: any) => i?.uid === merged.inspectorUid)) {
          insps.push({ uid: merged.inspectorUid, displayName: merged.inspectorName || 'Inspector' });
          merged.inspectors = insps;
        }
      }

      const payload = this.pickFields(merged, this.INSPECTION_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.inspection.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateInspection(payload.id, data);
        }
      }

      if (!payload.title) payload.title = payload.siteName || 'Inspection';
      if (!payload.siteId) payload.siteId = payload.title || 'default-site';
      if (!payload.siteName) payload.siteName = payload.title || 'Default Site';
      if (!payload.date) payload.date = new Date().toISOString().split('T')[0];

      if (payload.inspectors !== undefined) {
        payload.inspectors = this.toJsonStr(payload.inspectors, '[]');
      }
      if (payload.inspectorUids !== undefined) {
        payload.inspectorUids = this.toJsonStr(payload.inspectorUids, '[]');
      }
      if (payload.items !== undefined) {
        payload.items = this.toJsonStr(payload.items, '[]');
      }
      const created = await db.inspection.create({ data: payload });
      return this.normalizeInspection(created);
    } catch (e: any) {
      console.warn('DB createInspection error:', e?.message || e);
      return null;
    }
  }

  static async updateInspection(id: string, data: any) {
    try {
      const merged = { ...data };
      if (!merged.inspectors && merged.members) {
        merged.inspectors = merged.members;
      }
      const payload = this.pickFields(merged, this.INSPECTION_ALLOWED_KEYS.filter(k => k !== 'id'));

      if (payload.inspectors !== undefined) {
        payload.inspectors = this.toJsonStr(payload.inspectors, '[]');
      }
      if (payload.inspectorUids !== undefined) {
        payload.inspectorUids = this.toJsonStr(payload.inspectorUids, '[]');
      }
      if (payload.items !== undefined) {
        payload.items = this.toJsonStr(payload.items, '[]');
      }
      const updated = await db.inspection.update({ where: { id }, data: payload });
      return this.normalizeInspection(updated);
    } catch (e: any) {
      console.warn('DB updateInspection error:', e?.message || e);
      return null;
    }
  }

  // --- MEETINGS ---
  static async getMeetings() {
    try {
      const items = await db.meeting.findMany({
        include: { meetingMembers: true },
        orderBy: { createdAt: 'desc' },
      });
      return items.map(m => this.normalizeMeeting(m));
    } catch (e: any) {
      console.error('getMeetings error:', e);
      return [];
    }
  }

  static async getMeetingById(id: string) {
    try {
      const item = await db.meeting.findUnique({
        where: { id },
        include: { meetingMembers: true },
      });
      return this.normalizeMeeting(item);
    } catch {
      return null;
    }
  }

  private static readonly MEETING_ALLOWED_KEYS = [
    'id', 'title', 'clientId', 'clientName', 'projectId', 'projectName',
    'date', 'time', 'notes', 'minutes', 'status', 'members', 'memberUids',
    'rescheduledDate', 'rescheduledTime', 'meetingType', 'meetingLink',
    'mapLocation', 'concernPerson', 'contactNumber', 'latitude', 'longitude', 'createdAt',
  ];

  static async createMeeting(data: any) {
    try {
      const payload = this.pickFields(data, this.MEETING_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.meeting.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateMeeting(payload.id, data);
        }
      }
      if (!payload.title) payload.title = 'Meeting';
      if (!payload.date) payload.date = new Date().toISOString().split('T')[0];
      if (!payload.time) payload.time = '09:00';
      if (payload.members !== undefined) {
        payload.members = this.toJsonStr(payload.members, '[]');
      }
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      const created = await db.meeting.create({ data: payload });
      return this.normalizeMeeting(created);
    } catch (e: any) {
      console.warn('DB createMeeting error:', e?.message || e);
      return null;
    }
  }

  static async updateMeeting(id: string, data: any) {
    try {
      const payload = this.pickFields(data, this.MEETING_ALLOWED_KEYS.filter(k => k !== 'id'));
      if (payload.members !== undefined) {
        payload.members = this.toJsonStr(payload.members, '[]');
      }
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      const updated = await db.meeting.update({ where: { id }, data: payload });
      return this.normalizeMeeting(updated);
    } catch (e: any) {
      console.warn('DB updateMeeting error:', e?.message || e);
      return null;
    }
  }

  // --- TROUBLESHOOTING ---
  static async getTroubleshootings() {
    try {
      const swept = await ensureStaleRecordsAutoDeleted();
      if (swept.generalTasks > 0) this.invalidateCache('generalTasks');
      if (swept.siteVisits > 0) this.invalidateCache('site-visits');
      const items = await db.troubleshooting.findMany({ orderBy: { createdAt: 'desc' } });
      return items.map(ts => this.normalizeTroubleshooting(ts));
    } catch (e: any) {
      console.error('getTroubleshootings error:', e);
      return [];
    }
  }

  static async getTroubleshootingById(id: string) {
    try {
      const item = await db.troubleshooting.findUnique({ where: { id } });
      return this.normalizeTroubleshooting(item);
    } catch {
      return null;
    }
  }

  private static readonly TROUBLESHOOTING_ALLOWED_KEYS = [
    'id', 'title', 'clientId', 'clientName', 'concernPerson', 'contactNumber',
    'projectId', 'projectName', 'sessionDate', 'date', 'timeIn', 'timeOut',
    'issueNotes', 'resolvedSummary', 'status', 'members', 'memberUids',
    'assistanceUids', 'assistanceName', 'assistanceUid', 'supportType',
    'clientRepresentativeName', 'clientSignature',
    'createdByUid', 'createdByName', 'updatedByUid', 'updatedByName',
    'createdAt', 'updatedAt',
  ];

  static async createTroubleshooting(data: any) {
    try {
      const merged = { ...data };
      if (!merged.issueNotes && merged.notes) merged.issueNotes = merged.notes;
      if (!merged.resolvedSummary && merged.resolution) merged.resolvedSummary = merged.resolution;

      const payload = this.pickFields(merged, this.TROUBLESHOOTING_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.troubleshooting.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateTroubleshooting(payload.id, data);
        }
      }
      if (!payload.title) payload.title = 'Troubleshooting';
      if (!payload.date) payload.date = payload.sessionDate || new Date().toISOString().split('T')[0];
      if (!payload.timeIn) payload.timeIn = '09:00';
      if (payload.members !== undefined) {
        payload.members = this.toJsonStr(payload.members, '[]');
      }
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      if (payload.assistanceUids !== undefined) {
        payload.assistanceUids = this.toJsonStr(payload.assistanceUids, '[]');
      }
      const created = await db.troubleshooting.create({ data: payload });
      return this.normalizeTroubleshooting(created);
    } catch (e: any) {
      console.warn('DB createTroubleshooting error:', e?.message || e);
      return null;
    }
  }

  static async updateTroubleshooting(id: string, data: any) {
    try {
      const merged = { ...data };
      if (!merged.issueNotes && merged.notes) merged.issueNotes = merged.notes;
      if (!merged.resolvedSummary && merged.resolution) merged.resolvedSummary = merged.resolution;

      const payload = this.pickFields(merged, this.TROUBLESHOOTING_ALLOWED_KEYS.filter(k => k !== 'id'));
      if (payload.members !== undefined) {
        payload.members = this.toJsonStr(payload.members, '[]');
      }
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      if (payload.assistanceUids !== undefined) {
        payload.assistanceUids = this.toJsonStr(payload.assistanceUids, '[]');
      }
      const updated = await db.troubleshooting.update({ where: { id }, data: payload });
      return this.normalizeTroubleshooting(updated);
    } catch (e: any) {
      console.warn('DB updateTroubleshooting error:', e?.message || e);
      return null;
    }
  }

  // --- GENERAL TASKS ---
  static async getGeneralTasks() {
    try {
      const swept = await ensureStaleRecordsAutoDeleted();
      if (swept.troubleshooting > 0) this.invalidateCache('troubleshooting');
      if (swept.siteVisits > 0) this.invalidateCache('site-visits');
      const items = await db.generalTask.findMany({
        include: { members: true },
        orderBy: { createdAt: 'desc' },
      });
      return items.map(gt => this.normalizeGeneralTask(gt));
    } catch (e: any) {
      console.error('getGeneralTasks error:', e);
      return [];
    }
  }

  static async getGeneralTaskById(id: string) {
    try {
      const item = await db.generalTask.findUnique({
        where: { id },
        include: { members: true },
      });
      return this.normalizeGeneralTask(item);
    } catch {
      return null;
    }
  }

  private static readonly GENERAL_TASK_ALLOWED_KEYS = [
    'id', 'title', 'description', 'clientId', 'clientName', 'projectId', 'projectName',
    'status', 'priority', 'taskDate', 'dueDate', 'timeIn', 'timeOut',
    'memberUids', 'assistance', 'assistanceUids',
    'createdByUid', 'createdByName', 'updatedByUid', 'updatedByName',
    'createdAt', 'updatedAt',
  ];

  static async createGeneralTask(data: any) {
    try {
      const merged = { ...data };
      if ((!merged.memberUids || (Array.isArray(merged.memberUids) && merged.memberUids.length === 0)) && merged.assignedToUids) {
        merged.memberUids = merged.assignedToUids;
      }

      const payload = this.pickFields(merged, this.GENERAL_TASK_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.generalTask.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateGeneralTask(payload.id, data);
        }
      }
      if (!payload.title) payload.title = 'Task';
      if (payload.description === undefined || payload.description === null) payload.description = '';
      if (!payload.dueDate) payload.dueDate = payload.taskDate || new Date().toISOString().split('T')[0];

      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      if (payload.assistance !== undefined) {
        payload.assistance = this.toJsonStr(payload.assistance, '[]');
      }
      if (payload.assistanceUids !== undefined) {
        payload.assistanceUids = this.toJsonStr(payload.assistanceUids, '[]');
      }
      const created = await db.generalTask.create({ data: payload });
      if (Array.isArray(data?.members) && data.members.length > 0) {
        const seen = new Set<string>();
        const memberRows = data.members
          .map((m: any) => ({
            generalTaskId: created.id,
            userId: String(m?.uid || m?.userId || m?.id || '').trim(),
            displayName: String(m?.displayName || m?.email || 'User'),
            role: String(m?.role || 'viewer'),
          }))
          .filter((m: any) => {
            if (!m.userId || seen.has(m.userId)) return false;
            seen.add(m.userId);
            return true;
          });
        if (memberRows.length > 0) {
          await db.generalTaskMember.createMany({ data: memberRows }).catch(() => {});
        }
      }
      const createdWithMembers = await db.generalTask.findUnique({
        where: { id: created.id },
        include: { members: true },
      });
      return this.normalizeGeneralTask(createdWithMembers || created);
    } catch (e: any) {
      console.warn('DB createGeneralTask error:', e?.message || e);
      return null;
    }
  }

  static async updateGeneralTask(id: string, data: any) {
    try {
      const merged = { ...data };
      if ((!merged.memberUids || (Array.isArray(merged.memberUids) && merged.memberUids.length === 0)) && merged.assignedToUids) {
        merged.memberUids = merged.assignedToUids;
      }

      const payload = this.pickFields(merged, this.GENERAL_TASK_ALLOWED_KEYS.filter(k => k !== 'id'));
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      if (payload.assistance !== undefined) {
        payload.assistance = this.toJsonStr(payload.assistance, '[]');
      }
      if (payload.assistanceUids !== undefined) {
        payload.assistanceUids = this.toJsonStr(payload.assistanceUids, '[]');
      }

      if (Array.isArray(data?.members)) {
        await db.generalTaskMember.deleteMany({ where: { generalTaskId: id } });
        const seen = new Set<string>();
        const memberRows = data.members
          .map((m: any) => ({
            generalTaskId: id,
            userId: String(m?.uid || m?.userId || m?.id || '').trim(),
            displayName: String(m?.displayName || m?.email || 'User'),
            role: String(m?.role || 'viewer'),
          }))
          .filter((m: any) => {
            if (!m.userId || seen.has(m.userId)) return false;
            seen.add(m.userId);
            return true;
          });
        if (memberRows.length > 0) {
          await db.generalTaskMember.createMany({ data: memberRows });
        }
      }

      const updated = await db.generalTask.update({
        where: { id },
        data: payload,
        include: { members: true },
      });
      return this.normalizeGeneralTask(updated);
    } catch (e: any) {
      console.warn('DB updateGeneralTask error:', e?.message || e);
      return null;
    }
  }

  // --- SITE VISITS ---
  static async getSiteVisits() {
    try {
      const swept = await ensureStaleRecordsAutoDeleted();
      if (swept.generalTasks > 0) this.invalidateCache('generalTasks');
      if (swept.troubleshooting > 0) this.invalidateCache('troubleshooting');
      const items = await db.siteVisit.findMany({ orderBy: { createdAt: 'desc' } });
      return items.map(sv => this.normalizeSiteVisit(sv));
    } catch (e: any) {
      console.error('getSiteVisits error:', e);
      return [];
    }
  }

  static async getSiteVisitById(id: string) {
    try {
      const item = await db.siteVisit.findUnique({ where: { id } });
      return this.normalizeSiteVisit(item);
    } catch {
      return null;
    }
  }

  private static readonly SITE_VISIT_ALLOWED_KEYS = [
    'id', 'title', 'clientId', 'clientName', 'projectId', 'projectName',
    'date', 'time', 'notes', 'status', 'members', 'memberUids',
    'latitude', 'longitude', 'mapLocation', 'createdAt',
  ];

  static async createSiteVisit(data: any) {
    try {
      const merged = { ...data };
      if (merged.dateTime && typeof merged.dateTime === 'string') {
        const parts = merged.dateTime.split('T');
        if (!merged.date) merged.date = parts[0] || new Date().toISOString().split('T')[0];
        if (!merged.time) merged.time = parts[1] || '09:00';
      }

      const payload = this.pickFields(merged, this.SITE_VISIT_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.siteVisit.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateSiteVisit(payload.id, data);
        }
      }

      if (!payload.title) payload.title = 'Site Visit';
      if (!payload.date) payload.date = new Date().toISOString().split('T')[0];
      if (!payload.time) payload.time = '09:00';

      if (payload.members !== undefined) {
        payload.members = this.toJsonStr(payload.members, '[]');
      }
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      const created = await db.siteVisit.create({ data: payload });
      return this.normalizeSiteVisit(created);
    } catch (e: any) {
      console.warn('DB createSiteVisit error:', e?.message || e);
      return null;
    }
  }

  static async updateSiteVisit(id: string, data: any) {
    try {
      const merged = { ...data };
      if (merged.dateTime && typeof merged.dateTime === 'string') {
        const parts = merged.dateTime.split('T');
        if (!merged.date) merged.date = parts[0];
        if (!merged.time) merged.time = parts[1] || '09:00';
      }

      const payload = this.pickFields(merged, this.SITE_VISIT_ALLOWED_KEYS.filter(k => k !== 'id'));
      if (payload.members !== undefined) {
        payload.members = this.toJsonStr(payload.members, '[]');
      }
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      const updated = await db.siteVisit.update({ where: { id }, data: payload });
      return this.normalizeSiteVisit(updated);
    } catch (e: any) {
      console.warn('DB updateSiteVisit error:', e?.message || e);
      return null;
    }
  }

  // --- APPOINTMENTS ---
  static async getAppointments() {
    try {
      const items = await db.appointment.findMany({ orderBy: { createdAt: 'desc' } });
      return items.map(app => this.normalizeAppointment(app));
    } catch (e: any) {
      console.error('getAppointments error:', e);
      return [];
    }
  }

  static async getAppointmentById(id: string) {
    try {
      const item = await db.appointment.findUnique({ where: { id } });
      return this.normalizeAppointment(item);
    } catch {
      return null;
    }
  }

  private static readonly APPOINTMENT_ALLOWED_KEYS = [
    'id', 'title', 'clientId', 'clientName', 'projectId', 'projectName',
    'date', 'time', 'notes', 'status', 'members', 'memberUids',
    'rescheduledDate', 'rescheduledTime', 'createdAt',
  ];

  static async createAppointment(data: any) {
    try {
      const payload = this.pickFields(data, this.APPOINTMENT_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.appointment.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateAppointment(payload.id, data);
        }
      }
      if (!payload.title) payload.title = 'Appointment';
      if (!payload.date) payload.date = new Date().toISOString().split('T')[0];
      if (!payload.time) payload.time = '09:00';
      if (payload.members !== undefined) {
        payload.members = this.toJsonStr(payload.members, '[]');
      }
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      const created = await db.appointment.create({ data: payload });
      return this.normalizeAppointment(created);
    } catch (e: any) {
      console.warn('DB createAppointment error:', e?.message || e);
      return null;
    }
  }

  static async updateAppointment(id: string, data: any) {
    try {
      const payload = this.pickFields(data, this.APPOINTMENT_ALLOWED_KEYS.filter(k => k !== 'id'));
      if (payload.members !== undefined) {
        payload.members = this.toJsonStr(payload.members, '[]');
      }
      if (payload.memberUids !== undefined) {
        payload.memberUids = this.toJsonStr(payload.memberUids, '[]');
      }
      const updated = await db.appointment.update({ where: { id }, data: payload });
      return this.normalizeAppointment(updated);
    } catch (e: any) {
      console.warn('DB updateAppointment error:', e?.message || e);
      return null;
    }
  }

  // --- SCHEDULES ---
  static async getSchedules() {
    try {
      const items = await db.schedule.findMany({ orderBy: { createdAt: 'desc' } });
      return items.map(s => this.normalizeSchedule(s));
    } catch (e: any) {
      console.error('getSchedules error:', e);
      return [];
    }
  }

  static async getScheduleById(idOrDate: string) {
    try {
      const item = await db.schedule.findFirst({
        where: { OR: [{ id: idOrDate }, { date: idOrDate }] }
      });
      return this.normalizeSchedule(item);
    } catch {
      return null;
    }
  }

  private static deepMergeScheduleRecord(existingObj: any, incomingObj: any) {
    const result: Record<string, any> = {};
    if (existingObj && typeof existingObj === 'object') {
      for (const [cat, val] of Object.entries(existingObj)) {
        result[cat] = val && typeof val === 'object' && !Array.isArray(val) ? { ...(val as any) } : val;
      }
    }
    if (incomingObj && typeof incomingObj === 'object') {
      for (const [cat, val] of Object.entries(incomingObj)) {
        if (val && typeof val === 'object' && !Array.isArray(val) && result[cat] && typeof result[cat] === 'object' && !Array.isArray(result[cat])) {
          result[cat] = { ...result[cat], ...(val as any) };
        } else {
          result[cat] = val;
        }
      }
    }
    return result;
  }

  static async createSchedule(data: any) {
    try {
      const dateVal = data?.date || data?.id || new Date().toISOString().split('T')[0];
      const idVal = data?.id || dateVal;

      const existing = await db.schedule.findFirst({
        where: { OR: [{ id: idVal }, { date: dateVal }] }
      }).catch(() => null);
      if (existing) {
        return await this.updateSchedule(existing.id, data);
      }

      const cleanPayload: any = {
        id: idVal,
        date: dateVal,
        createdBy: typeof data?.createdBy === 'string'
          ? data.createdBy
          : JSON.stringify(data?.createdBy || {}),
        assignments: typeof data?.assignments === 'string'
          ? data.assignments
          : JSON.stringify(data?.assignments || {}),
        times: typeof data?.times === 'string'
          ? data.times
          : JSON.stringify(data?.times || {}),
        notes: typeof data?.notes === 'string'
          ? data.notes
          : JSON.stringify(data?.notes || {}),
        offDayUids: typeof data?.offDayUids === 'string'
          ? data.offDayUids
          : JSON.stringify(data?.offDayUids || []),
        dayInLieuUids: typeof data?.dayInLieuUids === 'string'
          ? data.dayInLieuUids
          : JSON.stringify(data?.dayInLieuUids || []),
        restDaySwapUids: typeof data?.restDaySwapUids === 'string'
          ? data.restDaySwapUids
          : JSON.stringify(data?.restDaySwapUids || []),
        offDayNote: data?.offDayNote ?? null,
      };
      const parsedCreatedAt = this.toValidDate(data?.createdAt);
      if (parsedCreatedAt) cleanPayload.createdAt = parsedCreatedAt;

      const created = await db.schedule.create({ data: cleanPayload });
      return this.normalizeSchedule(created);
    } catch (e: any) {
      console.warn('DB createSchedule error:', e?.message || e);
      return null;
    }
  }

  static async updateSchedule(idOrDate: string, data: any) {
    try {
      const existing = await db.schedule.findFirst({
        where: { OR: [{ id: idOrDate }, { date: idOrDate }] }
      });

      if (!existing) {
        return await this.createSchedule({
          ...data,
          id: idOrDate,
          date: data?.date || idOrDate,
        });
      }

      const existingNorm = this.normalizeSchedule(existing);
      const cleanPayload: any = {};

      if (data?.date !== undefined) {
        cleanPayload.date = data.date;
      }
      if (data?.assignments !== undefined) {
        const incoming = typeof data.assignments === 'string'
          ? this.parseJsonIfNeeded(data.assignments, {})
          : data.assignments;
        cleanPayload.assignments = JSON.stringify(
          this.deepMergeScheduleRecord(existingNorm.assignments, incoming)
        );
      }
      if (data?.times !== undefined) {
        const incoming = typeof data.times === 'string'
          ? this.parseJsonIfNeeded(data.times, {})
          : data.times;
        cleanPayload.times = JSON.stringify(
          this.deepMergeScheduleRecord(existingNorm.times, incoming)
        );
      }
      if (data?.notes !== undefined) {
        const incoming = typeof data.notes === 'string'
          ? this.parseJsonIfNeeded(data.notes, {})
          : data.notes;
        cleanPayload.notes = JSON.stringify(
          this.deepMergeScheduleRecord(existingNorm.notes, incoming)
        );
      }
      if (data?.createdBy !== undefined) {
        cleanPayload.createdBy = typeof data.createdBy === 'string'
          ? data.createdBy
          : JSON.stringify(data.createdBy);
      }
      if (data?.offDayUids !== undefined) {
        cleanPayload.offDayUids = typeof data.offDayUids === 'string'
          ? data.offDayUids
          : JSON.stringify(data.offDayUids);
      }
      if (data?.dayInLieuUids !== undefined) {
        cleanPayload.dayInLieuUids = typeof data.dayInLieuUids === 'string'
          ? data.dayInLieuUids
          : JSON.stringify(data.dayInLieuUids);
      }
      if (data?.restDaySwapUids !== undefined) {
        cleanPayload.restDaySwapUids = typeof data.restDaySwapUids === 'string'
          ? data.restDaySwapUids
          : JSON.stringify(data.restDaySwapUids);
      }
      if (data?.offDayNote !== undefined) {
        cleanPayload.offDayNote = data.offDayNote;
      }

      const updated = await db.schedule.update({ where: { id: existing.id }, data: cleanPayload });
      return this.normalizeSchedule(updated);
    } catch (e: any) {
      console.warn('DB updateSchedule error:', e?.message || e);
      return null;
    }
  }

  // --- ENQUIRIES ---
  static async getEnquiries() {
    try {
      return await db.enquiry.findMany({ orderBy: { createdAt: 'desc' } });
    } catch (e: any) {
      console.error('getEnquiries error:', e);
      return [];
    }
  }

  private static readonly ENQUIRY_ALLOWED_KEYS = [
    'id', 'title', 'description', 'prospectName', 'companyName', 'email', 'phone',
    'assignedToUid', 'assignedToName', 'status', 'priority', 'notes', 'createdAt',
  ];

  static async createEnquiry(data: any) {
    try {
      const payload = this.pickFields(data, this.ENQUIRY_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.enquiry.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateEnquiry(payload.id, data);
        }
      }
      if (!payload.title) payload.title = 'Enquiry';
      if (!payload.prospectName) payload.prospectName = payload.companyName || 'Prospect';
      return await db.enquiry.create({ data: payload });
    } catch (e: any) {
      console.warn('DB createEnquiry error:', e?.message || e);
      return null;
    }
  }

  static async updateEnquiry(id: string, data: any) {
    try {
      const payload = this.pickFields(data, this.ENQUIRY_ALLOWED_KEYS.filter(k => k !== 'id'));
      return await db.enquiry.update({ where: { id }, data: payload });
    } catch (e: any) {
      console.warn('DB updateEnquiry error:', e?.message || e);
      return null;
    }
  }

  // --- SALES COMPANIES / LEADS ---
  static async getSalesCompanies() {
    try {
      return await db.salesCompany.findMany({ orderBy: { createdAt: 'desc' } });
    } catch (e: any) {
      console.error('getSalesCompanies error:', e);
      return [];
    }
  }

  private static readonly SALES_COMPANY_ALLOWED_KEYS = [
    'id', 'clientName', 'name', 'email', 'phone', 'address', 'website', 'sector',
    'primaryContactName', 'primaryContactDesignation', 'primaryContactPhone', 'primaryContactEmail',
    'secondaryContactName', 'secondaryContactDesignation', 'secondaryContactPhone', 'secondaryContactEmail',
    'notes', 'createdAt',
  ];

  static async createSalesCompany(data: any) {
    try {
      const payload = this.pickFields(data, this.SALES_COMPANY_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.salesCompany.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateSalesCompany(payload.id, data);
        }
      }
      if (!payload.name) payload.name = payload.clientName || 'Company';
      if (!payload.clientName) payload.clientName = payload.name;
      return await db.salesCompany.create({ data: payload });
    } catch (e: any) {
      console.warn('DB createSalesCompany error:', e?.message || e);
      return null;
    }
  }

  static async updateSalesCompany(id: string, data: any) {
    try {
      const payload = this.pickFields(data, this.SALES_COMPANY_ALLOWED_KEYS.filter(k => k !== 'id'));
      return await db.salesCompany.update({ where: { id }, data: payload });
    } catch (e: any) {
      console.warn('DB updateSalesCompany error:', e?.message || e);
      return null;
    }
  }

  // --- FOLLOW UPS ---
  static async getFollowUps() {
    try {
      return await db.followUp.findMany({ orderBy: { createdAt: 'desc' } });
    } catch (e: any) {
      console.error('getFollowUps error:', e);
      return [];
    }
  }

  private static readonly FOLLOW_UP_ALLOWED_KEYS = [
    'id', 'title', 'type', 'status', 'clientResponse', 'leadId', 'leadName',
    'companyName', 'enquiryId', 'enquiryTitle', 'assignedToUid', 'assignedToName',
    'notes', 'createdAt', 'updatedAt',
  ];

  static async createFollowUp(data: any) {
    try {
      const payload = this.pickFields(data, this.FOLLOW_UP_ALLOWED_KEYS);
      if (payload.id) {
        const existing = await db.followUp.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          return await this.updateFollowUp(payload.id, data);
        }
      }
      if (!payload.title) payload.title = payload.enquiryTitle || 'Follow-Up';
      if (!payload.type) payload.type = 'Call';
      if (!payload.assignedToUid) payload.assignedToUid = '';
      if (!payload.assignedToName) payload.assignedToName = '';
      return await db.followUp.create({ data: payload });
    } catch (e: any) {
      console.warn('DB createFollowUp error:', e?.message || e);
      return null;
    }
  }

  static async updateFollowUp(id: string, data: any) {
    try {
      const payload = this.pickFields(data, this.FOLLOW_UP_ALLOWED_KEYS.filter(k => k !== 'id'));
      return await db.followUp.update({ where: { id }, data: payload });
    } catch (e: any) {
      console.warn('DB updateFollowUp error:', e?.message || e);
      return null;
    }
  }

  // --- SITE DETAILS ---
  static async getSiteDetails() {
    try {
      const items = await db.siteDetail.findMany({
        include: { cameras: true, nvrs: true, otherDevices: true },
        orderBy: { createdAt: 'desc' },
      });
      return items.map((item) => this.normalizeSiteDetail(item));
    } catch (e: any) {
      console.error('getSiteDetails error:', e);
      return [];
    }
  }

  static async getSiteDetailById(id: string) {
    try {
      const item = await db.siteDetail.findUnique({
        where: { id },
        include: { cameras: true, nvrs: true, otherDevices: true },
      });
      return this.normalizeSiteDetail(item);
    } catch (e: any) {
      console.error('getSiteDetailById error:', e);
      return null;
    }
  }

  private static readonly SITE_DETAIL_ALLOWED_KEYS = [
    'id', 'name', 'clientId', 'clientName', 'projectId', 'projectName',
    'address', 'latitude', 'longitude', 'contactPerson', 'contactPhone', 'notes',
    'mccId', 'totalCameras', 'totalNvrs', 'siteType', 'amcType',
    'entityStatus', 'verificationStatus', 'operationalStatus',
    'attachments', 'workScopes', 'groupWorkLogs', 'createdAt',
  ];

  static async createSiteDetail(data: any) {
    try {
      const payload = this.pickFields(data, this.SITE_DETAIL_ALLOWED_KEYS);
      if (payload.workScopes !== undefined) payload.workScopes = this.toJsonStr(payload.workScopes, '[]');
      if (payload.attachments !== undefined) payload.attachments = this.toJsonStr(payload.attachments, '[]');
      if (payload.groupWorkLogs !== undefined) payload.groupWorkLogs = this.toJsonStr(payload.groupWorkLogs, '[]');
      if (payload.totalCameras != null) payload.totalCameras = Number(payload.totalCameras);
      if (payload.totalNvrs != null) payload.totalNvrs = Number(payload.totalNvrs);

      if (payload.id) {
        const existing = await db.siteDetail.findUnique({ where: { id: payload.id } }).catch(() => null);
        if (existing) {
          const updateData = { ...payload };
          delete updateData.id;
          const updated = await db.siteDetail.update({ where: { id: payload.id }, data: updateData });
          return this.normalizeSiteDetail(updated);
        }
      }
      payload.clientId = await this.ensureClientExists(payload.clientId, payload.clientName);
      if (!payload.clientName) payload.clientName = 'Client';
      if (!payload.name) payload.name = payload.clientName;
      const created = await db.siteDetail.create({ data: payload });
      return this.normalizeSiteDetail(created);
    } catch (e: any) {
      console.warn('DB createSiteDetail error:', e?.message || e);
      return null;
    }
  }

  static async updateSiteDetail(id: string, data: any) {
    try {
      const payload = this.pickFields(data, this.SITE_DETAIL_ALLOWED_KEYS.filter(k => k !== 'id'));
      if (payload.workScopes !== undefined) payload.workScopes = this.toJsonStr(payload.workScopes, '[]');
      if (payload.attachments !== undefined) payload.attachments = this.toJsonStr(payload.attachments, '[]');
      if (payload.groupWorkLogs !== undefined) payload.groupWorkLogs = this.toJsonStr(payload.groupWorkLogs, '[]');
      if (payload.totalCameras != null) payload.totalCameras = Number(payload.totalCameras);
      if (payload.totalNvrs != null) payload.totalNvrs = Number(payload.totalNvrs);
      const updated = await db.siteDetail.update({ where: { id }, data: payload });
      return this.normalizeSiteDetail(updated);
    } catch (e: any) {
      console.warn('DB updateSiteDetail error:', e?.message || e);
      return null;
    }
  }

  private static readonly COLLECTION_CACHE_TTL = 500;

  private static get collectionCache(): Map<string, { data: any; ts: number }> {
    const g = globalThis as any;
    if (!g.__crestCollectionCache) g.__crestCollectionCache = new Map();
    return g.__crestCollectionCache;
  }

  private static get collectionInFlight(): Map<string, Promise<any>> {
    const g = globalThis as any;
    if (!g.__crestCollectionInFlight) g.__crestCollectionInFlight = new Map();
    return g.__crestCollectionInFlight;
  }

  private static parseSiteDetailSubcollection(
    collectionName: string
  ): { siteDetailId: string; subcollection: 'cameras' | 'nvrs' | 'otherDevices' } | null {
    const m = collectionName.match(
      /^(?:sitedetails|site-details)\/([^/]+)\/(cameras|nvrs|otherdevices|other-devices)$/i
    );
    if (!m) return null;
    const rawSub = m[2].toLowerCase().replace('-', '');
    const subcollection =
      rawSub === 'cameras' ? 'cameras' : rawSub === 'nvrs' ? 'nvrs' : 'otherDevices';
    return { siteDetailId: m[1], subcollection };
  }

  private static safeParseHdds(raw: any): Array<{ size: string; count: number }> {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  }

  static invalidateCache(collectionName?: string) {
    if (!collectionName) {
      this.collectionCache.clear();
      return;
    }
    const sub = this.parseSiteDetailSubcollection(collectionName);
    if (sub) {
      this.collectionCache.delete(collectionName.toLowerCase());
      this.collectionCache.delete(`sitedetails/${sub.siteDetailId.toLowerCase()}/${sub.subcollection.toLowerCase()}`);
      this.collectionCache.delete('sitedetails');
      this.collectionCache.delete('site-details');
      return;
    }
    const base = collectionName.toLowerCase().replace(/[-_]/g, '').replace(/s$/, '');
    for (const key of Array.from(this.collectionCache.keys())) {
      const kBase = key.toLowerCase().replace(/[-_]/g, '').replace(/s$/, '');
      if (kBase === base || (base === 'sitedetail' && key.toLowerCase().startsWith('sitedetails/'))) {
        this.collectionCache.delete(key);
      }
    }
  }

  // --- GENERIC COLLECTION HELPER ---
  static async getCollection(collectionName: string) {
    const cacheKey = collectionName.toLowerCase();
    const cached = this.collectionCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < this.COLLECTION_CACHE_TTL) {
      return cached.data;
    }
    const inFlight = this.collectionInFlight.get(cacheKey);
    if (inFlight) {
      return inFlight;
    }

    const promise = this._fetchCollectionUncached(collectionName)
      .then((res) => {
        this.collectionCache.set(cacheKey, { data: res, ts: Date.now() });
        return res;
      })
      .finally(() => {
        this.collectionInFlight.delete(cacheKey);
      });

    this.collectionInFlight.set(cacheKey, promise);
    return promise;
  }

  private static async _fetchCollectionUncached(collectionName: string) {
    try {
      const siteSub = this.parseSiteDetailSubcollection(collectionName);
      if (siteSub) {
        if (siteSub.subcollection === 'cameras') {
          return await db.camera.findMany({ where: { siteDetailId: siteSub.siteDetailId } });
        }
        if (siteSub.subcollection === 'nvrs') {
          const rows = await db.nVR.findMany({ where: { siteDetailId: siteSub.siteDetailId } });
          return rows.map((r) => ({ ...r, hdds: this.safeParseHdds(r.hdds) }));
        }
        return await db.otherDevice.findMany({ where: { siteDetailId: siteSub.siteDetailId } });
      }

      const lower = collectionName.toLowerCase();
      if (lower === 'users' || lower === 'userprofiles') return await this.getUsers();
      if (lower === 'clients') return await this.getClients();
      if (lower === 'projects') return await this.getProjects();
      if (lower === 'tickets') return await this.getTickets();
      if (lower === 'amc' || lower === 'amcs') return await this.getAMCs();
      if (lower === 'inspections') return await this.getInspections();
      if (lower === 'meetings' || lower === 'meeting') return await this.getMeetings();
      if (lower === 'appointments' || lower === 'appointment') return await this.getAppointments();
      if (lower === 'troubleshooting' || lower === 'troubleshootings') return await this.getTroubleshootings();
      if (lower === 'generaltasks' || lower === 'general-tasks') return await this.getGeneralTasks();
      if (lower === 'sitevisits' || lower === 'site-visits' || lower === 'sitevisit') return await this.getSiteVisits();
      if (lower === 'schedules' || lower === 'schedule') return await this.getSchedules();
      if (lower === 'salescompanies' || lower === 'sales-companies' || lower === 'leads' || lower === 'salescompany') return await this.getSalesCompanies();
      if (lower === 'enquiries' || lower === 'enquiry') return await this.getEnquiries();
      if (lower === 'followups' || lower === 'follow-ups' || lower === 'followup') return await this.getFollowUps();
      if (lower === 'sitedetails' || lower === 'site-details') return await this.getSiteDetails();
      if (lower === 'camerabrands' || lower === 'camerabrand' || lower === 'camera-brands') {
        const items = await db.cameraBrand.findMany();
        return items.map(item => ({ ...item, models: this.parseJsonIfNeeded(item.models, []) }));
      }
      if (lower === 'nvrbrands' || lower === 'nvrbrand' || lower === 'nvr-brands') {
        const items = await db.nVRBrand.findMany();
        return items.map(item => ({ ...item, models: this.parseJsonIfNeeded(item.models, []) }));
      }
      if (lower === 'otherdevicebrands' || lower === 'otherdevicebrand' || lower === 'other-device-brands') {
        const items = await db.otherDeviceBrand.findMany();
        return items.map(item => ({ ...item, models: this.parseJsonIfNeeded(item.models, []) }));
      }
      if (lower === 'generaltools' || lower === 'general-tools' || lower === 'tools') {
        const items = await db.generalTool.findMany({ orderBy: { createdAt: 'desc' } });
        return items.map(item => ({ ...item, history: this.parseJsonIfNeeded(item.history, []) }));
      }
      if (lower === 'tasktemplates' || lower === 'task-templates') return await db.taskTemplate.findMany({ orderBy: { createdAt: 'asc' } });
      if (lower === 'workscopetemplates' || lower === 'work-scope-templates') return await db.workScopeTemplate.findMany();
      if (lower === 'handovers' || lower === 'handover' || lower === 'projecthandovers' || lower === 'project-handovers') return await db.projectHandover.findMany({ orderBy: { requestedAt: 'desc' } });
      if (lower === 'ppmreports' || lower === 'ppm-reports' || lower === 'ppmreport') {
        const items = await db.pPMReport.findMany({ orderBy: { createdAt: 'desc' } });
        return items.map(item => ({ ...item, items: this.parseJsonIfNeeded(item.items, []) }));
      }

      const model = this.getModel(collectionName);
      if (model?.findMany) {
        return await model.findMany();
      }

      // Check dynamic table fallback
      const safeTableName = `dyn_${collectionName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
      try {
        await this.ensureCollectionTableExists(collectionName);
        const rows = await db.$queryRawUnsafe<any[]>(`SELECT * FROM \`${safeTableName}\``);
        return rows.map(r => {
          try {
            return { id: r.id, ...JSON.parse(r.data) };
          } catch {
            return { id: r.id };
          }
        });
      } catch {
        return [];
      }
    } catch (e: any) {
      console.error('getCollection error:', e);
      return [];
    }
  }

  static async getDoc(collectionName: string, id: string) {
    try {
      const lower = collectionName.toLowerCase();
      if (lower === 'users' || lower === 'userprofiles') {
        return await this.getUserById(id);
      }
      if (lower === 'projects') {
        return await this.getProjectById(id);
      }
      if (lower === 'troubleshooting' || lower === 'troubleshootings') {
        return await this.getTroubleshootingById(id);
      }
      if (lower === 'generaltasks' || lower === 'general-tasks') {
        return await this.getGeneralTaskById(id);
      }
      if (lower === 'sitevisits' || lower === 'site-visits' || lower === 'sitevisit') {
        return await this.getSiteVisitById(id);
      }
      if (lower === 'appointments' || lower === 'appointment') {
        return await this.getAppointmentById(id);
      }
      if (lower === 'meetings' || lower === 'meeting') {
        return await this.getMeetingById(id);
      }
      if (lower === 'schedules' || lower === 'schedule') {
        return await this.getScheduleById(id);
      }
      const siteSub = this.parseSiteDetailSubcollection(collectionName);
      if (siteSub) {
        if (siteSub.subcollection === 'cameras') {
          return await db.camera.findUnique({ where: { id } });
        }
        if (siteSub.subcollection === 'nvrs') {
          const row = await db.nVR.findUnique({ where: { id } });
          return row ? { ...row, hdds: this.safeParseHdds(row.hdds) } : null;
        }
        return await db.otherDevice.findUnique({ where: { id } });
      }

      if (lower === 'sitedetails' || lower === 'site-details' || lower === 'sitedetail') {
        return await this.getSiteDetailById(id);
      }
      if (lower === 'tickets' || lower === 'ticket') {
        return this.normalizeTicket(await db.ticket.findUnique({ where: { id } }));
      }
      if (lower === 'amc' || lower === 'amcs') {
        return this.normalizeAMC(await db.aMC.findUnique({ where: { id } }));
      }
      if (lower === 'inspections' || lower === 'inspection') {
        return this.normalizeInspection(await db.inspection.findUnique({ where: { id } }));
      }
      if (lower === 'camerabrands' || lower === 'camerabrand' || lower === 'camera-brands') {
        const item = await db.cameraBrand.findUnique({ where: { id } });
        return item ? { ...item, models: this.parseJsonIfNeeded(item.models, []) } : null;
      }
      if (lower === 'nvrbrands' || lower === 'nvrbrand' || lower === 'nvr-brands') {
        const item = await db.nVRBrand.findUnique({ where: { id } });
        return item ? { ...item, models: this.parseJsonIfNeeded(item.models, []) } : null;
      }
      if (lower === 'otherdevicebrands' || lower === 'otherdevicebrand' || lower === 'other-device-brands') {
        const item = await db.otherDeviceBrand.findUnique({ where: { id } });
        return item ? { ...item, models: this.parseJsonIfNeeded(item.models, []) } : null;
      }
      if (lower === 'ppmreports' || lower === 'ppm-reports' || lower === 'ppmreport') {
        const item = await db.pPMReport.findUnique({ where: { id } }).catch(() => null);
        return item ? { ...item, items: this.parseJsonIfNeeded(item.items, []) } : null;
      }
      if (lower === 'companyprofile' || lower === 'companyprofiles') {
        const item = await db.companyProfile.findUnique({ where: { id } }).catch(() => null)
          || await db.companyProfile.findFirst().catch(() => null);
        return item;
      }
      if (lower === 'pointweights' || lower === 'pointweight') {
        const item = await db.pointWeights.findUnique({ where: { id } }).catch(() => null)
          || await db.pointWeights.findFirst().catch(() => null);
        return item;
      }
      const model = this.getModel(collectionName);
      if (model?.findUnique) {
        const res = await model.findUnique({ where: { id } }).catch(() => null);
        if (res) {
          if (['nvrbrands', 'camerabrands', 'otherdevicebrands', 'nvrbrand', 'camerabrand', 'otherdevicebrand'].includes(lower)) {
            return { ...res, models: this.parseJsonIfNeeded(res.models, []) };
          }
          return res;
        }
        return null;
      }

      // Check dynamic table fallback
      const safeTableName = `dyn_${collectionName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
      try {
        await this.ensureCollectionTableExists(collectionName);
        const rows = await db.$queryRawUnsafe<any[]>(`SELECT * FROM \`${safeTableName}\` WHERE id = ? LIMIT 1`, id);
        if (rows && rows.length > 0) {
          try {
            return { id: rows[0].id, ...JSON.parse(rows[0].data) };
          } catch {
            return { id: rows[0].id };
          }
        }
      } catch {
        // dynamic table fallback ignore
      }

      return null;
    } catch {
      return null;
    }
  }

  private static sanitizeGenericModelPayload(collectionName: string, data: any, isUpdate = false): Record<string, any> {
    const raw = collectionName.toLowerCase().replace(/[-_]/g, '');
    const schemas: Record<string, { keys: string[]; jsonKeys?: string[]; dateKeys?: string[]; defaults?: Record<string, any> }> = {
      ppmreports: {
        keys: ['id', 'visitId', 'amcId', 'createdAt', 'items', 'summary', 'clientRepresentativeName', 'clientSignature', 'createdByUid'],
        jsonKeys: ['items'],
        dateKeys: ['createdAt'],
        defaults: { visitId: '', amcId: '' },
      },
      timeattendance: {
        keys: ['id', 'userId', 'checkInTime', 'checkOutTime', 'date', 'checkInLatitude', 'checkInLongitude', 'checkOutLatitude', 'checkOutLongitude', 'createdAt'],
        dateKeys: ['createdAt'],
        defaults: { userId: '', checkInTime: '', date: '' },
      },
      leaverequests: {
        keys: ['id', 'userId', 'userName', 'startDate', 'endDate', 'reason', 'status', 'requestedAt', 'updatedAt'],
        dateKeys: ['requestedAt', 'updatedAt'],
        defaults: { userId: '', userName: '', startDate: '', endDate: '', reason: '' },
      },
      purchaserequests: {
        keys: ['id', 'title', 'description', 'projectId', 'projectName', 'status', 'requestedByUid', 'requestedByName', 'createdAt', 'updatedAt'],
        dateKeys: ['createdAt', 'updatedAt'],
        defaults: { title: 'Purchase Request', description: '', requestedByUid: '', requestedByName: '' },
      },
      generaltools: {
        keys: [
          'id', 'assetType', 'brand', 'modelNumber', 'serialNumber', 'quantity',
          'description', 'toolType', 'status', 'condition', 'projectId', 'projectName',
          'assignedToUid', 'assignedToName', 'assignedDate', 'returnDate', 'history', 'createdAt',
        ],
        jsonKeys: ['history'],
        dateKeys: ['createdAt'],
        defaults: { assetType: 'Tool', status: 'Available', condition: 'Good' },
      },
      handovers: {
        keys: ['id', 'projectId', 'projectName', 'clientId', 'clientName', 'status', 'representativeUid', 'representativeName', 'requestedAt'],
        dateKeys: ['requestedAt'],
        defaults: { projectId: '', projectName: '', clientId: '', clientName: '', representativeUid: '', representativeName: '' },
      },
      companyprofile: {
        keys: [
          'id', 'name', 'tagline', 'about', 'logoUrl', 'faviconUrl', 'stampUrl',
          'address', 'poBox', 'city', 'country', 'phone', 'mobile', 'email', 'website',
          'tradeLicenseNo', 'trnNumber', 'mccLicenseNo',
          'bankName', 'bankAccountName', 'bankAccountNumber', 'iban', 'branches', 'createdAt',
        ],
        dateKeys: ['createdAt'],
        defaults: { name: 'CREST' },
      },
      pointweights: {
        keys: ['id', 'isEnabled', 'calculationStartDate', 'projectWork', 'troubleshooting', 'ppmVisit', 'inspection', 'generalTask', 'siteVisit', 'appUpdate', 'projectLead', 'updatedAt'],
        dateKeys: ['updatedAt'],
      },
      tasktemplates: {
        keys: ['id', 'name', 'defaultMinutesPerQty', 'workScopeTemplateName', 'createdAt'],
        dateKeys: ['createdAt'],
        defaults: { name: 'Task', workScopeTemplateName: '' },
      },
      workscopetemplates: {
        keys: ['id', 'name', 'description', 'createdAt'],
        dateKeys: ['createdAt'],
        defaults: { name: 'Work Scope' },
      },
      camerabrands: {
        keys: ['id', 'name', 'models', 'createdAt'],
        jsonKeys: ['models'],
        dateKeys: ['createdAt'],
        defaults: { name: 'Brand' },
      },
      nvrbrands: {
        keys: ['id', 'name', 'models', 'createdAt'],
        jsonKeys: ['models'],
        dateKeys: ['createdAt'],
        defaults: { name: 'Brand' },
      },
      otherdevicebrands: {
        keys: ['id', 'name', 'models', 'deviceType', 'createdAt'],
        jsonKeys: ['models'],
        dateKeys: ['createdAt'],
        defaults: { name: 'Brand' },
      },
      otherdevicetypes: {
        keys: ['id', 'name', 'category', 'createdAt'],
        dateKeys: ['createdAt'],
        defaults: { name: 'Device Type' },
      },
      appnotifications: {
        keys: ['id', 'userId', 'title', 'body', 'url', 'read', 'createdAt'],
        dateKeys: ['createdAt'],
        defaults: { userId: '', title: '', body: '' },
      },
    };

    const aliases: Record<string, string> = {
      ppmreport: 'ppmreports',
      timeattendances: 'timeattendance',
      leaverequest: 'leaverequests',
      purchaserequest: 'purchaserequests',
      generaltool: 'generaltools',
      tools: 'generaltools',
      tool: 'generaltools',
      handover: 'handovers',
      projecthandover: 'handovers',
      projecthandovers: 'handovers',
      companyprofiles: 'companyprofile',
      pointweight: 'pointweights',
      tasktemplate: 'tasktemplates',
      workscopetemplate: 'workscopetemplates',
      camerabrand: 'camerabrands',
      nvrbrand: 'nvrbrands',
      otherdevicebrand: 'otherdevicebrands',
      otherdevicetype: 'otherdevicetypes',
      appnotification: 'appnotifications',
      notifications: 'appnotifications',
    };

    const schemaKey = schemas[raw] ? raw : aliases[raw];
    const spec = schemaKey ? schemas[schemaKey] : null;
    if (!spec) {
      const payload = { ...data };
      if (isUpdate) delete payload.id;
      return payload;
    }

    const keys = isUpdate ? spec.keys.filter(k => k !== 'id') : spec.keys;
    const payload = this.pickFields(data, keys, spec.dateKeys || ['createdAt', 'updatedAt']);

    if (spec.jsonKeys) {
      for (const jk of spec.jsonKeys) {
        if (payload[jk] !== undefined) {
          payload[jk] = this.toJsonStr(payload[jk], '[]');
        }
      }
    }

    if (!isUpdate && spec.defaults) {
      for (const [dk, dv] of Object.entries(spec.defaults)) {
        if (payload[dk] === undefined || payload[dk] === null) {
          payload[dk] = dv;
        }
      }
    }

    if (schemaKey === 'generaltools' && payload.quantity != null) {
      payload.quantity = Number(payload.quantity) || 1;
    }
    if (schemaKey === 'tasktemplates' && payload.defaultMinutesPerQty != null) {
      payload.defaultMinutesPerQty = Number(payload.defaultMinutesPerQty) || 0;
    }

    return payload;
  }

  static async createDoc(collectionName: string, data: any) {
    this.invalidateCache(collectionName);
    try {
      const siteSub = this.parseSiteDetailSubcollection(collectionName);
      if (siteSub) {
        if (siteSub.subcollection === 'cameras') {
          const created = await db.camera.create({
            data: {
              ...(data.id ? { id: String(data.id) } : {}),
              siteDetailId: siteSub.siteDetailId,
              name: String(data.name || 'Camera'),
              ipAddress: String(data.ipAddress || '0.0.0.0'),
              nvr: data.nvr || null,
              brand: data.brand || null,
              model: data.model || null,
              level: data.level || null,
              drawingNumber: data.drawingNumber || null,
              location: data.location || null,
              resolution: data.resolution || null,
              encoding: data.encoding || null,
              frameRate: data.frameRate !== undefined && data.frameRate !== null && data.frameRate !== '' ? Number(data.frameRate) : null,
              bitrate: data.bitrate !== undefined && data.bitrate !== null && data.bitrate !== '' ? Number(data.bitrate) : null,
              username: data.username || null,
              password: data.password || null,
            },
          });
          return created;
        }
        if (siteSub.subcollection === 'nvrs') {
          const hddsJson =
            data.hdds !== undefined && data.hdds !== null
              ? typeof data.hdds === 'string'
                ? data.hdds
                : JSON.stringify(data.hdds)
              : null;
          const created = await db.nVR.create({
            data: {
              ...(data.id ? { id: String(data.id) } : {}),
              siteDetailId: siteSub.siteDetailId,
              nvrNumber: String(data.nvrNumber || 'NVR01'),
              ipAddress: String(data.ipAddress || '0.0.0.0'),
              totalChannels: data.totalChannels !== undefined && data.totalChannels !== null && data.totalChannels !== '' ? Number(data.totalChannels) : null,
              brand: data.brand || null,
              model: data.model || null,
              firmwareVersion: data.firmwareVersion || null,
              username: data.username || null,
              password: data.password || null,
              hdds: hddsJson,
            },
          });
          return { ...created, hdds: this.safeParseHdds(created.hdds) };
        }
        const created = await db.otherDevice.create({
          data: {
            ...(data.id ? { id: String(data.id) } : {}),
            siteDetailId: siteSub.siteDetailId,
            device: String(data.device || 'Device'),
            brand: data.brand || null,
            model: data.model || null,
            quantity: data.quantity !== undefined && data.quantity !== null && data.quantity !== '' ? Number(data.quantity) : null,
            firmware: data.firmware || null,
            username: data.username || null,
            password: data.password || null,
          },
        });
        return created;
      }

      // Step 1: Ensure table / model verification
      await this.ensureCollectionTableExists(collectionName, data);

      const lower = collectionName.toLowerCase();
      if (lower === 'users' || lower === 'userprofiles') {
        return await this.createUser(data);
      }
      if (lower === 'projects') {
        return await this.createProject(data);
      }
      if (lower === 'troubleshooting' || lower === 'troubleshootings') {
        return await this.createTroubleshooting(data);
      }
      if (lower === 'inspections') {
        return await this.createInspection(data);
      }
      if (lower === 'amc' || lower === 'amcs') {
        return await this.createAMC(data);
      }
      if (lower === 'generaltasks' || lower === 'general-tasks') {
        return await this.createGeneralTask(data);
      }
      if (lower === 'sitevisits' || lower === 'site-visits' || lower === 'sitevisit') {
        return await this.createSiteVisit(data);
      }
      if (lower === 'appointments' || lower === 'appointment') {
        return await this.createAppointment(data);
      }
      if (lower === 'meetings' || lower === 'meeting') {
        return await this.createMeeting(data);
      }
      if (lower === 'schedules' || lower === 'schedule') {
        return await this.createSchedule(data);
      }
      if (lower === 'salescompanies' || lower === 'sales-companies' || lower === 'leads' || lower === 'salescompany') {
        return await this.createSalesCompany(data);
      }
      if (lower === 'enquiries' || lower === 'enquiry') {
        return await this.createEnquiry(data);
      }
      if (lower === 'followups' || lower === 'follow-ups' || lower === 'followup') {
        return await this.createFollowUp(data);
      }
      if (lower === 'sitedetails' || lower === 'site-details' || lower === 'sitedetail') {
        return await this.createSiteDetail(data);
      }
      if (lower === 'clients') {
        return await this.createClient(data);
      }
      if (lower === 'tickets' || lower === 'ticket') {
        return await this.createTicket(data);
      }
      const model = this.getModel(collectionName);
      if (model?.create) {
        const payload = this.sanitizeGenericModelPayload(collectionName, data, false);
        let res: any = null;
        if (payload.id) {
          const existing = await model.findUnique({ where: { id: payload.id } }).catch(() => null);
          if (existing) {
            const updatePayload = this.sanitizeGenericModelPayload(collectionName, data, true);
            res = await model.update({ where: { id: payload.id }, data: updatePayload });
          }
        }
        if (!res) {
          res = await model.create({ data: payload });
        }
        if (res && ['nvrbrands', 'camerabrands', 'otherdevicebrands', 'nvrbrand', 'camerabrand', 'otherdevicebrand'].includes(lower)) {
          res = { ...res, models: this.parseJsonIfNeeded(res.models, []) };
        }
        if (res && ['ppmreports', 'ppm-reports', 'ppmreport'].includes(lower)) {
          res = { ...res, items: this.parseJsonIfNeeded(res.items, []) };
        }
        if (res && ['generaltools', 'general-tools', 'tools', 'tool'].includes(lower)) {
          res = { ...res, history: this.parseJsonIfNeeded(res.history, []) };
        }
        return res;
      }

      // Dynamic table fallback insert/upsert
      const safeTableName = `dyn_${collectionName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
      const docId = data.id || `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const jsonText = JSON.stringify(data);

      await db.$executeRawUnsafe(`
        INSERT INTO \`${safeTableName}\` (id, data, createdAt)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE data = VALUES(data);
      `, docId, jsonText, new Date().toISOString());

      return { id: docId, ...data };
    } catch (e: any) {
      console.warn('DB createDoc error:', e?.message || e);
      return null;
    }
  }

  static async updateDoc(collectionName: string, id: string, data: any) {
    this.invalidateCache(collectionName);
    try {
      const siteSub = this.parseSiteDetailSubcollection(collectionName);
      if (siteSub) {
        if (siteSub.subcollection === 'cameras') {
          const existing = await db.camera.findUnique({ where: { id } });
          if (existing) {
            const payload: any = {};
            if (data.name !== undefined) payload.name = String(data.name);
            if (data.ipAddress !== undefined) payload.ipAddress = String(data.ipAddress);
            if (data.nvr !== undefined) payload.nvr = data.nvr || null;
            if (data.brand !== undefined) payload.brand = data.brand || null;
            if (data.model !== undefined) payload.model = data.model || null;
            if (data.level !== undefined) payload.level = data.level || null;
            if (data.drawingNumber !== undefined) payload.drawingNumber = data.drawingNumber || null;
            if (data.location !== undefined) payload.location = data.location || null;
            if (data.resolution !== undefined) payload.resolution = data.resolution || null;
            if (data.encoding !== undefined) payload.encoding = data.encoding || null;
            if (data.frameRate !== undefined) payload.frameRate = data.frameRate !== null && data.frameRate !== '' ? Number(data.frameRate) : null;
            if (data.bitrate !== undefined) payload.bitrate = data.bitrate !== null && data.bitrate !== '' ? Number(data.bitrate) : null;
            if (data.username !== undefined) payload.username = data.username || null;
            if (data.password !== undefined) payload.password = data.password || null;
            return await db.camera.update({ where: { id }, data: payload });
          }
        } else if (siteSub.subcollection === 'nvrs') {
          const existing = await db.nVR.findUnique({ where: { id } });
          if (existing) {
            const payload: any = {};
            if (data.nvrNumber !== undefined) payload.nvrNumber = String(data.nvrNumber);
            if (data.ipAddress !== undefined) payload.ipAddress = String(data.ipAddress);
            if (data.totalChannels !== undefined) payload.totalChannels = data.totalChannels !== null && data.totalChannels !== '' ? Number(data.totalChannels) : null;
            if (data.brand !== undefined) payload.brand = data.brand || null;
            if (data.model !== undefined) payload.model = data.model || null;
            if (data.firmwareVersion !== undefined) payload.firmwareVersion = data.firmwareVersion || null;
            if (data.username !== undefined) payload.username = data.username || null;
            if (data.password !== undefined) payload.password = data.password || null;
            if (data.hdds !== undefined) {
              payload.hdds = data.hdds !== null ? (typeof data.hdds === 'string' ? data.hdds : JSON.stringify(data.hdds)) : null;
            }
            const updated = await db.nVR.update({ where: { id }, data: payload });
            return { ...updated, hdds: this.safeParseHdds(updated.hdds) };
          }
        } else {
          const existing = await db.otherDevice.findUnique({ where: { id } });
          if (existing) {
            const payload: any = {};
            if (data.device !== undefined) payload.device = String(data.device);
            if (data.brand !== undefined) payload.brand = data.brand || null;
            if (data.model !== undefined) payload.model = data.model || null;
            if (data.quantity !== undefined) payload.quantity = data.quantity !== null && data.quantity !== '' ? Number(data.quantity) : null;
            if (data.firmware !== undefined) payload.firmware = data.firmware || null;
            if (data.username !== undefined) payload.username = data.username || null;
            if (data.password !== undefined) payload.password = data.password || null;
            return await db.otherDevice.update({ where: { id }, data: payload });
          }
        }
      }

      const lower = collectionName.toLowerCase();
      if (lower === 'users' || lower === 'userprofiles') {
        return await this.updateUser(id, data);
      }
      if (lower === 'projects') {
        return await this.updateProject(id, data);
      }
      if (lower === 'troubleshooting' || lower === 'troubleshootings') {
        return await this.updateTroubleshooting(id, data);
      }
      if (lower === 'inspections') {
        return await this.updateInspection(id, data);
      }
      if (lower === 'amc' || lower === 'amcs') {
        return await this.updateAMC(id, data);
      }
      if (lower === 'generaltasks' || lower === 'general-tasks') {
        return await this.updateGeneralTask(id, data);
      }
      if (lower === 'sitevisits' || lower === 'site-visits' || lower === 'sitevisit') {
        return await this.updateSiteVisit(id, data);
      }
      if (lower === 'appointments' || lower === 'appointment') {
        return await this.updateAppointment(id, data);
      }
      if (lower === 'meetings' || lower === 'meeting') {
        return await this.updateMeeting(id, data);
      }
      if (lower === 'schedules' || lower === 'schedule') {
        return await this.updateSchedule(id, data);
      }
      if (lower === 'salescompanies' || lower === 'sales-companies' || lower === 'leads' || lower === 'salescompany') {
        return await this.updateSalesCompany(id, data);
      }
      if (lower === 'enquiries' || lower === 'enquiry') {
        return await this.updateEnquiry(id, data);
      }
      if (lower === 'followups' || lower === 'follow-ups' || lower === 'followup') {
        return await this.updateFollowUp(id, data);
      }
      if (lower === 'sitedetails' || lower === 'site-details' || lower === 'sitedetail') {
        return await this.updateSiteDetail(id, data);
      }
      if (lower === 'clients') {
        return await this.updateClient(id, data);
      }
      if (lower === 'tickets' || lower === 'ticket') {
        return await this.updateTicket(id, data);
      }
      if (lower === 'companyprofile' || lower === 'companyprofiles') {
        const cleanData = this.sanitizeGenericModelPayload('companyprofile', data, true);
        const existing = await db.companyProfile.findUnique({ where: { id } }).catch(() => null)
          || await db.companyProfile.findFirst().catch(() => null);
        if (existing) {
          return await db.companyProfile.update({ where: { id: existing.id }, data: cleanData });
        }
        return await db.companyProfile.create({ data: { id: id || 'main', name: cleanData.name || 'CREST', ...cleanData } });
      }
      if (lower === 'pointweights' || lower === 'pointweight') {
        const cleanData = this.sanitizeGenericModelPayload('pointweights', data, true);
        const existing = await db.pointWeights.findUnique({ where: { id } }).catch(() => null)
          || await db.pointWeights.findFirst().catch(() => null);
        if (existing) {
          return await db.pointWeights.update({ where: { id: existing.id }, data: cleanData });
        }
        return await db.pointWeights.create({ data: { id: id || 'main', ...cleanData } });
      }
      const model = this.getModel(collectionName);
      if (model?.update) {
        const payload = this.sanitizeGenericModelPayload(collectionName, data, true);
        let res = await model.update({ where: { id }, data: payload });
        if (res && ['nvrbrands', 'camerabrands', 'otherdevicebrands', 'nvrbrand', 'camerabrand', 'otherdevicebrand'].includes(lower)) {
          res = { ...res, models: this.parseJsonIfNeeded(res.models, []) };
        }
        if (res && ['ppmreports', 'ppm-reports', 'ppmreport'].includes(lower)) {
          res = { ...res, items: this.parseJsonIfNeeded(res.items, []) };
        }
        if (res && ['generaltools', 'general-tools', 'tools', 'tool'].includes(lower)) {
          res = { ...res, history: this.parseJsonIfNeeded(res.history, []) };
        }
        return res;
      }

      // Dynamic table fallback update (merge fields, do not resurrect deleted records)
      const safeTableName = `dyn_${collectionName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
      const existingRows = await db.$queryRawUnsafe<any[]>(
        `SELECT data FROM \`${safeTableName}\` WHERE id = ? LIMIT 1`,
        id
      ).catch(() => []);

      if (!existingRows || existingRows.length === 0) {
        return null;
      }

      let merged = { ...data };
      try {
        const prev = JSON.parse(existingRows[0].data);
        merged = { ...prev, ...data };
      } catch {
        merged = { ...data };
      }

      const jsonText = JSON.stringify(merged);
      await db.$executeRawUnsafe(
        `UPDATE \`${safeTableName}\` SET data = ? WHERE id = ?`,
        jsonText,
        id
      );

      return { id, ...merged };
    } catch (e: any) {
      console.warn('DB updateDoc error:', e?.message || e);
      return null;
    }
  }

  static async deleteDoc(collectionName: string, id: string) {
    this.invalidateCache(collectionName);
    try {
      const siteSub = this.parseSiteDetailSubcollection(collectionName);
      if (siteSub) {
        if (siteSub.subcollection === 'cameras') {
          const existing = await db.camera.findUnique({ where: { id } });
          if (existing) {
            await db.camera.delete({ where: { id } });
            return { deleted: true };
          }
        } else if (siteSub.subcollection === 'nvrs') {
          const existing = await db.nVR.findUnique({ where: { id } });
          if (existing) {
            await db.nVR.delete({ where: { id } });
            return { deleted: true };
          }
        } else {
          const existing = await db.otherDevice.findUnique({ where: { id } });
          if (existing) {
            await db.otherDevice.delete({ where: { id } });
            return { deleted: true };
          }
        }
      }

      const lower = collectionName.toLowerCase();
      if (lower === 'users' || lower === 'userprofiles') {
        return await this.deleteUser(id);
      }
      if (lower === 'projects') {
        return await this.deleteProject(id);
      }
      if (lower === 'groupworklog' || lower === 'groupworklogs') {
        await db.workLog.deleteMany({ where: { groupWorkLogId: id } }).catch(() => {});
        return await db.groupWorkLog.delete({ where: { id } }).catch(() => null);
      }
      const model = this.getModel(collectionName);
      if (model?.delete) {
        const res = await model.delete({ where: { id } }).catch(() => null);
        if (res) return res;
      }
      
      // Dynamic table fallback delete
      const safeTableName = `dyn_${collectionName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
      try {
        await db.$executeRawUnsafe(`DELETE FROM \`${safeTableName}\` WHERE id = ?`, id);
        return true;
      } catch {
        return null;
      }
    } catch (e: any) {
      console.error(`deleteDoc error for ${collectionName}/${id}:`, e);
      return null;
    }
  }

  static async resetDatabase(options: { mode?: 'clear_operational' | 'full_reset'; preserveAdmin?: boolean } = {}) {
    const mode = options.mode || 'full_reset';
    const preserveAdmin = options.preserveAdmin !== false;
    const summary: Record<string, number> = {};

    try {
      // 1. Clear dynamic tables (dyn_*)
      try {
        const dynamicTables = await db.$queryRawUnsafe<Record<string, string>[]>(
          `SHOW TABLES LIKE 'dyn_%';`
        );
        for (const row of dynamicTables) {
          const tblName = Object.values(row)[0];
          if (tblName) {
            await db.$executeRawUnsafe(`DROP TABLE IF EXISTS \`${tblName}\`;`);
          }
        }
      } catch (err) {
        console.warn('Error dropping dynamic tables:', err);
      }

      // Helper to count and delete
      const safeDelete = async (name: string, deleteFn: () => Promise<{ count?: number } | any>) => {
        try {
          const res = await deleteFn();
          summary[name] = typeof res?.count === 'number' ? res.count : 1;
        } catch {
          summary[name] = 0;
        }
      };

      // Operational tables deletion in cascade-safe order
      await safeDelete('Ticket Comments', () => db.ticketComment.deleteMany());
      await safeDelete('Purchase Request Comments', () => db.purchaseRequestComment.deleteMany());
      await safeDelete('Leave Request Comments', () => db.leaveRequestComment.deleteMany());
      await safeDelete('Work Log Users', () => db.workLogUser.deleteMany());
      await safeDelete('General Task Members', () => db.generalTaskMember.deleteMany());
      await safeDelete('Meeting Members', () => db.meetingMember.deleteMany());
      await safeDelete('Work Logs', () => db.workLog.deleteMany());
      await safeDelete('Group Work Logs', () => db.groupWorkLog.deleteMany());
      await safeDelete('Tasks', () => db.task.deleteMany());
      await safeDelete('Work Scopes', () => db.workScope.deleteMany());
      await safeDelete('Project Sites', () => db.projectSite.deleteMany());
      await safeDelete('Projects', () => db.project.deleteMany());
      await safeDelete('PPM Reports', () => db.pPMReport.deleteMany());
      await safeDelete('AMCs', () => db.aMC.deleteMany());
      await safeDelete('Inspection Items', () => db.inspectionItem.deleteMany());
      await safeDelete('Inspections', () => db.inspection.deleteMany());
      await safeDelete('Meetings', () => db.meeting.deleteMany());
      await safeDelete('Appointments', () => db.appointment.deleteMany());
      await safeDelete('Site Visits', () => db.siteVisit.deleteMany());
      await safeDelete('Tickets', () => db.ticket.deleteMany());
      await safeDelete('Troubleshooting Records', () => db.troubleshooting.deleteMany());
      await safeDelete('General Tasks', () => db.generalTask.deleteMany());
      await safeDelete('Purchase Requests', () => db.purchaseRequest.deleteMany());
      await safeDelete('Leave Requests', () => db.leaveRequest.deleteMany());
      await safeDelete('Cameras', () => db.camera.deleteMany());
      await safeDelete('NVRs', () => db.nVR.deleteMany());
      await safeDelete('Other Devices', () => db.otherDevice.deleteMany());
      await safeDelete('Site Details', () => db.siteDetail.deleteMany());
      await safeDelete('Sales Companies / Leads', () => db.salesCompany.deleteMany());
      await safeDelete('Enquiries', () => db.enquiry.deleteMany());
      await safeDelete('Follow-Ups', () => db.followUp.deleteMany());
      await safeDelete('Time & Attendance', () => db.timeAttendance.deleteMany());
      await safeDelete('Schedules', () => db.schedule.deleteMany());
      await safeDelete('Project Handovers', () => db.projectHandover.deleteMany());
      await safeDelete('App Notifications', () => db.appNotification.deleteMany());
      await safeDelete('Clients', () => db.client.deleteMany());

      if (mode === 'full_reset') {
        // System Catalogs & Templates deletion
        await safeDelete('Camera Brands', () => db.cameraBrand.deleteMany());
        await safeDelete('NVR Brands', () => db.nVRBrand.deleteMany());
        await safeDelete('Other Device Brands', () => db.otherDeviceBrand.deleteMany());
        await safeDelete('Other Device Types', () => db.otherDeviceType.deleteMany());
        await safeDelete('Task Templates', () => db.taskTemplate.deleteMany());
        await safeDelete('WorkScope Templates', () => db.workScopeTemplate.deleteMany());
        await safeDelete('General Tools', () => db.generalTool.deleteMany());
        await safeDelete('Company Profile', () => db.companyProfile.deleteMany());

        // Users deletion
        if (preserveAdmin) {
          const adminUsers = await db.user.findMany({ where: { role: 'admin' } });
          await safeDelete('Users (Non-Admin)', () => db.user.deleteMany({ where: { role: { not: 'admin' } } }));
          if (adminUsers.length === 0) {
            await this.seedAdminUsers();
          }
        } else {
          await safeDelete('Users', () => db.user.deleteMany());
          await this.seedAdminUsers();
        }

        // Re-seed default catalogs & weights
        await this.seedDefaults();
      } else {
        // Operational wipe mode
        if (!preserveAdmin) {
          const adminUsers = await db.user.findMany({ where: { role: 'admin' } });
          if (adminUsers.length === 0) {
            await this.seedAdminUsers();
          }
        }
      }

      return { success: true, mode, summary };
    } catch (error: any) {
      console.error('Database reset error:', error);
      throw error;
    }
  }

  static async seedAdminUsers() {
    const passwordHash = await hashPassword('admin123');
    for (const email of ['admin@crest.local', 'admin@crest.com']) {
      await db.user.upsert({
        where: { email },
        update: {},
        create: {
          email,
          passwordHash,
          firstName: 'Admin',
          lastName: 'User',
          displayName: 'System Admin',
          role: 'admin',
          status: 'active',
          dutyStatus: 'on-duty',
          jobTitle: 'Project Manager',
        },
      }).catch(() => {});
    }
  }

  static async seedDefaults() {
    await this.seedAdminUsers();

    // Point Weights
    await db.pointWeights.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        isEnabled: true,
        projectWork: 1.0,
        troubleshooting: 1.0,
        ppmVisit: 1.0,
        inspection: 1.0,
        generalTask: 1.0,
        siteVisit: 1.0,
        appUpdate: 1.0,
        projectLead: 1.0,
      },
    }).catch(() => {});

    // Camera Brands
    const cameraBrands = [
      { name: 'Hikvision', models: JSON.stringify(['DS-2CD2143G0-I', 'DS-2CD2043G0-I', 'DS-2CD2343G0-I']) },
      { name: 'Dahua', models: JSON.stringify(['IPC-HFW2431S-S-S2', 'IPC-HDW2431T-AS-S2']) },
      { name: 'Axis', models: JSON.stringify(['P3245-LV', 'M3065-V']) },
      { name: 'Uniview', models: JSON.stringify(['IPC2122SR3-PF40-C', 'IPC3612ER3-PF28-C']) },
    ];
    for (const b of cameraBrands) {
      const existing = await db.cameraBrand.findFirst({ where: { name: b.name } }).catch(() => null);
      if (!existing) await db.cameraBrand.create({ data: b }).catch(() => {});
    }

    // NVR Brands
    const nvrBrands = [
      { name: 'Hikvision', models: JSON.stringify(['DS-7608NI-K2/8P', 'DS-7716NI-K4/16P']) },
      { name: 'Dahua', models: JSON.stringify(['NVR4216-16P-4KS2', 'NVR5216-16P-4KS2']) },
      { name: 'Uniview', models: JSON.stringify(['NVR302-16S-P16', 'NVR304-32E-P16']) },
    ];
    for (const b of nvrBrands) {
      const existing = await db.nVRBrand.findFirst({ where: { name: b.name } }).catch(() => null);
      if (!existing) await db.nVRBrand.create({ data: b }).catch(() => {});
    }

    // Other Device Brands
    const otherDeviceBrands = [
      { name: 'Cisco', deviceType: 'Switch', models: JSON.stringify(['CBS350-24T-4G', 'CBS250-48T-4G']) },
      { name: 'TP-Link', deviceType: 'Switch', models: JSON.stringify(['TL-SG1024D', 'TL-SG1016PE']) },
      { name: 'Ubiquiti', deviceType: 'Access Point', models: JSON.stringify(['U6-Lite', 'U6-Pro']) },
    ];
    for (const b of otherDeviceBrands) {
      const existing = await db.otherDeviceBrand.findFirst({ where: { name: b.name } }).catch(() => null);
      if (!existing) await db.otherDeviceBrand.create({ data: b }).catch(() => {});
    }

    // Task Templates
    const taskTemplates = [
      { name: 'Camera Mounting & Cable Pulling', defaultMinutesPerQty: 45, workScopeTemplateName: 'CCTV Installation' },
      { name: 'NVR Configuration & IP Assignment', defaultMinutesPerQty: 60, workScopeTemplateName: 'CCTV Installation' },
      { name: 'Network Switch Patching', defaultMinutesPerQty: 30, workScopeTemplateName: 'Networking Setup' },
    ];
    for (const t of taskTemplates) {
      const existing = await db.taskTemplate.findFirst({ where: { name: t.name } }).catch(() => null);
      if (!existing) await db.taskTemplate.create({ data: t }).catch(() => {});
    }

    // WorkScope Templates
    const workScopeTemplates = [
      { name: 'CCTV Installation', description: 'Complete installation of IP cameras, NVRs, and cabling.' },
      { name: 'Networking Setup', description: 'Rack mounting, switch configuration, and VLAN setup.' },
      { name: 'PPM Maintenance', description: 'Planned preventive maintenance check for surveillance systems.' },
    ];
    for (const w of workScopeTemplates) {
      const existing = await db.workScopeTemplate.findFirst({ where: { name: w.name } }).catch(() => null);
      if (!existing) await db.workScopeTemplate.create({ data: w }).catch(() => {});
    }

    // General Tools
    const tools = [
      { assetType: 'Fluke Network Cable Tester', brand: 'Fluke', modelNumber: 'DSX-5000', quantity: 2, toolType: 'general' },
      { assetType: 'Bosch Cordless Drill Machine', brand: 'Bosch', modelNumber: 'GSB 18V-50', quantity: 5, toolType: 'general' },
    ];
    for (const tool of tools) {
      const existing = await db.generalTool.findFirst({ where: { assetType: tool.assetType } }).catch(() => null);
      if (!existing) await db.generalTool.create({ data: tool }).catch(() => {});
    }
  }
}

