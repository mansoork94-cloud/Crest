import { NextResponse } from 'next/server';
import { DataService } from '@/services/data-service';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { mode = 'full_reset', preserveAdmin = true, confirmationText } = body;

    if (confirmationText !== 'RESET DATABASE') {
      return NextResponse.json(
        { error: 'Invalid confirmation text. You must type "RESET DATABASE" to confirm reset.' },
        { status: 400 }
      );
    }

    const result = await DataService.resetDatabase({
      mode: mode === 'clear_operational' ? 'clear_operational' : 'full_reset',
      preserveAdmin: Boolean(preserveAdmin),
    });

    return NextResponse.json({
      message: 'Database reset operation completed successfully.',
      result,
    });
  } catch (error: any) {
    console.error('API /api/db/reset Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to execute database reset operation.' },
      { status: 500 }
    );
  }
}
