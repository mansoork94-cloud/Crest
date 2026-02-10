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
        allUsers,
    } = useScheduleReportData(date, true);

    const activitiesByMember = React.useMemo(() => {
        if (!date || !allUsers) return [];
        const members: Record<string, { userName: string; photoURL: string | null; activities: any[] }> = {};

        const addUserActivity = (userId: string, userName: string | null, activity: any) => {
            if (!userName) return;
            const userProfile = allUsers.find(u => u.uid === userId);
            if (!members[userId]) {
                members[userId] = { userName, photoURL: userProfile?.photoURL || null, activities: [] };
            }
            members[userId].activities.push(activity);
        };

        // PPM Visits
        scheduledVisitsForDate.forEach(visit => {
            visit.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, {
                    type: 'PPM Visit',
                    title: `${visit.clientName}: ${visit.title}`,
                });
            });
        });

        // Appointments
        scheduledAppointmentsForDate.forEach(appt => {
            appt.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, {
                    type: 'Appointment',
                    title: `${appt.clientName || 'Internal'}: ${appt.title}`,
                });
            });
        });

        // Meetings
        scheduledMeetingsForDate.forEach(meeting => {
            meeting.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, {
                    type: 'Meeting',
                    title: `${meeting.clientName || 'Internal'}: ${meeting.title}`,
                });
            });
        });
        
        // Site Visits
        scheduledSiteVisitsForDate.forEach(visit => {
            visit.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, {
                    type: 'Site Visit',
                    title: `${visit.clientName || 'Internal'}: ${visit.title}`,
                });
            });
        });

        // Tickets
        scheduledTicketsForDate.forEach(ticket => {
            if (ticket.assignedToUid && ticket.assignedToName) {
                addUserActivity(ticket.assignedToUid, ticket.assignedToName, {
                    type: 'Ticket',
                    title: `${ticket.clientName}: ${ticket.title}`,
                });
            }
        });

        // Troubleshooting
        scheduledTroubleshootingsForDate.forEach(session => {
            session.members?.forEach(member => {
                 addUserActivity(member.uid, member.displayName, {
                    type: 'Troubleshooting',
                    title: `${session.clientName || 'Internal'}: ${session.title}`,
                });
            });
            if(session.assistanceUid && session.assistanceName) {
                 addUserActivity(session.assistanceUid, session.assistanceName, {
                    type: 'Troubleshooting',
                    title: `Assistance for ${session.title}`,
                });
            }
        });

        // General Tasks
        scheduledGeneralTasksForDate.forEach(task => {
            if (task.assignedToUid && task.assignedToName) {
                addUserActivity(task.assignedToUid, task.assignedToName, {
                    type: 'General Task',
                    title: task.title,
                });
            }
        });

        // Inspections
        scheduledInspectionsForDate.forEach(inspection => {
            if (inspection.inspectorUid && inspection.inspectorName) {
                addUserActivity(inspection.inspectorUid, inspection.inspectorName, {
                    type: 'Inspection',
                    title: `${inspection.siteName}: ${inspection.title}`,
                });
            }
        });

        // Projects
        Object.values(scheduledTasksByProject).forEach(data => {
            data.projectMembers.forEach(member => {
                addUserActivity(member.uid, member.displayName, {
                    type: 'Project',
                    title: `Work on ${data.projectName}`,
                });
            });
        });


        return Object.values(members).sort((a,b) => a.userName.localeCompare(b.userName));

    }, [
        date,
        allUsers,
        scheduledVisitsForDate, 
        scheduledAppointmentsForDate,
        scheduledMeetingsForDate,
        scheduledSiteVisitsForDate,
        scheduledTicketsForDate, 
        scheduledTasksByProject,
        scheduledTroubleshootingsForDate,
        scheduledGeneralTasksForDate,
        scheduledInspectionsForDate,
    ]);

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

    const hasContent = activitiesByMember.length > 0;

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
                    section { break-inside: avoid; }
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
                             activitiesByMember.map(memberData => (
                                <section key={memberData.userName} className="mb-6">
                                    <h2 className="text-xl font-semibold mb-4 border-b pb-2 flex items-center gap-3">
                                        <Avatar className="h-8 w-8">
                                            <AvatarImage src={memberData.photoURL || undefined} alt={memberData.userName} />
                                            <AvatarFallback>{memberData.userName.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        {memberData.userName}
                                    </h2>
                                    <ul className="space-y-3 pl-4">
                                        {memberData.activities.map((activity, index) => (
                                            <li key={index}>
                                                <p><span className="font-semibold">{activity.type}:</span> {activity.title}</p>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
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
