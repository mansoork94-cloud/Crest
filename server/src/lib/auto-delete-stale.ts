import { db } from '@/lib/db';

const STALE_DAYS = 10;
const SWEEP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const PERIODIC_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

let lastSweepAt = 0;
let inFlightSweep: Promise<{
  generalTasks: number;
  troubleshooting: number;
  siteVisits: number;
}> | null = null;
let periodicStarted = false;

/**
 * Automatically soft-deletes General Tasks, Troubleshooting records, and Site Visits
 * that have not been closed within 10 days of their creation (`createdAt`).
 *
 * Uses `status = 'Deleted'` so no schema migration is required and items remain
 * viewable/restorable in the Deleted tab of each module.
 */
export async function ensureStaleRecordsAutoDeleted(force = false): Promise<{
  generalTasks: number;
  troubleshooting: number;
  siteVisits: number;
}> {
  const now = Date.now();
  if (!force && now - lastSweepAt < SWEEP_INTERVAL_MS) {
    return { generalTasks: 0, troubleshooting: 0, siteVisits: 0 };
  }

  if (inFlightSweep) {
    return inFlightSweep;
  }

  inFlightSweep = (async () => {
    const cutoff = new Date(Date.now() - STALE_DAYS * 24 * 60 * 60 * 1000);
    let generalTasks = 0;
    let troubleshooting = 0;
    let siteVisits = 0;

    try {
      const [gtRes, tsRes, svRes] = await Promise.all([
        db.generalTask.updateMany({
          where: {
            createdAt: { lt: cutoff },
            status: { notIn: ['Done', 'Deleted'] },
          },
          data: { status: 'Deleted' },
        }),
        db.troubleshooting.updateMany({
          where: {
            createdAt: { lt: cutoff },
            status: { notIn: ['Resolved', 'Cancelled', 'Deleted'] },
          },
          data: { status: 'Deleted' },
        }),
        db.siteVisit.updateMany({
          where: {
            createdAt: { lt: cutoff },
            status: { notIn: ['completed', 'cancelled', 'Deleted'] },
          },
          data: { status: 'Deleted' },
        }),
      ]);

      generalTasks = gtRes.count;
      troubleshooting = tsRes.count;
      siteVisits = svRes.count;
      lastSweepAt = Date.now();

      if (generalTasks > 0 || troubleshooting > 0 || siteVisits > 0) {
        console.log(
          `[AutoDeleteStale] Marked stale (>10d unclosed) records as Deleted: generalTasks=${generalTasks}, troubleshooting=${troubleshooting}, siteVisits=${siteVisits}`
        );
      }
    } catch (err) {
      console.warn('[AutoDeleteStale] Sweep failed:', (err as any)?.message || err);
    } finally {
      inFlightSweep = null;
    }

    return { generalTasks, troubleshooting, siteVisits };
  })();

  return inFlightSweep;
}

export function startStaleRecordAutoDeleteMonitor() {
  if (periodicStarted) return;
  periodicStarted = true;

  void ensureStaleRecordsAutoDeleted(true);

  const timer = setInterval(() => {
    void ensureStaleRecordsAutoDeleted(true);
  }, PERIODIC_INTERVAL_MS);

  if (typeof (timer as any).unref === 'function') {
    (timer as any).unref();
  }
}
