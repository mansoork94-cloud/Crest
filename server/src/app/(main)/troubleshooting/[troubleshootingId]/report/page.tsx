'use client';

import { useMemo, useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { Troubleshooting, CompanyProfile, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Printer, ShieldQuestion, Clock, UserCheck } from 'lucide-react';
import { format, differenceInMinutes } from 'date-fns';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

export default function TroubleshootingReportPage() {
  const params = useParams<{ troubleshootingId: string }>();
  const { troubleshootingId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { profile } = useAuth();

  const [selectedSignatoryUids, setSelectedSignatoryUids] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);

  const sessionRef = useMemoFirebase(() => (firestore ? doc(firestore, 'troubleshooting', troubleshootingId) : null), [firestore, troubleshootingId]);
  const { data: session, isLoading: isSessionLoading } = useDoc<Troubleshooting>(sessionRef);

  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const duration = useMemo(() => {
    if (!session?.timeIn || !session?.timeOut) return 'N/A';
    try {
        const start = new Date(session.timeIn);
        const end = new Date(session.timeOut);
        const diff = differenceInMinutes(end, start);
        if (diff < 0) return 'Invalid';
        const hours = Math.floor(diff / 60);
        const mins = diff % 60;
        return `${hours}h ${mins}m`;
    } catch (e) {
        return 'N/A';
    }
  }, [session]);

  const allAvailableTechnicians = useMemo(() => {
    if (!session || !allUsers) return [];
    
    // Combine primary members and assistants
    const uids = new Set([
        ...session.members.map(m => m.uid),
        ...(session.assistanceUids || [])
    ]);

    return Array.from(uids).map(uid => {
        const user = allUsers.find(u => u.uid === uid);
        const memberRole = session.members.find(m => m.uid === uid)?.role || 'Assistant';
        return user ? { ...user, roleInSession: memberRole } : null;
    }).filter((u): u is (UserProfile & { roleInSession: string }) => !!u);
  }, [session, allUsers]);

  useEffect(() => {
    if (allAvailableTechnicians.length > 0 && !initialized) {
      setSelectedSignatoryUids(allAvailableTechnicians.map(t => t.uid));
      setInitialized(true);
    }
  }, [allAvailableTechnicians, initialized]);

  const signatories = useMemo(() => {
    return allAvailableTechnicians.filter(t => selectedSignatoryUids.includes(t.uid));
  }, [allAvailableTechnicians, selectedSignatoryUids]);

  const isLoading = isSessionLoading || isCompanyLoading || isUsersLoading;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (!session) {
    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title="Report Not Found"
                subtitle="The requested troubleshooting session could not be located."
                icon={<ShieldQuestion className="h-5 w-5" />}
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
            <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-8 text-center text-xs text-gray-500">
                <p>Session not found.</p>
            </Card>
        </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 print:p-0 print:pb-0 print:max-w-none print:space-y-2">
      <PageHeroBanner
        title="Troubleshooting Service Report"
        subtitle={`${session.title} • ${session.clientName || 'General Site'}`}
        badge={`REF: TS-${session.id.slice(-6).toUpperCase()}`}
        icon={<ShieldQuestion className="h-5 w-5" />}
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
            <Button
              onClick={() => window.print()}
              className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" /> Print Report
            </Button>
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
            {allAvailableTechnicians.map(sig => (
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
                  <span className="text-primary font-bold">{sig.displayName || sig.email}</span> ({sig.roleInSession})
                </Label>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      
       <style type="text/css" media="print">
        {`
            @page { size: auto; margin: 8mm; }
            body { font-size: 9pt; -webkit-print-color-adjust: exact; line-height: 1.2; background: #fff !important; }
            .no-print { display: none !important; }
            main { overflow: visible !important; padding: 0 !important; }
            .card { border: 1px solid #eee !important; border-radius: 4px !important; }
            section { break-inside: avoid; margin-bottom: 10px !important; }
            .signature-line { border-bottom: 1px dotted #ccc; width: 150px; display: inline-block; height: 12px; }
            .company-stamp-trouble { position: absolute; bottom: -5px; right: -10px; width: 100px; height: auto; opacity: 0.7; pointer-events: none; }
            .text-primary { color: hsl(var(--primary)) !important; }
            .text-destructive { color: hsl(var(--destructive)) !important; }
        `}
        </style>

      <div className="space-y-4">
        <Card className="print:shadow-none print:border shadow-sm overflow-hidden">
          <CardContent className="p-6 print:p-4">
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
                    <p className="text-[10px] font-bold text-primary">REF: TS-{session.id.slice(-6).toUpperCase()}</p>
                    <p className="text-[9px] text-muted-foreground font-medium">Date: {format(new Date(session.date), 'PPP')}</p>
                </div>
            </div>

            <div className="text-center py-3 border-y my-4 border-dashed border-primary/20">
                <h2 className="text-base print:text-sm font-black font-headline uppercase tracking-widest text-foreground/80">Troubleshooting Service Report</h2>
            </div>
            
            <div className="grid grid-cols-2 gap-8 mt-2">
                <div className="space-y-1">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Client & Site Information</p>
                    <p className="text-sm font-bold leading-tight">{session.clientName || 'General Site'}</p>
                    <p className="text-[10px] text-muted-foreground">{session.projectName || 'N/A'}</p>
                    {session.concernPerson && <p className="text-[10px] text-foreground font-medium mt-1">Contact: {session.concernPerson}</p>}
                </div>
                <div className="text-right space-y-1">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Labor Details</p>
                    <p className="text-[10px] font-medium leading-tight">Time In: <span className="text-destructive font-bold">{session.timeIn ? format(new Date(session.timeIn), 'p') : 'N/A'}</span></p>
                    <p className="text-[10px] font-medium leading-tight">Time Out: <span className="text-destructive font-bold">{session.timeOut ? format(new Date(session.timeOut), 'p') : 'N/A'}</span></p>
                    <div className="flex justify-end items-center gap-2 mt-1">
                        <Clock className="h-3 w-3 text-primary" />
                        <span className="text-[10px] font-bold text-primary">Duration: {duration}</span>
                    </div>
                </div>
            </div>
          </CardContent>
        </Card>

        <section>
            <div className="flex items-center gap-2 mb-2 border-b border-primary/20 pb-1">
                <ShieldQuestion className="h-4 w-4 text-primary" />
                <h3 className="text-lg font-black uppercase tracking-widest text-primary">Incident Summary</h3>
            </div>
            <Card className="print:shadow-none print:border shadow-sm bg-muted/5">
                <CardHeader className="py-3 bg-muted/10 border-b">
                    <span className="text-[8px] font-black uppercase tracking-wider text-muted-foreground">Issue Description</span>
                </CardHeader>
                <CardContent className="py-4">
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{session.issueNotes || 'No notes recorded.'}</p>
                </CardContent>
            </Card>
        </section>

        <section>
            <div className="flex items-center gap-2 mb-2 border-b border-primary/20 pb-1">
                <UserCheck className="h-4 w-4 text-primary" />
                <h3 className="text-lg font-black uppercase tracking-widest text-primary">Resolution & Recommendations</h3>
            </div>
            <Card className="print:shadow-none print:border shadow-sm bg-muted/5">
                <CardHeader className="py-3 bg-muted/10 border-b">
                    <span className="text-[8px] font-black uppercase tracking-wider text-muted-foreground">Root Cause & Action Taken</span>
                </CardHeader>
                <CardContent className="py-4">
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{session.resolvedSummary || 'Pending resolution documentation.'}</p>
                </CardContent>
            </Card>
        </section>

        <section className="pt-8 mt-auto break-inside-avoid relative">
            <div className="grid grid-cols-2 gap-12 px-2">
                <div className="space-y-6 relative">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-1">Technical Personnel</p>
                    {signatories.map((sig) => (
                        <div key={sig.uid} className="flex items-center gap-4 pt-1">
                            <div className="flex-1">
                                <p className="text-[10px] font-bold text-primary leading-tight">{sig.displayName || sig.email}</p>
                                <p className="text-[8px] text-muted-foreground uppercase font-medium">({sig.roleInSession})</p>
                            </div>
                            <div className="h-14 min-w-[160px] flex items-center justify-center bg-muted/5 border border-dashed rounded p-1 relative">
                                {sig.signatureURL ? (
                                    <img src={sig.signatureURL} alt="Signature" className="max-h-12 object-contain" />
                                ) : (
                                    <div className="signature-line" />
                                )}
                            </div>
                        </div>
                    ))}
                    {signatories.length === 0 && (
                        <div className="h-14 min-w-[160px] flex items-center justify-center border border-dashed rounded p-1">
                            <div className="signature-line" />
                        </div>
                    )}
                    {companyProfile?.stampUrl && (
                      <img src={companyProfile.stampUrl} alt="Company Stamp" className="company-stamp-trouble" />
                    )}
                </div>

                <div className="space-y-6">
                    <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-1">Client Confirmation</p>
                    <div className="flex items-center gap-4 pt-1">
                        <div className="flex-1">
                            <p className="text-[10px] font-bold text-foreground leading-tight">{session.clientRepresentativeName || 'Authorized Signatory'}</p>
                            <p className="text-[8px] text-muted-foreground uppercase font-medium">Stamp & Signature</p>
                        </div>
                        <div className="h-14 min-w-[160px] flex items-center justify-center border border-dashed rounded p-1">
                            <div className="signature-line" />
                        </div>
                    </div>
                </div>
            </div>
            <div className="text-center mt-12 pt-4 border-t border-muted opacity-40">
                <p className="text-[7px] text-muted-foreground italic uppercase tracking-[0.2em]">Generated via Crest Project Solutions | Technical Audit Log</p>
            </div>
        </section>
      </div>
    </div>
  );
}
