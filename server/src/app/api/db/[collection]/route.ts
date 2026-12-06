import { NextResponse } from 'next/server';
import { DataService } from '@/services/data-service';
import { sendFcmPushToUser } from '@/lib/fcm';
import { notifyAssignmentsOnCreate } from '@/lib/assignment-notifications';
import { notifyPointsAchievedOnCreate } from '@/lib/points-notifications';
import { notifyAdminsOnUserModuleChange } from '@/lib/admin-update-notifications';
import { syncScheduleAssignmentsToModules } from '@/lib/schedule-assignment-sync';
import { checkHolidayCheckInBlock } from '@/lib/holiday-checkin-guard';
import { syncUserToBranchDevices } from '@/lib/zkteco-adms';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ collection: string }> }
) {
  try {
    const { collection } = await params;
    let items: any[] = await DataService.getCollection(collection);

    if (collection.toLowerCase() === 'projects' && Array.isArray(items) && items.length > 0) {
      try {
        const schedules: any[] = await DataService.getCollection('schedules');
        const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date());
        const scheduledProjectIds = new Set<string>();
        const scheduledSiteIds = new Set<string>();

        for (const s of schedules || []) {
          if (String(s?.date || '').slice(0, 10) !== todayStr) continue;
          let assignments = s?.assignments;
          if (typeof assignments === 'string') {
            try { assignments = JSON.parse(assignments); } catch { assignments = null; }
          }
          if (!assignments || typeof assignments !== 'object') continue;

          if (assignments.projects && typeof assignments.projects === 'object') {
            for (const [projId, uids] of Object.entries(assignments.projects)) {
              if (Array.isArray(uids) && uids.length > 0) {
                scheduledProjectIds.add(String(projId));
              }
            }
          }
          if (assignments.projectSites && typeof assignments.projectSites === 'object') {
            for (const [siteId, uids] of Object.entries(assignments.projectSites)) {
              if (Array.isArray(uids) && uids.length > 0) {
                scheduledSiteIds.add(String(siteId));
              }
            }
          }
        }

        items = items.map((proj: any) => {
          let isScheduledToday = scheduledProjectIds.has(String(proj?.id || ''));
          if (!isScheduledToday && scheduledSiteIds.size > 0) {
            let sites = proj?.projectSites;
            if (typeof sites === 'string') {
              try { sites = JSON.parse(sites); } catch { sites = []; }
            }
            if (Array.isArray(sites)) {
              isScheduledToday = sites.some((site: any) => scheduledSiteIds.has(String(site?.id || '')));
            }
          }
          return { ...proj, isScheduledToday };
        });
      } catch (schedErr) {
        console.warn('Could not attach isScheduledToday to projects:', schedErr);
      }
    }

    return NextResponse.json(
      { data: items },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (error: any) {
    console.error(`Error fetching collection:`, error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ collection: string }> }
) {
  try {
    const { collection } = await params;
    const body = await request.json();
    const skipNotifications = request.headers.get('x-skip-notifications') === 'true';

    // Block check-in on Public Holidays if the user is not assigned on that day's schedule
    if (collection.toLowerCase() === 'timeattendance' && body?.userId) {
      const holidayGuard = await checkHolidayCheckInBlock(body.userId, body.date);
      if (holidayGuard.blocked) {
        return NextResponse.json(
          {
            error: holidayGuard.reason,
            code: 'PUBLIC_HOLIDAY_NO_SCHEDULE',
            holidayName: holidayGuard.holidayName,
          },
          { status: 403 }
        );
      }
    }

    const created = await DataService.createDoc(collection, body);
    if (!created) {
      return NextResponse.json(
        { error: `Failed to save record in ${collection}`, data: null },
        { status: 422 }
      );
    }
    const lowerCollection = collection.toLowerCase();
    let zktecoQueued = 0;
    if (lowerCollection === 'users' || lowerCollection === 'userprofiles') {
      zktecoQueued = await syncUserToBranchDevices(created as any).catch(() => 0);
    }
    if (lowerCollection === 'schedules' && (body?.assignments || (created as any)?.assignments)) {
      await syncScheduleAssignmentsToModules(body?.assignments || (created as any)?.assignments).catch(() => {});
    }
    if (!skipNotifications) {
      const lowerCol = collection.toLowerCase();
      if (
        (lowerCol === 'appnotifications' || lowerCol === 'appnotification' || lowerCol === 'notifications') &&
        body?.userId
      ) {
        sendFcmPushToUser(body.userId, body.title || 'CREST Update', body.body || '', body.url).catch(() => {});
      } else {
        notifyAssignmentsOnCreate(collection, created || body).catch(() => {});
      }
      notifyPointsAchievedOnCreate(collection, created || body).catch(() => {});
      notifyAdminsOnUserModuleChange({
        collection,
        action: 'created',
        recordId: (created as any)?.id,
        record: created || body,
        patchBody: body,
      }).catch(() => {});
    }
    publishRealtimeEvent(collection, (created as any)?.id, 'create');
    return NextResponse.json({ data: created, zktecoQueued }, { status: 201 });
  } catch (error: any) {
    console.error(`Error creating document in ${collection}:`, error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
