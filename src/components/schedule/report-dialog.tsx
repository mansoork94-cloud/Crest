'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Printer } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

interface ReportDialogProps {
  date: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function ReportContent({ date }: { date: string | null }) {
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
        return <p className="text-base">No date selected.</p>;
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
        <div id="report-to-print" className="bg-background text-foreground">
            <style type="text/css" media="print">
            {`
                @page { size: auto;  margin: 20mm; }
                body { -webkit-print-color-adjust: exact; font-size: 11pt; }
                .no-print { display: none !important; }
                #report-dialog-content { 
                    border: none !important;
                    box-shadow: none !important;
                }
            `}
            </style>
            <Card id="report-dialog-content" className="print:shadow-none print:border-none">
                <CardContent className={cn("p-6 print:p-0 space-y-8", !hasContent && "text-center py-12")}>
                    {hasContent ? (
                    <>
                        <section>
                            <h2 className="text-2xl font-bold mb-4 border-b pb-2">PPM Visits</h2>
                            {scheduledVisitsForDate.length > 0 ? (
                                <ul className="space-y-4">
                                    {scheduledVisitsForDate.map(visit => (
                                        <li key={visit.id} className="text-base">
                                            <p>
                                                <span className="font-bold">{visit.clientName}:</span> {visit.title}
                                                {visit.timeAtSite && <span className="ml-2 text-primary font-bold">({visit.timeAtSite})</span>}
                                            </p>
                                            {visit.note && <p className="text-sm text-destructive italic pl-3 mt-1 border-l-2 border-destructive/20 font-medium">Note: {visit.note}</p>}
                                            <p className="text-sm text-muted-foreground pl-3 mt-1">Staff: <span className="text-primary font-bold">{visit.members?.map(m => m.displayName).join(', ') || 'N/A'}</span></p>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground text-base">No PPM visits scheduled.</p>}
                        </section>
                        <Separator className="my-8" />

                        <section>
                            <h2 className="text-2xl font-bold mb-4 border-b pb-2">Meetings & Appointments</h2>
                            {scheduledAppointmentsForDate.length > 0 ? (
                                <ul className="space-y-4">
                                    {scheduledAppointmentsForDate.map(appt => (
                                        <li key={appt.id} className="text-base">
                                            <p>
                                                <span className="font-bold">{appt.clientName || 'Internal'}:</span> {appt.title}
                                                {appt.timeAtSite && <span className="ml-2 text-primary font-bold">({appt.timeAtSite})</span>}
                                            </p>
                                            {appt.note && <p className="text-sm text-destructive italic pl-3 mt-1 border-l-2 border-destructive/20 font-medium">Note: {appt.note}</p>}
                                            <p className="text-sm text-muted-foreground pl-3 mt-1">Staff: <span className="text-primary font-bold">{appt.members?.map(m => m.displayName).join(', ') || 'N/A'}</span></p>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground text-base">No appointments scheduled.</p>}
                        </section>
                        <Separator className="my-8" />

                        <section>
                            <h2 className="text-2xl font-bold mb-4 border-b pb-2">Site Visits</h2>
                            {scheduledSiteVisitsForDate.length > 0 ? (
                                <ul className="space-y-4">
                                    {scheduledSiteVisitsForDate.map(visit => (
                                        <li key={visit.id} className="text-base">
                                            <p>
                                                <span className="font-bold">{visit.clientName || 'Internal'}:</span> {visit.title}
                                                {visit.timeAtSite && <span className="ml-2 text-primary font-bold">({visit.timeAtSite})</span>}
                                            </p>
                                            {visit.note && <p className="text-sm text-destructive italic pl-3 mt-1 border-l-2 border-destructive/20 font-medium">Note: {visit.note}</p>}
                                            <p className="text-sm text-muted-foreground pl-3 mt-1">Staff: <span className="text-primary font-bold">{visit.members?.map(m => m.displayName).join(', ') || 'N/A'}</span></p>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground text-base">No site visits scheduled.</p>}
                        </section>
                        <Separator className="my-8" />

                        <section>
                            <h2 className="text-2xl font-bold mb-4 border-b pb-2">Project Work</h2>
                            {Object.keys(scheduledTasksByClient).length > 0 ? (
                                <ul className="space-y-6">
                                    {Object.entries(scheduledTasksByClient).map(([clientName, data]) => (
                                        <li key={clientName} className="text-base">
                                            <p>
                                                <span className="font-bold text-lg">{clientName}</span>
                                                {data.timeAtSite && <span className="ml-2 text-primary font-bold">({data.timeAtSite})</span>}
                                            </p>
                                            {data.note && <p className="text-sm text-destructive italic pl-3 mt-1 border-l-2 border-destructive/20 font-medium">Note: {data.note}</p>}
                                            <div className="pl-4 mt-2">
                                                <p className="text-sm font-semibold">Staff Assigned:</p>
                                                <p className="text-sm text-primary font-bold pl-3">{data.projectMembers.map(m => m.displayName).join(', ') || 'N/A'}</p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground text-base">No project work scheduled for this date.</p>}
                        </section>
                        <Separator className="my-8" />

                        <section>
                            <h2 className="text-2xl font-bold mb-4 border-b pb-2">Tickets</h2>
                            {scheduledTicketsForDate.length > 0 ? (
                                <ul className="space-y-4">
                                    {scheduledTicketsForDate.map(ticket => (
                                        <li key={ticket.id} className="text-base">
                                            <p>
                                                <span className="font-bold">{ticket.clientName}:</span> {ticket.title}
                                                {ticket.timeAtSite && <span className="ml-2 text-primary font-bold">({ticket.timeAtSite})</span>}
                                            </p>
                                            {ticket.note && <p className="text-sm text-destructive italic pl-3 mt-1 border-l-2 border-destructive/20 font-medium">Note: {ticket.note}</p>}
                                            <p className="text-sm text-muted-foreground pl-3 mt-1">Staff Assigned: <span className="text-primary font-bold">{ticket.assignedTo?.map(a => a.displayName).join(', ') || 'Unassigned'}</span></p>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground text-base">No tickets scheduled for this date.</p>}
                        </section>
                    </>
                    ) : (
                        <p className="text-muted-foreground text-lg">No activities scheduled for {reportDate}.</p>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

export default function ReportDialog({ date, open, onOpenChange }: ReportDialogProps) {
  if (!open || !date) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold">Daily Schedule Report</DialogTitle>
          <DialogDescription className="text-base">
            Report for {format(new Date(date), 'PPP')}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto p-1">
          <ReportContent date={date} />
        </div>
        <DialogFooter className="no-print">
            <DialogClose asChild>
                <Button variant="outline" className="text-base">Close</Button>
            </DialogClose>
            <Button onClick={handlePrint} className="text-base">
                <Printer className="mr-2 h-5 w-5" />
                Print
            </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
