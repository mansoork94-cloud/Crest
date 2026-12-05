
'use client';

import { useParams, useRouter } from 'next/navigation';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useProjects } from '@/context/projects-context';
import { notFound } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Printer, Users, Clock, ClipboardCheck, History, UserCheck, FolderKanban, Building, Calendar, LayoutGrid, CheckCircle2, FileJson } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { format, formatDistanceToNow } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import type { CompanyProfile, UserProfile, GroupWorkLog, Project, Task } from '@/lib/types';
import { doc, collection } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { useMemo } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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

export default function ProjectProgressReportPage() {
  const params = useParams<{ projectId: string }>();
  const { projectId } = params;
  const router = useRouter();
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const firestore = useFirestore();

  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const project = projects.find(p => p.id === projectId);

  const serviceHistory = useMemo(() => {
    if (!project) return [];
    let logs: GroupWorkLog[] = project.groupWorkLogs || [];
    if (project.allowMultipleSites && project.projectSites) {
        project.projectSites.forEach(s => {
            if (s.groupWorkLogs) {
                logs = [...logs, ...s.groupWorkLogs.map(l => ({ ...l, siteName: s.name } as any))];
            }
        });
    }
    return logs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [project]);

  const staffMembers = useMemo(() => {
    if (!project || !allUsers || !serviceHistory) return [];
    
    const activeStaffUids = new Set<string>();
    serviceHistory.forEach(log => {
        log.users.forEach(u => activeStaffUids.add(u.uid));
    });

    return Array.from(activeStaffUids).map(uid => {
        const user = allUsers.find(u => u.uid === uid);
        if (!user) return null;

        const memberInfo = project.members.find(m => m.uid === uid);
        return { 
            ...user, 
            projectRole: memberInfo?.role || 'staff' 
        };
    }).filter((u): u is (UserProfile & { projectRole: string }) => !!u);
  }, [project, allUsers, serviceHistory]);

  const isLoading = isProjectsLoading || isCompanyProfileLoading || isUsersLoading;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (!project) {
    return notFound();
  }
  
  const scopes = project.allowMultipleSites 
    ? (project.projectSites || []).flatMap(s => s.workScopes || [])
    : project.workScopes || [];

  const allTasks = scopes.flatMap(ws => ws.tasks || []);
  const totalQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
  const totalQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
  const completionPercentage = totalQuantity > 0 ? (totalQuantityDone / totalQuantity) * 100 : (allTasks.length > 0 && allTasks.every(t => t.status === 'Done') ? 100 : 0);
  
  const totalHoursLogged = serviceHistory.reduce((acc, log) => acc + log.hours, 0);

  const totalHoursRequired = allTasks.reduce((acc, task) => {
    if (task.minutesPerQty && task.quantity) {
      return acc + (task.minutesPerQty * task.quantity) / 60;
    }
    return acc;
  }, 0);

  const handleExportJSON = () => {
    const data = {
        project: {
            id: project.id,
            name: project.name,
            client: project.clientName,
            category: project.category,
            completion: completionPercentage.toFixed(2) + '%',
            totalQuantity,
            totalQuantityDone,
            totalHoursLogged,
        },
        workScopes: project.workScopes,
        projectSites: project.projectSites || [],
        serviceHistory,
        staff: staffMembers.map(s => ({ uid: s.uid, name: s.displayName, role: s.projectRole })),
        auditDate: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `project-audit-${project.id}-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderTaskTableDualColumn = (tasks: Task[]) => {
      const taskPairs = chunkArray(tasks, 2);
      return (
          <Table>
                <TableHeader className="bg-muted/10">
                    <TableRow className="h-6 hover:bg-transparent border-none">
                        <TableHead className="text-[7pt] font-black uppercase px-2 py-0 h-6 w-[35%]">Task</TableHead>
                        <TableHead className="text-[7pt] font-black uppercase text-center py-0 h-6 w-[15%]">Qty</TableHead>
                        <TableHead className="text-[7pt] font-black uppercase px-2 py-0 h-6 w-[35%] border-l">Task</TableHead>
                        <TableHead className="text-[7pt] font-black uppercase text-center py-0 h-6 w-[15%]">Qty</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {taskPairs.map((pair, idx) => (
                        <TableRow key={idx} className="h-6 hover:bg-transparent border-none">
                            <TableCell className="px-2 py-0 h-6 min-w-0">
                                <div className="flex items-center gap-1.5 truncate">
                                    <span className="font-bold text-[7.5pt] text-foreground/90 truncate">{pair[0].name}</span>
                                    {pair[0].status === 'Done' && <CheckCircle2 className="h-2.5 w-2.5 text-green-600 shrink-0" />}
                                </div>
                            </TableCell>
                            <TableCell className="px-2 py-0 h-6 text-center">
                                <span className="font-black text-[7.5pt] text-primary">{pair[0].quantityDone || 0}</span>
                                <span className="text-[7pt] opacity-30 mx-0.5">/</span>
                                <span className="text-[7pt] opacity-60 font-bold">{pair[0].quantity || '1'}</span>
                            </TableCell>
                            
                            {pair[1] ? (
                                <>
                                    <TableCell className="px-2 py-0 h-6 min-w-0 border-l">
                                        <div className="flex items-center gap-1.5 truncate">
                                            <span className="font-bold text-[7.5pt] text-foreground/90 truncate">{pair[1].name}</span>
                                            {pair[1].status === 'Done' && <CheckCircle2 className="h-2.5 w-2.5 text-green-600 shrink-0" />}
                                        </div>
                                    </TableCell>
                                    <TableCell className="px-2 py-0 h-6 text-center">
                                        <span className="font-black text-[7.5pt] text-primary">{pair[1].quantityDone || 0}</span>
                                        <span className="text-[7pt] opacity-30 mx-0.5">/</span>
                                        <span className="text-[7pt] opacity-60 font-bold">{pair[1].quantity || '1'}</span>
                                    </TableCell>
                                </>
                            ) : (
                                <>
                                    <TableCell className="border-l py-0 h-6" />
                                    <TableCell className="py-0 h-6" />
                                </>
                            )}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
      );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 print:p-0 print:pb-0 print:max-w-none print:space-y-0">
      <PageHeroBanner
        title="Progress Audit Log"
        subtitle={`${project.name}${project.clientName ? ` • ${project.clientName}` : ''}`}
        badge={`${completionPercentage.toFixed(0)}% Complete`}
        icon={<ClipboardCheck className="h-5 w-5" />}
        actions={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleExportJSON}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
            >
              <FileJson className="h-3.5 w-3.5" />
              Export JSON Audit
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => window.print()}
              className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Compressed Audit
            </Button>
          </>
        }
      />

      <div className="max-w-5xl mx-auto pb-4 print:pb-0 print:max-w-none">

      <style type="text/css" media="print">
        {`
            @page { size: portrait;  margin: 6mm; }
            body { font-size: 8.5pt; -webkit-print-color-adjust: exact; background: white !important; line-height: 1.1; }
            .no-print { display: none !important; }
            main { overflow: visible !important; padding: 0 !important; }
            section { break-inside: avoid; margin-bottom: 2mm !important; }
            .card { border: 1px solid #e2e8f0 !important; box-shadow: none !important; border-radius: 4px !important; }
            .text-primary { color: hsl(var(--primary)) !important; }
            table { width: 100% !important; border-collapse: collapse !important; border: 1px solid #f1f5f9 !important; }
            th, td { border: 1px solid #f1f5f9 !important; padding: 2px 4px !important; }
        `}
      </style>
      
      <div className="space-y-2 print:space-y-1">
        {/* Extreme Compact Header */}
        <Card className="print:shadow-none print:border shadow-sm overflow-hidden border-primary/20">
          <CardContent className="p-3 print:p-1.5 bg-muted/5">
            <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                    {companyProfile?.logoUrl && (
                         <img src={companyProfile.logoUrl} alt="Logo" className="h-10 w-auto object-contain" />
                    )}
                    <div>
                        <h1 className="text-base font-black font-headline uppercase leading-none text-primary">{companyProfile?.name}</h1>
                        <p className="text-[7.5pt] text-muted-foreground mt-0.5">{companyProfile?.address}</p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-sm font-black uppercase tracking-tighter text-foreground/60">Progress Audit Log</h2>
                    <p className="text-[7pt] text-muted-foreground">ID: PRJ-{project.id.slice(-6).toUpperCase()} | {format(new Date(), 'PP p')}</p>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-2 border-t pt-1.5">
              <div className="space-y-0.5">
                <p className="text-[10pt] font-black leading-none">{project.name}</p>
                <p className="text-[8pt] text-primary font-black uppercase tracking-wide">{project.clientName}</p>
              </div>
              <div className="text-right space-y-1">
                <div className="flex justify-end items-center gap-3">
                    <span className="text-[7pt] font-black uppercase text-muted-foreground tracking-widest">Completion</span>
                    <span className="text-base font-black leading-none text-primary">{completionPercentage.toFixed(0)}%</span>
                    <Progress value={completionPercentage} className="h-1 w-16" />
                </div>
                <p className="text-[7pt] font-bold text-muted-foreground uppercase">{project.category} • Launched {formatSafeDate(project.startDate, 'MMM yyyy')}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Deliverables Section - Optimized Dual Column */}
        <section className="space-y-1">
            <div className="flex items-center gap-2 px-1 border-b border-primary/10 pb-0.5">
                <ClipboardCheck className="h-3 w-3 text-primary shrink-0" />
                <h3 className="text-[8.5pt] font-black uppercase tracking-widest text-primary">Technical Deliverable Matrix</h3>
            </div>
            
            {project.allowMultipleSites ? (
                project.projectSites?.map(site => (
                    <div key={site.id} className="break-inside-avoid">
                        <div className="flex items-center gap-2 px-2 bg-muted/40 py-1 rounded-t border-x border-t">
                            <LayoutGrid className="h-2.5 w-2.5 text-foreground/40" />
                            <h4 className="font-black text-[7.5pt] uppercase tracking-tight text-foreground/80">{site.name}</h4>
                        </div>
                        {site.workScopes?.map(scope => (
                            <div key={scope.id} className="border rounded-sm overflow-hidden mb-1">
                                <div className="px-2 py-0.5 bg-muted/10 border-b flex justify-between items-center">
                                    <span className="text-[7pt] font-black uppercase tracking-tighter text-muted-foreground/80">{scope.name}</span>
                                    <span className="text-[6.5pt] font-bold text-muted-foreground/50">{scope.tasks.length} items</span>
                                </div>
                                {renderTaskTableDualColumn(scope.tasks)}
                            </div>
                        ))}
                    </div>
                ))
            ) : (
                <div className="grid grid-cols-1 gap-1">
                    {project.workScopes?.map(scope => (
                        <div key={scope.id} className="border rounded-sm overflow-hidden break-inside-avoid">
                            <div className="px-2 py-0.5 bg-muted/10 border-b flex justify-between items-center">
                                <span className="text-[7.5pt] font-black uppercase tracking-widest text-primary/80">{scope.name}</span>
                                <span className="text-[6.5pt] font-bold text-muted-foreground/60">{scope.tasks.length} items</span>
                            </div>
                            {renderTaskTableDualColumn(scope.tasks)}
                        </div>
                    ))}
                </div>
            )}
        </section>

        {/* Audit Metrics & Log - Compact Side-by-Side */}
        <section className="break-inside-avoid pt-1">
             <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 border-b border-primary/10 pb-0.5">
                        <History className="h-2.5 w-2.5 text-primary" />
                        <h3 className="text-[8pt] font-black uppercase tracking-widest text-primary">Service Audit Log</h3>
                    </div>
                    {serviceHistory.length > 0 ? (
                        <div className="rounded-sm border overflow-hidden">
                            <Table>
                                <TableHeader className="bg-muted/20 h-5">
                                    <TableRow className="hover:bg-transparent border-none">
                                        <TableHead className="text-[6pt] font-black uppercase h-5 py-0 px-2">Date</TableHead>
                                        <TableHead className="text-[6pt] font-black uppercase h-5 py-0 text-center">Hrs</TableHead>
                                        <TableHead className="text-[6pt] font-black uppercase h-5 py-0 px-2 border-l">Location</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {serviceHistory.slice(0, 15).map((log) => (
                                        <TableRow key={log.id} className="h-5 hover:bg-transparent border-none">
                                            <TableCell className="text-[7pt] font-bold py-0 h-5">{format(new Date(log.date), 'MMM dd, yy')}</TableCell>
                                            <TableCell className="text-[7pt] font-black text-primary text-center py-0 h-5">{log.hours.toFixed(1)}</TableCell>
                                            <TableCell className="text-[6.5pt] uppercase truncate max-w-[80px] py-0 h-5 border-l">{(log as any).siteName || 'Main'}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="py-2 text-center border border-dashed rounded text-[7pt] text-muted-foreground italic">No service sessions recorded.</div>
                    )}
                </div>

                <div className="space-y-1">
                    <div className="flex items-center gap-2 border-b border-primary/10 pb-0.5">
                        <Users className="h-2.5 w-2.5 text-primary" />
                        <h3 className="text-[8pt] font-black uppercase tracking-widest text-primary">Technical Team</h3>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                        {staffMembers.map((staff) => (
                            <div key={staff.uid} className="flex items-center gap-1.5 p-1 border rounded bg-muted/5 min-w-0">
                                <div className="h-5 w-5 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                    <span className="text-[6pt] text-primary font-black uppercase leading-none">{staff.displayName?.charAt(0)}</span>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="font-bold text-[7pt] truncate leading-none">{staff.displayName}</p>
                                    <p className="text-[5.5pt] text-muted-foreground uppercase mt-0.5 truncate leading-none">
                                        {
                                          staff.projectRole === 'owner' ? 'PM' : 
                                          staff.projectRole === 'lead' ? 'Lead' : 'Staff'
                                        }
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                    
                    <div className="pt-1.5">
                        <div className="p-2 border border-dashed rounded bg-primary/5 space-y-1">
                            <div className="flex justify-between items-center">
                                <span className="text-[6.5pt] font-black uppercase text-muted-foreground">Cumulative Effort</span>
                                <span className="text-[8pt] font-black text-primary">{totalHoursLogged.toFixed(1)} <span className="text-[6pt] font-bold">Hrs</span></span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-[6.5pt] font-black uppercase text-muted-foreground">Verified Units</span>
                                <span className="text-[8pt] font-black">{totalQuantityDone} <span className="text-[6pt] font-bold">Units</span></span>
                            </div>
                        </div>
                    </div>
                </div>
             </div>
        </section>

        {/* Minimized Bottom Acknowledgement */}
        <section className="pt-3 mt-4 border-t relative break-inside-avoid opacity-80">
            <div className="grid grid-cols-2 gap-12 px-2">
                <div className="space-y-4">
                    <div className="border-b border-slate-200 pb-1">
                        <p className="text-[7pt] font-black uppercase text-primary leading-none">Audit Verified By:</p>
                    </div>
                    <div className="text-left">
                         <p className="text-[6.5pt] font-black uppercase tracking-widest text-slate-400">Technical Ops Manager</p>
                         <p className="text-[5pt] text-slate-300 italic leading-none mt-1">Crest Project Solutions</p>
                    </div>
                </div>
                <div className="space-y-4 text-right">
                    <div className="border-b border-slate-200 pb-1">
                        <p className="text-[7pt] font-black uppercase text-muted-foreground leading-none">Client Acceptance:</p>
                    </div>
                    <div>
                        <p className="text-[6.5pt] font-black uppercase tracking-widest text-slate-400">Authorized Signatory</p>
                        <p className="text-[5pt] text-slate-300 italic leading-none mt-1">{project.clientName}</p>
                    </div>
                </div>
            </div>
            
            <div className="text-center mt-6 opacity-30">
                <p className="text-[5.5pt] text-slate-500 uppercase tracking-[0.4em] font-black italic">High-Fidelity Technical Audit Log • Page 1 of 1</p>
            </div>
        </section>
      </div>
      </div>
    </div>
  );
}

function formatSafeDate(dateStr: string | undefined | null, formatStr: string) {
    if (!dateStr) return 'N/A';
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return 'N/A';
        return format(d, formatStr);
    } catch (e) {
        return 'N/A';
    }
}
