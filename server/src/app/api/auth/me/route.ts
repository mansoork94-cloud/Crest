import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { DataService } from '@/services/data-service';

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('crest_session')?.value;

    if (!token) {
      return NextResponse.json({ user: null });
    }

    const payload = await verifySessionToken(token);

    if (!payload) {
      return NextResponse.json({ user: null });
    }

    const user = (await DataService.getUserById(payload.uid))
      || (payload.email ? await DataService.getUserByEmail(payload.email) : null);

    if (!user || user.status === 'inactive' || user.status === 'disabled') {
      return NextResponse.json({ user: null });
    }

    return NextResponse.json({
      user: {
        uid: user.id,
        email: user.email,
        displayName: user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        photoURL: user.photoURL || null,
        signatureURL: user.signatureURL || null,
        role: user.role,
        status: user.status,
        dashboardSettings: user.dashboardSettings || {},
      },
    });
  } catch (error) {
    console.error('Auth check error:', error);
    return NextResponse.json({ user: null });
  }
}
