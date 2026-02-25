'use client';

import { useParams, useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import type { Project, ProjectHandover, CompanyProfile, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer, Award, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

export default function ProjectCertificatePage() {
  const params = useParams<{ projectId: string }>();
  const { projectId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { profile } = useAuth();

  // Data fetching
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

  // Derived data
  const handoverInfo = useMemo(() => {
    return handovers?.find(h => h.status === 'accepted' || h.status === 'acknowledged');
  }, [handovers]);

  const projectManager = useMemo(() => {
    if (!project || !allUsers) return null;
    const owner = project.members.find(m => m.role === 'owner');
    return allUsers.find(u => u.uid === owner?.uid);
  }, [project, allUsers]);

  const isLoading = isProjectLoading || isCompanyLoading || isHandoversLoading || isUsersLoading;

  if (isLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

  if (!project) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4">
        <p>Project not found.</p>
        <Button onClick={() => router.back()}>Go Back</Button>
      </div>
    );
  }

  const completionDate = handoverInfo ? new Date(handoverInfo.requestedAt) : new Date(project.updatedAt);

  return (
    <div className="max-w-5xl mx-auto pb-12">
      {/* Header Actions */}
      <div className="flex justify-between items-center mb-8 print:hidden">
        <Button variant="ghost" onClick={() => router.back()}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Project
        </Button>
        <Button onClick={() => window.print()} className="gap-2">
          <Printer className="h-4 w-4" /> Print Certificate
        </Button>
      </div>

      {/* Print Styles */}
      <style type="text/css" media="print">
        {`
          @page { size: landscape; margin: 0; }
          body { padding: 0; margin: 0; background: white; }
          .no-print { display: none !important; }
          main { padding: 0 !important; overflow: visible !important; }
          .certificate-container { 
            width: 100%; 
            height: 100vh; 
            border: none !important; 
            padding: 40px !important;
            box-shadow: none !important;
          }
          .cert-border {
            border: 15px double #82a08f !important;
            height: calc(100vh - 80px);
          }
        `}
      </style>

      {/* Certificate Content */}
      <Card className="certificate-container relative bg-white overflow-hidden shadow-2xl border-[20px] border-double border-primary/20 p-12 md:p-20 aspect-[1.414/1]">
        <div className="cert-border h-full w-full border-4 border-primary/40 p-8 flex flex-col items-center text-center relative">
          
          {/* Decorative Corner Icons */}
          <Award className="absolute top-4 left-4 h-12 w-12 text-primary/20" />
          <Award className="absolute top-4 right-4 h-12 w-12 text-primary/20" />
          <Award className="absolute bottom-4 left-4 h-12 w-12 text-primary/20" />
          <Award className="absolute bottom-4 right-4 h-12 w-12 text-primary/20" />

          {/* Company Branding */}
          <div className="mb-8 flex flex-col items-center gap-2">
            {companyProfile?.logoUrl && (
              <img src={companyProfile.logoUrl} alt="Company Logo" className="h-20 w-auto mb-2 object-contain" />
            )}
            <h2 className="text-xl font-headline font-bold uppercase tracking-widest text-muted-foreground">
              {companyProfile?.name || 'Crest Project Management'}
            </h2>
          </div>

          {/* Certificate Title */}
          <div className="my-6 space-y-2">
            <h1 className="text-5xl md:text-6xl font-headline font-black text-primary tracking-tight">
              CERTIFICATE
            </h1>
            <p className="text-xl md:text-2xl font-medium tracking-[0.3em] text-muted-foreground uppercase">
              Of Completion
            </p>
          </div>

          <div className="w-24 h-1 bg-primary/30 my-6" />

          {/* Certificate Body */}
          <div className="max-w-2xl space-y-6">
            <p className="text-lg text-muted-foreground italic">
              This is to officially certify that the project
            </p>
            
            <h3 className="text-3xl md:text-4xl font-bold text-foreground font-headline">
              {project.name}
            </h3>

            <p className="text-lg text-muted-foreground">
              undertaken for
            </p>

            <h4 className="text-2xl font-bold text-foreground">
              {project.clientName}
            </h4>

            <p className="text-sm md:text-base leading-relaxed text-muted-foreground px-4">
              has been successfully completed in accordance with the specified requirements and quality standards. 
              The project scope included <span className="font-bold text-foreground">{project.category}</span> and was delivered 
              with full technical compliance on the date stated below.
            </p>
          </div>

          {/* Details Grid */}
          <div className="mt-12 grid grid-cols-2 gap-12 w-full max-w-xl text-sm uppercase tracking-wider font-bold">
            <div className="space-y-1">
              <p className="text-muted-foreground text-[10px]">Completion Date</p>
              <p className="border-b-2 border-primary/20 pb-1">{format(completionDate, 'MMMM dd, yyyy')}</p>
            </div>
            <div className="space-y-1">
              <p className="text-muted-foreground text-[10px]">Project Category</p>
              <p className="border-b-2 border-primary/20 pb-1">{project.category}</p>
            </div>
          </div>

          {/* Signatures */}
          <div className="mt-auto pt-12 grid grid-cols-2 gap-20 w-full max-w-3xl">
            {/* Project Manager Signature */}
            <div className="flex flex-col items-center gap-2">
              <div className="h-16 flex items-end justify-center w-full">
                {projectManager?.signatureURL ? (
                  <img src={projectManager.signatureURL} alt="PM Signature" className="max-h-16 object-contain" />
                ) : (
                  <div className="w-full border-b border-muted-foreground/40 h-px mb-2" />
                )}
              </div>
              <p className="text-sm font-bold text-foreground leading-none">{projectManager?.displayName || 'Authorized Signatory'}</p>
              <p className="text-[10px] text-muted-foreground uppercase font-medium">Project Manager</p>
            </div>

            {/* Client Signature */}
            <div className="flex flex-col items-center gap-2">
              <div className="h-16 flex items-end justify-center w-full">
                <div className="w-full border-b border-muted-foreground/40 h-px mb-2" />
              </div>
              <p className="text-sm font-bold text-foreground leading-none">{handoverInfo?.representativeName || 'Authorized Client Rep.'}</p>
              <p className="text-[10px] text-muted-foreground uppercase font-medium">Client Acceptance</p>
            </div>
          </div>

          {/* Footer Ribbon */}
          <div className="absolute -bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center">
             <div className="bg-primary text-primary-foreground px-8 py-2 rounded-full shadow-lg flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="h-4 w-4" />
                VERIFIED COMPLETION
             </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
