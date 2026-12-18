import { NextResponse } from 'next/server';
import { handleZktecoGetRequest } from '@/lib/zkteco-adms';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sn = searchParams.get('SN') || searchParams.get('sn') || '';
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'device';

  const commands = await handleZktecoGetRequest(sn, ip).catch(() => []);
  const body =
    commands.length > 0
      ? commands.map((c) => `C:${c.id}:${c.command}`).join('\n') + '\n'
      : 'OK';

  return new NextResponse(body, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
