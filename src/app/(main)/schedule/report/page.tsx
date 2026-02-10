'use client';

import { useSearchParams } from 'next/navigation';
import React, { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

function ScheduleReportContent() {
    const searchParams = useSearchParams();
    const date = searchParams.get('date');

    const {
        isLoading,
        companyProfile,
        scheduledVisitsForDate,
        scheduledAppointmentsForDate,
        scheduledMeetingsForDate,
        scheduledSiteVisitsForDate,
        scheduledTicketsForDate,
        scheduledTasksByProject,
        scheduledTroubleshootingsForDate,
        scheduledGeneralTasksForDate,
        scheduledInspectionsForDate,
    } = useScheduleReportData(date, true);

    if (isLoading) {
        return <Skeleton className="h-[500px] w-full" />;
    }

    if (!date) {
        return (
            <Card>
                <CardContent className="p-6">
                    <p>No date selected. Please go back and select a date to generate a report.</p>
                </CardContent>
            </Card>
        );
    }
    
    const reportDate = format(new Date(date), 'PPP');

    const sections = [
        scheduledVisitsForDate.length > 0 && {
            key: 'ppm',
            title: 'PPM Visits',
            content: (
                <ul className="space-y-3">
                    {scheduledVisitsForDate.map(visit => (
                        <li key={visit.id}>
                            <p><span className="font-semibold">{visit.clientName}:</span> {visit.title}</p>
                            <p className="text-sm text-muted-foreground pl-2">Members: {visit.members?.map(m => m.displayName).join(', ') || 'N/A'}</p>
                        </li>
                    ))}
                </ul>
            )
        },
        scheduledAppointmentsForDate.length > 0 && {
            key: 'appointments',
            title: 'Appointments',
            content: (
                <ul className="space-y-3">
                    {scheduledAppointmentsForDate.map(appt => (
                        <li key={appt.id}>
                            <p><span className="font-semibold">{appt.clientName || 'Internal'}:</span> {appt.title}</p>
                            <p className="text-sm text-muted-foreground pl-2">Members: {appt.members?.map(m => m.displayName).join(', ') || 'N/A'}</p>
                        </li>
                    ))}
                </ul>
            )
        },
        scheduledMeetingsForDate.length > 0 && {
            key: 'meetings',
            title: 'Meetings',
            content: (
                <ul className="space-y-3">
                    {scheduledMeetingsForDate.map(meeting => (
                        <li key={meeting.id}>
                            <p><span className="font-semibold">{meeting.clientName || 'Internal'}:</span> {meeting.title}</p>
                            <p className="text-sm text-muted-foreground pl-2">Members: {meeting.members?.map(m => m.displayName).join(', ') || 'N/A'}</p>
                        </li>
                    ))}
                </ul>
            )
        },
        scheduledSiteVisitsForDate.length > 0 && {
            key: 'site-visits',
            title: 'Site Visits',
            content: (
                 <ul className="space-y-3">
                    {scheduledSiteVisitsForDate.map(visit => (
                        <li key={visit.id}>
                            <p><span className="font-semibold">{visit.clientName || 'Internal'}:</span> {visit.title}</p>
                            <p className="text-sm text-muted-foreground pl-2">Members: {visit.members?.map(m => m.displayName).join(', ') || 'N/A'}</p>
                        </li>
                    ))}
                </ul>
            )
        },
        Object.keys(scheduledTasksByProject).length > 0 && {
            key: 'projects',
            title: 'Projects',
            content: (
                <ul className="space-y-4">
                    {Object.entries(scheduledTasksByProject).map(([projectId, data]) => (
                        <li key={projectId}>
                            <p className="font-semibold">{data.projectName} <span className="font-normal text-muted-foreground">({data.clientName})</span></p>
                            <div className="pl-4 mt-2">
                                <p className="text-sm font-medium">Members:</p>
                                <p className="text-sm text-muted-foreground pl-2 mb-2">{data.projectMembers.map(m => m.displayName).join(', ') || 'N/A'}</p>
                            </div>
                        </li>
                    ))}
                </ul>
            )
        },
        scheduledTicketsForDate.length > 0 && {
            key: 'tickets',
            title: 'Tickets',
            content: (
                <ul className="space-y-3">
                    {scheduledTicketsForDate.map(ticket => (
                        <li key={ticket.id}>
                            <p><span className="font-semibold">{ticket.clientName}:</span> {ticket.title}</p>
                            <p className="text-sm text-muted-foreground pl-2">Assigned To: {ticket.assignedToName || 'Unassigned'}</p>
                        </li>
                    ))}
                </ul>
            )
        },
        scheduledTroubleshootingsForDate.length > 0 && {
            key: 'troubleshooting',
            title: 'Troubleshooting',
            content: (
                <ul className="space-y-3">
                    {scheduledTroubleshootingsForDate.map(session => (
                        <li key={session.id}>
                            <p><span className="font-semibold">{session.clientName || 'Internal'}:</span> {session.title}</p>
                            <p className="text-sm text-muted-foreground pl-2">Members: {session.members?.map(m => m.displayName).join(', ') || 'N/A'}</p>
                            <p className="text-sm text-muted-foreground pl-2">Assistance: {session.assistanceName || 'N/A'}</p>
                        </li>
                    ))}
                </ul>
            )
        },
        scheduledGeneralTasksForDate.length > 0 && {
            key: 'general-tasks',
            title: 'General Tasks',
            content: (
                <ul className="space-y-3">
                    {scheduledGeneralTasksForDate.map(task => (
                        <li key={task.id}>
                            <p><span className="font-semibold">{task.title}</span></p>
                            <p className="text-sm text-muted-foreground pl-2">Assigned To: {task.assignedToName || 'Unassigned'}</p>
                        </li>
                    ))}
                </ul>
            )
        },
        scheduledInspectionsForDate.length > 0 && {
            key: 'inspections',
            title: 'Inspections',
            content: (
                <ul className="space-y-3">
                    {scheduledInspectionsForDate.map(inspection => (
                        <li key={inspection.id}>
                            <p><span className="font-semibold">{inspection.siteName}:</span> {inspection.title}</p>
                            <p className="text-sm text-muted-foreground pl-2">Inspector: {inspection.inspectorName || 'N/A'}</p>
                        </li>
                    ))}
                </ul>
            )
        },
    ].filter(Boolean) as { key: string; title: string; content: JSX.Element }[];

    const hasContent = sections.length > 0;

    return (
        <>
            <div className="flex justify-between items-center mb-6 print:hidden">
                <Button variant="ghost" asChild>
                    <Link href={`/schedule/new?date=${date}`}>
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Schedule Editor
                    </Link>
                </Button>
                <Button onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print Report
                </Button>
            </div>
            <div className="bg-background text-foreground max-w-4xl mx-auto print:p-0">
                <style type="text/css" media="print">
                {`
                    @page { size: auto;  margin: 20mm; }
                    body { -webkit-print-color-adjust: exact; }
                    main { overflow: visible !important; }
                `}
                </style>

                <Card className="print:shadow-none print:border-none mb-6">
                    <CardHeader className="p-6 print:p-0">
                         <div className="flex justify-between items-start">
                            <div className="flex items-center gap-4">
                                {companyProfile?.logoUrl && (
                                     <Avatar className="h-20 w-20">
                                        <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} />
                                        <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                )}
                                <div>
                                    <h1 className="font-headline text-lg font-bold">{companyProfile?.name || 'Company Name'}</h1>
                                    <p className="text-sm text-muted-foreground">{companyProfile?.address}</p>
                                    <p className="text-sm text-muted-foreground">
                                        {companyProfile?.phone && <span>Phone: {companyProfile.phone} | </span>}
                                        {companyProfile?.email && <span>Email: {companyProfile.email}</span>}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <h2 className="text-md font-bold font-headline">Daily Schedule Report</h2>
                                <p className="text-muted-foreground">Report Date: {reportDate}</p>
                            </div>
                        </div>
                    </CardHeader>
                </Card>

                <Card className="print:shadow-none print:border-none">
                    <CardContent className={cn("p-6 print:p-0", !hasContent && "text-center py-12")}>
                        {hasContent ? (
                             sections.map((section, index) => (
                                <React.Fragment key={section.key}>
                                    <section>
                                        <h2 className="text-xl font-semibold mb-3 border-b pb-2">{section.title}</h2>
                                        {section.content}
                                    </section>
                                    {index < sections.length - 1 && <Separator className="my-6" />}
                                </React.Fragment>
                            ))
                        ) : (
                            <p className="text-muted-foreground">No activities scheduled for {reportDate}.</p>
                        )}
                    </CardContent>
                </Card>
            </div>
        </>
    );
}

export default function ScheduleReportPage() {
    return (
        <Suspense fallback={<Skeleton className="h-screen w-full" />}>
            <ScheduleReportContent />
        </Suspense>
    );
}
