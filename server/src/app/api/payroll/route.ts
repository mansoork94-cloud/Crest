import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';
import { getAdvanceDeductionRecords, isAdvanceActiveInMonth } from '@/lib/hr-advances';
import { publishRealtimeEvent } from '@/lib/realtime-bus';

export const dynamic = 'force-dynamic';

export interface SalaryStructure {
  userId: string;
  basicSalary: number;
  housingAllowance: number;
  transportAllowance: number;
  otherAllowance: number;
  standardShiftHours: number;
  overtimeHourlyRate: number;
  bankName?: string;
  iban?: string;
  updatedAt?: string;
}

export interface PayrollLineItem {
  userId: string;
  staffId: string;
  displayName: string;
  jobTitle: string;
  branch: string;
  workingDays: number;
  presentDays: number;
  paidLeaveDays: number;
  halfDays: number;
  absentDays: number;
  workedHours: number;
  overtimeHours: number;
  basicSalary: number;
  housingAllowance: number;
  transportAllowance: number;
  otherAllowance: number;
  grossSalary: number;
  overtimePay: number;
  bonus: number;
  bonusNote?: string;
  absenceDeduction: number;
  otherDeduction: number;
  netSalary: number;
  status: 'Draft' | 'Approved' | 'Paid';
  notes?: string;
}

const SALARY_DOC_ID = 'payroll-salary-structures';
const RUN_DOC_PREFIX = 'payroll-run-';

async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.uid) return null;
  const user = await DataService.getUserById(payload.uid);
  return user;
}

function getMonthDateRange(month: string): {
  start: string;
  end: string;
  daysInMonth: number;
  workingDays: number;
  elapsedWorkingDays: number;
} {
  const [yStr, mStr] = month.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthIdx = (Number(mStr) || new Date().getMonth() + 1) - 1;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const start = `${year}-${String(monthIdx + 1).padStart(2, '0')}-01`;
  const end = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

  const now = new Date();
  const uaeNow = new Date(now.getTime() + 4 * 60 * 60 * 1000);
  const currentMonth = uaeNow.toISOString().slice(0, 7);
  const todayDay = uaeNow.getUTCDate();
  const cutoffDay = month === currentMonth ? todayDay : month > currentMonth ? 0 : daysInMonth;

  // Standard UAE Mon-Sat (6-day week excluding Sunday) working days count
  let workingDays = 0;
  let elapsedWorkingDays = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, monthIdx, d).getDay();
    if (dow !== 0) {
      workingDays++;
      if (d <= cutoffDay) elapsedWorkingDays++;
    }
  }
  return { start, end, daysInMonth, workingDays, elapsedWorkingDays };
}

export async function GET(request: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const isHrManager = ['admin', 'hr', 'manager'].includes(sessionUser.role);
  const { searchParams } = new URL(request.url);
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = (searchParams.get('month') || defaultMonth).slice(0, 7);

  DataService.invalidateCache('systemSettings');
  const [salaryDoc, runDoc, allUsers, company] = await Promise.all([
    DataService.getDoc('systemSettings', SALARY_DOC_ID).catch(() => null),
    DataService.getDoc('systemSettings', `${RUN_DOC_PREFIX}${month}`).catch(() => null),
    DataService.getUsers(),
    db.companyProfile.findFirst().catch(() => null),
  ]);

  const salaryMap: Record<string, SalaryStructure> =
    (salaryDoc?.profiles && typeof salaryDoc.profiles === 'object' ? salaryDoc.profiles : {}) as Record<
      string,
      SalaryStructure
    >;

  const activeStaff = allUsers
    .filter((u: any) => u.role !== 'client' && u.status === 'active')
    .map((u: any) => ({
      id: u.id,
      staffId: u.staffId || '',
      displayName: u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
      email: u.email,
      jobTitle: u.jobTitle || '',
      branch: u.branch || '',
      role: u.role,
    }));

  const branchOptions: string[] = [];
  branchOptions.push(company?.city ? `Main Branch (${company.city})` : 'Main Branch');
  const rawBranches = Array.isArray((company as any)?.branches) ? (company as any).branches : [];
  for (const b of rawBranches) {
    const bName = String(b?.name || '').trim();
    if (!bName) continue;
    const bCity = String(b?.city || '').trim();
    const label = bCity && !bName.toLowerCase().includes(bCity.toLowerCase()) ? `${bName} (${bCity})` : bName;
    if (!branchOptions.includes(label)) branchOptions.push(label);
  }

  const savedItems: PayrollLineItem[] = Array.isArray(runDoc?.items) ? runDoc.items : [];

  if (!isHrManager) {
    // Staff self-service: only return their own payslip if Approved or Paid
    const myItems = savedItems.filter(
      (item) => item.userId === sessionUser.id && (item.status === 'Approved' || item.status === 'Paid')
    );
    return NextResponse.json({
      isHrManager: false,
      month,
      items: myItems,
      company: company || null,
    });
  }

  return NextResponse.json({
    isHrManager: true,
    month,
    staff: activeStaff,
    salaryMap,
    items: savedItems,
    runUpdatedAt: runDoc?.updatedAt || null,
    branches: branchOptions,
    company: company || null,
  });
}

export async function POST(request: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser || !['admin', 'hr', 'manager'].includes(sessionUser.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const action = String(body?.action || '').trim();

  try {
    await DataService.ensureCollectionTableExists('systemSettings');

  if (action === 'save-salary') {
    const userId = String(body?.userId || '').trim();
    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }
    DataService.invalidateCache('systemSettings');
    const salaryDoc = await DataService.getDoc('systemSettings', SALARY_DOC_ID).catch(() => null);
    const profiles: Record<string, SalaryStructure> =
      (salaryDoc?.profiles && typeof salaryDoc.profiles === 'object' ? { ...salaryDoc.profiles } : {}) as Record<
        string,
        SalaryStructure
      >;

    profiles[userId] = {
      userId,
      basicSalary: Math.max(0, Number(body?.basicSalary) || 0),
      housingAllowance: Math.max(0, Number(body?.housingAllowance) || 0),
      transportAllowance: Math.max(0, Number(body?.transportAllowance) || 0),
      otherAllowance: Math.max(0, Number(body?.otherAllowance) || 0),
      standardShiftHours: Math.max(1, Number(body?.standardShiftHours) || 8),
      overtimeHourlyRate: Math.max(0, Number(body?.overtimeHourlyRate) || 0),
      bankName: String(body?.bankName || '').trim(),
      iban: String(body?.iban || '').trim(),
      updatedAt: new Date().toISOString(),
    };

    await DataService.createDoc('systemSettings', {
      id: SALARY_DOC_ID,
      profiles,
      updatedAt: new Date().toISOString(),
    });
    DataService.invalidateCache('systemSettings');
    publishRealtimeEvent('payroll', userId, 'update');

    return NextResponse.json({ success: true, profile: profiles[userId] });
  }

  if (action === 'generate-run') {
    const now = new Date();
    const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const month = String(body?.month || defaultMonth).slice(0, 7);
    const calcMode = String(body?.calcMode || 'pro-rata').trim(); // 'deduct-absent' | 'pro-rata' | 'fixed'
    const { start, end, workingDays, elapsedWorkingDays } = getMonthDateRange(month);

    DataService.invalidateCache('systemSettings');
    const [salaryDoc, existingRun, allUsers, attendanceRows, leaveRows, holidayRows, advanceRows] = await Promise.all([
      DataService.getDoc('systemSettings', SALARY_DOC_ID).catch(() => null),
      DataService.getDoc('systemSettings', `${RUN_DOC_PREFIX}${month}`).catch(() => null),
      DataService.getUsers(),
      db.timeAttendance.findMany({
        where: { date: { gte: start, lte: end } },
      }),
      db.leaveRequest
        .findMany({
          where: { status: 'Approved' },
        })
        .catch(() => []),
      (db as any).publicHoliday
        ? (db as any).publicHoliday
            .findMany({
              where: { date: { gte: start, lte: end } },
            })
            .catch(() => [])
        : Promise.resolve([]),
      getAdvanceDeductionRecords().catch(() => []),
    ]);

    const holidayCountInElapsed = holidayRows.filter((h: any) => {
      const d = new Date(`${h.date}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.getUTCDay() !== 0;
    }).length;

    const salaryMap: Record<string, SalaryStructure> =
      (salaryDoc?.profiles && typeof salaryDoc.profiles === 'object' ? salaryDoc.profiles : {}) as Record<
        string,
        SalaryStructure
      >;
    const existingByUser = new Map<string, PayrollLineItem>(
      (Array.isArray(existingRun?.items) ? existingRun.items : []).map((i: PayrollLineItem) => [i.userId, i])
    );

    const activeStaff = allUsers.filter((u: any) => u.role !== 'client' && u.status === 'active');

    const items: PayrollLineItem[] = activeStaff.map((u: any) => {
      const uid = u.id;
      const sal = salaryMap[uid];
      const basicSalary = sal?.basicSalary || 0;
      const housingAllowance = sal?.housingAllowance || 0;
      const transportAllowance = sal?.transportAllowance || 0;
      const otherAllowance = sal?.otherAllowance || 0;
      const standardShiftHours = sal?.standardShiftHours || 8;
      const grossSalary = basicSalary + housingAllowance + transportAllowance + otherAllowance;

      const userAtt = attendanceRows.filter((a) => a.userId === uid);
      const uniqueDates = new Set(userAtt.map((a) => a.date));
      const presentDays = uniqueDates.size;

      let workedHours = 0;
      let overtimeHours = 0;
      for (const att of userAtt) {
        if (att.checkInTime && att.checkOutTime) {
          const ms = new Date(att.checkOutTime).getTime() - new Date(att.checkInTime).getTime();
          if (ms > 0) {
            const hrs = ms / 3600000;
            workedHours += hrs;
            if (hrs > standardShiftHours) {
              overtimeHours += hrs - standardShiftHours;
            }
          }
        }
      }

      // Count approved leaves overlapping this month
      let paidLeaveDays = 0;
      let halfDays = 0;
      for (const lr of leaveRows) {
        if (lr.userId !== uid) continue;
        const reqType = (lr.requestType || 'Leave').toLowerCase();
        if (reqType === 'overtime') {
          overtimeHours += 1;
          continue;
        }
        if (reqType === 'half day') {
          if (lr.startDate >= start && lr.startDate <= end) halfDays += 1;
          continue;
        }
        if (['leave', 'day in lieu', 'annual leave', 'sick leave', 'emergency leave'].includes(reqType)) {
          const sDate = lr.startDate < start ? start : lr.startDate;
          const eDate = (lr.endDate || lr.startDate) > end ? end : lr.endDate || lr.startDate;
          if (sDate <= eDate) {
            const diffDays =
              Math.floor((new Date(eDate).getTime() - new Date(sDate).getTime()) / 86400000) + 1;
            paidLeaveDays += Math.max(0, diffDays);
          }
        }
      }

      const effectiveElapsedWorking = Math.max(0, elapsedWorkingDays - holidayCountInElapsed);
      const absentDays =
        calcMode === 'pro-rata'
          ? Math.max(0, workingDays - presentDays - paidLeaveDays)
          : Math.max(0, effectiveElapsedWorking - presentDays - paidLeaveDays);
      const autoOtRate =
        sal?.overtimeHourlyRate && sal.overtimeHourlyRate > 0
          ? sal.overtimeHourlyRate
          : basicSalary > 0
            ? (basicSalary / 30 / standardShiftHours) * 1.25
            : 0;

      const prev = existingByUser.get(uid);
      const overtimePay = Math.round(overtimeHours * autoOtRate * 100) / 100;
      const dailyRate = grossSalary > 0 && workingDays > 0 ? grossSalary / workingDays : 0;
      let absenceDeduction = 0;
      if (calcMode === 'pro-rata') {
        const payableDays = Math.max(0, presentDays + paidLeaveDays - halfDays * 0.5);
        const nonPayableDays = Math.max(0, workingDays - payableDays);
        absenceDeduction = Math.round(nonPayableDays * dailyRate * 100) / 100;
      } else if (calcMode === 'deduct-absent') {
        absenceDeduction = Math.round((absentDays + halfDays * 0.5) * dailyRate * 100) / 100;
      } else {
        absenceDeduction = Math.round(halfDays * 0.5 * dailyRate * 100) / 100;
      }

      const bonus = prev?.bonus ?? 0;
      const activeAdvances = advanceRows.filter((adv) => adv.userId === uid && isAdvanceActiveInMonth(adv, month));
      const advanceDeductionSum = Math.round(
        activeAdvances.reduce((sum, a) => sum + (Number(a.monthlyAmount) || 0), 0) * 100
      ) / 100;
      const otherDeduction = activeAdvances.length > 0 ? advanceDeductionSum : (prev?.otherDeduction ?? 0);
      const advanceNote = activeAdvances
        .map((a) => `${a.type}: ${a.monthlyAmount} AED${a.reason ? ` (${a.reason})` : ''}`)
        .join('; ');
      const status = prev?.status || 'Draft';
      const netSalary = Math.max(
        0,
        Math.round((grossSalary + overtimePay + bonus - absenceDeduction - otherDeduction) * 100) / 100
      );

      return {
        userId: uid,
        staffId: u.staffId || '',
        displayName: u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
        jobTitle: u.jobTitle || '',
        branch: u.branch || '',
        workingDays,
        presentDays,
        paidLeaveDays,
        halfDays,
        absentDays,
        workedHours: Math.round(workedHours * 10) / 10,
        overtimeHours: Math.round(overtimeHours * 10) / 10,
        basicSalary,
        housingAllowance,
        transportAllowance,
        otherAllowance,
        grossSalary,
        overtimePay,
        bonus,
        bonusNote: prev?.bonusNote || '',
        absenceDeduction,
        otherDeduction,
        netSalary,
        status,
        notes: advanceNote || prev?.notes || '',
      };
    });

    await DataService.createDoc('systemSettings', {
      id: `${RUN_DOC_PREFIX}${month}`,
      month,
      items,
      updatedAt: new Date().toISOString(),
    });
    DataService.invalidateCache('systemSettings');
    publishRealtimeEvent('payroll', month, 'update');

    return NextResponse.json({ success: true, month, items });
  }

  if (action === 'save-run') {
    const month = String(body?.month || '').slice(0, 7);
    const items: PayrollLineItem[] = Array.isArray(body?.items) ? body.items : [];
    if (!month) {
      return NextResponse.json({ error: 'month is required' }, { status: 400 });
    }

    const normalized = items.map((item) => {
      const grossSalary =
        (Number(item.basicSalary) || 0) +
        (Number(item.housingAllowance) || 0) +
        (Number(item.transportAllowance) || 0) +
        (Number(item.otherAllowance) || 0);
      const overtimePay = Math.max(0, Number(item.overtimePay) || 0);
      const bonus = Math.max(0, Number(item.bonus) || 0);
      const absenceDeduction = Math.max(0, Number(item.absenceDeduction) || 0);
      const otherDeduction = Math.max(0, Number(item.otherDeduction) || 0);
      const netSalary = Math.max(
        0,
        Math.round((grossSalary + overtimePay + bonus - absenceDeduction - otherDeduction) * 100) / 100
      );
      return {
        ...item,
        grossSalary,
        overtimePay,
        bonus,
        bonusNote: item.bonusNote || '',
        absenceDeduction,
        otherDeduction,
        netSalary,
      };
    });

    await DataService.createDoc('systemSettings', {
      id: `${RUN_DOC_PREFIX}${month}`,
      month,
      items: normalized,
      updatedAt: new Date().toISOString(),
    });
    DataService.invalidateCache('systemSettings');
    publishRealtimeEvent('payroll', month, 'update');

    return NextResponse.json({ success: true, month, items: normalized });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err: any) {
    console.error('[Payroll POST error]:', err);
    return NextResponse.json({ error: err?.message || 'Payroll error' }, { status: 500 });
  }
}
