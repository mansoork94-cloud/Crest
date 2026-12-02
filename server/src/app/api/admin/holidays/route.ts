import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { sendFcmPushToUser } from '@/lib/fcm';
import { deletePublicHoliday, listPublicHolidays, updatePublicHoliday, upsertPublicHoliday } from '@/lib/holidays';

async function getSessionUser() {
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

function canManageHolidays(role?: string | null): boolean {
  const r = String(role || '').toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'manager' || r === 'office-staff';
}

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const holidays = await listPublicHolidays();
    return NextResponse.json({ holidays });
  } catch (error: any) {
    console.error('[Holidays GET] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to load holidays' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user || !canManageHolidays(user.role)) {
      return NextResponse.json({ error: 'Admin or Manager access required' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const startDate = String(body?.startDate || body?.date || '').trim();
    const endDate = String(body?.endDate || startDate).trim();
    const name = String(body?.name || '').trim();
    const type = body?.type === 'Normal Holiday' ? 'Normal Holiday' : 'Public Holiday';
    const note = String(body?.note || '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      return NextResponse.json({ error: 'Valid start date (YYYY-MM-DD) is required' }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return NextResponse.json({ error: 'Valid end date (YYYY-MM-DD) is required' }, { status: 400 });
    }
    if (endDate < startDate) {
      return NextResponse.json({ error: 'End date cannot be earlier than start date' }, { status: 400 });
    }
    if (!name) {
      return NextResponse.json({ error: 'Holiday name is required' }, { status: 400 });
    }

    // Expand date range (capped at 31 days for safety)
    const dates: string[] = [];
    const [sy, sm, sd] = startDate.split('-').map(Number);
    const [ey, em, ed] = endDate.split('-').map(Number);
    const cur = new Date(Date.UTC(sy, sm - 1, sd));
    const end = new Date(Date.UTC(ey, em - 1, ed));
    while (cur <= end && dates.length < 31) {
      const y = cur.getUTCFullYear();
      const m = String(cur.getUTCMonth() + 1).padStart(2, '0');
      const d = String(cur.getUTCDate()).padStart(2, '0');
      dates.push(`${y}-${m}-${d}`);
      cur.setUTCDate(cur.getUTCDate() + 1);
    }

    const savedHolidays = [];
    for (const d of dates) {
      const h = await upsertPublicHoliday({
        date: d,
        name,
        type,
        note,
        createdByUid: user.id,
        createdByName: user.displayName || user.email,
      });
      savedHolidays.push(h);
    }

    // Notify all active staff about the newly announced holiday (in-app + FCM push)
    try {
      const activeStaff = await db.user.findMany({
        where: { status: 'active' },
        select: { id: true, role: true },
      });
      const dateLabel = startDate === endDate ? startDate : `${startDate} to ${endDate}`;
      const title = `${type}: ${name} (${dateLabel})`;
      const bodyText = `${name} (${type}) has been announced for ${dateLabel}.${note ? ` ${note}` : ''}`;
      const url = '/schedule';

      await Promise.all(
        activeStaff
          .filter((u) => String(u.role || '').toLowerCase() !== 'client')
          .map(async (u) => {
            await db.appNotification
              .create({
                data: {
                  userId: u.id,
                  title,
                  body: bodyText,
                  url,
                  read: false,
                },
              })
              .catch(() => {});
            await sendFcmPushToUser(u.id, title, bodyText, url).catch(() => {});
          })
      );
      DataService.invalidateCache('appNotifications');
    } catch (notifyErr: any) {
      console.warn('[Holidays POST] Notification warning:', notifyErr?.message || notifyErr);
    }

    return NextResponse.json({ holiday: savedHolidays[0], holidays: savedHolidays });
  } catch (error: any) {
    console.error('[Holidays POST] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to save holiday' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user || !canManageHolidays(user.role)) {
      return NextResponse.json({ error: 'Admin or Manager access required' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const id = String(body?.id || '').trim();
    const date = String(body?.date || body?.startDate || '').trim();
    const name = String(body?.name || '').trim();
    const type = body?.type === 'Normal Holiday' ? 'Normal Holiday' : 'Public Holiday';
    const note = String(body?.note || '').trim();

    if (!id) {
      return NextResponse.json({ error: 'Holiday id is required' }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: 'Valid date (YYYY-MM-DD) is required' }, { status: 400 });
    }
    if (!name) {
      return NextResponse.json({ error: 'Holiday name is required' }, { status: 400 });
    }

    const holiday = await updatePublicHoliday(id, { date, name, type, note });
    return NextResponse.json({ holiday, holidays: [holiday] });
  } catch (error: any) {
    console.error('[Holidays PATCH] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to update holiday' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user || !canManageHolidays(user.role)) {
      return NextResponse.json({ error: 'Admin or Manager access required' }, { status: 403 });
    }
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Holiday id is required' }, { status: 400 });
    }
    await deletePublicHoliday(id);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Holidays DELETE] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to delete holiday' }, { status: 500 });
  }
}
