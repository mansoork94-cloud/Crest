'use client';

import { useState, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { ArrowLeft, Upload, Check, AlertCircle, FileText } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Camera, SiteDetail } from '@/lib/types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

interface RawCamera {
  name: string;
  ipAddress: string;
  level?: string;
  drawingNumber?: string;
  brand?: string;
  model?: string;
  nvr?: string;
  frameRate?: number;
  bitrate?: number;
  encoding?: string;
  resolution?: string;
  location?: string;
  username?: string;
  password?: string;
}

export default function ImportCamerasPage() {
  const router = useRouter();
  const params = useParams<{ siteDetailId: string }>();
  const { siteDetailId } = params;
  const firestore = useFirestore();
  const { toast } = useToast();

  const [importing, setImporting] = useState(false);
  const [parsedCameras, setParsedCameras] = useState<RawCamera[]>([]);
  const [error, setError] = useState<string | null>(null);

  const siteDetailRef = useMemoFirebase(() => (firestore ? doc(firestore, 'siteDetails', siteDetailId) : null), [firestore, siteDetailId]);
  const { data: siteDetail } = useDoc<SiteDetail>(siteDetailRef);

  const camerasCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'siteDetails', siteDetailId, 'cameras');
  }, [firestore, siteDetailId]);
  const { data: existingCameras } = useCollection<Camera>(camerasCollectionRef);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'text/csv' && !file.name.endsWith('.csv')) {
      setError('Please upload a valid CSV file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      parseCSV(text);
    };
    reader.onerror = () => {
      setError('Failed to read the file.');
    };
    reader.readAsText(file);
  };

  const parseCSV = (text: string) => {
    setError(null);
    try {
      const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
      if (lines.length < 2) {
        setError('The CSV file is empty or missing data.');
        return;
      }

      const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
      const cameras: RawCamera[] = [];

      // Expected headers mapping
      const headerMap: Record<string, keyof RawCamera> = {
        'name': 'name',
        'ip address': 'ipAddress',
        'ip': 'ipAddress',
        'level': 'level',
        'drawing number': 'drawingNumber',
        'drawing no': 'drawingNumber',
        'brand': 'brand',
        'model': 'model',
        'nvr': 'nvr',
        'frame rate': 'frameRate',
        'bitrate': 'bitrate',
        'encoding': 'encoding',
        'resolution': 'resolution',
        'location': 'location',
        'username': 'username',
        'password': 'password',
      };

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.trim());
        const camera: any = {};
        
        headers.forEach((header, index) => {
          const field = headerMap[header];
          if (field) {
            let value: any = values[index];
            if (field === 'frameRate' || field === 'bitrate') {
              const num = value ? parseInt(value, 10) : NaN;
              if (!isNaN(num)) {
                camera[field] = num;
              }
            } else if (value !== undefined && value !== '') {
              camera[field] = value;
            }
          }
        });

        if (camera.name) {
          cameras.push(camera as RawCamera);
        }
      }

      if (cameras.length === 0) {
        setError('No valid camera data found in the CSV. Ensure the "Name" column is present.');
      } else {
        setParsedCameras(cameras);
      }
    } catch (e) {
      console.error(e);
      setError('An error occurred while parsing the CSV file.');
    }
  };

  const handleImport = async () => {
    if (!firestore || !camerasCollectionRef || parsedCameras.length === 0) return;

    setImporting(true);
    const batch = writeBatch(firestore);
    
    // Check for duplicates within the site
    const existingNames = new Set(existingCameras?.map(c => c.name.toLowerCase()) || []);
    const existingIps = new Set(existingCameras?.map(c => c.ipAddress.toLowerCase()) || []);
    
    const duplicates: string[] = [];
    const newCamerasToBatch: RawCamera[] = [];

    parsedCameras.forEach(cam => {
      const isDuplicateName = existingNames.has(cam.name.toLowerCase());
      const isDuplicateIp = cam.ipAddress && existingIps.has(cam.ipAddress.toLowerCase());

      if (isDuplicateName || isDuplicateIp) {
        duplicates.push(cam.name);
      } else {
        const newDocRef = doc(camerasCollectionRef);
        
        // Remove undefined fields to prevent FirebaseError
        const dataToSave = Object.fromEntries(
          Object.entries(cam).filter(([_, v]) => v !== undefined)
        );
        
        batch.set(newDocRef, dataToSave);
        newCamerasToBatch.push(cam);
        
        // Add to local sets to handle duplicates within the import file itself
        existingNames.add(cam.name.toLowerCase());
        if (cam.ipAddress) existingIps.add(cam.ipAddress.toLowerCase());
      }
    });

    if (newCamerasToBatch.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Import Failed',
        description: 'All cameras in the file already exist at this site.',
      });
      setImporting(false);
      return;
    }

    try {
      await batch.commit();
      
      let description = `${newCamerasToBatch.length} camera(s) imported successfully.`;
      if (duplicates.length > 0) {
        description += ` ${duplicates.length} duplicate(s) were skipped.`;
      }

      toast({
        title: 'Import Complete',
        description,
      });
      router.push(`/site-details/${siteDetailId}?tab=cameras`);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Import Error',
        description: error.message,
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto">
      <Button variant="ghost" asChild className="mb-6">
        <Link href={`/site-details/${siteDetailId}?tab=cameras`}>
          <ArrowLeft />
          Back to Site
        </Link>
      </Button>

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-6 w-6" />
              Import Cameras via CSV
            </CardTitle>
            <CardDescription>
              Upload a CSV file to add multiple cameras to {siteDetail?.name || 'this site'}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="bg-muted/50 p-4 rounded-lg border border-dashed text-center">
              <div className="flex flex-col items-center gap-2">
                <FileText className="h-10 w-10 text-muted-foreground" />
                <p className="text-sm font-medium">Select a CSV file to begin</p>
                <p className="text-xs text-muted-foreground">Headers should include: Name, IP Address, Brand, Model, etc.</p>
                <Input
                  type="file"
                  accept=".csv"
                  onChange={handleFileUpload}
                  className="max-w-xs mt-2"
                />
              </div>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {parsedCameras.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Preview ({parsedCameras.length} cameras found)</h3>
                  <Button onClick={handleImport} disabled={importing}>
                    {importing ? 'Importing...' : 'Save All Cameras'}
                  </Button>
                </div>
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>IP Address</TableHead>
                        <TableHead>Brand</TableHead>
                        <TableHead>Model</TableHead>
                        <TableHead>NVR</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {parsedCameras.slice(0, 10).map((cam, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium">{cam.name}</TableCell>
                          <TableCell>{cam.ipAddress}</TableCell>
                          <TableCell>{cam.brand || '-'}</TableCell>
                          <TableCell>{cam.model || '-'}</TableCell>
                          <TableCell>{cam.nvr || '-'}</TableCell>
                        </TableRow>
                      ))}
                      {parsedCameras.length > 10 && (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center text-muted-foreground italic">
                            ... and {parsedCameras.length - 10} more rows
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="bg-muted/30 border-t p-4 flex flex-col items-start gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Example Header Format:</p>
            <code className="text-xs bg-background p-2 rounded block w-full border">
              Name, IP Address, Level, Drawing Number, Brand, Model, NVR, Frame Rate, Bitrate, Encoding, Resolution, Location, Username, Password
            </code>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
