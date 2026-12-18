import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, deleteApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { shouldSendNotificationToUser } from '@/lib/user-notification-prefs';

function findServiceAccountPath(): string | null {
  const cwd = process.cwd();
  const explicit = path.join(cwd, 'firebase-service-account.json');
  if (fs.existsSync(explicit)) return explicit;

  try {
    const files = fs.readdirSync(cwd);
    const match = files.find((f) => f.includes('firebase-adminsdk') && f.endsWith('.json'));
    if (match) return path.join(cwd, match);
  } catch {
    // ignore
  }
  return null;
}

function loadServiceAccountFromEnv(): Record<string, any> | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed?.private_key && typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      return parsed;
    } catch (e: any) {
      console.warn('[FCM] Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', e?.message);
    }
  }

  const rawBase64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim();
  if (rawBase64) {
    try {
      const decoded = Buffer.from(rawBase64, 'base64').toString('utf-8');
      const parsed = JSON.parse(decoded);
      if (parsed?.private_key && typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      return parsed;
    } catch (e: any) {
      console.warn('[FCM] Invalid FIREBASE_SERVICE_ACCOUNT_BASE64:', e?.message);
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();
  if (projectId && clientEmail && privateKey) {
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey.replace(/\\n/g, '\n'),
    };
  }

  return null;
}

async function loadServiceAccountFromDb(): Promise<Record<string, any> | null> {
  try {
    const doc = await DataService.getDoc('systemSettings', 'fcm-config');
    if (doc?.project_id && doc?.client_email && doc?.private_key) {
      return {
        project_id: String(doc.project_id).trim(),
        client_email: String(doc.client_email).trim(),
        private_key: String(doc.private_key).replace(/\\n/g, '\n'),
      };
    }
  } catch {
    // table may not exist yet
  }
  return null;
}

export async function resetFirebaseAdminApp(): Promise<void> {
  const apps = getApps();
  for (const app of apps) {
    try {
      await deleteApp(app);
    } catch {
      // ignore
    }
  }
}

export async function getFirebaseCredentialStatus(): Promise<{
  configured: boolean;
  source: 'database' | 'env' | 'file' | 'none';
  projectId: string | null;
  clientEmail: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}> {
  try {
    const doc = await DataService.getDoc('systemSettings', 'fcm-config');
    if (doc?.project_id && doc?.client_email && doc?.private_key) {
      return {
        configured: true,
        source: 'database',
        projectId: String(doc.project_id),
        clientEmail: String(doc.client_email),
        updatedAt: doc.updatedAt || null,
        updatedBy: doc.updatedBy || null,
      };
    }
  } catch {
    // ignore
  }

  const envAcc = loadServiceAccountFromEnv();
  if (envAcc) {
    return {
      configured: true,
      source: 'env',
      projectId: envAcc.project_id || null,
      clientEmail: envAcc.client_email || null,
      updatedAt: null,
      updatedBy: null,
    };
  }

  const filePath = findServiceAccountPath();
  if (filePath) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      return {
        configured: true,
        source: 'file',
        projectId: parsed?.project_id || null,
        clientEmail: parsed?.client_email || null,
        updatedAt: null,
        updatedBy: null,
      };
    } catch {
      // ignore
    }
  }

  return {
    configured: false,
    source: 'none',
    projectId: null,
    clientEmail: null,
    updatedAt: null,
    updatedBy: null,
  };
}

export async function ensureFirebaseAdmin(): Promise<boolean> {
  if (getApps().length > 0) {
    return true;
  }

  try {
    const dbAccount = await loadServiceAccountFromDb();
    if (dbAccount) {
      initializeApp({
        credential: cert(dbAccount),
      });
      console.log('[FCM] Firebase Admin initialized from MySQL database settings.');
      return true;
    }

    const envAccount = loadServiceAccountFromEnv();
    if (envAccount) {
      initializeApp({
        credential: cert(envAccount),
      });
      console.log('[FCM] Firebase Admin initialized from environment variables.');
      return true;
    }

    const credPath = findServiceAccountPath();
    if (!credPath) {
      console.warn(
        '[FCM] No Firebase service account found in DB settings, environment variables, or local file.'
      );
      return false;
    }

    const raw = fs.readFileSync(credPath, 'utf-8');
    const serviceAccount = JSON.parse(raw);
    initializeApp({
      credential: cert(serviceAccount),
    });
    console.log('[FCM] Firebase Admin initialized from local service account file.');
    return true;
  } catch (err: any) {
    console.error('[FCM] Failed to initialize firebase-admin:', err?.message || err);
    return false;
  }
}

export function parseStoredPushTokens(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return Array.from(
          new Set(
            parsed
              .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
              .map((t) => t.trim())
          )
        );
      }
    } catch {
      // fall through to single token
    }
  }
  return [trimmed];
}

export function serializePushTokens(tokens: string[]): string | null {
  const unique = Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean)));
  if (unique.length === 0) return null;
  if (unique.length === 1) return unique[0];
  return JSON.stringify(unique.slice(-5));
}

export async function sendFcmPushToUser(
  userId: string,
  title: string,
  body: string,
  url?: string | null
) {
  if (!userId) return;

  try {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { fcmToken: true, displayName: true, email: true, role: true, dashboardSettings: true },
    });

    if (!shouldSendNotificationToUser(user?.dashboardSettings, title, url, undefined, user?.role)) {
      console.log(`[FCM] Skipped push for user ${userId} (disabled by user notification settings)`);
      return;
    }

    const allTokens = parseStoredPushTokens(user?.fcmToken);
    if (allTokens.length === 0) {
      console.log(`[FCM] No push token registered for user ${userId}`);
      return;
    }

    const expoTokens = allTokens.filter(
      (t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken[')
    );
    const fcmTokens = allTokens.filter(
      (t) => !t.startsWith('ExponentPushToken[') && !t.startsWith('ExpoPushToken[')
    );

    const accountLabel = (user?.displayName || user?.email || '').trim();
    const otherTokenUsers = await db.user
      .findMany({
        where: {
          id: { not: userId },
          OR: allTokens.map((t) => ({ fcmToken: { contains: t } })),
        },
        select: { fcmToken: true },
      })
      .catch(() => [] as Array<{ fcmToken: string | null }>);

    const sharedTokens = new Set<string>();
    for (const other of otherTokenUsers) {
      for (const otherTok of parseStoredPushTokens(other.fcmToken)) {
        if (allTokens.includes(otherTok)) sharedTokens.add(otherTok);
      }
    }

    const deadTokens = new Set<string>();
    const baseTitle = title || 'CREST Update';

    // 1. Send to iOS / Expo Push Tokens via Expo Push API (APNs)
    if (expoTokens.length > 0) {
      try {
        const messages = expoTokens.map((token) => {
          const isMultiAccountDevice = sharedTokens.has(token) && accountLabel.length > 0;
          return {
            to: token,
            sound: 'default',
            title: baseTitle,
            ...(isMultiAccountDevice ? { subtitle: accountLabel } : {}),
            body: body || '',
            badge: 1,
            priority: 'high',
            data: {
              title: baseTitle,
              body: body || '',
              url: url || '/',
              targetUid: userId,
              targetName: accountLabel,
            },
          };
        });
        const expoRes = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-Encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(messages),
        });
        const expoJson: any = await expoRes.json().catch(() => null);
        const tickets: any[] = Array.isArray(expoJson?.data) ? expoJson.data : [];
        tickets.forEach((ticket, idx) => {
          if (ticket?.status === 'error' && ticket?.details?.error === 'DeviceNotRegistered') {
            if (expoTokens[idx]) deadTokens.add(expoTokens[idx]);
          }
        });
        console.log(`[ExpoPush] Sent ${expoTokens.length} iOS push(es) to user ${userId}`);
      } catch (err: any) {
        console.warn('[ExpoPush] Push send error:', err?.message || err);
      }
    }

    // 2. Send to Android / Web FCM tokens via Firebase Admin
    if (fcmTokens.length > 0 && (await ensureFirebaseAdmin())) {
      await Promise.all(
        fcmTokens.map(async (token) => {
          const isMultiAccountDevice = sharedTokens.has(token) && accountLabel.length > 0;
          const displayTitle = isMultiAccountDevice
            ? `[${accountLabel}] ${baseTitle}`
            : baseTitle;

          try {
            const messageId = await getMessaging().send({
              token,
              notification: {
                title: displayTitle,
                body: body || '',
              },
              data: {
                title: baseTitle,
                body: body || '',
                url: url || '/',
                targetUid: userId,
                targetName: accountLabel,
              },
              android: {
                priority: 'high',
                notification: {
                  channelId: 'crest_field_alerts',
                  sound: 'default',
                  priority: 'max',
                  visibility: 'public',
                },
              },
              apns: {
                headers: {
                  'apns-priority': '10',
                },
                payload: {
                  aps: {
                    alert: {
                      title: baseTitle,
                      ...(isMultiAccountDevice ? { subtitle: accountLabel } : {}),
                      body: body || '',
                    },
                    sound: 'default',
                    badge: 1,
                  },
                },
              },
            });
            console.log(`[FCM] Push sent to user ${userId}: ${messageId}`);
          } catch (err: any) {
            const code = err?.errorInfo?.code || err?.code || '';
            console.warn('[FCM] Push send error:', code, err?.message || err);
            if (code === 'messaging/registration-token-not-registered') {
              deadTokens.add(token);
            }
          }
        })
      );
    }

    if (deadTokens.size > 0) {
      const remaining = allTokens.filter((t) => !deadTokens.has(t));
      await db.user
        .update({
          where: { id: userId },
          data: { fcmToken: serializePushTokens(remaining) },
        })
        .catch(() => {});
    }
  } catch (err: any) {
    console.warn('[FCM] Unexpected push error:', err?.message || err);
  }
}

function extractUidList(raw: any): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item : item?.uid || item?.userId || item?.id || ''))
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return extractUidList(parsed);
    } catch {
      return raw.trim() ? [raw.trim()] : [];
    }
  }
  return [];
}

export function extractTroubleshootingAssigneeUids(record: any): string[] {
  if (!record) return [];
  const uids = new Set<string>([
    ...extractUidList(record.memberUids),
    ...extractUidList(record.members),
    ...extractUidList(record.assistanceUids),
  ]);
  if (typeof record.assistanceUid === 'string' && record.assistanceUid.trim()) {
    uids.add(record.assistanceUid.trim());
  }
  return Array.from(uids);
}

export async function notifyTroubleshootingAssignees(
  record: any,
  targetUserIds: string[],
  isUpdate = false
) {
  if (!record || targetUserIds.length === 0) return;

  const title = isUpdate ? 'Assigned to Troubleshooting' : 'New Troubleshooting Assigned';
  const clientPart = record.clientName ? ` • ${record.clientName}` : '';
  const typePart = record.supportType ? ` (${record.supportType})` : '';
  const datePart = record.sessionDate || record.date ? ` on ${record.sessionDate || record.date}` : '';
  const body = `${record.title || 'Troubleshooting Session'}${clientPart}${typePart}${datePart}`;
  const url = record.id ? `/troubleshooting/${record.id}/edit` : '/troubleshooting';

  await Promise.all(
    targetUserIds.map(async (userId) => {
      try {
        await db.appNotification.create({
          data: {
            userId,
            title,
            body,
            url,
            read: false,
          },
        });
      } catch (err: any) {
        console.warn('[Notifications] Failed to save AppNotification:', err?.message || err);
      }

      await sendFcmPushToUser(userId, title, body, url).catch(() => {});
    })
  );
}
