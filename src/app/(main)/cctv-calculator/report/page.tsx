'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { Suspense, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer, ShieldCheck, Eye, Search, Car, User, HardDrive, Info } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import type { CompanyProfile } from '@/lib/types';
import { doc } from 'firebase/firestore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

// This type should match NvrConfig in the calculator page
type NvrConfig = {
  id: string;
  name: string;
  cameraConfigs: {
    id: string;
    cameraType: string;
    cameras: number;
    videoStandard: string;
    compression: string;
    bitrate: number;
    frameRate: number;
    resolution: string;
  }[];
  storageDays: number;
  totalStorageTB: number;
  usableStorageTB: number;
  availableStorage: number;
  calculatedDays: number;
  recordingHours: number;
};

type SiteInfo = {
  name: string;
  mccId?: string;
  totalCameras?: number;
} | null;

type ReportData = {
  nvrs: NvrConfig[];
  siteInfo: SiteInfo;
};


function ReportContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const dataString = searchParams.get('data');
    const firestore = useFirestore();

    const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
    const { data: companyProfile, isLoading: isCompanyProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

    const reportData = useMemo(() => {
        try {
            if (dataString) {
                const parsedData = JSON.parse(decodeURIComponent(dataString));
                 // Backward compatibility for old format
                if (Array.isArray(parsedData)) {
                  return { nvrs: parsedData, siteInfo: null } as ReportData;
                } else {
                  return parsedData as ReportData;
                }
            }
        } catch (e) {
            console.error("Failed to parse report data", e);
        }
        return null;
    }, [dataString]);

    const cameraSummary = useMemo(() => {
        if (!reportData?.nvrs) return null;
        
        const summary = {
            "Identification": 0,
            "Recognition": 0,
            "Detection": 0,
            "Vehicle view": 0,
            "Client purpose": 0
        };

        reportData.nvrs.forEach(nvr => {
            nvr.cameraConfigs.forEach(config => {
                const type = config.cameraType as keyof typeof summary;
                if (summary.hasOwnProperty(type)) {
                    summary[type] += Number(config.cameras) || 0;
                }
            });
        });

        return summary;
    }, [reportData]);
    
    if (isCompanyProfileLoading) {
        return <Skeleton className="h-[500px] w-full" />;
    }

    if (!reportData || !reportData.nvrs || reportData.nvrs.length === 0) {
        return (
            <Card>
                <CardContent className="p-6">
                    <p>Invalid report data provided. Please go back and generate the report again.</p>
                </CardContent>
            </Card>
        );
    }

    const siteInfo = reportData.siteInfo;

    return (
        <>
            <div className="flex justify-between items-center mb-6 print:hidden">
                <Button variant="ghost" onClick={() => router.back()}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Calculator
                </Button>
                <Button onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print Report
                </Button>
            </div>
            <div className="bg-background text-foreground max-w-4xl mx-auto print:p-0">
                <style type="text/css" media="print">
                {`
                    @page { size: auto;  margin: 15mm; }
                    body { -webkit-print-color-adjust: exact; }
                    .no-print { display: none !important; }
                    main { overflow: visible !important; }
                    section, .page-break { break-inside: avoid; }
                `}
                </style>

                 <Card className="print:shadow-none print:border-none mb-6">
                    <CardHeader className="p-6 print:p-2">
                        <div className="flex justify-between items-start">
                            <div className="flex items-center gap-4">
                                {companyProfile?.logoUrl && (
                                     <Avatar className="h-16 w-16 print:h-12 print:w-12">
                                        <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name || ''} className="object-contain" />
                                        <AvatarFallback>{companyProfile.name?.charAt(0) || 'C'}</AvatarFallback>
                                    </Avatar>
                                )}
                                <div>
                                    <h1 className="text-lg font-bold leading-tight">{companyProfile?.name || 'Company Name'}</h1>
                                    <p className="text-[10px] text-muted-foreground">{companyProfile?.address}</p>
                                    <p className="text-[10px] text-muted-foreground">
                                        {companyProfile?.phone && <span>Phone: {companyProfile.phone} | </span>}
                                        {companyProfile?.email && <span>Email: {companyProfile.email}</span>}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <h2 className="text-xl font-bold font-headline uppercase tracking-tight text-primary">CCTV Storage Audit</h2>
                                {siteInfo?.name && <p className="text-muted-foreground font-medium">{siteInfo.name}</p>}
                                <p className="text-[10px] text-muted-foreground mt-1">Generated: {format(new Date(), 'PPP')}</p>
                            </div>
                        </div>
                    </CardHeader>
                    {siteInfo && (
                        <CardContent className="grid md:grid-cols-3 gap-2 text-xs p-4 print:p-2 border-t bg-muted/10">
                            <div><span className="font-bold uppercase text-muted-foreground mr-1">Site Name:</span> {siteInfo.name}</div>
                            {siteInfo.mccId && <div><span className="font-bold uppercase text-muted-foreground mr-1">Entity No:</span> {siteInfo.mccId}</div>}
                            {siteInfo.totalCameras != null && <div><span className="font-bold uppercase text-muted-foreground mr-1">Report Total:</span> {siteInfo.totalCameras} Cameras</div>}
                        </CardContent>
                    )}
                </Card>

                {cameraSummary && (
                    <section className="mb-6 break-inside-avoid">
                        <Card className="print:shadow-none print:border bg-primary/5 border-primary/20">
                            <CardHeader className="p-4 print:p-2 border-b border-primary/10">
                                <CardTitle className="text-sm font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                    <ShieldCheck className="h-4 w-4" />
                                    Site-Wide Camera Classification
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-4 print:p-2">
                                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                                    <div className="space-y-1">
                                        <p className="text-[9px] uppercase font-black text-muted-foreground flex items-center gap-1"><User className="h-2.5 w-2.5"/> Identification</p>
                                        <p className="text-xl font-black">{cameraSummary["Identification"]}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[9px] uppercase font-black text-muted-foreground flex items-center gap-1"><Search className="h-2.5 w-2.5"/> Recognition</p>
                                        <p className="text-xl font-black">{cameraSummary["Recognition"]}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[9px] uppercase font-black text-muted-foreground flex items-center gap-1"><Eye className="h-2.5 w-2.5"/> Detection</p>
                                        <p className="text-xl font-black">{cameraSummary["Detection"]}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[9px] uppercase font-black text-muted-foreground flex items-center gap-1"><Car className="h-2.5 w-2.5"/> Vehicle View</p>
                                        <p className="text-xl font-black">{cameraSummary["Vehicle view"]}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[9px] uppercase font-black text-muted-foreground flex items-center gap-1">Client Purpose</p>
                                        <p className="text-xl font-black">{cameraSummary["Client purpose"]}</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </section>
                )}

                {reportData.nvrs.map((nvrData, nvrIdx) => {
                    const isStorageCalculation = nvrData.totalStorageTB > 0;
                    const isDaysCalculation = nvrData.calculatedDays > 0;
                    const totalCameras = nvrData.cameraConfigs.reduce((acc, config) => acc + Number(config.cameras), 0);
                    
                    return (
                        <Card key={nvrData.id} className={cn("print:shadow-none print:border mb-6", nvrIdx > 0 && "page-break")}>
                            <CardHeader className="p-4 border-b bg-muted/5">
                                <CardTitle className="text-lg font-bold text-foreground/80 flex items-center gap-2">
                                    <HardDrive className="h-5 w-5 text-primary" />
                                    {nvrData.name} - Specification Summary
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-4 print:p-2">
                                 <section className="mb-6">
                                    <h3 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3 border-b pb-1">Camera Configuration List</h3>
                                    <Table>
                                        <TableHeader className="bg-muted/30">
                                            <TableRow className="h-8">
                                                <TableHead className="text-[9px] uppercase font-bold">Type</TableHead>
                                                <TableHead className="text-[9px] uppercase font-bold text-center">Qty</TableHead>
                                                <TableHead className="text-[9px] uppercase font-bold">Standard</TableHead>
                                                <TableHead className="text-[9px] uppercase font-bold">Enc.</TableHead>
                                                <TableHead className="text-[9px] uppercase font-bold">Bitrate</TableHead>
                                                <TableHead className="text-[9px] uppercase font-bold">FPS</TableHead>
                                                <TableHead className="text-[9px] uppercase font-bold">Res.</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {nvrData.cameraConfigs.map(config => (
                                                <TableRow key={config.id} className="h-8">
                                                    <TableCell className="py-1 text-[10px] font-medium">{config.cameraType}</TableCell>
                                                    <TableCell className="py-1 text-[10px] font-bold text-center">{config.cameras}</TableCell>
                                                    <TableCell className="py-1 text-[10px]">{config.videoStandard}</TableCell>
                                                    <TableCell className="py-1 text-[10px] font-bold">{config.compression}</TableCell>
                                                    <TableCell className="py-1 text-[10px]">{config.bitrate} kbps</TableCell>
                                                    <TableCell className="py-1 text-[10px]">{config.frameRate}</TableCell>
                                                    <TableCell className="py-1 text-[10px]">{config.resolution}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                 </section>
                                 
                                <section>
                                     <h3 className="text-[10px] font-black uppercase tracking-widest text-primary mb-3 border-b border-primary/10 pb-1">Operational Calculation</h3>
                                    {isStorageCalculation && (
                                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 rounded-lg border border-primary/10 p-4 bg-primary/5 w-full">
                                            <div>
                                                <p className="text-[9px] uppercase font-black text-muted-foreground tracking-tighter">Unit Cameras</p>
                                                <p className="text-xl font-black">{totalCameras}</p>
                                            </div>
                                            <div>
                                                <p className="text-[9px] uppercase font-black text-muted-foreground tracking-tighter">Retention Goal</p>
                                                <p className="text-xl font-black">{nvrData.storageDays} Days</p>
                                            </div>
                                            <div>
                                                <p className="text-[9px] uppercase font-black text-muted-foreground tracking-tighter">Daily Rec.</p>
                                                <p className="text-xl font-black">{nvrData.recordingHours} Hrs</p>
                                            </div>
                                            <div>
                                                <p className="text-[9px] uppercase font-black text-muted-foreground tracking-tighter">Net Data Load</p>
                                                <p className="text-xl font-black text-primary">{nvrData.totalStorageTB.toFixed(2)} TB</p>
                                            </div>
                                            <div className="md:col-span-2">
                                                <p className="text-[9px] uppercase font-black text-muted-foreground tracking-tighter">Recommended Disk Space (Raw)</p>
                                                <p className="text-xl font-black text-primary">{nvrData.usableStorageTB.toFixed(2)} TB</p>
                                                <p className="text-[8px] italic text-muted-foreground opacity-70">Incl. 5% system/formatting overhead</p>
                                            </div>
                                        </div>
                                    )}
                                     {isDaysCalculation && (
                                        <div className="grid grid-cols-2 gap-4 rounded-lg border border-primary/10 p-4 bg-primary/5 w-full">
                                             <div>
                                                <p className="text-[9px] uppercase font-black text-muted-foreground tracking-tighter">Unit Cameras</p>
                                                <p className="text-xl font-black">{totalCameras}</p>
                                            </div>
                                            <div>
                                                <p className="text-[9px] uppercase font-black text-muted-foreground tracking-tighter">Available Raw Storage</p>
                                                <p className="text-xl font-black">{nvrData.availableStorage} TB</p>
                                            </div>
                                             <div>
                                                <p className="text-[9px] uppercase font-black text-muted-foreground tracking-tighter">Daily Rec.</p>
                                                <p className="text-xl font-black">{nvrData.recordingHours} Hrs</p>
                                            </div>
                                            <div>
                                                <p className="text-[9px] uppercase font-black text-muted-foreground tracking-tighter">Estimated Retention</p>
                                                <p className="text-xl font-black text-primary">{nvrData.calculatedDays.toFixed(1)} Days</p>
                                                <p className="text-[8px] italic text-muted-foreground opacity-70">Based on 95% usable disk capacity</p>
                                            </div>
                                        </div>
                                    )}
                                 </section>
                            </CardContent>
                        </Card>
                    );
                })}
                <div className="text-center mt-12 pt-4 border-t border-muted opacity-30">
                    <p className="text-[7px] text-muted-foreground italic uppercase tracking-[0.3em]">System Generated Audit | Crest Project Solutions</p>
                </div>
            </div>
        </>
    );
}


export default function CctvCalculatorReportPage() {
    return (
        <Suspense fallback={<Skeleton className="h-screen w-full" />}>
            <ReportContent />
        </Suspense>
    );
}
