'use client';

import { useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { AMC, Appointment, SiteVisit, Ticket, ProjectMember, ProjectHandover, WorkLogUser, Project, UserProfile, Troubleshooting, CompanyProfile, Meeting, GeneralTask } from '@/lib/types';

function getOrdinalSuffix(i: number) {
    const j = i % 10, k = i % 100;
    if (j === 1 && k !== 11) { return "st"; }
    if (j === 2 && k !== 12) { return "nd"; }
    if (j === 3 && k !== 13) { return "rd"; }
    return "th";
}

export function useScheduleReportData(date: string | null) {
  const firestore = useFirestore();

  const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
  const { data: projects, isLoading: isProjectsLoading } = useCollection<Project>(projectsCollection);

  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);
  
  const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
  const { data: appointments, isLoading: isAppointmentsLoading } = useCollection<Appointment>(appointmentsCollection);

  const meetingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'meetings') : null), [firestore]);
  const { data: meetings, isLoading: isMeetingsLoading } = useCollection<Meeting>(meetingsCollection);

  const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
  const { data: siteVisits, isLoading: isSiteVisitsLoading } = useCollection<SiteVisit>(siteVisitsCollection);

  const ticketsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'tickets') : null), [firestore]);
  const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsCollection);

  const handoversCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'handovers') : null), [firestore]);
  const { data: allHandovers, isLoading: isHandoversLoading } = useCollection<ProjectHandover>(handoversCollection);

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const troubleshootingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
  const { data: troubleshootings, isLoading: isTroubleshootingsLoading } = useCollection<Troubleshooting>(troubleshootingsCollection);
  
  const companyProfileRef = useMemoFirebase(() => (firestore ? doc(firestore, 'companyProfile', 'main') : null), [firestore]);
  const { data: companyProfile, isLoading: isCompanyProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
  const { data: generalTasks, isLoading: areGeneralTasksLoading } = useCollection<GeneralTask>(generalTasksCollection);

  const scheduledVisitsForDate = useMemo(() => {
    if (!amcs || !date || !allUsers) return [];
    
    const visitsForDate: (AMC['ppmVisits'][0] & {amcId: string, clientName: string, title: string})[] = [];
    amcs.forEach(amc => {
        const sortedAmcVisits = (amc.ppmVisits || []).sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
        
        sortedAmcVisits.forEach((visit, index) => {
            const isOngoing = visit.status === 'Scheduled';
            const isAfterStartDate = date >= visit.scheduledDate;

            if (isOngoing && isAfterStartDate) {
                const nonAdminMembers = visit.members?.filter(member => {
                    const userProfile = allUsers.find(u => u.uid === member.uid);
                    return userProfile?.role !== 'admin';
                });

                if (nonAdminMembers && nonAdminMembers.length > 0) {
                    visitsForDate.push({
                        ...visit,
                        members: nonAdminMembers,
                        amcId: amc.id,
                        clientName: amc.clientName,
                        title: `${index + 1}${getOrdinalSuffix(index + 1)} PPM`
                    });
                }
            }
        });
    });

    return visitsForDate;
  }, [amcs, date, allUsers]);

  const scheduledAppointmentsForDate = useMemo(() => {
    if (!appointments || !date || !allUsers) return [];
    return appointments.filter(appointment => appointment.date === date).map(appointment => ({
        ...appointment,
        members: appointment.members.filter(member => {
            const userProfile = allUsers.find(u => u.uid === member.uid);
            return userProfile?.role !== 'admin';
        })
    })).filter(appointment => appointment.members.length > 0);
  }, [appointments, date, allUsers]);

  const scheduledMeetingsForDate = useMemo(() => {
    if (!meetings || !date || !allUsers) return [];
    return meetings
      .filter(meeting => {
        const isOngoing = meeting.status === 'unattended' || meeting.status === 'postponed';
        const isAfterStartDate = date >= meeting.date;
        return isOngoing && isAfterStartDate;
      })
      .map(meeting => ({
        ...meeting,
        members: meeting.members.filter(member => {
            const userProfile = allUsers.find(u => u.uid === member.uid);
            return userProfile?.role !== 'admin';
        })
      }))
      .filter(meeting => meeting.members.length > 0);
  }, [meetings, date, allUsers]);

  const scheduledSiteVisitsForDate = useMemo(() => {
    if (!siteVisits || !date || !allUsers) return [];
    return siteVisits.filter(visit => visit.date === date).map(visit => ({
        ...visit,
        members: visit.members.filter(member => {
            const userProfile = allUsers.find(u => u.uid === member.uid);
            return userProfile?.role !== 'admin';
        })
    })).filter(visit => visit.members.length > 0);
  }, [siteVisits, date, allUsers]);

  const scheduledTicketsForDate = useMemo(() => {
    if (!tickets || !date) return [];
    return tickets.filter(ticket => ticket.scheduledDate === date && ticket.assignedToUid);
  }, [tickets, date]);
  
  const scheduledTroubleshootingsForDate = useMemo(() => {
    if (!troubleshootings || !date || !allUsers) return [];

    return troubleshootings
      .filter(troubleshooting => {
        const isOngoing = troubleshooting.status === 'Pending' || troubleshooting.status === 'In Progress';
        const isAfterStartDate = date >= troubleshooting.date;

        return isOngoing && isAfterStartDate;
      })
      .map(troubleshooting => ({
        ...troubleshooting,
        members: troubleshooting.members.filter(member => {
            const userProfile = allUsers.find(u => u.uid === member.uid);
            return userProfile?.role !== 'admin';
        })
      }))
      .filter(session => (session.members && session.members.length > 0) || session.assistanceUid);
  }, [troubleshootings, date, allUsers]);

  const scheduledGeneralTasksForDate = useMemo(() => {
    if (!generalTasks || !date) return [];
    return generalTasks.filter(task => {
        const isOngoing = task.status === 'To-do' || task.status === 'In Progress';
        if (!task.createdAt) return false;
        const taskCreationDate = task.createdAt.split('T')[0];
        const isAfterCreationDate = date >= taskCreationDate;
        return isOngoing && isAfterCreationDate;
    });
  }, [generalTasks, date]);
  
  const activeProjects = useMemo(() => {
    if (!projects || !allHandovers) return [];
    return projects.filter(project => {
        const allTasks = (project.workScopes || []).flatMap(ws => ws.tasks || []);
        let isAccomplishedByProgress = false;
        
        if (allTasks.length > 0) {
          const totalProjectQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
          
          if (totalProjectQuantity > 0) {
            const totalProjectQuantityDone = allTasks.reduce((acc, task) => acc + (task.quantityDone || 0), 0);
            const completionPercentage = (totalProjectQuantityDone / totalProjectQuantity) * 100;
            if (completionPercentage >= 100) {
                isAccomplishedByProgress = true;
            }
          } else {
            if (allTasks.every(t => t.status === 'Done')) {
                isAccomplishedByProgress = true;
            }
          }
        }
        
        const handoverAccepted = allHandovers.some(h => h.projectId === project.id && (h.status === 'accepted' || h.status === 'acknowledged'));

        return !(isAccomplishedByProgress && handoverAccepted);
    });
  }, [projects, allHandovers]);
  
  const scheduledTasksByProject = useMemo(() => {
    if (!activeProjects || !allUsers) return {};
    return activeProjects.reduce((acc, project) => {
      const projectId = project.id;
      
      const nonAdminMembers = (project.members || []).filter((member: ProjectMember) => {
        const userProfile = allUsers.find(u => u.uid === member.uid);
        return userProfile?.role !== 'admin';
      });

      if (nonAdminMembers.length > 0) {
        if (!acc[projectId]) {
          acc[projectId] = {
            projectName: project.name,
            clientName: project.clientName,
            projectMembers: [],
            tasks: [],
          };
        }
        acc[projectId].projectMembers = nonAdminMembers;
      }
      return acc;
    }, {} as Record<string, { projectName: string; clientName: string; projectMembers: ProjectMember[]; tasks: any[] }>);
  }, [activeProjects, allUsers]);

  const isLoading = isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isHandoversLoading || isUsersLoading || isTroubleshootingsLoading || isCompanyProfileLoading || isMeetingsLoading || areGeneralTasksLoading;

  return {
    isLoading,
    companyProfile,
    activeProjects,
    scheduledVisitsForDate,
    scheduledAppointmentsForDate,
    scheduledSiteVisitsForDate,
    scheduledTicketsForDate,
    scheduledTasksByProject,
    amcs,
    appointments,
    meetings,
    siteVisits,
    troubleshootings,
    scheduledTroubleshootingsForDate,
    scheduledMeetingsForDate,
    scheduledGeneralTasksForDate,
  };
}
