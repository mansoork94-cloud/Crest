'use client';

import { useState, useEffect, useRef } from 'react';
import {
  ensureRealtimeConnection,
  matchesRealtimeCollection,
  recordLocalMutation,
  wasRecentlyLocallyMutated,
} from '@/lib/realtime-client';

type WithId<T> = T & { id: string; uid?: string };

export interface UseDocResult<T> {
  data: WithId<T> | null;
  isLoading: boolean;
  error: Error | null;
}

interface DocCacheEntry {
  item: WithId<any> | null;
  fetchedAt: number;
}

const DOC_CACHE = new Map<string, DocCacheEntry>();
const IN_FLIGHT_DOCS = new Map<string, Promise<WithId<any> | null>>();
const DOC_CACHE_TTL_MS = 5_000;

function extractDocPath(ref: any): string {
  if (!ref) return '';
  let path = '';
  if (typeof ref === 'string') {
    path = ref;
  } else if (typeof ref.path === 'string') {
    path = ref.path;
  } else if (ref._path?.segments) {
    path = ref._path.segments.join('/');
  } else if (ref._key?.path?.segments) {
    path = ref._key.path.segments.join('/');
  }
  return path.replace(/^\//, '').replace(/\/$/, '');
}

async function fetchDocDeduped(cleanPath: string, docId: string, force = false): Promise<WithId<any> | null> {
  const now = Date.now();
  const cached = DOC_CACHE.get(cleanPath);
  if (!force && cached && now - cached.fetchedAt < DOC_CACHE_TTL_MS) {
    return cached.item;
  }

  if (!force) {
    const existing = IN_FLIGHT_DOCS.get(cleanPath);
    if (existing) {
      return existing;
    }
  }

  const promise = (async () => {
    const response = await fetch(`/api/db/${cleanPath}`, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Failed to fetch document ${docId} from ${cleanPath}`);
    }
    const json = await response.json();
    const normalized = json.data
      ? {
          ...json.data,
          id: json.data.id || json.data.uid || docId,
          uid: json.data.uid || json.data.id || docId,
        }
      : null;
    DOC_CACHE.set(cleanPath, { item: normalized, fetchedAt: Date.now() });
    return normalized;
  })().finally(() => {
    IN_FLIGHT_DOCS.delete(cleanPath);
  });

  IN_FLIGHT_DOCS.set(cleanPath, promise);
  return promise;
}

export function useDoc<T = any>(memoizedDocRef: any): UseDocResult<T> {
  const cleanPath = extractDocPath(memoizedDocRef);
  const initialCached = cleanPath ? DOC_CACHE.get(cleanPath) : undefined;

  const [data, setData] = useState<WithId<T> | null>(
    (initialCached?.item as WithId<T> | null) ?? null
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean(cleanPath) && !initialCached
  );
  const [error, setError] = useState<Error | null>(null);
  const pathRef = useRef(cleanPath);
  pathRef.current = cleanPath;

  useEffect(() => {
    let isMounted = true;

    async function load(force = false, isBackground = false) {
      if (!cleanPath) {
        if (isMounted) {
          setIsLoading(false);
          setData(null);
        }
        return;
      }

      const segments = cleanPath.split('/').filter(Boolean);
      if (segments.length === 0 || segments.length % 2 !== 0) {
        if (isMounted) {
          setIsLoading(false);
          setData(null);
        }
        return;
      }

      const docId = segments[segments.length - 1];
      const cached = DOC_CACHE.get(cleanPath);
      if (cached && !isBackground) {
        if (isMounted) {
          setData(cached.item as WithId<T> | null);
          setIsLoading(false);
        }
        if (!force && Date.now() - cached.fetchedAt < DOC_CACHE_TTL_MS) {
          return;
        }
        isBackground = true;
      }

      if (!isBackground && isMounted) setIsLoading(true);
      if (isMounted) setError(null);

      try {
        const normalized = await fetchDocDeduped(cleanPath, docId, force);
        if (isMounted && pathRef.current === cleanPath) {
          setData(normalized as WithId<T> | null);
          setIsLoading(false);
        }
      } catch (err: any) {
        if (isMounted && pathRef.current === cleanPath) {
          setError(err);
          if (!DOC_CACHE.has(cleanPath)) setData(null);
          setIsLoading(false);
        }
      }
    }

    load(false, false);

    function handleMutation(event: any) {
      const { path: mutPath, action, data: mutData } = event.detail || {};
      if (!mutPath || !cleanPath) return;

      const normMut = mutPath.toLowerCase().replace(/^\//, '');
      const normDoc = cleanPath.toLowerCase();

      const mutSegs = normMut.split('/').filter(Boolean);
      const docSegs = normDoc.split('/').filter(Boolean);

      const mutId = mutSegs[mutSegs.length - 1];
      const docId = docSegs[docSegs.length - 1];

      if (normMut === normDoc || (matchesRealtimeCollection(normMut, normDoc) && mutId && docId && mutId === docId)) {
        recordLocalMutation(cleanPath);
        if (action === 'update' && mutData) {
          setData(prev => {
            const next = {
              ...(prev || ({} as any)),
              ...mutData,
              id: mutData.id || prev?.id,
              uid: mutData.uid || prev?.uid,
            };
            DOC_CACHE.set(cleanPath, { item: next, fetchedAt: 0 });
            return next;
          });
        } else {
          DOC_CACHE.delete(cleanPath);
        }
        load(true, true);
      }
    }

    function handleRealtime(event: any) {
      const { collection: rtCol, id: rtId } = event.detail || {};
      if (!rtCol || !cleanPath) return;

      const docSegs = cleanPath.toLowerCase().split('/').filter(Boolean);
      const docId = docSegs[docSegs.length - 1];

      if (matchesRealtimeCollection(rtCol, cleanPath) && (!rtId || !docId || String(rtId).toLowerCase() === docId)) {
        if (wasRecentlyLocallyMutated(cleanPath, 500)) return;
        DOC_CACHE.delete(cleanPath);
        load(true, true);
      }
    }

    function handleRealtimeRefresh() {
      if (!cleanPath) return;
      DOC_CACHE.delete(cleanPath);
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
  }, [cleanPath]);

  return { data, isLoading, error };
}
