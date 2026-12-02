'use client';

import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Calculator,
  PlusCircle,
  Trash2,
  X,
  FileText,
  RefreshCw,
  HardDrive,
  Check,
  ChevronsUpDown,
  ArrowLeft,
  Building2,
  Video,
  Layers,
  Activity,
  Plus,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Zap,
  Network,
  Copy,
  Sparkles,
  Eye,
  Server,
  Cpu,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { SiteDetail, Camera, NVR, CameraConfig, NvrConfig, SceneComplexity } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';

import {
  getRecommendedBitrate,
  getEffectiveBitrate,
  calculateNvrEngineering,
  calculateLensDori,
  buildDiskBayLayout,
  buildDiskComparisonMatrix,
  RESOLUTION_OPTIONS,
  CODEC_OPTIONS,
  HDD_SIZE_OPTIONS,
  RAID_OPTIONS,
  COMPLIANCE_PRESETS,
  type RaidLevel,
  type CompliancePreset,
} from '@/lib/cctv-utils';

const createDefaultCameraConfig = (): CameraConfig => ({
  id: `cam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  cameraType: 'Identification',
  cameras: 16,
  videoStandard: 'PAL',
  compression: 'H.265',
  bitrate: 2048,
  frameRate: 25,
  resolution: '1920x1080',
  sceneComplexity: 'Medium',
});

const createDefaultNvr = (index: number, defaultDays = 31): NvrConfig => ({
  id: `nvr-${Date.now()}-${index}`,
  name: `NVR ${index}`,
  cameraConfigs: [createDefaultCameraConfig()],
  storageDays: defaultDays,
  totalStorageTB: 0,
  usableStorageTB: 0,
  availableStorage: 16,
  calculatedDays: 0,
  recordingHours: 24,
});

const LOCAL_STORAGE_KEY = 'cctvCalculatorState';
const LOCAL_SETTINGS_KEY = 'cctvCalculatorEngineeringSettings';

const CAMERA_PURPOSE_OPTIONS = [
  'Identification',
  'Recognition',
  'Detection',
  'ANPR / Vehicle',
  'Overview / Client',
];

const COMPLEXITY_OPTIONS: SceneComplexity[] = ['Low', 'Medium', 'High'];

const SENSOR_OPTIONS = [
  { label: '1/3" Sensor (4.8 mm)', widthMm: 4.8 },
  { label: '1/2.8" Sensor (5.3 mm)', widthMm: 5.3 },
  { label: '1/2.7" Sensor (5.37 mm)', widthMm: 5.37 },
  { label: '1/1.8" Low-Light (7.2 mm)', widthMm: 7.2 },
];

const FOCAL_PRESETS = [2.8, 3.6, 4, 6, 8, 12, 25];

export default function CctvCalculatorPage() {
  const [isMounted, setIsMounted] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState<'storage' | 'disk' | 'dori'>('storage');
  const [nvrs, setNvrs] = useState<NvrConfig[]>([createDefaultNvr(1, 31)]);
  const [activeNvrId, setActiveNvrId] = useState<string>('');
  const [compliancePreset, setCompliancePreset] = useState<CompliancePreset>('SIRA_31');
  const [raidLevel, setRaidLevel] = useState<RaidLevel>('RAID5');
  const [diskSizeTB, setDiskSizeTB] = useState<number>(10);
  const [hotSpare, setHotSpare] = useState<boolean>(false);
  const [avgCameraWatts, setAvgCameraWatts] = useState<number>(9);

  // Lens & DORI state
  const [doriSensorWidth, setDoriSensorWidth] = useState<number>(5.3);
  const [doriFocalMm, setDoriFocalMm] = useState<number>(4);
  const [doriDistanceM, setDoriDistanceM] = useState<number>(12);
  const [doriResolution, setDoriResolution] = useState<string>('2560x1440');

  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [openSitePopover, setOpenSitePopover] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    try {
      const savedSettings = window.localStorage.getItem(LOCAL_SETTINGS_KEY);
      if (savedSettings) {
        const s = JSON.parse(savedSettings);
        if (s.compliancePreset) setCompliancePreset(s.compliancePreset);
        if (s.raidLevel) setRaidLevel(s.raidLevel);
        if (s.diskSizeTB) setDiskSizeTB(Number(s.diskSizeTB));
        if (s.avgCameraWatts) setAvgCameraWatts(Number(s.avgCameraWatts));
      }
      const savedState = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (savedState) {
        const parsed = JSON.parse(savedState);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setNvrs(parsed);
          setActiveNvrId(parsed[0].id);
          return;
        }
      }
    } catch (error) {
      console.error('Error reading calculator state from localStorage', error);
    }
    const initial = [createDefaultNvr(1, 31)];
    setNvrs(initial);
    setActiveNvrId(initial[0].id);
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nvrs));
      window.localStorage.setItem(
        LOCAL_SETTINGS_KEY,
        JSON.stringify({ compliancePreset, raidLevel, diskSizeTB, avgCameraWatts })
      );
    } catch (error) {
      console.error('Error writing calculator state to localStorage', error);
    }
  }, [nvrs, compliancePreset, raidLevel, diskSizeTB, avgCameraWatts, isMounted]);

  const siteDetailsCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'siteDetails') : null),
    [firestore]
  );
  const { data: siteDetails } = useCollection<SiteDetail>(siteDetailsCollection);

  const camerasCollection = useMemoFirebase(() => {
    if (!firestore || !selectedSiteId) return null;
    return collection(firestore, 'siteDetails', selectedSiteId, 'cameras');
  }, [firestore, selectedSiteId]);
  const { data: siteCameras } = useCollection<Camera>(camerasCollection);

  const nvrsCollection = useMemoFirebase(() => {
    if (!firestore || !selectedSiteId) return null;
    return collection(firestore, 'siteDetails', selectedSiteId, 'nvrs');
  }, [firestore, selectedSiteId]);
  const { data: siteNvrs } = useCollection<NVR>(nvrsCollection);

  const parseResolution = (resString?: string): string | undefined => {
    if (!resString) return undefined;
    const known = RESOLUTION_OPTIONS.find((r) => resString.includes(r.value));
    if (known) return known.value;
    const match = resString.match(/(\d{3,4}x\d{3,4})/);
    return match ? match[0] : undefined;
  };

  const updateNvrState = (nvrId: string, updates: Partial<NvrConfig>) => {
    setNvrs((prev) => prev.map((nvr) => (nvr.id === nvrId ? { ...nvr, ...updates } : nvr)));
  };

  const applyCompliancePreset = (preset: CompliancePreset) => {
    setCompliancePreset(preset);
    if (preset === 'CUSTOM') return;
    const spec = COMPLIANCE_PRESETS[preset];
    setRaidLevel(spec.recommendedRaid);
    setNvrs((prev) =>
      prev.map((nvr) => ({
        ...nvr,
        storageDays: spec.days,
        recordingHours: spec.recordingHours,
      }))
    );
    toast({
      title: `${spec.shortLabel} Applied`,
      description: spec.note,
    });
  };

  const handleConfigChange = (
    nvrId: string,
    camId: string,
    field: keyof CameraConfig,
    value: any
  ) => {
    const nvr = nvrs.find((n) => n.id === nvrId);
    if (!nvr) return;

    const newCameraConfigs = nvr.cameraConfigs.map((config) => {
      if (config.id !== camId) return config;
      const updated = { ...config, [field]: value };

      if (field === 'resolution' || field === 'compression' || field === 'frameRate') {
        const prevRec = getRecommendedBitrate(
          config.resolution,
          Number(config.frameRate),
          config.compression
        );
        if (!config.bitrate || Number(config.bitrate) === prevRec) {
          updated.bitrate = getRecommendedBitrate(
            updated.resolution,
            Number(updated.frameRate),
            updated.compression
          );
        }
      }
      return updated;
    });

    updateNvrState(nvrId, { cameraConfigs: newCameraConfigs });
  };

  const resetGroupBitrate = (nvrId: string, camId: string) => {
    const nvr = nvrs.find((n) => n.id === nvrId);
    const cam = nvr?.cameraConfigs.find((c) => c.id === camId);
    if (!cam) return;
    const rec = getRecommendedBitrate(cam.resolution, Number(cam.frameRate), cam.compression);
    handleConfigChange(nvrId, camId, 'bitrate', rec);
  };

  const addCameraConfigRow = (nvrId: string) => {
    const nvr = nvrs.find((n) => n.id === nvrId);
    if (!nvr) return;
    updateNvrState(nvrId, { cameraConfigs: [...nvr.cameraConfigs, createDefaultCameraConfig()] });
  };

  const duplicateCameraConfigRow = (nvrId: string, camId: string) => {
    const nvr = nvrs.find((n) => n.id === nvrId);
    const source = nvr?.cameraConfigs.find((c) => c.id === camId);
    if (!nvr || !source) return;
    const copy: CameraConfig = {
      ...source,
      id: `cam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    updateNvrState(nvrId, { cameraConfigs: [...nvr.cameraConfigs, copy] });
  };

  const removeCameraConfigRow = (nvrId: string, camId: string) => {
    const nvr = nvrs.find((n) => n.id === nvrId);
    if (!nvr || nvr.cameraConfigs.length <= 1) return;
    updateNvrState(nvrId, {
      cameraConfigs: nvr.cameraConfigs.filter((c) => c.id !== camId),
    });
  };

  const addNvr = () => {
    const specDays = COMPLIANCE_PRESETS[compliancePreset]?.days || 31;
    const newNvr = createDefaultNvr(nvrs.length + 1, specDays);
    setNvrs((prev) => [...prev, newNvr]);
    setActiveNvrId(newNvr.id);
  };

  const duplicateNvr = (nvrId: string) => {
    const src = nvrs.find((n) => n.id === nvrId);
    if (!src) return;
    const cloned: NvrConfig = {
      ...src,
      id: `nvr-${Date.now()}-${nvrs.length + 1}`,
      name: `${src.name} (Copy)`,
      cameraConfigs: src.cameraConfigs.map((c, idx) => ({
        ...c,
        id: `cam-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      })),
    };
    setNvrs((prev) => [...prev, cloned]);
    setActiveNvrId(cloned.id);
  };

  const removeNvr = (nvrId: string) => {
    if (nvrs.length <= 1) return;
    const nvrIndex = nvrs.findIndex((n) => n.id === nvrId);
    const newNvrs = nvrs.filter((n) => n.id !== nvrId);
    setNvrs(newNvrs);
    if (activeNvrId === nvrId) {
      setActiveNvrId(newNvrs[Math.max(0, nvrIndex - 1)].id);
    }
  };

  const handleResetCalculator = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
      window.localStorage.removeItem(LOCAL_SETTINGS_KEY);
    }
    setCompliancePreset('SIRA_31');
    setRaidLevel('RAID5');
    setDiskSizeTB(10);
    setAvgCameraWatts(9);
    const initialNvrs = [createDefaultNvr(1, 31)];
    setNvrs(initialNvrs);
    setActiveNvrId(initialNvrs[0].id);
    setSelectedSiteId('');
    toast({
      title: 'Calculator Reset',
      description: 'Restored default engineering configuration.',
    });
  };

  const handleImportFromSite = () => {
    if (!siteCameras || siteCameras.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Data',
        description: 'Selected site has no camera records.',
      });
      return;
    }

    const camerasByNvr: Record<string, Camera[]> = siteCameras.reduce((acc, cam) => {
      const key = cam.nvr || 'Unassigned';
      if (!acc[key]) acc[key] = [];
      acc[key].push(cam);
      return acc;
    }, {} as Record<string, Camera[]>);

    const specDays = COMPLIANCE_PRESETS[compliancePreset]?.days || 31;

    const newConfigs: NvrConfig[] = Object.entries(camerasByNvr).map(([nvrName, cams], idx) => {
      const camConfigs: CameraConfig[] = cams.map((c) => ({
        id: c.id,
        cameraType: c.level || 'Identification',
        cameras: 1,
        videoStandard: 'PAL',
        compression: c.encoding || 'H.265',
        bitrate: c.bitrate || 2048,
        frameRate: c.frameRate || 25,
        resolution: parseResolution(c.resolution) || '1920x1080',
        sceneComplexity: 'Medium',
      }));

      const nvrData = siteNvrs?.find((n) => n.nvrNumber === nvrName);
      let storage = 16;
      if (nvrData?.hdds) {
        storage = nvrData.hdds.reduce((acc, h) => acc + parseInt(h.size) * h.count, 0);
      }

      return {
        id: `nvr-site-${idx}`,
        name: nvrName,
        cameraConfigs: camConfigs,
        storageDays: specDays,
        totalStorageTB: 0,
        usableStorageTB: 0,
        availableStorage: storage,
        calculatedDays: 0,
        recordingHours: 24,
      };
    });

    setNvrs(newConfigs);
    setActiveNvrId(newConfigs[0].id);
    toast({
      title: 'Site Inventory Imported',
      description: `Loaded ${siteCameras.length} cameras across ${newConfigs.length} NVR unit(s).`,
    });
  };

  // Live engineering metrics for every NVR
  const metricsByNvrId = useMemo(() => {
    const map: Record<string, ReturnType<typeof calculateNvrEngineering>> = {};
    nvrs.forEach((nvr) => {
      map[nvr.id] = calculateNvrEngineering(nvr, {
        raid: raidLevel,
        diskSizeTB,
        preset: compliancePreset,
        avgCameraWatts,
      });
    });
    return map;
  }, [nvrs, raidLevel, diskSizeTB, compliancePreset, avgCameraWatts]);

  // Fleet-wide totals across all NVRs
  const fleetTotals = useMemo(() => {
    return nvrs.reduce(
      (acc, nvr) => {
        const m = metricsByNvrId[nvr.id];
        if (!m) return acc;
        acc.cameras += m.totalCameras;
        acc.mbps += m.totalMbps;
        acc.gbPerDay += m.gigaBytesPerDay;
        acc.rawTB += m.recommendedTotalRawTB;
        acc.usableTB += m.recommendedUsableTB;
        acc.disks += m.recommendedDiskCount;
        acc.watts += m.systemWattsTotal;
        acc.upsVa += m.recommendedUpsVa;
        acc.hasFail = acc.hasFail || m.diagnostics.some((d) => d.level === 'fail');
        acc.hasWarn = acc.hasWarn || m.diagnostics.some((d) => d.level === 'warn');
        return acc;
      },
      {
        cameras: 0,
        mbps: 0,
        gbPerDay: 0,
        rawTB: 0,
        usableTB: 0,
        disks: 0,
        watts: 0,
        upsVa: 0,
        hasFail: false,
        hasWarn: false,
      }
    );
  }, [nvrs, metricsByNvrId]);

  const doriResult = useMemo(() => {
    const resObj = RESOLUTION_OPTIONS.find((r) => r.value === doriResolution) || RESOLUTION_OPTIONS[2];
    return calculateLensDori({
      sensorWidthMm: doriSensorWidth,
      focalLengthMm: doriFocalMm,
      distanceMeters: doriDistanceM,
      horizontalPixels: resObj.width,
    });
  }, [doriSensorWidth, doriFocalMm, doriDistanceM, doriResolution]);

  const handleGenerateFullReport = () => {
    const enrichedNvrs = nvrs.map((nvr) => {
      const m = metricsByNvrId[nvr.id];
      return {
        ...nvr,
        totalStorageTB: m ? Number(m.requiredRawTB.toFixed(2)) : nvr.totalStorageTB,
        usableStorageTB: m ? Number(m.requiredUsableTB.toFixed(2)) : nvr.usableStorageTB,
        calculatedDays: m ? Number(m.calculatedRetentionDays.toFixed(1)) : nvr.calculatedDays,
      };
    });
    const data = encodeURIComponent(
      JSON.stringify({
        nvrs: enrichedNvrs,
        siteInfo: siteDetails?.find((s) => s.id === selectedSiteId),
      })
    );
    router.push(`/cctv-calculator/report?data=${data}`);
  };

  if (!isMounted) {
    return (
      <div className="max-w-7xl mx-auto space-y-6 pb-12 p-4 sm:p-6">
        <Skeleton className="h-12 w-96 rounded-xl" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  const currentActiveTab = activeNvrId || nvrs[0]?.id;

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-12 p-4 sm:p-6">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={() => router.back()}
            className="h-10 w-10 rounded-xl hover:bg-muted shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-headline font-bold tracking-tight text-foreground">
                CCTV Engineering Calculator
              </h1>
              <Badge
                variant="outline"
                className="text-[10px] font-bold uppercase tracking-wider border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              >
                <Sparkles className="h-3 w-3 mr-1" /> Live V5 Engine
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Real-time storage, RAID bay sizing, ADMCC/SIRA compliance, PoE/UPS power &amp; IEC 62676-4 DORI lens analysis.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-xl bg-muted p-1 border border-border/60">
            <button
              type="button"
              onClick={() => setWorkspaceMode('storage')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5',
                workspaceMode === 'storage'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Calculator className="h-3.5 w-3.5" /> Storage &amp; Network
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('disk')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5',
                workspaceMode === 'disk'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <HardDrive className="h-3.5 w-3.5" /> Disk &amp; RAID
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('dori')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5',
                workspaceMode === 'dori'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Eye className="h-3.5 w-3.5" /> Lens &amp; DORI
            </button>
          </div>

          <Button
            onClick={handleResetCalculator}
            variant="outline"
            className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Reset
          </Button>
          <Button
            onClick={handleGenerateFullReport}
            className="h-9 px-4 rounded-xl text-xs font-semibold gap-1.5 bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs"
          >
            <FileText className="h-3.5 w-3.5" /> Technical Report
          </Button>
        </div>
      </div>

      {/* Fleet Summary Strip (All NVRs Combined) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Card className="rounded-2xl border-border/70 bg-card shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Video className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Total Channels
              </p>
              <p className="text-xl font-black text-foreground leading-tight">
                {fleetTotals.cameras}
                <span className="text-xs font-normal text-muted-foreground ml-1">
                  ({nvrs.length} NVR{nvrs.length > 1 ? 's' : ''})
                </span>
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70 bg-card shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Activity className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Total Throughput
              </p>
              <p className="text-xl font-black text-foreground leading-tight">
                {fleetTotals.mbps.toFixed(1)}
                <span className="text-xs font-normal text-muted-foreground ml-1">Mbps</span>
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70 bg-card shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <HardDrive className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Recommended HDD
              </p>
              <p className="text-xl font-black text-foreground leading-tight">
                {fleetTotals.rawTB} TB
                <span className="text-xs font-normal text-muted-foreground ml-1">
                  ({fleetTotals.disks}×{diskSizeTB}T)
                </span>
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70 bg-card shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Zap className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Power &amp; UPS
              </p>
              <p className="text-xl font-black text-foreground leading-tight">
                {fleetTotals.watts}W
                <span className="text-xs font-normal text-muted-foreground ml-1">
                  ({fleetTotals.upsVa}VA)
                </span>
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70 bg-card shadow-xs col-span-2 sm:col-span-1">
          <CardContent className="p-4 flex items-center gap-3">
            <div
              className={cn(
                'p-2.5 rounded-xl',
                fleetTotals.hasFail
                  ? 'bg-red-500/10 text-red-600'
                  : fleetTotals.hasWarn
                  ? 'bg-amber-500/10 text-amber-600'
                  : 'bg-emerald-500/10 text-emerald-600'
              )}
            >
              {fleetTotals.hasFail ? (
                <ShieldAlert className="h-4 w-4" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Standard Check
              </p>
              <p className="text-sm font-black text-foreground truncate">
                {COMPLIANCE_PRESETS[compliancePreset].shortLabel}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {fleetTotals.hasFail
                  ? 'Action needed'
                  : fleetTotals.hasWarn
                  ? 'Review warnings'
                  : 'Compliant'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {workspaceMode === 'disk' ? (
        /* ================= VISUAL DISK & RAID ARCHITECT ================= */
        (() => {
          const activeNvr = nvrs.find((n) => n.id === currentActiveTab) || nvrs[0];
          const activeMetrics = activeNvr ? metricsByNvrId[activeNvr.id] : null;
          if (!activeNvr || !activeMetrics) return null;

          const bayLayout = buildDiskBayLayout({
            diskCount: activeMetrics.recommendedDiskCount,
            diskSizeTB,
            raid: raidLevel,
            hotSpare,
          });
          const comparisonRows = buildDiskComparisonMatrix({
            requiredUsableTB: activeMetrics.requiredUsableTB,
            gigaBytesPerDay: activeMetrics.gigaBytesPerDay,
            raid: raidLevel,
            hotSpare,
          });
          const activeRow = comparisonRows.find((r) => r.diskSizeTB === diskSizeTB);
          const totalAlloc = Math.max(0.01, bayLayout.totalRawTB);
          const usablePct = (bayLayout.usableTB / totalAlloc) * 100;
          const raidPct = (bayLayout.raidOverheadTB / totalAlloc) * 100;
          const sparePct = ((bayLayout.spareDisks * diskSizeTB) / totalAlloc) * 100;
          const fsPct = Math.max(0, 100 - usablePct - raidPct - sparePct);

          return (
            <div className="space-y-5">
              {/* Top Controls Bar for Disk Architect */}
              <Card className="rounded-2xl border-border/80 shadow-xs">
                <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Unit:
                    </span>
                    {nvrs.map((n) => (
                      <Button
                        key={n.id}
                        type="button"
                        size="sm"
                        variant={n.id === activeNvr.id ? 'default' : 'outline'}
                        onClick={() => setActiveNvrId(n.id)}
                        className={cn(
                          'h-8 rounded-lg text-xs font-semibold',
                          n.id === activeNvr.id && 'bg-[#52ab76] hover:bg-[#439663] text-white'
                        )}
                      >
                        {n.name}
                      </Button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <Select
                      value={raidLevel}
                      onValueChange={(v) => setRaidLevel(v as RaidLevel)}
                    >
                      <SelectTrigger className="h-9 w-[185px] rounded-xl text-xs font-semibold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {RAID_OPTIONS.map((r) => (
                          <SelectItem key={r.value} value={r.value}>
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select
                      value={String(diskSizeTB)}
                      onValueChange={(v) => setDiskSizeTB(Number(v))}
                    >
                      <SelectTrigger className="h-9 w-[160px] rounded-xl text-xs font-semibold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {HDD_SIZE_OPTIONS.map((tb) => (
                          <SelectItem key={tb} value={String(tb)}>
                            {tb} TB HDD
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Button
                      type="button"
                      size="sm"
                      variant={hotSpare ? 'default' : 'outline'}
                      onClick={() => setHotSpare((v) => !v)}
                      className={cn(
                        'h-9 rounded-xl text-xs font-semibold gap-1.5',
                        hotSpare && 'bg-cyan-600 hover:bg-cyan-700 text-white'
                      )}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Hot Spare: {hotSpare ? 'ON (+1)' : 'OFF'}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Visual Rack Bay Simulator + Capacity Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <Card className="lg:col-span-7 rounded-2xl border-0 shadow-md bg-slate-950 text-white overflow-hidden">
                  <CardHeader className="border-b border-white/10 py-4 px-5 bg-slate-900/70">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                          PHYSICAL DRIVE BAY SIMULATOR
                        </p>
                        <CardTitle className="text-lg font-black text-white mt-0.5">
                          {bayLayout.chassisBays}-Bay Surveillance Chassis ({activeNvr.name})
                        </CardTitle>
                      </div>
                      <Badge className="bg-emerald-500/20 text-emerald-300 border-0 text-xs font-mono">
                        {bayLayout.dataDisks + bayLayout.parityDisks + bayLayout.spareDisks} / {bayLayout.chassisBays} Bays Populated
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="p-5 space-y-5">
                    {/* Rack Bay Grid */}
                    <div
                      className={cn(
                        'grid gap-2.5',
                        bayLayout.chassisBays <= 4
                          ? 'grid-cols-2 sm:grid-cols-4'
                          : bayLayout.chassisBays <= 8
                          ? 'grid-cols-2 sm:grid-cols-4'
                          : 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6'
                      )}
                    >
                      {bayLayout.slots.map((slot) => {
                        const isOccupied = slot.role !== 'empty';
                        const badgeColor =
                          slot.role === 'data'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : slot.role === 'parity' || slot.role === 'mirror'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : slot.role === 'spare'
                            ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                            : 'bg-slate-800/60 text-slate-500 border-slate-700/60 border-dashed';
                        const ledColor =
                          slot.role === 'data'
                            ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                            : slot.role === 'parity' || slot.role === 'mirror'
                            ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                            : slot.role === 'spare'
                            ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
                            : 'bg-slate-600';

                        return (
                          <div
                            key={slot.bayIndex}
                            className={cn(
                              'rounded-xl border p-3 flex flex-col justify-between min-h-[82px] transition-all',
                              badgeColor
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-mono font-bold opacity-80">
                                BAY {String(slot.bayIndex).padStart(2, '0')}
                              </span>
                              <span className={cn('w-2 h-2 rounded-full', ledColor)} />
                            </div>
                            <div className="mt-2">
                              <p className="text-sm font-black">
                                {isOccupied ? `${slot.sizeTB} TB` : 'EMPTY'}
                              </p>
                              <p className="text-[10px] uppercase font-bold tracking-wider opacity-85">
                                {slot.role}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Legend */}
                    <div className="flex flex-wrap gap-4 text-[11px] text-slate-300 pt-1">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                        Data ({bayLayout.dataDisks})
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                        Parity / Mirror ({bayLayout.parityDisks})
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                        Hot Spare ({bayLayout.spareDisks})
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
                        Free Bays ({Math.max(0, bayLayout.chassisBays - bayLayout.dataDisks - bayLayout.parityDisks - bayLayout.spareDisks)})
                      </span>
                    </div>

                    {/* Stacked Capacity Allocation Bar */}
                    <div className="space-y-2 pt-3 border-t border-white/10">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-300">
                          Total Array Allocation ({bayLayout.totalRawTB} TB Raw)
                        </span>
                        <span className="font-mono font-bold text-emerald-300">
                          {bayLayout.usableTB.toFixed(1)} TB Usable ({usablePct.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-800">
                        <div
                          className="bg-emerald-500 h-full"
                          style={{ width: `${usablePct}%` }}
                          title={`Usable: ${bayLayout.usableTB.toFixed(1)} TB`}
                        />
                        {raidPct > 0 && (
                          <div
                            className="bg-amber-500 h-full"
                            style={{ width: `${raidPct}%` }}
                            title={`RAID Overhead: ${bayLayout.raidOverheadTB.toFixed(1)} TB`}
                          />
                        )}
                        {sparePct > 0 && (
                          <div
                            className="bg-cyan-500 h-full"
                            style={{ width: `${sparePct}%` }}
                            title={`Hot Spare: ${bayLayout.spareDisks * diskSizeTB} TB`}
                          />
                        )}
                        <div
                          className="bg-slate-600 h-full"
                          style={{ width: `${fsPct}%` }}
                          title={`Filesystem & TiB Reserve: ${bayLayout.fsReserveTB.toFixed(1)} TB`}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                        <span>Usable: {bayLayout.usableTB.toFixed(1)} TB</span>
                        <span>RAID Parity: {bayLayout.raidOverheadTB.toFixed(1)} TB</span>
                        <span>FS/TiB Reserve: {bayLayout.fsReserveTB.toFixed(1)} TB</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Disk Health, Workload & Fault Tolerance Summary */}
                <Card className="lg:col-span-5 rounded-2xl border-border/80 shadow-xs">
                  <CardHeader className="bg-muted/30 border-b border-border/60 py-3.5 px-5">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      <HardDrive className="h-4 w-4 text-primary" /> Array Reliability &amp; Workload
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-muted/30 border border-border/60">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">
                          Fault Tolerance
                        </p>
                        <p className="text-lg font-black text-foreground">
                          {bayLayout.faultTolerance === 0
                            ? '0 Disks'
                            : `Survives ${bayLayout.faultTolerance} Disk${bayLayout.faultTolerance > 1 ? 's' : ''}`}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {hotSpare ? '+ 1 Auto-Rebuild Spare' : raidLevel}
                        </p>
                      </div>

                      <div className="p-3 rounded-xl bg-muted/30 border border-border/60">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">
                          Write Load / Drive
                        </p>
                        <p className="text-lg font-black text-foreground">
                          {activeRow ? `${activeRow.tbwPerDiskYear.toFixed(0)} TB/yr` : '—'}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {activeRow?.hddTier || 'Standard Surveillance'}
                        </p>
                      </div>

                      <div className="p-3 rounded-xl bg-muted/30 border border-border/60">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">
                          Required Usable
                        </p>
                        <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                          {activeMetrics.requiredUsableTB.toFixed(2)} TB
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          For {activeNvr.storageDays} days @ {activeNvr.recordingHours}h/d
                        </p>
                      </div>

                      <div className="p-3 rounded-xl bg-muted/30 border border-border/60">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">
                          Est. Drive Power
                        </p>
                        <p className="text-lg font-black text-amber-600 dark:text-amber-400">
                          {activeRow ? `${activeRow.powerWatts} W` : '—'}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          ~8W avg per 3.5&quot; HDD
                        </p>
                      </div>
                    </div>

                    <div
                      className={cn(
                        'p-3.5 rounded-xl border text-xs space-y-1',
                        activeRow && activeRow.tbwPerDiskYear > 180
                          ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                          : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                      )}
                    >
                      <p className="font-bold">
                        Recommended Drive Class: {activeRow?.hddTier}
                      </p>
                      <p className="text-[11px] opacity-90">
                        {activeRow && activeRow.tbwPerDiskYear > 180
                          ? 'Annual write workload exceeds 180 TB/yr per drive. Use WD Purple Pro or Seagate SkyHawk AI (550 TB/yr rated).'
                          : 'Annual write workload is within 180 TB/yr per drive. Standard WD Purple or Seagate SkyHawk surveillance HDDs are suitable.'}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Drive Size Comparison Matrix (4TB -> 20TB) */}
              <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
                <CardHeader className="bg-muted/30 border-b border-border/60 py-3.5 px-5">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Surveillance HDD Size Comparison Matrix — Click any row to apply
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/60 bg-muted/20 text-[10px] uppercase tracking-wider text-muted-foreground">
                        <th className="text-left py-2.5 px-4 font-bold">Drive Size</th>
                        <th className="text-left py-2.5 px-3 font-bold">HDD Kit</th>
                        <th className="text-right py-2.5 px-3 font-bold">Raw TB</th>
                        <th className="text-right py-2.5 px-3 font-bold">Usable TB</th>
                        <th className="text-center py-2.5 px-3 font-bold">Chassis</th>
                        <th className="text-center py-2.5 px-3 font-bold">Free Bays</th>
                        <th className="text-right py-2.5 px-3 font-bold">TBW / Drive / Yr</th>
                        <th className="text-left py-2.5 px-4 font-bold">Recommended Tier</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonRows.map((row) => {
                        const selected = row.diskSizeTB === diskSizeTB;
                        return (
                          <tr
                            key={row.diskSizeTB}
                            onClick={() => setDiskSizeTB(row.diskSizeTB)}
                            className={cn(
                              'border-b border-border/40 cursor-pointer transition-colors',
                              selected
                                ? 'bg-emerald-500/10 font-semibold'
                                : 'hover:bg-muted/30'
                            )}
                          >
                            <td className="py-2.5 px-4 font-bold flex items-center gap-2">
                              <span>{row.diskSizeTB} TB</span>
                              {row.isOptimal && (
                                <Badge className="bg-[#52ab76] text-white border-0 text-[9px] px-1.5 py-0">
                                  Best Fit
                                </Badge>
                              )}
                              {selected && (
                                <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-emerald-500 text-emerald-700 dark:text-emerald-300">
                                  Active
                                </Badge>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              {row.diskCount} × {row.diskSizeTB} TB
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">{row.totalRawTB} TB</td>
                            <td className="py-2.5 px-3 text-right font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                              {row.usableTB.toFixed(1)} TB
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono">{row.chassisBays}-Bay</td>
                            <td className="py-2.5 px-3 text-center font-mono text-muted-foreground">
                              +{row.freeBays}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">
                              {row.tbwPerDiskYear.toFixed(0)} TB/yr
                            </td>
                            <td className="py-2.5 px-4">
                              <span
                                className={cn(
                                  'text-[11px] font-semibold',
                                  row.tbwPerDiskYear > 180
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-muted-foreground'
                                )}
                              >
                                {row.hddTier}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </div>
          );
        })()
      ) : workspaceMode === 'dori' ? (
        /* ================= LENS & DORI ESTIMATOR ================= */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7 rounded-2xl border-border/80 shadow-sm">
            <CardHeader className="bg-muted/30 border-b border-border/60 py-4 px-6">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Eye className="h-4 w-4 text-primary" /> Lens Field-of-View &amp; DORI Parameters (IEC 62676-4)
              </CardTitle>
              <CardDescription className="text-xs">
                Verify whether your chosen camera resolution and focal length meet Identification (250 PPM) or Recognition (125 PPM) at the target distance.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Camera Resolution</Label>
                  <Select value={doriResolution} onValueChange={setDoriResolution}>
                    <SelectTrigger className="h-10 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {RESOLUTION_OPTIONS.map((r) => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label} ({r.value})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Image Sensor Size</Label>
                  <Select
                    value={String(doriSensorWidth)}
                    onValueChange={(v) => setDoriSensorWidth(Number(v))}
                  >
                    <SelectTrigger className="h-10 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {SENSOR_OPTIONS.map((s) => (
                        <SelectItem key={s.widthMm} value={String(s.widthMm)}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Focal Length (mm)</Label>
                  <span className="text-xs font-mono font-bold text-primary">{doriFocalMm} mm</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FOCAL_PRESETS.map((mm) => (
                    <Button
                      key={mm}
                      type="button"
                      size="sm"
                      variant={doriFocalMm === mm ? 'default' : 'outline'}
                      onClick={() => setDoriFocalMm(mm)}
                      className={cn(
                        'h-8 rounded-lg text-xs font-semibold',
                        doriFocalMm === mm && 'bg-[#52ab76] hover:bg-[#439663] text-white'
                      )}
                    >
                      {mm} mm
                    </Button>
                  ))}
                  <Input
                    type="number"
                    step="0.1"
                    min="1.5"
                    max="100"
                    value={doriFocalMm}
                    onChange={(e) => setDoriFocalMm(Number(e.target.value) || 2.8)}
                    className="h-8 w-20 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Target Distance from Camera (meters)</Label>
                  <span className="text-xs font-mono font-bold text-primary">{doriDistanceM} m</span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={2}
                    max={80}
                    step={1}
                    value={Math.min(80, doriDistanceM)}
                    onChange={(e) => setDoriDistanceM(Number(e.target.value))}
                    className="w-full accent-[#52ab76]"
                  />
                  <Input
                    type="number"
                    min={1}
                    max={250}
                    value={doriDistanceM}
                    onChange={(e) => setDoriDistanceM(Number(e.target.value) || 1)}
                    className="h-9 w-24 rounded-xl text-xs"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5 rounded-2xl border-border/80 shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-900 text-white py-4 px-5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                IEC 62676-4 DORI RESULT
              </p>
              <CardTitle className="text-2xl font-black mt-0.5">{doriResult.doriLevel}</CardTitle>
              <CardDescription className="text-slate-300 text-xs">
                {Math.round(doriResult.pixelsPerMeter)} Pixels / Meter at {doriDistanceM} m distance
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-muted/40 border border-border/60">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Horizontal FoV</p>
                  <p className="text-lg font-black text-foreground">{doriResult.hFovDeg.toFixed(1)}°</p>
                </div>
                <div className="p-3 rounded-xl bg-muted/40 border border-border/60">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Scene Width</p>
                  <p className="text-lg font-black text-foreground">
                    {doriResult.sceneWidthMeters.toFixed(1)} m
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <p className="font-bold text-muted-foreground uppercase text-[10px] tracking-wider">
                  DORI Threshold Reference
                </p>
                {[
                  { name: 'Identification (ADMCC/SIRA)', min: 250, color: 'bg-emerald-500' },
                  { name: 'Recognition', min: 125, color: 'bg-teal-500' },
                  { name: 'Observation', min: 62, color: 'bg-blue-500' },
                  { name: 'Detection', min: 25, color: 'bg-amber-500' },
                ].map((tier) => {
                  const met = doriResult.pixelsPerMeter >= tier.min;
                  return (
                    <div
                      key={tier.name}
                      className="flex items-center justify-between p-2 rounded-lg bg-muted/30"
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <span className={cn('w-2.5 h-2.5 rounded-full', tier.color)} />
                        {tier.name}
                      </span>
                      <span
                        className={cn(
                          'font-mono font-bold text-[11px]',
                          met ? 'text-emerald-600' : 'text-muted-foreground'
                        )}
                      >
                        ≥ {tier.min} PPM {met ? '✓' : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        /* ================= STORAGE, RAID & NETWORK ENGINEERING ================= */
        <>
          {/* Compliance Presets & Site Import Bar */}
          <Card className="rounded-2xl border-border/80 shadow-xs bg-card">
            <CardContent className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
                  Compliance Preset:
                </span>
                {(Object.keys(COMPLIANCE_PRESETS) as CompliancePreset[]).map((key) => {
                  const p = COMPLIANCE_PRESETS[key];
                  const active = compliancePreset === key;
                  return (
                    <Button
                      key={key}
                      type="button"
                      size="sm"
                      variant={active ? 'default' : 'outline'}
                      onClick={() => applyCompliancePreset(key)}
                      className={cn(
                        'h-8 rounded-lg text-xs font-semibold',
                        active && 'bg-[#52ab76] hover:bg-[#439663] text-white'
                      )}
                    >
                      {p.shortLabel}
                    </Button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <Popover open={openSitePopover} onOpenChange={setOpenSitePopover}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className="w-[210px] sm:w-[240px] justify-between h-9 text-xs rounded-xl font-normal"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate">
                          {selectedSiteId
                            ? siteDetails?.find((s) => s.id === selectedSiteId)?.name
                            : 'Import site inventory...'}
                        </span>
                      </div>
                      <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-[260px] p-0 rounded-xl"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                  >
                    <Command>
                      <CommandInput placeholder="Search sites..." className="text-xs" />
                      <CommandList>
                        <CommandEmpty className="text-xs p-2 text-muted-foreground">
                          No site found.
                        </CommandEmpty>
                        <CommandGroup>
                          {siteDetails?.map((site) => (
                            <CommandItem
                              key={site.id}
                              onSelect={() => {
                                setSelectedSiteId(site.id === selectedSiteId ? '' : site.id);
                                setOpenSitePopover(false);
                              }}
                              className="text-xs rounded-lg"
                            >
                              <Check
                                className={cn(
                                  'mr-2 h-3.5 w-3.5 text-primary',
                                  selectedSiteId === site.id ? 'opacity-100' : 'opacity-0'
                                )}
                              />
                              {site.name}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleImportFromSite}
                  disabled={!selectedSiteId}
                  className="h-9 rounded-xl text-xs font-semibold gap-1.5 shrink-0"
                >
                  <PlusCircle className="h-3.5 w-3.5 text-primary" /> Import
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* NVR Tabs + 2-Column Engineering Workspace */}
          <Tabs value={currentActiveTab} onValueChange={setActiveNvrId}>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <TabsList className="bg-muted/70 p-1 rounded-xl h-10 flex-wrap">
                {nvrs.map((nvr) => {
                  const m = metricsByNvrId[nvr.id];
                  return (
                    <TabsTrigger
                      key={nvr.id}
                      value={nvr.id}
                      className="relative px-4 h-8 rounded-lg font-semibold text-xs data-[state=active]:bg-background data-[state=active]:shadow-xs"
                    >
                      <span>{nvr.name}</span>
                      <span className="ml-1.5 text-[10px] text-muted-foreground font-mono">
                        ({m?.totalCameras || 0}ch)
                      </span>
                      {nvrs.length > 1 && (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            removeNvr(nvr.id);
                          }}
                          className="ml-1.5 p-0.5 rounded-full text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 inline-flex"
                          title="Remove NVR"
                        >
                          <X className="h-3 w-3" />
                        </span>
                      )}
                    </TabsTrigger>
                  );
                })}
              </TabsList>

              <Button
                variant="outline"
                size="sm"
                onClick={addNvr}
                className="h-9 rounded-xl px-3 text-xs font-semibold gap-1.5 border-dashed"
              >
                <Plus className="h-3.5 w-3.5" /> Add NVR Unit
              </Button>
            </div>

            {nvrs.map((nvr) => {
              const m = metricsByNvrId[nvr.id];
              if (!m) return null;

              return (
                <TabsContent key={nvr.id} value={nvr.id} className="mt-4">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* LEFT COLUMN: Configuration (8 cols) */}
                    <div className="lg:col-span-8 space-y-5">
                      {/* NVR Header & Rename */}
                      <Card className="rounded-2xl border-border/80 shadow-xs">
                        <CardHeader className="bg-muted/25 border-b border-border/60 py-3.5 px-5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 flex-1">
                              <Server className="h-4 w-4 text-primary shrink-0" />
                              <Input
                                value={nvr.name}
                                onChange={(e) => updateNvrState(nvr.id, { name: e.target.value })}
                                className="h-8 max-w-[240px] rounded-lg text-xs font-bold bg-background"
                                placeholder="NVR Name"
                              />
                              <Badge variant="secondary" className="text-[10px] font-mono">
                                Rec: {m.recommendedNvrChannels}-Ch / {m.recommendedBays}-Bay
                              </Badge>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => duplicateNvr(nvr.id)}
                              className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
                            >
                              <Copy className="h-3.5 w-3.5" /> Duplicate NVR
                            </Button>
                          </div>
                        </CardHeader>

                        {/* Camera Specification Groups */}
                        <CardContent className="p-5 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                              <Layers className="h-3.5 w-3.5 text-primary" /> Camera Channel Groups
                            </span>
                            <span className="text-[11px] text-muted-foreground font-mono">
                              {m.totalCameras} cams · {m.totalMbps.toFixed(1)} Mbps ·{' '}
                              {m.gigaBytesPerDay.toFixed(1)} GB/day
                            </span>
                          </div>

                          {nvr.cameraConfigs.map((config, idx) => {
                            const effKbps = getEffectiveBitrate(config);
                            const groupGbDay =
                              ((Number(config.cameras) || 0) *
                                effKbps *
                                3600 *
                                (Number(nvr.recordingHours) || 24)) /
                              (8 * 1024 * 1024);

                            return (
                              <div
                                key={config.id}
                                className="rounded-xl border border-border/70 bg-muted/15 p-3.5 space-y-3"
                              >
                                <div className="flex items-center justify-between pb-2 border-b border-border/50">
                                  <div className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-[#52ab76]" />
                                    <span className="text-xs font-bold">Group {idx + 1}</span>
                                    <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-md font-semibold">
                                      {Math.round(effKbps)} kbps/cam · {groupGbDay.toFixed(1)} GB/day
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => duplicateCameraConfigRow(nvr.id, config.id)}
                                      className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-lg"
                                      title="Duplicate group"
                                    >
                                      <Copy className="h-3.5 w-3.5" />
                                    </Button>
                                    {nvr.cameraConfigs.length > 1 && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => removeCameraConfigRow(nvr.id, config.id)}
                                        className="h-7 w-7 text-muted-foreground hover:text-destructive rounded-lg"
                                        title="Remove group"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2.5 items-end">
                                  <div className="grid gap-1 col-span-2 sm:col-span-1">
                                    <Label className="text-[11px] font-semibold">Purpose</Label>
                                    <Select
                                      value={config.cameraType}
                                      onValueChange={(v) =>
                                        handleConfigChange(nvr.id, config.id, 'cameraType', v)
                                      }
                                    >
                                      <SelectTrigger className="h-9 rounded-lg text-xs">
                                        <SelectValue placeholder="Purpose" />
                                      </SelectTrigger>
                                      <SelectContent className="rounded-xl">
                                        {CAMERA_PURPOSE_OPTIONS.map((o) => (
                                          <SelectItem key={o} value={o}>
                                            {o}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  <div className="grid gap-1">
                                    <Label className="text-[11px] font-semibold">Qty</Label>
                                    <Input
                                      type="number"
                                      min="1"
                                      value={config.cameras}
                                      onChange={(e) =>
                                        handleConfigChange(nvr.id, config.id, 'cameras', e.target.value)
                                      }
                                      className="h-9 rounded-lg text-xs"
                                    />
                                  </div>

                                  <div className="grid gap-1">
                                    <Label className="text-[11px] font-semibold">Resolution</Label>
                                    <Select
                                      value={config.resolution}
                                      onValueChange={(v) =>
                                        handleConfigChange(nvr.id, config.id, 'resolution', v)
                                      }
                                    >
                                      <SelectTrigger className="h-9 rounded-lg text-xs">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent className="rounded-xl">
                                        {RESOLUTION_OPTIONS.map((o) => (
                                          <SelectItem key={o.value} value={o.value}>
                                            {o.label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  <div className="grid gap-1">
                                    <Label className="text-[11px] font-semibold">Codec</Label>
                                    <Select
                                      value={config.compression}
                                      onValueChange={(v) =>
                                        handleConfigChange(nvr.id, config.id, 'compression', v)
                                      }
                                    >
                                      <SelectTrigger className="h-9 rounded-lg text-xs">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent className="rounded-xl">
                                        {CODEC_OPTIONS.map((c) => (
                                          <SelectItem key={c} value={c}>
                                            {c}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  <div className="grid gap-1">
                                    <Label className="text-[11px] font-semibold">FPS</Label>
                                    <Input
                                      type="number"
                                      min="1"
                                      max="60"
                                      value={config.frameRate}
                                      onChange={(e) =>
                                        handleConfigChange(nvr.id, config.id, 'frameRate', e.target.value)
                                      }
                                      className="h-9 rounded-lg text-xs"
                                    />
                                  </div>

                                  <div className="grid gap-1">
                                    <div className="flex items-center justify-between">
                                      <Label className="text-[11px] font-semibold">Bitrate</Label>
                                      <button
                                        type="button"
                                        onClick={() => resetGroupBitrate(nvr.id, config.id)}
                                        className="text-[10px] text-primary hover:underline font-semibold"
                                        title="Reset to calibrated bitrate"
                                      >
                                        Auto
                                      </button>
                                    </div>
                                    <Input
                                      type="number"
                                      min="128"
                                      step="128"
                                      value={config.bitrate}
                                      onChange={(e) =>
                                        handleConfigChange(nvr.id, config.id, 'bitrate', e.target.value)
                                      }
                                      className="h-9 rounded-lg text-xs"
                                    />
                                  </div>

                                  <div className="grid gap-1">
                                    <Label className="text-[11px] font-semibold">Motion</Label>
                                    <Select
                                      value={config.sceneComplexity}
                                      onValueChange={(v) =>
                                        handleConfigChange(nvr.id, config.id, 'sceneComplexity', v)
                                      }
                                    >
                                      <SelectTrigger className="h-9 rounded-lg text-xs">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent className="rounded-xl">
                                        {COMPLEXITY_OPTIONS.map((o) => (
                                          <SelectItem key={o} value={o}>
                                            {o}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => addCameraConfigRow(nvr.id)}
                            className="w-full h-9 rounded-xl border-dashed border-primary/40 hover:bg-primary/5 text-xs font-semibold gap-2"
                          >
                            <PlusCircle className="h-4 w-4 text-primary" /> Add Camera Specification Group
                          </Button>
                        </CardContent>
                      </Card>

                      {/* Storage, RAID & Power Parameters */}
                      <Card className="rounded-2xl border-border/80 shadow-xs">
                        <CardHeader className="bg-muted/25 border-b border-border/60 py-3.5 px-5">
                          <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                            <Cpu className="h-4 w-4 text-primary" /> Retention, RAID &amp; Hardware Parameters
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="p-5 space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold">Target Retention (Days)</Label>
                              <Input
                                type="number"
                                min="1"
                                value={nvr.storageDays}
                                onChange={(e) => {
                                  setCompliancePreset('CUSTOM');
                                  updateNvrState(nvr.id, { storageDays: e.target.value });
                                }}
                                className="h-9 rounded-xl text-xs"
                              />
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {[31, 60, 90, 180, 365].map((d) => (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={() => updateNvrState(nvr.id, { storageDays: d })}
                                    className={cn(
                                      'px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors',
                                      Number(nvr.storageDays) === d
                                        ? 'bg-[#52ab76] text-white border-[#52ab76]'
                                        : 'bg-muted/40 text-muted-foreground border-border hover:text-foreground'
                                    )}
                                  >
                                    {d}d
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold">Recording Hours / Day</Label>
                              <Input
                                type="number"
                                min="1"
                                max="24"
                                value={nvr.recordingHours}
                                onChange={(e) =>
                                  updateNvrState(nvr.id, { recordingHours: e.target.value })
                                }
                                className="h-9 rounded-xl text-xs"
                              />
                              <div className="flex gap-1 pt-0.5">
                                {[8, 12, 16, 24].map((h) => (
                                  <button
                                    key={h}
                                    type="button"
                                    onClick={() => updateNvrState(nvr.id, { recordingHours: h })}
                                    className={cn(
                                      'px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors',
                                      Number(nvr.recordingHours) === h
                                        ? 'bg-[#52ab76] text-white border-[#52ab76]'
                                        : 'bg-muted/40 text-muted-foreground border-border hover:text-foreground'
                                    )}
                                  >
                                    {h}h
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold">
                                Installed Raw TB (Reverse Check)
                              </Label>
                              <Input
                                type="number"
                                step="1"
                                min="0"
                                value={nvr.availableStorage}
                                onChange={(e) =>
                                  updateNvrState(nvr.id, { availableStorage: e.target.value })
                                }
                                className="h-9 rounded-xl text-xs"
                                placeholder="e.g. 16"
                              />
                              <p className="text-[10px] text-muted-foreground">
                                Achieves{' '}
                                <span className="font-bold text-foreground">
                                  {m.calculatedRetentionDays.toFixed(1)} days
                                </span>{' '}
                                @ {raidLevel}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-border/50">
                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold">RAID Redundancy</Label>
                              <Select
                                value={raidLevel}
                                onValueChange={(v) => setRaidLevel(v as RaidLevel)}
                              >
                                <SelectTrigger className="h-9 rounded-xl text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl">
                                  {RAID_OPTIONS.map((r) => (
                                    <SelectItem key={r.value} value={r.value}>
                                      {r.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold">Surveillance HDD Size</Label>
                              <Select
                                value={String(diskSizeTB)}
                                onValueChange={(v) => setDiskSizeTB(Number(v))}
                              >
                                <SelectTrigger className="h-9 rounded-xl text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl">
                                  {HDD_SIZE_OPTIONS.map((tb) => (
                                    <SelectItem key={tb} value={String(tb)}>
                                      {tb} TB Surveillance HDD
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-semibold">Avg. Camera PoE (Watts)</Label>
                              <Input
                                type="number"
                                min="3"
                                max="60"
                                value={avgCameraWatts}
                                onChange={(e) => setAvgCameraWatts(Number(e.target.value) || 9)}
                                className="h-9 rounded-xl text-xs"
                              />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* RIGHT COLUMN: Live Engineering Outputs (4 cols) */}
                    <div className="lg:col-span-4 space-y-4">
                      {/* Primary Live Storage & HDD Kit Result */}
                      <Card className="rounded-2xl border-0 shadow-md overflow-hidden bg-slate-900 text-white">
                        <CardContent className="p-5 space-y-4">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                              LIVE STORAGE RECOMMENDATION
                            </span>
                            <Badge className="bg-emerald-500/20 text-emerald-300 border-0 text-[10px]">
                              {raidLevel === 'NONE' ? 'No RAID' : raidLevel}
                            </Badge>
                          </div>

                          <div>
                            <p className="text-3xl font-headline font-black tracking-tight">
                              {m.recommendedDiskCount} × {diskSizeTB} TB
                            </p>
                            <p className="text-xs text-slate-300 mt-0.5">
                              {m.recommendedTotalRawTB} TB Raw →{' '}
                              <span className="text-emerald-300 font-bold">
                                {m.recommendedUsableTB.toFixed(1)} TB Usable
                              </span>{' '}
                              (Needs {m.requiredUsableTB.toFixed(2)} TB for {nvr.storageDays}d)
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
                            <div className="rounded-xl bg-white/5 p-2.5">
                              <p className="text-[10px] uppercase text-slate-400 font-semibold">
                                Daily Footprint
                              </p>
                              <p className="text-sm font-bold text-white">
                                {m.gigaBytesPerDay.toFixed(1)} GB/day
                              </p>
                            </div>
                            <div className="rounded-xl bg-white/5 p-2.5">
                              <p className="text-[10px] uppercase text-slate-400 font-semibold">
                                Installed ({nvr.availableStorage}TB)
                              </p>
                              <p className="text-sm font-bold text-emerald-300">
                                {m.calculatedRetentionDays.toFixed(1)} Days
                              </p>
                            </div>
                          </div>

                          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/20 px-3 py-2 text-xs text-emerald-200 flex items-center justify-between">
                            <span>Suggested NVR Chassis</span>
                            <span className="font-bold">
                              {m.recommendedNvrChannels}-Ch / {m.recommendedBays}-Bay
                            </span>
                          </div>
                        </CardContent>
                      </Card>

                      {/* Compliance & Risk Diagnostics */}
                      <Card className="rounded-2xl border-border/80 shadow-xs">
                        <CardHeader className="py-3 px-4 border-b border-border/60 bg-muted/20">
                          <CardTitle className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Engineering Diagnostics
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 space-y-2">
                          {m.diagnostics.map((d, idx) => (
                            <div
                              key={idx}
                              className={cn(
                                'p-2.5 rounded-xl text-xs flex items-start gap-2 border',
                                d.level === 'pass' &&
                                  'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/70 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200',
                                d.level === 'warn' &&
                                  'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/70 dark:border-amber-900 text-amber-800 dark:text-amber-200',
                                d.level === 'fail' &&
                                  'bg-red-50/70 dark:bg-red-950/30 border-red-200/70 dark:border-red-900 text-red-800 dark:text-red-200'
                              )}
                            >
                              {d.level === 'pass' ? (
                                <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                              )}
                              <span>{d.message}</span>
                            </div>
                          ))}
                        </CardContent>
                      </Card>

                      {/* Network, PoE & UPS Sizing */}
                      <Card className="rounded-2xl border-border/80 shadow-xs">
                        <CardHeader className="py-3 px-4 border-b border-border/60 bg-muted/20">
                          <CardTitle className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <Network className="h-3.5 w-3.5 text-blue-600" /> Network, PoE &amp; UPS Sizing
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 space-y-2.5 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">PoE Switch</span>
                            <span className="font-semibold text-right">{m.recommendedSwitchLabel}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">NVR Uplink</span>
                            <span className="font-semibold text-right">{m.recommendedUplink}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">PoE Budget (+25%)</span>
                            <span className="font-semibold font-mono">
                              {m.poeWatts}W (Rec {m.poeWattsWithHeadroom}W)
                            </span>
                          </div>
                          <div className="flex justify-between gap-2 pt-2 border-t border-border/50">
                            <span className="text-muted-foreground">Total Load / Online UPS</span>
                            <span className="font-bold text-amber-600 dark:text-amber-400 font-mono">
                              {m.systemWattsTotal}W → {m.recommendedUpsVa} VA UPS
                            </span>
                          </div>
                        </CardContent>
                      </Card>

                      {/* Storage Breakdown by Group */}
                      <Card className="rounded-2xl border-border/80 shadow-xs">
                        <CardHeader className="py-3 px-4 border-b border-border/60 bg-muted/20">
                          <CardTitle className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <Calculator className="h-3.5 w-3.5 text-indigo-600" /> Storage Share by Group
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 space-y-2.5">
                          {m.groupBreakdown.map((g, idx) => (
                            <div key={g.id} className="space-y-1">
                              <div className="flex justify-between text-[11px]">
                                <span className="font-semibold truncate">
                                  G{idx + 1}: {g.label} ({g.cameras})
                                </span>
                                <span className="font-mono text-muted-foreground">
                                  {g.gbPerDay.toFixed(1)} GB/d ({g.sharePercent.toFixed(0)}%)
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#52ab76]"
                                  style={{ width: `${Math.min(100, g.sharePercent)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    </div>
                  </div>
                </TabsContent>
              );
            })}
          </Tabs>
        </>
      )}
    </div>
  );
}
