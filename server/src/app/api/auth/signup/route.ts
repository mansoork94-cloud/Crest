import { NextResponse } from 'next/server';
import { DataService } from '@/services/data-service';
import { hashPassword, createSessionToken } from '@/lib/auth';
import { generateNextStaffId } from '@/lib/staff-id-server';

export async function POST(request: Request) {
  try {
    const { email, password, firstName, lastName, phoneNumber } = await request.json();

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const existingUser = await DataService.getUserByEmail(email);
    if (existingUser) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const displayName = `${firstName || ''} ${lastName || ''}`.trim() || email;
    const nextStaffId = await generateNextStaffId();

    const user = await DataService.createUser({
      email,
      passwordHash,
      firstName: firstName || '',
      lastName: lastName || '',
      displayName,
      phoneNumber: phoneNumber || '',
      staffId: nextStaffId,
      role: 'project staff',
      status: 'inactive',
      dutyStatus: 'on-duty',
    });

    if (!user) {
      return NextResponse.json({ error: 'Failed to create user account' }, { status: 500 });
    }

    return NextResponse.json({
      message: 'Account created successfully! Your account is currently inactive pending administrator approval.',
      user: {
        uid: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        status: user.status,
      },
    });
  } catch (error: any) {
    console.error('Signup error:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
