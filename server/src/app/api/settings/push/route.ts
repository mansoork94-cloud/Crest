import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import {
  ensureFirebaseAdmin,
  getFirebaseCredentialStatus,
  parseStoredPushTokens,
  resetFirebaseAdminApp,
  sendFcmPushToUser,
} from '@/lib/fcm';

async function getAuthenticatedAdmin() {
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
  if (String(user.role || '').toLowerCase() !== 'admin') return null;
  return user;
}

export async function GET() {
  try {
    const admin = await getAuthenticatedAdmin();
    if (!admin) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const [status, users] = await Promise.all([
      getFirebaseCredentialStatus(),
      db.user.findMany({
        where: { status: 'active' },
        select: { id: true, displayName: true, email: true, role: true, fcmToken: true },
        orderBy: { displayName: 'asc' },
      }),
    ]);

    const registeredUsers = users
      .map((u) => {
        const tokens = parseStoredPushTokens(u.fcmToken).filter(
          (t) => !t.startsWith('ExponentPushToken[') && !t.startsWith('ExpoPushToken[')
        );
        return {
          uid: u.id,
          displayName: u.displayName || u.email,
          email: u.email,
          role: u.role,
          tokenCount: tokens.length,
        };
      })
      .filter((u) => u.tokenCount > 0);

    return NextResponse.json({
      ...status,
      registeredDevicesCount: registeredUsers.reduce((acc, u) => acc + u.tokenCount, 0),
      registeredUsers,
    });
  } catch (error: any) {
    console.error('[Settings Push GET] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to load push settings' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await getAuthenticatedAdmin();
    if (!admin) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const action = String(body.action || 'save');

    if (action === 'clear') {
      await DataService.deleteDoc('systemSettings', 'fcm-config').catch(() => {});
      await resetFirebaseAdminApp();
      const status = await getFirebaseCredentialStatus();
      return NextResponse.json({ success: true, ...status });
    }

    if (action === 'test') {
      const targetUid = String(body.userId || admin.id).trim();
      const ready = await ensureFirebaseAdmin();
      if (!ready) {
        return NextResponse.json(
          { error: 'Firebase credentials are not configured yet.' },
          { status: 400 }
        );
      }

      const targetUser = await db.user.findUnique({
        where: { id: targetUid },
        select: { id: true, displayName: true, email: true, fcmToken: true },
      });
      const tokens = parseStoredPushTokens(targetUser?.fcmToken).filter(
        (t) => !t.startsWith('ExponentPushToken[') && !t.startsWith('ExpoPushToken[')
      );
      if (tokens.length === 0) {
        return NextResponse.json(
          { error: `${targetUser?.displayName || 'Selected user'} has no registered Android/iOS FCM token yet. Sign in on mobile first.` },
          { status: 400 }
        );
      }

      const title = 'CREST Push Test Successful';
      const msg = `Cloud FCM push notification verified at ${new Date().toLocaleTimeString()}.`;
      await db.appNotification.create({
        data: { userId: targetUid, title, body: msg, url: '/dashboard', read: false },
      });
      await sendFcmPushToUser(targetUid, title, msg, '/dashboard');
      return NextResponse.json({
        success: true,
        message: `Test push sent to ${targetUser?.displayName || targetUser?.email} (${tokens.length} device token).`,
      });
    }

    // action === 'save'
    let parsed: any = null;
    if (typeof body.serviceAccountJson === 'string' && body.serviceAccountJson.trim()) {
      try {
        parsed = JSON.parse(body.serviceAccountJson.trim());
      } catch {
        return NextResponse.json({ error: 'Invalid JSON format. Please upload the exact Firebase service account .json file.' }, { status: 400 });
      }
    } else if (body.projectId && body.clientEmail && body.privateKey) {
      parsed = {
        project_id: String(body.projectId).trim(),
        client_email: String(body.clientEmail).trim(),
        private_key: String(body.privateKey),
      };
    }

    if (!parsed?.project_id || !parsed?.client_email || !parsed?.private_key) {
      return NextResponse.json(
        { error: 'Service account JSON must contain project_id, client_email, and private_key.' },
        { status: 400 }
      );
    }

    const updatedAt = new Date().toISOString();
    const updatedBy =
      admin.displayName || `${admin.firstName || ''} ${admin.lastName || ''}`.trim() || admin.email;

    await DataService.ensureCollectionTableExists('systemSettings');
    await DataService.createDoc('systemSettings', {
      id: 'fcm-config',
      project_id: String(parsed.project_id).trim(),
      client_email: String(parsed.client_email).trim(),
      private_key: String(parsed.private_key).replace(/\\n/g, '\n'),
      updatedAt,
      updatedBy,
    });

    await resetFirebaseAdminApp();
    const ok = await ensureFirebaseAdmin();
    if (!ok) {
      return NextResponse.json(
        { error: 'Saved credentials could not initialize Firebase Admin. Check private_key formatting.' },
        { status: 400 }
      );
    }

    const status = await getFirebaseCredentialStatus();
    return NextResponse.json({ success: true, ...status });
  } catch (error: any) {
    console.error('[Settings Push POST] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to save push settings' }, { status: 500 });
  }
}
