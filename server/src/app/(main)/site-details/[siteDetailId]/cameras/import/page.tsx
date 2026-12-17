'use client';

import { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { ArrowLeft, Upload, AlertCircle, FileSpreadsheet, Download, Loader2, FileText } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Camera, SiteDetail } from '@/lib/types';
import type { ParsedCameraImport } from '@/app/api/site-details/import/route';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

export default function ImportCamerasPage() {
  const router = useRouter();
  const params = useParams<{ siteDetailId: string }>();
  const { siteDetailId } = params;
  const firestore = useFirestore();
  const { toast } = useToast();

  const [fileName, setFileName] = useState<string>('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [parsedCameras, setParsedCameras] = useState<ParsedCameraImport[]>([]);
  const [error, setError] = useState<string | null>(null);

  const siteDetailRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'siteDetails', siteDetailId) : null),
    [firestore, siteDetailId]
  );
  const { data: siteDetail } = useDoc<SiteDetail>(siteDetailRef);

  const camerasCollectionRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'siteDetails', siteDetailId, 'cameras');
  }, [firestore, siteDetailId]);
  const { data: existingCameras } = useCollection<Camera>(camerasCollectionRef);

  const handleDownloadTemplate = async () => {
    try {
      const res = await fetch('/api/site-details/import?template=cameras-xlsx');
      if (!res.ok) throw new Error('Failed to download template');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'crest-cameras-template.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Template Download Failed',
        description: err?.message || 'Could not download Cameras Excel template.',
      });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      setError('Only Excel files (.xlsx or .xls) are supported. Please download and use the Excel template.');
      e.target.value = '';
      return;
    }

    setFileName(file.name);
    setError(null);
    setParsedCameras([]);
    setParsing(true);

    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mode', 'cameras');
      const res = await fetch('/api/site-details/import', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Could not parse the uploaded file.');
      }
      const cams: ParsedCameraImport[] = Array.isArray(json.cameras) ? json.cameras : [];
      if (cams.length === 0) {
        setError('No camera rows found. Ensure your Excel sheet includes Name and IP Address columns.');
      } else {
        setParsedCameras(cams);
      }
    } catch (err: any) {
      setError(err?.message || 'An error occurred while parsing the file.');
    } finally {
      setParsing(false);
    }
  };

  const handleImport = async () => {
    if (parsedCameras.length === 0) return;

    setImporting(true);
    const existingNames = new Set(existingCameras?.map((c) => c.name.toLowerCase()) || []);
    const existingIps = new Set(existingCameras?.map((c) => c.ipAddress.toLowerCase()) || []);

    const duplicates: string[] = [];
    const newCameras: ParsedCameraImport[] = [];

    for (const cam of parsedCameras) {
      const isDuplicateName = existingNames.has(cam.name.toLowerCase());
      const isDuplicateIp =
        cam.ipAddress && cam.ipAddress !== '0.0.0.0' && existingIps.has(cam.ipAddress.toLowerCase());

      if (isDuplicateName || isDuplicateIp) {
        duplicates.push(cam.name);
      } else {
        newCameras.push(cam);
        existingNames.add(cam.name.toLowerCase());
        if (cam.ipAddress) existingIps.add(cam.ipAddress.toLowerCase());
      }
    }

    if (newCameras.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Import Skipped',
        description: 'All cameras in the file already exist at this site.',
      });
      setImporting(false);
      return;
    }

    try {
      const res = await fetch('/api/site-details/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'commit',
          targetSiteDetailId: siteDetailId,
          sites: [
            {
              name: siteDetail?.name || 'Site',
              clientName: siteDetail?.clientName || '',
              nvrs: [],
              cameras: newCameras,
              otherDevices: [],
            },
          ],
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to save imported cameras.');
      }

      let description = `${newCameras.length} camera(s) imported successfully.`;
      if (duplicates.length > 0) {
        description += ` ${duplicates.length} duplicate(s) were skipped.`;
      }

      toast({
        title: 'Import Complete',
        description,
      });
      router.push(`/site-details/${siteDetailId}?tab=cameras`);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Import Error',
        description: err?.message || 'Failed to save imported cameras.',
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Import Cameras"
        subtitle={`Upload an Excel (.xlsx / .xls) file to add cameras to ${siteDetail?.name || 'this site'}.`}
        badge={parsedCameras.length > 0 ? `${parsedCameras.length} Detected` : (siteDetail?.name || 'Excel Only')}
        icon={<Upload className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => router.back()}
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Site Details
            </Button>
            <Button
              type="button"
              className="bg-white text-[#1d442d] hover:bg-emerald-50 rounded-xl h-9 px-3.5 text-xs font-bold shadow-xs gap-1.5"
              onClick={handleDownloadTemplate}
            >
              <Download className="h-3.5 w-3.5" />
              Download Excel Template
            </Button>
          </>
        }
      />

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d442d]">
              <FileSpreadsheet className="h-4 w-4 text-[#52ab76]" />
              Upload Camera Schedule (Excel Only)
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Supported columns for <strong>{siteDetail?.name || 'this site'}</strong>: Name, IP Address, Level, Drawing Number, Brand, Model, NVR, Frame Rate, Bitrate, Encoding, Resolution, Location, Username, Password.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 p-5">
          <div className="bg-emerald-50/40 p-5 rounded-xl border border-dashed border-emerald-200 text-center">
            <div className="flex flex-col items-center gap-2">
              <FileSpreadsheet className="h-9 w-9 text-[#52ab76]" />
              <p className="text-sm font-semibold text-gray-800">
                Select an Excel (.xlsx / .xls) file
              </p>
              <p className="text-xs text-gray-500">
                Columns: Name, IP Address, Level, Drawing Number, Brand, Model, NVR, Frame Rate, Bitrate, Encoding, Resolution, Location, Username, Password
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                <Input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleFileUpload}
                  disabled={parsing || importing}
                  className="max-w-xs bg-white text-xs cursor-pointer"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDownloadTemplate}
                  className="h-10 border-emerald-200 bg-white text-[#1d442d] hover:bg-emerald-50 text-xs font-semibold gap-1.5"
                >
                  <Download className="h-3.5 w-3.5 text-[#52ab76]" />
                  Download Template
                </Button>
              </div>
              {fileName && (
                <p className="text-xs text-gray-600 flex items-center gap-1 mt-1">
                  <FileText className="h-3.5 w-3.5" /> {fileName}
                </p>
              )}
            </div>
          </div>

          {parsing && (
            <div className="flex items-center justify-center gap-2 py-4 text-xs text-gray-600">
              <Loader2 className="h-4 w-4 animate-spin text-[#52ab76]" />
              Parsing cameras from file...
            </div>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Import Error</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {parsedCameras.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-900">
                  Preview ({parsedCameras.length} camera{parsedCameras.length === 1 ? '' : 's'} detected)
                </h3>
                <Button
                  onClick={handleImport}
                  disabled={importing}
                  className="bg-[#2e5b3e] hover:bg-[#234730] text-white text-xs font-bold h-9 px-4 rounded-lg"
                >
                  {importing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Importing...
                    </>
                  ) : (
                    `Save ${parsedCameras.length} Camera${parsedCameras.length === 1 ? '' : 's'}`
                  )}
                </Button>
              </div>
              <div className="rounded-xl border border-gray-100 overflow-hidden">
                <Table>
                  <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                    <TableRow className="hover:bg-transparent border-none">
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Name</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">IP Address</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Brand / Model</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">NVR</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Resolution</TableHead>
                      <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Username</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsedCameras.slice(0, 20).map((cam, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="text-xs font-semibold">{cam.name}</TableCell>
                        <TableCell className="text-xs font-mono">{cam.ipAddress}</TableCell>
                        <TableCell className="text-xs text-gray-600">
                          {[cam.brand, cam.model].filter(Boolean).join(' ') || '—'}
                        </TableCell>
                        <TableCell className="text-xs">{cam.nvr || '—'}</TableCell>
                        <TableCell className="text-xs">{cam.resolution || '—'}</TableCell>
                        <TableCell className="text-xs">{cam.username || '—'}</TableCell>
                      </TableRow>
                    ))}
                    {parsedCameras.length > 20 && (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-xs text-gray-500 italic">
                          ... and {parsedCameras.length - 20} more cameras
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>

        <CardFooter className="bg-gray-50/70 border-t p-4 flex flex-col items-start gap-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
            Supported Columns (Excel .xlsx / .xls):
          </p>
          <code className="text-xs bg-white p-2 rounded-lg block w-full border border-gray-200 text-gray-700">
            Name, IP Address, Level, Drawing Number, Brand, Model, NVR, Frame Rate, Bitrate, Encoding, Resolution, Location, Username, Password
          </code>
        </CardFooter>
      </Card>
    </div>
  );
}
