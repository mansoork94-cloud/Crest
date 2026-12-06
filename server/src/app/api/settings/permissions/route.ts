import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { DEFAULT_PERMISSION_MATRIX, mergeWithDefaultMatrix } from '@/lib/permissions';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

async function getAuthenticatedUser() {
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

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const saved = await DataService.getDoc('rolePermissions', 'matrix').catch(() => null);
    const matrix = mergeWithDefaultMatrix(saved?.matrix || null);

    return NextResponse.json({
      matrix,
      updatedAt: saved?.updatedAt || null,
      updatedBy: saved?.updatedBy || null,
      canEdit: String(user.role || '').toLowerCase() === 'admin',
    });
  } catch (error: any) {
    console.error('[Permissions GET] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to load permissions' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user || String(user.role || '').toLowerCase() !== 'admin') {
      return NextResponse.json({ error: 'Only Admins can update the permission matrix.' }, { status: 403 });
    }

    const body = await request.json();
    const isReset = body?.action === 'reset';
    const matrix = isReset ? DEFAULT_PERMISSION_MATRIX : mergeWithDefaultMatrix(body?.matrix);
    const updatedAt = new Date().toISOString();
    const updatedBy =
      user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;

    await DataService.ensureCollectionTableExists('rolePermissions');
    await DataService.createDoc('rolePermissions', {
      id: 'matrix',
      matrix,
      updatedAt,
      updatedBy,
    });

    publishRealtimeEvent('permissions', 'matrix', 'update');

    return NextResponse.json({
      success: true,
      matrix,
      updatedAt,
      updatedBy,
    });
  } catch (error: any) {
    console.error('[Permissions POST] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to save permissions' }, { status: 500 });
  }
}
