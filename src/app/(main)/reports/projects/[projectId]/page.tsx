
'use client';

import { useParams } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import { notFound } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { format } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { CompanyProfile } from '@/lib/types';
import { doc } from 'firebase/firestore';

export default function ProjectReportDetailPage() {
  const params = useParams<{ projectId: string }>();
  const { projectId } = params;
  const { projects, isLoading: isProjectsLoading } = useProjects();
  const firestore = useFirestore();

  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const project = projects.find(p => p.id === projectId);

  const isLoading = isProjectsLoading || isCompanyProfileLoading;
  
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
  
  const totalHoursLogged = project.allowMultipleSites 
    ? (project.projectSites || []).reduce((acc, site) => acc + (site.groupWorkLogs || []).reduce((logAcc, log) => logAcc + log.hours, 0), 0)
    : (project.groupWorkLogs || []).reduce((acc, log) => acc + log.hours, 0);

  const totalHoursRequired = allTasks.reduce((acc, task) => {
    if (task.minutesPerQty && task.quantity) {
      return acc + (task.minutesPerQty * task.quantity) / 60;
    }
    return acc;
  }, 0);

  return (
    <>
      <div className="flex justify-between items-center mb-6 print:hidden">
        <Button variant="ghost" asChild>
          <Link href="/reports/projects">
            <ArrowLeft />
            Back to Project Reports
          </Link>
        </Button>
        <Button onClick={() => window.print()}>
          <Printer className="mr-2 h-4 w-4" /> Print
        </Button>
      </div>

      <style type="text/css" media="print">
        {`
            @page { size: auto;  margin: 20mm; }
            body { font-size: 9pt; -webkit-print-color-adjust: exact; }
            .no-print { display: none !important; }
            main { overflow: visible !important; }
            section, .page-break { page-break-inside: avoid; }
        `}
      </style>
      
      <div className="space-y-6">
        <Card className="print:shadow-none print:border-none">
          <CardHeader>
            <div className="flex justify-between items-start">
                <div className="flex items-center gap-4">
                    {companyProfile?.logoUrl && (
                         <img src={companyProfile.logoUrl} alt={companyProfile.name} className="h-16 w-auto" />
                    )}
                    <div>
                        <h1 className="text-lg font-bold">{companyProfile?.name || 'Company Name'}</h1>
                        <p className="text-xs text-muted-foreground">{companyProfile?.address}</p>
                        <p className="text-xs text-muted-foreground">
                            {companyProfile?.phone && <span>Phone: {companyProfile.phone} | </span>}
                            {companyProfile?.email && <span>Email: {companyProfile.email}</span>}
                        </p>
                    </div>
                </div>
                <div className="text-right">
                    <h2 className="text-xl font-bold font-headline">Project Report</h2>
                    <p className="text-muted-foreground">Report Date: {format(new Date(), 'PPP')}</p>
                </div>
            </div>
          </CardHeader>
        </Card>

        <section>
            <Card>
                <CardHeader>
                    <CardTitle>{project.name}</CardTitle>
                    <CardDescription>{project.description}</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                    <div><span className="font-semibold">Client:</span> {project.clientName}</div>
                    <div><span className="font-semibold">Category:</span> {project.category}</div>
                    <div><span className="font-semibold">Start Date:</span> {project.startDate ? format(new Date(project.startDate), 'PPP') : 'N/A'}</div>
                </CardContent>
            </Card>
        </section>

        <section>
            <Card>
                <CardHeader>
                    <CardTitle>Project Summary</CardTitle>
                </CardHeader>
                 <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
                    <div><span className="font-semibold">Partitions:</span> {project.allowMultipleSites ? `${project.projectSites?.length || 0} Sites` : 'Standard'}</div>
                    <div><span className="font-semibold">Total Tasks:</span> {allTasks.length}</div>
                    <div><span className="font-semibold">Hours Logged:</span> {totalHoursLogged.toFixed(2)}</div>
                    <div><span className="font-semibold">Hours Required:</span> {totalHoursRequired.toFixed(2)}</div>
                    <div className="md:col-span-4">
                        <span className="font-semibold">Overall Progress:</span>
                        <div className="flex items-center gap-2 mt-1">
                            <Progress value={completionPercentage} className="h-2 w-full" />
                            <span className="text-xs font-semibold">{completionPercentage.toFixed(0)}%</span>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </section>
        
        <div className="page-break" />

        <section>
            <Card>
                <CardHeader>
                    <CardTitle>Scope & Partition Breakdown</CardTitle>
                </CardHeader>
                <CardContent className="space-y-8">
                    {project.allowMultipleSites ? (
                        project.projectSites?.map(site => (
                            <div key={site.id} className="space-y-4">
                                <h3 className="font-bold text-lg border-b pb-2 flex items-center justify-between">
                                    {site.name}
                                    <Badge variant="outline">Site Partition</Badge>
                                </h3>
                                {site.workScopes?.map(scope => (
                                    <div key={scope.id} className="border p-4 rounded-lg bg-muted/5">
                                        <h4 className="font-semibold text-md mb-2">{scope.name}</h4>
                                        {renderTaskTable(scope.tasks)}
                                    </div>
                                ))}
                            </div>
                        ))
                    ) : (
                        project.workScopes?.map(scope => (
                            <div key={scope.id} className="border p-4 rounded-lg">
                                <h3 className="font-semibold text-lg">{scope.name}</h3>
                                <p className="text-sm text-muted-foreground mb-4">{scope.description}</p>
                                {renderTaskTable(scope.tasks)}
                            </div>
                        ))
                    )}
                </CardContent>
            </Card>
        </section>
      </div>
    </>
  );

  function renderTaskTable(tasks: any[]) {
      return (
          <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Task</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Due Date</TableHead>
                        <TableHead>Qty</TableHead>
                        <TableHead>Hrs Logged</TableHead>
                        <TableHead>Hrs Req.</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {tasks.length > 0 ? tasks.map(task => {
                        const hoursRequired = (task.minutesPerQty && task.quantity)
                        ? (task.minutesPerQty * task.quantity) / 60
                        : 0;

                        return (
                        <TableRow key={task.id}>
                            <TableCell className="font-medium">{task.name}</TableCell>
                            <TableCell><Badge variant={task.status === 'Done' ? 'default' : 'secondary'}>{task.status}</Badge></TableCell>
                            <TableCell>{task.dueDate ? format(new Date(task.dueDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                            <TableCell>{`${task.quantityDone || 0} / ${task.quantity || 'N/A'}`}</TableCell>
                            <TableCell>{(task.loggedHours || 0).toFixed(2)}</TableCell>
                            <TableCell>{hoursRequired.toFixed(2)}</TableCell>
                        </TableRow>
                        )
                    }) : (
                        <TableRow>
                            <TableCell colSpan={6} className="text-center">No tasks in this scope.</TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
      );
  }
}
