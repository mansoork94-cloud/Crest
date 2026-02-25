'use client';

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { PPMReport, AMC, CompanyProfile } from '@/lib/types';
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

  const visit = useMemo(() => amc?.ppmVisits?.find(v => v.id === visitId), [amc, visitId]);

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

  const isLoading = isReportLoading || isAmcLoading || isCompanyProfileLoading;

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
        `}
        </style>

      <div className="space-y-2">
        <Card>
          <CardHeader className="p-2">
             <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                    {companyProfile?.logoUrl && (
                         <Avatar className="h-12 w-12">
                            <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} />
                            <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                    )}
                    <div>
                        <CardTitle className="font-headline text-base">{companyProfile?.name || 'Company Name'}</CardTitle>
                        <p className="text-xs text-muted-foreground">{companyProfile?.address}</p>
                        <p className="text-xs text-muted-foreground">
                            {companyProfile?.phone && <span>Phone: {companyProfile.phone} | </span>}
                            {companyProfile?.email && <span>Email: {companyProfile.email}</span>}
                        </p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-sm font-bold font-headline">PPM Service Report</h2>
                    <p className="text-xs text-muted-foreground">Report Date: {format(new Date(report.createdAt), 'PPP')}</p>
                </div>
            </div>
            <Separator className="my-1" />
            <CardDescription className="text-xs pt-1">
              For {amc?.name} ({amc?.clientName})
            </CardDescription>
          </CardHeader>
          <CardContent className="grid md:grid-cols-4 gap-2 text-xs p-2 pt-2">
            <div><span className="font-semibold">Visit Date:</span> {visit ? format(new Date(visit.scheduledDate), 'PPP') : 'Loading...'}</div>
            <div><span className="font-semibold">Technicians:</span> {visit ? (visit.members?.map(m => m.displayName).join(', ') || 'N/A') : 'Loading...'}</div>
            
            {amc?.amcType === 'ADMCC' && (
                <>
                    <div><span className="font-semibold">AMC Type:</span> ADMCC</div>
                    <div><span className="font-semibold">Entity ID:</span> {amc.mccId || 'N/A'}</div>
                    <div><span className="font-semibold">Total Cameras:</span> {amc.totalCamera ?? 'N/A'}</div>
                    <div><span className="font-semibold">Total NVRs:</span> {amc.totalNVR ?? 'N/A'}</div>
                </>
            )}
          </CardContent>
        </Card>

        {sortedCategories.map((category) => (
          <Card key={category}>
            <CardHeader className="p-2">
              <CardTitle className="text-sm">{category}</CardTitle>
            </CardHeader>
            <CardContent className="p-2 pt-0">
              <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead className="h-6 p-1 text-xs">Item</TableHead>
                        <TableHead className="h-6 p-1 text-xs">Status</TableHead>
                        <TableHead className="h-6 p-1 text-xs">Comment</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                  {groupedItems[category].map(item => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium p-1 text-xs">{item.item}</TableCell>
                      <TableCell className="p-1 text-xs">
                        <Badge className={statusColors[item.status]}>{item.status}</Badge>
                      </TableCell>
                      <TableCell className="p-1 text-xs">{item.comment || '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ))}

        {report.summary && (
          <Card>
              <CardHeader className="p-2">
                  <CardTitle className="text-sm">Summary & Recommendations</CardTitle>
              </CardHeader>
              <CardContent className="p-2 pt-0">
                  <p className="whitespace-pre-wrap text-xs">{report.summary}</p>
              </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
