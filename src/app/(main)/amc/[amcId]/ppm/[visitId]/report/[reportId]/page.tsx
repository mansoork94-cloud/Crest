
'use client';

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { PPMReport, AMC, CompanyProfile, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Printer, Edit } from 'lucide-react';
import { format } from 'date-fns';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import React from 'react';

const categoryOrder = [
  'Cameras', 
  'Access Points',
  'Storage And Accessibility', 
  'System & Software',
  'Active Devices',
  'Physical Infrastructure',
  'Printers',
  'Power & Environment',
  'Connectivity & Services'
];

export default function PpmReportPage() {
  const params = useParams<{ amcId: string; visitId: string; reportId: string }>();
  const { amcId, visitId, reportId } = params;
  const firestore = useFirestore();
  const { profile } = useAuth();

  const reportRef = useMemoFirebase(() => (firestore ? doc(firestore, 'ppm-reports', reportId) : null), [firestore, reportId]);
  const { data: report, isLoading: isReportLoading } = useDoc<PPMReport>(reportRef);

  const amcRef = useMemoFirebase(() => (firestore ? doc(firestore, 'amcs', amcId) : null), [firestore, amcId]);
  const { data: amc, isLoading: isAmcLoading } = useDoc<AMC>(amcRef);
  
  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const visit = useMemo(() => amc?.ppmVisits?.find(v => v.id === visitId), [amc, visitId]);

  const technicianSignature = useMemo(() => {
    if (!visit?.members?.[0]?.uid || !allUsers) return null;
    const leadTechnician = allUsers.find(u => u.uid === visit.members![0].uid);
    return leadTechnician?.signatureURL;
  }, [visit, allUsers]);

  const groupedItems = useMemo(() => {
    if (!report?.items) return {};
    return report.items
      .filter(item => item.status !== 'N/A')
      .reduce((acc, item) => {
        if (!acc[item.category]) {
          acc[item.category] = [];
        }
        acc[item.category].push(item);
        return acc;
      }, {} as Record<string, PPMReport['items']>);
  }, [report]);

  const sortedCategories = useMemo(() => {
      if(!groupedItems) return [];
      return Object.keys(groupedItems).sort((a, b) => {
          const indexA = categoryOrder.indexOf(a);
          const indexB = categoryOrder.indexOf(b);
          if (indexA === -1 && indexB === -1) return a.localeCompare(b);
          if (indexA === -1) return 1;
          if (indexB === -1) return -1;
          return indexA - indexB;
      });
  }, [groupedItems])

  const canEdit = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const isLoading = isReportLoading || isAmcLoading || isCompanyProfileLoading || isUsersLoading;

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

  if (!report) {
    return (
        <div className="p-6">
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/reports/amc">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to AMC Reports
                </Link>
            </Button>
            <Card>
                <CardHeader>
                    <CardTitle>Report Not Found</CardTitle>
                </CardHeader>
                <CardContent>
                    <p>The requested PPM report could not be found.</p>
                </CardContent>
            </Card>
        </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="flex justify-between items-center mb-4 print:hidden">
        <Button variant="ghost" asChild onClick={() => router.back()}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
        </Button>
        <div className="flex items-center gap-2">
            {canEdit && (
              <Button asChild variant="outline">
                <Link href={`/amc/${amcId}/ppm/${visitId}/report/${reportId}/edit`}>
                  <Edit className="mr-2 h-4 w-4" /> Edit
                </Link>
              </Button>
            )}
            <Button onClick={() => window.print()}>
                <Printer className="mr-2 h-4 w-4" /> Print
            </Button>
        </div>
      </div>
      
       <style type="text/css" media="print">
        {`
            @page { size: auto; margin: 8mm; }
            body { font-size: 8.5pt; -webkit-print-color-adjust: exact; line-height: 1.1; }
            .no-print { display: none !important; }
            main { overflow: visible !important; padding: 0 !important; }
            .card { border: 1px solid #eee !important; border-radius: 4px !important; }
            section { break-inside: avoid; margin-bottom: 4px !important; }
            table { width: 100%; border-collapse: collapse; }
            th, td { padding: 2px 6px !important; border: 1px solid #eee !important; }
            .bg-muted\\/20 { background-color: #f9fafb !important; }
            .bg-muted\\/5 { background-color: #fcfcfc !important; }
            .signature-line { border-bottom: 1px dotted #ccc; width: 150px; display: inline-block; height: 12px; }
        `}
        </style>

      <div className="space-y-2">
        {/* Compact Header Section */}
        <Card className="print:shadow-none print:border shadow-sm overflow-hidden">
          <CardContent className="p-4 print:p-2">
             <div className="flex justify-between items-start">
                <div className="flex items-center gap-2">
                    {companyProfile?.logoUrl && (
                         <Avatar className="h-12 w-12 print:h-10 print:w-10 rounded-lg">
                            <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} className="object-contain" />
                            <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                    )}
                    <div>
                        <CardTitle className="font-headline text-base print:text-sm font-bold">{companyProfile?.name || 'Company Name'}</CardTitle>
                        <p className="text-[9px] text-muted-foreground leading-tight">{companyProfile?.address}</p>
                        <p className="text-[9px] text-muted-foreground">
                            {companyProfile?.phone && <span>{companyProfile.phone} | </span>}
                            {companyProfile?.email && <span>{companyProfile.email}</span>}
                        </p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-xs font-black font-headline uppercase tracking-tighter text-primary">PPM Service Report</h2>
                    <p className="text-[9px] text-muted-foreground font-medium">Date: {format(new Date(report.createdAt), 'PPP')}</p>
                </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4 mt-2 border-t pt-2">
                <div className="space-y-0.5">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Site Information</p>
                    <p className="text-xs font-bold leading-tight">{amc?.name}</p>
                    <p className="text-[10px] text-muted-foreground">{amc?.clientName}</p>
                </div>
                <div className="text-right space-y-0.5">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Service Details</p>
                    <p className="text-[10px] font-medium leading-tight">Visit Date: {visit ? format(new Date(visit.scheduledDate), 'PPP') : 'N/A'}</p>
                    <p className="text-[10px] font-medium leading-tight truncate">Technicians: {visit ? (visit.members?.map(m => m.displayName).join(', ') || 'N/A') : 'N/A'}</p>
                </div>
            </div>

            {amc?.amcType === 'ADMCC' && (
                <div className="grid grid-cols-3 gap-2 text-[9px] mt-2 p-1.5 bg-muted/20 rounded border border-dashed border-primary/20">
                    <div><span className="font-bold uppercase text-muted-foreground mr-1">Entity ID:</span> {amc.mccId || 'N/A'}</div>
                    <div className="text-center"><span className="font-bold uppercase text-muted-foreground mr-1">Cameras:</span> {amc.totalCamera ?? 'N/A'}</div>
                    <div className="text-right"><span className="font-bold uppercase text-muted-foreground mr-1">NVRs:</span> {amc.totalNVR ?? 'N/A'}</div>
                </div>
            )}
          </CardContent>
        </Card>

        {/* Unified High-Density Checklist Table */}
        <section>
            <Card className="print:shadow-none print:border shadow-sm">
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/10">
                            <TableRow className="hover:bg-transparent">
                                <TableHead className="h-6 px-3 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground w-1/2">Service Checklist Item</TableHead>
                                <TableHead className="h-6 px-3 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground text-center w-20">Status</TableHead>
                                <TableHead className="h-6 px-3 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground">Comment / Observations</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortedCategories.map((category) => (
                                <React.Fragment key={category}>
                                    <TableRow className="bg-muted/30 hover:bg-muted/30 border-y">
                                        <TableCell colSpan={3} className="h-5 px-3 py-0.5">
                                            <span className="text-[9px] font-black uppercase tracking-widest text-primary">{category}</span>
                                        </TableCell>
                                    </TableRow>
                                    {groupedItems[category].map(item => (
                                        <TableRow key={item.id} className="h-6 hover:bg-transparent">
                                            <TableCell className="px-3 py-0.5 text-[10px] font-medium text-foreground/90">{item.item}</TableCell>
                                            <TableCell className="px-3 py-0.5 text-center">
                                                <span className={cn(
                                                    "inline-block px-1.5 py-0 rounded-[2px] text-[8px] font-black uppercase tracking-tighter",
                                                    item.status === 'OK' ? "bg-green-100 text-green-800" : 
                                                    item.status === 'Needs Repair' ? "bg-yellow-100 text-yellow-800" :
                                                    "bg-red-100 text-red-800"
                                                )}>
                                                    {item.status}
                                                </span>
                                            </TableCell>
                                            <TableCell className="px-3 py-0.5 text-[10px] text-muted-foreground italic leading-none">{item.comment || '-'}</TableCell>
                                        </TableRow>
                                    ))}
                                </React.Fragment>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </section>

        {report.summary && (
          <section>
            <Card className="print:shadow-none print:border shadow-sm">
                <div className="p-1 px-3 bg-muted/10 border-b">
                    <span className="text-[8px] font-black uppercase tracking-wider text-muted-foreground">Summary & Recommendations</span>
                </div>
                <CardContent className="p-2 px-3">
                    <p className="whitespace-pre-wrap text-[10px] leading-tight text-foreground/90">{report.summary}</p>
                </CardContent>
            </Card>
          </section>
        )}

        {/* Integrated Signature Section */}
        <section className="pt-2 print:pt-1">
            <div className="grid grid-cols-2 gap-4 px-2">
                {/* Internal Verification */}
                <div className="space-y-1">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-0.5">Technical Team</p>
                    <div className="flex items-center gap-3 pt-1">
                        <div className="flex-1">
                            <p className="text-[10px] font-bold text-foreground leading-none">{visit?.members?.[0]?.displayName || 'Lead Technician'}</p>
                            <p className="text-[8px] text-muted-foreground uppercase font-medium mt-0.5">Digital Signature</p>
                        </div>
                        <div className="h-10 min-w-[100px] flex items-center justify-center bg-muted/5 border border-dashed rounded p-1">
                            {technicianSignature ? (
                                <img src={technicianSignature} alt="Signature" className="max-h-8 object-contain" />
                            ) : (
                                <div className="signature-line" />
                            )}
                        </div>
                    </div>
                </div>

                {/* Client Acknowledgement */}
                <div className="space-y-1">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-0.5">Client Verification</p>
                    <div className="flex items-center gap-3 pt-1">
                        <div className="flex-1">
                            <p className="text-[10px] font-bold text-foreground leading-none">{report.clientRepresentativeName || 'Authorized Signatory'}</p>
                            <p className="text-[8px] text-muted-foreground uppercase font-medium mt-0.5">Customer Signature</p>
                        </div>
                        <div className="h-10 min-w-[100px] flex items-center justify-center border border-dashed rounded p-1">
                            <div className="signature-line" />
                        </div>
                    </div>
                </div>
            </div>
            <div className="text-center mt-2 opacity-50">
                <p className="text-[7px] text-muted-foreground italic uppercase tracking-widest">End of Service Report</p>
            </div>
        </section>
      </div>
    </div>
  );
}
