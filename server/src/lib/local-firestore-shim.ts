'use client';

import { apiAddDoc, apiSetDoc, apiUpdateDoc, apiDeleteDoc } from '@/lib/api-mutations';
import { ensureRealtimeConnection, matchesRealtimeCollection } from '@/lib/realtime-client';

export type Firestore = { _localFirestore: true };

const LOCAL_FIRESTORE_INSTANCE: Firestore = { _localFirestore: true };

export function getFirestore(_app?: any): Firestore {
  return LOCAL_FIRESTORE_INSTANCE;
}

export interface LocalCollectionRef {
  type: 'collection';
  path: string;
  id: string;
  _path: { segments: string[] };
}

export interface LocalDocRef {
  type: 'document';
  path: string;
  id: string;
  _path: { segments: string[] };
  _key: { path: { segments: string[] } };
}

export interface LocalQueryConstraint {
  type: 'where' | 'orderBy' | 'limit';
  field?: string;
  op?: string;
  value?: any;
  direction?: 'asc' | 'desc';
  count?: number;
}

export interface LocalQuery {
  type: 'query';
  path: string;
  _query: { path: { segments: string[]; canonicalString: () => string } };
  _constraints: LocalQueryConstraint[];
}

function normalizeSegments(parentOrDb: any, segments: string[]): string[] {
  const baseSegments: string[] = [];
  if (parentOrDb && typeof parentOrDb === 'object' && !parentOrDb._localFirestore) {
    if (typeof parentOrDb.path === 'string' && parentOrDb.path) {
      baseSegments.push(...parentOrDb.path.split('/').filter(Boolean));
    }
  }
  for (const s of segments) {
    if (typeof s === 'string' && s.trim()) {
      baseSegments.push(...s.split('/').filter(Boolean));
    }
  }
  return baseSegments;
}

export function collection(parent: any, ...pathSegments: string[]): LocalCollectionRef {
  const segments = normalizeSegments(parent, pathSegments);
  const path = segments.join('/');
  return {
    type: 'collection',
    path,
    id: segments[segments.length - 1] || '',
    _path: { segments },
  };
}

export function doc(parent: any, ...pathSegments: string[]): LocalDocRef {
  const segments = normalizeSegments(parent, pathSegments);
  // If called as doc(collectionRef) with no id, generate one
  if (segments.length % 2 === 1) {
    const autoId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `doc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    segments.push(autoId);
  }
  const path = segments.join('/');
  return {
    type: 'document',
    path,
    id: segments[segments.length - 1] || '',
    _path: { segments },
    _key: { path: { segments } },
  };
}

export function where(field: string, op: string, value: any): LocalQueryConstraint {
  return { type: 'where', field, op, value };
}

export function orderBy(field: string, direction: 'asc' | 'desc' = 'asc'): LocalQueryConstraint {
  return { type: 'orderBy', field, direction };
}

export function limit(count: number): LocalQueryConstraint {
  return { type: 'limit', count };
}

export function query(target: any, ...constraints: LocalQueryConstraint[]): LocalQuery {
  const segments =
    target?._path?.segments ||
    target?._query?.path?.segments ||
    (typeof target?.path === 'string' ? target.path.split('/').filter(Boolean) : []);
  const path = segments.join('/');
  const existing = Array.isArray(target?._constraints) ? target._constraints : [];
  return {
    type: 'query',
    path,
    _query: {
      path: {
        segments,
        canonicalString: () => path,
      },
    },
    _constraints: [...existing, ...constraints],
  };
}

// FieldValue sentinels
export function arrayUnion(...elements: any[]) {
  return { __crestSentinel: 'arrayUnion', elements };
}

export function arrayRemove(...elements: any[]) {
  return { __crestSentinel: 'arrayRemove', elements };
}

export function serverTimestamp() {
  return new Date().toISOString();
}

export function increment(n: number) {
  return { __crestSentinel: 'increment', value: n };
}

export function deleteField() {
  return null;
}

export const Timestamp = {
  now: () => ({ toDate: () => new Date(), toMillis: () => Date.now(), seconds: Math.floor(Date.now() / 1000) }),
  fromDate: (d: Date) => ({ toDate: () => d, toMillis: () => d.getTime(), seconds: Math.floor(d.getTime() / 1000) }),
};

function hasSentinels(obj: any): boolean {
  if (!obj || typeof obj !== 'object') return false;
  if (obj.__crestSentinel) return true;
  if (Array.isArray(obj)) return obj.some(hasSentinels);
  return Object.values(obj).some(hasSentinels);
}

function itemEquals(a: any, b: any): boolean {
  if (a === b) return true;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (a.uid && b.uid) return a.uid === b.uid;
    if (a.id && b.id) return a.id === b.id;
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return false;
}

async function resolveSentinels(path: string, data: any): Promise<any> {
  if (!data || typeof data !== 'object' || !hasSentinels(data)) return data;
  let existing: Record<string, any> = {};
  try {
    const res = await fetch(`/api/db/${path.replace(/^\//, '')}`);
    if (res.ok) {
      const json = await res.json();
      existing = json?.data || {};
    }
  } catch {
    existing = {};
  }

  const resolved: Record<string, any> = {};
  for (const [key, val] of Object.entries(data)) {
    if (val && typeof val === 'object' && (val as any).__crestSentinel === 'arrayUnion') {
      const curr = Array.isArray(existing[key]) ? [...existing[key]] : [];
      for (const el of (val as any).elements || []) {
        if (!curr.some((c) => itemEquals(c, el))) {
          curr.push(el);
        }
      }
      resolved[key] = curr;
    } else if (val && typeof val === 'object' && (val as any).__crestSentinel === 'arrayRemove') {
      const curr = Array.isArray(existing[key]) ? [...existing[key]] : [];
      const toRemove = (val as any).elements || [];
      resolved[key] = curr.filter((c) => !toRemove.some((r: any) => itemEquals(c, r)));
    } else if (val && typeof val === 'object' && (val as any).__crestSentinel === 'increment') {
      const curr = Number(existing[key]) || 0;
      resolved[key] = curr + Number((val as any).value || 0);
    } else {
      resolved[key] = val;
    }
  }
  return resolved;
}

function extractRefPath(ref: any): string {
  if (!ref) return '';
  if (typeof ref === 'string') return ref.replace(/^\//, '');
  if (typeof ref.path === 'string') return ref.path.replace(/^\//, '');
  if (ref._path?.segments) return ref._path.segments.join('/');
  if (ref._key?.path?.segments) return ref._key.path.segments.join('/');
  if (ref._query?.path?.segments) return ref._query.path.segments.join('/');
  return '';
}

export async function addDoc(colRef: any, data: any) {
  const path = extractRefPath(colRef);
  const created = await apiAddDoc(path, data);
  const newId = created?.id || created?.uid || '';
  return doc(LOCAL_FIRESTORE_INSTANCE, path, newId);
}

export async function setDoc(docRef: any, data: any, _options?: any) {
  const path = extractRefPath(docRef);
  const resolved = await resolveSentinels(path, data);
  return apiSetDoc(path, resolved);
}

export async function updateDoc(docRef: any, data: any) {
  const path = extractRefPath(docRef);
  const resolved = await resolveSentinels(path, data);
  return apiUpdateDoc(path, resolved);
}

export async function deleteDoc(docRef: any) {
  const path = extractRefPath(docRef);
  return apiDeleteDoc(path);
}

export async function getDoc(docRef: any) {
  const path = extractRefPath(docRef);
  const segments = path.split('/').filter(Boolean);
  const id = segments[segments.length - 1] || '';
  try {
    const res = await fetch(`/api/db/${path}`);
    if (!res.ok) {
      return { id, exists: () => false, data: () => undefined };
    }
    const json = await res.json();
    const record = json?.data ?? null;
    return {
      id: record?.id || record?.uid || id,
      exists: () => Boolean(record),
      data: () => record || undefined,
    };
  } catch {
    return { id, exists: () => false, data: () => undefined };
  }
}

function applyQueryConstraints(items: any[], constraints: LocalQueryConstraint[] = []): any[] {
  let result = [...items];
  for (const c of constraints) {
    if (c.type === 'where' && c.field) {
      const f = c.field;
      result = result.filter((item) => {
        const v = item?.[f];
        switch (c.op) {
          case '==':
            return v === c.value;
          case '!=':
            return v !== c.value;
          case 'array-contains':
            return Array.isArray(v) && v.includes(c.value);
          case 'in':
            return Array.isArray(c.value) && c.value.includes(v);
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

export async function getDocs(queryOrColRef: any) {
  const path = extractRefPath(queryOrColRef);
  const constraints: LocalQueryConstraint[] = Array.isArray(queryOrColRef?._constraints)
    ? queryOrColRef._constraints
    : [];
  try {
    const res = await fetch(`/api/db/${path}`);
    if (!res.ok) {
      return { docs: [], empty: true, size: 0, forEach: () => {} };
    }
    const json = await res.json();
    const rawItems = Array.isArray(json?.data) ? json.data : [];
    const filtered = applyQueryConstraints(rawItems, constraints);
    const docs = filtered.map((item: any) => ({
      id: item?.id || item?.uid || '',
      data: () => item,
      exists: () => true,
    }));
    return {
      docs,
      empty: docs.length === 0,
      size: docs.length,
      forEach: (cb: (d: any) => void) => docs.forEach(cb),
    };
  } catch {
    return { docs: [], empty: true, size: 0, forEach: () => {} };
  }
}

export function onSnapshot(
  target: any,
  onNext: (snapshot: any) => void,
  onError?: (err: any) => void
): () => void {
  const path = extractRefPath(target);
  let active = true;

  const run = async () => {
    try {
      const segments = path.split('/').filter(Boolean);
      const snap = segments.length % 2 === 0 ? await getDoc(target) : await getDocs(target);
      if (active) onNext(snap);
    } catch (err) {
      if (active && onError) onError(err);
    }
  };

  run();

  const handleMutation = (event: any) => {
    const mutPath = String(event?.detail?.path || '');
    if (matchesRealtimeCollection(mutPath, path)) {
      run();
    }
  };

  const handleRealtime = (event: any) => {
    const rtCol = String(event?.detail?.collection || '');
    if (matchesRealtimeCollection(rtCol, path)) {
      run();
    }
  };

  const handleRefresh = () => {
    run();
  };

  if (typeof window !== 'undefined') {
    ensureRealtimeConnection();
    window.addEventListener('db-mutation', handleMutation);
    window.addEventListener('db-realtime', handleRealtime);
    window.addEventListener('db-realtime-refresh', handleRefresh);
  }

  return () => {
    active = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('db-mutation', handleMutation);
      window.removeEventListener('db-realtime', handleRealtime);
      window.removeEventListener('db-realtime-refresh', handleRefresh);
    }
  };
}

export function writeBatch(_db?: any) {
  const ops: Array<() => Promise<any>> = [];
  return {
    set(docRef: any, data: any, options?: any) {
      ops.push(() => setDoc(docRef, data, options));
    },
    update(docRef: any, data: any) {
      ops.push(() => updateDoc(docRef, data));
    },
    delete(docRef: any) {
      ops.push(() => deleteDoc(docRef));
    },
    async commit() {
      await Promise.all(ops.map((fn) => fn()));
    },
  };
}
