
'use client';

import { useParams, useRouter } from 'next/navigation';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useMemo, useState, useEffect } from 'react';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import type { Project, ProjectHandover, CompanyProfile, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer, CheckCircle2, UserCheck } from 'lucide-react';
import { format } from 'date-fns';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import React from 'react';

/**
 * Utility to split an array into smaller chunks for the dual-column layout.
 */
const chunkArray = <T,>(arr: T[], size: number): T[][] => {
  if (!arr) return [];
  return Array.from({ length: Math.ceil(arr.length / size) }, (v, i) =>
    arr.slice(i * size, i * size + size)
  );
};

export default function ProjectCompletionReportPage() {
  const params = useParams<{ projectId: string }>();
  const { projectId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { profile } = useAuth();

  const [selectedSignatoryUids, setSelectedSignatoryUids] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);

  const projectRef = useMemoFirebase(() => (firestore ? doc(firestore, 'projects', projectId) : null), [firestore, projectId]);
  const { data: project, isLoading: isProjectLoading } = useDoc<Project>(projectRef);

  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const handoversQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'handovers'), where('projectId', '==', projectId));
  }, [firestore, projectId]);
  const { data: handovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversQuery);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const handoverInfo = useMemo(() => {
    return handovers?.find(h => h.status === 'accepted' || h.status === 'acknowledged');
  }, [handovers]);

  const allAvailableSignatories = useMemo(() => {
    if (!project || !allUsers) return [];
    return project.members
      .filter(m => m.role === 'owner' || m.role === 'editor' || m.role === 'lead')
      .map(m => {
        const user = allUsers.find(u => u.uid === m.uid);
        return user ? { ...user, projectRole: m.role } : null;
      })
      .filter((u): u is (UserProfile & { projectRole: string }) => !!u)
      .sort((a, b) => {
          const order = { owner: 0, lead: 1, editor: 2, viewer: 3 };
          return (order[a.projectRole as keyof typeof order] || 4) - (order[b.projectRole as keyof typeof order] || 4);
      });
  }, [project, allUsers]);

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
    // Only show print button for others if handover is finalized
    return !!handoverInfo;
  }, [profile, handoverInfo]);

  const isLoading = isProjectLoading || isCompanyLoading || isHandoversLoading || isUsersLoading;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Project Completion Report"
          subtitle="The requested project could not be found."
          icon={<CheckCircle2 className="h-5 w-5" />}
          actions={
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardContent className="p-6 text-sm text-gray-600">Project not found.</CardContent>
        </Card>
      </div>
    );
  }

  const completionDate = handoverInfo ? new Date(handoverInfo.requestedAt) : new Date(project.updatedAt);

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 print:p-0 print:pb-0 print:max-w-none print:space-y-0">
      <PageHeroBanner
        title="Project Completion Report"
        subtitle={`${project.name}${project.clientName ? ` • ${project.clientName}` : ''}`}
        badge="Completed"
        icon={<CheckCircle2 className="h-5 w-5" />}
        actions={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
            {canPrint && (
              <Button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Report
              </Button>
            )}
          </>
        }
      />

      <div className="max-w-4xl mx-auto pb-8 print:pb-0 print:max-w-none">
      {/* Signatory Selection - Hidden on Print */}
      <Card className="mb-6 print:hidden rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <CardTitle className="text-sm font-bold flex items-center gap-2 text-gray-900">
            <UserCheck className="h-4 w-4 text-[#2e5b3e]" />
            Signatory Selection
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
                  {sig.displayName || sig.email} ({
                    sig.projectRole === 'owner' ? 'PM' : 
                    sig.projectRole === 'lead' ? 'Lead' : 'Staff'
                  })
                </Label>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <style type="text/css" media="print">
        {`
            @page { size: auto; margin: 6mm; }
            body { font-size: 8.5pt; -webkit-print-color-adjust: exact; line-height: 1.1; background: #fff !important; }
            .no-print { display: none !important; }
            main { overflow: visible !important; padding: 0 !important; }
            .card { border: 1px solid #eee !important; border-radius: 4px !important; }
            section { break-inside: avoid; margin-bottom: 2px !important; }
            table { width: 100%; border-collapse: collapse; }
            th, td { padding: 1px 4px !important; border: 1px solid #eee !important; }
            .bg-muted\\/20 { background-color: #f9fafb !important; }
            .bg-muted\\/10 { background-color: #fcfcfc !important; }
            .signature-line { border-bottom: 1px dotted #ccc; width: 120px; display: inline-block; height: 10px; }
            .company-stamp { position: absolute; bottom: -10px; right: -10px; width: 80px; height: auto; opacity: 0.7; pointer-events: none; }
        `}
      </style>

      <div className="space-y-1">
        <Card className="print:shadow-none print:border shadow-sm overflow-hidden">
          <CardContent className="p-3 print:p-1.5">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-4">
                {companyProfile?.logoUrl && (
                  <Avatar className="h-[68px] w-[68px] print:h-[53px] print:w-[53px] rounded-lg">
                    <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} className="object-contain" />
                    <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                  </Avatar>
                )}
                <div>
                  <CardTitle className="font-headline text-2xl print:text-lg font-bold leading-tight">{companyProfile?.name || 'Company Name'}</CardTitle>
                  <p className="text-[8px] text-muted-foreground leading-none">{companyProfile?.address}</p>
                  <p className="text-[8px] text-muted-foreground mt-0.5">
                    {companyProfile?.phone && <span>{companyProfile.phone} | </span>}
                    {companyProfile?.email && <span>{companyProfile.email}</span>}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[8px] text-muted-foreground font-medium">Date: {format(completionDate, 'PPP')}</p>
              </div>
            </div>

            <div className="text-center py-2 border-y my-2 border-dashed border-primary/20">
                <h2 className="text-xl print:text-base font-black font-headline uppercase tracking-widest text-primary">Project Completion Report</h2>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-1.5 border-t pt-1.5">
              <div className="space-y-0.5">
                <p className="text-[7px] font-black uppercase text-muted-foreground tracking-widest">Site Information</p>
                <p className="text-[11px] font-bold leading-none">{project.name}</p>
                <p className="text-[9px] text-muted-foreground">{project.clientName}</p>
              </div>
              <div className="text-right space-y-0.5">
                <p className="text-[7px] font-black uppercase text-muted-foreground tracking-widest">Project Details</p>
                <p className="text-[9px] font-medium leading-none">Category: {project.category}</p>
                <p className="text-[9px] font-bold text-green-600">Status: COMPLETED</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <section>
          <Card className="print:shadow-none print:border shadow-sm">
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-muted/10">
                  <TableRow className="hover:bg-transparent">
                    {/* Headers for two sections: Left and Right */}
                    <TableHead className="h-5 px-3 py-0 text-[8px] font-black uppercase tracking-wider text-muted-foreground w-[30%]">Deliverable</TableHead>
                    <TableHead className="h-5 px-3 py-0 text-[8px] font-black uppercase tracking-wider text-muted-foreground text-center w-[10%]">Qty</TableHead>
                    <TableHead className="h-5 px-3 py-0 text-[8px] font-black uppercase tracking-wider text-muted-foreground w-[10%]">Status</TableHead>
                    
                    <TableHead className="h-5 px-3 py-0 text-[8px] font-black uppercase tracking-wider text-muted-foreground w-[30%] border-l">Deliverable</TableHead>
                    <TableHead className="h-5 px-3 py-0 text-[8px] font-black uppercase tracking-wider text-muted-foreground text-center w-[10%]">Qty</TableHead>
                    <TableHead className="h-5 px-3 py-0 text-[8px] font-black uppercase tracking-wider text-muted-foreground w-[10%]">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {project.workScopes.map((scope) => {
                    // Using chunkArray to create pairs of tasks for the dual-column display
                    const taskPairs = chunkArray(scope.tasks, 2);
                    return (
                      <React.Fragment key={scope.id}>
                        <TableRow className="bg-muted/30 hover:bg-muted/30 border-y">
                          <TableCell colSpan={6} className="h-6 px-3 py-0.5">
                            <span className="text-lg print:text-base font-black font-headline uppercase tracking-widest text-primary">{scope.name}</span>
                          </TableCell>
                        </TableRow>
                        {taskPairs.map((pair, pIdx) => (
                          <TableRow key={`${scope.id}-pair-${pIdx}`} className="h-5 hover:bg-transparent">
                            {/* Left Column Task */}
                            <TableCell className="px-3 py-0.5 text-[9px] font-medium text-foreground/90">{pair[0].name}</TableCell>
                            <TableCell className="px-3 py-0.5 text-center text-[9px] font-bold">
                              {pair[0].quantityDone ?? pair[0].quantity ?? '1'}
                            </TableCell>
                            <TableCell className="px-3 py-0.5 text-[8px] text-green-600 font-black uppercase tracking-tighter italic">
                              <div className="flex items-center gap-1">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                COMPLETED
                              </div>
                            </TableCell>

                            {/* Right Column Task (if exists) */}
                            {pair[1] ? (
                              <>
                                <TableCell className="px-3 py-0.5 text-[9px] font-medium text-foreground/90 border-l">{pair[1].name}</TableCell>
                                <TableCell className="px-3 py-0.5 text-center text-[9px] font-bold">
                                  {pair[1].quantityDone ?? pair[1].quantity ?? '1'}
                                </TableCell>
                                <TableCell className="px-3 py-0.5 text-[8px] text-green-600 font-black uppercase tracking-tighter italic">
                                  <div className="flex items-center gap-1">
                                    <CheckCircle2 className="h-2.5 w-2.5" />
                                    COMPLETED
                                  </div>
                                </TableCell>
                              </>
                            ) : (
                              <>
                                <TableCell className="border-l" />
                                <TableCell />
                                <TableCell />
                              </>
                            )}
                          </TableRow>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>

        <section>
          <Card className="print:shadow-none print:border shadow-sm">
            <div className="p-0.5 px-3 bg-muted/10 border-b">
              <span className="text-[7px] font-black uppercase tracking-wider text-muted-foreground">Completion Summary</span>
            </div>
            <CardContent className="p-1.5 px-3">
              <p className="text-[9px] leading-tight text-foreground/90 italic">
                This document formally verifies the completion of "{project.name}". All technical specifications have been met and the site is officially handed over to the client.
              </p>
            </CardContent>
          </Card>
        </section>

        <section className="pt-2 print:pt-1 mt-auto relative">
          <div className="grid grid-cols-2 gap-4 px-2">
            <div className="space-y-2 relative">
              <p className="text-[7px] font-black uppercase text-muted-foreground tracking-widest border-b pb-0.5">Technical Team</p>
              {signatories.map((sig) => (
                <div key={sig.uid} className="flex items-center gap-3 pt-0.5">
                  <div className="flex-1">
                    <p className="text-[9px] font-bold text-foreground leading-none">{sig.displayName || sig.email}</p>
                    <p className="text-[7px] text-muted-foreground uppercase font-medium mt-0.5">
                      {
                        sig.projectRole === 'owner' ? 'Project Manager' : 
                        sig.projectRole === 'lead' ? 'Project Lead' : 'Project Editor'
                      }
                    </p>
                  </div>
                  <div className="h-10 min-w-[120px] flex items-center justify-center bg-muted/5 border border-dashed rounded p-0.5 relative overflow-hidden">
                    {sig.signatureURL ? (
                      <img src={sig.signatureURL} alt="Signature" className="max-h-8 object-contain" />
                    ) : (
                      <div className="signature-line" />
                    )}
                  </div>
                </div>
              ))}
              {companyProfile?.stampUrl && (
                <img src={companyProfile.stampUrl} alt="Company Stamp" className="company-stamp" />
              )}
            </div>

            <div className="space-y-1">
              <p className="text-[7px] font-black uppercase text-muted-foreground tracking-widest border-b pb-0.5">Client Acknowledgement</p>
              <div className="flex items-center gap-3 pt-0.5">
                <div className="flex-1">
                  <p className="text-[9px] font-bold text-foreground leading-none">{handoverInfo?.representativeName || 'Customer Rep.'}</p>
                  <p className="text-[7px] text-muted-foreground uppercase font-medium mt-0.5">Stamp & Signature</p>
                </div>
                <div className="h-10 min-w-[120px] flex items-center justify-center border border-dashed rounded p-0.5">
                  <div className="signature-line" />
                </div>
              </div>
            </div>
          </div>
          <div className="text-center mt-2 opacity-50">
            <p className="text-[6px] text-muted-foreground italic uppercase tracking-widest">End of Service Document | crest project solutions</p>
          </div>
        </section>
      </div>
      </div>
    </div>
  );
}
