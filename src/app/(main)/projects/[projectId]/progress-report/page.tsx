'use client';

import { useParams, useRouter } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import { notFound } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Printer, Users, Clock, ClipboardCheck, History, UserCheck, FolderKanban, Building, Calendar, LayoutGrid } from 'lucide-react';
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

const statusStyles: Record<string, string> = {
    'Done': 'bg-green-100 text-green-800 border-green-200',
    'In Progress': 'bg-blue-100 text-blue-800 border-blue-200',
    'To-do': 'bg-gray-100 text-gray-800 border-gray-200',
};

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
    return <Skeleton className="h-screen w-full" />;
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

  const renderTaskTableDualColumn = (tasks: Task[]) => {
      const taskPairs = chunkArray(tasks, 2);
      return (
          <Table>
                <TableHeader className="bg-muted/10">
                    <TableRow className="h-8 hover:bg-transparent">
                        <TableHead className="text-[7pt] font-black uppercase px-2 w-[35%]">Deliverable Task</TableHead>
                        <TableHead className="text-[7pt] font-black uppercase text-center w-[15%]">Qty Done / Total</TableHead>
                        <TableHead className="text-[7pt] font-black uppercase px-2 w-[35%] border-l">Deliverable Task</TableHead>
                        <TableHead className="text-[7pt] font-black uppercase text-center w-[15%]">Qty Done / Total</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {taskPairs.map((pair, idx) => (
                        <TableRow key={idx} className="h-8 hover:bg-transparent">
                            <TableCell className="px-2 py-0.5 min-w-0">
                                <div className="flex items-center gap-2 truncate">
                                    <span className="font-bold text-[8pt] text-foreground/90 truncate">{pair[0].name}</span>
                                    <Badge variant="outline" className={cn("text-[6pt] h-3.5 px-1 uppercase leading-none border-none", statusStyles[pair[0].status])}>{pair[0].status}</Badge>
                                </div>
                            </TableCell>
                            <TableCell className="px-2 py-0.5 text-center">
                                <span className="font-black text-[8pt] text-primary">{pair[0].quantityDone || 0}</span>
                                <span className="mx-0.5 opacity-30">/</span>
                                <span className="text-[7pt] opacity-60 font-bold">{pair[0].quantity || '1'}</span>
                            </TableCell>
                            
                            {pair[1] ? (
                                <>
                                    <TableCell className="px-2 py-0.5 min-w-0 border-l">
                                        <div className="flex items-center gap-2 truncate">
                                            <span className="font-bold text-[8pt] text-foreground/90 truncate">{pair[1].name}</span>
                                            <Badge variant="outline" className={cn("text-[6pt] h-3.5 px-1 uppercase leading-none border-none", statusStyles[pair[1].status])}>{pair[1].status}</Badge>
                                        </div>
                                    </TableCell>
                                    <TableCell className="px-2 py-0.5 text-center">
                                        <span className="font-black text-[8pt] text-primary">{pair[1].quantityDone || 0}</span>
                                        <span className="mx-0.5 opacity-30">/</span>
                                        <span className="text-[7pt] opacity-60 font-bold">{pair[1].quantity || '1'}</span>
                                    </TableCell>
                                </>
                            ) : (
                                <>
                                    <TableCell className="border-l" />
                                    <TableCell />
                                </>
                            )}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
      );
  }

  return (
    <div className="max-w-5xl mx-auto pb-8 print:pb-2">
      <div className="flex justify-between items-center mb-4 print:hidden">
        <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="mr-2 h-4 w-4" /> 
            Back
        </Button>
        <Button onClick={() => window.print()} className="gap-2">
          <Printer className="mr-2 h-4 w-4" /> Print Compressed Report
        </Button>
      </div>

      <style type="text/css" media="print">
        {`
            @page { size: portrait;  margin: 8mm; }
            body { font-size: 8pt; -webkit-print-color-adjust: exact; background: white !important; line-height: 1.15; }
            .no-print { display: none !important; }
            main { overflow: visible !important; padding: 0 !important; }
            section { break-inside: avoid; margin-bottom: 4mm !important; }
            .card { border: 1px solid #eee !important; box-shadow: none !important; }
            .badge { border: 1px solid #ddd !important; padding: 1px 3px !important; border-radius: 3px !important; }
            .text-primary { color: hsl(var(--primary)) !important; }
            .table-tight td, .table-tight th { padding: 2px 4px !important; }
        `}
      </style>
      
      <div className="space-y-4 print:space-y-1">
        {/* Compact Header */}
        <Card className="print:shadow-none print:border shadow-sm overflow-hidden">
          <CardContent className="p-4 print:p-2">
            <div className="flex justify-between items-start">
                <div className="flex items-center gap-4">
                    {companyProfile?.logoUrl && (
                         <img src={companyProfile.logoUrl} alt="Logo" className="h-12 w-auto object-contain" />
                    )}
                    <div>
                        <h1 className="text-lg font-black font-headline uppercase leading-tight text-primary">{companyProfile?.name}</h1>
                        <p className="text-[7pt] text-muted-foreground leading-none">{companyProfile?.address}</p>
                        <p className="text-[7pt] text-muted-foreground mt-0.5">
                            {companyProfile?.phone && <span>{companyProfile.phone} | </span>}
                            {companyProfile?.email && <span>{companyProfile.email}</span>}
                        </p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-base font-black uppercase tracking-tighter text-foreground/70">Technical Progress Audit</h2>
                    <p className="text-[7pt] text-muted-foreground font-bold uppercase tracking-widest">Ref: PRJ-{project.id.slice(-6).toUpperCase()}</p>
                    <p className="text-[7pt] text-muted-foreground">Generated: {format(new Date(), 'PP p')}</p>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-3 border-y py-2 border-dashed border-primary/20">
              <div className="space-y-0.5">
                <p className="text-[6pt] font-black uppercase text-muted-foreground tracking-widest">Project Identity</p>
                <p className="text-[10pt] font-bold leading-tight">{project.name}</p>
                <p className="text-[8pt] text-primary font-black uppercase">{project.clientName}</p>
              </div>
              <div className="text-right space-y-2">
                <div className="flex justify-end items-center gap-4">
                  <div className="text-right">
                    <p className="text-[6pt] font-black uppercase text-muted-foreground tracking-widest leading-none">Completion</p>
                    <p className="text-lg font-black leading-none mt-1">{completionPercentage.toFixed(0)}%</p>
                  </div>
                  <div className="w-24">
                    <Progress value={completionPercentage} className="h-1.5" />
                  </div>
                </div>
                <div className="flex justify-end gap-3 text-[7pt] font-bold text-muted-foreground">
                    <span>Started: {formatSafeDate(project.startDate, 'MMM yyyy')}</span>
                    <Badge variant="outline" className="h-4 text-[6pt] font-black uppercase border-primary/20 text-primary">{project.category}</Badge>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Deliverables Breakdown - Integrated and Dual Column */}
        <section className="space-y-2">
            <div className="flex items-center gap-2 mb-1 border-b border-primary/20 pb-0.5">
                <ClipboardCheck className="h-3 w-3 text-primary" />
                <h3 className="text-[9pt] font-black uppercase tracking-widest text-primary">Technical Deliverable Matrix</h3>
            </div>
            
            {project.allowMultipleSites ? (
                project.projectSites?.map(site => (
                    <div key={site.id} className="space-y-1 break-inside-avoid">
                        <div className="flex items-center gap-2 px-2 bg-muted/20 py-0.5 rounded border">
                            <LayoutGrid className="h-3 w-3 text-foreground/40" />
                            <h4 className="font-black text-[8pt] uppercase tracking-tight text-foreground/80">{site.name}</h4>
                            <span className="text-[7pt] text-muted-foreground italic ml-auto">{site.workScopes?.length || 0} work scopes defined</span>
                        </div>
                        {site.workScopes?.map(scope => (
                            <div key={scope.id} className="border-x border-b rounded-sm overflow-hidden mb-1">
                                <div className="px-3 py-0.5 bg-muted/10 border-b flex justify-between items-center">
                                    <span className="text-[7pt] font-black uppercase tracking-tighter text-muted-foreground">{scope.name}</span>
                                    <span className="text-[6pt] font-bold text-muted-foreground/60">{scope.tasks.length} sub-tasks</span>
                                </div>
                                {renderTaskTableDualColumn(scope.tasks)}
                            </div>
                        ))}
                    </div>
                ))
            ) : (
                <div className="space-y-1">
                    {project.workScopes?.map(scope => (
                        <div key={scope.id} className="border rounded-sm overflow-hidden break-inside-avoid">
                            <div className="px-3 py-0.5 bg-muted/10 border-b flex justify-between items-center">
                                <span className="text-[8pt] font-black uppercase tracking-widest text-primary">{scope.name}</span>
                                <span className="text-[7pt] font-bold text-muted-foreground">{scope.tasks.length} items</span>
                            </div>
                            {renderTaskTableDualColumn(scope.tasks)}
                        </div>
                    ))}
                </div>
            )}
        </section>

        {/* Audit Metrics & Log - Compacted */}
        <section className="break-inside-avoid">
             <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <div className="flex items-center gap-2 border-b border-primary/20 pb-0.5">
                        <History className="h-3 w-3 text-primary" />
                        <h3 className="text-[9pt] font-black uppercase tracking-widest text-primary">Chronological Audit Log</h3>
                    </div>
                    {serviceHistory.length > 0 ? (
                        <div className="rounded-sm border overflow-hidden">
                            <Table className="table-tight">
                                <TableHeader className="bg-muted/30 h-6">
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead className="text-[6pt] font-black uppercase h-6">Date</TableHead>
                                        <TableHead className="text-[6pt] font-black uppercase h-6">Hours</TableHead>
                                        <TableHead className="text-[6pt] font-black uppercase h-6">Site</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {serviceHistory.map((log) => (
                                        <TableRow key={log.id} className="h-6 hover:bg-transparent">
                                            <TableCell className="text-[7pt] font-bold">{format(new Date(log.date), 'MMM dd, yyyy')}</TableCell>
                                            <TableCell className="text-[7pt] font-black text-primary">{log.hours.toFixed(2)}</TableCell>
                                            <TableCell className="text-[6pt] uppercase truncate max-w-[100px]">{(log as any).siteName || 'Main'}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="p-4 text-center border border-dashed rounded text-[7pt] text-muted-foreground italic">No service sessions recorded.</div>
                    )}
                </div>

                <div className="space-y-2">
                    <div className="flex items-center gap-2 border-b border-primary/20 pb-0.5">
                        <Users className="h-3 w-3 text-primary" />
                        <h3 className="text-[9pt] font-black uppercase tracking-widest text-primary">Technical Team</h3>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                        {staffMembers.map((staff) => (
                            <div key={staff.uid} className="flex items-center gap-2 p-1.5 border rounded bg-muted/5">
                                <Avatar className="h-6 w-6 border-none shadow-none">
                                    <AvatarFallback className="text-[7pt] bg-primary/10 text-primary font-bold">{staff.displayName?.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                    <p className="font-bold text-[7pt] truncate leading-none">{staff.displayName}</p>
                                    <p className="text-[6pt] text-muted-foreground uppercase mt-0.5 truncate">{staff.jobTitle || 'Technician'}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                    
                    <div className="pt-2">
                        <Card className="bg-primary/5 border-dashed shadow-none">
                            <CardContent className="p-2 space-y-1">
                                <div className="flex justify-between items-center">
                                    <span className="text-[7pt] font-black uppercase text-muted-foreground">Total Cumulative Effort</span>
                                    <span className="text-[9pt] font-black text-primary">{totalHoursLogged.toFixed(2)} <span className="text-[6pt] font-bold">Hrs</span></span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-[7pt] font-black uppercase text-muted-foreground">Verified Deliverables</span>
                                    <span className="text-[9pt] font-black">{totalQuantityDone} <span className="text-[6pt] font-bold">Units</span></span>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </div>
             </div>
        </section>

        {/* Minimized Footer Acknowledgement */}
        <section className="pt-6 mt-6 border-t relative break-inside-avoid">
            <div className="grid grid-cols-2 gap-20 px-4">
                <div className="space-y-8">
                    <div className="border-b border-slate-300 pb-1">
                        <p className="text-[7pt] font-bold text-primary">Audit Verified By:</p>
                    </div>
                    <div className="text-left">
                         <p className="text-[6pt] font-black uppercase tracking-widest text-slate-400">Technical Operations Manager</p>
                         <p className="text-[5pt] text-slate-300 italic">Crest Project Solutions</p>
                    </div>
                </div>
                <div className="space-y-8 text-right">
                    <div className="border-b border-slate-300 pb-1">
                        <p className="text-[7pt] font-bold text-muted-foreground">Client Acknowledgement:</p>
                    </div>
                    <div>
                        <p className="text-[6pt] font-black uppercase tracking-widest text-slate-400">Authorized Signatory</p>
                        <p className="text-[5pt] text-slate-300 italic">{project.clientName}</p>
                    </div>
                </div>
            </div>
            
            <div className="text-center mt-10 opacity-20">
                <p className="text-[5pt] text-slate-500 uppercase tracking-[0.4em] font-black italic">High-Fidelity Operational Audit | Crest Cloud Services</p>
            </div>
        </section>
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
