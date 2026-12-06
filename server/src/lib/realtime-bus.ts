export interface RealtimeEvent {
  seq: number;
  collection: string;
  id?: string;
  action?: 'create' | 'update' | 'delete' | 'sync';
  ts: number;
}

type RealtimeListener = (event: RealtimeEvent) => void;

const MAX_REPLAY_BUFFER = 100;

const globalForRealtime = globalThis as typeof globalThis & {
  __crestRealtimeListeners?: Set<RealtimeListener>;
  __crestRealtimeSeq?: number;
  __crestRealtimeHistory?: RealtimeEvent[];
};

function getListeners(): Set<RealtimeListener> {
  if (!globalForRealtime.__crestRealtimeListeners) {
    globalForRealtime.__crestRealtimeListeners = new Set<RealtimeListener>();
  }
  return globalForRealtime.__crestRealtimeListeners;
}

function getHistory(): RealtimeEvent[] {
  if (!globalForRealtime.__crestRealtimeHistory) {
    globalForRealtime.__crestRealtimeHistory = [];
  }
  return globalForRealtime.__crestRealtimeHistory;
}

export function getRealtimeEventsSince(lastSeq: number): RealtimeEvent[] {
  if (!Number.isFinite(lastSeq) || lastSeq <= 0) return [];
  return getHistory().filter((ev) => ev.seq > lastSeq);
}

export function getCurrentRealtimeSeq(): number {
  return globalForRealtime.__crestRealtimeSeq || 0;
}

export function getRealtimeListenerCount(): number {
  return getListeners().size;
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
  const nextSeq = (globalForRealtime.__crestRealtimeSeq || 0) + 1;
  globalForRealtime.__crestRealtimeSeq = nextSeq;

  const event: RealtimeEvent = {
    seq: nextSeq,
    collection,
    ...(id ? { id } : {}),
    action,
    ts: Date.now(),
  };

  const history = getHistory();
  history.push(event);
  if (history.length > MAX_REPLAY_BUFFER) {
    history.splice(0, history.length - MAX_REPLAY_BUFFER);
  }

  const listeners = getListeners();
  if (listeners.size === 0) return;

  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Ignore individual broken stream listeners
    }
  }
}
