'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useSearchParams, useRouter } from 'next/navigation';
import { Suspense, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer, ShieldCheck, Eye, Search, Car, User, HardDrive, Info, Sparkles, Gauge } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import type { CompanyProfile, NvrConfig, CameraConfig } from '@/lib/types';
import { doc } from 'firebase/firestore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';

type SiteInfo = {
  name: string;
  mccId?: string;
  totalCameras?: number;
} | null;

type ReportData = {
  nvrs: NvrConfig[];
  siteInfo: SiteInfo;
};

import { getRecommendedBitrate, getEffectiveBitrate } from '@/lib/cctv-utils';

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
                return JSON.parse(decodeURIComponent(dataString)) as ReportData;
            }
        } catch (e) {
            console.error("Failed to parse report data", e);
        }
        return null;
    }, [dataString]);

    const cameraSummary = useMemo(() => {
        if (!reportData?.nvrs) return null;
        const summary: Record<string, number> = {};
        reportData.nvrs.forEach(nvr => {
            nvr.cameraConfigs.forEach(config => {
                summary[config.cameraType] = (summary[config.cameraType] || 0) + Number(config.cameras);
            });
        });
        return summary;
    }, [reportData]);
    
    if (isCompanyProfileLoading) return <Skeleton className="h-[500px] w-full" />;

    if (!reportData || !reportData.nvrs) {
        return <div className="p-10 text-center">Invalid report data.</div>;
    }

    const siteInfo = reportData.siteInfo;

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 print:p-0 print:m-0 print:max-w-none print:space-y-0">
            <PageHeroBanner
                title="CCTV Technical Audit Report"
                subtitle={siteInfo?.name ? `Prepared for ${siteInfo.name}` : 'Calibrated surveillance storage, bitrate, and NVR engineering specification.'}
                badge={`${reportData.nvrs.length} NVR Unit${reportData.nvrs.length > 1 ? 's' : ''}`}
                icon={<HardDrive className="h-5 w-5" />}
                actions={
                    <>
                        <Button
                            variant="outline"
                            onClick={() => router.back()}
                            className="rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5 bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Back to Calculator
                        </Button>
                        <Button
                            onClick={() => window.print()}
                            className="rounded-xl h-9 px-4 text-xs font-bold gap-1.5 bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs"
                        >
                            <Printer className="h-3.5 w-3.5" /> Print Technical Audit
                        </Button>
                    </>
                }
            />
            <div className="bg-background text-foreground max-w-4xl mx-auto print:p-0">
                <style type="text/css" media="print">
                {`
                    @page { size: portrait;  margin: 10mm; }
                    body { -webkit-print-color-adjust: exact; font-family: sans-serif; font-size: 9.5pt; }
                    .no-print { display: none !important; }
                    main { overflow: visible !important; }
                    section, .page-break { break-inside: avoid; }
                    .text-primary { color: hsl(var(--primary)) !important; }
                `}
                </style>

                 <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white print:shadow-none print:border-none mb-6">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5 p-6 print:p-2 print:bg-transparent">
                        <div className="flex justify-between items-start">
                            <div className="flex items-center gap-4">
                                {companyProfile?.logoUrl && (
                                     <img src={companyProfile.logoUrl} alt="Logo" className="h-14 w-auto print:h-12" />
                                )}
                                <div>
                                    <h1 className="text-xl font-bold leading-tight">{companyProfile?.name || 'Crest Project Solutions'}</h1>
                                    <p className="text-[10px] text-muted-foreground">{companyProfile?.address}</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <h2 className="text-lg font-black uppercase tracking-tighter text-primary">CCTV Technical Audit</h2>
                                <p className="text-[9px] text-muted-foreground font-bold">Generated: {format(new Date(), 'PPP')}</p>
                            </div>
                        </div>
                    </CardHeader>
                    {siteInfo && (
                        <CardContent className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4 print:p-2 bg-muted/10">
                            <div><span className="text-[8px] font-black uppercase text-muted-foreground block">Client Site</span> <span className="font-bold">{siteInfo.name}</span></div>
                            {siteInfo.mccId && <div><span className="text-[8px] font-black uppercase text-muted-foreground block">Entity ID</span> <span className="font-bold">{siteInfo.mccId}</span></div>}
                            <div><span className="text-[8px] font-black uppercase text-muted-foreground block">System Units</span> <span className="font-bold">{siteInfo.totalCameras || 'Calculated'} Total</span></div>
                        </CardContent>
                    )}
                </Card>

                {cameraSummary && (
                    <section className="mb-6">
                        <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                            <Sparkles className="h-4 w-4 text-primary" />
                            <h3 className="text-sm font-black uppercase tracking-widest text-primary">Inventory Composition</h3>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                            {Object.entries(cameraSummary).map(([type, qty]) => (
                                <div key={type} className="p-3 border rounded bg-muted/5">
                                    <p className="text-[8px] uppercase font-black text-muted-foreground leading-none mb-1">{type}</p>
                                    <p className="text-xl font-black">{qty}</p>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {reportData.nvrs.map((nvr, idx) => {
                    const totalCams = nvr.cameraConfigs.reduce((acc, c) => acc + Number(c.cameras), 0);
                    return (
                        <section key={idx} className="mb-8 break-inside-avoid">
                            <div className="flex items-center justify-between mb-2 bg-primary/5 p-2 rounded-t border-x border-t border-primary/10">
                                <h3 className="text-base font-bold flex items-center gap-2">
                                    <HardDrive className="h-4 w-4 text-primary" />
                                    {nvr.name} Technical Spec
                                </h3>
                                <Badge variant="outline" className="text-[9px] font-black h-5">{totalCams} Channels</Badge>
                            </div>
                            <div className="border rounded-b overflow-hidden shadow-sm">
                                <Table>
                                    <TableHeader className="bg-muted/30">
                                        <TableRow className="h-8">
                                            <TableHead className="text-[8px] font-black uppercase h-8">Level</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase text-center h-8">Qty</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase h-8">Resolution</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase h-8">Enc.</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase h-8">Complexity</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase text-right h-8">Eff. kbps</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {nvr.cameraConfigs.map((config, cIdx) => (
                                            <TableRow key={cIdx} className="h-8 hover:bg-transparent">
                                                <TableCell className="py-1 text-[10px] font-bold text-foreground/80">{config.cameraType}</TableCell>
                                                <TableCell className="py-1 text-[10px] text-center font-black">{config.cameras}</TableCell>
                                                <TableCell className="py-1 text-[10px]">{config.resolution}</TableCell>
                                                <TableCell className="py-1 text-[10px] font-bold">{config.compression}</TableCell>
                                                <TableCell className="py-1 text-[10px]">{config.sceneComplexity}</TableCell>
                                                <TableCell className="py-1 text-[10px] text-right font-mono text-primary font-bold">
                                                    {Math.round(getEffectiveBitrate(config))}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                                
                                <div className="p-4 grid grid-cols-2 md:grid-cols-4 gap-4 bg-muted/5 border-t">
                                    {nvr.totalStorageTB > 0 ? (
                                        <>
                                            <div><span className="text-[8px] font-black text-muted-foreground uppercase block">Days Goal</span> <span className="font-bold">{nvr.storageDays} Days</span></div>
                                            <div><span className="text-[8px] font-black text-muted-foreground uppercase block">Calculated Data</span> <span className="font-bold">{nvr.totalStorageTB.toFixed(2)} TB</span></div>
                                            <div className="col-span-2 text-right">
                                                <span className="text-[8px] font-black text-primary uppercase block">Recommended Logical Capacity</span> 
                                                <span className="text-lg font-black text-primary">{nvr.usableStorageTB.toFixed(2)} TB</span>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div><span className="text-[8px] font-black text-muted-foreground uppercase block">Installed Storage</span> <span className="font-bold">{nvr.availableStorage} TB</span></div>
                                            <div><span className="text-[8px] font-black text-muted-foreground uppercase block">Rec. Schedule</span> <span className="font-bold">{nvr.recordingHours} Hrs</span></div>
                                            <div className="col-span-2 text-right">
                                                <span className="text-[8px] font-black text-primary uppercase block">Audit Estimated Retention</span> 
                                                <span className="text-lg font-black text-primary">
                                                    {nvr.calculatedDays >= 1 ? `${Math.floor(nvr.calculatedDays)} Days` : `${nvr.calculatedDays.toFixed(1)} Days`} ({nvr.calculatedDays.toFixed(1)} Days)
                                                </span>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>
                        </section>
                    );
                })}

                <div className="text-center mt-12 pt-4 border-t border-muted opacity-30 italic text-[7pt] tracking-[0.2em] uppercase">
                    Calibrated Professional Technical Audit Log | Base 1000 Standard
                </div>
            </div>
        </div>
    );
}

export default function CctvCalculatorReportPage() {
    return (
        <Suspense fallback={<Skeleton className="h-screen w-full" />}>
            <ReportContent />
        </Suspense>
    );
}
