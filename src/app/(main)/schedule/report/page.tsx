'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

function ScheduleReportContent() {
    const searchParams = useSearchParams();
    const date = searchParams.get('date');

    const {
        isLoading,
        scheduledVisitsForDate,
        scheduledAppointmentsForDate,
        scheduledSiteVisitsForDate,
        scheduledTicketsForDate,
        scheduledTasksByClient,
    } = useScheduleReportData(date);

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

    const hasContent = [
        scheduledVisitsForDate,
        scheduledAppointmentsForDate,
        scheduledSiteVisitsForDate,
        scheduledTicketsForDate,
        Object.keys(scheduledTasksByClient)
    ].some(arr => arr.length > 0);

    return (
        <div className="bg-background text-foreground max-w-4xl mx-auto p-4 sm:p-8 print:p-0">
            <div className="flex justify-between items-center mb-6 print:hidden">
                <Button variant="ghost" asChild>
                    <Link href={`/schedule/new?date=${date}`}>
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Schedule Editor
                    </Link>
                </Button>
                <h1 className="text-2xl font-headline font-bold text-center">Daily Schedule Report</h1>
                <Button onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print Report
                </Button>
            </div>
            <div className="print:block hidden text-center mb-6">
                 <h1 className="text-3xl font-headline font-bold">Daily Schedule Report</h1>
                 <p className="text-xl font-semibold mt-1">{reportDate}</p>
            </div>

            <style type="text/css" media="print">
            {`
                @page { size: auto;  margin: 20mm; }
                body { -webkit-print-color-adjust: exact; }
            `}
            </style>

            <Card className="print:shadow-none print:border-none">
                <CardContent className={cn("p-6 print:p-0 space-y-6", !hasContent && "text-center py-12")}>
                    {hasContent ? (
                    <>
                        <section>
                            <h2 className="text-xl font-semibold mb-3 border-b pb-2">PPM Visits</h2>
                            {scheduledVisitsForDate.length > 0 ? (
                                <ul className="space-y-3">
                                    {scheduledVisitsForDate.map(visit => (
                                        <li key={visit.id}>
                                            <p><span className="font-semibold">{visit.clientName}:</span> {visit.title}</p>
                                            <p className="text-sm text-muted-foreground pl-2">Members: {visit.members?.map(m => m.displayName).join(', ') || 'N/A'}</p>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground">No PPM visits scheduled.</p>}
                        </section>
                        <Separator className="my-6" />

                        <section>
                            <h2 className="text-xl font-semibold mb-3 border-b pb-2">Appointments</h2>
                            {scheduledAppointmentsForDate.length > 0 ? (
                                <ul className="space-y-3">
                                    {scheduledAppointmentsForDate.map(appt => (
                                        <li key={appt.id}>
                                            <p><span className="font-semibold">{appt.clientName || 'Internal'}:</span> {appt.title}</p>
                                            <p className="text-sm text-muted-foreground pl-2">Members: {appt.members?.map(m => m.displayName).join(', ') || 'N/A'}</p>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground">No appointments scheduled.</p>}
                        </section>
                        <Separator className="my-6" />

                        <section>
                            <h2 className="text-xl font-semibold mb-3 border-b pb-2">Site Visits</h2>
                            {scheduledSiteVisitsForDate.length > 0 ? (
                                <ul className="space-y-3">
                                    {scheduledSiteVisitsForDate.map(visit => (
                                        <li key={visit.id}>
                                            <p><span className="font-semibold">{visit.clientName || 'Internal'}:</span> {visit.title}</p>
                                            <p className="text-sm text-muted-foreground pl-2">Members: {visit.members?.map(m => m.displayName).join(', ') || 'N/A'}</p>
                                            {visit.location && <p className="text-sm text-muted-foreground pl-2">Location: {visit.location}</p>}
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground">No site visits scheduled.</p>}
                        </section>
                        <Separator className="my-6" />

                        <section>
                            <h2 className="text-xl font-semibold mb-3 border-b pb-2">Project Tasks</h2>
                            {Object.keys(scheduledTasksByClient).length > 0 ? (
                                <ul className="space-y-4">
                                    {Object.entries(scheduledTasksByClient).map(([clientName, data]) => (
                                        <li key={clientName}>
                                            <p className="font-semibold">{clientName}</p>
                                            <div className="pl-4 mt-2">
                                                <p className="text-sm font-medium">Members:</p>
                                                <p className="text-sm text-muted-foreground pl-2 mb-2">{data.projectMembers.map(m => m.displayName).join(', ') || 'N/A'}</p>
                                                <p className="text-sm font-medium">Tasks:</p>
                                                <ul className="list-disc list-inside pl-2">
                                                    {data.tasks.map(task => (
                                                        <li key={task.id} className="text-sm">{task.name} <span className="text-xs text-muted-foreground">({task.workScopeName})</span></li>
                                                    ))}
                                                </ul>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground">No tasks due for this date.</p>}
                        </section>
                        <Separator className="my-6" />

                        <section>
                            <h2 className="text-xl font-semibold mb-3 border-b pb-2">Tickets</h2>
                            {scheduledTicketsForDate.length > 0 ? (
                                <ul className="space-y-3">
                                    {scheduledTicketsForDate.map(ticket => (
                                        <li key={ticket.id}>
                                            <p><span className="font-semibold">{ticket.clientName}:</span> {ticket.title}</p>
                                            <p className="text-sm text-muted-foreground pl-2">Assigned To: {ticket.assignedToName || 'Unassigned'}</p>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground">No tickets scheduled for this date.</p>}
                        </section>
                    </>
                    ) : (
                        <p className="text-muted-foreground">No activities scheduled for {reportDate}.</p>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

export default function ScheduleReportPage() {
    return (
        <Suspense fallback={<Skeleton className="h-screen w-full" />}>
            <ScheduleReportContent />
        </Suspense>
    );
}
