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
        return <p>No date selected.</p>;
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
                body { -webkit-print-color-adjust: exact; }
                .no-print { display: none !important; }
                #report-dialog-content { 
                    border: none !important;
                    box-shadow: none !important;
                }
            `}
            </style>
            <Card id="report-dialog-content" className="print:shadow-none print:border-none">
                <CardContent className={cn("p-6 print:p-0 space-y-6", !hasContent && "text-center py-12")}>
                    {hasContent ? (
                    <>
                        <section>
                            <h2 className="text-xl font-semibold mb-3 border-b pb-2">PPM Visits</h2>
                            {scheduledVisitsForDate.length > 0 ? (
                                <ul className="space-y-3">
                                    {scheduledVisitsForDate.map(visit => (
                                        <li key={visit.id}>
                                            <p>
                                                <span className="font-semibold">{visit.clientName}:</span> {visit.title}
                                                {visit.timeAtSite && <span className="ml-2 text-primary font-medium">({visit.timeAtSite})</span>}
                                            </p>
                                            {visit.note && <p className="text-xs text-muted-foreground italic pl-2">Note: {visit.note}</p>}
                                            <p className="text-sm text-muted-foreground pl-2">Members: {visit.members?.map(m => m.displayName).join(', ') || 'N/A'}</p>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground">No PPM visits scheduled.</p>}
                        </section>
                        <Separator className="my-6" />

                        <section>
                            <h2 className="text-xl font-semibold mb-3 border-b pb-2">Meetings & Appointments</h2>
                            {scheduledAppointmentsForDate.length > 0 ? (
                                <ul className="space-y-3">
                                    {scheduledAppointmentsForDate.map(appt => (
                                        <li key={appt.id}>
                                            <p>
                                                <span className="font-semibold">{appt.clientName || 'Internal'}:</span> {appt.title}
                                                {appt.timeAtSite && <span className="ml-2 text-primary font-medium">({appt.timeAtSite})</span>}
                                            </p>
                                            {appt.note && <p className="text-xs text-muted-foreground italic pl-2">Note: {appt.note}</p>}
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
                                            <p>
                                                <span className="font-semibold">{visit.clientName || 'Internal'}:</span> {visit.title}
                                                {visit.timeAtSite && <span className="ml-2 text-primary font-medium">({visit.timeAtSite})</span>}
                                            </p>
                                            {visit.note && <p className="text-xs text-muted-foreground italic pl-2">Note: {visit.note}</p>}
                                            <p className="text-sm text-muted-foreground pl-2">Members: {visit.members?.map(m => m.displayName).join(', ') || 'N/A'}</p>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground">No site visits scheduled.</p>}
                        </section>
                        <Separator className="my-6" />

                        <section>
                            <h2 className="text-xl font-semibold mb-3 border-b pb-2">Project Work</h2>
                            {Object.keys(scheduledTasksByClient).length > 0 ? (
                                <ul className="space-y-4">
                                    {Object.entries(scheduledTasksByClient).map(([clientName, data]) => (
                                        <li key={clientName}>
                                            <p>
                                                <span className="font-semibold">{clientName}</span>
                                                {data.timeAtSite && <span className="ml-2 text-primary font-medium">({data.timeAtSite})</span>}
                                            </p>
                                            {data.note && <p className="text-xs text-muted-foreground italic pl-2">Note: {data.note}</p>}
                                            <div className="pl-4 mt-2">
                                                <p className="text-sm font-medium">Members:</p>
                                                <p className="text-sm text-muted-foreground pl-2 mb-2">{data.projectMembers.map(m => m.displayName).join(', ') || 'N/A'}</p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-muted-foreground">No project work scheduled for this date.</p>}
                        </section>
                        <Separator className="my-6" />

                        <section>
                            <h2 className="text-xl font-semibold mb-3 border-b pb-2">Tickets</h2>
                            {scheduledTicketsForDate.length > 0 ? (
                                <ul className="space-y-3">
                                    {scheduledTicketsForDate.map(ticket => (
                                        <li key={ticket.id}>
                                            <p>
                                                <span className="font-semibold">{ticket.clientName}:</span> {ticket.title}
                                                {ticket.timeAtSite && <span className="ml-2 text-primary font-medium">({ticket.timeAtSite})</span>}
                                            </p>
                                            {ticket.note && <p className="text-xs text-muted-foreground italic pl-2">Note: {ticket.note}</p>}
                                            <p className="text-sm text-muted-foreground pl-2">Assigned To: {ticket.assignedTo?.map(a => a.displayName).join(', ') || 'Unassigned'}</p>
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

export default function ReportDialog({ date, open, onOpenChange }: ReportDialogProps) {
  if (!open || !date) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Daily Schedule Report</DialogTitle>
          <DialogDescription>
            Report for {format(new Date(date), 'PPP')}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto p-1">
          <ReportContent date={date} />
        </div>
        <DialogFooter className="no-print">
            <DialogClose asChild>
                <Button variant="outline">Close</Button>
            </DialogClose>
            <Button onClick={handlePrint}>
                <Printer className="mr-2 h-4 w-4" />
                Print
            </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
