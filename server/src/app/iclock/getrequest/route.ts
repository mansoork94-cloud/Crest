import { NextResponse } from 'next/server';
import { recordZktecoHeartbeat } from '@/lib/zkteco-adms';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sn = searchParams.get('SN') || searchParams.get('sn') || '';
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'device';

  await recordZktecoHeartbeat(sn, ip, 'HEARTBEAT').catch(() => {});

  return new NextResponse('OK', {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
