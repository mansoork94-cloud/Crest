
'use client';

import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState, useEffect } from 'react';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import type { Project, ProjectHandover, CompanyProfile, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer, CheckCircle2, ClipboardList, UserCheck } from 'lucide-react';
import { format } from 'date-fns';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import React from 'react';

export default function TechnicalCompletionReportPage() {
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
    return <Skeleton className="h-screen w-full" />;
  }

  if (!project) {
    return (
      <div className="p-6">
        <Button variant="ghost" onClick={() => router.back()} className="mb-6">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Project
        </Button>
        <p>Project not found.</p>
      </div>
    );
  }

  const completionDate = handoverInfo ? new Date(handoverInfo.requestedAt) : new Date(project.updatedAt);

  return (
    <div className="max-w-5xl mx-auto pb-8">
      <div className="flex justify-between items-center mb-4 print:hidden">
        <Button variant="ghost" onClick={() => router.back()}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Project
        </Button>
        {canPrint && (
          <Button onClick={() => window.print()} className="gap-2">
            <Printer className="h-4 w-4" /> Print
          </Button>
        )}
      </div>

      {/* Signatory Selection - Hidden on Print */}
      <Card className="mb-6 print:hidden border-primary/20 bg-primary/5">
        <CardHeader className="py-3 px-4">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-primary" />
            Signatory Selection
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
            @page { size: auto; margin: 8mm; }
            body { font-size: 8.5pt; -webkit-print-color-adjust: exact; line-height: 1.2; background: #fff !important; }
            .no-print { display: none !important; }
            main { overflow: visible !important; padding: 0 !important; }
            .card { border: 1px solid #eee !important; border-radius: 4px !important; }
            section { break-inside: avoid; margin-bottom: 6px !important; }
            .signature-line { border-bottom: 1px dotted #ccc; width: 140px; display: inline-block; height: 12px; }
            .deliverable-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
            .company-stamp-technical { position: absolute; bottom: 0px; right: 0px; width: 100px; height: auto; opacity: 0.7; pointer-events: none; }
        `}
      </style>

      <div className="space-y-3">
        {/* Header Section */}
        <Card className="print:shadow-none print:border shadow-sm overflow-hidden">
          <CardContent className="p-4 print:p-2">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-4">
                {companyProfile?.logoUrl && (
                  <Avatar className="h-20 w-20 print:h-14 print:w-14 rounded-lg">
                    <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} className="object-contain" />
                    <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                  </Avatar>
                )}
                <div>
                  <CardTitle className="font-headline text-2xl print:text-lg font-bold text-primary">{companyProfile?.name || 'Company Name'}</CardTitle>
                  <p className="text-[10px] text-muted-foreground leading-none">{companyProfile?.address}</p>
                  <p className="text-[9px] text-muted-foreground mt-1">
                    {companyProfile?.phone && <span>{companyProfile.phone} | </span>}
                    {companyProfile?.email && <span>{companyProfile.email}</span>}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-primary font-bold">Ref: PRJ-{project.id.slice(-6).toUpperCase()}</p>
                <p className="text-[9px] text-muted-foreground">Date: {format(completionDate, 'PPP')}</p>
              </div>
            </div>

            <div className="text-center py-3 border-y my-3 border-dashed border-primary/20">
                <h2 className="text-2xl font-black font-headline uppercase tracking-widest text-foreground/80">Project Completion Report</h2>
            </div>

            <div className="grid grid-cols-2 gap-6 mt-3 border-t border-dashed pt-3">
              <div className="space-y-1">
                <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Client & Site</p>
                <p className="text-sm font-bold leading-none">{project.clientName}</p>
                <p className="text-xs font-medium text-foreground/70">{project.name}</p>
              </div>
              <div className="text-right space-y-1">
                <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Project Scope</p>
                <div className="flex justify-end items-center gap-2">
                    <p className="text-xs font-bold uppercase text-primary">{project.category}</p>
                    <Badge className="bg-green-100 text-green-800 text-[8px] h-4 uppercase font-black tracking-tighter">Verified 100%</Badge>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Deliverables Segregated by Scope */}
        <div className="space-y-4">
            {project.workScopes.map((scope) => (
                <section key={scope.id} className="break-inside-avoid">
                    <div className="flex items-center gap-2 mb-2 border-b border-primary/20 pb-1">
                        <ClipboardList className="h-3 w-3 text-primary" />
                        <h3 className="text-xl font-black uppercase tracking-widest text-primary">{scope.name}</h3>
                    </div>
                    <div className="deliverable-grid">
                        {scope.tasks.map(task => (
                            <div key={task.id} className="flex items-center justify-between p-2 border rounded-sm bg-muted/5 group">
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold text-foreground/90 truncate pr-2">{task.name}</p>
                                    <p className="text-[8px] text-muted-foreground uppercase font-medium">Verified Status: COMPLETED</p>
                                </div>
                                <div className="flex items-center gap-2 flex-shrink-0">
                                    <Badge variant="outline" className="h-5 text-[9px] font-bold bg-white px-1.5 border-primary/30">
                                        Qty: {task.quantityDone ?? task.quantity ?? '1'}
                                    </Badge>
                                    <div className="h-4 w-4 rounded-full bg-green-500 flex items-center justify-center">
                                        <CheckCircle2 className="h-2.5 w-2.5 text-white" />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            ))}
        </div>

        {/* Footer / Signatures Section */}
        <section className="pt-4 mt-auto">
          <div className="grid grid-cols-2 gap-8">
            <div className="space-y-4 relative">
              <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-1">Internal Verification</p>
              {signatories.map((sig) => (
                <div key={sig.uid} className="flex items-center gap-4 pt-1">
                  <div className="flex-1">
                    <p className="text-[10px] font-bold text-foreground leading-tight">{sig.displayName || sig.email}</p>
                    <p className="text-[8px] text-muted-foreground uppercase font-medium">
                      {
                        sig.projectRole === 'owner' ? 'Project Manager' : 
                        sig.projectRole === 'lead' ? 'Project Lead' : 'Field Lead'
                      }
                    </p>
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
              {companyProfile?.stampUrl && (
                <img src={companyProfile.stampUrl} alt="Company Stamp" className="company-stamp-technical" />
              )}
            </div>

            <div className="space-y-2">
              <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-1">Client Handover Receipt</p>
              <div className="flex items-center gap-4 pt-1">
                <div className="flex-1">
                  <p className="text-[10px] font-bold text-foreground leading-tight">{handoverInfo?.representativeName || 'Authorized Signatory'}</p>
                  <p className="text-[8px] text-muted-foreground uppercase font-medium">Stamp & Signature</p>
                </div>
                <div className="h-12 min-w-[140px] flex items-center justify-center border border-dashed rounded p-1">
                  <div className="signature-line" />
                </div>
              </div>
            </div>
          </div>
          <div className="text-center mt-6 pt-4 border-t border-muted opacity-40">
            <p className="text-[7px] text-muted-foreground italic uppercase tracking-[0.2em]">Generated via Crest Project Solutions | Page 1 of 1</p>
          </div>
        </section>
      </div>
    </div>
  );
}
