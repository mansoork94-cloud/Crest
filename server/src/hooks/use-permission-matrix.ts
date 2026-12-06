'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/firebase';
import {
  DEFAULT_PERMISSION_MATRIX,
  getRoleModulePermission,
  type CrestModuleKey,
  type PermissionLevel,
  type PermissionMatrix,
} from '@/lib/permissions';
import { useRealtimeSubscription } from '@/lib/realtime-client';

let cachedMatrix: PermissionMatrix | null = null;
let cachedAt = 0;
let inFlightMatrix: Promise<PermissionMatrix | null> | null = null;
const MATRIX_CACHE_TTL_MS = 10_000;

async function fetchPermissionMatrixDeduped(force = false): Promise<PermissionMatrix | null> {
  const now = Date.now();
  if (!force && cachedMatrix && now - cachedAt < MATRIX_CACHE_TTL_MS) {
    return cachedMatrix;
  }
  if (!force && inFlightMatrix) {
    return inFlightMatrix;
  }

  const p = (async () => {
    try {
      const res = await fetch('/api/settings/permissions', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.matrix) {
        cachedMatrix = json.matrix as PermissionMatrix;
        cachedAt = Date.now();
        return cachedMatrix;
      }
      return cachedMatrix;
    } catch {
      return cachedMatrix;
    } finally {
      inFlightMatrix = null;
    }
  })();

  inFlightMatrix = p;
  return p;
}

/**
 * Fetches the saved Roles & Permission Matrix from MySQL with shared caching
 * and live SSE invalidation whenever permissions are updated.
 */
export function usePermissionMatrix() {
  const { profile } = useAuth();
  const [matrix, setMatrix] = useState<PermissionMatrix>(cachedMatrix || DEFAULT_PERMISSION_MATRIX);
  const [isLoading, setIsLoading] = useState(!cachedMatrix);
  const roleKey = profile?.role || '';

  const refresh = useCallback(async (force = false) => {
    const next = await fetchPermissionMatrixDeduped(force);
    if (next) {
      setMatrix(next);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!roleKey) {
      setIsLoading(false);
      return;
    }
    let active = true;
    fetchPermissionMatrixDeduped(false).then((next) => {
      if (!active) return;
      if (next) setMatrix(next);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [roleKey]);

  useRealtimeSubscription(['permissions'], () => {
    if (!roleKey) return;
    cachedMatrix = null;
    cachedAt = 0;
    refresh(true);
  });

  const getAccess = (mod: CrestModuleKey): PermissionLevel =>
    getRoleModulePermission(matrix, profile?.role, mod);

  const hasAccess = (mod: CrestModuleKey): boolean => getAccess(mod) !== 'none';

  return { matrix, isLoading, getAccess, hasAccess };
}
