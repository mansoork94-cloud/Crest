export interface RealtimeEvent {
  collection: string;
  id?: string;
  action?: 'create' | 'update' | 'delete' | 'sync';
  ts: number;
}

type RealtimeListener = (event: RealtimeEvent) => void;

const globalForRealtime = globalThis as typeof globalThis & {
  __crestRealtimeListeners?: Set<RealtimeListener>;
};

function getListeners(): Set<RealtimeListener> {
  if (!globalForRealtime.__crestRealtimeListeners) {
    globalForRealtime.__crestRealtimeListeners = new Set<RealtimeListener>();
  }
  return globalForRealtime.__crestRealtimeListeners;
}

export function subscribeRealtime(listener: RealtimeListener): () => void {
  const listeners = getListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function publishRealtimeEvent(
  collection: string,
  id?: string,
  action: RealtimeEvent['action'] = 'sync'
): void {
  const listeners = getListeners();
  if (listeners.size === 0) return;

  const event: RealtimeEvent = {
    collection,
    ...(id ? { id } : {}),
    action,
    ts: Date.now(),
  };

  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Ignore individual broken stream listeners
    }
  }
}
