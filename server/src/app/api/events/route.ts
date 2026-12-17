import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import {
  getCurrentRealtimeSeq,
  getRealtimeEventsSince,
  getRealtimeListenerCount,
  subscribeRealtime,
  type RealtimeEvent,
} from '@/lib/realtime-bus';
import { startRealtimeDbWatcher, stopRealtimeDbWatcher } from '@/lib/realtime-db-watcher';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) {
    return new Response('Unauthorized', { status: 401 });
  }

  const payload = await verifySessionToken(token);
  if (!payload?.uid) {
    return new Response('Unauthorized', { status: 401 });
  }

  const url = new URL(request.url);
  const lastEventIdHeader =
    request.headers.get('last-event-id') || url.searchParams.get('since') || '0';
  const lastSeq = Number.parseInt(lastEventIdHeader, 10) || 0;

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const formatEvent = (event: RealtimeEvent) =>
    `id: ${event.seq}\nevent: db-change\ndata: ${JSON.stringify(event)}\n\n`;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closeStream();
        }
      };

      const closeStream = () => {
        if (closed) return;
        closed = true;
        if (cleanup) {
          cleanup();
          cleanup = null;
        }
        try {
          controller.close();
        } catch {
          // Stream may already be closed
        }
      };

      const currentSeq = getCurrentRealtimeSeq();
      safeEnqueue(
        `retry: 2000\nid: ${currentSeq}\nevent: connected\ndata: ${JSON.stringify({ seq: currentSeq, ts: Date.now() })}\n\n`
      );

      // Replay any missed events if reconnecting with Last-Event-ID
      if (lastSeq > 0) {
        const missed = getRealtimeEventsSince(lastSeq);
        for (const ev of missed) {
          safeEnqueue(formatEvent(ev));
        }
      }

      const unsubscribe = subscribeRealtime((event) => {
        safeEnqueue(formatEvent(event));
      });
      startRealtimeDbWatcher();

      const heartbeat = setInterval(() => {
        safeEnqueue(`event: ping\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
      }, 15000);

      cleanup = () => {
        unsubscribe();
        clearInterval(heartbeat);
        request.signal.removeEventListener('abort', closeStream);
        if (getRealtimeListenerCount() === 0) {
          stopRealtimeDbWatcher();
        }
      };

      request.signal.addEventListener('abort', closeStream);
    },
    cancel() {
      if (cleanup) {
        cleanup();
        cleanup = null;
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
