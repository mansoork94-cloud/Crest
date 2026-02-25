
'use client';

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { PPMReport, AMC, CompanyProfile, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Printer, Edit } from 'lucide-react';
import { format } from 'date-fns';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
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

const statusColors: { [key: string]: string } = {
  'OK': 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
  'Needs Repair': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
  'Needs Replacement': 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
  'N/A': 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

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
    // Filter out N/A items before grouping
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
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/reports/amc">
                    <ArrowLeft />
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
    <>
      <div className="flex justify-between items-center mb-6 print:hidden">
        <Button variant="ghost" asChild>
          <Link href="/reports/amc">
            <ArrowLeft />
            Back to AMC Reports
          </Link>
        </Button>
        <div className="flex items-center gap-2">
            {canEdit && (
              <Button asChild>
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
            @page { size: auto;  margin: 10mm; }
            body { font-size: 9pt; -webkit-print-color-adjust: exact; }
            .no-print { display: none !important; }
            main { overflow: visible !important; }
            section { break-inside: avoid; }
        `}
        </style>

      <div className="space-y-2">
        <Card className="print:shadow-none print:border-none">
          <CardHeader className="p-4">
             <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                    {companyProfile?.logoUrl && (
                         <Avatar className="h-12 w-12 print:h-10 print:w-10">
                            <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} />
                            <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                    )}
                    <div>
                        <CardTitle className="font-headline text-base print:text-sm">{companyProfile?.name || 'Company Name'}</CardTitle>
                        <p className="text-xs text-muted-foreground">{companyProfile?.address}</p>
                        <p className="text-xs text-muted-foreground">
                            {companyProfile?.phone && <span>Phone: {companyProfile.phone} | </span>}
                            {companyProfile?.email && <span>Email: {companyProfile.email}</span>}
                        </p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-sm font-bold font-headline uppercase tracking-tight">PPM Service Report</h2>
                    <p className="text-[10px] text-muted-foreground">Report Date: {format(new Date(report.createdAt), 'PPP')}</p>
                </div>
            </div>
            <Separator className="my-2" />
            <div className="grid grid-cols-2 gap-4 mt-2">
                <div>
                    <p className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest">Site Information</p>
                    <p className="text-sm font-semibold">{amc?.name}</p>
                    <p className="text-xs text-muted-foreground">{amc?.clientName}</p>
                </div>
                <div className="text-right">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest">Service Details</p>
                    <p className="text-xs"><span className="font-semibold">Visit Date:</span> {visit ? format(new Date(visit.scheduledDate), 'PPP') : 'N/A'}</p>
                    <p className="text-xs"><span className="font-semibold">Technicians:</span> {visit ? (visit.members?.map(m => m.displayName).join(', ') || 'N/A') : 'N/A'}</p>
                </div>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
             {amc?.amcType === 'ADMCC' && (
                <div className="grid grid-cols-3 gap-2 text-xs p-2 bg-muted/30 rounded-md border border-dashed mb-2">
                    <div><span className="font-semibold">Entity ID:</span> {amc.mccId || 'N/A'}</div>
                    <div><span className="font-semibold">Cameras:</span> {amc.totalCamera ?? 'N/A'}</div>
                    <div><span className="font-semibold">NVRs:</span> {amc.totalNVR ?? 'N/A'}</div>
                </div>
            )}
          </CardContent>
        </Card>

        {sortedCategories.map((category) => (
          <section key={category}>
            <Card className="print:shadow-none print:border">
                <CardHeader className="p-2 bg-muted/20 border-b">
                <CardTitle className="text-xs font-bold uppercase tracking-wider">{category}</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                <Table>
                    <TableHeader className="bg-muted/5">
                        <TableRow>
                            <TableHead className="h-6 px-3 py-1 text-[10px] font-bold uppercase w-1/2">Checklist Item</TableHead>
                            <TableHead className="h-6 px-3 py-1 text-[10px] font-bold uppercase text-center w-20">Status</TableHead>
                            <TableHead className="h-6 px-3 py-1 text-[10px] font-bold uppercase">Comment / Findings</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                    {groupedItems[category].map(item => (
                        <TableRow key={item.id} className="h-8">
                        <TableCell className="px-3 py-1 text-[11px] font-medium border-r">{item.item}</TableCell>
                        <TableCell className="px-3 py-1 text-[10px] text-center border-r">
                            <span className={cn(
                                "px-2 py-0.5 rounded text-[9px] font-black uppercase",
                                item.status === 'OK' ? "bg-green-100 text-green-800" : 
                                item.status === 'Needs Repair' ? "bg-yellow-100 text-yellow-800" :
                                "bg-red-100 text-red-800"
                            )}>
                                {item.status}
                            </span>
                        </TableCell>
                        <TableCell className="px-3 py-1 text-[11px] text-muted-foreground italic">{item.comment || '-'}</TableCell>
                        </TableRow>
                    ))}
                    </TableBody>
                </Table>
                </CardContent>
            </Card>
          </section>
        ))}

        {report.summary && (
          <section>
            <Card className="print:shadow-none print:border">
                <CardHeader className="p-2 bg-muted/20 border-b">
                    <CardTitle className="text-xs font-bold uppercase tracking-wider">Overall Summary & Recommendations</CardTitle>
                </CardHeader>
                <CardContent className="p-3">
                    <p className="whitespace-pre-wrap text-[11px] leading-relaxed">{report.summary}</p>
                </CardContent>
            </Card>
          </section>
        )}

        <section className="mt-8 pt-8">
            <div className="grid grid-cols-2 gap-12">
                {/* Internal Acknowledgement */}
                <div className="space-y-4">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest border-b pb-1">Internal Acknowledgement</p>
                    <div className="flex flex-col gap-1 pt-2">
                        <p className="text-xs font-bold">{visit?.members?.[0]?.displayName || 'Service Technician'}</p>
                        <p className="text-[10px] text-muted-foreground">Technical Team Signature</p>
                        <div className="mt-2 min-h-[60px] flex items-center">
                            {technicianSignature ? (
                                <img src={technicianSignature} alt="Technician Signature" className="max-h-16 object-contain" />
                            ) : (
                                <div className="border-b border-dotted border-muted-foreground w-48 h-12" />
                            )}
                        </div>
                    </div>
                </div>

                {/* Client Acknowledgement */}
                <div className="space-y-4">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest border-b pb-1">Client Acknowledgement</p>
                    <div className="flex flex-col gap-1 pt-2">
                        <p className="text-xs font-bold">{report.clientRepresentativeName || 'N/A'}</p>
                        <p className="text-[10px] text-muted-foreground">Client Representative Signature</p>
                        <div className="mt-4 border-b border-dotted border-muted-foreground w-48 h-12" />
                        {report.createdAt && (
                            <p className="text-[9px] text-muted-foreground mt-2 italic">Acknowledge Date: {format(new Date(report.createdAt), 'PPP')}</p>
                        )}
                    </div>
                </div>
            </div>
        </section>
      </div>
    </>
  );
}
