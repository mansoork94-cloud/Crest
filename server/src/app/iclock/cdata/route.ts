import { NextResponse } from 'next/server';
import {
  getDeviceAdmsTimeZone,
  processZktecoAttLog,
  processZktecoUserUpload,
  recordZktecoHeartbeat,
} from '@/lib/zkteco-adms';

function getClientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'device';
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sn = searchParams.get('SN') || searchParams.get('sn') || '';
  const ip = getClientIp(request);

  await recordZktecoHeartbeat(sn, ip, 'HANDSHAKE').catch(() => {});
  const tzValue = await getDeviceAdmsTimeZone(sn).catch(() => '4');

  const body = [
    `GET OPTION FROM: ${sn}`,
    'ATTLOGStamp=0',
    'OPERLOGStamp=0',
    'ATTPHOTOStamp=None',
    'ErrorDelay=30',
    'Delay=10',
    'TransTimes=00:00;14:05',
    'TransInterval=1',
    'TransFlag=TransData AttLog\tOpLog\tEnrollUser',
    `TimeZone=${tzValue}`,
    'Realtime=1',
    'Encrypt=None',
  ].join('\n');

  return new NextResponse(body, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

export async function POST(request: Request) {
  const { searchParams } = new URL(request.url);
  const sn = searchParams.get('SN') || searchParams.get('sn') || 'UNKNOWN';
  const table = (searchParams.get('table') || 'ATTLOG').toUpperCase();
  const ip = getClientIp(request);
  const rawBody = await request.text();

  if (table === 'ATTLOG') {
    const count = await processZktecoAttLog(sn, rawBody, ip).catch((err) => {
      console.error('[ZKTeco ADMS] ATTLOG error:', err);
      return 0;
    });
    return new NextResponse(`OK: ${count}`, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  if (table === 'OPERLOG' || table === 'USERINFO' || table === 'QUERYDATA' || rawBody.includes('USER PIN=')) {
    const count = await processZktecoUserUpload(sn, rawBody, ip).catch((err) => {
      console.error('[ZKTeco ADMS] USER/OPERLOG error:', err);
      return 0;
    });
    return new NextResponse(`OK: ${count}`, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  await recordZktecoHeartbeat(sn, ip, table).catch(() => {});
  return new NextResponse('OK', {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
