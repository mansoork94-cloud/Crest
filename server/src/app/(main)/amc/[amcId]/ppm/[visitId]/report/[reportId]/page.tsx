
'use client';

import { useMemo, useState, useEffect } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { PPMReport, AMC, CompanyProfile, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { ArrowLeft, Printer, Edit, UserCheck, ClipboardList } from 'lucide-react';
import { format } from 'date-fns';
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
      return user ? { ...user, visitRole: m.role } : null;
    }).filter((u): u is (UserProfile & { visitRole: string }) => !!u);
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

  const canPrint = useMemo(() => {
    if (!profile) return false;
    if (profile.role === 'admin') return true;
    // For others, only allow printing if the visit status is Completed
    return visit?.status === 'Completed';
  }, [profile, visit]);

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
      const cats = Object.keys(groupedItems);
      return cats.sort((a, b) => {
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
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title="Report Not Found"
                subtitle="The requested PPM report could not be found."
                icon={<ClipboardList className="h-5 w-5" />}
                actions={
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.back()}
                        className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                    >
                        <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                        Back
                    </Button>
                }
            />
            <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100">
                    <CardTitle className="text-base font-bold text-gray-900">Report Not Found</CardTitle>
                </CardHeader>
                <CardContent className="p-6 text-xs text-gray-500">
                    <p>The requested PPM report could not be found.</p>
                </CardContent>
            </Card>
        </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 print:p-0 print:pb-0 print:max-w-none print:space-y-2">
      <PageHeroBanner
        title="PPM Service Report"
        subtitle={`${amc?.name || 'AMC Contract'} • Visit Date: ${visit ? format(new Date(visit.scheduledDate), 'MMM dd, yyyy') : 'N/A'}`}
        badge={visit?.status || 'Report'}
        icon={<ClipboardList className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.back()}
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back
            </Button>
            {canEdit && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
              >
                <Link href={`/amc/${amcId}/ppm/${visitId}/report/${reportId}/edit`}>
                  <Edit className="mr-1.5 h-3.5 w-3.5" /> Edit
                </Link>
              </Button>
            )}
            {canPrint && (
              <Button
                onClick={() => window.print()}
                className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" /> Print Report
              </Button>
            )}
          </>
        }
      />

      {/* Signatory Selection - Hidden on Print */}
      <Card className="print:hidden rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[#52ab76]" />
            Technician Signature Selection
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 sm:px-5">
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
                  {sig.displayName || sig.email} ({sig.visitRole})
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
            section { break-inside: avoid; margin-bottom: 6px !important; }
            .bg-muted\\/20 { background-color: #f9fafb !important; }
            .bg-muted\\/5 { background-color: #fcfcfc !important; }
            .signature-line { border-bottom: 1px dotted #ccc; width: 150px; display: inline-block; height: 12px; }
            .checklist-grid { display: grid !important; grid-template-columns: repeat(2, 1fr) !important; gap: 6px !important; }
            .company-stamp-ppm { position: absolute; bottom: -5px; right: -10px; width: 100px; height: auto; opacity: 0.7; pointer-events: none; }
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
                <h2 className="text-2xl print:text-base font-black font-headline uppercase tracking-widest text-foreground/80">PPM Service Report</h2>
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

        {sortedCategories.map((category) => (
            <section key={category} className="break-inside-avoid">
                <div className="flex items-center gap-2 mb-2 border-b border-primary/20 pb-1">
                    <ClipboardList className="h-3 w-3 text-primary" />
                    <h3 className="text-xl print:text-base font-black uppercase tracking-widest text-primary">{category}</h3>
                </div>
                <div className="checklist-grid grid grid-cols-1 md:grid-cols-2 gap-2">
                    {groupedItems[category].map(item => (
                        <div key={item.id} className="p-2 border rounded-sm bg-muted/5 flex flex-col gap-1">
                            <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold text-foreground/90 leading-tight truncate pr-2">{item.item}</p>
                                    <p className="text-[8px] text-muted-foreground uppercase font-medium mt-0.5">Status Check</p>
                                </div>
                                <Badge variant="outline" className={cn(
                                    "h-4 text-[8px] font-black uppercase tracking-tighter border-none flex-shrink-0",
                                    item.status === 'OK' ? "bg-green-100 text-green-800" : 
                                    item.status === 'Needs Repair' ? "bg-yellow-100 text-yellow-800" :
                                    item.status === 'Needs Replacement' ? "bg-red-100 text-red-800" :
                                    "bg-gray-100 text-gray-800"
                                )}>
                                    {item.status}
                                </Badge>
                            </div>
                            {item.comment && (
                                <p className="text-[9px] text-muted-foreground italic leading-tight border-t border-muted-foreground/10 pt-1">
                                    {item.comment}
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            </section>
        ))}

        {report.summary && (
          <section className="break-inside-avoid">
            <Card className="print:shadow-none print:border shadow-sm overflow-hidden">
                <div className="p-1 px-3 bg-muted/10 border-b">
                    <span className="text-[8px] font-black uppercase tracking-wider text-muted-foreground">Summary & Recommendations</span>
                </div>
                <CardContent className="p-2 px-3">
                    <p className="whitespace-pre-wrap text-[10px] leading-tight text-foreground/90 italic">{report.summary}</p>
                </CardContent>
            </Card>
          </section>
        )}

        <section className="pt-4 mt-auto break-inside-avoid relative">
            <div className="grid grid-cols-2 gap-8 px-2">
                <div className="space-y-4 relative">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-1">Technical Team</p>
                    {signatories.map((sig) => (
                        <div key={sig.uid} className="flex items-center gap-4 pt-1">
                            <div className="flex-1">
                                <p className="text-[10px] font-bold text-foreground leading-tight">{sig.displayName || sig.email}</p>
                                <p className="text-[8px] text-muted-foreground uppercase font-medium">Technician ({sig.visitRole})</p>
                            </div>
                            <div className="h-12 min-w-[140px] flex items-center justify-center bg-muted/5 border border-dashed rounded p-1 relative">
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
                    {companyProfile?.stampUrl && (
                      <img src={companyProfile.stampUrl} alt="Company Stamp" className="company-stamp-ppm" />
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
