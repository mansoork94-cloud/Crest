'use client';

import { useEffect, useRef } from 'react';

export interface RealtimeClientEvent {
  seq?: number;
  collection: string;
  id?: string;
  action?: 'create' | 'update' | 'delete' | 'sync';
  ts?: number;
}

const COLLECTION_ALIASES: Record<string, string> = {
  userprofile: 'user',
  user: 'user',
  appnotification: 'notification',
  notification: 'notification',
  rolepermission: 'permission',
  permission: 'permission',
  permissions: 'permission',
  leaverequest: 'leaverequest',
  attendancerequest: 'attendancerequest',
  timeattendance: 'timeattendance',
  sitevisit: 'sitevisit',
  ppmreport: 'ppmreport',
  generaltask: 'generaltask',
  generaltool: 'generaltool',
  sitedetail: 'sitedetail',
  companyprofile: 'companyprofile',
  pointweight: 'pointweight',
  workscopetemplate: 'workscopetemplate',
  tasktemplate: 'tasktemplate',
  userdevice: 'userdevice',
  assetverification: 'assetverification',
  advance: 'advance',
  holiday: 'holiday',
  announcement: 'announcement',
  payroll: 'payroll',
  zkteco: 'zkteco',
  nvr: 'nvr',
  nvrs: 'nvr',
  camera: 'camera',
  cameras: 'camera',
  otherdevice: 'otherdevice',
  otherdevices: 'otherdevice',
  overtimerecord: 'overtimerecord',
  attendancesetting: 'attendancesetting',
};

export function normalizeRealtimeCollection(name?: string | null): string {
  if (!name) return '';
  const segs = String(name).trim().toLowerCase().replace(/^\/+/, '').split('/').filter(Boolean);
  if (segs.length === 0) return '';
  // For subcollections like siteDetails/{id}/nvrs or siteDetails/{id}/nvrs/{nvrId},
  // use the subcollection segment (index 2) rather than collapsing everything to 'sitedetail'.
  const seg = segs.length >= 3 ? segs[2] : segs[0];
  const compact = seg.replace(/[-_]/g, '');
  const singular = compact.endsWith('ies')
    ? `${compact.slice(0, -3)}y`
    : compact.endsWith('s') && compact.length > 2
      ? compact.slice(0, -1)
      : compact;
  return COLLECTION_ALIASES[singular] || COLLECTION_ALIASES[compact] || singular;
}

export function matchesRealtimeCollection(eventCollection?: string | null, targetCollection?: string | null): boolean {
  const a = normalizeRealtimeCollection(eventCollection);
  const b = normalizeRealtimeCollection(targetCollection);
  return Boolean(a && b && a === b);
}

const globalForClientRealtime = globalThis as typeof globalThis & {
  __crestRealtimeInitialized?: boolean;
  __crestRealtimeEventSource?: EventSource | null;
  __crestRealtimeChannel?: BroadcastChannel | null;
  __crestRealtimeReconnectTimer?: ReturnType<typeof setTimeout> | null;
  __crestRealtimeWatchdogTimer?: ReturnType<typeof setInterval> | null;
  __crestRealtimeHadDrop?: boolean;
  __crestRealtimeLastEventAt?: number;
  __crestRealtimeLastFocusRefreshAt?: number;
  __crestLocalMutationTimestamps?: Map<string, number>;
};

function resolveEventsUrl(): { url: string; withCredentials: boolean } {
  if (typeof window === 'undefined') return { url: '/api/events', withCredentials: false };

  let apiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');
  if (!apiBase && window.location.hostname.startsWith('crest.')) {
    apiBase = window.location.protocol + '//' + window.location.hostname.replace(/^crest\./, 'crestapi.');
  }
  if (apiBase) {
    return { url: `${apiBase}/api/events`, withCredentials: true };
  }
  return { url: '/api/events', withCredentials: false };
}

export function recordLocalMutation(collectionOrPath: string): void {
  if (typeof window === 'undefined') return;
  const norm = normalizeRealtimeCollection(collectionOrPath);
  if (!norm) return;
  if (!globalForClientRealtime.__crestLocalMutationTimestamps) {
    globalForClientRealtime.__crestLocalMutationTimestamps = new Map();
  }
  globalForClientRealtime.__crestLocalMutationTimestamps.set(norm, Date.now());
}

export function wasRecentlyLocallyMutated(collectionOrPath: string, windowMs = 600): boolean {
  const map = globalForClientRealtime.__crestLocalMutationTimestamps;
  if (!map) return false;
  const norm = normalizeRealtimeCollection(collectionOrPath);
  const last = map.get(norm) || 0;
  return Date.now() - last < windowMs;
}

export function broadcastRealtimeEvent(detail: RealtimeClientEvent): void {
  if (typeof window === 'undefined') return;
  try {
    if (globalForClientRealtime.__crestRealtimeChannel) {
      globalForClientRealtime.__crestRealtimeChannel.postMessage(detail);
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
}

export function closeRealtimeConnection(): void {
  if (globalForClientRealtime.__crestRealtimeReconnectTimer) {
    clearTimeout(globalForClientRealtime.__crestRealtimeReconnectTimer);
    globalForClientRealtime.__crestRealtimeReconnectTimer = null;
  }
  if (globalForClientRealtime.__crestRealtimeEventSource) {
    try {
      globalForClientRealtime.__crestRealtimeEventSource.close();
    } catch {
      // Ignore
    }
    globalForClientRealtime.__crestRealtimeEventSource = null;
  }
}

function openEventSource(): void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
  if (globalForClientRealtime.__crestRealtimeEventSource) return;

  // Avoid opening authenticated SSE stream on public auth routes
  const pathname = window.location.pathname || '';
  if (pathname === '/login' || pathname === '/signup' || pathname.startsWith('/reset-password')) {
    return;
  }

  try {
    const { url, withCredentials } = resolveEventsUrl();
    const es = withCredentials ? new EventSource(url, { withCredentials: true }) : new EventSource(url);
    globalForClientRealtime.__crestRealtimeEventSource = es;

    es.addEventListener('connected', () => {
      globalForClientRealtime.__crestRealtimeLastEventAt = Date.now();
      if (globalForClientRealtime.__crestRealtimeHadDrop) {
        globalForClientRealtime.__crestRealtimeHadDrop = false;
        window.dispatchEvent(new CustomEvent('db-realtime-refresh'));
      }
    });

    es.addEventListener('ping', () => {
      globalForClientRealtime.__crestRealtimeLastEventAt = Date.now();
    });

    es.addEventListener('db-change', (ev) => {
      globalForClientRealtime.__crestRealtimeLastEventAt = Date.now();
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
      globalForClientRealtime.__crestRealtimeHadDrop = true;
      if (es.readyState === EventSource.CLOSED) {
        globalForClientRealtime.__crestRealtimeEventSource = null;
        if (!globalForClientRealtime.__crestRealtimeReconnectTimer) {
          globalForClientRealtime.__crestRealtimeReconnectTimer = setTimeout(() => {
            globalForClientRealtime.__crestRealtimeReconnectTimer = null;
            openEventSource();
          }, 3000);
        }
      }
    };
  } catch {
    // Ignore if browser rejects EventSource
  }
}

export function ensureRealtimeConnection(): void {
  if (typeof window === 'undefined') return;

  openEventSource();

  if (!globalForClientRealtime.__crestRealtimeInitialized) {
    globalForClientRealtime.__crestRealtimeInitialized = true;

    // Instant cross-tab sync within the same browser
    if (typeof BroadcastChannel !== 'undefined' && !globalForClientRealtime.__crestRealtimeChannel) {
      try {
        const ch = new BroadcastChannel('crest-realtime');
        ch.onmessage = (ev) => {
          const detail = ev.data as RealtimeClientEvent;
          if (detail?.collection) {
            window.dispatchEvent(new CustomEvent('db-realtime', { detail }));
          }
        };
        globalForClientRealtime.__crestRealtimeChannel = ch;
      } catch {
        // BroadcastChannel unsupported
      }
    }

    const triggerFocusRefresh = () => {
      const now = Date.now();
      const last = globalForClientRealtime.__crestRealtimeLastFocusRefreshAt || 0;
      if (now - last < 4_000) return;
      globalForClientRealtime.__crestRealtimeLastFocusRefreshAt = now;
      const es = globalForClientRealtime.__crestRealtimeEventSource;
      if (!es || es.readyState !== EventSource.OPEN) {
        globalForClientRealtime.__crestRealtimeHadDrop = true;
        closeRealtimeConnection();
        openEventSource();
      }
      window.dispatchEvent(new CustomEvent('db-realtime-refresh'));
    };

    // Always catch up when returning to the tab or window focus
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        triggerFocusRefresh();
      }
    });

    window.addEventListener('focus', () => {
      if (document.visibilityState === 'visible') {
        triggerFocusRefresh();
      }
    });

    // Proxy-safe watchdog: if SSE silently stalls or closes while tab is active, reconnect & refresh
    if (!globalForClientRealtime.__crestRealtimeWatchdogTimer) {
      globalForClientRealtime.__crestRealtimeWatchdogTimer = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
        const es = globalForClientRealtime.__crestRealtimeEventSource;
        const lastEv = globalForClientRealtime.__crestRealtimeLastEventAt || 0;
        const stalled = lastEv > 0 && Date.now() - lastEv > 30_000;
        if (!es || es.readyState !== EventSource.OPEN || stalled) {
          globalForClientRealtime.__crestRealtimeHadDrop = true;
          closeRealtimeConnection();
          openEventSource();
          window.dispatchEvent(new CustomEvent('db-realtime-refresh'));
        }
      }, 15_000);
    }

    window.addEventListener('online', () => {
      globalForClientRealtime.__crestRealtimeHadDrop = true;
      closeRealtimeConnection();
      openEventSource();
    });
  }
}

/**
 * Subscribe any component/hook that uses custom `fetch('/api/...')` calls
 * to live SSE updates for one or more collection keys.
 */
export function useRealtimeSubscription(
  collections: string[],
  onUpdate: (detail?: RealtimeClientEvent) => void,
  debounceMs = 250
): void {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;
  const keysSignature = collections.map((c) => normalizeRealtimeCollection(c)).join('|');

  useEffect(() => {
    if (typeof window === 'undefined' || !keysSignature) return;
    ensureRealtimeConnection();

    const targetSet = new Set(keysSignature.split('|').filter(Boolean));
    let timer: ReturnType<typeof setTimeout> | null = null;

    const schedule = (detail?: RealtimeClientEvent) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        onUpdateRef.current(detail);
      }, debounceMs);
    };

    const handleRealtime = (ev: Event) => {
      const detail = (ev as CustomEvent<RealtimeClientEvent>).detail;
      if (!detail?.collection) return;
      const norm = normalizeRealtimeCollection(detail.collection);
      if (targetSet.has('*') || targetSet.has(norm)) {
        schedule(detail);
      }
    };

    const handleRefresh = () => {
      schedule();
    };

    window.addEventListener('db-realtime', handleRealtime);
    window.addEventListener('db-realtime-refresh', handleRefresh);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('db-realtime', handleRealtime);
      window.removeEventListener('db-realtime-refresh', handleRefresh);
    };
  }, [keysSignature, debounceMs]);
}
