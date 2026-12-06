import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { sendFcmPushToUser } from '@/lib/fcm';
import { publishRealtimeEvent } from '@/lib/realtime-bus';
import {
  type AssetKind,
  type AssetVerificationStatus,
  getMonthlyVerificationWindow,
  listAssetVerificationsForMonth,
  upsertAssetVerification,
} from '@/lib/asset-verification';

export const dynamic = 'force-dynamic';

const autoNotifiedCache = new Set<string>();

async function ensureAutoMonthlyAssetReminder(
  windowInfo: ReturnType<typeof getMonthlyVerificationWindow>,
  allAssigned: AssignedAssetView[]
) {
  if (!windowInfo.isVerificationWindow) return;
  const pendingByUser = new Map<string, number>();
  for (const a of allAssigned) {
    if (!a.verified && a.assignedToUid) {
      pendingByUser.set(a.assignedToUid, (pendingByUser.get(a.assignedToUid) || 0) + 1);
    }
  }
  if (pendingByUser.size === 0) return;

  const title = `📋 Monthly Asset Verification Due (${windowInfo.month})`;
  const url = '/tools-and-assets';
  let sentAny = false;

  await Promise.all(
    Array.from(pendingByUser.entries()).map(async ([uid, cnt]) => {
      const cacheKey = `${windowInfo.month}::${uid}`;
      if (autoNotifiedCache.has(cacheKey)) return;
      autoNotifiedCache.add(cacheKey);

      const existing = await db.appNotification
        .findFirst({ where: { userId: uid, title } })
        .catch(() => null);
      if (existing) return;

      const msg = `Please verify your ${cnt} assigned asset(s) before ${windowInfo.deadlineDate}.`;
      await db.appNotification
        .create({ data: { userId: uid, title, body: msg, url, read: false } })
        .catch(() => {});
      await sendFcmPushToUser(uid, title, msg, url).catch(() => {});
      sentAny = true;
    })
  );

  if (sentAny) {
    DataService.invalidateCache('appNotifications');
  }
}

async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.uid) return null;

  let user = await db.user.findUnique({ where: { id: payload.uid } });
  if (!user && payload.email) {
    user = await db.user.findUnique({ where: { email: payload.email } });
  }
  if (!user || user.status === 'inactive' || user.status === 'disabled') return null;
  return user;
}

function canManageVerifications(role?: string | null): boolean {
  const r = String(role || '').trim().toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'manager' || r === 'office-staff' || r === 'storekeeper';
}

interface AssignedAssetView {
  assetId: string;
  assetType: AssetKind;
  assetName: string;
  subtitle: string;
  serialOrPlate: string;
  currentCondition: string;
  currentStatus: string;
  assignedToUid: string;
  assignedToName: string;
  verified: boolean;
  verification: {
    verificationStatus: AssetVerificationStatus;
    condition: string;
    note: string;
    verifiedAt: string;
  } | null;
}

async function buildAssignedAssetsForMonth(month: string): Promise<AssignedAssetView[]> {
  const [tools, vehicles, verifications] = await Promise.all([
    db.generalTool.findMany({ where: { assignedToUid: { not: null } } }).catch(() => []),
    db.vehicle.findMany({ where: { assignedToUid: { not: null } } }).catch(() => []),
    listAssetVerificationsForMonth(month),
  ]);

  const verifMap = new Map<string, (typeof verifications)[number]>();
  for (const v of verifications) {
    verifMap.set(`${v.assetType}::${v.assetId}`, v);
  }

  const list: AssignedAssetView[] = [];

  for (const t of tools) {
    const uid = String(t.assignedToUid || '').trim();
    if (!uid) continue;
    const key = `tool::${t.id}`;
    const v = verifMap.get(key) || null;
    const nameParts = [t.assetType, t.brand, t.modelNumber].filter(Boolean);
    list.push({
      assetId: t.id,
      assetType: 'tool',
      assetName: nameParts.join(' • ') || 'Tool / Asset',
      subtitle: t.projectName ? `Project: ${t.projectName}` : 'Personal Custody',
      serialOrPlate: t.serialNumber || '',
      currentCondition: t.condition || 'Good',
      currentStatus: t.status || 'In Use',
      assignedToUid: uid,
      assignedToName: t.assignedToName || uid,
      verified: Boolean(v),
      verification: v
        ? {
            verificationStatus: v.verificationStatus,
            condition: v.condition,
            note: v.note,
            verifiedAt: v.verifiedAt,
          }
        : null,
    });
  }

  for (const veh of vehicles) {
    const uid = String(veh.assignedToUid || '').trim();
    if (!uid) continue;
    const key = `vehicle::${veh.id}`;
    const v = verifMap.get(key) || null;
    list.push({
      assetId: veh.id,
      assetType: 'vehicle',
      assetName: veh.name || 'Company Vehicle',
      subtitle: [veh.model, veh.year ? String(veh.year) : ''].filter(Boolean).join(' ') || 'Vehicle',
      serialOrPlate: veh.plateNumber || '',
      currentCondition: 'Good',
      currentStatus: veh.status || 'Active',
      assignedToUid: uid,
      assignedToName: veh.assignedToName || uid,
      verified: Boolean(v),
      verification: v
        ? {
            verificationStatus: v.verificationStatus,
            condition: v.condition,
            note: v.note,
            verifiedAt: v.verifiedAt,
          }
        : null,
    });
  }

  return list;
}

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const monthParam = searchParams.get('month');
    const scope = searchParams.get('scope') || 'mine';

    const windowInfo = getMonthlyVerificationWindow(new Date(), monthParam);
    const allAssigned = await buildAssignedAssetsForMonth(windowInfo.month);
    if (!monthParam) {
      ensureAutoMonthlyAssetReminder(windowInfo, allAssigned).catch(() => {});
    }
    const myAssets = allAssigned.filter((a) => a.assignedToUid === user.id);
    const verifiedCount = myAssets.filter((a) => a.verified).length;
    const pendingCount = myAssets.length - verifiedCount;

    const response: Record<string, any> = {
      window: windowInfo,
      myAssets,
      totalAssigned: myAssets.length,
      verifiedCount,
      pendingCount,
      canManage: canManageVerifications(user.role),
    };

    if (scope === 'all' && canManageVerifications(user.role)) {
      const byUser = new Map<
        string,
        {
          userId: string;
          userName: string;
          total: number;
          verified: number;
          pending: number;
          issuesCount: number;
          assets: AssignedAssetView[];
        }
      >();
      for (const a of allAssigned) {
        if (!byUser.has(a.assignedToUid)) {
          byUser.set(a.assignedToUid, {
            userId: a.assignedToUid,
            userName: a.assignedToName,
            total: 0,
            verified: 0,
            pending: 0,
            issuesCount: 0,
            assets: [],
          });
        }
        const entry = byUser.get(a.assignedToUid)!;
        entry.total += 1;
        if (a.verified) {
          entry.verified += 1;
          if (a.verification && a.verification.verificationStatus !== 'Verified') {
            entry.issuesCount += 1;
          }
        } else {
          entry.pending += 1;
        }
        entry.assets.push(a);
      }
      response.staffSummary = Array.from(byUser.values()).sort((a, b) => b.pending - a.pending || a.userName.localeCompare(b.userName));
    }

    return NextResponse.json(response, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  } catch (error: any) {
    console.error('[AssetVerification GET] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load asset verification status' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const windowInfo = getMonthlyVerificationWindow(new Date(), body?.month);

    // Admin / Manager / Storekeeper reminder broadcast to all pending staff
    if (body?.action === 'remind') {
      if (!canManageVerifications(user.role)) {
        return NextResponse.json(
          { error: 'Only Admin, Manager, or Storekeeper can send asset verification reminders.' },
          { status: 403 }
        );
      }

      const allAssigned = await buildAssignedAssetsForMonth(windowInfo.month);
      const pendingByUser = new Map<string, number>();
      for (const a of allAssigned) {
        if (!a.verified) {
          pendingByUser.set(a.assignedToUid, (pendingByUser.get(a.assignedToUid) || 0) + 1);
        }
      }

      const targetUids = Array.isArray(body?.userIds) && body.userIds.length > 0
        ? (body.userIds as string[]).filter((uid) => pendingByUser.has(uid))
        : Array.from(pendingByUser.keys());

      await Promise.all(
        targetUids.map(async (uid) => {
          const cnt = pendingByUser.get(uid) || 1;
          const title = `📋 Monthly Asset Verification Due (${windowInfo.month})`;
          const msg = `Please verify your ${cnt} assigned asset(s) before ${windowInfo.deadlineDate}.`;
          const url = '/tools-and-assets';
          await db.appNotification
            .create({
              data: { userId: uid, title, body: msg, url, read: false },
            })
            .catch(() => {});
          await sendFcmPushToUser(uid, title, msg, url).catch(() => {});
        })
      );
      DataService.invalidateCache('appNotifications');

      return NextResponse.json({ remindedCount: targetUids.length, month: windowInfo.month });
    }

    // Staff verifying one or more assigned assets
    const rawItems = Array.isArray(body?.items) ? body.items : body?.assetId ? [body] : [];
    if (rawItems.length === 0) {
      return NextResponse.json({ error: 'No assets provided for verification.' }, { status: 400 });
    }

    const allAssigned = await buildAssignedAssetsForMonth(windowInfo.month);
    const myAssetMap = new Map<string, AssignedAssetView>();
    for (const a of allAssigned) {
      if (a.assignedToUid === user.id || canManageVerifications(user.role)) {
        myAssetMap.set(`${a.assetType}::${a.assetId}`, a);
      }
    }

    const verifierName =
      user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Staff';

    const saved: any[] = [];
    const issueAlerts: string[] = [];

    for (const item of rawItems) {
      const assetType: AssetKind = item?.assetType === 'vehicle' ? 'vehicle' : 'tool';
      const assetId = String(item?.assetId || '').trim();
      const target = myAssetMap.get(`${assetType}::${assetId}`);
      if (!target) continue;

      const rawStatus = String(item?.verificationStatus || 'Verified').trim();
      const verificationStatus: AssetVerificationStatus =
        rawStatus === 'Damaged' || rawStatus === 'Missing' ? rawStatus : 'Verified';
      const condition = String(item?.condition || target.currentCondition || 'Good').trim();
      const note = String(item?.note || '').trim();

      const rec = await upsertAssetVerification({
        month: windowInfo.month,
        userId: target.assignedToUid,
        userName: target.assignedToName || verifierName,
        assetType,
        assetId,
        assetName: target.assetName,
        verificationStatus,
        condition,
        note,
      });
      saved.push(rec);

      // Sync condition / damaged status back to GeneralTool if applicable
      if (assetType === 'tool') {
        const toolUpdates: Record<string, any> = { condition };
        if (verificationStatus === 'Damaged') {
          toolUpdates.status = 'Damaged';
          toolUpdates.condition = 'Damaged';
        }
        await db.generalTool
          .update({ where: { id: assetId }, data: toolUpdates })
          .catch(() => {});
      }

      if (verificationStatus !== 'Verified') {
        issueAlerts.push(`${target.assetName} reported as ${verificationStatus}${note ? ` (${note})` : ''}`);
      }
    }

    if (saved.length > 0) {
      DataService.invalidateCache('generalTools');
    }

    // Notify Admins/Managers/Storekeepers if any asset was reported Damaged or Missing
    if (issueAlerts.length > 0) {
      const managers = await db.user
        .findMany({
          where: { status: 'active' },
          select: { id: true, role: true },
        })
        .catch(() => []);
      const alertRecipients = managers.filter((m) => canManageVerifications(m.role) && m.id !== user.id);
      const alertTitle = `⚠️ Asset Issue Reported by ${verifierName}`;
      const alertBody = issueAlerts.join('; ').slice(0, 300);
      await Promise.all(
        alertRecipients.map(async (m) => {
          await db.appNotification
            .create({
              data: { userId: m.id, title: alertTitle, body: alertBody, url: '/tools-and-assets', read: false },
            })
            .catch(() => {});
          await sendFcmPushToUser(m.id, alertTitle, alertBody, '/tools-and-assets').catch(() => {});
        })
      );
      DataService.invalidateCache('appNotifications');
    }

    publishRealtimeEvent('assetVerifications', undefined, 'update');
    if (saved.length > 0) {
      publishRealtimeEvent('generalTools', undefined, 'update');
    }
    if (issueAlerts.length > 0) {
      publishRealtimeEvent('appNotifications', undefined, 'create');
    }

    return NextResponse.json({ verifiedCount: saved.length, records: saved, month: windowInfo.month });
  } catch (error: any) {
    console.error('[AssetVerification POST] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to save asset verification' },
      { status: 500 }
    );
  }
}
