'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/firebase';
import {
  DEFAULT_PERMISSION_MATRIX,
  getRoleModulePermission,
  type CrestModuleKey,
  type PermissionLevel,
  type PermissionMatrix,
} from '@/lib/permissions';

/**
 * Fetches the saved Roles & Permission Matrix from MySQL and provides helpers
 * to check the signed-in user's access level for any CREST module.
 */
export function usePermissionMatrix() {
  const { profile } = useAuth();
  const [matrix, setMatrix] = useState<PermissionMatrix>(DEFAULT_PERMISSION_MATRIX);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!profile) {
      setIsLoading(false);
      return;
    }
    let active = true;
    (async () => {
      setIsLoading(true);
      try {
        const res = await fetch('/api/settings/permissions', { cache: 'no-store' });
        const json = await res.json().catch(() => ({}));
        if (active && res.ok && json?.matrix) {
          setMatrix(json.matrix);
        }
      } catch {
        // Fallback to DEFAULT_PERMISSION_MATRIX
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profile]);

  const getAccess = (mod: CrestModuleKey): PermissionLevel =>
    getRoleModulePermission(matrix, profile?.role, mod);

  const hasAccess = (mod: CrestModuleKey): boolean => getAccess(mod) !== 'none';

  return { matrix, isLoading, getAccess, hasAccess };
}
