import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { DataService } from '@/services/data-service';
import { db } from '@/lib/db';
import {
  getAdvanceDeductionRecords,
  saveAdvanceDeductionRecords,
  type AdvanceDeductionStatus,
  type AdvanceDeductionType,
  type HrAdvanceDeduction,
} from '@/lib/hr-advances';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

export const dynamic = 'force-dynamic';

async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.uid) return null;
  return await DataService.getUserById(payload.uid);
}

export async function GET() {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const isHrManager = ['admin', 'hr', 'manager'].includes(sessionUser.role);
    const [records, allUsers, company] = await Promise.all([
      getAdvanceDeductionRecords(),
      isHrManager ? DataService.getUsers() : Promise.resolve([]),
      db.companyProfile.findFirst().catch(() => null),
    ]);

    const staff = allUsers
      .filter((u: any) => u.role !== 'client' && u.status === 'active')
      .map((u: any) => ({
        id: u.id,
        staffId: u.staffId || '',
        displayName: u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
        branch: u.branch || '',
        jobTitle: u.jobTitle || '',
      }));

    const branchOptions: string[] = [
      company?.city ? `Main Branch (${company.city})` : 'Main Branch',
    ];
    const rawBranches = Array.isArray((company as any)?.branches) ? (company as any).branches : [];
    for (const b of rawBranches) {
      const bName = String(b?.name || '').trim();
      if (!bName) continue;
      const bCity = String(b?.city || '').trim();
      const label = bCity && !bName.toLowerCase().includes(bCity.toLowerCase()) ? `${bName} (${bCity})` : bName;
      if (!branchOptions.includes(label)) branchOptions.push(label);
    }

    const visibleRecords = isHrManager
      ? records
      : records.filter((r) => r.userId === sessionUser.id);

    return NextResponse.json({
      isHrManager,
      records: visibleRecords,
      staff,
      branches: branchOptions,
    });
  } catch (err: any) {
    console.error('[HR Advances GET error]:', err);
    return NextResponse.json({ error: err?.message || 'Failed to fetch records' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const isHrManager = ['admin', 'hr', 'manager'].includes(sessionUser.role);
    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || 'create').trim();
    const records = await getAdvanceDeductionRecords();

    if (action === 'create') {
      const targetUserId = isHrManager ? String(body?.userId || '').trim() : sessionUser.id;
      const amount = Math.max(0, Number(body?.amount) || 0);
      const installments = Math.max(1, Math.min(36, Math.round(Number(body?.installments) || 1)));
      const startMonth = String(body?.startMonth || '').slice(0, 7);
      const type = (isHrManager ? body?.type : 'Salary Advance') as AdvanceDeductionType;
      const reason = String(body?.reason || '').trim();

      if (!targetUserId || amount <= 0 || !/^\d{4}-\d{2}$/.test(startMonth)) {
        return NextResponse.json(
          { error: 'Staff member, positive amount, and deduction month are required.' },
          { status: 400 }
        );
      }

      const targetUser =
        targetUserId === sessionUser.id
          ? sessionUser
          : await DataService.getUserById(targetUserId);
      if (!targetUser) {
        return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
      }

      const displayName =
        targetUser.displayName ||
        `${targetUser.firstName || ''} ${targetUser.lastName || ''}`.trim() ||
        targetUser.email;
      const creatorName =
        sessionUser.displayName ||
        `${sessionUser.firstName || ''} ${sessionUser.lastName || ''}`.trim() ||
        sessionUser.email;

      const status: AdvanceDeductionStatus =
        isHrManager && body?.autoApprove !== false ? 'Approved' : 'Pending';

      const newRec: HrAdvanceDeduction = {
        id: `adv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: targetUser.id,
        staffId: targetUser.staffId || '',
        displayName,
        branch: (targetUser as any).branch || '',
        type: ['Salary Advance', 'Loan', 'Fine / Penalty', 'Other Deduction'].includes(type)
          ? type
          : 'Salary Advance',
        amount: Math.round(amount * 100) / 100,
        installments,
        monthlyAmount: Math.round((amount / installments) * 100) / 100,
        startMonth,
        reason,
        status,
        createdByUid: sessionUser.id,
        createdByName: creatorName,
        approvedByName: status === 'Approved' ? creatorName : undefined,
        createdAt: new Date().toISOString(),
      };

      const next = [newRec, ...records];
      await saveAdvanceDeductionRecords(next);
      publishRealtimeEvent('advances', newRec.id, 'create');
      publishRealtimeEvent('payroll', startMonth, 'update');
      return NextResponse.json({ success: true, record: newRec });
    }

    if (action === 'update-status') {
      if (!isHrManager) {
        return NextResponse.json({ error: 'Only Admin/Manager can approve or update status' }, { status: 403 });
      }
      const id = String(body?.id || '').trim();
      const status = String(body?.status || '').trim() as AdvanceDeductionStatus;
      if (!id || !['Pending', 'Approved', 'Deducted', 'Rejected'].includes(status)) {
        return NextResponse.json({ error: 'Valid id and status required' }, { status: 400 });
      }
      const approverName =
        sessionUser.displayName ||
        `${sessionUser.firstName || ''} ${sessionUser.lastName || ''}`.trim() ||
        sessionUser.email;

      const next = records.map((r) =>
        r.id === id
          ? {
              ...r,
              status,
              approvedByName: status === 'Approved' ? approverName : r.approvedByName,
              updatedAt: new Date().toISOString(),
            }
          : r
      );
      await saveAdvanceDeductionRecords(next);
      publishRealtimeEvent('advances', id, 'update');
      publishRealtimeEvent('payroll', undefined, 'update');
      return NextResponse.json({ success: true });
    }

    if (action === 'delete') {
      const id = String(body?.id || '').trim();
      const target = records.find((r) => r.id === id);
      if (!target) {
        return NextResponse.json({ error: 'Record not found' }, { status: 404 });
      }
      if (!isHrManager && !(target.userId === sessionUser.id && target.status === 'Pending')) {
        return NextResponse.json({ error: 'Not allowed to delete this record' }, { status: 403 });
      }
      const next = records.filter((r) => r.id !== id);
      await saveAdvanceDeductionRecords(next);
      publishRealtimeEvent('advances', id, 'delete');
      publishRealtimeEvent('payroll', undefined, 'update');
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err: any) {
    console.error('[HR Advances POST error]:', err);
    return NextResponse.json({ error: err?.message || 'Failed to save record' }, { status: 500 });
  }
}
