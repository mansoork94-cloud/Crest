import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { getRealtimeListenerCount, publishRealtimeEvent } from '@/lib/realtime-bus';

const POLL_INTERVAL_MS = 3000;
const ERROR_BACKOFF_MS = 15000;

const FINGERPRINT_SQL = `
  SELECT 'timeAttendance' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(checkInTime), ''), ':', COALESCE(MAX(checkOutTime), '')) AS fp FROM \`TimeAttendance\`
  UNION ALL
  SELECT 'leaveRequests' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(updatedAt), '')) AS fp FROM \`LeaveRequest\`
  UNION ALL
  SELECT 'appNotifications' AS col, CONCAT(COUNT(*), ':', COALESCE(SUM(CASE WHEN \`read\` = 0 THEN 1 ELSE 0 END), 0), ':', COALESCE(MAX(createdAt), '')) AS fp FROM \`AppNotification\`
  UNION ALL
  SELECT 'projects' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(updatedAt), '')) AS fp FROM \`Project\`
  UNION ALL
  SELECT 'troubleshooting' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(updatedAt), '')) AS fp FROM \`Troubleshooting\`
  UNION ALL
  SELECT 'generalTasks' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(updatedAt), '')) AS fp FROM \`GeneralTask\`
  UNION ALL
  SELECT 'inspections' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(updatedAt), '')) AS fp FROM \`Inspection\`
  UNION ALL
  SELECT 'tickets' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(updatedAt), '')) AS fp FROM \`Ticket\`
  UNION ALL
  SELECT 'amcs' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(updatedAt), '')) AS fp FROM \`AMC\`
  UNION ALL
  SELECT 'siteVisits' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(createdAt), ''), ':', COALESCE(SUM(LENGTH(COALESCE(status, ''))), 0)) AS fp FROM \`SiteVisit\`
  UNION ALL
  SELECT 'schedules' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(createdAt), ''), ':', COALESCE(SUM(LENGTH(COALESCE(assignments, ''))), 0)) AS fp FROM \`Schedule\`
  UNION ALL
  SELECT 'users' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(updatedAt), ''), ':', COALESCE(MAX(lastLoginAt), '')) AS fp FROM \`User\`
  UNION ALL
  SELECT 'handovers' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(requestedAt), ''), ':', COALESCE(SUM(LENGTH(COALESCE(status, ''))), 0)) AS fp FROM \`ProjectHandover\`
  UNION ALL
  SELECT 'generalTools' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(createdAt), ''), ':', COALESCE(SUM(LENGTH(COALESCE(status, '')) + LENGTH(COALESCE(assignedToUid, ''))), 0)) AS fp FROM \`GeneralTool\`
  UNION ALL
  SELECT 'siteDetails' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(createdAt), ''), ':', COALESCE(SUM(LENGTH(COALESCE(attachments, '')) + LENGTH(COALESCE(verificationStatus, ''))), 0)) AS fp FROM \`SiteDetail\`
  UNION ALL
  SELECT 'nvrs' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(createdAt), '')) AS fp FROM \`NVR\`
  UNION ALL
  SELECT 'cameras' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(createdAt), '')) AS fp FROM \`Camera\`
  UNION ALL
  SELECT 'otherDevices' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(createdAt), '')) AS fp FROM \`OtherDevice\`
  UNION ALL
  SELECT 'clients' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(createdAt), '')) AS fp FROM \`Client\`
  UNION ALL
  SELECT 'appointments' AS col, CONCAT(COUNT(*), ':', COALESCE(MAX(createdAt), '')) AS fp FROM \`Appointment\`
`;

interface WatcherState {
  timer: ReturnType<typeof setTimeout> | null;
  running: boolean;
  inFlight: boolean;
  snapshots: Map<string, string>;
  initialized: boolean;
}

const globalForWatcher = globalThis as typeof globalThis & {
  __crestRealtimeDbWatcher?: WatcherState;
};

function getWatcherState(): WatcherState {
  if (!globalForWatcher.__crestRealtimeDbWatcher) {
    globalForWatcher.__crestRealtimeDbWatcher = {
      timer: null,
      running: false,
      inFlight: false,
      snapshots: new Map<string, string>(),
      initialized: false,
    };
  }
  return globalForWatcher.__crestRealtimeDbWatcher;
}

function scheduleNextTick(delayMs: number): void {
  const state = getWatcherState();
  if (!state.running) return;
  if (state.timer) clearTimeout(state.timer);
  state.timer = setTimeout(() => {
    state.timer = null;
    void pollDatabaseChanges();
  }, delayMs);
}

async function pollDatabaseChanges(): Promise<void> {
  const state = getWatcherState();
  if (!state.running) return;

  if (getRealtimeListenerCount() === 0) {
    stopRealtimeDbWatcher();
    return;
  }

  if (state.inFlight) {
    scheduleNextTick(POLL_INTERVAL_MS);
    return;
  }

  state.inFlight = true;
  try {
    const rows = (await db.$queryRawUnsafe(FINGERPRINT_SQL)) as Array<{ col: string; fp: string }>;
    const changedCols: string[] = [];

    for (const row of rows) {
      const col = String(row?.col || '');
      const rawFp = row?.fp as unknown;
      const fp =
        rawFp instanceof Uint8Array || Buffer.isBuffer(rawFp)
          ? Buffer.from(rawFp).toString('utf8')
          : String(rawFp ?? '');
      if (!col) continue;

      const prev = state.snapshots.get(col);
      if (state.initialized && prev !== undefined && prev !== fp) {
        changedCols.push(col);
      }
      state.snapshots.set(col, fp);
    }

    if (!state.initialized) {
      state.initialized = true;
    } else if (changedCols.length > 0) {
      for (const col of changedCols) {
        DataService.invalidateCache(col);
        publishRealtimeEvent(col, undefined, 'sync');

        if (col === 'leaveRequests') {
          publishRealtimeEvent('attendanceRequests', undefined, 'sync');
        } else if (col === 'users') {
          publishRealtimeEvent('userDevices', undefined, 'sync');
        }
      }
    }

    scheduleNextTick(POLL_INTERVAL_MS);
  } catch {
    // Back off gently on transient MySQL errors
    scheduleNextTick(ERROR_BACKOFF_MS);
  } finally {
    state.inFlight = false;
  }
}

export function startRealtimeDbWatcher(): void {
  void import('@/lib/missed-checkout-notifier')
    .then((m) => m.ensureMissedCheckoutMonitorStarted())
    .catch(() => {});
  const state = getWatcherState();
  if (state.running) return;
  state.running = true;
  void pollDatabaseChanges();
}

export function stopRealtimeDbWatcher(): void {
  const state = getWatcherState();
  state.running = false;
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
}
