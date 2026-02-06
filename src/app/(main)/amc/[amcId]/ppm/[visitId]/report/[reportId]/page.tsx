
'use client';

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { PPMReport, AMC } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Printer, Edit } from 'lucide-react';
import { format } from 'date-fns';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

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

  const amcRef = useMemoFirebase(() => (firestore && report?.amcId ? doc(firestore, 'amcs', report.amcId) : null), [firestore, report]);
  const { data: amc, isLoading: isAmcLoading } = useDoc<AMC>(amcRef);

  const visit = useMemo(() => amc?.ppmVisits?.find(v => v.id === (report?.visitId || visitId)), [amc, report, visitId]);

  const groupedItems = useMemo(() => {
    if (!report?.items) return {};
    return report.items.reduce((acc, item) => {
      if (!acc[item.category]) {
        acc[item.category] = [];
      }
      acc[item.category].push(item);
      return acc;
    }, {} as Record<string, PPMReport['items']>);
  }, [report]);

  const canEdit = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const isLoading = isReportLoading || (report && isAmcLoading);

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

  if (!report) {
    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href={`/amc/${amcId}`}>
                    <ArrowLeft />
                    Back to AMC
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
          <Link href={`/amc/${amcId}`}>
            <ArrowLeft />
            Back to AMC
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
            @page { size: auto;  margin: 20mm; }
            body { -webkit-print-color-adjust: exact; }
            .no-print { display: none !important; }
        `}
        </style>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="font-headline text-3xl">PPM Service Report</CardTitle>
            <CardDescription>
              For {amc?.name || <Skeleton className="h-4 w-32 inline-block" />} ({amc?.clientName || <Skeleton className="h-4 w-24 inline-block" />})
            </CardDescription>
          </CardHeader>
          <CardContent className="grid md:grid-cols-3 gap-4 text-sm">
            <div><span className="font-semibold">Visit Date:</span> {visit ? format(new Date(visit.scheduledDate), 'PPP') : 'Loading...'}</div>
            <div><span className="font-semibold">Report Date:</span> {format(new Date(report.createdAt), 'PPP')}</div>
            <div><span className="font-semibold">Technicians:</span> {visit ? (visit.members?.map(m => m.displayName).join(', ') || 'N/A') : 'Loading...'}</div>
          </CardContent>
        </Card>

        {Object.entries(groupedItems).map(([category, items]) => (
          <Card key={category}>
            <CardHeader>
              <CardTitle>{category}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Item</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Comment</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map(item => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.item}</TableCell>
                      <TableCell>
                        <Badge className={statusColors[item.status]}>{item.status}</Badge>
                      </TableCell>
                      <TableCell>{item.comment || '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ))}

        <Card>
            <CardHeader>
                <CardTitle>Summary & Recommendations</CardTitle>
            </CardHeader>
            <CardContent>
                <p className="whitespace-pre-wrap">{report.summary || 'No summary provided.'}</p>
            </CardContent>
        </Card>
      </div>
    </>
  );
}
