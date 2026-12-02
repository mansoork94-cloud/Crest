import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';

type MemberEntry = {
  uid: string;
  displayName: string;
  photoURL?: string | null;
  role: string;
};

function parseJson<T>(raw: any, fallback: T): T {
  if (raw == null) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mergeMembersAsEditor(
  existingMembersRaw: any,
  existingUidsRaw: any,
  assignedUids: string[],
  userMap: Map<string, { displayName: string; photoURL: string | null }>
): { changed: boolean; nextMembers: MemberEntry[]; nextUids: string[] } {
  const existingMembers: MemberEntry[] = Array.isArray(existingMembersRaw)
    ? existingMembersRaw.map((m: any) => ({ ...m }))
    : [];
  const uidSet = new Set<string>(
    Array.isArray(existingUidsRaw) ? existingUidsRaw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : []
  );

  let changed = false;

  for (const rawUid of assignedUids) {
    const uid = String(rawUid || '').trim();
    if (!uid) continue;
    const uInfo = userMap.get(uid);
    if (!uInfo) continue;

    if (!uidSet.has(uid)) {
      uidSet.add(uid);
      changed = true;
    }

    const existingIdx = existingMembers.findIndex((m) => (m?.uid || (m as any)?.userId || (m as any)?.id) === uid);
    if (existingIdx === -1) {
      existingMembers.push({
        uid,
        displayName: uInfo.displayName,
        photoURL: uInfo.photoURL,
        role: 'editor',
      });
      changed = true;
    } else {
      const curRole = String(existingMembers[existingIdx]?.role || '').toLowerCase();
      // Preserve owner/lead; upgrade viewer or empty role to editor
      if (!curRole || curRole === 'viewer' || curRole === 'member') {
        existingMembers[existingIdx] = {
          ...existingMembers[existingIdx],
          uid,
          displayName: existingMembers[existingIdx].displayName || uInfo.displayName,
          role: 'editor',
        };
        changed = true;
      }
    }
  }

  return {
    changed,
    nextMembers: existingMembers,
    nextUids: Array.from(uidSet),
  };
}

/**
 * Whenever a daily schedule is created or updated, any user explicitly assigned to a module entry
 * in `schedule.assignments` is automatically added to that module entry as a member with `editor` role.
 */
export async function syncScheduleAssignmentsToModules(rawAssignments: any): Promise<void> {
  try {
    const assignments = parseJson<Record<string, Record<string, string[]>>>(rawAssignments, {});
    if (!assignments || typeof assignments !== 'object') return;

    // Collect all non-empty UIDs referenced across all categories
    const allReferencedUids = new Set<string>();
    for (const catMap of Object.values(assignments)) {
      if (!catMap || typeof catMap !== 'object') continue;
      for (const arr of Object.values(catMap)) {
        if (!Array.isArray(arr)) continue;
        for (const uid of arr) {
          if (typeof uid === 'string' && uid.trim()) allReferencedUids.add(uid.trim());
        }
      }
    }
    if (allReferencedUids.size === 0) return;

    const users = await db.user.findMany({
      where: { id: { in: Array.from(allReferencedUids) } },
      select: { id: true, displayName: true, firstName: true, lastName: true, email: true, photoURL: true },
    });
    const userMap = new Map<string, { displayName: string; photoURL: string | null }>();
    for (const u of users) {
      userMap.set(u.id, {
        displayName: u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
        photoURL: u.photoURL || null,
      });
    }

    const touchedCaches = new Set<string>();

    // 1. Projects & Project Sites -> ensure assigned users are 'editor' on the parent Project
    const projectUidsByProjectId = new Map<string, Set<string>>();
    const addProjectUids = (projectId: string, uids: string[]) => {
      if (!projectId || !Array.isArray(uids) || uids.length === 0) return;
      let set = projectUidsByProjectId.get(projectId);
      if (!set) {
        set = new Set<string>();
        projectUidsByProjectId.set(projectId, set);
      }
      uids.forEach((uid) => {
        if (uid) set!.add(uid);
      });
    };

    for (const [projId, uids] of Object.entries(assignments.projects || {})) {
      if (Array.isArray(uids) && uids.length > 0) addProjectUids(projId, uids);
    }

    const siteIds = Object.entries(assignments.projectSites || {})
      .filter(([, uids]) => Array.isArray(uids) && uids.length > 0)
      .map(([siteId]) => siteId);
    if (siteIds.length > 0) {
      const sites = await db.projectSite
        .findMany({ where: { id: { in: siteIds } }, select: { id: true, projectId: true } })
        .catch(() => []);
      for (const s of sites) {
        const uids = assignments.projectSites?.[s.id] || [];
        addProjectUids(s.projectId, uids);
      }
    }

    if (projectUidsByProjectId.size > 0) {
      const projIds = Array.from(projectUidsByProjectId.keys());
      const projs = await db.project
        .findMany({ where: { id: { in: projIds } }, select: { id: true, members: true, memberUids: true } })
        .catch(() => []);
      for (const p of projs) {
        const assigned = Array.from(projectUidsByProjectId.get(p.id) || []);
        const { changed, nextMembers, nextUids } = mergeMembersAsEditor(
          parseJson(p.members, []),
          parseJson(p.memberUids, []),
          assigned,
          userMap
        );
        if (changed) {
          await db.project
            .update({
              where: { id: p.id },
              data: {
                members: JSON.stringify(nextMembers),
                memberUids: JSON.stringify(nextUids),
              },
            })
            .catch(() => {});
          touchedCaches.add('projects');
        }
      }
    }

    // 2. Troubleshootings
    const tsEntries = Object.entries(assignments.troubleshootings || {}).filter(
      ([, uids]) => Array.isArray(uids) && uids.length > 0
    );
    if (tsEntries.length > 0) {
      const tsIds = tsEntries.map(([id]) => id);
      const rows = await db.troubleshooting
        .findMany({ where: { id: { in: tsIds } }, select: { id: true, members: true, memberUids: true } })
        .catch(() => []);
      for (const row of rows) {
        const assigned = assignments.troubleshootings?.[row.id] || [];
        const { changed, nextMembers, nextUids } = mergeMembersAsEditor(
          parseJson(row.members, []),
          parseJson(row.memberUids, []),
          assigned,
          userMap
        );
        if (changed) {
          await db.troubleshooting
            .update({
              where: { id: row.id },
              data: {
                members: JSON.stringify(nextMembers),
                memberUids: JSON.stringify(nextUids),
              },
            })
            .catch(() => {});
          touchedCaches.add('troubleshooting');
        }
      }
    }

    // 3. Site Visits
    const svEntries = Object.entries(assignments.siteVisits || {}).filter(
      ([, uids]) => Array.isArray(uids) && uids.length > 0
    );
    if (svEntries.length > 0) {
      const svIds = svEntries.map(([id]) => id);
      const rows = await db.siteVisit
        .findMany({ where: { id: { in: svIds } }, select: { id: true, members: true, memberUids: true } })
        .catch(() => []);
      for (const row of rows) {
        const assigned = assignments.siteVisits?.[row.id] || [];
        const { changed, nextMembers, nextUids } = mergeMembersAsEditor(
          parseJson(row.members, []),
          parseJson(row.memberUids, []),
          assigned,
          userMap
        );
        if (changed) {
          await db.siteVisit
            .update({
              where: { id: row.id },
              data: {
                members: JSON.stringify(nextMembers),
                memberUids: JSON.stringify(nextUids),
              },
            })
            .catch(() => {});
          touchedCaches.add('siteVisits');
        }
      }
    }

    // 4. Inspections
    const inspEntries = Object.entries(assignments.inspections || {}).filter(
      ([, uids]) => Array.isArray(uids) && uids.length > 0
    );
    if (inspEntries.length > 0) {
      const inspIds = inspEntries.map(([id]) => id);
      const rows = await db.inspection
        .findMany({ where: { id: { in: inspIds } }, select: { id: true, inspectors: true, inspectorUids: true } })
        .catch(() => []);
      for (const row of rows) {
        const assigned = assignments.inspections?.[row.id] || [];
        const { changed, nextMembers, nextUids } = mergeMembersAsEditor(
          parseJson(row.inspectors, []),
          parseJson(row.inspectorUids, []),
          assigned,
          userMap
        );
        if (changed) {
          await db.inspection
            .update({
              where: { id: row.id },
              data: {
                inspectors: JSON.stringify(nextMembers),
                inspectorUids: JSON.stringify(nextUids),
              },
            })
            .catch(() => {});
          touchedCaches.add('inspections');
        }
      }
    }

    // 5. General Tasks (memberUids JSON + GeneralTaskMember join rows with role='editor')
    const gtEntries = Object.entries(assignments.generalTasks || {}).filter(
      ([, uids]) => Array.isArray(uids) && uids.length > 0
    );
    if (gtEntries.length > 0) {
      const gtIds = gtEntries.map(([id]) => id);
      const [rows, existingTaskMembers] = await Promise.all([
        db.generalTask
          .findMany({
            where: { id: { in: gtIds } },
            select: { id: true, memberUids: true },
          })
          .catch(() => []),
        db.generalTaskMember
          .findMany({
            where: { generalTaskId: { in: gtIds } },
            select: { id: true, generalTaskId: true, userId: true, role: true },
          })
          .catch(() => []),
      ]);
      for (const row of rows) {
        const assigned = assignments.generalTasks?.[row.id] || [];
        const curUids = new Set<string>(parseJson<string[]>(row.memberUids, []));
        let uidsChanged = false;
        const rowMembers = existingTaskMembers.filter((m) => m.generalTaskId === row.id);

        for (const uid of assigned) {
          const uInfo = userMap.get(uid);
          if (!uInfo) continue;
          if (!curUids.has(uid)) {
            curUids.add(uid);
            uidsChanged = true;
          }
          const existingMember = rowMembers.find((m) => m.userId === uid);
          if (!existingMember) {
            await db.generalTaskMember
              .create({
                data: {
                  generalTaskId: row.id,
                  userId: uid,
                  displayName: uInfo.displayName,
                  role: 'editor',
                },
              })
              .catch(() => {});
            touchedCaches.add('generalTasks');
          } else if (!existingMember.role || existingMember.role.toLowerCase() === 'viewer') {
            await db.generalTaskMember
              .update({
                where: { id: existingMember.id },
                data: { role: 'editor' },
              })
              .catch(() => {});
            touchedCaches.add('generalTasks');
          }
        }

        if (uidsChanged) {
          await db.generalTask
            .update({
              where: { id: row.id },
              data: { memberUids: JSON.stringify(Array.from(curUids)) },
            })
            .catch(() => {});
          touchedCaches.add('generalTasks');
        }
      }
    }

    // 6. Tickets
    const tkEntries = Object.entries(assignments.tickets || {}).filter(
      ([, uids]) => Array.isArray(uids) && uids.length > 0
    );
    if (tkEntries.length > 0) {
      const tkIds = tkEntries.map(([id]) => id);
      const rows = await db.ticket
        .findMany({ where: { id: { in: tkIds } }, select: { id: true, assignedTo: true, assignedToUids: true } })
        .catch(() => []);
      for (const row of rows) {
        const assigned = assignments.tickets?.[row.id] || [];
        const { changed, nextMembers, nextUids } = mergeMembersAsEditor(
          parseJson(row.assignedTo, []),
          parseJson(row.assignedToUids, []),
          assigned,
          userMap
        );
        if (changed) {
          await db.ticket
            .update({
              where: { id: row.id },
              data: {
                assignedTo: JSON.stringify(nextMembers),
                assignedToUids: JSON.stringify(nextUids),
              },
            })
            .catch(() => {});
          touchedCaches.add('tickets');
        }
      }
    }

    // 7. Meetings
    const mEntries = Object.entries(assignments.meetings || {}).filter(
      ([, uids]) => Array.isArray(uids) && uids.length > 0
    );
    if (mEntries.length > 0) {
      const mIds = mEntries.map(([id]) => id);
      const rows = await db.meeting
        .findMany({ where: { id: { in: mIds } }, select: { id: true, members: true, memberUids: true } })
        .catch(() => []);
      for (const row of rows) {
        const assigned = assignments.meetings?.[row.id] || [];
        const { changed, nextMembers, nextUids } = mergeMembersAsEditor(
          parseJson(row.members, []),
          parseJson(row.memberUids, []),
          assigned,
          userMap
        );
        if (changed) {
          await db.meeting
            .update({
              where: { id: row.id },
              data: {
                members: JSON.stringify(nextMembers),
                memberUids: JSON.stringify(nextUids),
              },
            })
            .catch(() => {});
          touchedCaches.add('meetings');
        }
      }
    }

    // 8. AMC PPM Visits
    const ppmEntries = Object.entries(assignments.ppmVisits || {}).filter(
      ([, uids]) => Array.isArray(uids) && uids.length > 0
    );
    if (ppmEntries.length > 0) {
      const ppmMap = new Map<string, string[]>(ppmEntries);
      const amcs = await db.aMC
        .findMany({ select: { id: true, ppmVisits: true, memberUids: true } })
        .catch(() => []);
      for (const amc of amcs) {
        const visits = parseJson<any[]>(amc.ppmVisits, []);
        let amcChanged = false;
        const amcUids = new Set<string>(parseJson<string[]>(amc.memberUids, []));

        const nextVisits = visits.map((v) => {
          if (!v?.id || !ppmMap.has(v.id)) return v;
          const assigned = ppmMap.get(v.id) || [];
          const { changed, nextMembers, nextUids } = mergeMembersAsEditor(
            Array.isArray(v.members) ? v.members : [],
            Array.isArray(v.memberUids) ? v.memberUids : [],
            assigned,
            userMap
          );
          assigned.forEach((uid) => {
            if (userMap.has(uid) && !amcUids.has(uid)) {
              amcUids.add(uid);
              amcChanged = true;
            }
          });
          if (changed) {
            amcChanged = true;
            return { ...v, members: nextMembers, memberUids: nextUids };
          }
          return v;
        });

        if (amcChanged) {
          await db.aMC
            .update({
              where: { id: amc.id },
              data: {
                ppmVisits: JSON.stringify(nextVisits),
                memberUids: JSON.stringify(Array.from(amcUids)),
              },
            })
            .catch(() => {});
          touchedCaches.add('amcs');
        }
      }
    }

    // Invalidate DataService cache for any updated collections
    touchedCaches.forEach((col) => DataService.invalidateCache(col));
  } catch (err: any) {
    console.warn('[ScheduleAssignmentSync] Sync warning:', err?.message || err);
  }
}
