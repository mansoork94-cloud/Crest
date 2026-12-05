import { DataService } from '@/services/data-service';

export type AdvanceDeductionType =
  | 'Salary Advance'
  | 'Loan'
  | 'Fine / Penalty'
  | 'Other Deduction';

export type AdvanceDeductionStatus = 'Pending' | 'Approved' | 'Deducted' | 'Rejected';

export interface HrAdvanceDeduction {
  id: string;
  userId: string;
  staffId: string;
  displayName: string;
  branch: string;
  type: AdvanceDeductionType;
  amount: number;
  installments: number;
  monthlyAmount: number;
  startMonth: string; // YYYY-MM
  reason: string;
  status: AdvanceDeductionStatus;
  createdByUid?: string;
  createdByName?: string;
  approvedByName?: string;
  createdAt: string;
  updatedAt?: string;
}

const DOC_ID = 'hr-advances-deductions';

export async function getAdvanceDeductionRecords(): Promise<HrAdvanceDeduction[]> {
  DataService.invalidateCache('systemSettings');
  const doc = await DataService.getDoc('systemSettings', DOC_ID).catch(() => null);
  return Array.isArray(doc?.records) ? doc.records : [];
}

export async function saveAdvanceDeductionRecords(records: HrAdvanceDeduction[]) {
  await DataService.ensureCollectionTableExists('systemSettings');
  await DataService.createDoc('systemSettings', {
    id: DOC_ID,
    records,
    updatedAt: new Date().toISOString(),
  });
  DataService.invalidateCache('systemSettings');
}

export function isAdvanceActiveInMonth(rec: HrAdvanceDeduction, targetMonth: string): boolean {
  if (!['Approved', 'Deducted'].includes(rec.status)) return false;
  if (!rec.startMonth || !/^\d{4}-\d{2}$/.test(rec.startMonth)) return false;
  if (!/^\d{4}-\d{2}$/.test(targetMonth)) return false;

  const [sy, sm] = rec.startMonth.split('-').map(Number);
  const [ty, tm] = targetMonth.split('-').map(Number);
  const diffMonths = (ty - sy) * 12 + (tm - sm);
  const installments = Math.max(1, Number(rec.installments) || 1);
  return diffMonths >= 0 && diffMonths < installments;
}
