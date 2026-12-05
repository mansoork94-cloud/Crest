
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
import { ArrowLeft, Printer, Award, UserCheck } from 'lucide-react';
import { format } from 'date-fns';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import React from 'react';

export default function ClassicCertificatePage() {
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
          title="Classic Completion Certificate"
          subtitle="The requested project could not be found."
          icon={<Award className="h-5 w-5" />}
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
        title="Classic Completion Certificate"
        subtitle={`${project.name}${project.clientName ? ` • ${project.clientName}` : ''}`}
        badge="Certificate"
        icon={<Award className="h-5 w-5" />}
        actions={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Project
            </Button>
            {canPrint && (
              <Button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Certificate
              </Button>
            )}
          </>
        }
      />

      <div className="max-w-5xl mx-auto pb-12 print:pb-0 print:max-w-none">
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
            @page { size: landscape; margin: 0; }
            body { -webkit-print-color-adjust: exact; background: #fff !important; }
            .no-print { display: none !important; }
            main { padding: 0 !important; }
            .cert-container { padding: 15mm !important; }
            .company-stamp-classic { position: absolute; bottom: 20px; right: 20px; width: 120px; height: auto; opacity: 0.8; z-index: 20; }
        `}
      </style>

      <Card className="print:shadow-none print:border-none shadow-xl border-8 border-double border-primary/20 bg-white dark:bg-white text-slate-900 overflow-hidden relative cert-container aspect-[1.414/1] flex flex-col items-center justify-between p-16 text-center">
        {/* Background watermark icon */}
        <div className="absolute inset-0 flex items-center justify-center opacity-[0.03] pointer-events-none">
            <Award className="w-[500px] h-[500px]" />
        </div>

        {/* Company Stamp for Classic */}
        {companyProfile?.stampUrl && (
          <img src={companyProfile.stampUrl} alt="Company Stamp" className="company-stamp-classic" />
        )}

        {/* Header */}
        <div className="z-10 space-y-6">
            <div className="flex flex-col items-center gap-4">
                {companyProfile?.logoUrl ? (
                    <img src={companyProfile.logoUrl} alt={companyProfile.name} className="h-28 w-auto object-contain" />
                ) : (
                    <div className="bg-primary p-4 rounded-xl">
                        <Award className="h-16 w-16 text-white" />
                    </div>
                )}
                <h3 className="font-headline text-2xl font-bold uppercase tracking-[0.2em] text-primary">{companyProfile?.name || 'Your Company Name'}</h3>
            </div>
            
            <div className="space-y-2">
                <h1 className="font-headline text-5xl font-black uppercase tracking-tighter text-slate-900">Certificate</h1>
                <h2 className="font-headline text-2xl font-light uppercase tracking-[0.4em] text-muted-foreground">Of Completion</h2>
            </div>
        </div>

        {/* Body */}
        <div className="z-10 space-y-8 my-8">
            <div className="space-y-4">
                <p className="text-xl font-medium italic text-muted-foreground">This is to certify that the project</p>
                <h2 className="text-4xl font-bold font-headline border-b-2 border-primary/30 pb-2 px-12 inline-block text-slate-900">{project.name}</h2>
            </div>

            <div className="space-y-4">
                <p className="text-xl font-medium italic text-muted-foreground">Successfully carried out for</p>
                <h3 className="text-3xl font-bold font-headline text-slate-800">{project.clientName}</h3>
            </div>

            <p className="max-w-2xl text-lg text-muted-foreground leading-relaxed">
                Has been completed in accordance with the established requirements and quality standards for 
                <span className="font-bold text-slate-900"> {project.category} </span> 
                on this day, <span className="font-bold text-slate-900">{format(completionDate, 'do MMMM, yyyy')}</span>.
            </p>
        </div>

        {/* Footer / Signatures */}
        <div className={cn(
          "z-10 w-full grid gap-12 pt-8",
          signatories.length + 1 > 3 ? "grid-cols-3" : "grid-cols-2"
        )}>
            {signatories.map((sig) => (
              <div key={sig.uid} className="flex flex-col items-center gap-2">
                  <div className="h-16 flex items-center justify-center border-b border-slate-300 w-full relative">
                      {sig.signatureURL ? (
                          <img src={sig.signatureURL} alt="Signature" className="max-h-12 object-contain absolute bottom-1" />
                      ) : (
                          <div className="w-full h-full border-b border-slate-300" />
                      )}
                  </div>
                  <p className="text-sm font-bold uppercase tracking-widest text-slate-900 mt-2">{sig.displayName || sig.email}</p>
                  <p className="text-[10px] uppercase font-medium text-muted-foreground">
                    {
                      sig.projectRole === 'owner' ? 'Project Manager' : 
                      sig.projectRole === 'lead' ? 'Project Lead' : 'Field Lead'
                    }
                  </p>
              </div>
            ))}

            <div className="flex flex-col items-center gap-2">
                <div className="h-16 flex items-center justify-center border-b border-slate-300 w-full relative">
                    {/* Space for client signature */}
                </div>
                <p className="text-sm font-bold uppercase tracking-widest text-slate-900 mt-2">{handoverInfo?.representativeName || 'Authorized Signatory'}</p>
                <p className="text-[10px] uppercase font-medium text-muted-foreground">Customer Acceptance</p>
            </div>
        </div>

        {/* Company Info Footer */}
        <div className="z-10 pt-12 text-[10px] text-muted-foreground/60 uppercase tracking-widest flex flex-col items-center">
            <p>{companyProfile?.address}</p>
            <div className="flex gap-4 mt-1">
                {companyProfile?.phone && <span>{companyProfile.phone}</span>}
                {companyProfile?.email && <span>{companyProfile.email}</span>}
                {companyProfile?.website && <span>{companyProfile.website}</span>}
            </div>
        </div>
      </Card>
      </div>
    </div>
  );
}
