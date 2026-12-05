import { db } from '@/lib/db';
import { computeNextStaffIdFromList } from '@/lib/staff-id';

export async function generateNextStaffId(): Promise<string> {
  const rows = await db.user
    .findMany({
      where: { staffId: { not: null } },
      select: { staffId: true },
    })
    .catch(() => []);
  return computeNextStaffIdFromList(rows.map((r) => r.staffId));
}
