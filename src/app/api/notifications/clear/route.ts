import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';

export async function DELETE() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('crest_session')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const payload = await verifySessionToken(token);
    if (!payload?.uid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const result = await db.appNotification.deleteMany({
      where: { userId: payload.uid },
    });

    return NextResponse.json({ success: true, cleared: result.count });
  } catch (error: any) {
    console.error('Clear notifications error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to clear notifications' }, { status: 500 });
  }
}
