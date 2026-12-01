import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { db } from '@/lib/db';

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

function ensureFirebaseAdmin(): boolean {
  if (getApps().length > 0) {
    return true;
  }

  try {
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
        '[FCM] No Firebase service account found. Set FIREBASE_SERVICE_ACCOUNT_BASE64 (or FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY) or place firebase-service-account.json in server/.'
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
  if (!ensureFirebaseAdmin()) return;

  try {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { fcmToken: true },
    });

    const tokens = parseStoredPushTokens(user?.fcmToken).filter(
      (t) => !t.startsWith('ExponentPushToken[') && !t.startsWith('ExpoPushToken[')
    );
    if (tokens.length === 0) {
      console.log(`[FCM] No fcmToken registered for user ${userId}`);
      return;
    }

    const deadTokens = new Set<string>();

    await Promise.all(
      tokens.map(async (token) => {
        try {
          const messageId = await getMessaging().send({
            token,
            notification: {
              title: title || 'CREST Update',
              body: body || '',
            },
            data: {
              title: title || 'CREST Update',
              body: body || '',
              url: url || '/',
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
                    title: title || 'CREST Update',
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

    if (deadTokens.size > 0) {
      const remaining = tokens.filter((t) => !deadTokens.has(t));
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
