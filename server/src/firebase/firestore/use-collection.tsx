'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import {
  ensureRealtimeConnection,
  matchesRealtimeCollection,
  recordLocalMutation,
  wasRecentlyLocallyMutated,
} from '@/lib/realtime-client';

export type WithId<T> = T & { id: string; uid?: string };

export interface UseCollectionResult<T> {
  data: WithId<T>[] | null;
  isLoading: boolean;
  error: Error | null;
}

interface CacheEntry {
  items: WithId<any>[];
  fetchedAt: number;
}

const COLLECTION_CACHE = new Map<string, CacheEntry>();
const IN_FLIGHT_COLLECTIONS = new Map<string, Promise<WithId<any>[]>>();
const CACHE_TTL_MS = 1_500;

function extractCollectionName(target: any): string {
  if (!target) return '';
  if (typeof target === 'string') return target.replace(/^\//, '').replace(/\/$/, '');
  if (typeof target.path === 'string') return target.path.replace(/^\//, '').replace(/\/$/, '');
  if (target._path?.segments) return target._path.segments.join('/');
  if (target._query?.path?.segments) return target._query.path.segments.join('/');
  if (typeof target._query?.path?.canonicalString === 'function') {
    return target._query.path.canonicalString().replace(/^\//, '').replace(/\/$/, '');
  }
  return '';
}

function parseArrayIfString(val: any): any[] | null {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function applyConstraints(items: WithId<any>[], constraints: any[] = []): WithId<any>[] {
  if (!Array.isArray(constraints) || constraints.length === 0) return items;
  let result = [...items];
  for (const c of constraints) {
    if (!c) continue;
    if (c.type === 'where' && c.field) {
      const f = c.field;
      result = result.filter((item) => {
        const v = item?.[f];
        switch (c.op) {
          case '==':
            return v === c.value;
          case '!=':
            return v !== c.value;
          case 'array-contains': {
            const arr = parseArrayIfString(v);
            return arr ? arr.includes(c.value) : false;
          }
          case 'array-contains-any': {
            const arr = parseArrayIfString(v);
            return arr && Array.isArray(c.value) ? c.value.some((val: any) => arr.includes(val)) : false;
          }
          case 'in':
            return Array.isArray(c.value) && c.value.includes(v);
          case 'not-in':
            return Array.isArray(c.value) && !c.value.includes(v);
          case '>':
            return v > c.value;
          case '>=':
            return v >= c.value;
          case '<':
            return v < c.value;
          case '<=':
            return v <= c.value;
          default:
            return true;
        }
      });
    } else if (c.type === 'orderBy' && c.field) {
      const f = c.field;
      const dir = c.direction === 'desc' ? -1 : 1;
      result.sort((a, b) => {
        const av = a?.[f] ?? '';
        const bv = b?.[f] ?? '';
        if (av < bv) return -1 * dir;
        if (av > bv) return 1 * dir;
        return 0;
      });
    } else if (c.type === 'limit' && typeof c.count === 'number') {
      result = result.slice(0, c.count);
    }
  }
  return result;
}

async function fetchCollectionDeduped(collectionName: string, force = false): Promise<WithId<any>[]> {
  const now = Date.now();
  const cached = COLLECTION_CACHE.get(collectionName);
  if (!force && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.items;
  }

  if (!force) {
    const existingPromise = IN_FLIGHT_COLLECTIONS.get(collectionName);
    if (existingPromise) {
      return existingPromise;
    }
  }

  const promise = (async () => {
    const response = await fetch(`/api/db/${collectionName}`, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Failed to fetch ${collectionName}`);
    }
    const json = await response.json();
    const rawItems = json.data || [];
    const normalizedItems = rawItems.map((item: any) => ({
      ...item,
      id: item.id || item.uid,
      uid: item.uid || item.id,
    }));
    COLLECTION_CACHE.set(collectionName, { items: normalizedItems, fetchedAt: Date.now() });
    return normalizedItems;
  })().finally(() => {
    IN_FLIGHT_COLLECTIONS.delete(collectionName);
  });

  IN_FLIGHT_COLLECTIONS.set(collectionName, promise);
  return promise;
}

export function useCollection<T = any>(
  memoizedTargetRefOrQuery: any
): UseCollectionResult<T> {
  const collectionName = extractCollectionName(memoizedTargetRefOrQuery);
  const constraints: any[] = Array.isArray(memoizedTargetRefOrQuery?._constraints)
    ? memoizedTargetRefOrQuery._constraints
    : [];
  const constraintsKey = constraints.length > 0 ? JSON.stringify(constraints) : '';
  const initialCached = collectionName ? COLLECTION_CACHE.get(collectionName)?.items : null;

  const [rawData, setRawData] = useState<WithId<T>[] | null>(
    (initialCached as WithId<T>[] | undefined) ?? []
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean(collectionName) && !initialCached
  );
  const [error, setError] = useState<Error | null>(null);
  const collectionRef = useRef(collectionName);
  collectionRef.current = collectionName;

  useEffect(() => {
    let isMounted = true;

    async function load(force = false, isBackground = false) {
      if (!collectionName) {
        if (isMounted) {
          setRawData([]);
          setIsLoading(false);
          setError(null);
        }
        return;
      }

      const cached = COLLECTION_CACHE.get(collectionName);
      if (cached && !isBackground) {
        if (isMounted) {
          setRawData(cached.items as WithId<T>[]);
          setIsLoading(false);
        }
        // If cache is still fresh, skip redundant network call
        if (!force && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
          return;
        }
        isBackground = true;
      }

      if (!isBackground && isMounted) {
        setIsLoading(true);
      }
      if (isMounted) setError(null);

      try {
        const normalizedItems = await fetchCollectionDeduped(collectionName, force);
        if (isMounted && collectionRef.current === collectionName) {
          setRawData(normalizedItems as WithId<T>[]);
          setIsLoading(false);
        }
      } catch (err: any) {
        if (isMounted && collectionRef.current === collectionName) {
          setError(err);
          if (!COLLECTION_CACHE.has(collectionName)) {
            setRawData([]);
          }
          setIsLoading(false);
        }
      }
    }

    load(false, false);

    function handleMutation(event: any) {
      const { path, action, data: mutData } = event.detail || {};
      if (!path || !collectionName) return;

      const normPath = path.toLowerCase().replace(/^\//, '').replace(/\/$/, '');
      const normCol = collectionName.toLowerCase().replace(/^\//, '').replace(/\/$/, '');
      const pSegs = normPath.split('/').filter(Boolean);
      const cSegs = normCol.split('/').filter(Boolean);

      // Exact subcollection matching (e.g. siteDetails/{id}/nvrs must not mutate siteDetails/{id}/cameras)
      const isSubCol = cSegs.length >= 3;
      const isMatch = isSubCol
        ? normPath === normCol || normPath.startsWith(`${normCol}/`)
        : pSegs.length <= 2 && matchesRealtimeCollection(normPath, normCol);

      if (isMatch) {
        recordLocalMutation(collectionName);
        if (action === 'delete') {
          const deletedId = pSegs[pSegs.length - 1];
          setRawData(prev => {
            const next = prev ? prev.filter(item => item.id !== deletedId && item.uid !== deletedId) : [];
            COLLECTION_CACHE.set(collectionName, { items: next, fetchedAt: 0 });
            return next;
          });
        } else if (action === 'add' && mutData) {
          setRawData(prev => {
            const newItem = { ...mutData, id: mutData.id || mutData.uid, uid: mutData.uid || mutData.id };
            const base = prev || [];
            const exists = base.some(item => item.id === newItem.id || item.uid === newItem.uid);
            const next = exists
              ? base.map(item => (item.id === newItem.id || item.uid === newItem.uid) ? { ...item, ...newItem } : item)
              : [newItem, ...base];
            COLLECTION_CACHE.set(collectionName, { items: next, fetchedAt: 0 });
            return next;
          });
        } else if (action === 'update' && mutData) {
          setRawData(prev => {
            if (!prev) return null;
            const targetId = mutData.id || mutData.uid;
            const next = prev.map(item => (item.id === targetId || item.uid === targetId) ? { ...item, ...mutData } : item);
            COLLECTION_CACHE.set(collectionName, { items: next, fetchedAt: 0 });
            return next;
          });
        } else {
          COLLECTION_CACHE.delete(collectionName);
        }
        load(true, true);
      }
    }

    function handleRealtime(event: any) {
      const { collection: rtCol } = event.detail || {};
      if (!rtCol || !collectionName) return;

      if (matchesRealtimeCollection(rtCol, collectionName)) {
        if (wasRecentlyLocallyMutated(collectionName, 500)) return;
        COLLECTION_CACHE.delete(collectionName);
        load(true, true);
      }
    }

    function handleRealtimeRefresh() {
      if (!collectionName) return;
      COLLECTION_CACHE.delete(collectionName);
      load(true, true);
    }

    if (typeof window !== 'undefined') {
      ensureRealtimeConnection();
      window.addEventListener('db-mutation', handleMutation);
      window.addEventListener('db-realtime', handleRealtime);
      window.addEventListener('db-realtime-refresh', handleRealtimeRefresh);
    }

    return () => {
      isMounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('db-mutation', handleMutation);
        window.removeEventListener('db-realtime', handleRealtime);
        window.removeEventListener('db-realtime-refresh', handleRealtimeRefresh);
      }
    };
  }, [collectionName]);

  const data = useMemo(() => {
    if (!rawData) return null;
    if (!constraintsKey) return rawData;
    return applyConstraints(rawData, constraints) as WithId<T>[];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawData, constraintsKey]);

  return { data, isLoading, error };
}
