'use client';

import { useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { collection, doc } from 'firebase/firestore';
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  HardDrive,
  Loader2,
  Server,
  Upload,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import type { SiteDetail, NVR } from '@/lib/types';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

interface ParsedNvrRow {
  nvrNumber: string;
  ipAddress: string;
  brand?: string;
  model?: string;
  totalChannels?: number | null;
  firmwareVersion?: string;
  username?: string;
  password?: string;
  hdds?: Array<{ size: string; count: number }>;
}

export default function ImportNvrsPage() {
  const params = useParams<{ siteDetailId: string }>();
  const { siteDetailId } = params;
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileName, setFileName] = useState<string>('');
  const [isParsing, setIsParsing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [parsedNvrs, setParsedNvrs] = useState<ParsedNvrRow[]>([]);
  const [selectedRows, setSelectedRows] = useState<Record<number, boolean>>({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const siteDetailRef = useMemoFirebase(() => {
    if (!firestore || !siteDetailId) return null;
    return doc(firestore, 'siteDetails', siteDetailId);
  }, [firestore, siteDetailId]);
  const { data: siteDetail } = useDoc<SiteDetail>(siteDetailRef);

  const nvrsRef = useMemoFirebase(() => {
    if (!siteDetailRef) return null;
    return collection(siteDetailRef, 'nvrs');
  }, [siteDetailRef]);
  const { data: existingNvrs } = useCollection<NVR>(nvrsRef);

  const existingKeys = useMemo(() => {
    const keys = new Set<string>();
    (existingNvrs || []).forEach((n) => {
      if (n.nvrNumber) keys.add(`num:${n.nvrNumber.trim().toLowerCase()}`);
      if (n.ipAddress && n.ipAddress !== '0.0.0.0') keys.add(`ip:${n.ipAddress.trim().toLowerCase()}`);
    });
    return keys;
  }, [existingNvrs]);

  const isDuplicateRow = (nvr: ParsedNvrRow) => {
    const numKey = nvr.nvrNumber ? `num:${nvr.nvrNumber.trim().toLowerCase()}` : '';
    const ipKey = nvr.ipAddress && nvr.ipAddress !== '0.0.0.0' ? `ip:${nvr.ipAddress.trim().toLowerCase()}` : '';
    return Boolean((numKey && existingKeys.has(numKey)) || (ipKey && existingKeys.has(ipKey)));
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await fetch('/api/site-details/import?template=nvrs-xlsx');
      if (!res.ok) throw new Error('Failed to download template');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'crest-nvrs-template.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Template Download Failed',
        description: err?.message || 'Could not download NVR template.',
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      toast({
        variant: 'destructive',
        title: 'Excel File Required',
        description: 'Only Excel files (.xlsx or .xls) are supported. Please download and use the Excel template.',
      });
      e.target.value = '';
      return;
    }
    setFileName(file.name);
    setIsParsing(true);
    setParsedNvrs([]);
    setSelectedRows({});

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mode', 'nvrs');

      const res = await fetch('/api/site-details/import', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to parse uploaded file');
      }

      const nvrs: ParsedNvrRow[] = Array.isArray(json?.nvrs) ? json.nvrs : [];
      setParsedNvrs(nvrs);

      const initialSelection: Record<number, boolean> = {};
      nvrs.forEach((nvr, idx) => {
        initialSelection[idx] = skipDuplicates ? !isDuplicateRow(nvr) : true;
      });
      setSelectedRows(initialSelection);

      if (nvrs.length === 0) {
        toast({
          variant: 'destructive',
          title: 'No NVRs Found',
          description:
            'Could not detect NVR rows in this file. Ensure columns include NVR Number / Name and IP Address, or use the Excel template.',
        });
      } else {
        toast({
          title: 'File Parsed',
          description: `Detected ${nvrs.length} NVR record(s) from ${file.name}.`,
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Import Parse Error',
        description: err?.message || 'Unable to read the selected file.',
      });
    } finally {
      setIsParsing(false);
    }
  };

  const selectedIndices = useMemo(
    () =>
      parsedNvrs
        .map((_, idx) => idx)
        .filter((idx) => {
          if (!selectedRows[idx]) return false;
          if (skipDuplicates && isDuplicateRow(parsedNvrs[idx])) return false;
          return true;
        }),
    [parsedNvrs, selectedRows, skipDuplicates, existingKeys]
  );

  const toggleAll = (checked: boolean) => {
    const next: Record<number, boolean> = {};
    parsedNvrs.forEach((_, idx) => {
      next[idx] = checked;
    });
    setSelectedRows(next);
  };

  const handleCommit = async () => {
    const nvrsToImport = selectedIndices.map((idx) => parsedNvrs[idx]);
    if (nvrsToImport.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Nothing Selected',
        description: 'Select at least one non-duplicate NVR row to import.',
      });
      return;
    }

    setIsCommitting(true);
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
              clientName: siteDetail?.clientName || 'Client',
              nvrs: nvrsToImport,
              cameras: [],
              otherDevices: [],
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to save imported NVRs');
      }

      toast({
        title: 'NVRs Imported',
        description: `Successfully imported ${json.importedNvrs ?? nvrsToImport.length} NVR(s) into ${siteDetail?.name || 'this site'}.`,
      });
      router.push(`/site-details/${siteDetailId}`);
      router.refresh();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Import Failed',
        description: err?.message || 'Could not import NVRs.',
      });
    } finally {
      setIsCommitting(false);
    }
  };

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Import NVRs"
        subtitle={`${siteDetail?.name || 'Site Details'} • Upload Excel (.xlsx / .xls)`}
        badge={parsedNvrs.length > 0 ? `${selectedIndices.length} of ${parsedNvrs.length} Selected` : (siteDetail?.name || 'Excel Only')}
        icon={<Upload className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              asChild
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5"
            >
              <Link href={`/site-details/${siteDetailId}`}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Site Detail
              </Link>
            </Button>
            <Button
              type="button"
              onClick={handleDownloadTemplate}
              className="bg-white text-[#1d442d] hover:bg-emerald-50 rounded-xl h-9 px-3.5 text-xs font-bold shadow-xs gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              Download Excel Template
            </Button>
          </>
        }
      />

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <CardTitle className="text-base font-bold text-[#1d442d] flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#52ab76]" />
            Select NVR Schedule File
          </CardTitle>
          <CardDescription className="text-xs">
            Supports Excel files (.xlsx, .xls) with NVR Number, IP Address, Brand, Model, Channels, Firmware, Username,
            Password, and HDDs columns.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isParsing || isCommitting}
              className="bg-[#52ab76] hover:bg-[#439663] text-white gap-2"
            >
              {isParsing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {isParsing ? 'Parsing Excel...' : 'Choose Excel File'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleDownloadTemplate}
              className="border-emerald-200 text-[#1d442d] hover:bg-emerald-50 gap-2"
            >
              <Download className="h-4 w-4 text-[#52ab76]" />
              Download Excel Template
            </Button>
            {fileName && <span className="text-sm text-gray-700 font-medium">{fileName}</span>}
          </div>
        </CardContent>
      </Card>

      {parsedNvrs.length > 0 && (
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 flex flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Server className="h-4 w-4 text-[#52ab76]" />
                Preview Parsed NVRs ({selectedIndices.length} of {parsedNvrs.length} selected)
              </CardTitle>
              <CardDescription className="text-xs">
                Review detected NVRs below before importing them to this site.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                <Checkbox
                  checked={skipDuplicates}
                  onCheckedChange={(val) => setSkipDuplicates(Boolean(val))}
                />
                Skip duplicates (by NVR No / IP)
              </label>
              <Button
                onClick={handleCommit}
                disabled={isCommitting || selectedIndices.length === 0}
                className="bg-[#52ab76] hover:bg-[#439663] text-white gap-2 rounded-lg h-9 text-xs font-bold"
              >
                {isCommitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Import {selectedIndices.length} NVR{selectedIndices.length === 1 ? '' : 's'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <div className="rounded-xl border border-gray-100 overflow-x-auto">
              <Table>
                <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                  <TableRow className="hover:bg-transparent border-none">
                    <TableHead className="w-10 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                      <Checkbox
                        checked={parsedNvrs.length > 0 && parsedNvrs.every((_, idx) => Boolean(selectedRows[idx]))}
                        onCheckedChange={(val) => toggleAll(Boolean(val))}
                      />
                    </TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Status</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">NVR Number</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">IP Address</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Brand / Model</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Channels</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">HDDs</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Firmware</TableHead>
                    <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Username</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parsedNvrs.map((nvr, idx) => {
                    const dup = isDuplicateRow(nvr);
                    const disabled = skipDuplicates && dup;
                    const hddText =
                      nvr.hdds && nvr.hdds.length > 0
                        ? nvr.hdds.map((h) => `${h.size} x${h.count}`).join(', ')
                        : '—';
                    return (
                      <TableRow key={idx} className={disabled ? 'opacity-50' : undefined}>
                        <TableCell>
                          <Checkbox
                            disabled={disabled}
                            checked={!disabled && Boolean(selectedRows[idx])}
                            onCheckedChange={(val) =>
                              setSelectedRows((prev) => ({ ...prev, [idx]: Boolean(val) }))
                            }
                          />
                        </TableCell>
                        <TableCell>
                          {dup ? (
                            <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50 gap-1">
                              <AlertTriangle className="h-3 w-3" /> Duplicate
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-emerald-700 border-emerald-300 bg-emerald-50">
                              New
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-semibold">{nvr.nvrNumber}</TableCell>
                        <TableCell className="font-mono text-xs">{nvr.ipAddress}</TableCell>
                        <TableCell className="text-xs">
                          {[nvr.brand, nvr.model].filter(Boolean).join(' / ') || '—'}
                        </TableCell>
                        <TableCell>{nvr.totalChannels ?? '—'}</TableCell>
                        <TableCell className="text-xs">
                          <span className="inline-flex items-center gap-1">
                            <HardDrive className="h-3 w-3 text-gray-400" />
                            {hddText}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs">{nvr.firmwareVersion || '—'}</TableCell>
                        <TableCell className="text-xs">{nvr.username || '—'}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
