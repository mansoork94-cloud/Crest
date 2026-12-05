'use client';

export interface RealtimeClientEvent {
  collection: string;
  id?: string;
  action?: 'create' | 'update' | 'delete' | 'sync';
  ts?: number;
}

const globalForClientRealtime = globalThis as typeof globalThis & {
  __crestRealtimeInitialized?: boolean;
  __crestRealtimeEventSource?: EventSource | null;
  __crestLastFocusRefreshAt?: number;
};

export function ensureRealtimeConnection(): void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;

  if (!globalForClientRealtime.__crestRealtimeEventSource) {
    try {
      const es = new EventSource('/api/events');
      globalForClientRealtime.__crestRealtimeEventSource = es;

      es.addEventListener('db-change', (ev) => {
        try {
          const detail = JSON.parse((ev as MessageEvent).data) as RealtimeClientEvent;
          if (detail?.collection) {
            window.dispatchEvent(new CustomEvent('db-realtime', { detail }));
          }
        } catch {
          // Ignore malformed SSE payload
        }
      });

      es.onerror = () => {
        // EventSource automatically reconnects; if permanently closed, reset handle
        if (es.readyState === EventSource.CLOSED) {
          globalForClientRealtime.__crestRealtimeEventSource = null;
        }
      };
    } catch {
      // Ignore if browser rejects EventSource
    }
  }

  if (!globalForClientRealtime.__crestRealtimeInitialized) {
    globalForClientRealtime.__crestRealtimeInitialized = true;

    const triggerRefresh = () => {
      const now = Date.now();
      const last = globalForClientRealtime.__crestLastFocusRefreshAt || 0;
      if (now - last < 3000) return;
      globalForClientRealtime.__crestLastFocusRefreshAt = now;

      if (!globalForClientRealtime.__crestRealtimeEventSource) {
        ensureRealtimeConnection();
      }
      window.dispatchEvent(new CustomEvent('db-realtime-refresh'));
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        triggerRefresh();
      }
    });

    window.addEventListener('focus', triggerRefresh);
  }
}
