import { DataService } from '@/services/data-service';
import {
  DEFAULT_ATTENDANCE_POLICY,
  mergeAttendancePolicy,
  type AttendancePolicy,
} from '@/lib/attendance-policy';

let cachedPolicy: { policy: AttendancePolicy; expiresAt: number } | null = null;

export async function getAttendancePolicy(): Promise<AttendancePolicy> {
  if (cachedPolicy && Date.now() < cachedPolicy.expiresAt) {
    return cachedPolicy.policy;
  }
  try {
    const saved = await DataService.getDoc('attendanceSettings', 'policy').catch(() => null);
    const policy = mergeAttendancePolicy(saved?.policy || saved || null);
    cachedPolicy = { policy, expiresAt: Date.now() + 30_000 };
    return policy;
  } catch {
    return { ...DEFAULT_ATTENDANCE_POLICY };
  }
}

export function invalidateAttendancePolicyCache(): void {
  cachedPolicy = null;
}
