'use client';

import { useParams, useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { useFirestore, useDoc, useMemoFirebase, useAuth, useCollection } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import type { Project, ProjectHandover, CompanyProfile, UserProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import React from 'react';

export default function ProjectCompletionReportPage() {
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

  const leadTechnician = useMemo(() => {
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
      <div className="p-6">
        <Button variant="ghost" onClick={() => router.back()} className="mb-6">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>
        <p>Project not found.</p>
      </div>
    );
  }

  const completionDate = handoverInfo ? new Date(handoverInfo.requestedAt) : new Date(project.updatedAt);

  return (
    <div className="max-w-4xl mx-auto pb-12">
      <div className="flex justify-between items-center mb-4 print:hidden">
        <Button variant="ghost" onClick={() => router.back()}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>
        <Button onClick={() => window.print()} className="gap-2">
          <Printer className="h-4 w-4" /> Print Report
        </Button>
      </div>

      <style type="text/css" media="print">
        {`
            @page { size: auto; margin: 8mm; }
            body { font-size: 8.5pt; -webkit-print-color-adjust: exact; line-height: 1.1; }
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
              <div className="flex items-center gap-2">
                {companyProfile?.logoUrl && (
                  <Avatar className="h-12 w-12 print:h-10 print:w-10 rounded-lg">
                    <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} className="object-contain" />
                    <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                  </Avatar>
                )}
                <div>
                  <CardTitle className="font-headline text-base print:text-sm font-bold">{companyProfile?.name || 'Company Name'}</CardTitle>
                  <p className="text-[9px] text-muted-foreground leading-tight">{companyProfile?.address}</p>
                  <p className="text-[9px] text-muted-foreground">
                    {companyProfile?.phone && <span>{companyProfile.phone} | </span>}
                    {companyProfile?.email && <span>{companyProfile.email}</span>}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <h2 className="text-xs font-black font-headline uppercase tracking-tighter text-primary">Project Completion Report</h2>
                <p className="text-[9px] text-muted-foreground font-medium">Date: {format(completionDate, 'PPP')}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-2 border-t pt-2">
              <div className="space-y-0.5">
                <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Site Information</p>
                <p className="text-xs font-bold leading-tight">{project.name}</p>
                <p className="text-[10px] text-muted-foreground">{project.clientName}</p>
              </div>
              <div className="text-right space-y-0.5">
                <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest">Project Details</p>
                <p className="text-[10px] font-medium leading-tight">Category: {project.category}</p>
                <p className="text-[10px] font-medium leading-tight">Status: COMPLETED</p>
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
                    <TableHead className="h-6 px-3 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground w-1/2">Deliverables & Completed Tasks</TableHead>
                    <TableHead className="h-6 px-3 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground text-center w-24">Quantity</TableHead>
                    <TableHead className="h-6 px-3 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground">Verification</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {project.workScopes.map((scope) => (
                    <React.Fragment key={scope.id}>
                      <TableRow className="bg-muted/30 hover:bg-muted/30 border-y">
                        <TableCell colSpan={3} className="h-5 px-3 py-0.5">
                          <span className="text-[9px] font-black uppercase tracking-widest text-primary">{scope.name}</span>
                        </TableCell>
                      </TableRow>
                      {scope.tasks.map(task => (
                        <TableRow key={task.id} className="h-6 hover:bg-transparent">
                          <TableCell className="px-3 py-0.5 text-[10px] font-medium text-foreground/90">{task.name}</TableCell>
                          <TableCell className="px-3 py-0.5 text-center text-[10px] font-bold">
                            {task.quantityDone ?? task.quantity ?? '1'} Units
                          </TableCell>
                          <TableCell className="px-3 py-0.5 text-[9px] text-green-600 font-black uppercase tracking-tighter italic">
                            <div className="flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              VERIFIED
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </React.Fragment>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>

        <section>
          <Card className="print:shadow-none print:border shadow-sm">
            <div className="p-1 px-3 bg-muted/10 border-b">
              <span className="text-[8px] font-black uppercase tracking-wider text-muted-foreground">Completion Summary</span>
            </div>
            <CardContent className="p-2 px-3">
              <p className="text-[10px] leading-tight text-foreground/90">
                This report formally confirms the successful completion of the "{project.name}" project. All specified deliverables 
                under the listed work scopes have been inspected, tested, and verified for compliance with technical standards and client requirements.
              </p>
            </CardContent>
          </Card>
        </section>

        <section className="pt-4 print:pt-2">
          <div className="grid grid-cols-2 gap-4 px-2">
            <div className="space-y-1">
              <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-0.5">Internal Verification</p>
              <div className="flex items-center gap-3 pt-1">
                <div className="flex-1">
                  <p className="text-[10px] font-bold text-foreground leading-none">{leadTechnician?.displayName || 'Project Manager'}</p>
                  <p className="text-[8px] text-muted-foreground uppercase font-medium mt-0.5">Authorised Signatory</p>
                </div>
                <div className="h-10 min-w-[100px] flex items-center justify-center bg-muted/5 border border-dashed rounded p-1">
                  {leadTechnician?.signatureURL ? (
                    <img src={leadTechnician.signatureURL} alt="PM Signature" className="max-h-8 object-contain" />
                  ) : (
                    <div className="signature-line" />
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[8px] font-black uppercase text-muted-foreground tracking-widest border-b pb-0.5">Client Acceptance</p>
              <div className="flex items-center gap-3 pt-1">
                <div className="flex-1">
                  <p className="text-[10px] font-bold text-foreground leading-none">{handoverInfo?.representativeName || 'Customer Rep.'}</p>
                  <p className="text-[8px] text-muted-foreground uppercase font-medium mt-0.5">Customer Signature</p>
                </div>
                <div className="h-10 min-w-[100px] flex items-center justify-center border border-dashed rounded p-1">
                  <div className="signature-line" />
                </div>
              </div>
            </div>
          </div>
          <div className="text-center mt-4 opacity-50">
            <p className="text-[7px] text-muted-foreground italic uppercase tracking-widest">Official Project Completion Document</p>
          </div>
        </section>
      </div>
    </div>
  );
}
