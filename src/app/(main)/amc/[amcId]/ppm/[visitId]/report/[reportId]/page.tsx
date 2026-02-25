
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
        <Button variant="ghost" asChild>
          <Link href="/reports/amc">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to AMC Reports
          </Link>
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
            @page { size: auto; margin: 10mm; }
            body { font-size: 9pt; -webkit-print-color-adjust: exact; line-height: 1.1; }
            .no-print { display: none !important; }
            main { overflow: visible !important; padding: 0 !important; }
            .card { border: 1px solid #e5e7eb !important; border-radius: 4px !important; }
            section { break-inside: avoid; margin-bottom: 8px !important; }
            table { width: 100%; border-collapse: collapse; }
            th, td { padding: 4px 8px !important; border: 1px solid #e5e7eb !important; }
            .bg-muted\\/20 { background-color: #f9fafb !important; }
            .bg-muted\\/5 { background-color: #fcfcfc !important; }
        `}
        </style>

      <div className="space-y-3">
        {/* Header Section */}
        <Card className="print:shadow-none print:border shadow-sm overflow-hidden">
          <CardHeader className="p-4 print:p-3">
             <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                    {companyProfile?.logoUrl && (
                         <Avatar className="h-14 w-14 print:h-12 print:w-12 rounded-lg">
                            <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} className="object-contain" />
                            <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                    )}
                    <div>
                        <CardTitle className="font-headline text-lg print:text-base font-bold">{companyProfile?.name || 'Company Name'}</CardTitle>
                        <p className="text-[10px] text-muted-foreground leading-tight">{companyProfile?.address}</p>
                        <p className="text-[10px] text-muted-foreground">
                            {companyProfile?.phone && <span>Phone: {companyProfile.phone} | </span>}
                            {companyProfile?.email && <span>Email: {companyProfile.email}</span>}
                        </p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-sm font-black font-headline uppercase tracking-tight text-primary">PPM Service Report</h2>
                    <p className="text-[10px] text-muted-foreground font-medium">Report Date: {format(new Date(report.createdAt), 'PPP')}</p>
                </div>
            </div>
            <Separator className="my-2" />
            <div className="grid grid-cols-2 gap-4 mt-1">
                <div className="space-y-0.5">
                    <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Site Information</p>
                    <p className="text-sm font-bold leading-tight">{amc?.name}</p>
                    <p className="text-xs text-muted-foreground">{amc?.clientName}</p>
                </div>
                <div className="text-right space-y-0.5">
                    <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Service Details</p>
                    <p className="text-xs font-medium"><span className="text-muted-foreground">Visit Date:</span> {visit ? format(new Date(visit.scheduledDate), 'PPP') : 'N/A'}</p>
                    <p className="text-xs font-medium"><span className="text-muted-foreground">Technicians:</span> {visit ? (visit.members?.map(m => m.displayName).join(', ') || 'N/A') : 'N/A'}</p>
                </div>
            </div>
          </CardHeader>
          {amc?.amcType === 'ADMCC' && (
            <CardContent className="p-4 pt-0 print:p-3 print:pt-0">
                <div className="grid grid-cols-3 gap-2 text-[10px] p-2 bg-muted/30 rounded border border-dashed border-primary/20">
                    <div><span className="font-bold uppercase text-muted-foreground mr-1">Entity ID:</span> {amc.mccId || 'N/A'}</div>
                    <div className="text-center"><span className="font-bold uppercase text-muted-foreground mr-1">Cameras:</span> {amc.totalCamera ?? 'N/A'}</div>
                    <div className="text-right"><span className="font-bold uppercase text-muted-foreground mr-1">NVRs:</span> {amc.totalNVR ?? 'N/A'}</div>
                </div>
            </CardContent>
          )}
        </Card>

        {/* Unified Checklist Table */}
        <section>
            <Card className="print:shadow-none print:border shadow-sm">
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/10">
                            <TableRow className="hover:bg-transparent">
                                <TableHead className="h-8 px-4 py-1 text-[10px] font-black uppercase tracking-wider text-muted-foreground w-1/2">Service Checklist Item</TableHead>
                                <TableHead className="h-8 px-4 py-1 text-[10px] font-black uppercase tracking-wider text-muted-foreground text-center w-24">Status</TableHead>
                                <TableHead className="h-8 px-4 py-1 text-[10px] font-black uppercase tracking-wider text-muted-foreground">Comment / Observations</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortedCategories.map((category) => (
                                <React.Fragment key={category}>
                                    <TableRow className="bg-muted/20 hover:bg-muted/20 border-y">
                                        <TableCell colSpan={3} className="h-7 px-4 py-1">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-primary">{category}</span>
                                        </TableCell>
                                    </TableRow>
                                    {groupedItems[category].map(item => (
                                        <TableRow key={item.id} className="h-8 hover:bg-transparent">
                                            <TableCell className="px-4 py-1 text-[11px] font-medium text-foreground/90">{item.item}</TableCell>
                                            <TableCell className="px-4 py-1 text-center">
                                                <span className={cn(
                                                    "inline-block px-2 py-0.5 rounded-[3px] text-[9px] font-black uppercase tracking-tighter",
                                                    item.status === 'OK' ? "bg-green-100 text-green-800" : 
                                                    item.status === 'Needs Repair' ? "bg-yellow-100 text-yellow-800" :
                                                    "bg-red-100 text-red-800"
                                                )}>
                                                    {item.status}
                                                </span>
                                            </TableCell>
                                            <TableCell className="px-4 py-1 text-[11px] text-muted-foreground italic leading-tight">{item.comment || '-'}</TableCell>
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
                <CardHeader className="p-2 px-4 bg-muted/10 border-b">
                    <CardTitle className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Overall Summary & Recommendations</CardTitle>
                </CardHeader>
                <CardContent className="p-3 px-4">
                    <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-foreground/90">{report.summary}</p>
                </CardContent>
            </Card>
          </section>
        )}

        {/* Signature Section */}
        <section className="mt-6 print:mt-4">
            <div className="grid grid-cols-2 gap-8 print:gap-4 px-2">
                {/* Internal Acknowledgement */}
                <div className="space-y-2">
                    <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest border-b border-muted pb-1">Internal Verification</p>
                    <div className="flex flex-col pt-1">
                        <p className="text-xs font-bold text-foreground">{visit?.members?.[0]?.displayName || 'Lead Technician'}</p>
                        <p className="text-[9px] text-muted-foreground uppercase font-medium">Service Technician Signature</p>
                        <div className="mt-2 min-h-[50px] flex items-center">
                            {technicianSignature ? (
                                <img src={technicianSignature} alt="Technician Signature" className="max-h-12 object-contain" />
                            ) : (
                                <div className="border-b border-dotted border-muted-foreground/40 w-40 h-8" />
                            )}
                        </div>
                    </div>
                </div>

                {/* Client Acknowledgement */}
                <div className="space-y-2">
                    <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest border-b border-muted pb-1">Client Acknowledgement</p>
                    <div className="flex flex-col pt-1">
                        <p className="text-xs font-bold text-foreground">{report.clientRepresentativeName || 'N/A'}</p>
                        <p className="text-[9px] text-muted-foreground uppercase font-medium">Client Representative Signature</p>
                        <div className="mt-4 border-b border-dotted border-muted-foreground/40 w-40 h-8" />
                        {report.createdAt && (
                            <p className="text-[9px] text-muted-foreground mt-2 italic font-medium">Verified On: {format(new Date(report.createdAt), 'PPP')}</p>
                        )}
                    </div>
                </div>
            </div>
        </section>
      </div>
    </div>
  );
}
import React from 'react';
