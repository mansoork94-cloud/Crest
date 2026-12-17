export interface AttendancePolicy {
  dutyStartTime: string; // HH:mm (24h, Asia/Dubai)
  dutyEndTime: string; // HH:mm (24h, Asia/Dubai)
  standardShiftHours: number;
  lateGraceMinutes: number;
  minShiftMinutesBeforeCheckout: number;
  reCheckInCooldownMinutes: number;
  missedCheckoutReminderMinutes: number;
  autoCheckoutEnabled: boolean;
  otEnabled: boolean;
  otMinThresholdMinutes: number;
  otNormalMultiplier: number;
  otNightMultiplier: number;
  otHolidayMultiplier: number;
  otRequireApproval: boolean;
  blockUnscheduledHolidayCheckIn: boolean;
  requireGpsForCheckIn: boolean;
}

export const DEFAULT_ATTENDANCE_POLICY: AttendancePolicy = {
  dutyStartTime: '09:00',
  dutyEndTime: '18:00',
  standardShiftHours: 9,
  lateGraceMinutes: 15,
  minShiftMinutesBeforeCheckout: 60,
  reCheckInCooldownMinutes: 15,
  missedCheckoutReminderMinutes: 30,
  autoCheckoutEnabled: false,
  otEnabled: true,
  otMinThresholdMinutes: 30,
  otNormalMultiplier: 1.25,
  otNightMultiplier: 1.5,
  otHolidayMultiplier: 1.5,
  otRequireApproval: true,
  blockUnscheduledHolidayCheckIn: true,
  requireGpsForCheckIn: true,
};

export function mergeAttendancePolicy(raw?: Partial<AttendancePolicy> | null): AttendancePolicy {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ATTENDANCE_POLICY };
  const timeRegex = /^\d{2}:\d{2}$/;
  const num = (v: any, fallback: number, min = 0, max = 1440) => {
    const n = Number(v);
    if (Number.isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    dutyStartTime: timeRegex.test(String(raw.dutyStartTime || ''))
      ? String(raw.dutyStartTime)
      : DEFAULT_ATTENDANCE_POLICY.dutyStartTime,
    dutyEndTime: timeRegex.test(String(raw.dutyEndTime || ''))
      ? String(raw.dutyEndTime)
      : DEFAULT_ATTENDANCE_POLICY.dutyEndTime,
    standardShiftHours: num(raw.standardShiftHours, DEFAULT_ATTENDANCE_POLICY.standardShiftHours, 1, 24),
    lateGraceMinutes: num(raw.lateGraceMinutes, DEFAULT_ATTENDANCE_POLICY.lateGraceMinutes, 0, 180),
    minShiftMinutesBeforeCheckout: num(
      raw.minShiftMinutesBeforeCheckout,
      DEFAULT_ATTENDANCE_POLICY.minShiftMinutesBeforeCheckout,
      0,
      720
    ),
    reCheckInCooldownMinutes: num(
      raw.reCheckInCooldownMinutes,
      DEFAULT_ATTENDANCE_POLICY.reCheckInCooldownMinutes,
      0,
      240
    ),
    missedCheckoutReminderMinutes: num(
      raw.missedCheckoutReminderMinutes,
      DEFAULT_ATTENDANCE_POLICY.missedCheckoutReminderMinutes,
      5,
      360
    ),
    autoCheckoutEnabled:
      typeof raw.autoCheckoutEnabled === 'boolean'
        ? raw.autoCheckoutEnabled
        : DEFAULT_ATTENDANCE_POLICY.autoCheckoutEnabled,
    otEnabled: typeof raw.otEnabled === 'boolean' ? raw.otEnabled : DEFAULT_ATTENDANCE_POLICY.otEnabled,
    otMinThresholdMinutes: num(raw.otMinThresholdMinutes, DEFAULT_ATTENDANCE_POLICY.otMinThresholdMinutes, 0, 240),
    otNormalMultiplier: num(raw.otNormalMultiplier, DEFAULT_ATTENDANCE_POLICY.otNormalMultiplier, 1, 5),
    otNightMultiplier: num(raw.otNightMultiplier, DEFAULT_ATTENDANCE_POLICY.otNightMultiplier, 1, 5),
    otHolidayMultiplier: num(raw.otHolidayMultiplier, DEFAULT_ATTENDANCE_POLICY.otHolidayMultiplier, 1, 5),
    otRequireApproval:
      typeof raw.otRequireApproval === 'boolean' ? raw.otRequireApproval : DEFAULT_ATTENDANCE_POLICY.otRequireApproval,
    blockUnscheduledHolidayCheckIn:
      typeof raw.blockUnscheduledHolidayCheckIn === 'boolean'
        ? raw.blockUnscheduledHolidayCheckIn
        : DEFAULT_ATTENDANCE_POLICY.blockUnscheduledHolidayCheckIn,
    requireGpsForCheckIn:
      typeof raw.requireGpsForCheckIn === 'boolean'
        ? raw.requireGpsForCheckIn
        : DEFAULT_ATTENDANCE_POLICY.requireGpsForCheckIn,
  };
}
