'use client';

import { useMemo, useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { PPMReport, AMC, CompanyProfile, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { ArrowLeft, Printer, Edit, UserCheck, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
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
  const router = useRouter();
  const { profile } = useAuth();

  const [selectedSignatoryUids, setSelectedSignatoryUids] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);

  const reportRef = useMemoFirebase(() => (firestore ? doc(firestore, 'ppm-reports', reportId) : null), [firestore, reportId]);
  const { data: report, isLoading: isReportLoading } = useDoc<PPMReport>(reportRef);

  const amcRef = useMemoFirebase(() => (firestore ? doc(firestore, 'amcs', amcId) : null), [firestore, amcId]);
  const { data: amc, isLoading: isAmcLoading } = useDoc<AMC>(amcRef);
  
  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const visit = useMemo(() => amc?.ppmVisits?.find(v => v.id === visitId), [amc, visitId]);

  const allAvailableSignatories = useMemo(() => {
    if (!visit?.members || !allUsers) return [];
    return visit.members.map(m => {
      const user = allUsers.find(u => u.uid === m.uid);
      return user ? { ...user } : null;
    }).filter((u): u is UserProfile => !!u);
  }, [visit, allUsers]);

  useEffect(() => {
    if (allAvailableSignatories.length > 0 && !initialized) {
      setSelectedSignatoryUids(allAvailableSignatories.map(s => s.uid));
      setInitialized(true);
    }
  }, [allAvailableSignatories, initialized]);

  const signatories = useMemo(() => {
    return allAvailableSignatories.filter(s => selectedSignatoryUids.includes(s.uid));
  }, [allAvailableSignatories, selectedSignatoryUids]);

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
            <Button variant="ghost" onClick={() => router.back()} className="mb-6">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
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
        <Button variant="ghost" onClick={() => router.back()}>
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
            <Button onClick={() => window.print()} className="gap-2">
                <Printer className="mr-2 h-4 w-4" /> Print
            </Button>
        </div>
      </div>

      {/* Signatory Selection - Hidden on Print */}
      <Card className="mb-6 print:hidden border-primary/20 bg-primary/5">
        <CardHeader className="py-3 px-4">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-primary" />
            Technician Signature Selection
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <div className="flex flex-wrap gap-4">
            {allAvailableSignatories.map(sig => (
              <div key={sig.uid} className="flex items-center space-x-2">
                <Checkbox 
                  id={`sig-${sig.uid}`} 
                  checked={selectedSignatoryUids.includes(sig.uid)}
                  onCheckedChange={(checked) => {
                    setSelectedSignatoryUids(prev => 
                      checked ? [...prev, sig.uid] : prev.filter(uid => uid !== sig.uid)
                    );
                  }}
                />
                <Label htmlFor={`sig-${sig.uid}`} className="text-xs cursor-pointer font-medium">
                  {sig.displayName || sig.email}
                </Label>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      
       <style type="text/css" media="print">
        {`
            @page { size: auto; margin: 8mm; }
            body { font-size: 8.5pt; -webkit-print-color-adjust: exact; line-height: 1.1; background: #fff !important; }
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
        <Card className="print:shadow-none print:border shadow-sm overflow-hidden">
          <CardContent className="p-4 print:p-2">
             <div className="flex justify-between items-start">
                <div className="flex items-center gap-4">
                    {companyProfile?.logoUrl && (
                         <Avatar className="h-16 w-16 print:h-12 print:w-12 rounded-lg">
                            <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} className="object-contain" />
                            <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                    )}
                    <div>
                        <CardTitle className="font-headline text-2xl print:text-lg font-bold leading-tight">{companyProfile?.name || 'Company Name'}</CardTitle>
                        <p className="text-[9px] text-muted-foreground leading-none">{companyProfile?.address}</p>
                        <p className="text-[9px] text-muted-foreground mt-1">
                            {companyProfile?.phone && <span>{companyProfile.phone} | </span>}
                            {companyProfile?.email && <span>{companyProfile.email}</span>}
                        </p>
                    </div>
                </div>
                <div className="text-right">
                    <p className="text-[9px] text-muted-foreground font-medium">Date: {format(new Date(report.createdAt), 'PPP')}</p>
                </div>
            </div>

            <div className="text-center py-2 border-y my-3 border-dashed border-primary/20">
                <h2 className="text-xl print:text-base font-black font-headline uppercase tracking-widest text-primary">PPM Service Report</h2>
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
                    <p className="text-[10px] font-bold text-green-600">Status: COMPLETED</p>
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

        <section>
            <Card className="print:shadow-none print:border shadow-sm">
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/10">
                            <TableRow className="hover:bg-transparent">
                                <TableHead className="h-6 px-3 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground w-1/2">Service Checklist Item</TableHead>
                                <TableHead className="h-6 px-3 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground text-center w-24">Status</TableHead>
                                <TableHead className="h-6 px-3 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground">Observations / Action Taken</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortedCategories.map((category) => (
                                <React.Fragment key={category}>
                                    <TableRow className="bg-muted/30 hover:bg-muted/30 border-y">
                                        <TableCell colSpan={3} className="h-6 px-3 py-0.5">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-primary">{category}</span>
                                        </TableCell>
                                    </TableRow>
                                    {groupedItems[category].map(item => (
                                        <TableRow key={item.id} className="h-6 hover:bg-transparent">
                                            <TableCell className="px-3 py-0.5 text-[10px] font-medium text-foreground/90">{item.item}</TableCell>
                                            <TableCell className="px-3 py-0.5 text-center">
                                                <Badge variant="outline" className={cn(
                                                    "h-4 text-[8px] font-black uppercase tracking-tighter border-none",
                                                    item.status === 'OK' ? "bg-green-100 text-green-800" : 
                                                    item.status === 'Needs Repair' ? "bg-yellow-100 text-yellow-800" :
                                                    "bg-red-100 text-red-800"
                                                )}>
                                                    {item.status}
                                                </Badge>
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
                    <p className="whitespace-pre-wrap text-[10px] leading-tight text-foreground/90 italic">{report.summary}</p>
                </CardContent>
            </Card>
          </section>
        )}

        <section className="pt-4 mt-auto">
            <div className="grid grid-cols-2 gap-8 px-2">
                <div className="space-y-4">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-1">Technical Team</p>
                    {signatories.map((sig) => (
                        <div key={sig.uid} className="flex items-center gap-4 pt-1">
                            <div className="flex-1">
                                <p className="text-[10px] font-bold text-foreground leading-tight">{sig.displayName || sig.email}</p>
                                <p className="text-[8px] text-muted-foreground uppercase font-medium">Technician</p>
                            </div>
                            <div className="h-12 min-w-[140px] flex items-center justify-center bg-muted/5 border border-dashed rounded p-1">
                                {sig.signatureURL ? (
                                    <img src={sig.signatureURL} alt="Signature" className="max-h-10 object-contain" />
                                ) : (
                                    <div className="signature-line" />
                                )}
                            </div>
                        </div>
                    ))}
                    {signatories.length === 0 && (
                        <div className="h-12 min-w-[140px] flex items-center justify-center border border-dashed rounded p-1">
                            <div className="signature-line" />
                        </div>
                    )}
                </div>

                <div className="space-y-2">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-1">Client Verification</p>
                    <div className="flex items-center gap-4 pt-1">
                        <div className="flex-1">
                            <p className="text-[10px] font-bold text-foreground leading-tight">{report.clientRepresentativeName || 'Authorized Signatory'}</p>
                            <p className="text-[8px] text-muted-foreground uppercase font-medium">Customer Signature</p>
                        </div>
                        <div className="h-12 min-w-[140px] flex items-center justify-center border border-dashed rounded p-1">
                            <div className="signature-line" />
                        </div>
                    </div>
                </div>
            </div>
            <div className="text-center mt-6 pt-4 border-t border-muted opacity-40">
                <p className="text-[7px] text-muted-foreground italic uppercase tracking-[0.2em]">Generated via Crest Project Solutions | End of Service Report</p>
            </div>
        </section>
      </div>
    </div>
  );
}
