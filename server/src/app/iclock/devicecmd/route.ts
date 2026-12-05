import { NextResponse } from 'next/server';
import { recordZktecoCommandResult } from '@/lib/zkteco-adms';

export async function POST(request: Request) {
  const { searchParams } = new URL(request.url);
  const sn = searchParams.get('SN') || searchParams.get('sn') || '';
  const rawBody = await request.text().catch(() => '');

  await recordZktecoCommandResult(sn, rawBody).catch((err) => {
    console.error('[ZKTeco ADMS] devicecmd error:', err);
  });

  return new NextResponse('OK', {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
