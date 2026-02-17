'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import type { CompanyProfile } from '@/lib/types';
import { doc } from 'firebase/firestore';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';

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
    const dataString = searchParams.get('data');
    const firestore = useFirestore();

    const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
    const { data: companyProfile, isLoading: isCompanyProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

    let reportData: ReportData | null = null;
    try {
        if (dataString) {
            const parsedData = JSON.parse(decodeURIComponent(dataString));
             // Backward compatibility for old format
            if (Array.isArray(parsedData)) {
              reportData = { nvrs: parsedData, siteInfo: null };
            } else {
              reportData = parsedData;
            }
        }
    } catch (e) {
        console.error("Failed to parse report data", e);
    }
    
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
                <Button variant="ghost" asChild>
                    <Link href="/cctv-calculator">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Calculator
                    </Link>
                </Button>
                <Button onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print Report
                </Button>
            </div>
            <div className="bg-background text-foreground max-w-4xl mx-auto print:p-0">
                <style type="text/css" media="print">
                {`
                    @page { size: auto;  margin: 20mm; }
                    body { -webkit-print-color-adjust: exact; }
                    .no-print { display: none !important; }
                    main { overflow: visible !important; }
                    section, .page-break { break-inside: avoid; }
                `}
                </style>

                 <Card className="print:shadow-none print:border-none mb-6">
                    <CardHeader>
                        <div className="flex justify-between items-start">
                            <div className="flex items-center gap-4">
                                {companyProfile?.logoUrl && (
                                     <Avatar className="h-16 w-16">
                                        <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name || ''} />
                                        <AvatarFallback>{companyProfile.name?.charAt(0) || 'C'}</AvatarFallback>
                                    </Avatar>
                                )}
                                <div>
                                    <h1 className="text-lg font-bold">{companyProfile?.name || 'Company Name'}</h1>
                                    <p className="text-xs text-muted-foreground">{companyProfile?.address}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {companyProfile?.phone && <span>Phone: {companyProfile.phone} | </span>}
                                        {companyProfile?.email && <span>Email: {companyProfile.email}</span>}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <h2 className="text-xl font-bold font-headline">CCTV Storage Report</h2>
                                {siteInfo?.name && <p className="text-muted-foreground">{siteInfo.name}</p>}
                            </div>
                        </div>
                    </CardHeader>
                    {siteInfo && (
                        <CardContent className="grid md:grid-cols-3 gap-2 text-sm p-2 pt-2 border-t">
                            <div><span className="font-semibold">Site Name:</span> {siteInfo.name}</div>
                            {siteInfo.mccId && <div><span className="font-semibold">Entity No:</span> {siteInfo.mccId}</div>}
                            {siteInfo.totalCameras != null && <div><span className="font-semibold">Total Cameras:</span> {siteInfo.totalCameras}</div>}
                        </CardContent>
                    )}
                </Card>

                {reportData.nvrs.map(nvrData => {
                    const isStorageCalculation = nvrData.totalStorageTB > 0;
                    const isDaysCalculation = nvrData.calculatedDays > 0;
                    const totalCameras = nvrData.cameraConfigs.reduce((acc, config) => acc + Number(config.cameras), 0);
                    
                    return (
                        <Card key={nvrData.id} className="print:shadow-none print:border-none mb-6 page-break">
                            <CardHeader>
                                <CardTitle>Calculation for {nvrData.name}</CardTitle>
                            </CardHeader>
                            <CardContent>
                                 <section className="mb-6">
                                    <h3 className="text-lg font-semibold mb-2 border-b pb-1">Camera Configuration</h3>
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Camera Type</TableHead>
                                                <TableHead>No. of Cameras</TableHead>
                                                <TableHead>Video Standard</TableHead>
                                                <TableHead>Compression</TableHead>
                                                <TableHead>Bitrate (kbps)</TableHead>
                                                <TableHead>Frame Rate</TableHead>
                                                <TableHead>Resolution</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {nvrData.cameraConfigs.map(config => (
                                                <TableRow key={config.id}>
                                                    <TableCell>{config.cameraType}</TableCell>
                                                    <TableCell>{config.cameras}</TableCell>
                                                    <TableCell>{config.videoStandard}</TableCell>
                                                    <TableCell>{config.compression}</TableCell>
                                                    <TableCell>{config.bitrate}</TableCell>
                                                    <TableCell>{config.frameRate}</TableCell>
                                                    <TableCell>{config.resolution}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                 </section>
                                 
                                <section>
                                     <h3 className="text-lg font-semibold mb-2 border-b pb-1">Calculation Results</h3>
                                    {isStorageCalculation && (
                                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 rounded-lg border p-4 w-full">
                                            <div>
                                                <p className="text-sm text-muted-foreground">Total Cameras</p>
                                                <p className="text-2xl font-bold">{totalCameras}</p>
                                            </div>
                                            <div>
                                                <p className="text-sm text-muted-foreground">For</p>
                                                <p className="text-2xl font-bold">{nvrData.storageDays} Days</p>
                                            </div>
                                            <div>
                                                <p className="text-sm text-muted-foreground">Recording Hours</p>
                                                <p className="text-2xl font-bold">{nvrData.recordingHours} / day</p>
                                            </div>
                                            <div>
                                                <p className="text-sm text-muted-foreground">Required Net Storage</p>
                                                <p className="text-2xl font-bold">{nvrData.totalStorageTB.toFixed(2)} TB</p>
                                            </div>
                                            <div className="md:col-span-2">
                                                <p className="text-sm text-muted-foreground">Recommended Total Storage</p>
                                                <p className="text-2xl font-bold">{nvrData.usableStorageTB.toFixed(2)} TB</p>
                                            </div>
                                        </div>
                                    )}
                                     {isDaysCalculation && (
                                        <div className="grid grid-cols-2 gap-4 rounded-lg border p-4 w-full">
                                             <div>
                                                <p className="text-sm text-muted-foreground">Total Cameras</p>
                                                <p className="text-2xl font-bold">{totalCameras}</p>
                                            </div>
                                            <div>
                                                <p className="text-sm text-muted-foreground">With Available Storage</p>
                                                <p className="text-2xl font-bold">{nvrData.availableStorage} TB</p>
                                            </div>
                                             <div>
                                                <p className="text-sm text-muted-foreground">Recording Hours</p>
                                                <p className="text-2xl font-bold">{nvrData.recordingHours} / day</p>
                                            </div>
                                            <div>
                                                <p className="text-sm text-muted-foreground">Estimated Recording Days</p>
                                                <p className="text-2xl font-bold">{nvrData.calculatedDays.toFixed(1)} Days</p>
                                                <p className="text-xs text-muted-foreground">(assumes 90% usable disk space)</p>
                                            </div>
                                        </div>
                                    )}
                                 </section>
                            </CardContent>
                        </Card>
                    );
                })}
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
