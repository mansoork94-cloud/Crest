'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Client } from '@/lib/types';
import type { ParsedSiteImport } from '@/app/api/site-details/import/route';
import { Download, FileSpreadsheet, FileText, Loader2, Upload } from 'lucide-react';

export function SiteDetailsImportDialog({
  open,
  onOpenChange,
  onImported,
  targetSiteDetailId,
  targetSiteName,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onImported: () => void;
  targetSiteDetailId?: string;
  targetSiteName?: string;
}) {
  const firestore = useFirestore();
  const { toast } = useToast();

  const clientsCol = useMemoFirebase(
    () => (firestore ? collection(firestore, 'clients') : null),
    [firestore]
  );
  const { data: clients } = useCollection<Client>(clientsCol);

  const [fileName, setFileName] = useState<string>('');
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [sites, setSites] = useState<ParsedSiteImport[]>([]);
  const [defaultClientId, setDefaultClientId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const resetState = () => {
    setFileName('');
    setSites([]);
    setError(null);
    setParsing(false);
    setCommitting(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setError(null);
    setSites([]);
    setParsing(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/site-details/import', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Could not parse the uploaded file.');
      }
      const parsed: ParsedSiteImport[] = Array.isArray(json.sites) ? json.sites : [];
      if (parsed.length === 0) {
        setError('No site records were detected in this file.');
      }
      setSites(parsed);
    } catch (err: any) {
      setError(err?.message || 'Failed to parse file.');
    } finally {
      setParsing(false);
    }
  };

  const handleCommit = async () => {
    if (sites.length === 0) return;
    setCommitting(true);
    try {
      const selectedClient = (clients || []).find((c) => c.id === defaultClientId);
      const res = await fetch('/api/site-details/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'commit',
          sites,
          targetSiteDetailId: targetSiteDetailId || '',
          defaultClientId: selectedClient?.id || '',
          defaultClientName: selectedClient?.name || '',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Import failed.');
      }
      toast({
        title: 'Site Details Imported',
        description: `Successfully imported ${json.createdCount || sites.length} site(s) with NVRs, cameras & devices.`,
      });
      resetState();
      onOpenChange(false);
      onImported();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Import Failed',
        description: err?.message || 'Could not save imported sites.',
      });
    } finally {
      setCommitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetState();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[#1d442d]">
            <Upload className="h-5 w-5 text-[#52ab76]" />
            Import Site Details (Word &amp; Excel)
          </DialogTitle>
          <DialogDescription className="text-xs">
            {targetSiteName
              ? <>Import NVRs (with IP &amp; credentials), Cameras, and Other Devices directly into <strong>{targetSiteName}</strong> from Word (<code>.docx</code>) or Excel (<code>.xlsx</code>, <code>.xls</code>, <code>.csv</code>).</>
              : <>Upload an Excel workbook (<code>.xlsx</code>, <code>.xls</code>, <code>.csv</code>) or a Word document (<code>.docx</code>) containing Site Details, NVR IP &amp; credentials, Cameras, and Other Devices.</>}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
            <div className="flex items-center gap-2 text-xs text-emerald-900">
              <FileSpreadsheet className="h-4 w-4 text-[#52ab76]" />
              <span>Need a sample format? Download our multi-sheet Excel template.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs font-semibold border-emerald-200 text-[#1d442d]"
              onClick={() => {
                window.location.href = '/api/site-details/import?template=xlsx';
              }}
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Download Excel Template
            </Button>
          </div>

          <div className={targetSiteDetailId ? 'space-y-1.5' : 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700">
                Select Word (.docx) or Excel (.xlsx / .xls / .csv)
              </label>
              <Input
                type="file"
                accept=".xlsx,.xls,.csv,.docx"
                onChange={handleFileChange}
                disabled={parsing || committing}
                className="text-xs cursor-pointer"
              />
              {fileName && (
                <p className="text-[11px] text-gray-500 flex items-center gap-1">
                  <FileText className="h-3 w-3" /> {fileName}
                </p>
              )}
            </div>

            {!targetSiteDetailId && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-700">
                  Fallback Client (if not in file)
                </label>
                <Select value={defaultClientId} onValueChange={setDefaultClientId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Auto-match by Client Name..." />
                  </SelectTrigger>
                  <SelectContent>
                    {(clients || []).map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs">
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {parsing && (
            <div className="flex items-center gap-2 text-xs text-gray-600 py-4 justify-center">
              <Loader2 className="h-4 w-4 animate-spin text-[#52ab76]" />
              Parsing file...
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {sites.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-800">
                  Preview ({sites.length} site{sites.length === 1 ? '' : 's'} detected)
                </span>
                <Badge variant="outline" className="text-[11px] bg-emerald-50 text-emerald-800 border-emerald-200">
                  Ready to Import
                </Badge>
              </div>
              <div className="rounded-xl border border-gray-200 overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-gray-50">
                      <TableHead className="text-xs">Site Name</TableHead>
                      <TableHead className="text-xs">Client</TableHead>
                      <TableHead className="text-xs">MCC ID</TableHead>
                      <TableHead className="text-xs">Type</TableHead>
                      <TableHead className="text-xs text-right">NVRs</TableHead>
                      <TableHead className="text-xs text-right">Cameras</TableHead>
                      <TableHead className="text-xs text-right">Devices</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sites.map((s, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="text-xs font-semibold">{s.name}</TableCell>
                        <TableCell className="text-xs text-gray-600">
                          {s.clientName || 'Fallback / Auto'}
                        </TableCell>
                        <TableCell className="text-xs text-gray-600">{s.mccId || '—'}</TableCell>
                        <TableCell className="text-xs">{s.siteType || 'CCTV'}</TableCell>
                        <TableCell className="text-xs text-right font-medium">{s.nvrs.length}</TableCell>
                        <TableCell className="text-xs text-right font-medium">{s.cameras.length}</TableCell>
                        <TableCell className="text-xs text-right font-medium">{s.otherDevices.length}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              resetState();
              onOpenChange(false);
            }}
            disabled={committing}
            className="text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={sites.length === 0 || committing || parsing}
            onClick={handleCommit}
            className="bg-[#2e5b3e] hover:bg-[#234730] text-white text-xs font-bold"
          >
            {committing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                Importing...
              </>
            ) : (
              <>
                <Upload className="h-3.5 w-3.5 mr-1.5" />
                Import {sites.length || ''} Site{sites.length === 1 ? '' : 's'}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
