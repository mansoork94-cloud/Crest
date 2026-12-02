import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { getRoleModulePermission, mergeWithDefaultMatrix } from '@/lib/permissions';
import { getLatestDeviceByUser } from '@/lib/device-logins';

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
  const role = String(user.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'manager') return null;
  return user;
}

export async function GET() {
  try {
    const admin = await getAuthenticatedAdmin();
    if (!admin) {
      return NextResponse.json({ error: 'Admin or Manager access required' }, { status: 403 });
    }

    const todayStr = new Date().toISOString().slice(0, 10);

    const [
      users,
      todayAttendances,
      clients,
      enquiries,
      followUps,
      meetings,
      salesCompanies,
      schedules,
      tickets,
      purchaseRequests,
    ] = await Promise.all([
      db.user.findMany({
        orderBy: { displayName: 'asc' },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          displayName: true,
          photoURL: true,
          phoneNumber: true,
          jobTitle: true,
          role: true,
          status: true,
          dutyStatus: true,
          jobType: true,
          lastLoginAt: true,
        },
      }),
      db.timeAttendance.findMany({
        where: { date: todayStr },
        orderBy: { checkInTime: 'desc' },
      }),
      db.client.findMany({
        orderBy: { name: 'asc' },
        take: 150,
      }),
      db.enquiry.findMany({
        orderBy: { createdAt: 'desc' },
        take: 80,
      }),
      db.followUp.findMany({
        orderBy: { updatedAt: 'desc' },
        take: 80,
      }),
      db.meeting.findMany({
        orderBy: { date: 'desc' },
        take: 60,
      }),
      db.salesCompany.findMany({
        orderBy: { createdAt: 'desc' },
        take: 80,
      }),
      db.schedule.findMany({
        orderBy: { date: 'desc' },
        take: 14,
      }),
      db.ticket.findMany({
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
      db.purchaseRequest.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    const latestDeviceMap = await getLatestDeviceByUser().catch(() => ({} as Record<string, any>));

    const userMap = new Map(
      users.map((u) => {
        const dev = latestDeviceMap[u.id] || null;
        return [
          u.id,
          {
            uid: u.id,
            email: u.email,
            displayName: u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
            photoURL: u.photoURL || null,
            phoneNumber: u.phoneNumber || '',
            jobTitle: u.jobTitle || '',
            role: u.role,
            status: u.status,
            dutyStatus: u.dutyStatus || 'on-duty',
            jobType: u.jobType || '',
            lastLoginAt: dev?.loginAt || u.lastLoginAt || null,
            lastPlatform: dev?.platform || null,
            lastDeviceModel: dev?.deviceModel || null,
            lastOsVersion: dev?.osVersion || null,
            lastIp: dev?.ipAddress || null,
          },
        ];
      })
    );

    const todaySchedule = schedules.find((s) => s.date === todayStr) || null;
    const parseJson = (raw: any, fallback: any) => {
      if (!raw) return fallback;
      if (typeof raw !== 'string') return raw;
      try {
        return JSON.parse(raw);
      } catch {
        return fallback;
      }
    };

    const offUids = new Set<string>([
      ...parseJson(todaySchedule?.offDayUids, []),
      ...parseJson(todaySchedule?.dayInLieuUids, []),
      ...parseJson(todaySchedule?.restDaySwapUids, []),
    ]);

    const checkedInIds = new Set(todayAttendances.map((a) => a.userId));
    const trackedRoles = new Set(['project staff', 'sales', 'manager', 'office-staff']);

    const notCheckedIn = users
      .filter(
        (u) =>
          trackedRoles.has(String(u.role || '').toLowerCase()) &&
          String(u.status || '').toLowerCase() === 'active' &&
          u.jobType !== 'Terminated' &&
          u.jobType !== 'Resigned' &&
          !checkedInIds.has(u.id) &&
          !offUids.has(u.id)
      )
      .map((u) => userMap.get(u.id)!);

    const liveAttendance = todayAttendances.map((a) => {
      const u = userMap.get(a.userId);
      return {
        id: a.id,
        userId: a.userId,
        userName: u?.displayName || 'Unknown',
        role: u?.role || '',
        date: a.date,
        checkInTime: a.checkInTime,
        checkOutTime: a.checkOutTime || null,
      };
    });

    const companyProfileRow = await db.companyProfile.findFirst().catch(() => null);
    let rawMatrix: any = null;
    try {
      const pm = (companyProfileRow as any)?.permissionMatrix;
      rawMatrix = typeof pm === 'string' ? JSON.parse(pm) : pm;
    } catch {
      rawMatrix = null;
    }
    const matrix = mergeWithDefaultMatrix(rawMatrix);
    const canCreateModules = getRoleModulePermission(matrix, admin.role, 'mobile_module_create') !== 'none';
    const canManageUsers = getRoleModulePermission(matrix, admin.role, 'mobile_user_management') !== 'none';

    return NextResponse.json({
      date: todayStr,
      mobilePermissions: {
        canCreateModules,
        canManageUsers,
      },
      users: Array.from(userMap.values()),
      liveAttendance,
      notCheckedIn,
      todayScheduleConfigured: Boolean(todaySchedule),
      recentSchedules: schedules.map((s) => ({
        id: s.id,
        date: s.date,
        offCount:
          parseJson(s.offDayUids, []).length +
          parseJson(s.dayInLieuUids, []).length +
          parseJson(s.restDaySwapUids, []).length,
      })),
      clients: clients.map((c) => ({
        id: c.id,
        name: c.name,
        companyName: c.companyName,
        email: c.email || '',
        mobileNumber: c.mobileNumber || '',
        emirates: c.emirates || '',
        amcType: c.amcType || '',
        status: c.status || 'Open',
      })),
      enquiries: enquiries.map((e) => ({
        id: e.id,
        title: e.title,
        prospectName: e.prospectName,
        companyName: e.companyName || '',
        status: e.status,
        priority: e.priority,
        assignedToName: e.assignedToName || '',
      })),
      followUps: followUps.map((f) => ({
        id: f.id,
        title: f.title,
        type: f.type,
        status: f.status,
        companyName: f.companyName || '',
        assignedToName: f.assignedToName || '',
      })),
      meetings: meetings.map((m) => ({
        id: m.id,
        title: m.title,
        clientName: m.clientName || '',
        date: m.date,
        time: m.time,
        status: m.status,
        meetingType: m.meetingType || 'Offline',
      })),
      salesCompaniesCount: salesCompanies.length,
      tickets: tickets.map((t) => ({
        id: t.id,
        title: t.title,
        clientName: t.clientName,
        status: t.status,
        priority: t.priority,
        submittedByName: t.submittedByName,
      })),
      purchaseRequests: purchaseRequests.map((pr) => ({
        id: pr.id,
        title: pr.title,
        projectName: pr.projectName || '',
        status: pr.status,
        requestedByName: pr.requestedByName,
      })),
    });
  } catch (error: any) {
    console.error('[Admin Mobile Summary GET] Error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to load admin summary' }, { status: 500 });
  }
}
