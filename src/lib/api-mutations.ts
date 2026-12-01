import { apiFetch } from '@/lib/api-client';
export function removeUndefined(data: any): any {
  if (data === null || typeof data !== 'object' || data instanceof Date) {
    return data;
  }

  if (Array.isArray(data)) {
    return data.map(removeUndefined);
  }

  const cleaned: any = {};
  for (const key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      const value = data[key];
      if (value !== undefined) {
        cleaned[key] = removeUndefined(value);
      }
    }
  }
  return cleaned;
}

let mutationChannel: BroadcastChannel | null = null;
if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  mutationChannel = new BroadcastChannel('crest-db-mutations');
  mutationChannel.onmessage = (event) => {
    if (typeof window !== 'undefined' && event.data) {
      window.dispatchEvent(new CustomEvent('db-mutation', {
        detail: event.data
      }));
    }
  };
}

function notifyMutation(path: string, action: 'add' | 'update' | 'delete', data?: any) {
  if (typeof window !== 'undefined') {
    const payload = { path, action, data };
    window.dispatchEvent(new CustomEvent('db-mutation', { detail: payload }));
    try {
      mutationChannel?.postMessage(payload);
    } catch (e) {
      // Ignore serialization edge cases
    }
  }
}

export async function apiAddDoc(path: string, data: any) {
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  const cleanedData = removeUndefined(data);
  const res = await apiFetch(`/api/db/${cleanPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cleanedData),
  });
  if (!res.ok) throw new Error(`Failed to create record in ${path}`);
  const json = await res.json();
  const result = json.data || json;
  notifyMutation(cleanPath, 'add', result);
  return result;
}

export async function apiUpdateDoc(path: string, data: any) {
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  const cleanedData = removeUndefined(data);
  const res = await apiFetch(`/api/db/${cleanPath}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cleanedData),
  });
  if (!res.ok) throw new Error(`Failed to update record in ${path}`);
  const json = await res.json();
  const result = json.data || json;
  notifyMutation(cleanPath, 'update', result);
  return result;
}

export async function apiSetDoc(path: string, data: any) {
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 2) {
    return apiUpdateDoc(path, data);
  } else {
    return apiAddDoc(path, data);
  }
}

export async function apiDeleteDoc(path: string) {
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  const res = await apiFetch(`/api/db/${cleanPath}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(`Failed to delete record in ${path}`);
  notifyMutation(cleanPath, 'delete');
  return true;
}
