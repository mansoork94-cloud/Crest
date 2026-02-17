'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Calculator, PlusCircle, Trash2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type CameraConfig = {
  id: string;
  cameraType: string;
  cameras: number;
  videoStandard: string;
  compression: string;
  bitrate: number;
  frameRate: number;
  resolution: string;
};

export default function CctvCalculatorPage() {
  const [cameraConfigs, setCameraConfigs] = useState<CameraConfig[]>([
    {
      id: `cam-${Date.now()}`,
      cameraType: 'Identification',
      cameras: 1,
      videoStandard: 'PAL',
      compression: 'H.265',
      bitrate: 2048,
      frameRate: 25,
      resolution: '1920x1080',
    },
  ]);
  
  // For storage calculation
  const [storageDays, setStorageDays] = useState<number>(30);
  const [totalStorageTB, setTotalStorageTB] = useState<number>(0);
  const [usableStorageTB, setUsableStorageTB] = useState<number>(0);
  
  // For days calculation
  const [availableStorage, setAvailableStorage] = useState<number>(1);
  const [calculatedDays, setCalculatedDays] = useState<number>(0);

  // Common field
  const [recordingHours, setRecordingHours] = useState<number>(24);

  const resolutionOptions = [
    { value: '1280x720', label: '720p HD (1.0 MP)' },
    { value: '1920x1080', label: '1080p Full HD (2.1 MP)' },
    { value: '2560x1440', label: '1440p QHD (3.7 MP)' },
    { value: '3840x2160', label: '4K UHD (8.3 MP)' },
    { value: '4096x2160', label: 'DCI 4K (8.8 MP)' },
  ];

  const cameraTypeOptions = ["Identification", "Recognition", "Detection", "Vehicle view", "Client purpose"];

  const handleConfigChange = (id: string, field: keyof CameraConfig, value: string | number) => {
    setCameraConfigs(configs => configs.map(config => 
      config.id === id ? { ...config, [field]: value } : config
    ));
  };

  const addCameraConfigRow = () => {
    setCameraConfigs(configs => [
      ...configs,
      {
        id: `cam-${Date.now()}-${Math.random()}`,
        cameraType: 'Identification',
        cameras: 1,
        videoStandard: 'PAL',
        compression: 'H.265',
        bitrate: 2048,
        frameRate: 25,
        resolution: '1920x1080',
      },
    ]);
  };

  const removeCameraConfigRow = (id: string) => {
    if (cameraConfigs.length > 1) {
      setCameraConfigs(configs => configs.filter(config => config.id !== id));
    }
  };

  const calculateStorage = () => {
    const totalKbps = cameraConfigs.reduce((acc, config) => {
      return acc + (Number(config.cameras) * Number(config.bitrate));
    }, 0);

    if (totalKbps > 0 && recordingHours > 0) {
      const kbpsToTbPerDay = (totalKbps / 8 * 3600 * recordingHours) / (1024 * 1024 * 1024);
      const totalTb = kbpsToTbPerDay * storageDays;
      const usableTb = totalTb / 0.9;
      
      setTotalStorageTB(totalTb);
      setUsableStorageTB(usableTb);
      setCalculatedDays(0);
    } else {
      setTotalStorageTB(0);
      setUsableStorageTB(0);
    }
  };

  const calculateDays = () => {
    const totalKbps = cameraConfigs.reduce((acc, config) => {
      return acc + (Number(config.cameras) * Number(config.bitrate));
    }, 0);

    if (totalKbps > 0 && recordingHours > 0 && availableStorage > 0) {
      const kbpsToTbPerDay = (totalKbps / 8 * 3600 * recordingHours) / (1024 * 1024 * 1024);
      if (kbpsToTbPerDay > 0) {
        const usableStorage = availableStorage * 0.9;
        const days = usableStorage / kbpsToTbPerDay;
        setCalculatedDays(days);
      } else {
        setCalculatedDays(0);
      }
      setTotalStorageTB(0);
      setUsableStorageTB(0);
    } else {
      setCalculatedDays(0);
    }
  };
  
  const renderCameraConfigRows = () => (
    <div className="space-y-4">
      {cameraConfigs.map((config, index) => (
        <div key={config.id} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-9 gap-4 items-end relative pt-12 lg:pt-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => removeCameraConfigRow(config.id)}
            className="absolute top-1 right-1 lg:hidden"
            disabled={cameraConfigs.length === 1}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
          <div className="grid gap-2 lg:col-span-2">
            {index === 0 && <Label htmlFor={`cameraType-${config.id}`}>Camera Type</Label>}
            <Select value={config.cameraType} onValueChange={(value) => handleConfigChange(config.id, 'cameraType', value)}>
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
              onChange={(e) => handleConfigChange(config.id, 'cameras', Number(e.target.value))}
              min="1"
            />
          </div>
          <div className="grid gap-2">
            {index === 0 && <Label htmlFor={`videoStandard-${config.id}`}>Video Standard</Label>}
            <Select value={config.videoStandard} onValueChange={(value) => handleConfigChange(config.id, 'videoStandard', value)}>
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
            <Select value={config.compression} onValueChange={(value) => handleConfigChange(config.id, 'compression', value)}>
              <SelectTrigger id={`compression-${config.id}`}>
                <SelectValue placeholder="Select compression" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="H.264">H.264</SelectItem>
                <SelectItem value="H.265">H.265</SelectItem>
                <SelectItem value="H.265+">H.265+</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            {index === 0 && <Label htmlFor={`bitrate-${config.id}`}>Bitrate (kbps)</Label>}
            <Input
              id={`bitrate-${config.id}`}
              type="number"
              value={config.bitrate}
              onChange={(e) => handleConfigChange(config.id, 'bitrate', Number(e.target.value))}
              min="1"
              step="128"
            />
          </div>
          <div className="grid gap-2">
            {index === 0 && <Label htmlFor={`frameRate-${config.id}`}>Frame Rate (fps)</Label>}
            <Input
              id={`frameRate-${config.id}`}
              type="number"
              value={config.frameRate}
              onChange={(e) => handleConfigChange(config.id, 'frameRate', Number(e.target.value))}
              min="1"
            />
          </div>
          <div className="grid gap-2">
            {index === 0 && <Label htmlFor={`resolution-${config.id}`}>Resolution</Label>}
            <Select value={config.resolution} onValueChange={(value) => handleConfigChange(config.id, 'resolution', value)}>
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
          <div className="hidden lg:flex justify-end">
            <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeCameraConfigRow(config.id)}
                disabled={cameraConfigs.length === 1}
            >
                <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" onClick={addCameraConfigRow}>
        <PlusCircle className="mr-2 h-4 w-4" /> Add Camera Row
      </Button>
    </div>
  );

  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">CCTV Disk Calculator</h1>
        <Tabs defaultValue="storage" className="w-full">
            <div className="flex justify-center">
                <TabsList className="grid w-full max-w-md grid-cols-2 mb-4">
                    <TabsTrigger value="storage">Calculate Storage</TabsTrigger>
                    <TabsTrigger value="days">Calculate Recording Days</TabsTrigger>
                </TabsList>
            </div>

            <TabsContent value="storage">
                <Card>
                    <CardHeader>
                        <CardTitle>Calculate Storage Needed</CardTitle>
                        <CardDescription>
                            Estimate the required storage for your CCTV system based on your configuration.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {renderCameraConfigRows()}
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
                            <div className="grid gap-2">
                                <Label htmlFor="recordingHours">Recording Hours per Day</Label>
                                <Input
                                id="recordingHours"
                                type="number"
                                value={recordingHours}
                                onChange={(e) => setRecordingHours(Number(e.target.value))}
                                max="24"
                                min="1"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="storageDays">Days of Storage</Label>
                                <Input id="storageDays" type="number" value={storageDays} onChange={(e) => setStorageDays(Number(e.target.value))} min="1"/>
                            </div>
                        </div>
                        <Button onClick={calculateStorage}>
                            <Calculator className="mr-2 h-4 w-4" /> Calculate Storage
                        </Button>
                    </CardContent>
                    {totalStorageTB > 0 && (
                    <CardFooter className="flex flex-col items-start gap-4 border-t pt-6">
                        <h3 className="text-lg font-semibold">Calculation Results</h3>
                        <div className="grid grid-cols-2 gap-4 rounded-lg border p-4 w-full md:w-1/2">
                            <div>
                                <p className="text-sm text-muted-foreground">Required Net Storage</p>
                                <p className="text-2xl font-bold">{totalStorageTB.toFixed(2)} TB</p>
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground">Recommended Total Storage</p>
                                <p className="text-2xl font-bold">{usableStorageTB.toFixed(2)} TB</p>
                                <p className="text-xs text-muted-foreground">(accounts for ~10% formatting overhead)</p>
                            </div>
                        </div>
                    </CardFooter>
                    )}
                </Card>
            </TabsContent>
            <TabsContent value="days">
                <Card>
                    <CardHeader>
                        <CardTitle>Calculate Recording Days</CardTitle>
                        <CardDescription>
                            Estimate how many days of footage you can store with your available disk space.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {renderCameraConfigRows()}
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
                            <div className="grid gap-2">
                                <Label htmlFor="recordingHours2">Recording Hours per Day</Label>
                                <Input
                                id="recordingHours2"
                                type="number"
                                value={recordingHours}
                                onChange={(e) => setRecordingHours(Number(e.target.value))}
                                max="24"
                                min="1"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="availableStorage">Available Storage (TB)</Label>
                                <Input id="availableStorage" type="number" value={availableStorage} onChange={(e) => setAvailableStorage(Number(e.target.value))} min="0.1" step="0.1"/>
                            </div>
                        </div>
                        <Button onClick={calculateDays}>
                            <Calculator className="mr-2 h-4 w-4" /> Calculate Days
                        </Button>
                    </CardContent>
                    {calculatedDays > 0 && (
                    <CardFooter className="flex flex-col items-start gap-4 border-t pt-6">
                        <h3 className="text-lg font-semibold">Calculation Results</h3>
                        <div className="rounded-lg border p-4">
                            <p className="text-sm text-muted-foreground">Estimated Recording Days</p>
                            <p className="text-2xl font-bold">{calculatedDays.toFixed(1)} Days</p>
                            <p className="text-xs text-muted-foreground">(assumes 90% usable disk space)</p>
                        </div>
                    </CardFooter>
                    )}
                </Card>
            </TabsContent>
        </Tabs>
    </div>
  );
}
