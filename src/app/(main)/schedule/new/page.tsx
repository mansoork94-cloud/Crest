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
import type { Project, ProjectMember, Schedule, UserProfile, WorkLogUser, TroubleshootingMember, MeetingMember, GeneralTask } from '@/lib/types';
import { ArrowLeft, Wrench, CalendarPlus, MapPin, LifeBuoy, ClipboardList, ShieldQuestion, FolderKanban, Video, ClipboardCheck } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
  const { projects, updateProject } = useProjects();

  const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
  const { data: existingSchedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const {
    isLoading: isDataLoading,
    activeProjects,
    scheduledVisitsForDate,
    scheduledSiteVisitsForDate,
    scheduledTicketsForDate,
    scheduledTroubleshootingsForDate,
    scheduledMeetingsForDate,
    amcs,
    siteVisits,
    troubleshootings,
    meetings,
    scheduledGeneralTasksForDate,
    scheduledInspectionsForDate,
  } = useScheduleReportData(date);

  const isLoading = isSchedulesLoading || isUsersLoading || isDataLoading;

  const isEditing = useMemo(() => {
    if (!date || !existingSchedules) return false;
    return existingSchedules.some(s => s.date === date);
  }, [date, existingSchedules]);

  const userOptions: OptionType[] = useMemo(() => {
    if (!allUsers) return [];
    return allUsers
        .filter(user => user.status === 'active')
        .map(user => ({
            value: user.uid,
            label: user.displayName || user.email || '',
        }));
  }, [allUsers]);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => user.role === 'staff' || user.role === 'admin' || user.role === 'manager');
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
    // We could add more complex checks here if needed
    return isDateChanged;
  }, [date, initialDate]);

  useLeavePrompt(isDirty);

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
    if (!firestore || !amcs || !allUsers) return;
    const amc = amcs.find(a => a.id === amcId);
    if (!amc) return;

    const newMembers: WorkLogUser[] = newMemberIds.map(uid => {
      const user = allUsers.find(u => u.uid === uid);
      return {
        uid,
        displayName: user?.displayName || user?.email || '',
      }
    });

    const updatedVisits = amc.ppmVisits?.map(v => 
        v.id === visitId ? { ...v, members: newMembers } : v
    );

    if (updatedVisits) {
        const amcRef = doc(firestore, 'amcs', amcId);
        updateDocumentNonBlocking(amcRef, { ppmVisits: updatedVisits });
        toast({
            title: "PPM Visit Members Updated",
        });
    }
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
      if (!firestore || !allUsers || !meetings) return;

      const meeting = meetings.find(m => m.id === meetingId);
      if (!meeting) return;
      
      const meetingRef = doc(firestore, 'meetings', meeting.id);

      const newMembers: MeetingMember[] = newMemberIds.map(uid => {
        const user = allUsers.find(u => u.uid === uid);
        const existingMember = meeting.members.find(m => m.uid === uid);
        return {
          uid,
          displayName: user?.displayName || user?.email || '',
          role: existingMember?.role || 'viewer'
        }
      });

      updateDocumentNonBlocking(meetingRef, { members: newMembers, memberUids: newMemberIds });
      toast({
          title: "Meeting Members Updated",
      });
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
      if (!firestore || !allUsers || !siteVisits) return;

      const siteVisit = siteVisits.find(sv => sv.id === visitId);
      if (!siteVisit) return;
      
      const siteVisitRef = doc(firestore, 'site-visits', siteVisit.id);

      const newMembers = newMemberIds.map(uid => {
        const user = allUsers.find(u => u.uid === uid);
        const existingMember = siteVisit.members.find(m => m.uid === uid);
        return {
          uid,
          displayName: user?.displayName || user?.email || '',
          role: existingMember?.role || 'viewer'
        }
      });

      updateDocumentNonBlocking(siteVisitRef, { members: newMembers, memberUids: newMemberIds });
      toast({
          title: "Site Visit Members Updated",
      });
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

  const handleTicketAssignmentChange = (ticketId: string, newAssigneeId: string) => {
      if (!firestore || !staffUsers) return;
      const ticketRef = doc(firestore, 'tickets', ticketId);
      const assignedUser = staffUsers.find(u => u.uid === newAssigneeId);

      const updateData = {
          assignedToUid: newAssigneeId,
          assignedToName: assignedUser?.displayName || assignedUser?.email || '',
          updatedAt: new Date().toISOString(),
      };

      updateDocumentNonBlocking(ticketRef, updateData);
      toast({
          title: "Ticket Reassigned",
      });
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
      if (!firestore || !allUsers || !troubleshootings) return;

      const troubleshooting = troubleshootings.find(ts => ts.id === troubleshootingId);
      if (!troubleshooting) return;
      
      const troubleshootingRef = doc(firestore, 'troubleshooting', troubleshooting.id);

      const newMembers: TroubleshootingMember[] = newMemberIds.map(uid => {
        const user = allUsers.find(u => u.uid === uid);
        const existingMember = troubleshooting.members.find(m => m.uid === uid);
        return {
          uid,
          displayName: user?.displayName || user?.email || '',
          role: existingMember?.role || 'viewer'
        }
      });

      updateDocumentNonBlocking(troubleshootingRef, { members: newMembers, memberUids: newMemberIds });
      toast({
          title: "Troubleshooting Members Updated",
      });
  };

  const handleProjectMembersChange = (projectId: string, newMemberIds: string[]) => {
    if (!firestore || !allUsers) return;
    const project = projects.find(p => p.id === projectId);
    if (!project) return;
    
    const owners = project.members.filter(m => m.role === 'owner');
    const ownerIds = owners.map(o => o.uid);

    const finalMemberIds = [...new Set([...ownerIds, ...newMemberIds])];

    if (ownerIds.some(id => !newMemberIds.includes(id))) {
      toast({
        title: 'Info',
        description: 'Project owners cannot be unassigned from this view.',
      });
    }

    const newMembers = finalMemberIds.map(uid => {
      const user = allUsers.find(u => u.uid === uid);
      const existingMember = project.members.find(m => m.uid === uid);
      return {
        uid,
        email: user?.email || '',
        displayName: user?.displayName || user?.email || '',
        role: existingMember?.role || 'viewer',
      };
    });

    const updatedProject = { ...project, members: newMembers, memberUids: newMembers.map(m => m.uid) };
    updateProject(updatedProject);

    toast({
      title: 'Project Members Updated',
    });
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

  const handleGeneralTaskAssignmentChange = (taskId: string, newAssigneeId: string) => {
      if (!firestore || !staffUsers) return;
      const taskRef = doc(firestore, 'generalTasks', taskId);
      const assignedUser = staffUsers.find(u => u.uid === newAssigneeId);

      const updateData = {
          assignedToUid: newAssigneeId,
          assignedToName: assignedUser?.displayName || assignedUser?.email || '',
          updatedAt: new Date().toISOString(),
      };

      updateDocumentNonBlocking(taskRef, updateData);
      toast({
          title: "Task Reassigned",
      });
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

  const handleInspectionAssignmentChange = (inspectionId: string, newAssigneeId: string) => {
      if (!firestore || !staffUsers) return;
      const inspectionRef = doc(firestore, 'inspections', inspectionId);
      const assignedUser = staffUsers.find(u => u.uid === newAssigneeId);

      const updateData = {
          inspectorUid: newAssigneeId,
          inspectorName: assignedUser?.displayName || assignedUser?.email || '',
          updatedAt: new Date().toISOString(),
      };

      updateDocumentNonBlocking(inspectionRef, updateData);
      toast({
          title: "Inspection Reassigned",
      });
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
        title: 'Schedule Updated',
        description: `Changes for ${date} have been saved.`,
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
        title: 'Schedule Entry Saved',
        description: `The schedule entry for ${date} has been saved.`,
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
            {isEditing ? `Viewing schedule for ${date}. Any event changes are saved automatically.` : 'Select a date to see scheduled events and save the daily schedule.'}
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
                      <span>Meetings</span>
                      <Badge variant="secondary">{scheduledMeetingsForDate.length}</Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6 pt-0">
                      {scheduledMeetingsForDate.length > 0 ? (
                          <Table>
                              <TableHeader>
                                  <TableRow>
                                      <TableHead>Client Name</TableHead>
                                      <TableHead>Title</TableHead>
                                      <TableHead>Members</TableHead>
                                      <TableHead>Date</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                                  {scheduledMeetingsForDate.map(meeting => (
                                      <TableRow key={meeting.id}>
                                          <TableCell>{meeting.clientName || 'N/A'}</TableCell>
                                          <TableCell className="font-medium">
                                              <Link href={`/meeting/${meeting.id}/edit`} className="hover:underline">
                                                  {meeting.title}
                                              </Link>
                                          </TableCell>
                                          <TableCell>
                                              <MultiSelect
                                                  options={userOptions}
                                                  selected={meeting.members?.map(m => m.uid) || []}
                                                  onChange={(newMemberIds) => handleMeetingMembersChange(meeting.id, newMemberIds)}
                                                  placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                                  className="w-full"
                                                  disabled={isUsersLoading}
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
                                              selected={visit.members?.map(m => m.uid) || []}
                                              onChange={(newMemberIds) => handleSiteVisitMembersChange(visit.id, newMemberIds)}
                                              placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                              className="w-full"
                                              disabled={isUsersLoading}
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
                                      <TableHead>Members</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                              {activeProjects.map((project) => {
                                const tasksForDate = (project.workScopes || [])
                                    .flatMap(ws => ws.tasks.map(t => ({...t, workScopeId: ws.id, workScopeName: ws.name})))
                                    .filter(t => t.dueDate === date);
                                
                                const nonAdminMembers = (project.members || []).filter((member: ProjectMember) => {
                                    const userProfile = allUsers?.find(u => u.uid === member.uid);
                                    return userProfile?.role !== 'admin';
                                });
                                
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
                                              selected={nonAdminMembers.map((m: ProjectMember) => m.uid)}
                                              onChange={(newMemberIds) => handleProjectMembersChange(project.id, newMemberIds)}
                                              placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                                              className="w-full"
                                              disabled={isUsersLoading}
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
                                          <Select
                                              value={ticket.assignedToUid}
                                              onValueChange={(value) => handleTicketAssignmentChange(ticket.id, value)}
                                              disabled={isUsersLoading}
                                          >
                                              <SelectTrigger className="w-[180px]">
                                                  <SelectValue placeholder="Unassigned" />
                                              </SelectTrigger>
                                              <SelectContent>
                                                  {staffUsers.map(user => (
                                                      <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                                  ))}
                                              </SelectContent>
                                          </Select>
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
                                  selected={session.members?.map(m => m.uid) || []}
                                  onChange={(newMemberIds) => handleTroubleshootingMembersChange(session.id, newMemberIds)}
                                  placeholder={isUsersLoading ? 'Loading...' : 'Select members...'}
                                  className="w-full"
                                  disabled={isUsersLoading}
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
                                      <TableHead>Due Date</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                              {scheduledGeneralTasksForDate.map(task => (
                                  <TableRow key={task.id}>
                                      <TableCell className="font-medium">
                                          <Link href={`/general-tasks/${task.id}/edit`} className="hover:underline">
                                              {task.title}
                                          </Link>
                                      </TableCell>
                                      <TableCell>
                                          <Select
                                              value={task.assignedToUid}
                                              onValueChange={(value) => handleGeneralTaskAssignmentChange(task.id, value)}
                                              disabled={isUsersLoading}
                                          >
                                              <SelectTrigger className="w-[180px]">
                                                  <SelectValue placeholder="Unassigned" />
                                              </SelectTrigger>
                                              <SelectContent>
                                                  {staffUsers.map(user => (
                                                      <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                                  ))}
                                              </SelectContent>
                                          </Select>
                                      </TableCell>
                                      <TableCell>
                                        <Badge variant="outline">{task.priority}</Badge>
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
                                      <TableHead>Inspector</TableHead>
                                      <TableHead>Date</TableHead>
                                  </TableRow>
                              </TableHeader>
                              <TableBody>
                              {scheduledInspectionsForDate.map(inspection => (
                                  <TableRow key={inspection.id}>
                                      <TableCell className="font-medium">{inspection.title}</TableCell>
                                      <TableCell>{inspection.siteName}</TableCell>
                                      <TableCell>
                                          <Select
                                              value={inspection.inspectorUid}
                                              onValueChange={(value) => handleInspectionAssignmentChange(inspection.id, value)}
                                              disabled={isUsersLoading}
                                          >
                                              <SelectTrigger className="w-[180px]">
                                                  <SelectValue placeholder="Unassigned" />
                                              </SelectTrigger>
                                              <SelectContent>
                                                  {staffUsers.map(user => (
                                                      <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                                  ))}
                                              </SelectContent>
                                          </Select>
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
            {isEditing ? 'Update' : 'Save'}
          </Button>
        </CardFooter>
      </Card>
    </>
  );
}
