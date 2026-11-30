import type { UserProfile } from '@/lib/types';

export function isPrivilegedRole(role?: string | null): boolean {
  const r = (role || '').toLowerCase();
  return r === 'admin' || r === 'manager' || r === 'office-staff';
}

export function safeArray(val: any): any[] {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
  }
  return [];
}

export function getUserIdentity(profile?: UserProfile | null): { uid: string; email: string } {
  const uid = profile?.uid || (profile as any)?.id || '';
  const email = (profile?.email || '').toLowerCase();
  return { uid, email };
}

export function listIncludesUser(list: any, uid: string, email: string): boolean {
  if (!uid && !email) return false;
  const arr = safeArray(list);
  return arr.some((item: any) => {
    if (!item) return false;
    if (typeof item === 'string') {
      return (uid && item === uid) || (email && item.toLowerCase() === email);
    }
    if (typeof item === 'object') {
      const itemUid = item.uid || item.id || item.userId || '';
      const itemEmail = typeof item.email === 'string' ? item.email.toLowerCase() : '';
      return Boolean((uid && itemUid === uid) || (email && itemEmail === email));
    }
    return false;
  });
}

export function isAssignedToRecord(
  record: any,
  profile: UserProfile | null | undefined,
  extraFields: string[] = []
): boolean {
  if (!record || !profile) return false;
  if (isPrivilegedRole(profile.role)) return true;

  const { uid, email } = getUserIdentity(profile);
  if (!uid && !email) return false;

  const arrayFields = [
    'memberUids',
    'members',
    'inspectorUids',
    'inspectors',
    'assistanceUids',
    'assistance',
    'assignedToUids',
    'assignedTo',
    ...extraFields,
  ];
  for (const field of arrayFields) {
    if (record[field] !== undefined && listIncludesUser(record[field], uid, email)) {
      return true;
    }
  }

  const scalarUidFields = ['assignedToUid', 'assistanceUid', 'requestedByUid', 'submittedByUid', 'userId'];
  for (const field of scalarUidFields) {
    const val = record[field];
    if (val && typeof val === 'string' && uid && val === uid) {
      return true;
    }
  }

  return false;
}
