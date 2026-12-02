import type { CameraConfig, NvrConfig } from './types';

export type RaidLevel = 'NONE' | 'RAID1' | 'RAID5' | 'RAID6' | 'RAID10';
export type CompliancePreset = 'CUSTOM' | 'ADMCC_180' | 'SIRA_31' | 'SIRA_90' | 'COMMERCIAL_30';

export const RESOLUTION_OPTIONS = [
  { value: '1280x720', label: '720p (1MP)', width: 1280, height: 720, mp: 1 },
  { value: '1920x1080', label: '1080p (2MP)', width: 1920, height: 1080, mp: 2 },
  { value: '2560x1440', label: '2K (4MP)', width: 2560, height: 1440, mp: 4 },
  { value: '2592x1944', label: '5MP', width: 2592, height: 1944, mp: 5 },
  { value: '3072x2048', label: '6MP', width: 3072, height: 2048, mp: 6 },
  { value: '3840x2160', label: '4K (8MP)', width: 3840, height: 2160, mp: 8 },
  { value: '4000x3000', label: '12MP', width: 4000, height: 3000, mp: 12 },
] as const;

export const CODEC_OPTIONS = ['H.265+', 'H.265', 'H.264', 'MJPEG'] as const;

export const HDD_SIZE_OPTIONS = [4, 6, 8, 10, 12, 14, 16, 18, 20] as const;

export const RAID_OPTIONS: { value: RaidLevel; label: string; desc: string }[] = [
  { value: 'NONE', label: 'No RAID (JBOD)', desc: '100% usable, no fault tolerance' },
  { value: 'RAID1', label: 'RAID 1 (Mirror)', desc: '50% usable, survives 1 disk failure' },
  { value: 'RAID5', label: 'RAID 5 (1-Disk Parity)', desc: 'Min 3 disks, survives 1 disk failure' },
  { value: 'RAID6', label: 'RAID 6 (2-Disk Parity)', desc: 'Min 4 disks, survives 2 disk failures' },
  { value: 'RAID10', label: 'RAID 10 (Stripe+Mirror)', desc: '50% usable, min 4 disks, high IOPS' },
];

export const COMPLIANCE_PRESETS: Record<
  CompliancePreset,
  {
    label: string;
    shortLabel: string;
    days: number;
    recordingHours: number;
    minFps: number;
    minWidth: number;
    recommendedRaid: RaidLevel;
    note: string;
  }
> = {
  ADMCC_180: {
    label: 'ADMCC Standard (180 Days)',
    shortLabel: 'ADMCC 180d',
    days: 180,
    recordingHours: 24,
    minFps: 25,
    minWidth: 1920,
    recommendedRaid: 'RAID5',
    note: 'Abu Dhabi MCC: 180 days continuous 24/7 recording, ≥1080p @ 25fps for ID.',
  },
  SIRA_31: {
    label: 'SIRA Standard (31 Days)',
    shortLabel: 'SIRA 31d',
    days: 31,
    recordingHours: 24,
    minFps: 15,
    minWidth: 1920,
    recommendedRaid: 'RAID5',
    note: 'Dubai SIRA standard: minimum 31 days continuous 24/7 recording.',
  },
  SIRA_90: {
    label: 'SIRA High-Security (90 Days)',
    shortLabel: 'SIRA 90d',
    days: 90,
    recordingHours: 24,
    minFps: 25,
    minWidth: 1920,
    recommendedRaid: 'RAID6',
    note: 'Dubai SIRA high-risk/cash/jewelry: 90 days 24/7 with RAID redundancy.',
  },
  COMMERCIAL_30: {
    label: 'Commercial Standard (30 Days)',
    shortLabel: '30 Days',
    days: 30,
    recordingHours: 24,
    minFps: 15,
    minWidth: 1920,
    recommendedRaid: 'NONE',
    note: 'General commercial surveillance: 30 days retention.',
  },
  CUSTOM: {
    label: 'Custom Specification',
    shortLabel: 'Custom',
    days: 30,
    recordingHours: 24,
    minFps: 15,
    minWidth: 1280,
    recommendedRaid: 'NONE',
    note: 'Custom retention, bitrate, and RAID parameters.',
  },
};

/**
 * Synchronized Calibrated Logic - Professional Standards (V5.0)
 * Calibrated to industry engineering standards (Hikvision, Dahua, Axis, Hanwha).
 */
export const getRecommendedBitrate = (
  resolution?: string,
  fps?: number,
  compression?: string
): number => {
  const frameRate = Number(fps) || 24;
  let baseBitrate = 2048; // 1080p Full HD @ 24fps in H.265
  if (resolution === '1280x720') baseBitrate = 1024;
  else if (resolution === '1920x1080') baseBitrate = 2048;
  else if (resolution === '2560x1440') baseBitrate = 4096;
  else if (resolution === '2592x1944') baseBitrate = 5120;
  else if (resolution === '3072x2048') baseBitrate = 6144;
  else if (resolution === '3840x2160') baseBitrate = 8192;
  else if (resolution === '4000x3000') baseBitrate = 12288;

  const fpsRatio = frameRate / 24;
  let compRatio = 1.0;
  if (compression === 'H.265+') compRatio = 0.7;
  else if (compression === 'H.264') compRatio = 2.0;
  else if (compression === 'MJPEG') compRatio = 4.5;

  return Math.max(256, Math.round(baseBitrate * fpsRatio * compRatio));
};

export const getEffectiveBitrate = (config: CameraConfig): number => {
  let bit = Number(config.bitrate);
  if (!bit || bit <= 0) {
    bit = getRecommendedBitrate(config.resolution, Number(config.frameRate), config.compression);
  }

  // Scene complexity modifier for VBR (Variable Bitrate)
  const complexityFactor =
    config.sceneComplexity === 'Low' ? 0.85 : config.sceneComplexity === 'High' ? 1.15 : 1.0;

  return bit * complexityFactor;
};

export interface NvrEngineeringMetrics {
  totalCameras: number;
  totalEffectiveKbps: number;
  totalMbps: number;
  gigaBytesPerDay: number;
  requiredUsableTB: number;
  requiredRawTB: number;
  recommendedDiskCount: number;
  recommendedTotalRawTB: number;
  recommendedUsableTB: number;
  recommendedBays: number;
  recommendedNvrChannels: number;
  calculatedRetentionDays: number;
  poeWatts: number;
  poeWattsWithHeadroom: number;
  systemWattsTotal: number;
  recommendedUpsVa: number;
  recommendedSwitchLabel: string;
  recommendedUplink: string;
  groupBreakdown: {
    id: string;
    label: string;
    cameras: number;
    mbps: number;
    gbPerDay: number;
    sharePercent: number;
  }[];
  diagnostics: { level: 'pass' | 'warn' | 'fail'; message: string }[];
}

export function computeRaidDiskPlan(
  requiredUsableTB: number,
  diskSizeTB: number,
  raid: RaidLevel
): { diskCount: number; totalRawTB: number; usableTB: number } {
  const usablePerDisk = diskSizeTB * 0.9; // 90% formatted binary usable factor
  if (requiredUsableTB <= 0) {
    const minDisks = raid === 'RAID6' || raid === 'RAID10' ? 4 : raid === 'RAID5' ? 3 : raid === 'RAID1' ? 2 : 1;
    return {
      diskCount: minDisks,
      totalRawTB: minDisks * diskSizeTB,
      usableTB: getUsableForDiskCount(minDisks, usablePerDisk, raid),
    };
  }

  const dataDisksNeeded = Math.max(1, Math.ceil(requiredUsableTB / usablePerDisk));
  let diskCount = dataDisksNeeded;

  if (raid === 'RAID1') {
    diskCount = Math.max(2, dataDisksNeeded * 2);
  } else if (raid === 'RAID5') {
    diskCount = Math.max(3, dataDisksNeeded + 1);
  } else if (raid === 'RAID6') {
    diskCount = Math.max(4, dataDisksNeeded + 2);
  } else if (raid === 'RAID10') {
    diskCount = Math.max(4, dataDisksNeeded * 2);
    if (diskCount % 2 !== 0) diskCount += 1;
  }

  return {
    diskCount,
    totalRawTB: diskCount * diskSizeTB,
    usableTB: getUsableForDiskCount(diskCount, usablePerDisk, raid),
  };
}

function getUsableForDiskCount(diskCount: number, usablePerDisk: number, raid: RaidLevel): number {
  if (raid === 'RAID1' || raid === 'RAID10') return Math.floor(diskCount / 2) * usablePerDisk;
  if (raid === 'RAID5') return Math.max(0, diskCount - 1) * usablePerDisk;
  if (raid === 'RAID6') return Math.max(0, diskCount - 2) * usablePerDisk;
  return diskCount * usablePerDisk;
}

export function getRaidEfficiency(raid: RaidLevel): number {
  switch (raid) {
    case 'RAID1':
    case 'RAID10':
      return 0.5;
    case 'RAID5':
      return 0.75; // approximate 4-disk RAID5 usable ratio for raw TB input
    case 'RAID6':
      return 0.67; // approximate 6-disk RAID6 usable ratio
    default:
      return 1.0;
  }
}

export function getRecommendedNvrChannels(cameras: number): number {
  const tiers = [4, 8, 16, 32, 64, 128, 256];
  return tiers.find((t) => t >= Math.max(1, cameras)) || Math.ceil(cameras / 64) * 64;
}

export function getRecommendedBays(diskCount: number): number {
  const tiers = [1, 2, 4, 8, 16, 24];
  return tiers.find((t) => t >= Math.max(1, diskCount)) || Math.ceil(diskCount / 8) * 8;
}

export function calculateNvrEngineering(
  nvr: NvrConfig,
  options: {
    raid: RaidLevel;
    diskSizeTB: number;
    preset: CompliancePreset;
    avgCameraWatts?: number;
  }
): NvrEngineeringMetrics {
  const { raid, diskSizeTB, preset, avgCameraWatts = 9 } = options;
  const recordingHours = Math.min(24, Math.max(1, Number(nvr.recordingHours) || 24));
  const targetDays = Math.max(1, Number(nvr.storageDays) || 30);
  const installedRawTB = Math.max(0, Number(nvr.availableStorage) || 0);

  let totalCameras = 0;
  let totalEffectiveKbps = 0;

  const rawGroups = nvr.cameraConfigs.map((cfg, idx) => {
    const qty = Math.max(0, Number(cfg.cameras) || 0);
    const effKbps = getEffectiveBitrate(cfg);
    const groupKbps = qty * effKbps;
    const gbPerDay = (groupKbps * 3600 * recordingHours) / (8 * 1024 * 1024);
    totalCameras += qty;
    totalEffectiveKbps += groupKbps;
    return {
      id: cfg.id,
      label: cfg.cameraType || `Group ${idx + 1}`,
      cameras: qty,
      mbps: groupKbps / 1000,
      gbPerDay,
    };
  });

  const gigaBytesPerDay = (totalEffectiveKbps * 3600 * recordingHours) / (8 * 1024 * 1024);
  const totalMbps = totalEffectiveKbps / 1000;

  // Binary GB needed -> Decimal TB usable needed
  const requiredUsableTB = (gigaBytesPerDay * targetDays) / 1000;
  const diskPlan = computeRaidDiskPlan(requiredUsableTB, diskSizeTB, raid);
  const requiredRawTB = requiredUsableTB / (0.9 * getRaidEfficiency(raid));

  // Reverse retention from installed raw TB (accounting for 90% formatting + RAID efficiency)
  const installedUsableGb = installedRawTB * 1000 * 0.9 * getRaidEfficiency(raid);
  const calculatedRetentionDays = gigaBytesPerDay > 0 ? installedUsableGb / gigaBytesPerDay : 0;

  // PoE, Switch, and UPS Sizing
  const poeWatts = totalCameras * avgCameraWatts;
  const poeWattsWithHeadroom = Math.ceil(poeWatts * 1.25);
  const nvrWatts = 25 + diskPlan.diskCount * 8; // Base NVR + ~8W per surveillance HDD
  const switchOverheadWatts = totalCameras > 0 ? Math.ceil(totalCameras / 24) * 25 : 0;
  const systemWattsTotal = Math.round(poeWatts + nvrWatts + switchOverheadWatts);
  const rawVa = Math.ceil((systemWattsTotal / 0.7) * 1.25); // 0.7 PF + 25% headroom
  const upsTiers = [650, 1000, 1500, 2000, 3000, 5000, 6000, 10000];
  const recommendedUpsVa = upsTiers.find((v) => v >= rawVa) || Math.ceil(rawVa / 1000) * 1000;

  let recommendedSwitchLabel = 'No switch required';
  if (totalCameras > 0) {
    if (totalCameras <= 8) recommendedSwitchLabel = '1 × 8-Port PoE+ Switch (120W)';
    else if (totalCameras <= 16) recommendedSwitchLabel = '1 × 16-Port PoE+ Switch (250W)';
    else if (totalCameras <= 24) recommendedSwitchLabel = '1 × 24-Port PoE+ Switch (370W)';
    else {
      const count24 = Math.ceil(totalCameras / 24);
      recommendedSwitchLabel = `${count24} × 24-Port PoE+ Switches (370W ea)`;
    }
  }

  const recommendedUplink =
    totalMbps > 650 ? '10GbE SFP+ Fiber Uplink' : totalMbps > 80 ? '1GbE Gigabit Uplink' : '100Mbps / 1GbE Uplink';

  const groupBreakdown = rawGroups.map((g) => ({
    ...g,
    sharePercent: gigaBytesPerDay > 0 ? (g.gbPerDay / gigaBytesPerDay) * 100 : 0,
  }));

  // Engineering & Compliance Diagnostics
  const diagnostics: { level: 'pass' | 'warn' | 'fail'; message: string }[] = [];
  const presetSpec = COMPLIANCE_PRESETS[preset];

  if (preset !== 'CUSTOM') {
    if (targetDays < presetSpec.days) {
      diagnostics.push({
        level: 'fail',
        message: `${presetSpec.shortLabel} requires ≥ ${presetSpec.days} days retention (currently ${targetDays} days).`,
      });
    } else {
      diagnostics.push({
        level: 'pass',
        message: `Retention meets ${presetSpec.shortLabel} requirement (${targetDays} ≥ ${presetSpec.days} days).`,
      });
    }

    if (recordingHours < presetSpec.recordingHours) {
      diagnostics.push({
        level: 'warn',
        message: `${presetSpec.shortLabel} mandates 24h continuous recording (currently ${recordingHours}h/day).`,
      });
    }

    const lowFpsGroup = nvr.cameraConfigs.find((c) => (Number(c.frameRate) || 0) < presetSpec.minFps);
    if (lowFpsGroup) {
      diagnostics.push({
        level: 'warn',
        message: `A camera group is set below ${presetSpec.minFps} FPS (${lowFpsGroup.frameRate} FPS).`,
      });
    }
  }

  if (totalCameras >= 16 && raid === 'NONE') {
    diagnostics.push({
      level: 'warn',
      message: `${totalCameras} cameras without RAID: a single HDD failure will lose footage. RAID 5/6 recommended.`,
    });
  } else if (raid !== 'NONE') {
    diagnostics.push({
      level: 'pass',
      message: `${raid} protection active (${diskPlan.diskCount} × ${diskSizeTB} TB = ${diskPlan.totalRawTB} TB raw).`,
    });
  }

  if (totalMbps > 320) {
    diagnostics.push({
      level: 'warn',
      message: `High incoming throughput (${totalMbps.toFixed(1)} Mbps) — verify NVR supports ≥ ${Math.ceil(totalMbps * 1.2)} Mbps incoming bandwidth.`,
    });
  }

  if (installedRawTB > 0 && calculatedRetentionDays < targetDays) {
    diagnostics.push({
      level: 'warn',
      message: `Installed ${installedRawTB} TB only covers ${calculatedRetentionDays.toFixed(1)} days (target: ${targetDays} days).`,
    });
  }

  return {
    totalCameras,
    totalEffectiveKbps,
    totalMbps,
    gigaBytesPerDay,
    requiredUsableTB,
    requiredRawTB,
    recommendedDiskCount: diskPlan.diskCount,
    recommendedTotalRawTB: diskPlan.totalRawTB,
    recommendedUsableTB: diskPlan.usableTB,
    recommendedBays: getRecommendedBays(diskPlan.diskCount),
    recommendedNvrChannels: getRecommendedNvrChannels(totalCameras),
    calculatedRetentionDays,
    poeWatts,
    poeWattsWithHeadroom,
    systemWattsTotal,
    recommendedUpsVa,
    recommendedSwitchLabel,
    recommendedUplink,
    groupBreakdown,
    diagnostics,
  };
}

/**
 * IEC 62676-4 Lens FoV & DORI Classification Calculator
 */
export function calculateLensDori(params: {
  sensorWidthMm: number;
  focalLengthMm: number;
  distanceMeters: number;
  horizontalPixels: number;
}) {
  const { sensorWidthMm, focalLengthMm, distanceMeters, horizontalPixels } = params;
  const f = Math.max(1, focalLengthMm);
  const d = Math.max(0.5, distanceMeters);
  const hFovRad = 2 * Math.atan(sensorWidthMm / (2 * f));
  const hFovDeg = (hFovRad * 180) / Math.PI;
  const sceneWidthMeters = 2 * d * Math.tan(hFovRad / 2);
  const pixelsPerMeter = sceneWidthMeters > 0 ? horizontalPixels / sceneWidthMeters : 0;

  let doriLevel: 'Identification' | 'Recognition' | 'Observation' | 'Detection' | 'Below Detection' =
    'Below Detection';
  if (pixelsPerMeter >= 250) doriLevel = 'Identification';
  else if (pixelsPerMeter >= 125) doriLevel = 'Recognition';
  else if (pixelsPerMeter >= 62) doriLevel = 'Observation';
  else if (pixelsPerMeter >= 25) doriLevel = 'Detection';

  return {
    hFovDeg,
    sceneWidthMeters,
    pixelsPerMeter,
    doriLevel,
  };
}

export interface DiskBaySlot {
  bayIndex: number;
  role: 'data' | 'parity' | 'mirror' | 'spare' | 'empty';
  sizeTB: number;
}

export interface DiskComparisonRow {
  diskSizeTB: number;
  diskCount: number;
  totalRawTB: number;
  usableTB: number;
  chassisBays: number;
  freeBays: number;
  powerWatts: number;
  tbwPerDiskYear: number;
  hddTier: 'Standard Surveillance' | 'AI / Pro Surveillance';
  isOptimal: boolean;
}

export function buildDiskBayLayout(params: {
  diskCount: number;
  diskSizeTB: number;
  raid: RaidLevel;
  hotSpare?: boolean;
}): {
  slots: DiskBaySlot[];
  chassisBays: number;
  dataDisks: number;
  parityDisks: number;
  spareDisks: number;
  faultTolerance: number;
  totalRawTB: number;
  usableTB: number;
  raidOverheadTB: number;
  fsReserveTB: number;
} {
  const { diskCount, diskSizeTB, raid, hotSpare = false } = params;
  const spareDisks = hotSpare ? 1 : 0;
  const totalOccupied = diskCount + spareDisks;
  const chassisBays = getRecommendedBays(totalOccupied);

  let parityDisks = 0;
  let faultTolerance = 0;
  let parityRole: 'parity' | 'mirror' = 'parity';

  if (raid === 'RAID1' || raid === 'RAID10') {
    parityDisks = Math.ceil(diskCount / 2);
    faultTolerance = 1;
    parityRole = 'mirror';
  } else if (raid === 'RAID5') {
    parityDisks = Math.min(1, diskCount);
    faultTolerance = 1;
  } else if (raid === 'RAID6') {
    parityDisks = Math.min(2, diskCount);
    faultTolerance = 2;
  }

  const dataDisks = Math.max(0, diskCount - parityDisks);
  const totalRawTB = totalOccupied * diskSizeTB;
  const activeRawTB = diskCount * diskSizeTB;
  const dataRawTB = dataDisks * diskSizeTB;
  const usableTB = dataRawTB * 0.9;
  const fsReserveTB = dataRawTB * 0.1;
  const raidOverheadTB = activeRawTB - dataRawTB;

  const slots: DiskBaySlot[] = [];
  for (let i = 0; i < chassisBays; i++) {
    if (i < dataDisks) {
      slots.push({ bayIndex: i + 1, role: 'data', sizeTB: diskSizeTB });
    } else if (i < dataDisks + parityDisks) {
      slots.push({ bayIndex: i + 1, role: parityRole, sizeTB: diskSizeTB });
    } else if (i < dataDisks + parityDisks + spareDisks) {
      slots.push({ bayIndex: i + 1, role: 'spare', sizeTB: diskSizeTB });
    } else {
      slots.push({ bayIndex: i + 1, role: 'empty', sizeTB: 0 });
    }
  }

  return {
    slots,
    chassisBays,
    dataDisks,
    parityDisks,
    spareDisks,
    faultTolerance,
    totalRawTB,
    usableTB,
    raidOverheadTB,
    fsReserveTB,
  };
}

export function buildDiskComparisonMatrix(params: {
  requiredUsableTB: number;
  gigaBytesPerDay: number;
  raid: RaidLevel;
  hotSpare?: boolean;
}): DiskComparisonRow[] {
  const { requiredUsableTB, gigaBytesPerDay, raid, hotSpare = false } = params;
  const totalTbwYear = (gigaBytesPerDay * 365) / 1000;

  const rows: DiskComparisonRow[] = HDD_SIZE_OPTIONS.map((size) => {
    const plan = computeRaidDiskPlan(requiredUsableTB, size, raid);
    const totalDisks = plan.diskCount + (hotSpare ? 1 : 0);
    const chassisBays = getRecommendedBays(totalDisks);
    const freeBays = Math.max(0, chassisBays - totalDisks);
    const tbwPerDiskYear = plan.diskCount > 0 ? totalTbwYear / plan.diskCount : 0;
    return {
      diskSizeTB: size,
      diskCount: totalDisks,
      totalRawTB: totalDisks * size,
      usableTB: plan.usableTB,
      chassisBays,
      freeBays,
      powerWatts: totalDisks * 8,
      tbwPerDiskYear,
      hddTier: tbwPerDiskYear > 180 ? 'AI / Pro Surveillance' : 'Standard Surveillance',
      isOptimal: false,
    };
  });

  // Mark the best fit: fewest chassis bays first, then lowest raw TB waste
  if (rows.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < rows.length; i++) {
      const curr = rows[i];
      const best = rows[bestIdx];
      if (
        curr.chassisBays < best.chassisBays ||
        (curr.chassisBays === best.chassisBays && curr.totalRawTB < best.totalRawTB)
      ) {
        bestIdx = i;
      }
    }
    rows[bestIdx].isOptimal = true;
  }

  return rows;
}
