'use client';

import { apiAddDoc, apiSetDoc, apiUpdateDoc, apiDeleteDoc, removeUndefined } from '@/lib/api-mutations';

export { removeUndefined };

export function extractPath(ref: any): string {
  if (!ref) return '';
  if (typeof ref === 'string') return ref;
  if (ref.path && typeof ref.path === 'string') return ref.path;
  if (ref._path?.segments && Array.isArray(ref._path.segments)) return ref._path.segments.join('/');
  if (ref._key?.path?.segments && Array.isArray(ref._key.path.segments)) return ref._key.path.segments.join('/');
  if (ref._query?.path?.segments && Array.isArray(ref._query.path.segments)) return ref._query.path.segments.join('/');
  if (ref._query?.path?.canonicalString && typeof ref._query.path.canonicalString === 'function') {
    return ref._query.path.canonicalString();
  }
  return '';
}

export function setDocumentNonBlocking(docRef: any, data: any, options?: any) {
  const path = extractPath(docRef);
  if (!path) {
    console.error('setDocumentNonBlocking: Invalid path for docRef', docRef);
    return Promise.resolve();
  }
  return apiSetDoc(path, data).catch((err) => console.error('Set doc error:', err));
}

export function addDocumentNonBlocking(colRef: any, data: any) {
  const path = extractPath(colRef);
  if (!path) {
    console.error('addDocumentNonBlocking: Invalid path for colRef', colRef);
    return Promise.resolve(null);
  }
  return apiAddDoc(path, data).catch((err) => {
    console.error('Add doc error:', err);
    throw err;
  });
}

export function updateDocumentNonBlocking(docRef: any, data: any) {
  const path = extractPath(docRef);
  if (!path) {
    console.error('updateDocumentNonBlocking: Invalid path for docRef', docRef);
    return Promise.resolve();
  }
  return apiUpdateDoc(path, data).catch((err) => console.error('Update doc error:', err));
}

export function deleteDocumentNonBlocking(docRef: any) {
  const path = extractPath(docRef);
  if (!path) {
    console.error('deleteDocumentNonBlocking: Invalid path for docRef', docRef);
    return Promise.resolve();
  }
  return apiDeleteDoc(path).catch((err) => console.error('Delete doc error:', err));
}

// Named aliases matching standard Firestore mutation APIs for compatibility
export const addDoc = addDocumentNonBlocking;
export const setDoc = setDocumentNonBlocking;
export const updateDoc = updateDocumentNonBlocking;
export const deleteDoc = deleteDocumentNonBlocking;

export function writeBatch(firestore?: any) {
  const pendingOps: Array<() => Promise<any>> = [];
  return {
    set(docRef: any, data: any) {
      const path = extractPath(docRef);
      if (path) pendingOps.push(() => apiSetDoc(path, data));
    },
    update(docRef: any, data: any) {
      const path = extractPath(docRef);
      if (path) pendingOps.push(() => apiUpdateDoc(path, data));
    },
    delete(docRef: any) {
      const path = extractPath(docRef);
      if (path) pendingOps.push(() => apiDeleteDoc(path));
    },
    async commit() {
      await Promise.all(pendingOps.map((op) => op().catch(() => {})));
    },
  };
}
