'use client';

import { useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { AMC, Appointment, SiteVisit, Ticket, ProjectMember, ProjectHandover, WorkLogUser, Project, UserProfile, Troubleshooting, CompanyProfile } from '@/lib/types';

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

  const scheduledVisitsForDate = useMemo(() => {
    if (!amcs || !date || !allUsers) return [];
    
    const visitsForDate: (AMC['ppmVisits'][0] & {amcId: string, clientName: string, title: string})[] = [];
    amcs.forEach(amc => {
        const sortedAmcVisits = (amc.ppmVisits || []).sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
        
        sortedAmcVisits.forEach((visit, index) => {
            if (visit.scheduledDate === date) {
                const nonAdminMembers = visit.members?.filter(member => {
                    const userProfile = allUsers.find(u => u.uid === member.uid);
                    return userProfile?.role !== 'admin';
                });

                visitsForDate.push({
                    ...visit,
                    members: nonAdminMembers,
                    amcId: amc.id,
                    clientName: amc.clientName,
                    title: `${index + 1}${getOrdinalSuffix(index + 1)} PPM`
                });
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
    }));
  }, [appointments, date, allUsers]);

  const scheduledSiteVisitsForDate = useMemo(() => {
    if (!siteVisits || !date || !allUsers) return [];
    return siteVisits.filter(visit => visit.date === date).map(visit => ({
        ...visit,
        members: visit.members.filter(member => {
            const userProfile = allUsers.find(u => u.uid === member.uid);
            return userProfile?.role !== 'admin';
        })
    }));
  }, [siteVisits, date, allUsers]);

  const scheduledTicketsForDate = useMemo(() => {
    if (!tickets || !date) return [];
    return tickets.filter(ticket => ticket.scheduledDate === date);
  }, [tickets, date]);
  
  const scheduledTroubleshootingsForDate = useMemo(() => {
    if (!troubleshootings || !date || !allUsers) return [];
    return troubleshootings.filter(troubleshooting => troubleshooting.date === date).map(troubleshooting => ({
        ...troubleshooting,
        members: troubleshooting.members.filter(member => {
            const userProfile = allUsers.find(u => u.uid === member.uid);
            return userProfile?.role !== 'admin';
        })
    }));
  }, [troubleshootings, date, allUsers]);
  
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

  const scheduledTasksForDate = useMemo(() => {
    if (!activeProjects || !date) return [];
    const tasksForDate: any[] = [];
    for (const project of activeProjects) {
        for (const scope of project.workScopes) {
            for (const task of scope.tasks) {
                if (task.dueDate === date) {
                    tasksForDate.push({
                        ...task,
                        projectId: project.id,
                        projectName: project.name,
                        workScopeId: scope.id,
                        clientName: project.clientName,
                        workScopeName: scope.name,
                        projectMembers: project.members || [],
                    });
                }
            }
        }
    }
    return tasksForDate;
  }, [activeProjects, date]);
  
  const scheduledTasksByProject = useMemo(() => {
    if (!scheduledTasksForDate || !allUsers) return {};
    return scheduledTasksForDate.reduce((acc, task) => {
      const projectId = task.projectId;
      if (!acc[projectId]) {
        acc[projectId] = {
          projectName: task.projectName,
          clientName: task.clientName,
          projectMembers: [],
          tasks: [],
        };
      }
      
      const nonAdminMembers = (task.projectMembers || []).filter((member: ProjectMember) => {
        const userProfile = allUsers.find(u => u.uid === member.uid);
        return userProfile?.role !== 'admin';
      });

      acc[projectId].projectMembers = nonAdminMembers;
      acc[projectId].tasks.push(task);
      return acc;
    }, {} as Record<string, { projectName: string; clientName: string; projectMembers: ProjectMember[]; tasks: any[] }>);
  }, [scheduledTasksForDate, allUsers]);

  const isLoading = isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isHandoversLoading || isUsersLoading || isTroubleshootingsLoading || isCompanyProfileLoading;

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
    siteVisits,
    troubleshootings,
    scheduledTroubleshootingsForDate,
  };
}
