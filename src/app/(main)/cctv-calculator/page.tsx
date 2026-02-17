'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Calculator } from 'lucide-react';

export default function CctvCalculatorPage() {
  const [cameras, setCameras] = useState<number>(1);
  const [bitrate, setBitrate] = useState<number>(2048); // kbps
  const [recordingHours, setRecordingHours] = useState<number>(24);
  const [storageDays, setStorageDays] = useState<number>(30);
  
  const [totalStorageTB, setTotalStorageTB] = useState<number>(0);
  const [usableStorageTB, setUsableStorageTB] = useState<number>(0);

  const calculateStorage = () => {
    // Bitrate (kbps) to TB per day for one camera
    if (bitrate > 0 && recordingHours > 0) {
      const kbpsToTbPerDay = (bitrate / 8 * 3600 * recordingHours) / (1024 * 1024 * 1024);
      const totalTb = kbpsToTbPerDay * cameras * storageDays;
      const usableTb = totalTb / 0.9; // Assuming 10% overhead/formatting loss
      
      setTotalStorageTB(totalTb);
      setUsableStorageTB(usableTb);
    } else {
        setTotalStorageTB(0);
        setUsableStorageTB(0);
    }
  };

  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">CCTV Disk Calculator</h1>
      <Card>
        <CardHeader>
          <CardTitle>Storage Calculation</CardTitle>
          <CardDescription>
            Estimate the required storage for your CCTV system based on your configuration.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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
              <Input
                id="storageDays"
                type="number"
                value={storageDays}
                onChange={(e) => setStorageDays(Number(e.target.value))}
                min="1"
              />
            </div>
          </div>
          <Button onClick={calculateStorage}>
            <Calculator className="mr-2 h-4 w-4" />
            Calculate Storage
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
    </div>
  );
}
