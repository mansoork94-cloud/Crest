
'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase, useAuth, addDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { Project, ProjectMember, Schedule, UserProfile, WorkLogUser, TroubleshootingMember, MeetingMember, GeneralTask, Inspection, Ticket } from '@/lib/types';
import { ArrowLeft, Wrench, CalendarPlus, MapPin, LifeBuoy, ClipboardList, ShieldQuestion, FolderKanban, Video, ClipboardCheck } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import { useProjects } from '@/context/projects-context';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

export default function CreateSchedulePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const initialDate = searchParams.get('date');
  const [date, setDate] = useState(initialDate || new Date().toISOString().split('T')[0]);
  const firestore = useFirestore();
  const { profile } = useAuth();
  const { projects } = useProjects();

  const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
  const { data: existingSchedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const {
    isLoading: isDataLoading,
    activeProjects,
    scheduledVisitsForDate,
    scheduledAppointmentsForDate,
    scheduledSiteVisitsForDate,
    scheduledTicketsForDate,
    scheduledTroubleshootingsForDate,
    scheduledMeetingsForDate,
    amcs,
    appointments,
    siteVisits,
    troubleshootings,
    meetings,
    scheduledGeneralTasksForDate,
    scheduledInspectionsForDate,
    tickets,
    generalTasks,
    inspections,
    scheduleForDate,
    scheduledTasksByProject,
  } = useScheduleReportData(date);

  const isLoading = isSchedulesLoading || isUsersLoading || isDataLoading;

  const isEditing = !!scheduleForDate;

  const userOptions: OptionType[] = useMemo(() => {
    if (!allUsers) return [];
    return allUsers
        .filter(user => user.status === 'active' && user.role !== 'client')
        .map(user => ({
            value: user.uid,
            label: user.displayName || user.email || '',
        }));
  }, [allUsers]);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => user.role === 'staff' || user.role === 'admin' || user.role === 'manager' || user.role === 'sales');
  }, [allUsers]);

  const staffUserOptions: OptionType[] = useMemo(() => {
    return staffUsers.map(user => ({
            value: user.uid,
            label: user.displayName || user.email || '',
        }));
  }, [staffUsers]);

  const defaultOpen = useMemo(() => [
    (scheduledVisitsForDate.length > 0 ? 'ppm-visits' : undefined),
    (scheduledMeetingsForDate.length > 0 ? 'meetings' : undefined),
    (scheduledSiteVisitsForDate.length > 0 ? 'site-visits' : undefined),
    (activeProjects.length > 0 ? 'projects' : undefined),
    (scheduledTicketsForDate.length > 0 ? 'tickets' : undefined),
    (scheduledTroubleshootingsForDate.length > 0 ? 'troubleshooting' : undefined),
    (scheduledGeneralTasksForDate.length > 0 ? 'general-tasks' : undefined),
    (scheduledInspectionsForDate.length > 0 ? 'inspections' : undefined),
  ].filter(Boolean) as string[], [scheduledVisitsForDate, scheduledMeetingsForDate, scheduledSiteVisitsForDate, activeProjects, scheduledTicketsForDate, scheduledTroubleshootingsForDate, scheduledGeneralTasksForDate, scheduledInspectionsForDate]);

  const isDirty = useMemo(() => {
    const isDateChanged = date !== initialDate;
    return isDateChanged;
  }, [date, initialDate]);

  useLeavePrompt(isDirty);

  const updateScheduleAssignment = (category: string, entityId: string, memberIds: string[]) => {
    if (!firestore || !profile || !date) return;

    if (scheduleForDate) {
        const currentAssignments = scheduleForDate.assignments || {};
        const currentCategoryAssignments = (currentAssignments as any)[category] || {};
        
        const updatedAssignments = {
            ...currentAssignments,
            [category]: {
                ...currentCategoryAssignments,
                [entityId]: memberIds
            }
        };
        
        updateDocumentNonBlocking(doc(firestore, 'schedules', scheduleForDate.id), {
            assignments: updatedAssignments
        });
    } else {
        const newScheduleData = {
            date,
            createdAt: new Date().toISOString(),
            createdBy: {
                uid: profile.uid,
                displayName: profile.displayName || profile.email,
            },
            assignments: {
                [category]: {
                    [entityId]: memberIds
                }
            }
        };
        addDocumentNonBlocking(collection(firestore, 'schedules'), newScheduleData);
    }
  };

  const updateScheduleTime = (category: string, entityId: string, timeAtSite: string) => {
    if (!firestore || !profile || !date) return;

    if (scheduleForDate) {
        const currentTimes = (scheduleForDate as any).times || {};
        const currentCategoryTimes = currentTimes[category] || {};
        
        const updatedTimes = {
            ...currentTimes,
            [category]: {
                ...currentCategoryTimes,
                [entityId]: timeAtSite
            }
        };
        
        updateDocumentNonBlocking(doc(firestore, 'schedules', scheduleForDate.id), {
            times: updatedTimes
        });
    } else {
        const newScheduleData = {
            date,
            createdAt: new Date().toISOString(),
            createdBy: {
                uid: profile.uid,
                displayName: profile.displayName || profile.email,
            },
            times: {
                [category]: {
                    [entityId]: timeAtSite
                }
            }
        };
        addDocumentNonBlocking(collection(firestore, 'schedules'), newScheduleData);
    }
  };

  const handlePpmVisitDateChange = (amcId: string, visitId: string, newDate: string) => {
    if (!firestore || !amcs) return;
    const amc = amcs.find(a => a.id === amcId);
    if (!amc) return;

    const updatedVisits = amc.ppmVisits?.map(v => 
        v.id === visitId ? { ...v, scheduledDate: newDate } : v
    );

    if (updatedVisits) {
        const amcRef = doc(firestore, 'amcs', amcId);
        updateDocumentNonBlocking(amcRef, { ppmVisits: updatedVisits });
        toast({
            title: "PPM Visit Rescheduled",
            description: `The visit has been moved to ${newDate}.`,
        });
    }
  };
  
  const handlePpmVisitMembersChange = (amcId: string, visitId: string, newMemberIds: string[]) => {
    updateScheduleAssignment('ppmVisits', visitId, newMemberIds);
    toast({ title: "PPM Visit Members Updated (Schedule Only)" });
  };

  const handleMeetingDateChange = (meetingId: string, newDate: string) => {
    if (!firestore) return;
    const meetingRef = doc(firestore, 'meetings', meetingId);
    updateDocumentNonBlocking(meetingRef, { date: newDate });
    toast({
        title: "Meeting Rescheduled",
        description: `The meeting has been moved to ${newDate}.`,
    });
  };

  const handleMeetingMembersChange = (meetingId: string, newMemberIds: string[]) => {
      updateScheduleAssignment('meetings', meetingId, newMemberIds);
      toast({ title: "Meeting Members Updated (Schedule Only)" });
  };

  const handleSiteVisitDateChange = (visitId: string, newDate: string) => {
      if (!firestore) return;
      const siteVisitRef = doc(firestore, 'site-visits', visitId);
      updateDocumentNonBlocking(siteVisitRef, { date: newDate });
      toast({
          title: "Site Visit Rescheduled",
          description: `The site visit has been moved to ${newDate}.`,
      });
  };

  const handleSiteVisitMembersChange = (visitId: string, newMemberIds: string[]) => {
      updateScheduleAssignment('siteVisits', visitId, newMemberIds);
      toast({ title: "Site Visit Members Updated (Schedule Only)" });
  };

  const handleTicketDateChange = (ticketId: string, newDate: string) => {
    if (!firestore) return;
    const ticketRef = doc(firestore, 'tickets', ticketId);
    updateDocumentNonBlocking(ticketRef, { scheduledDate: newDate, updatedAt: new Date().toISOString() });
    toast({
        title: "Ticket Rescheduled",
        description: `The ticket has been moved to ${newDate}.`,
    });
  };

  const handleTicketAssignmentChange = (ticketId: string, newAssigneeIds: string[]) => {
      updateScheduleAssignment('tickets', ticketId, newAssigneeIds);
      toast({ title: "Ticket Assignments Updated (Schedule Only)" });
  };

  const handleTroubleshootingDateChange = (troubleshootingId: string, newDate: string) => {
    if (!firestore) return;
    const troubleshootingRef = doc(firestore, 'troubleshooting', troubleshootingId);
    updateDocumentNonBlocking(troubleshootingRef, { date: newDate });
    toast({
        title: "Troubleshooting Session Rescheduled",
        description: `The session has been moved to ${newDate}.`,
    });
  };

  const handleTroubleshootingMembersChange = (troubleshootingId: string, newMemberIds: string[]) => {
      updateScheduleAssignment('troubleshootings', troubleshootingId, newMemberIds);
      toast({ title: "Troubleshooting Members Updated (Schedule Only)" });
  };

  const handleProjectMembersChange = (projectId: string, newMemberIds: string[]) => {
    updateScheduleAssignment('projects', projectId, newMemberIds);
    toast({ title: 'Schedule Updated for Project (Daily Only)' });
  };

  const handleGeneralTaskDateChange = (taskId: string, newDate: string) => {
    if (!firestore) return;
    const taskRef = doc(firestore, 'generalTasks', taskId);
    updateDocumentNonBlocking(taskRef, { dueDate: newDate, updatedAt: new Date().toISOString() });
    toast({
        title: "Task Rescheduled",
        description: `The task has been moved to ${newDate}.`,
    });
  };

  const handleGeneralTaskAssignmentChange = (taskId: string, newAssigneeIds: string[]) => {
      updateScheduleAssignment('generalTasks', taskId, newAssigneeIds);
      toast({ title: "General Task Assignments Updated (Schedule Only)" });
  };

  const handleInspectionDateChange = (inspectionId: string, newDate: string) => {
    if (!firestore) return;
    const inspectionRef = doc(firestore, 'inspections', inspectionId);
    updateDocumentNonBlocking(inspectionRef, { date: newDate, updatedAt: new Date().toISOString() });
    toast({
        title: "Inspection Rescheduled",
        description: `The inspection has been moved to ${newDate}.`,
    });
  };

  const handleInspectionAssignmentChange = (inspectionId: string, newInspectorUids: string[]) => {
    updateScheduleAssignment('inspections', inspectionId, newInspectorUids);
    toast({ title: "Inspection Reassigned (Schedule Only)" });
  };

  const handleSaveOrUpdate = () => {
    if (!date) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a date.' });
      return;
    }
    if (!firestore || !profile) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not save schedule. User not found.' });
      return;
    }

    if (isEditing) {
      toast({
        title: 'Schedule Finalized',
        description: `Changes for ${date} have been confirmed.`,
      });
      router.push('/schedule');
    } else {
      const schedulesRef = collection(firestore, 'schedules');
      const newScheduleData = {
        date,
        createdAt: new Date().toISOString(),
        createdBy: {
            uid: profile.uid,
            displayName: profile.displayName || profile.email,
        }
      };

      addDocumentNonBlocking(schedulesRef, newScheduleData);

      toast({
        title: 'Schedule Entry Created',
        description: `The base schedule for ${date} has been saved.`,
      });
      router.push('/schedule');
    }
  };

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/schedule">
          <ArrowLeft />
          Back to Schedule
        </Link>
      </Button>
      <Card>
        <CardHeader>
          <CardTitle>{isEditing ? 'Edit Schedule Entry' : 'Add Schedule Entry'}</CardTitle>
          <CardDescription>
            {isEditing ? `Viewing schedule for ${date}. Any event changes are saved independently for this date.` : 'Select a date to see scheduled events and finalize the daily staff plan.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
            <div className="grid gap-2 max-w-sm">
                <Label htmlFor="date">Date</Label>
                <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            
            <Accordion type="multiple" defaultValue={defaultOpen} className="w-full space-y-4">
              <Card>
                <AccordionItem value="ppm-visits" className="border-b-0">
                  <AccordionTrigger className="p-6 text-lg font-semibold hover:no-underline">
                    <div className="flex items-center gap-3">
                      <Wrench className="h-5 w-5 text-muted-foreground"/>
                      <span>PPM Visits</span>
                      <Badge variant="secondary">{scheduledVisitsForDate.length}</Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6 pt-0">
                      {scheduledVisitsForDate.length > 0 ? (
                          <Table>
                              <TableHeader>
                                  <TableRow>
                                      <TableHead>Client Name</TableHead>
                                      <TableHead>Title</TableHead>
                                      <TableHead>Members</TableHead>
                                      <TableHead>Time at Site</TableHead>
                                      <TableHead>Date</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                                  {scheduledVisitsForDate.map(visit => (
                                      <TableRow key={visit.id}>
                                          <TableCell>{visit.clientName}</TableCell>
                                          <TableCell className="font-medium">{visit.title}</TableCell>
                                          <TableCell>
                                              <MultiSelect
                                                  options={staffUserOptions}
                                                  selected={visit.members?.map((m: WorkLogUser) => m.uid) || []}
                                                  onChange={(newMemberIds) => handlePpmVisitMembersChange(visit.amcId, visit.id, newMemberIds)}
                                                  placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                                  className="w-full"
                                                  disabled={isUsersLoading}
                                              />
                                          </TableCell>
                                          <TableCell>
                                              <Input
                                                  placeholder="e.g. 10:00 AM"
                                                  value={visit.timeAtSite || ''}
                                                  onChange={(e) => updateScheduleTime('ppmVisits', visit.id, e.target.value)}
                                                  className="w-28"
                                              />
                                          </TableCell>
                                          <TableCell>
                                              <Input 
                                                  type="date" 
                                                  value={visit.scheduledDate} 
                                                  onChange={(e) => handlePpmVisitDateChange(visit.amcId, visit.id, e.target.value)}
                                                  className="w-fit"
                                              />
                                          </TableCell>
                                      </TableRow>
                                  ))}
                              </TableBody>
                          </Table>
                      ) : (
                          <p className="text-muted-foreground text-center py-8">No PPM visits scheduled for this date.</p>
                      )}
                  </AccordionContent>
                </AccordionItem>
              </Card>

               <Card>
                <AccordionItem value="meetings" className="border-b-0">
                  <AccordionTrigger className="p-6 text-lg font-semibold hover:no-underline">
                    <div className="flex items-center gap-3">
                      <Video className="h-5 w-5 text-muted-foreground"/>
                      <span>Meetings & Appointments</span>
                      <Badge variant="secondary">{scheduledMeetingsForDate.length + scheduledAppointmentsForDate.length}</Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6 pt-0">
                      {(scheduledMeetingsForDate.length > 0 || scheduledAppointmentsForDate.length > 0) ? (
                          <Table>
                              <TableHeader>
                                  <TableRow>
                                      <TableHead>Client Name</TableHead>
                                      <TableHead>Title</TableHead>
                                      <TableHead>Members</TableHead>
                                      <TableHead>Time at Site</TableHead>
                                      <TableHead>Date</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                                  {[...scheduledMeetingsForDate, ...scheduledAppointmentsForDate].map(meeting => (
                                      <TableRow key={meeting.id}>
                                          <TableCell>{meeting.clientName || 'N/A'}</TableCell>
                                          <TableCell className="font-medium">
                                              <Link href={meeting.id.startsWith('meeting') ? `/meeting/${meeting.id}/edit` : `/appointment/${meeting.id}/edit`} className="hover:underline">
                                                  {meeting.title}
                                              </Link>
                                          </TableCell>
                                          <TableCell>
                                              <MultiSelect
                                                  options={userOptions}
                                                  selected={meeting.members?.map((m: any) => m.uid) || []}
                                                  onChange={(newMemberIds) => handleMeetingMembersChange(meeting.id, newMemberIds)}
                                                  placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                                  className="w-full"
                                                  disabled={isUsersLoading}
                                              />
                                          </TableCell>
                                          <TableCell>
                                              <Input
                                                  placeholder="e.g. 11:30 AM"
                                                  value={meeting.timeAtSite || ''}
                                                  onChange={(e) => updateScheduleTime('meetings', meeting.id, e.target.value)}
                                                  className="w-28"
                                              />
                                          </TableCell>
                                          <TableCell>
                                              <Input
                                                  type="date"
                                                  value={meeting.date}
                                                  onChange={(e) => handleMeetingDateChange(meeting.id, e.target.value)}
                                                  className="w-fit"
                                              />
                                          </TableCell>
                                      </TableRow>
                                  ))}
                              </TableBody>
                          </Table>
                      ) : (
                          <p className="text-muted-foreground text-center py-8">No meetings scheduled for this date.</p>
                      )}
                  </AccordionContent>
                </AccordionItem>
              </Card>

              <Card>
                <AccordionItem value="site-visits" className="border-b-0">
                  <AccordionTrigger className="p-6 text-lg font-semibold hover:no-underline">
                     <div className="flex items-center gap-3">
                      <MapPin className="h-5 w-5 text-muted-foreground"/>
                      <span>Site Visits</span>
                      <Badge variant="secondary">{scheduledSiteVisitsForDate.length}</Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6 pt-0">
                       {scheduledSiteVisitsForDate.length > 0 ? (
                           <Table>
                              <TableHeader>
                                  <TableRow>
                                      <TableHead>Client Name</TableHead>
                                      <TableHead>Title</TableHead>
                                      <TableHead>Members</TableHead>
                                      <TableHead>Time at Site</TableHead>
                                      <TableHead>Date</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                              {scheduledSiteVisitsForDate.map(visit => (
                                  <TableRow key={visit.id}>
                                      <TableCell>{visit.clientName || 'N/A'}</TableCell>
                                      <TableCell className="font-medium">
                                          <Link href={`/site-visit/${visit.id}/edit`} className="hover:underline">
                                              {visit.title}
                                          </Link>
                                      </TableCell>
                                      <TableCell>
                                          <MultiSelect
                                              options={userOptions}
                                              selected={visit.members?.map((m: any) => m.uid) || []}
                                              onChange={(newMemberIds) => handleSiteVisitMembersChange(visit.id, newMemberIds)}
                                              placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                              className="w-full"
                                              disabled={isUsersLoading}
                                          />
                                      </TableCell>
                                      <TableCell>
                                          <Input
                                              placeholder="e.g. 02:00 PM"
                                              value={visit.timeAtSite || ''}
                                              onChange={(e) => updateScheduleTime('siteVisits', visit.id, e.target.value)}
                                              className="w-28"
                                          />
                                      </TableCell>
                                      <TableCell>
                                          <Input
                                              type="date"
                                              value={visit.date}
                                              onChange={(e) => handleSiteVisitDateChange(visit.id, e.target.value)}
                                              className="w-fit"
                                          />
                                      </TableCell>
                                  </TableRow>
                              ))}
                              </TableBody>
                          </Table>
                      ) : (
                           <p className="text-muted-foreground text-center py-8">No site visits scheduled for this date.</p>
                      )}
                  </AccordionContent>
                </AccordionItem>
              </Card>
              
              <Card>
                <AccordionItem value="projects" className="border-b-0">
                  <AccordionTrigger className="p-6 text-lg font-semibold hover:no-underline">
                     <div className="flex items-center gap-3">
                      <FolderKanban className="h-5 w-5 text-muted-foreground"/>
                      <span>Projects</span>
                      <Badge variant="secondary">{activeProjects.length}</Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6 pt-0">
                      {activeProjects && activeProjects.length > 0 ? (
                          <Table>
                              <TableHeader>
                                  <TableRow>
                                      <TableHead>Project</TableHead>
                                      <TableHead>Tasks for {date}</TableHead>
                                      <TableHead>Staff Members</TableHead>
                                      <TableHead>Time at Site</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                              {activeProjects.map((project) => {
                                const tasksForDate = (project.workScopes || [])
                                    .flatMap(ws => ws.tasks.map(t => ({...t, workScopeId: ws.id, workScopeName: ws.name})))
                                    .filter(t => t.dueDate === date);
                                
                                const projectData = scheduledTasksByProject[project.id];
                                const effectiveMembers = projectData?.projectMembers || [];
                                
                                return (
                                  <TableRow key={project.id}>
                                      <TableCell className='font-semibold align-top'>{project.name}<br/><span className='text-xs text-muted-foreground font-normal'>{project.clientName}</span></TableCell>
                                      <TableCell className='align-top'>
                                          {tasksForDate.length > 0 ? (
                                              <div className="flex flex-col gap-1">
                                                  {tasksForDate.map(task => (
                                                      <div key={task.id}>
                                                          <Link href={`/projects/${project.id}/work-scopes/${task.workScopeId}/tasks/${task.id}`} className="hover:underline text-sm font-medium">
                                                              {task.name}
                                                          </Link>
                                                          <span className="text-xs text-muted-foreground ml-2">({task.workScopeName})</span>
                                                      </div>
                                                  ))}
                                              </div>
                                          ) : <p className="text-xs text-muted-foreground">No tasks due today.</p>}
                                      </TableCell>
                                      <TableCell className='align-top'>
                                          <MultiSelect
                                              options={staffUserOptions}
                                              selected={effectiveMembers.map((m: any) => m.uid)}
                                              onChange={(newMemberIds) => handleProjectMembersChange(project.id, newMemberIds)}
                                              placeholder={isUsersLoading ? "Loading..." : "Select staff..."}
                                              className="w-full"
                                              disabled={isUsersLoading}
                                          />
                                      </TableCell>
                                      <TableCell className='align-top'>
                                          <Input
                                              placeholder="e.g. Full Day"
                                              value={projectData?.timeAtSite || ''}
                                              onChange={(e) => updateScheduleTime('projects', project.id, e.target.value)}
                                              className="w-28"
                                          />
                                      </TableCell>
                                  </TableRow>
                                )})}
                              </TableBody>
                          </Table>
                      ) : (
                          <p className="text-muted-foreground text-center py-8">No active projects.</p>
                      )}
                  </AccordionContent>
                </AccordionItem>
              </Card>

              <Card>
                <AccordionItem value="tickets" className="border-b-0">
                  <AccordionTrigger className="p-6 text-lg font-semibold hover:no-underline">
                     <div className="flex items-center gap-3">
                      <LifeBuoy className="h-5 w-5 text-muted-foreground"/>
                      <span>Tickets</span>
                      <Badge variant="secondary">{scheduledTicketsForDate.length}</Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6 pt-0">
                      {scheduledTicketsForDate.length > 0 ? (
                          <Table>
                              <TableHeader>
                                  <TableRow>
                                      <TableHead>Client Name</TableHead>
                                      <TableHead>Title</TableHead>
                                      <TableHead>Assigned To</TableHead>
                                      <TableHead>Time at Site</TableHead>
                                      <TableHead>Date</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                              {scheduledTicketsForDate.map(ticket => (
                                  <TableRow key={ticket.id}>
                                      <TableCell>{ticket.clientName}</TableCell>
                                      <TableCell className="font-medium">
                                          <Link href={`/tickets/${ticket.id}`} className="hover:underline">
                                              {ticket.title}
                                          </Link>
                                      </TableCell>
                                      <TableCell>
                                          <MultiSelect
                                              options={staffUserOptions}
                                              selected={ticket.assignedToUids || []}
                                              onChange={(newIds) => handleTicketAssignmentChange(ticket.id, newIds)}
                                              placeholder={isUsersLoading ? "Loading..." : "Select staff..."}
                                              className="w-full"
                                              disabled={isUsersLoading}
                                          />
                                      </TableCell>
                                      <TableCell>
                                          <Input
                                              placeholder="e.g. 09:00 AM"
                                              value={ticket.timeAtSite || ''}
                                              onChange={(e) => updateScheduleTime('tickets', ticket.id, e.target.value)}
                                              className="w-28"
                                          />
                                      </TableCell>
                                      <TableCell>
                                          <Input
                                              type="date"
                                              value={ticket.scheduledDate || ''}
                                              onChange={(e) => handleTicketDateChange(ticket.id, e.target.value)}
                                              className="w-fit"
                                          />
                                      </TableCell>
                                  </TableRow>
                              ))}
                              </TableBody>
                          </Table>
                      ) : (
                           <p className="text-muted-foreground text-center py-8">No tickets scheduled for this date.</p>
                      )}
                  </AccordionContent>
                </AccordionItem>
              </Card>

              <Card>
                <AccordionItem value="troubleshooting" className="border-b-0">
                  <AccordionTrigger className="p-6 text-lg font-semibold hover:no-underline">
                    <div className="flex items-center gap-3">
                      <ShieldQuestion className="h-5 w-5 text-muted-foreground" />
                      <span>Troubleshooting</span>
                      <Badge variant="secondary">{scheduledTroubleshootingsForDate.length}</Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6 pt-0">
                    {scheduledTroubleshootingsForDate.length > 0 ? (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Client Name</TableHead>
                            <TableHead>Title</TableHead>
                            <TableHead>Members</TableHead>
                            <TableHead>Time at Site</TableHead>
                            <TableHead>Date</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {scheduledTroubleshootingsForDate.map(session => (
                            <TableRow key={session.id}>
                              <TableCell>{session.clientName || 'N/A'}</TableCell>
                              <TableCell className="font-medium">
                                <Link href={`/troubleshooting/${session.id}/edit`} className="hover:underline">
                                  {session.title}
                                </Link>
                              </TableCell>
                              <TableCell>
                                <MultiSelect
                                  options={userOptions}
                                  selected={session.members?.map((m: any) => m.uid) || []}
                                  onChange={(newMemberIds) => handleTroubleshootingMembersChange(session.id, newMemberIds)}
                                  placeholder={isUsersLoading ? 'Loading...' : 'Select members...'}
                                  className="w-full"
                                  disabled={isUsersLoading}
                                />
                              </TableCell>
                              <TableCell>
                                  <Input
                                      placeholder="e.g. Morning"
                                      value={session.timeAtSite || ''}
                                      onChange={(e) => updateScheduleTime('troubleshootings', session.id, e.target.value)}
                                      className="w-28"
                                  />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="date"
                                  value={session.date}
                                  onChange={(e) => handleTroubleshootingDateChange(session.id, e.target.value)}
                                  className="w-fit"
                                />
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    ) : (
                      <p className="text-muted-foreground text-center py-8">No troubleshooting sessions scheduled for this date.</p>
                    )}
                  </AccordionContent>
                </AccordionItem>
              </Card>

              <Card>
                <AccordionItem value="general-tasks" className="border-b-0">
                  <AccordionTrigger className="p-6 text-lg font-semibold hover:no-underline">
                     <div className="flex items-center gap-3">
                      <ClipboardList className="h-5 w-5 text-muted-foreground"/>
                      <span>General Tasks</span>
                      <Badge variant="secondary">{scheduledGeneralTasksForDate.length}</Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6 pt-0">
                      {scheduledGeneralTasksForDate.length > 0 ? (
                          <Table>
                              <TableHeader>
                                  <TableRow>
                                      <TableHead>Title</TableHead>
                                      <TableHead>Assigned To</TableHead>
                                      <TableHead>Priority</TableHead>
                                      <TableHead>Time at Site</TableHead>
                                      <TableHead>Due Date</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                              {scheduledGeneralTasksForDate.map(task => (
                                  <TableRow key={task.id}>
                                      <TableCell className="font-medium">{task.title}</TableCell>
                                      <TableCell>
                                          <MultiSelect
                                              options={staffUserOptions}
                                              selected={task.assignedToUids || []}
                                              onChange={(newIds) => handleGeneralTaskAssignmentChange(task.id, newIds)}
                                              placeholder={isUsersLoading ? "Loading..." : "Select staff..."}
                                              className="w-full"
                                              disabled={isUsersLoading}
                                          />
                                      </TableCell>
                                      <TableCell>
                                        <Badge variant="outline">{task.priority}</Badge>
                                      </TableCell>
                                      <TableCell>
                                          <Input
                                              placeholder="e.g. 10:00 AM"
                                              value={task.timeAtSite || ''}
                                              onChange={(e) => updateScheduleTime('generalTasks', task.id, e.target.value)}
                                              className="w-28"
                                          />
                                      </TableCell>
                                      <TableCell>
                                          <Input
                                              type="date"
                                              value={task.dueDate || ''}
                                              onChange={(e) => handleGeneralTaskDateChange(task.id, e.target.value)}
                                              className="w-fit"
                                          />
                                      </TableCell>
                                  </TableRow>
                              ))}
                              </TableBody>
                          </Table>
                      ) : (
                           <p className="text-muted-foreground text-center py-8">No general tasks scheduled for this date.</p>
                      )}
                  </AccordionContent>
                </AccordionItem>
              </Card>

              <Card>
                <AccordionItem value="inspections" className="border-b-0">
                  <AccordionTrigger className="p-6 text-lg font-semibold hover:no-underline">
                     <div className="flex items-center gap-3">
                      <ClipboardCheck className="h-5 w-5 text-muted-foreground"/>
                      <span>Inspections</span>
                      <Badge variant="secondary">{scheduledInspectionsForDate.length}</Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6 pt-0">
                      {scheduledInspectionsForDate.length > 0 ? (
                          <Table>
                              <TableHeader>
                                  <TableRow>
                                      <TableHead>Title</TableHead>
                                      <TableHead>Site</TableHead>
                                      <TableHead>Inspectors</TableHead>
                                      <TableHead>Time at Site</TableHead>
                                      <TableHead>Date</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                              {scheduledInspectionsForDate.map(inspection => (
                                  <TableRow key={inspection.id}>
                                      <TableCell className="font-medium">{inspection.title}</TableCell>
                                      <TableCell>{inspection.siteName}</TableCell>
                                      <TableCell>
                                        <MultiSelect
                                          options={staffUserOptions}
                                          selected={inspection.inspectorUids || []}
                                          onChange={(newUids) => handleInspectionAssignmentChange(inspection.id, newUids)}
                                          placeholder={isUsersLoading ? "Loading..." : "Select inspectors..."}
                                          className="w-full"
                                          disabled={isUsersLoading}
                                        />
                                      </TableCell>
                                      <TableCell>
                                          <Input
                                              placeholder="e.g. 01:00 PM"
                                              value={inspection.timeAtSite || ''}
                                              onChange={(e) => updateScheduleTime('inspections', inspection.id, e.target.value)}
                                              className="w-28"
                                          />
                                      </TableCell>
                                      <TableCell>
                                          <Input
                                              type="date"
                                              value={inspection.date || ''}
                                              onChange={(e) => handleInspectionDateChange(inspection.id, e.target.value)}
                                              className="w-fit"
                                          />
                                      </TableCell>
                                  </TableRow>
                              ))}
                              </TableBody>
                          </Table>
                      ) : (
                           <p className="text-muted-foreground text-center py-8">No inspections scheduled for this date.</p>
                      )}
                  </AccordionContent>
                </AccordionItem>
              </Card>

            </Accordion>
        </CardContent>
        <CardFooter className="justify-end space-x-2">
          <Button onClick={handleSaveOrUpdate} disabled={!date || isLoading}>
            {isEditing ? 'Confirm Daily Staff Plan' : 'Save Daily Plan'}
          </Button>
        </CardFooter>
      </Card>
    </>
  );
}
