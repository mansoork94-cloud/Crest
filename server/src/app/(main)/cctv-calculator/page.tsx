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
  Calendar, 
  HardDrive, 
  Check, 
  ChevronsUpDown, 
  Search,
  ArrowLeft,
  Building2,
  Video,
  Layers,
  Activity,
  Plus
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { SiteDetail, Camera, NVR, CameraConfig, NvrConfig, SceneComplexity } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';

import { getRecommendedBitrate, getEffectiveBitrate } from '@/lib/cctv-utils';

const createDefaultCameraConfig = (): CameraConfig => ({
  id: `cam-${Date.now()}-${Math.random()}`,
  cameraType: 'Identification',
  cameras: 24,
  videoStandard: 'PAL',
  compression: 'H.265',
  bitrate: 2048,
  frameRate: 24,
  resolution: '1920x1080',
  sceneComplexity: 'Medium',
});

const createBlankCameraConfig = (): CameraConfig => ({
  id: `cam-${Date.now()}-${Math.random()}`,
  cameraType: '',
  cameras: '',
  videoStandard: '',
  compression: 'H.265',
  bitrate: 2048,
  frameRate: 24,
  resolution: '1920x1080',
  sceneComplexity: 'Medium',
});

const createDefaultNvr = (index: number): NvrConfig => ({
  id: `nvr-${Date.now()}-${index}`,
  name: `NVR ${index}`,
  cameraConfigs: [createDefaultCameraConfig()],
  storageDays: 7,
  totalStorageTB: 0,
  usableStorageTB: 0,
  availableStorage: 4,
  calculatedDays: 0,
  recordingHours: 24,
});

const LOCAL_STORAGE_KEY = 'cctvCalculatorState';

export default function CctvCalculatorPage() {
  const [isMounted, setIsMounted] = useState(false);
  const [nvrs, setNvrs] = useState<NvrConfig[]>([createDefaultNvr(1)]);
  const [activeNvrId, setActiveNvrId] = useState<string>('');
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [openSitePopover, setOpenSitePopover] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    try {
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
      console.error('Error reading from localStorage', error);
    }
    const initial = [createDefaultNvr(1)];
    setNvrs(initial);
    setActiveNvrId(initial[0].id);
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nvrs));
    } catch (error) {
      console.error('Error writing to localStorage', error);
    }
  }, [nvrs, isMounted]);

  const siteDetailsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
  const { data: siteDetails, isLoading: isSiteDetailsLoading } = useCollection<SiteDetail>(siteDetailsCollection);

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
    if (resString.includes('1920x1080')) return '1920x1080';
    if (resString.includes('1280x720')) return '1280x720';
    const match = resString.match(/(\d{3,4}x\d{3,4})/);
    return match ? match[0] : undefined;
  };

  const resolutionOptions = [
    { value: '1280x720', label: '720p HD' },
    { value: '1920x1080', label: '1080p Full HD' },
    { value: '2560x1440', label: '2K / 4MP' },
    { value: '3840x2160', label: '4K / 8MP' },
  ];

  const cameraTypeOptions = ["Identification", "Recognition", "Detection", "Vehicle view", "Client purpose"];
  const complexityOptions: SceneComplexity[] = ["Low", "Medium", "High"];

  const updateNvrState = (nvrId: string, updates: Partial<NvrConfig>) => {
    setNvrs(prevNvrs => prevNvrs.map(nvr => 
      nvr.id === nvrId ? { ...nvr, ...updates } : nvr
    ));
  };

  const handleConfigChange = (nvrId: string, camId: string, field: keyof CameraConfig, value: any) => {
    const nvr = nvrs.find(n => n.id === nvrId);
    if (!nvr) return;

    const newCameraConfigs = nvr.cameraConfigs.map(config => {
      if (config.id !== camId) return config;
      const updated = { ...config, [field]: value };

      // When resolution, compression, or fps changes, if bitrate was empty or matching previous recommended, update recommended bitrate
      if ((field === 'resolution' || field === 'compression' || field === 'frameRate') && 
          (!config.bitrate || Number(config.bitrate) === getRecommendedBitrate(config.resolution, Number(config.frameRate), config.compression))) {
        updated.bitrate = getRecommendedBitrate(updated.resolution, Number(updated.frameRate), updated.compression);
      }

      return updated;
    });

    updateNvrState(nvrId, { cameraConfigs: newCameraConfigs });
  };

  const addCameraConfigRow = (nvrId: string) => {
    const nvr = nvrs.find(n => n.id === nvrId);
    if (!nvr) return;
    const newCameraConfig = createDefaultCameraConfig();
    updateNvrState(nvrId, { cameraConfigs: [...nvr.cameraConfigs, newCameraConfig] });
  };

  const removeCameraConfigRow = (nvrId: string, camId: string) => {
    const nvr = nvrs.find(n => n.id === nvrId);
    if (!nvr || nvr.cameraConfigs.length <= 1) return;
    const newCameraConfigs = nvr.cameraConfigs.filter(config => config.id !== camId);
    updateNvrState(nvrId, { cameraConfigs: newCameraConfigs });
  };

  const addNvr = () => {
    const newNvr = createDefaultNvr(nvrs.length + 1);
    setNvrs(prev => [...prev, newNvr]);
    setActiveNvrId(newNvr.id);
  };
  
  const removeNvr = (nvrId: string) => {
    if (nvrs.length <= 1) return;
    const nvrIndex = nvrs.findIndex(n => n.id === nvrId);
    const newNvrs = nvrs.filter(n => n.id !== nvrId);
    setNvrs(newNvrs);
    if (activeNvrId === nvrId) {
      const newActiveIndex = Math.max(0, nvrIndex - 1);
      setActiveNvrId(newNvrs[newActiveIndex].id);
    }
  };
  
  const handleResetCalculator = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
    }
    const initialNvrs = [createDefaultNvr(1)];
    setNvrs(initialNvrs);
    setActiveNvrId(initialNvrs[0].id);
    setSelectedSiteId('');
    toast({
      title: 'Calculator Reset',
      description: 'The calculator has been reset to defaults.',
    });
  };

  /**
   * PROFESSIONAL CCTV STORAGE METRICS
   * 1. Uses actual Stream Bitrate (kbps) for daily data generation
   * 2. Total Binary GigaBytes Per Day = (kbps * 3600 * recordingHours) / (8 * 1024 * 1024)
   * 3. Nominal HDD capacity to usable formatted space factor is 0.90 (accounting for ext4/XFS filesystem & NVR metadata reserve)
   */
  const calculateStorageMetrics = (nvr: NvrConfig) => {
    const totalEffectiveKbps = nvr.cameraConfigs.reduce((acc, config) => {
      const qty = Number(config.cameras) || 0;
      return acc + (qty * getEffectiveBitrate(config));
    }, 0);

    const recordingHours = Number(nvr.recordingHours) || 24;
    // Total Binary GigaBytes Per Day = (kbps * 3600 * recordingHours) / (8 * 1024 * 1024)
    const gigaBytesPerDay = (totalEffectiveKbps * 3600 * recordingHours) / (8 * 1024 * 1024);
    
    return { gigaBytesPerDay, totalEffectiveKbps };
  };

  const calculateStorage = (nvrId: string) => {
    const nvr = nvrs.find(n => n.id === nvrId);
    if (!nvr) return;
    
    const { gigaBytesPerDay } = calculateStorageMetrics(nvr);
    const storageDays = Number(nvr.storageDays) || 7;
    
    const totalBinaryGbNeeded = gigaBytesPerDay * storageDays;
    // Disk Capacity target: 90% usable factor for standard formatted NVR hard drives
    const rawCapacityLabelGb = totalBinaryGbNeeded / 0.90;
    const rawCapacityLabelTb = rawCapacityLabelGb / 1000;

    updateNvrState(nvrId, { totalStorageTB: rawCapacityLabelTb, usableStorageTB: rawCapacityLabelTb, calculatedDays: 0 });
  };

  const calculateDays = (nvrId: string) => {
    const nvr = nvrs.find(n => n.id === nvrId);
    if (!nvr) return;
    
    const { gigaBytesPerDay } = calculateStorageMetrics(nvr);
    const availableRawTB = Number(nvr.availableStorage) || 4;
    const availableLabelGb = availableRawTB * 1000; // HDD Label Standard
    const usableBinaryGb = availableLabelGb * 0.90; // 90% formatted usable capacity

    if (gigaBytesPerDay > 0) {
      const days = usableBinaryGb / gigaBytesPerDay;
      updateNvrState(nvrId, { calculatedDays: days, totalStorageTB: 0, usableStorageTB: 0 });
    }
  };

  const handleImportFromSite = () => {
    if (!siteCameras || siteCameras.length === 0) {
        toast({ variant: 'destructive', title: 'No Data', description: 'Selected site has no camera records.' });
        return;
    }

    const camerasByNvr: Record<string, Camera[]> = siteCameras.reduce((acc, cam) => {
        const key = cam.nvr || 'Unassigned';
        if (!acc[key]) acc[key] = [];
        acc[key].push(cam);
        return acc;
    }, {} as Record<string, Camera[]>);

    const newConfigs: NvrConfig[] = Object.entries(camerasByNvr).map(([nvrName, cams], idx) => {
        const camConfigs: CameraConfig[] = cams.map(c => ({
            id: c.id,
            cameraType: c.level || 'Identification',
            cameras: 1,
            videoStandard: 'PAL',
            compression: c.encoding || 'H.265',
            bitrate: c.bitrate || 2048,
            frameRate: c.frameRate || 24,
            resolution: parseResolution(c.resolution) || '1920x1080',
            sceneComplexity: 'Medium'
        }));

        const nvrData = siteNvrs?.find(n => n.nvrNumber === nvrName);
        let storage = 4;
        if (nvrData?.hdds) {
            storage = nvrData.hdds.reduce((acc, h) => acc + (parseInt(h.size) * h.count), 0);
        }

        return {
            id: `nvr-site-${idx}`,
            name: nvrName,
            cameraConfigs: camConfigs,
            storageDays: 7,
            totalStorageTB: 0,
            usableStorageTB: 0,
            availableStorage: storage,
            calculatedDays: 0,
            recordingHours: 24
        };
    });

    setNvrs(newConfigs);
    setActiveNvrId(newConfigs[0].id);
    toast({ title: 'Data Imported', description: `Loaded configuration for ${newConfigs.length} units.` });
  };

  const handleGenerateFullReport = () => {
    const data = encodeURIComponent(JSON.stringify({ nvrs, siteInfo: siteDetails?.find(s => s.id === selectedSiteId) }));
    router.push(`/cctv-calculator/report?data=${data}`);
  };

  const renderCameraConfigRows = (nvr: NvrConfig) => (
    <div className="space-y-3">
      {nvr.cameraConfigs.map((config, index) => (
        <div key={config.id} className="relative border border-border/70 rounded-xl p-4 bg-muted/20 hover:bg-muted/30 transition-colors shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-border/50">
            <span className="text-xs font-bold text-foreground/90 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary" /> Group {index + 1}
            </span>
            {nvr.cameraConfigs.length > 1 && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => removeCameraConfigRow(nvr.id, config.id)}
                className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                title="Remove camera group"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
            <div className="grid gap-1.5 col-span-2 sm:col-span-2 lg:col-span-1">
              <Label className="text-xs font-semibold text-foreground/90">Purpose</Label>
              <Select value={config.cameraType} onValueChange={(v) => handleConfigChange(nvr.id, config.id, 'cameraType', v)}>
                <SelectTrigger className="h-9 rounded-xl text-xs"><SelectValue placeholder="Select purpose" /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  {cameraTypeOptions.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs font-semibold text-foreground/90">Qty</Label>
              <Input type="number" min="1" value={config.cameras} onChange={(e) => handleConfigChange(nvr.id, config.id, 'cameras', e.target.value)} className="h-9 rounded-xl text-xs" />
            </div>

            <div className="grid gap-1.5 col-span-2 sm:col-span-1">
              <Label className="text-xs font-semibold text-foreground/90">Resolution</Label>
              <Select value={config.resolution} onValueChange={(v) => handleConfigChange(nvr.id, config.id, 'resolution', v)}>
                <SelectTrigger className="h-9 rounded-xl text-xs"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  {resolutionOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs font-semibold text-foreground/90">Codec</Label>
              <Select value={config.compression} onValueChange={(v) => handleConfigChange(nvr.id, config.id, 'compression', v)}>
                <SelectTrigger className="h-9 rounded-xl text-xs"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="H.264">H.264</SelectItem>
                  <SelectItem value="H.265">H.265</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs font-semibold text-foreground/90">FPS</Label>
              <Input type="number" min="1" max="60" value={config.frameRate} onChange={(e) => handleConfigChange(nvr.id, config.id, 'frameRate', e.target.value)} className="h-9 rounded-xl text-xs" />
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs font-semibold text-foreground/90">Bitrate (kbps)</Label>
              <Input type="number" min="128" step="128" value={config.bitrate} onChange={(e) => handleConfigChange(nvr.id, config.id, 'bitrate', e.target.value)} className="h-9 rounded-xl text-xs" />
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs font-semibold text-foreground/90">Motion</Label>
              <Select value={config.sceneComplexity} onValueChange={(v) => handleConfigChange(nvr.id, config.id, 'sceneComplexity', v)}>
                <SelectTrigger className="h-9 rounded-xl text-xs"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  {complexityOptions.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            
            <div className="grid gap-1.5">
              <Label className="text-xs font-semibold text-foreground/90">Stream Bandwidth</Label>
              <div className="h-9 rounded-xl border border-emerald-200/80 bg-emerald-50/80 dark:bg-emerald-950/40 dark:border-emerald-800 flex items-center justify-center font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                {Math.round(getEffectiveBitrate(config))} kbps
              </div>
            </div>
          </div>
        </div>
      ))}
      <Button 
        type="button" 
        variant="outline" 
        onClick={() => addCameraConfigRow(nvr.id)} 
        className="w-full h-10 rounded-xl border-dashed border-primary/40 hover:bg-primary/5 text-xs font-semibold gap-2"
      >
        <PlusCircle className="h-4 w-4 text-primary" /> Add Camera Specification Group
      </Button>
    </div>
  );

  if (!isMounted) {
    return (
      <div className="max-w-6xl mx-auto space-y-6 pb-12 p-4 sm:p-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl sm:text-3xl font-headline font-bold tracking-tight text-foreground">CCTV Storage & Bandwidth Calculator</h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">Calculate recording retention days and storage capacity for camera channels and NVRs.</p>
          </div>
        </div>
        <Card className="border-border/80 shadow-sm rounded-2xl p-6 space-y-6">
          <Skeleton className="h-10 w-72 rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </Card>
      </div>
    );
  }

  const currentActiveTab = activeNvrId || nvrs[0]?.id;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12 p-4 sm:p-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button 
            variant="outline" 
            size="icon" 
            onClick={() => router.back()} 
            className="h-10 w-10 rounded-xl hover:bg-muted transition-colors shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-headline font-bold tracking-tight text-foreground">CCTV Storage & Bandwidth Calculator</h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Calculate retention days, video stream bandwidth, and hard drive storage requirements.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Button 
            onClick={handleResetCalculator} 
            variant="outline" 
            className="h-10 px-4 rounded-xl text-xs font-semibold gap-2 border-border/80 hover:bg-muted"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Reset
          </Button>
          <Button 
            onClick={handleGenerateFullReport} 
            className="h-10 px-4 rounded-xl text-xs font-semibold gap-2 bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-colors"
          >
            <FileText className="h-3.5 w-3.5" /> Technical Report
          </Button>
        </div>
      </div>

      {/* Main Card: Architecture & NVR Channels */}
      <Card className="shadow-sm border-border/80 rounded-2xl overflow-hidden bg-card">
        <CardHeader className="bg-muted/30 border-b border-border/60 py-4 px-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                <Video className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">CCTV Recording Units & Stream Configuration</CardTitle>
                <CardDescription className="text-xs">Configure camera channel specifications, encoding formats, and NVR assignment.</CardDescription>
              </div>
            </div>

            {/* Site Inventory Import Popover */}
            <div className="flex items-center gap-2">
              <Popover open={openSitePopover} onOpenChange={setOpenSitePopover}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-[220px] sm:w-[260px] justify-between h-9 text-xs rounded-xl font-normal">
                    <div className="flex items-center gap-2 truncate">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate">
                        {selectedSiteId ? siteDetails?.find(s => s.id === selectedSiteId)?.name : "Import site inventory..."}
                      </span>
                    </div>
                    <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[280px] p-0 rounded-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
                  <Command>
                    <CommandInput placeholder="Search sites..." className="text-xs" />
                    <CommandList>
                      <CommandEmpty className="text-xs p-2 text-muted-foreground">No site found.</CommandEmpty>
                      <CommandGroup>
                        {siteDetails?.map(site => (
                          <CommandItem 
                            key={site.id} 
                            onSelect={() => { 
                              setSelectedSiteId(site.id === selectedSiteId ? '' : site.id); 
                              setOpenSitePopover(false); 
                            }}
                            className="text-xs rounded-lg"
                          >
                            <Check className={cn("mr-2 h-3.5 w-3.5 text-primary", selectedSiteId === site.id ? "opacity-100" : "opacity-0")} />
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
                className="h-9 rounded-xl text-xs font-semibold gap-1.5 shrink-0 border-border/80 hover:bg-muted"
              >
                <PlusCircle className="h-3.5 w-3.5 text-primary" /> Import
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <Tabs value={currentActiveTab} onValueChange={setActiveNvrId}>
            <div className="flex items-center justify-between gap-3 mb-6 flex-wrap">
              <TabsList className="bg-muted/60 p-1 rounded-xl h-10">
                {nvrs.map((nvr) => (
                  <TabsTrigger 
                    key={nvr.id} 
                    value={nvr.id} 
                    className="relative px-5 h-8 rounded-lg font-semibold text-xs transition-all data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs group"
                  >
                    <span>{nvr.name}</span>
                    {nvrs.length > 1 && (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          e.preventDefault(); 
                          removeNvr(nvr.id); 
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.stopPropagation();
                            e.preventDefault();
                            removeNvr(nvr.id);
                          }
                        }}
                        className="ml-2 -mr-1 p-0.5 rounded-full text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 opacity-60 hover:opacity-100 transition-opacity cursor-pointer inline-flex items-center justify-center"
                        title="Remove NVR"
                      >
                        <X className="h-3 w-3" />
                      </span>
                    )}
                  </TabsTrigger>
                ))}
              </TabsList>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={addNvr}
                className="h-10 rounded-xl px-3 text-xs font-semibold gap-1.5 border-dashed border-border/80 hover:bg-muted"
              >
                <Plus className="h-3.5 w-3.5" /> Add NVR
              </Button>
            </div>

            {nvrs.map(nvr => {
              const totalCams = nvr.cameraConfigs.reduce((acc, c) => acc + (Number(c.cameras) || 0), 0);
              const { gigaBytesPerDay, totalEffectiveKbps } = calculateStorageMetrics(nvr);
              const totalMbps = (totalEffectiveKbps / 1000).toFixed(1);

              return (
                <TabsContent key={nvr.id} value={nvr.id} className="space-y-6 mt-0">
                  {/* Live Metrics Overview Bar */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-muted/20 border border-border/60">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        <Video className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Channel Capacity</p>
                        <p className="text-lg font-bold tracking-tight text-foreground">{totalCams} <span className="text-xs font-normal text-muted-foreground">Cameras</span></p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                        <Activity className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Total Bandwidth</p>
                        <p className="text-lg font-bold tracking-tight text-foreground">{totalMbps} <span className="text-xs font-normal text-muted-foreground">Mbps</span></p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <HardDrive className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Data Consumption</p>
                        <p className="text-lg font-bold tracking-tight text-foreground">{gigaBytesPerDay.toFixed(1)} <span className="text-xs font-normal text-muted-foreground">GB / Day</span></p>
                      </div>
                    </div>
                  </div>

                  {/* Camera Rows */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Layers className="h-4 w-4 text-primary" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Camera Groups Specification</h3>
                      </div>
                    </div>
                    {renderCameraConfigRows(nvr)}
                  </div>

                  <Separator className="my-6" />

                  {/* Calculation Output Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Retention Analysis Card */}
                    <Card className="rounded-2xl border-border/80 shadow-xs bg-muted/10 overflow-hidden">
                      <CardHeader className="bg-muted/30 border-b border-border/60 py-3.5 px-5">
                        <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-emerald-600" /> Retention Time Analysis
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-5 space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="grid gap-1.5">
                            <Label className="text-xs font-semibold text-foreground/90">Installed Raw TB</Label>
                            <Input 
                              type="number" 
                              step="0.5" 
                              value={nvr.availableStorage} 
                              onChange={(e) => updateNvrState(nvr.id, { availableStorage: e.target.value })} 
                              className="h-10 rounded-xl text-xs" 
                              placeholder="e.g. 4"
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label className="text-xs font-semibold text-foreground/90">Rec. Hrs/Day</Label>
                            <Input 
                              type="number" 
                              max="24" 
                              min="1" 
                              value={nvr.recordingHours} 
                              onChange={(e) => updateNvrState(nvr.id, { recordingHours: e.target.value })} 
                              className="h-10 rounded-xl text-xs" 
                              placeholder="24"
                            />
                          </div>
                        </div>
                        <Button 
                          className="w-full h-10 rounded-xl text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs gap-2" 
                          onClick={() => calculateDays(nvr.id)}
                        >
                          <Calculator className="h-4 w-4" /> Calculate Retention Days
                        </Button>
                        {nvr.calculatedDays > 0 && (
                          <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800 rounded-xl text-center space-y-1">
                            <p className="text-[11px] uppercase tracking-wider font-bold text-emerald-800 dark:text-emerald-300">Calculated Retention</p>
                            <p className="text-3xl font-headline font-black text-emerald-700 dark:text-emerald-300">
                              {nvr.calculatedDays >= 1 ? `${Math.floor(nvr.calculatedDays)} Days` : `${nvr.calculatedDays.toFixed(1)} Days`}
                              <span className="text-xs font-normal text-muted-foreground ml-2">({nvr.calculatedDays.toFixed(1)} Days exact)</span>
                            </p>
                            <p className="text-[11px] text-muted-foreground">Based on {nvr.availableStorage} TB raw storage @ {nvr.recordingHours || 24} hrs/day recording</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    {/* Storage Capacity Requirement Card */}
                    <Card className="rounded-2xl border-border/80 shadow-xs bg-muted/10 overflow-hidden">
                      <CardHeader className="bg-muted/30 border-b border-border/60 py-3.5 px-5">
                        <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                          <HardDrive className="h-4 w-4 text-indigo-600" /> Storage Capacity Requirement
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-5 space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="grid gap-1.5">
                            <Label className="text-xs font-semibold text-foreground/90">Target Retention (Days)</Label>
                            <Input 
                              type="number" 
                              min="1" 
                              value={nvr.storageDays} 
                              onChange={(e) => updateNvrState(nvr.id, { storageDays: e.target.value })} 
                              className="h-10 rounded-xl text-xs" 
                              placeholder="e.g. 7"
                            />
                          </div>
                          <div className="grid gap-1.5">
                            <Label className="text-xs font-semibold text-foreground/90">Rec. Hrs/Day</Label>
                            <Input 
                              type="number" 
                              max="24" 
                              min="1" 
                              value={nvr.recordingHours} 
                              onChange={(e) => updateNvrState(nvr.id, { recordingHours: e.target.value })} 
                              className="h-10 rounded-xl text-xs" 
                              placeholder="24"
                            />
                          </div>
                        </div>
                        <Button 
                          className="w-full h-10 rounded-xl text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs gap-2" 
                          onClick={() => calculateStorage(nvr.id)}
                        >
                          <Calculator className="h-4 w-4" /> Calculate Required Storage
                        </Button>
                        {nvr.totalStorageTB > 0 && (
                          <div className="p-4 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800 rounded-xl text-center space-y-1">
                            <p className="text-[11px] uppercase tracking-wider font-bold text-indigo-800 dark:text-indigo-300">Recommended Disk Capacity</p>
                            <p className="text-3xl font-headline font-black text-indigo-700 dark:text-indigo-300">
                              {nvr.totalStorageTB.toFixed(2)} TB
                              <span className="text-xs font-normal text-muted-foreground ml-2">(Approx. {Math.ceil(nvr.totalStorageTB)} TB HDD)</span>
                            </p>
                            <p className="text-[11px] text-muted-foreground">To store {nvr.storageDays} days of continuous footage @ ~90% formatted efficiency</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>
              );
            })}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
