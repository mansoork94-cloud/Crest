'use client';

import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Calculator, PlusCircle, Trash2, X, FileText, RefreshCw, GripHorizontal, Calendar, HardDrive, Check, ChevronsUpDown, Info } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { SiteDetail, Camera, NVR } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

type CameraConfig = {
  id: string;
  cameraType: string;
  cameras: number | string;
  videoStandard: string;
  compression: string;
  bitrate: number | string;
  frameRate: number | string;
  resolution: string;
};

type NvrConfig = {
  id: string;
  name: string;
  cameraConfigs: CameraConfig[];
  storageDays: number | string;
  totalStorageTB: number;
  usableStorageTB: number;
  availableStorage: number | string;
  calculatedDays: number;
  recordingHours: number | string;
};

const createDefaultCameraConfig = (): CameraConfig => ({
  id: `cam-${Date.now()}-${Math.random()}`,
  cameraType: 'Identification',
  cameras: 1,
  videoStandard: 'PAL',
  compression: 'H.265',
  bitrate: 2048,
  frameRate: 25,
  resolution: '1920x1080',
});

const createBlankCameraConfig = (): CameraConfig => ({
  id: `cam-${Date.now()}-${Math.random()}`,
  cameraType: '',
  cameras: '',
  videoStandard: '',
  compression: '',
  bitrate: '',
  frameRate: '',
  resolution: '',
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
  const [draggedNvrId, setDraggedNvrId] = useState<string | null>(null);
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
  ];

  const cameraTypeOptions = ["Identification", "Recognition", "Detection", "Vehicle view", "Client purpose"];

  const updateNvrState = (nvrId: string, updates: Partial<NvrConfig>) => {
    setNvrs(prevNvrs => prevNvrs.map(nvr => 
      nvr.id === nvrId ? { ...nvr, ...updates } : nvr
    ));
  };

  const handleConfigChange = (nvrId: string, camId: string, field: keyof CameraConfig, value: string | number) => {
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
      description: 'The calculator has been cleared and reset to a blank state.',
    });
  };

  /**
   * Calculates the raw bit data per second based on absolute bitrate and efficiency factors.
   * Standard: HDD capacity is Decimal (Base 1000).
   */
  const calculateTotalBitsPerSec = (cameraConfigs: CameraConfig[]) => {
    return cameraConfigs.reduce((acc, config) => {
      const cams = Number(config.cameras) || 0;
      const bit = Number(config.bitrate) || 0;
      const fps = Number(config.frameRate) || 25;
      
      // Multipliers:
      // Bitrate entered by user is the actual data rate. 
      // However, we allow H.265 to act as an efficiency factor if the user implies 
      // that the entered bitrate is a "baseline" for H.264 quality.
      const compressionEfficiency = config.compression === 'H.265' ? 0.5 : 1.0;
      
      // Resolution factor relative to 1080p
      let resolutionMultiplier = 1.0;
      if (config.resolution === '1280x720') {
          resolutionMultiplier = (1280 * 720) / (1920 * 1080);
      }

      // Frame rate multiplier relative to 25 fps
      const fpsMultiplier = fps / 25;

      // 1 kbps = 1000 bits per second.
      return acc + (cams * bit * fpsMultiplier * resolutionMultiplier * compressionEfficiency * 1000);
    }, 0);
  };

  const getCalculatedStorage = (nvr: NvrConfig): Partial<NvrConfig> => {
    const bitsPerSec = calculateTotalBitsPerSec(nvr.cameraConfigs);
    const recordingHours = Number(nvr.recordingHours) || 0;
    const storageDays = Number(nvr.storageDays) || 0;

    if (bitsPerSec > 0 && recordingHours > 0) {
      // (bits/sec / 8) = bytes/sec
      // bytes/sec * 3600 * hours = bytes/day
      const bytesPerDay = (bitsPerSec / 8) * 3600 * recordingHours;
      const totalBytes = bytesPerDay * storageDays;
      
      // Hard drives are sold in Decimal Terabytes (10^12)
      const totalTb = totalBytes / 1_000_000_000_000;
      
      // Formatting overhead (approx 10% for system usage)
      const recommendedRawCapacity = totalTb / 0.9;
      
      return { totalStorageTB: totalTb, usableStorageTB: recommendedRawCapacity, calculatedDays: 0 };
    }
    return { totalStorageTB: 0, usableStorageTB: 0, calculatedDays: 0 };
  }
  
  const getCalculatedDays = (nvr: NvrConfig): Partial<NvrConfig> => {
    const bitsPerSec = calculateTotalBitsPerSec(nvr.cameraConfigs);
    const recordingHours = Number(nvr.recordingHours) || 0;
    const availableStorageRawTB = Number(nvr.availableStorage) || 0;

    if (bitsPerSec > 0 && recordingHours > 0 && availableStorageRawTB > 0) {
      // Usable bytes on the disk (assuming 90% availability)
      const usableBytes = (availableStorageRawTB * 1_000_000_000_000) * 0.9;
      const bytesPerSec = bitsPerSec / 8;
      const bytesPerDay = bytesPerSec * 3600 * recordingHours;
      
      if (bytesPerDay > 0) {
        const days = usableBytes / bytesPerDay;
        return { calculatedDays: days, totalStorageTB: 0, usableStorageTB: 0 };
      }
    }
    return { calculatedDays: 0, totalStorageTB: 0, usableStorageTB: 0 };
  }

  const calculateStorage = (nvrId: string) => {
    const nvr = nvrs.find(n => n.id === nvrId);
    if (!nvr) return;
    const updates = getCalculatedStorage(nvr);
    updateNvrState(nvrId, updates);
  };

  const calculateDays = (nvrId: string) => {
    const nvr = nvrs.find(n => n.id === nvrId);
    if (!nvr) return;
    const updates = getCalculatedDays(nvr);
    updateNvrState(nvrId, updates);
  };
  
  const handleGenerateFullReport = () => {
    const calculatedNvrs = nvrs.map(nvr => {
        const storageUpdates = getCalculatedStorage(nvr);
        const daysUpdates = getCalculatedDays(nvr);
        return { ...nvr, ...storageUpdates, ...daysUpdates };
    });
    
    setNvrs(calculatedNvrs);
    
    const site = siteDetails?.find(s => s.id === selectedSiteId);
    
    const reportPayload = {
      nvrs: calculatedNvrs,
      siteInfo: site ? {
        name: site.name,
        mccId: site.mccId,
        totalCameras: site.totalCameras
      } : null,
    };

    const query = encodeURIComponent(JSON.stringify(reportPayload));
    router.push(`/cctv-calculator/report?data=${query}`);
  };

  const handleImportFromSite = () => {
    if (!siteCameras || siteCameras.length === 0) {
        toast({
            variant: 'destructive',
            title: 'No Cameras Found',
            description: 'The selected site does not have any cameras to import.',
        });
        return;
    }

    const camerasByNvr: Record<string, Camera[]> = siteCameras.reduce((acc, camera) => {
        const nvrKey = camera.nvr || 'Unassigned';
        if (!acc[nvrKey]) {
            acc[nvrKey] = [];
        }
        acc[nvrKey].push(camera);
        return acc;
    }, {} as Record<string, Camera[]>);

    const newNvrConfigs: NvrConfig[] = Object.entries(camerasByNvr).map(([nvrName, camerasInNvr]) => {
        const groupedCameras: Record<string, Camera[]> = camerasInNvr.reduce((acc, camera) => {
            const parsedResolution = parseResolution(camera.resolution) || '1920x1080';
            const key = [
                camera.level || 'default',
                camera.encoding || 'H.265',
                camera.bitrate || 2048,
                camera.frameRate || 25,
                parsedResolution,
            ].join('|');
            
            if (!acc[key]) {
                acc[key] = [];
            }
            acc[key].push(camera);
            return acc;
        }, {} as Record<string, Camera[]>);

        const cameraConfigs: CameraConfig[] = Object.values(groupedCameras).map(cameraGroup => {
            const firstCam = cameraGroup[0];
            const parsedResolution = parseResolution(firstCam.resolution) || '1920x1080';
            const fps = firstCam.frameRate || 25;
            const compression = firstCam.encoding === 'H.264+' ? 'H.264' : firstCam.encoding || 'H.265';

            return {
                id: `cam-${Date.now()}-${Math.random()}`,
                cameraType: firstCam.level || 'Identification',
                cameras: cameraGroup.length,
                videoStandard: 'PAL',
                compression: compression,
                bitrate: firstCam.bitrate || 2048,
                frameRate: fps,
                resolution: parsedResolution,
            };
        });

        const nvrData = siteNvrs?.find(nvr => nvr.nvrNumber === nvrName);
        let availableStorage: number | string = 1; // default
        if (nvrData && nvrData.hdds) {
            const calculated = nvrData.hdds.reduce((total, hdd) => {
                const sizeInTB = parseInt(hdd.size.replace(/tb/i, '').trim(), 10);
                if (isNaN(sizeInTB)) return total;
                return total + (sizeInTB * (hdd.count || 1));
            }, 0);
            if (calculated > 0) availableStorage = calculated;
        }

        return {
            id: `nvr-${Date.now()}-${nvrName}`,
            name: nvrName,
            cameraConfigs: cameraConfigs.length > 0 ? cameraConfigs : [createDefaultCameraConfig()],
            storageDays: 30,
            totalStorageTB: 0,
            usableStorageTB: 0,
            availableStorage: availableStorage,
            calculatedDays: 0,
            recordingHours: 24,
        };
    });

    if (newNvrConfigs.length > 0) {
        setNvrs(newNvrConfigs);
        setActiveNvrId(newNvrConfigs[0].id);
        toast({
            title: 'Import Successful',
            description: `Imported cameras and NVR storage from ${siteDetails?.find(s => s.id === selectedSiteId)?.name}.`,
        });
    } else {
        toast({
            title: 'Import Failed',
            description: 'No camera configurations could be generated from the site data.',
        });
    }
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedNvrId(id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    if (draggedNvrId === id || !draggedNvrId) return;
    
    const draggedIndex = nvrs.findIndex(n => n.id === draggedNvrId);
    const hoverIndex = nvrs.findIndex(n => n.id === id);
    
    if (draggedIndex === -1 || hoverIndex === -1) return;

    const newNvrs = [...nvrs];
    const [movedItem] = newNvrs.splice(draggedIndex, 1);
    newNvrs.splice(hoverIndex, 0, movedItem);
    
    setNvrs(newNvrs);
  };

  const handleDragEnd = () => {
    setDraggedNvrId(null);
  };

  const renderCameraConfigRows = (nvr: NvrConfig) => (
    <div className="space-y-4">
      {nvr.cameraConfigs.map((config, index) => (
        <div key={config.id} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 items-end relative pt-8 lg:pt-0">
          <span
            role="button"
            aria-label="Remove Camera Row"
            onClick={() => removeCameraConfigRow(nvr.id, config.id)}
            className={cn(
                "absolute top-1 right-1 h-5 w-5 rounded-full flex items-center justify-center hover:bg-muted lg:hidden",
                nvr.cameraConfigs.length > 1 ? "cursor-pointer" : "cursor-not-allowed opacity-50"
            )}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </span>
          <div className="grid gap-2">
            {index === 0 && <Label htmlFor={`cameraType-${config.id}`}>Camera Type</Label>}
            <Select value={config.cameraType} onValueChange={(value) => handleConfigChange(nvr.id, config.id, 'cameraType', value)}>
              <SelectTrigger id={`cameraType-${config.id}`}>
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                {cameraTypeOptions.map(option => (
                  <SelectItem key={option} value={option}>{option}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            {index === 0 && <Label htmlFor={`cameras-${config.id}`}>No. of Cameras</Label>}
            <Input
              id={`cameras-${config.id}`}
              type="number"
              value={config.cameras}
              onChange={(e) => handleConfigChange(nvr.id, config.id, 'cameras', e.target.value === '' ? '' : Number(e.target.value))}
              min="1"
              className="w-full lg:w-24"
            />
          </div>
          <div className="grid gap-2">
            {index === 0 && <Label htmlFor={`videoStandard-${config.id}`}>Video Standard</Label>}
            <Select value={config.videoStandard} onValueChange={(value) => handleConfigChange(nvr.id, config.id, 'videoStandard', value)}>
              <SelectTrigger id={`videoStandard-${config.id}`}>
                <SelectValue placeholder="Select standard" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PAL">PAL</SelectItem>
                <SelectItem value="NTSC">NTSC</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            {index === 0 && <Label htmlFor={`compression-${config.id}`}>Compression</Label>}
            <Select value={config.compression} onValueChange={(value) => handleConfigChange(nvr.id, config.id, 'compression', value)}>
              <SelectTrigger id={`compression-${config.id}`}>
                <SelectValue placeholder="Select compression" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="H.264">H.264</SelectItem>
                <SelectItem value="H.265">H.265</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            {index === 0 && (
                <div className="flex items-center gap-1">
                    <Label htmlFor={`bitrate-${config.id}`}>Bitrate (kbps)</Label>
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                            </TooltipTrigger>
                            <TooltipContent>
                                <p className="text-xs">e.g., 2048 for 2Mbps stream.</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
            )}
            <Input
              id={`bitrate-${config.id}`}
              type="number"
              value={config.bitrate}
              onChange={(e) => handleConfigChange(nvr.id, config.id, 'bitrate', e.target.value === '' ? '' : Number(e.target.value))}
              min="1"
              step="128"
            />
          </div>
          <div className="grid gap-2">
            {index === 0 && <Label htmlFor={`frameRate-${config.id}`}>Frame Rate</Label>}
            <Input
              id={`frameRate-${config.id}`}
              type="number"
              value={config.frameRate}
              onChange={(e) => handleConfigChange(nvr.id, config.id, 'frameRate', e.target.value === '' ? '' : Number(e.target.value))}
              min="1"
              className="w-full lg:w-24"
            />
          </div>
          <div className="grid gap-2 lg:col-span-1">
             <div className="flex items-end h-full">
                <div className="grid gap-2 w-full">
                    {index === 0 && <Label htmlFor={`resolution-${config.id}`}>Resolution</Label>}
                    <Select value={config.resolution} onValueChange={(value) => handleConfigChange(nvr.id, config.id, 'resolution', value)}>
                      <SelectTrigger id={`resolution-${config.id}`}>
                        <SelectValue placeholder="Select resolution" />
                      </SelectTrigger>
                      <SelectContent>
                        {resolutionOptions.map(option => (
                          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                </div>
                <div className="hidden lg:flex justify-end ml-2">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeCameraConfigRow(nvr.id, config.id)}
                        disabled={nvr.cameraConfigs.length === 1}
                    >
                        <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                </div>
             </div>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" onClick={() => addCameraConfigRow(nvr.id)}>
        <PlusCircle className="mr-2 h-4 w-4" /> Add Camera Row
      </Button>
    </div>
  );

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold text-primary">CCTV Disk Calculator</h1>
        <Button onClick={handleResetCalculator} variant="outline">
          <RefreshCw className="mr-2 h-4 w-4" /> Reset Calculator
        </Button>
      </div>
      <div className="mb-6">
        <Card>
            <CardHeader>
                <CardTitle>Import from Site</CardTitle>
                <CardDescription>
                    Search and select a site to automatically load its configurations.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex items-end gap-4">
                    <div className="grid gap-2 flex-1">
                        <Label htmlFor="site-combobox">Site</Label>
                        <Popover open={openSitePopover} onOpenChange={setOpenSitePopover}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    aria-expanded={openSitePopover}
                                    className={cn("w-full justify-between h-10", !selectedSiteId && "text-muted-foreground")}
                                    disabled={isSiteDetailsLoading}
                                >
                                    {selectedSiteId
                                        ? siteDetails?.find(site => site.id === selectedSiteId)?.name
                                        : "Select a site..."}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                <Command>
                                    <CommandInput placeholder="Search site..." />
                                    <CommandList>
                                        <CommandEmpty>No site found.</CommandEmpty>
                                        <CommandGroup>
                                            {siteDetails?.map(site => (
                                                <CommandItem
                                                    key={site.id}
                                                    value={site.name}
                                                    onSelect={() => {
                                                        setSelectedSiteId(site.id === selectedSiteId ? "" : site.id)
                                                        setOpenSitePopover(false)
                                                    }}
                                                >
                                                    <Check
                                                        className={cn(
                                                            "mr-2 h-4 w-4",
                                                            site.id === selectedSiteId ? "opacity-100" : "opacity-0"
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
                    </div>
                    <Button onClick={handleImportFromSite} disabled={!selectedSiteId || areCamerasLoading || areNvrsLoading}>
                        {areCamerasLoading || areNvrsLoading ? 'Loading Site Data...' : 'Import Data'}
                    </Button>
                </div>
            </CardContent>
        </Card>
      </div>

       <div className="flex justify-end mb-4">
        <Button onClick={handleGenerateFullReport}>
          <FileText className="mr-2 h-4 w-4" /> Generate Full Report
        </Button>
      </div>

        <Tabs value={activeNvrId} onValueChange={setActiveNvrId} className="w-full">
            <div className="flex items-center border-b overflow-x-auto no-scrollbar">
                <TabsList className="mb-[-1px] bg-muted h-auto p-1">
                    {nvrs.map((nvr) => (
                        <TabsTrigger 
                          key={nvr.id} 
                          value={nvr.id} 
                          className="relative group pr-8 flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                          draggable
                          onDragStart={(e) => handleDragStart(e, nvr.id)}
                          onDragOver={(e) => handleDragOver(e, nvr.id)}
                          onDragEnd={handleDragEnd}
                        >
                            <GripHorizontal className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing" />
                            {nvr.name}
                            <span
                                role="button"
                                aria-label="Remove NVR"
                                onClick={(e) => {
                                    if (nvrs.length <= 1) return;
                                    e.stopPropagation();
                                    removeNvr(nvr.id);
                                }}
                                className={cn(
                                    "absolute top-1/2 -translate-y-1/2 right-2 h-5 w-5 rounded-full flex items-center justify-center hover:bg-muted opacity-0 group-hover:opacity-100 transition-opacity",
                                    nvrs.length > 1 ? "cursor-pointer" : "cursor-not-allowed"
                                )}
                              >
                                <X className="h-3 w-3" />
                              </span>
                        </TabsTrigger>
                    ))}
                </TabsList>
                <Button variant="ghost" size="sm" onClick={addNvr} className="ml-2 h-10 px-4">
                    <PlusCircle className="mr-2 h-4 w-4"/> Add NVR
                </Button>
            </div>

            {nvrs.map(nvr => (
                <TabsContent key={nvr.id} value={nvr.id} className="mt-4">
                     <Tabs defaultValue="days" className="w-full">
                        <div className="flex justify-center">
                            <TabsList className="grid w-full max-w-md grid-cols-2 mb-4 bg-muted p-1">
                                <TabsTrigger value="days" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Calendar className="h-4 w-4" /> Calculate Recording Days</TabsTrigger>
                                <TabsTrigger value="storage" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><HardDrive className="h-4 w-4" /> Calculate Storage</TabsTrigger>
                            </TabsList>
                        </div>

                        <TabsContent value="days">
                            <Card>
                                <CardHeader>
                                     <div className="flex justify-between items-start">
                                      <div>
                                        <CardTitle>Calculate Recording Days</CardTitle>
                                        <CardDescription>
                                            Estimate how many days of footage you can store on {nvr.name}.
                                        </CardDescription>
                                      </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    {renderCameraConfigRows(nvr)}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
                                        <div className="grid gap-2">
                                            <Label htmlFor={`recordingHours2-${nvr.id}`}>Recording Hours per Day</Label>
                                            <Input
                                            id={`recordingHours2-${nvr.id}`}
                                            type="number"
                                            value={nvr.recordingHours}
                                            onChange={(e) => updateNvrState(nvr.id, { recordingHours: e.target.value === '' ? '' : Number(e.target.value) })}
                                            max="24"
                                            min="1"
                                            />
                                        </div>
                                        <div className="grid gap-2">
                                            <Label htmlFor={`availableStorage-${nvr.id}`}>Available Raw Storage (TB)</Label>
                                            <Input id={`availableStorage-${nvr.id}`} type="number" value={nvr.availableStorage} onChange={(e) => updateNvrState(nvr.id, { availableStorage: e.target.value === '' ? '' : Number(e.target.value) })} min="0.1" step="0.1"/>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button onClick={() => calculateDays(nvr.id)}>
                                            <Calculator className="mr-2 h-4 w-4" /> Calculate Days
                                        </Button>
                                    </div>
                                </CardContent>
                                {nvr.calculatedDays > 0 && (
                                <CardFooter className="flex flex-col items-start gap-4 border-t pt-6">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-lg font-bold">Calculation Results for {nvr.name}</h3>
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                                                </TooltipTrigger>
                                                <TooltipContent className="max-w-xs">
                                                    <p className="text-xs">Formula: (RawTB * 10^12 * 0.9) / ((kbps * 1000 / 8) * 3600 * Hours). HDD capacities follow Decimal standard (Base 1000).</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border p-4 w-full md:w-1/2 bg-muted/10">
                                        <div>
                                            <p className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Total Cameras</p>
                                            <p className="text-2xl font-black">{nvr.cameraConfigs.reduce((acc, config) => acc + (Number(config.cameras) || 0), 0)}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Estimated Retention</p>
                                            <p className="text-2xl font-black text-primary">{nvr.calculatedDays.toFixed(1)} Days</p>
                                            <p className="text-[9px] italic text-muted-foreground">(Accounts for 10% disk overhead)</p>
                                        </div>
                                    </div>
                                </CardFooter>
                                )}
                            </Card>
                        </TabsContent>
                        <TabsContent value="storage">
                            <Card>
                                <CardHeader>
                                    <div className="flex justify-between items-start">
                                      <div>
                                        <CardTitle>Calculate Storage Needed</CardTitle>
                                        <CardDescription>
                                            Estimate the required storage for {nvr.name}.
                                        </CardDescription>
                                      </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-6">
                                    {renderCameraConfigRows(nvr)}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
                                        <div className="grid gap-2">
                                            <Label htmlFor={`recordingHours-${nvr.id}`}>Recording Hours per Day</Label>
                                            <Input
                                            id={`recordingHours-${nvr.id}`}
                                            type="number"
                                            value={nvr.recordingHours}
                                            onChange={(e) => updateNvrState(nvr.id, { recordingHours: e.target.value === '' ? '' : Number(e.target.value) })}
                                            max="24"
                                            min="1"
                                            />
                                        </div>
                                        <div className="grid gap-2">
                                            <Label htmlFor={`storageDays-${nvr.id}`}>Days of Storage</Label>
                                            <Input id={`storageDays-${nvr.id}`} type="number" value={nvr.storageDays} onChange={(e) => updateNvrState(nvr.id, { storageDays: e.target.value === '' ? '' : Number(e.target.value) })} min="1"/>
                                        </div>
                                    </div>
                                     <div className="flex items-center gap-2">
                                        <Button onClick={() => calculateStorage(nvr.id)}>
                                            <Calculator className="mr-2 h-4 w-4" /> Calculate Storage
                                        </Button>
                                    </div>
                                </CardContent>
                                {nvr.totalStorageTB > 0 && (
                                <CardFooter className="flex flex-col items-start gap-4 border-t pt-6">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-lg font-bold">Calculation Results for {nvr.name}</h3>
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                                                </TooltipTrigger>
                                                <TooltipContent className="max-w-xs">
                                                    <p className="text-xs">Formula: ((kbps * 1000 / 8) * 3600 * Hours * Days) / 10^12. Drive results follow Decimal Terabyte standard.</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-lg border p-4 w-full bg-muted/10">
                                        <div>
                                            <p className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Total Cameras</p>
                                            <p className="text-2xl font-bold">{nvr.cameraConfigs.reduce((acc, config) => acc + (Number(config.cameras) || 0), 0)}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Net Data Weight</p>
                                            <p className="text-2xl font-bold">{nvr.totalStorageTB.toFixed(2)} TB</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] uppercase font-black text-muted-foreground tracking-widest">Recommended Raw Capacity</p>
                                            <p className="text-2xl font-bold text-primary">{nvr.usableStorageTB.toFixed(2)} TB</p>
                                            <p className="text-[9px] italic text-muted-foreground">(Incl. 10% system overhead)</p>
                                        </div>
                                    </div>
                                </CardFooter>
                                )}
                            </Card>
                        </TabsContent>
                    </Tabs>
                </TabsContent>
            ))}
        </Tabs>
    </div>
  );
}
