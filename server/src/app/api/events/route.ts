import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { subscribeRealtime } from '@/lib/realtime-bus';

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

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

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

      safeEnqueue('retry: 3000\n: connected\n\n');

      const unsubscribe = subscribeRealtime((event) => {
        safeEnqueue(`event: db-change\ndata: ${JSON.stringify(event)}\n\n`);
      });

      const heartbeat = setInterval(() => {
        safeEnqueue(': ping\n\n');
      }, 25000);

      cleanup = () => {
        unsubscribe();
        clearInterval(heartbeat);
        request.signal.removeEventListener('abort', closeStream);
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
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
