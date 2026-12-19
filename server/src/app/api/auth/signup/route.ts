import { NextResponse } from 'next/server';
import { DataService } from '@/services/data-service';
import { hashPassword } from '@/lib/auth';
import { generateNextStaffId } from '@/lib/staff-id-server';
import { db } from '@/lib/db';
import { sendFcmPushToUser } from '@/lib/fcm';
import { shouldSendNotificationToUser } from '@/lib/user-notification-prefs';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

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

    publishRealtimeEvent('users', user.id, 'create');

    // Notify all active users who have "New User Sign-Up Alerts" enabled (Admin & Manager by default)
    try {
      const activeUsers = await db.user.findMany({
        where: {
          status: 'active',
        },
        select: {
          id: true,
          role: true,
          dashboardSettings: true,
        },
      });

      const title = 'New User Sign-Up Pending Approval';
      const phonePart = phoneNumber ? ` • ${phoneNumber}` : '';
      const notifBody = `${displayName} (${email}${phonePart}) signed up and is waiting for approval.`;
      const url = '/users';

      let notifiedAny = false;
      for (const recipient of activeUsers) {
        if (recipient.id === user.id) continue;
        if (
          !shouldSendNotificationToUser(
            recipient.dashboardSettings,
            title,
            url,
            'newUserSignups',
            recipient.role
          )
        ) {
          continue;
        }
        try {
          await db.appNotification.create({
            data: {
              userId: recipient.id,
              title,
              body: notifBody,
              url,
              read: false,
            },
          });
          await sendFcmPushToUser(recipient.id, title, notifBody, url);
          notifiedAny = true;
        } catch {
          // ignore per-recipient push errors
        }
      }

      if (notifiedAny) {
        DataService.invalidateCache('appNotifications');
        publishRealtimeEvent('appNotifications', undefined, 'create');
      }
    } catch (notifyErr) {
      console.warn('[Signup] Failed to notify admins/managers:', notifyErr);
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
