'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Calculator } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export default function CctvCalculatorPage() {
  const [cameraType, setCameraType] = useState<string>('Identification');
  const [videoStandard, setVideoStandard] = useState<string>('PAL');
  const [compression, setCompression] = useState<string>('H.265');
  const [cameras, setCameras] = useState<number>(1);
  const [bitrate, setBitrate] = useState<number>(2048); // kbps
  const [recordingHours, setRecordingHours] = useState<number>(24);
  const [frameRate, setFrameRate] = useState<number>(25);
  const [resolution, setResolution] = useState<string>('1920x1080');
  
  // For storage calculation
  const [storageDays, setStorageDays] = useState<number>(30);
  const [totalStorageTB, setTotalStorageTB] = useState<number>(0);
  const [usableStorageTB, setUsableStorageTB] = useState<number>(0);
  
  // For days calculation
  const [availableStorage, setAvailableStorage] = useState<number>(1);
  const [calculatedDays, setCalculatedDays] = useState<number>(0);

  const resolutionOptions = [
    { value: '1280x720', label: '720p HD (1.0 MP)' },
    { value: '1920x1080', label: '1080p Full HD (2.1 MP)' },
    { value: '2560x1440', label: '1440p QHD (3.7 MP)' },
    { value: '3840x2160', label: '4K UHD (8.3 MP)' },
    { value: '4096x2160', label: 'DCI 4K (8.8 MP)' },
  ];

  const cameraTypeOptions = ["Identification", "Recognition", "Detection", "Vehicle view", "Client purpose"];

  const calculateStorage = () => {
    if (bitrate > 0 && recordingHours > 0) {
      const kbpsToTbPerDay = (bitrate / 8 * 3600 * recordingHours) / (1024 * 1024 * 1024);
      const totalTb = kbpsToTbPerDay * cameras * storageDays;
      const usableTb = totalTb / 0.9; // Assuming 10% overhead/formatting loss
      
      setTotalStorageTB(totalTb);
      setUsableStorageTB(usableTb);
      setCalculatedDays(0); // Reset other calc
    } else {
        setTotalStorageTB(0);
        setUsableStorageTB(0);
    }
  };

  const calculateDays = () => {
    if (bitrate > 0 && recordingHours > 0 && cameras > 0 && availableStorage > 0) {
      const kbpsToTbPerDayPerCamera = (bitrate / 8 * 3600 * recordingHours) / (1024 * 1024 * 1024);
      const usableStorage = availableStorage * 0.9;
      const days = usableStorage / (kbpsToTbPerDayPerCamera * cameras);
      setCalculatedDays(days);
      setTotalStorageTB(0); // Reset other calc
      setUsableStorageTB(0);
    } else {
      setCalculatedDays(0);
    }
  };
  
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
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 items-end">
                                <div className="grid gap-2">
                                    <Label htmlFor="cameraType">Camera Type</Label>
                                    <Select value={cameraType} onValueChange={setCameraType}>
                                      <SelectTrigger id="cameraType">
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
                                    <Label htmlFor="cameras">Number of Cameras</Label>
                                    <Input
                                    id="cameras"
                                    type="number"
                                    value={cameras}
                                    onChange={(e) => setCameras(Number(e.target.value))}
                                    min="1"
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="videoStandard">Video Standard</Label>
                                    <Select value={videoStandard} onValueChange={setVideoStandard}>
                                    <SelectTrigger id="videoStandard">
                                        <SelectValue placeholder="Select standard" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="PAL">PAL</SelectItem>
                                        <SelectItem value="NTSC">NTSC</SelectItem>
                                    </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="compression">Compression</Label>
                                    <Select value={compression} onValueChange={setCompression}>
                                    <SelectTrigger id="compression">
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
                                    <Label htmlFor="bitrate">Bitrate (kbps) per camera</Label>
                                    <Input
                                    id="bitrate"
                                    type="number"
                                    value={bitrate}
                                    onChange={(e) => setBitrate(Number(e.target.value))}
                                    min="1"
                                    step="128"
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="frameRate">Frame Rate (fps)</Label>
                                    <Input
                                    id="frameRate"
                                    type="number"
                                    value={frameRate}
                                    onChange={(e) => setFrameRate(Number(e.target.value))}
                                    min="1"
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="resolution">Resolution</Label>
                                    <Select value={resolution} onValueChange={setResolution}>
                                    <SelectTrigger id="resolution">
                                        <SelectValue placeholder="Select resolution" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {resolutionOptions.map(option => (
                                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 items-end">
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
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 items-end">
                                <div className="grid gap-2">
                                    <Label htmlFor="cameraType2">Camera Type</Label>
                                    <Select value={cameraType} onValueChange={setCameraType}>
                                      <SelectTrigger id="cameraType2">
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
                                    <Label htmlFor="cameras2">Number of Cameras</Label>
                                    <Input
                                    id="cameras2"
                                    type="number"
                                    value={cameras}
                                    onChange={(e) => setCameras(Number(e.target.value))}
                                    min="1"
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="videoStandard2">Video Standard</Label>
                                    <Select value={videoStandard} onValueChange={setVideoStandard}>
                                    <SelectTrigger id="videoStandard2">
                                        <SelectValue placeholder="Select standard" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="PAL">PAL</SelectItem>
                                        <SelectItem value="NTSC">NTSC</SelectItem>
                                    </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="compression2">Compression</Label>
                                    <Select value={compression} onValueChange={setCompression}>
                                    <SelectTrigger id="compression2">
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
                                    <Label htmlFor="bitrate2">Bitrate (kbps) per camera</Label>
                                    <Input
                                    id="bitrate2"
                                    type="number"
                                    value={bitrate}
                                    onChange={(e) => setBitrate(Number(e.target.value))}
                                    min="1"
                                    step="128"
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="frameRate2">Frame Rate (fps)</Label>
                                    <Input
                                    id="frameRate2"
                                    type="number"
                                    value={frameRate}
                                    onChange={(e) => setFrameRate(Number(e.target.value))}
                                    min="1"
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="resolution2">Resolution</Label>
                                    <Select value={resolution} onValueChange={setResolution}>
                                    <SelectTrigger id="resolution2">
                                        <SelectValue placeholder="Select resolution" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {resolutionOptions.map(option => (
                                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 items-end">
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
