'use client';

import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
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
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 print:p-0 print:max-w-none">
      <PageHeroBanner
        title={project.name}
        subtitle={`${project.clientName} • Ref: PRJ-${project.id.slice(-6).toUpperCase()}`}
        badge={`${completionPercentage.toFixed(0)}% Complete`}
        icon={<FolderKanban className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.back()}
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 text-xs font-bold gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
            <Button
              size="sm"
              onClick={() => window.print()}
              className="bg-white text-[#1d442d] hover:bg-emerald-50 rounded-xl h-9 text-xs font-bold gap-1.5 shadow-xs"
            >
              <Printer className="h-3.5 w-3.5" /> Print Technical Audit
            </Button>
          </>
        }
      />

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
      
      <div className="space-y-5">
        {/* Branding Header (Print & Context) */}
        <Card className="hidden print:block rounded-xl border border-gray-100 shadow-none overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-6 px-5">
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

        {/* Executive Summary Cards */}
        <section>
            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Total Tasks"
                    value={allTasks.length}
                    icon={<ClipboardCheck className="h-4.5 w-4.5" />}
                    valueClassName="text-[#2e5b3e]"
                />
                <MatrixKpiCard
                    label="Completed Qty"
                    value={`${totalQuantityDone} / ${totalQuantity}`}
                    icon={<UserCheck className="h-4.5 w-4.5" />}
                    valueClassName="text-emerald-700"
                    iconBgClassName="bg-emerald-50 text-emerald-600"
                />
                <MatrixKpiCard
                    label="Hours Logged"
                    value={totalHoursLogged.toFixed(2)}
                    icon={<Clock className="h-4.5 w-4.5" />}
                    valueClassName="text-blue-700"
                    iconBgClassName="bg-blue-50 text-blue-600"
                />
                <MatrixKpiCard
                    label="Avg Est. Hours"
                    value={totalHoursRequired.toFixed(2)}
                    icon={<History className="h-4.5 w-4.5" />}
                    valueClassName="text-amber-700"
                    iconBgClassName="bg-amber-50 text-amber-600"
                />
            </MatrixKpiGrid>
        </section>

        {/* Project Context */}
        <section>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <Card className="lg:col-span-2 rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                        <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                            <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                <FolderKanban className="h-4 w-4" />
                            </div>
                            Core Information
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-10">
                            <div>
                                <Label className="text-[11px] font-bold uppercase text-gray-500 tracking-wider">Project Identity</Label>
                                <p className="text-base font-bold leading-tight mt-1 text-gray-900">{project.name}</p>
                                <Badge variant="outline" className="mt-1.5 font-bold uppercase text-[10px] h-5 bg-emerald-50 text-[#2e5b3e] border-emerald-200">{project.category}</Badge>
                            </div>
                            <div>
                                <Label className="text-[11px] font-bold uppercase text-gray-500 tracking-wider">Client Organization</Label>
                                <p className="text-base font-bold text-[#2e5b3e] mt-1">{project.clientName}</p>
                                <p className="text-[10px] text-gray-500 uppercase font-bold tracking-wider mt-0.5">ID: {project.clientId.slice(0,8).toUpperCase()}</p>
                            </div>
                            <div className="sm:col-span-2">
                                <Label className="text-[11px] font-bold uppercase text-gray-500 tracking-wider">Engagement Scope</Label>
                                <p className="text-xs sm:text-sm mt-1 leading-relaxed italic text-gray-700">"{project.description}"</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                        <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                            <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                                <History className="h-4 w-4" />
                            </div>
                            Lifecycle Stats
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-5 space-y-4">
                         <div className="flex justify-between items-center">
                            <span className="text-xs font-semibold text-gray-500">Start Date</span>
                            <span className="text-xs font-bold text-gray-900">{formatSafeDate(project.startDate, 'PPP')}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-xs font-semibold text-gray-500">Audit Date</span>
                            <span className="text-xs font-bold text-gray-900">{format(new Date(), 'PPP')}</span>
                        </div>
                        <Separator />
                        <div className="space-y-2">
                            <div className="flex justify-between items-end">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e]">Consolidated Progress</span>
                                <span className="text-lg font-extrabold leading-none text-[#2e5b3e]">{completionPercentage.toFixed(0)}%</span>
                            </div>
                            <Progress value={completionPercentage} className="h-2" />
                        </div>
                    </CardContent>
                </Card>
            </div>
        </section>

        {/* Technical Personnel Section */}
        <section>
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                            <Users className="h-4 w-4" />
                        </div>
                        Verified Technical Deployment Team
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-4 sm:p-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                        {staffMembers.map((staff) => (
                            <div key={staff.uid} className="rounded-xl border border-gray-100 bg-[#fafcfb] p-3.5 flex items-center gap-3">
                                <Avatar className="h-11 w-11 border shadow-xs">
                                    <AvatarImage src={staff.photoURL || undefined} className="object-cover" />
                                    <AvatarFallback className="font-bold bg-emerald-100 text-[#2e5b3e]">{staff.displayName?.charAt(0) || '?'}</AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                    <p className="font-bold text-xs sm:text-sm truncate text-gray-900">{staff.displayName}</p>
                                    <p className="text-[10px] text-gray-500 uppercase font-bold tracking-tight">{staff.jobTitle || 'Technician'}</p>
                                    <Badge variant="outline" className="mt-1 text-[9px] h-4 uppercase font-bold px-1.5 bg-emerald-50 text-[#2e5b3e] border-emerald-200">
                                        Field Staff
                                    </Badge>
                                </div>
                            </div>
                        ))}
                        {staffMembers.length === 0 && (
                            <div className="col-span-full p-6 text-center text-gray-500 italic text-xs">
                                No technical staff members have recorded work in the daily logs for this project yet.
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>
        </section>

        {/* Task Breakdown Section */}
        <section className="space-y-4">
            <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[#2e5b3e]" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#2e5b3e]">Technical Deliverable Status</h3>
            </div>
            {project.allowMultipleSites ? (
                project.projectSites?.map(site => (
                    <div key={site.id} className="space-y-3 break-inside-avoid">
                        <div className="flex items-center gap-2.5">
                            <h4 className="font-bold text-sm uppercase tracking-tight text-gray-900">{site.name}</h4>
                            <Badge variant="outline" className="text-[10px] font-bold uppercase px-2 h-5 bg-emerald-50 text-[#2e5b3e] border-emerald-200">Site Partition</Badge>
                        </div>
                        {site.workScopes?.map(scope => (
                            <Card key={scope.id} className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                                    <CardTitle className="text-xs font-bold uppercase tracking-wider text-gray-900">{scope.name}</CardTitle>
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
                    <Card key={scope.id} className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white break-inside-avoid">
                        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                            <CardTitle className="text-xs sm:text-sm font-bold uppercase tracking-wider text-gray-900">{scope.name}</CardTitle>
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
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <CardTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                            <History className="h-4 w-4" />
                        </div>
                        Chronological Service Audit Log
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {serviceHistory.length > 0 ? (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                    <TableRow className="hover:bg-transparent border-none">
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4 w-[120px]">Service Date</TableHead>
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-[120px]">Site Context</TableHead>
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-[90px]">Hours</TableHead>
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Deployed Staff</TableHead>
                                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pr-5">Activity Details</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {serviceHistory.map((log) => (
                                        <TableRow key={log.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                            <TableCell className="py-3 pl-4 font-bold text-xs">{format(new Date(log.date), 'MMM dd, yyyy')}</TableCell>
                                            <TableCell className="py-3 text-[10px] font-bold uppercase text-[#2e5b3e]">{(log as any).siteName || 'Main Site'}</TableCell>
                                            <TableCell className="py-3 font-extrabold text-xs sm:text-sm">{log.hours.toFixed(2)}</TableCell>
                                            <TableCell className="py-3">
                                                <div className="flex flex-wrap gap-1">
                                                    {parseSafeArray(log.users).map((u: any, idx: number) => (
                                                        <Badge key={u?.uid || u?.id || idx} variant="outline" className="text-[9px] font-bold h-5 px-1.5">{u?.displayName || u?.name || 'User'}</Badge>
                                                    ))}
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-3 pr-5 text-xs italic text-gray-500 leading-tight">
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
                        <div className="p-8 text-center text-xs text-gray-500">No service sessions recorded for this project yet.</div>
                    )}
                </CardContent>
            </Card>
        </section>

        {/* Acknowledgement Footer */}
        <div className="page-break" />
        <section className="hidden print:block pt-12 mt-12 border-t-2 border-slate-100 relative">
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
          <div className="overflow-x-auto">
            <Table>
                <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                    <TableRow className="hover:bg-transparent border-none">
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 pl-4">Deliverable Task</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Status</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Qty Metrics</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-center">Efficiency (Hrs)</TableHead>
                        <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 text-right pr-5 w-[180px]">Completion Progress</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {tasks.length > 0 ? tasks.map(task => {
                        const hoursRequired = (task.minutesPerQty && task.quantity) ? (task.minutesPerQty * task.quantity) / 60 : 0;
                        const progress = (task.quantity ?? 0) > 0 ? ((task.quantityDone ?? 0) / task.quantity!) * 100 : (task.status === 'Done' ? 100 : 0);

                        return (
                        <TableRow key={task.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                            <TableCell className="py-3 pl-4 font-bold text-xs sm:text-sm text-gray-900">{task.name}</TableCell>
                            <TableCell className="py-3 text-center">
                                <Badge variant="outline" className={cn("h-5 text-[9px] font-bold uppercase", statusStyles[task.status])}>
                                    {task.status}
                                </Badge>
                            </TableCell>
                            <TableCell className="py-3 text-xs font-medium whitespace-nowrap">
                                <span className="font-bold text-[#2e5b3e]">{task.quantityDone || 0}</span>
                                <span className="mx-1 text-gray-400">/</span>
                                <span className="text-gray-500">{task.quantity || 'N/A'}</span>
                            </TableCell>
                            <TableCell className="py-3 text-center">
                                <div className="flex flex-col items-center">
                                    <span className="text-xs font-bold">{(task.loggedHours || 0).toFixed(2)}</span>
                                    <span className="text-[10px] text-gray-500 font-semibold">of {hoursRequired.toFixed(1)} est.</span>
                                </div>
                            </TableCell>
                            <TableCell className="py-3 pr-5 text-right">
                                <div className="flex items-center gap-3">
                                    <div className="flex-1">
                                        <Progress value={progress} className="h-1.5" />
                                    </div>
                                    <span className="text-[11px] font-bold w-8 text-right text-[#2e5b3e]">{progress.toFixed(0)}%</span>
                                </div>
                            </TableCell>
                        </TableRow>
                        )
                    }) : (
                        <TableRow>
                            <TableCell colSpan={5} className="text-center py-8 text-gray-500 italic text-xs">No technical deliverables defined.</TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
          </div>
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
