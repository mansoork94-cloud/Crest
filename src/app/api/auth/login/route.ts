import { NextResponse } from 'next/server';
import { DataService } from '@/services/data-service';
import { verifyPassword, createSessionToken } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();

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

    response.cookies.set('crest_session', token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return response;
  } catch (error: any) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
