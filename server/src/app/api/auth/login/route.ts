import { NextResponse } from 'next/server';
import { DataService } from '@/services/data-service';
import { verifyPassword, createSessionToken } from '@/lib/auth';
import { COOKIE_NAME, sessionCookieOptions } from '@/lib/session-cookie';
import { extractClientIp, recordUserDeviceLogin } from '@/lib/device-logins';
import { notifyAdminsOnUserLogin } from '@/lib/admin-update-notifications';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, deviceInfo } = body || {};

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const user = await DataService.getUserByEmail(email);

    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const isPasswordValid = await verifyPassword(password, user.passwordHash);

    if (!isPasswordValid) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    if (user.status === 'inactive' || user.status === 'disabled') {
      return NextResponse.json({ error: 'Your account is currently inactive. Please contact an administrator to activate your account.' }, { status: 403 });
    }

    const token = await createSessionToken({
      uid: user.id,
      email: user.email,
      role: user.role,
    });

    const response = NextResponse.json({
      sessionToken: token,
      user: {
        uid: user.id,
        email: user.email,
        displayName: user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        photoURL: user.photoURL || null,
        signatureURL: user.signatureURL || null,
        role: user.role,
        status: user.status,
      },
    });

    const forwardedProto = request.headers.get('x-forwarded-proto');
    const isHttps = forwardedProto === 'https' || request.url.startsWith('https://');

    response.cookies.set(COOKIE_NAME, token, sessionCookieOptions(isHttps));

    // Record device & login metadata (also updates User.lastLoginAt)
    const ipAddress = extractClientIp(request);
    const userAgent = request.headers.get('user-agent') || '';
    const displayName = user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
    const rawDevice = deviceInfo && typeof deviceInfo === 'object' ? deviceInfo : null;

    await recordUserDeviceLogin({
      userId: user.id,
      userEmail: user.email,
      userName: displayName,
      deviceInfo: rawDevice,
      ipAddress,
      userAgent,
    }).catch(() => {});

    publishRealtimeEvent('users', user.id, 'update');
    publishRealtimeEvent('userDevices', user.id, 'update');

    notifyAdminsOnUserLogin({
      userId: user.id,
      userName: displayName,
      userEmail: user.email,
      platform: String(rawDevice?.platform || 'Web'),
      deviceModel: String(rawDevice?.deviceModel || (userAgent.includes('Windows') ? 'PC Browser (Windows)' : 'Web Browser')),
      ipAddress,
    }).catch(() => {});

    return response;
  } catch (error: any) {
    console.error('Login error:', error);
    const msg = String(error?.message || error || '');
    if (msg.includes('max_connections_per_hour') || msg.includes('1226')) {
      return NextResponse.json(
        {
          error:
            'Database connection limit reached (500 connections/hour on Hostinger MySQL). Wait a few minutes for the hourly limit to reset or reset/switch the MySQL user in Hostinger hPanel.',
        },
        { status: 503 }
      );
    }
    if (msg.includes("Can't reach database server") || msg.includes('ECONNREFUSED')) {
      return NextResponse.json(
        { error: 'Unable to connect to the database server. Please try again shortly.' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
