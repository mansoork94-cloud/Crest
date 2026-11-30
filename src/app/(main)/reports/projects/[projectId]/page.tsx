'use client';

import { useParams, useRouter } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import { notFound } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Printer, Users, Clock, ClipboardCheck, History, UserCheck, ShieldCheck, Mail, Phone, ExternalLink, FolderKanban } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { format, formatDistanceToNow } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import type { CompanyProfile, UserProfile, ProjectMember, GroupWorkLog } from '@/lib/types';
import { doc, collection } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { useMemo } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

function parseSafeArray(val: any): any[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

const statusStyles: Record<string, string> = {
    'Done': 'bg-green-100 text-green-800 border-green-200',
    'In Progress': 'bg-blue-100 text-blue-800 border-blue-200',
    'To-do': 'bg-gray-100 text-gray-800 border-gray-200',
};

export default function ProjectReportDetailPage() {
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
    // Aggregate logs from top level or sites
    let logs: GroupWorkLog[] = project.groupWorkLogs || [];
    if (project.allowMultipleSites && project.projectSites) {
        project.projectSites.forEach(s => {
            if (s.groupWorkLogs) {
                logs = [...logs, ...s.groupWorkLogs.map(l => ({ ...l, siteName: s.name }))];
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
        if (!user || user.role !== 'project staff') return null;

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

  return (
    <div className="max-w-5xl mx-auto pb-20">
      <div className="flex justify-between items-center mb-6 print:hidden">
        <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="mr-2 h-4 w-4" /> 
            Back
        </Button>
        <Button onClick={() => window.print()} className="gap-2">
          <Printer className="mr-2 h-4 w-4" /> Print Technical Audit
        </Button>
      </div>

      <style type="text/css" media="print">
        {`
            @page { size: portrait;  margin: 15mm; }
            body { font-size: 9.5pt; -webkit-print-color-adjust: exact; background: white !important; }
            .no-print { display: none !important; }
            main { overflow: visible !important; padding: 0 !important; }
            section { break-inside: avoid; margin-bottom: 8mm !important; }
            .card { border: 1px solid #eee !important; box-shadow: none !important; }
            .badge { border: 1px solid #ddd !important; }
            .text-primary { color: hsl(var(--primary)) !important; }
        `}
      </style>
      
      <div className="space-y-8">
        {/* Branding Header */}
        <Card className="print:shadow-none print:border-none overflow-hidden">
          <CardHeader className="bg-primary/5 border-b py-8">
            <div className="flex justify-between items-start">
                <div className="flex items-center gap-6">
                    {companyProfile?.logoUrl && (
                         <img src={companyProfile.logoUrl} alt="Logo" className="h-16 w-auto object-contain" />
                    )}
                    <div>
                        <h1 className="text-xl font-black font-headline uppercase tracking-tight text-primary">{companyProfile?.name}</h1>
                        <p className="text-[9pt] text-muted-foreground font-medium">{companyProfile?.address}</p>
                        <p className="text-[9pt] text-muted-foreground mt-1">
                            {companyProfile?.phone && <span>{companyProfile.phone} | </span>}
                            {companyProfile?.email && <span>{companyProfile.email}</span>}
                        </p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-lg font-black uppercase tracking-tighter text-foreground/80">Technical Project Audit</h2>
                    <p className="text-[9pt] text-muted-foreground font-bold uppercase tracking-widest mt-1">Ref: PRJ-{project.id.slice(-6).toUpperCase()}</p>
                    <p className="text-[8pt] text-muted-foreground mt-1">Generated: {format(new Date(), 'PPP p')}</p>
                </div>
            </div>
          </CardHeader>
        </Card>

        {/* Project Context */}
        <section>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2">
                    <CardHeader className="pb-3 border-b bg-muted/20">
                        <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                            <FolderKanban className="h-4 w-4 text-primary" /> Core Information
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-6">
                        <div className="grid grid-cols-2 gap-y-6 gap-x-12">
                            <div>
                                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-tighter">Project Identity</Label>
                                <p className="text-lg font-bold leading-tight mt-1">{project.name}</p>
                                <Badge variant="secondary" className="mt-1.5 font-bold uppercase text-[9px] h-5">{project.category}</Badge>
                            </div>
                            <div>
                                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-tighter">Client Organization</Label>
                                <p className="text-base font-bold text-primary mt-1">{project.clientName}</p>
                                <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mt-0.5">ID: {project.clientId.slice(0,8).toUpperCase()}</p>
                            </div>
                            <div className="col-span-2">
                                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-tighter">Engagement Scope</Label>
                                <p className="text-sm mt-1 leading-relaxed italic text-foreground/80">"{project.description}"</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-3 border-b bg-muted/20">
                        <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                            <History className="h-4 w-4 text-primary" /> Lifecycle Stats
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-6 space-y-5">
                         <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-muted-foreground">Start Date</span>
                            <span className="text-xs font-black">{formatSafeDate(project.startDate, 'PPP')}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-muted-foreground">Audit Date</span>
                            <span className="text-xs font-black">{format(new Date(), 'PPP')}</span>
                        </div>
                        <Separator />
                        <div className="space-y-2">
                            <div className="flex justify-between items-end">
                                <span className="text-[10px] font-black uppercase tracking-widest text-primary">Consolidated Progress</span>
                                <span className="text-lg font-black leading-none">{completionPercentage.toFixed(0)}%</span>
                            </div>
                            <Progress value={completionPercentage} className="h-1.5" />
                        </div>
                    </CardContent>
                </Card>
            </div>
        </section>

        {/* Technical Personnel Section */}
        <section>
            <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                <Users className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-black uppercase tracking-widest text-primary">Verified Technical Deployment Team</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {staffMembers.map((staff) => (
                    <Card key={staff.uid} className="bg-muted/5 border shadow-none">
                        <CardContent className="p-4 flex items-center gap-4">
                            <Avatar className="h-12 w-12 border shadow-sm">
                                <AvatarImage src={staff.photoURL || undefined} className="object-cover" />
                                <AvatarFallback className="font-bold bg-primary/10 text-primary">{staff.displayName?.charAt(0) || '?'}</AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                                <p className="font-bold text-sm truncate">{staff.displayName}</p>
                                <p className="text-[10px] text-muted-foreground uppercase font-black tracking-tight">{staff.jobTitle || 'Technician'}</p>
                                <Badge variant="outline" className={cn(
                                    "mt-1 text-[8px] h-4 uppercase font-black px-1 border-none bg-primary/10 text-primary"
                                )}>
                                    Field Staff
                                </Badge>
                            </div>
                        </CardContent>
                    </Card>
                ))}
                {staffMembers.length === 0 && (
                    <div className="col-span-full p-8 text-center border border-dashed rounded-lg text-muted-foreground italic text-sm">
                        No technical staff members have recorded work in the daily logs for this project yet.
                    </div>
                )}
            </div>
        </section>

        {/* Executive Summary Cards */}
        <section>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                    { label: 'Total Tasks', value: allTasks.length, icon: <ClipboardCheck className="text-primary" /> },
                    { label: 'Completed Qty', value: `${totalQuantityDone} / ${totalQuantity}`, icon: <UserCheck className="text-green-600" /> },
                    { label: 'Hours Logged', value: totalHoursLogged.toFixed(2), icon: <Clock className="text-blue-600" /> },
                    { label: 'Avg Est. Hours', value: totalHoursRequired.toFixed(2), icon: <History className="text-orange-600" /> },
                ].map((stat, i) => (
                    <Card key={i} className="bg-muted/5 shadow-none border">
                        <CardContent className="p-4 flex items-center gap-4">
                            <div className="h-10 w-10 rounded-lg bg-background border flex items-center justify-center">
                                {stat.icon}
                            </div>
                            <div>
                                <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">{stat.label}</p>
                                <p className="text-xl font-black mt-0.5">{stat.value}</p>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>
        </section>

        {/* Task Breakdown Section */}
        <section className="space-y-6">
            <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                <History className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-black uppercase tracking-widest text-primary">Technical deliverable status</h3>
            </div>
            {project.allowMultipleSites ? (
                project.projectSites?.map(site => (
                    <div key={site.id} className="space-y-4 break-inside-avoid">
                        <div className="flex items-center gap-3">
                            <h4 className="font-black text-base uppercase tracking-tight text-foreground/80">{site.name}</h4>
                            <Badge variant="outline" className="text-[9px] font-bold uppercase px-1.5 h-5 bg-background shadow-sm">Site Partition</Badge>
                        </div>
                        {site.workScopes?.map(scope => (
                            <Card key={scope.id} className="shadow-none border overflow-hidden">
                                <CardHeader className="py-2 px-4 bg-muted/20 border-b">
                                    <CardTitle className="text-xs font-black uppercase tracking-widest">{scope.name}</CardTitle>
                                </CardHeader>
                                <CardContent className="p-0">
                                    {renderTaskTable(scope.tasks)}
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                ))
            ) : (
                project.workScopes?.map(scope => (
                    <Card key={scope.id} className="shadow-none border overflow-hidden break-inside-avoid">
                        <CardHeader className="py-3 px-6 bg-muted/20 border-b">
                            <CardTitle className="text-sm font-black uppercase tracking-widest">{scope.name}</CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            {renderTaskTable(scope.tasks)}
                        </CardContent>
                    </Card>
                ))
            )}
        </section>

        {/* Chronological Service Log */}
        <section className="break-inside-avoid">
            <div className="flex items-center gap-2 mb-3 border-b border-primary/20 pb-1">
                <History className="h-5 w-5 text-primary" />
                <h3 className="text-sm font-black uppercase tracking-widest text-primary">Chronological Service Audit Log</h3>
            </div>
            {serviceHistory.length > 0 ? (
                <div className="rounded-md border overflow-hidden">
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow>
                                <TableHead className="w-[120px]">Service Date</TableHead>
                                <TableHead className="w-[100px]">Site Context</TableHead>
                                <TableHead className="w-[100px]">Hours</TableHead>
                                <TableHead>Deployed Staff</TableHead>
                                <TableHead>Activity Details</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {serviceHistory.map((log) => (
                                <TableRow key={log.id} className="hover:bg-muted/10">
                                    <TableCell className="font-bold text-xs">{format(new Date(log.date), 'MMM dd, yyyy')}</TableCell>
                                    <TableCell className="text-[10px] font-black uppercase text-primary">{(log as any).siteName || 'Main Site'}</TableCell>
                                    <TableCell className="font-black text-sm">{log.hours.toFixed(2)}</TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap gap-1">
                                            {parseSafeArray(log.users).map((u: any, idx: number) => (
                                                <Badge key={u?.uid || u?.id || idx} variant="outline" className="text-[8px] font-bold h-4 px-1">{u?.displayName || u?.name || 'User'}</Badge>
                                            ))}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-[10px] italic text-muted-foreground leading-tight">
                                        {parseSafeArray(log.loggedTasks).map((lt: any, i: number) => {
                                            const task = allTasks.find(t => t.id === lt.taskId);
                                            return (
                                                <div key={i} className="py-0.5">
                                                    • {task?.name || 'Unknown Task'} ({lt.quantityDone} units)
                                                </div>
                                            );
                                        })}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            ) : (
                <div className="p-8 text-center bg-muted/5 rounded-lg border border-dashed text-xs text-muted-foreground">No service sessions recorded for this project yet.</div>
            )}
        </section>

        {/* Acknowledgement Footer */}
        <div className="page-break" />
        <section className="pt-12 mt-12 border-t-2 border-slate-100 relative">
            <div className="grid grid-cols-2 gap-24 px-4">
                <div className="space-y-16">
                    <div className="border-b border-slate-300 pb-2">
                        <p className="text-[10px] font-bold text-primary mb-1">Technical Audit Verified By:</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 opacity-30 grayscale"><AvatarFallback>?</AvatarFallback></Avatar>
                        <div>
                             <p className="text-[7pt] font-black uppercase tracking-[0.2em] text-slate-400">Technical Operations Manager</p>
                             <p className="text-[6pt] text-slate-300 mt-1 italic">Crest Project Solutions</p>
                        </div>
                    </div>
                </div>
                <div className="space-y-16 text-right">
                    <div className="border-b border-slate-300 pb-2">
                        <p className="text-[10px] font-bold text-muted-foreground mb-1">Client Representative Acknowledgement:</p>
                    </div>
                    <div>
                        <p className="text-[7pt] font-black uppercase tracking-[0.2em] text-slate-400">Authorized Signatory</p>
                        <p className="text-[6pt] text-slate-300 mt-1 italic">{project.clientName}</p>
                    </div>
                </div>
            </div>
            
            <div className="text-center mt-20 opacity-30">
                <p className="text-[7pt] text-slate-500 uppercase tracking-[0.4em] font-black italic">Generated via Crest Operational Cloud | End of Internal Audit Log</p>
            </div>
        </section>
      </div>
    </div>
  );

  function renderTaskTable(tasks: any[]) {
      return (
          <Table>
                <TableHeader className="bg-muted/10">
                    <TableRow className="h-10 hover:bg-transparent">
                        <TableHead className="text-[8px] font-black uppercase px-6">Deliverable Task</TableHead>
                        <TableHead className="text-[8px] font-black uppercase text-center">Status</TableHead>
                        <TableHead className="text-[8px] font-black uppercase">Qty Metrics</TableHead>
                        <TableHead className="text-[8px] font-black uppercase text-center">Efficiency (Hrs)</TableHead>
                        <TableHead className="text-[8px] font-black uppercase text-right px-6 w-[180px]">Completion Progress</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {tasks.length > 0 ? tasks.map(task => {
                        const hoursRequired = (task.minutesPerQty && task.quantity) ? (task.minutesPerQty * task.quantity) / 60 : 0;
                        const progress = (task.quantity ?? 0) > 0 ? ((task.quantityDone ?? 0) / task.quantity!) * 100 : (task.status === 'Done' ? 100 : 0);

                        return (
                        <TableRow key={task.id} className="h-12 hover:bg-muted/5">
                            <TableCell className="font-bold text-sm px-6">{task.name}</TableCell>
                            <TableCell className="text-center">
                                <Badge variant="outline" className={cn("h-5 text-[8px] font-black uppercase border-dashed", statusStyles[task.status])}>
                                    {task.status}
                                </Badge>
                            </TableCell>
                            <TableCell className="text-[11px] font-medium whitespace-nowrap">
                                <span className="font-black text-primary">{task.quantityDone || 0}</span>
                                <span className="mx-1 opacity-40">/</span>
                                <span className="opacity-60">{task.quantity || 'N/A'}</span>
                            </TableCell>
                            <TableCell className="text-center">
                                <div className="flex flex-col items-center">
                                    <span className="text-xs font-bold">{(task.loggedHours || 0).toFixed(2)}</span>
                                    <span className="text-[7pt] text-muted-foreground font-black uppercase tracking-tighter">of {hoursRequired.toFixed(1)} est.</span>
                                </div>
                            </TableCell>
                            <TableCell className="text-right px-6">
                                <div className="flex items-center gap-3">
                                    <div className="flex-1">
                                        <Progress value={progress} className="h-1" />
                                    </div>
                                    <span className="text-[10px] font-black w-8 text-right text-primary">{progress.toFixed(0)}%</span>
                                </div>
                            </TableCell>
                        </TableRow>
                        )
                    }) : (
                        <TableRow>
                            <TableCell colSpan={5} className="text-center h-20 text-muted-foreground italic text-xs">No technical deliverables defined.</TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
      );
  }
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
