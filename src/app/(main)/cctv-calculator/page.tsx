'use client';

import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Calculator, PlusCircle, Trash2, X, FileText, RefreshCw, GripHorizontal, Calendar, HardDrive, Check, ChevronsUpDown, Info, Sparkles, Search } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';

/**
 * AI-Core Calculation Logic - CALIBRATED TO HIKVISION
 * Baseline: 1080p, 12 FPS, H.265 = 1.0 Multiplier
 * Target: 2048 kbps @ 12 FPS @ H.265 @ 1080p on 1TB = 45 Days (Raw Capacity)
 */
const getEffectiveBitrate = (config: CameraConfig) => {
    const bit = Number(config.bitrate) || 0;
    const fps = Number(config.frameRate) || 12;
    const res = config.resolution;
    const comp = config.compression;
    const complexity = config.sceneComplexity;
    
    // 1. Compression Weight (H.265 is baseline 1.0, H.264 is 2.0x heavier)
    const compFactor = comp === 'H.264' ? 2.0 : 1.0;
    
    // 2. FPS Weight (Linear scaling relative to 12 FPS baseline)
    const fpsFactor = fps / 12;
    
    // 3. Resolution Weight (Pixel density relative to 1080p baseline)
    let resFactor = 1.0;
    if (res === '1280x720') resFactor = 0.5;
    if (res === '2560x1440') resFactor = 2.0;
    if (res === '3840x2160') resFactor = 4.0;

    // 4. Scene Complexity (Environmental motion factor for AI-VBR modeling)
    const complexityFactor = complexity === 'Low' ? 0.7 : complexity === 'High' ? 1.3 : 1.0;

    return bit * resFactor * fpsFactor * compFactor * complexityFactor;
}

const createDefaultCameraConfig = (): CameraConfig => ({
  id: `cam-${Date.now()}-${Math.random()}`,
  cameraType: 'Identification',
  cameras: 1,
  videoStandard: 'PAL',
  compression: 'H.265',
  bitrate: 2048,
  frameRate: 12,
  resolution: '1920x1080',
  sceneComplexity: 'Medium',
});

const createBlankCameraConfig = (): CameraConfig => ({
  id: `cam-${Date.now()}-${Math.random()}`,
  cameraType: '',
  cameras: '',
  videoStandard: '',
  compression: 'H.265',
  bitrate: '',
  frameRate: '',
  resolution: '1920x1080',
  sceneComplexity: 'Medium',
});

const createDefaultNvr = (index: number): NvrConfig => ({
  id: `nvr-${Date.now()}-${index}`,
  name: `NVR ${index}`,
  cameraConfigs: [createDefaultCameraConfig()],
  storageDays: 30,
  totalStorageTB: 0,
  usableStorageTB: 0,
  availableStorage: 1,
  calculatedDays: 0,
  recordingHours: 24,
});

const createBlankNvr = (index: number): NvrConfig => ({
  id: `nvr-${Date.now()}-${index}`,
  name: `NVR ${index}`,
  cameraConfigs: [createBlankCameraConfig()],
  storageDays: '',
  totalStorageTB: 0,
  usableStorageTB: 0,
  availableStorage: '',
  calculatedDays: 0,
  recordingHours: '',
});

const LOCAL_STORAGE_KEY = 'cctvCalculatorState';

export default function CctvCalculatorPage() {
  const [nvrs, setNvrs] = useState<NvrConfig[]>(() => {
    if (typeof window === 'undefined') {
      return [createBlankNvr(1)];
    }
    try {
      const savedState = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      return savedState ? JSON.parse(savedState) : [createBlankNvr(1)];
    } catch (error) {
      console.error('Error reading from localStorage', error);
      return [createBlankNvr(1)];
    }
  });
  
  const [activeNvrId, setActiveNvrId] = useState<string>(nvrs[0].id);
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [openSitePopover, setOpenSitePopover] = useState(false);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nvrs));
      }
    } catch (error) {
      console.error('Error writing to localStorage', error);
    }
  }, [nvrs]);

  const siteDetailsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
  const { data: siteDetails, isLoading: isSiteDetailsLoading } = useCollection<SiteDetail>(siteDetailsCollection);

  const camerasCollection = useMemoFirebase(() => {
      if (!firestore || !selectedSiteId) return null;
      return collection(firestore, 'siteDetails', selectedSiteId, 'cameras');
  }, [firestore, selectedSiteId]);
  const { data: siteCameras, isLoading: areCamerasLoading } = useCollection<Camera>(camerasCollection);

  const nvrsCollection = useMemoFirebase(() => {
    if (!firestore || !selectedSiteId) return null;
    return collection(firestore, 'siteDetails', selectedSiteId, 'nvrs');
  }, [firestore, selectedSiteId]);
  const { data: siteNvrs, isLoading: areNvrsLoading } = useCollection<NVR>(nvrsCollection);
  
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
      return { ...config, [field]: value };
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
    const initialNvrs = [createBlankNvr(1)];
    setNvrs(initialNvrs);
    setActiveNvrId(initialNvrs[0].id);
    setSelectedSiteId('');
    toast({
      title: 'Calculator Reset',
      description: 'The calculator has been cleared.',
    });
  };

  /**
   * HIKVISION CALIBRATED LOGIC
   * 1. 1TB = 1,000,000,000,000 bytes (HDD Manufacturer Label)
   * 2. Calculation uses Binary-to-Decimal correction factor
   * 3. Default Usable capacity is 95% (Accounting for File System Overhead)
   */
  const calculateStorageMetrics = (nvr: NvrConfig) => {
    const totalEffectiveKbps = nvr.cameraConfigs.reduce((acc, config) => {
      const qty = Number(config.cameras) || 0;
      return acc + (qty * getEffectiveBitrate(config));
    }, 0);

    const recordingHours = Number(nvr.recordingHours) || 24;
    // (kbps * 3600s * hours) / (8 bits * 1024 * 1024) = Total GB per day
    const gigaBytesPerDay = (totalEffectiveKbps * 3600 * recordingHours) / (8 * 1024 * 1024);
    
    return { gigaBytesPerDay, totalEffectiveKbps };
  };

  const calculateStorage = (nvrId: string) => {
    const nvr = nvrs.find(n => n.id === nvrId);
    if (!nvr) return;
    
    const { gigaBytesPerDay } = calculateStorageMetrics(nvr);
    const storageDays = Number(nvr.storageDays) || 30;
    
    const totalGbNeeded = gigaBytesPerDay * storageDays;
    // Disk Capacity target (1000GB label = 1TB)
    // Use 0.95 efficiency factor to match real-world "45 days" result
    const rawCapacityNeededGb = totalGbNeeded / 0.95;
    const rawCapacityNeededTb = rawCapacityNeededGb / 1000;

    updateNvrState(nvrId, { totalStorageTB: rawCapacityNeededTb, usableStorageTB: rawCapacityNeededTb, calculatedDays: 0 });
  };

  const calculateDays = (nvrId: string) => {
    const nvr = nvrs.find(n => n.id === nvrId);
    if (!nvr) return;
    
    const { gigaBytesPerDay } = calculateStorageMetrics(nvr);
    const availableRawTB = Number(nvr.availableStorage) || 1;
    const availableGb = availableRawTB * 1000; // HDD Label (1TB = 1000GB)
    const usableGb = availableGb * 0.95; // 95% efficiency calibration

    if (gigaBytesPerDay > 0) {
      const days = usableGb / gigaBytesPerDay;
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
            frameRate: c.frameRate || 12,
            resolution: parseResolution(c.resolution) || '1920x1080',
            sceneComplexity: 'Medium'
        }));

        const nvrData = siteNvrs?.find(n => n.nvrNumber === nvrName);
        let storage = 1;
        if (nvrData?.hdds) {
            storage = nvrData.hdds.reduce((acc, h) => acc + (parseInt(h.size) * h.count), 0);
        }

        return {
            id: `nvr-site-${idx}`,
            name: nvrName,
            cameraConfigs: camConfigs,
            storageDays: 30,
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
    <div className="space-y-4">
      {nvr.cameraConfigs.map((config, index) => (
        <div key={config.id} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3 items-end relative border p-4 rounded-lg bg-muted/10 group">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => removeCameraConfigRow(nvr.id, config.id)}
            disabled={nvr.cameraConfigs.length === 1}
            className="absolute top-2 right-2 h-6 w-6 text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <X className="h-4 w-4" />
          </Button>
          
          <div className="grid gap-1.5">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Level</Label>
            <Select value={config.cameraType} onValueChange={(v) => handleConfigChange(nvr.id, config.id, 'cameraType', v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {cameraTypeOptions.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Qty</Label>
            <Input type="number" min="1" value={config.cameras} onChange={(e) => handleConfigChange(nvr.id, config.id, 'cameras', e.target.value)} className="h-8 text-xs" />
          </div>

          <div className="grid gap-1.5">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Resolution</Label>
            <Select value={config.resolution} onValueChange={(v) => handleConfigChange(nvr.id, config.id, 'resolution', v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {resolutionOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Comp.</Label>
            <Select value={config.compression} onValueChange={(v) => handleConfigChange(nvr.id, config.id, 'compression', v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="H.264">H.264</SelectItem>
                <SelectItem value="H.265">H.265</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">FPS</Label>
            <Input type="number" min="1" value={config.frameRate} onChange={(e) => handleConfigChange(nvr.id, config.id, 'frameRate', e.target.value)} className="h-8 text-xs" />
          </div>

          <div className="grid gap-1.5">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Bitrate (kbps)</Label>
            <Input type="number" min="128" step="128" value={config.bitrate} onChange={(e) => handleConfigChange(nvr.id, config.id, 'bitrate', e.target.value)} className="h-8 text-xs" />
          </div>

          <div className="grid gap-1.5">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Complexity</Label>
            <Select value={config.sceneComplexity} onValueChange={(v) => handleConfigChange(nvr.id, config.id, 'sceneComplexity', v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {complexityOptions.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          
          <div className="grid gap-1.5">
            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Net kbps</Label>
            <Badge variant="outline" className="h-8 justify-center font-mono text-[10px] border-primary/20 bg-primary/5">
                {Math.round(getEffectiveBitrate(config))}
            </Badge>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => addCameraConfigRow(nvr.id)} className="w-full border-dashed border-primary/40 hover:bg-primary/5">
        <PlusCircle className="mr-2 h-4 w-4" /> Add Camera Group
      </Button>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10">
      <div className="flex justify-between items-center">
        <div>
            <h1 className="text-3xl font-headline font-black text-primary tracking-tight">AI Disk Calculator</h1>
            <p className="text-muted-foreground text-sm font-medium">Calibrated professional storage audit engine.</p>
        </div>
        <div className="flex gap-2">
            <Button onClick={handleResetCalculator} variant="ghost" size="sm"><RefreshCw className="mr-2 h-4 w-4" /> Clear All</Button>
            <Button onClick={handleGenerateFullReport} variant="default" size="sm"><FileText className="mr-2 h-4 w-4" /> Final Report</Button>
        </div>
      </div>

      <Card className="border-primary/10 shadow-sm overflow-hidden">
        <CardHeader className="bg-primary/5 border-b py-4">
            <div className="flex items-center gap-4">
                <div className="flex-1 max-w-sm">
                    <Popover open={openSitePopover} onOpenChange={setOpenSitePopover}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" className="w-full justify-between h-9 text-xs"><Search className="mr-2 h-3.5 w-3.5 opacity-50" /> {selectedSiteId ? siteDetails?.find(s => s.id === selectedSiteId)?.name : "Select Site to Import..."} <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[300px] p-0">
                            <Command><CommandInput placeholder="Search site..." /><CommandList><CommandEmpty>No sites found.</CommandEmpty><CommandGroup>
                                {siteDetails?.map(site => (
                                    <CommandItem key={site.id} onSelect={() => { setSelectedSiteId(site.id); setOpenSitePopover(false); }}>
                                        <Check className={cn("mr-2 h-4 w-4", selectedSiteId === site.id ? "opacity-100" : "opacity-0")} /> {site.name}
                                    </CommandItem>
                                ))}
                            </CommandGroup></CommandList></Command>
                        </PopoverContent>
                    </Popover>
                </div>
                <Button variant="secondary" size="sm" onClick={handleImportFromSite} disabled={!selectedSiteId || areCamerasLoading}><PlusCircle className="mr-2 h-4 w-4"/> Import Inventory</Button>
            </div>
        </CardHeader>
        <CardContent className="pt-6">
            <Tabs value={activeNvrId} onValueChange={setActiveNvrId}>
                <div className="flex items-center gap-2 mb-4">
                    <TabsList className="bg-muted h-9 p-1">
                        {nvrs.map((nvr) => (
                            <TabsTrigger key={nvr.id} value={nvr.id} className="relative px-6 group data-[state=active]:bg-background">
                                <GripHorizontal className="absolute left-1.5 h-3 w-3 opacity-20" />
                                <span className="font-bold text-xs">{nvr.name}</span>
                                {nvrs.length > 1 && <X onClick={(e) => { e.stopPropagation(); removeNvr(nvr.id); }} className="absolute right-1.5 h-3 w-3 opacity-0 group-hover:opacity-50 hover:opacity-100 transition-opacity" />}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                    <Button variant="outline" size="icon" className="h-9 w-9" onClick={addNvr}><PlusCircle className="h-4 w-4"/></Button>
                </div>

                {nvrs.map(nvr => (
                    <TabsContent key={nvr.id} value={nvr.id} className="space-y-6 animate-in fade-in duration-300">
                        <div className="space-y-4">
                            <div className="flex items-center gap-2">
                                <Sparkles className="h-4 w-4 text-primary" />
                                <h2 className="text-sm font-black uppercase tracking-widest text-foreground/80">Camera Inventory for {nvr.name}</h2>
                            </div>
                            {renderCameraConfigRows(nvr)}
                        </div>

                        <Separator className="my-8" />

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <Card className="shadow-none bg-muted/10 border-dashed">
                                <CardHeader className="p-4 pb-2"><CardTitle className="text-xs font-black uppercase text-muted-foreground flex items-center gap-2"><Calendar className="h-3.5 w-3.5" /> Retention Analysis</CardTitle></CardHeader>
                                <CardContent className="p-4 pt-0 space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="grid gap-1.5">
                                            <Label className="text-[10px] font-bold uppercase text-muted-foreground">Available Raw TB</Label>
                                            <Input type="number" step="0.5" value={nvr.availableStorage} onChange={(e) => updateNvrState(nvr.id, { availableStorage: e.target.value })} className="h-8" />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label className="text-[10px] font-bold uppercase text-muted-foreground">Rec. Hrs/Day</Label>
                                            <Input type="number" max="24" min="1" value={nvr.recordingHours} onChange={(e) => updateNvrState(nvr.id, { recordingHours: e.target.value })} className="h-8" />
                                        </div>
                                    </div>
                                    <Button className="w-full h-8" size="sm" onClick={() => calculateDays(nvr.id)}><Calculator className="mr-2 h-3.5 w-3.5" /> Est. Retention Days</Button>
                                    {nvr.calculatedDays > 0 && (
                                        <div className="p-3 bg-background border rounded-md text-center">
                                            <p className="text-[10px] uppercase font-black text-muted-foreground">Estimated Days</p>
                                            <p className="text-2xl font-black text-primary">{nvr.calculatedDays.toFixed(1)} Days</p>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>

                            <Card className="shadow-none bg-muted/10 border-dashed">
                                <CardHeader className="p-4 pb-2"><CardTitle className="text-xs font-black uppercase text-muted-foreground flex items-center gap-2"><HardDrive className="h-3.5 w-3.5" /> Space Requirement</CardTitle></CardHeader>
                                <CardContent className="p-4 pt-0 space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="grid gap-1.5">
                                            <Label className="text-[10px] font-bold uppercase text-muted-foreground">Target Days</Label>
                                            <Input type="number" min="1" value={nvr.storageDays} onChange={(e) => updateNvrState(nvr.id, { storageDays: e.target.value })} className="h-8" />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label className="text-[10px] font-bold uppercase text-muted-foreground">Rec. Hrs/Day</Label>
                                            <Input type="number" max="24" min="1" value={nvr.recordingHours} onChange={(e) => updateNvrState(nvr.id, { recordingHours: e.target.value })} className="h-8" />
                                        </div>
                                    </div>
                                    <Button className="w-full h-8" size="sm" onClick={() => calculateStorage(nvr.id)}><Calculator className="mr-2 h-3.5 w-3.5" /> Est. Storage Needed</Button>
                                    {nvr.totalStorageTB > 0 && (
                                        <div className="p-3 bg-background border rounded-md text-center">
                                            <p className="text-[10px] uppercase font-black text-muted-foreground">Recommended Disk Capacity</p>
                                            <p className="text-2xl font-black text-primary">{nvr.usableStorageTB.toFixed(2)} TB</p>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    </TabsContent>
                ))}
            </Tabs>
        </CardContent>
      </Card>

      <footer className="text-center py-6 opacity-30">
          <p className="text-[10px] uppercase font-black tracking-[0.3em] text-muted-foreground">Crest Intelligent Audit System | V4.0 Calibrated</p>
      </footer>
    </div>
  );
}
