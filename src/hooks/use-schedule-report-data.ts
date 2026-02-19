'use client';

import { useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { AMC, Appointment, SiteVisit, Ticket, ProjectMember, ProjectHandover, WorkLogUser, Project, UserProfile, Troubleshooting, CompanyProfile, Meeting, GeneralTask, Inspection, Schedule } from '@/lib/types';

function getOrdinalSuffix(i: number) {
    const j = i % 10, k = i % 100;
    if (j === 1 && k !== 11) { return "st"; }
    if (j === 2 && k !== 12) { return "nd"; }
    if (j === 3 && k !== 13) { return "rd"; }
    return "th";
}

export function useScheduleReportData(date: string | null, filterUnassigned = false) {
  const firestore = useFirestore();

  const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
  const { data: projects, isLoading: isProjectsLoading } = useCollection<Project>(projectsCollection);

  const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
  const { data: schedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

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

  const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
  const { data: inspections, isLoading: areInspectionsLoading } = useCollection<Inspection>(inspectionsCollection);

  const scheduleForDate = useMemo(() => {
    if (!schedules || !date) return null;
    return schedules.find(s => s.date === date);
  }, [schedules, date]);

  const scheduledVisitsForDate = useMemo(() => {
    if (!amcs || !date || !allUsers) return [];
    
    let visitsForDate: (AMC['ppmVisits'][0] & {amcId: string, clientName: string, title: string, timeAtSite?: string})[] = [];
    amcs.forEach(amc => {
        const sortedAmcVisits = (amc.ppmVisits || []).sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
        
        sortedAmcVisits.forEach((visit, index) => {
            const isOnDate = visit.scheduledDate === date;
            const isOngoing = visit.status === 'Scheduled';
            const isAfterStartDate = date >= visit.scheduledDate;

            if (isOnDate || (isOngoing && isAfterStartDate)) {
                const assignedUids = scheduleForDate?.assignments?.ppmVisits?.[visit.id];
                const timeAtSite = scheduleForDate?.times?.ppmVisits?.[visit.id];
                
                let membersToShow: WorkLogUser[] = [];
                if (assignedUids) {
                    membersToShow = assignedUids.map(uid => {
                        const user = allUsers.find(u => u.uid === uid);
                        return { uid, displayName: user?.displayName || user?.email || '' };
                    }).filter(m => m.displayName);
                } else {
                    membersToShow = visit.members?.filter(member => {
                        const userProfile = allUsers.find(u => u.uid === member.uid);
                        return userProfile?.role !== 'admin' && userProfile?.role !== 'client';
                    }) || [];
                }
                
                visitsForDate.push({
                    ...visit,
                    members: membersToShow,
                    amcId: amc.id,
                    clientName: amc.clientName,
                    title: `${index + 1}${getOrdinalSuffix(index + 1)} PPM`,
                    timeAtSite: timeAtSite || ''
                });
            }
        });
    });

    if (filterUnassigned) {
        return visitsForDate.filter(v => v.members && v.members.length > 0);
    }
    return visitsForDate;

  }, [amcs, date, allUsers, filterUnassigned, scheduleForDate]);

  const scheduledAppointmentsForDate = useMemo(() => {
    if (!appointments || !date || !allUsers) return [];
    let appointmentsForDate = appointments.filter(appointment => appointment.date === date).map(appointment => {
        const assignedUids = scheduleForDate?.assignments?.meetings?.[appointment.id];
        const timeAtSite = scheduleForDate?.times?.meetings?.[appointment.id];
        
        let members: any[] = [];
        let memberUids: string[] = [];
        if (assignedUids) {
            memberUids = assignedUids;
            members = assignedUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
            }).filter(m => m.displayName);
        } else {
            members = appointment.members.filter(member => {
                const userProfile = allUsers.find(u => u.uid === member.uid);
                return userProfile?.role !== 'admin' && userProfile?.role !== 'client';
            });
            memberUids = members.map(m => m.uid);
        }

        return { ...appointment, members, memberUids, timeAtSite: timeAtSite || '' };
    });
    
    if (filterUnassigned) {
        return appointmentsForDate.filter(appointment => appointment.members.length > 0);
    }
    return appointmentsForDate;
  }, [appointments, date, allUsers, filterUnassigned, scheduleForDate]);

  const scheduledMeetingsForDate = useMemo(() => {
    if (!meetings || !date || !allUsers) return [];
    let meetingsForDate = meetings
      .filter(meeting => {
        const isOngoing = meeting.status === 'unattended' || meeting.status === 'postponed';
        const isAfterStartDate = date >= meeting.date;
        return meeting.date === date || (isOngoing && isAfterStartDate);
      })
      .map(meeting => {
        const assignedUids = scheduleForDate?.assignments?.meetings?.[meeting.id];
        const timeAtSite = scheduleForDate?.times?.meetings?.[meeting.id];
        
        let members: any[] = [];
        let memberUids: string[] = [];
        if (assignedUids) {
            memberUids = assignedUids;
            members = assignedUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
            }).filter(m => m.displayName);
        } else {
            members = meeting.members.filter(member => {
                const userProfile = allUsers.find(u => u.uid === member.uid);
                return userProfile?.role !== 'admin' && userProfile?.role !== 'client';
            });
            memberUids = members.map(m => m.uid);
        }

        return { ...meeting, members, memberUids, timeAtSite: timeAtSite || '' };
      });

    if (filterUnassigned) {
        return meetingsForDate.filter(meeting => meeting.members.length > 0);
    }
    return meetingsForDate;
  }, [meetings, date, allUsers, filterUnassigned, scheduleForDate]);

  const scheduledSiteVisitsForDate = useMemo(() => {
    if (!siteVisits || !date || !allUsers) return [];
    let visitsForDate = siteVisits.filter(visit => visit.date === date).map(visit => {
        const assignedUids = scheduleForDate?.assignments?.siteVisits?.[visit.id];
        const timeAtSite = scheduleForDate?.times?.siteVisits?.[visit.id];
        
        let members: any[] = [];
        let memberUids: string[] = [];
        if (assignedUids) {
            memberUids = assignedUids;
            members = assignedUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
            }).filter(m => m.displayName);
        } else {
            members = visit.members.filter(member => {
                const userProfile = allUsers.find(u => u.uid === member.uid);
                return userProfile?.role !== 'admin' && userProfile?.role !== 'client';
            });
            memberUids = members.map(m => m.uid);
        }

        return { ...visit, members, memberUids, timeAtSite: timeAtSite || '' };
    });

    if (filterUnassigned) {
        return visitsForDate.filter(visit => visit.members.length > 0);
    }
    return visitsForDate;
  }, [siteVisits, date, allUsers, filterUnassigned, scheduleForDate]);

  const scheduledTicketsForDate = useMemo(() => {
    if (!tickets || !date || !allUsers) return [];
    let filteredTickets = tickets.filter(ticket => ticket.scheduledDate === date).map(ticket => {
        const assignedUids = scheduleForDate?.assignments?.tickets?.[ticket.id];
        const timeAtSite = scheduleForDate?.times?.tickets?.[ticket.id];
        
        if (assignedUids) {
            const assignedTo = assignedUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                return { uid, displayName: user?.displayName || user?.email || '' };
            }).filter(m => m.displayName);
            return { ...ticket, assignedTo, assignedToUids: assignedUids, timeAtSite: timeAtSite || '' };
        }
        return { ...ticket, timeAtSite: timeAtSite || '' };
    });
    
    if (filterUnassigned) {
        return filteredTickets.filter(ticket => ticket.assignedToUids && ticket.assignedToUids.length > 0);
    }
    return filteredTickets;
  }, [tickets, date, filterUnassigned, scheduleForDate, allUsers]);
  
  const scheduledTroubleshootingsForDate = useMemo(() => {
    if (!troubleshootings || !date || !allUsers) return [];

    let filteredSessions = troubleshootings
      .filter(troubleshooting => {
        const isOngoing = troubleshooting.status === 'Pending' || troubleshooting.status === 'In Progress';
        const isAfterStartDate = date >= troubleshooting.date;

        return troubleshooting.date === date || (isOngoing && isAfterStartDate);
      })
      .map(troubleshooting => {
        const assignedUids = scheduleForDate?.assignments?.troubleshootings?.[troubleshooting.id];
        const timeAtSite = scheduleForDate?.times?.troubleshootings?.[troubleshooting.id];
        
        let members: any[] = [];
        let memberUids: string[] = [];
        if (assignedUids) {
            memberUids = assignedUids;
            members = assignedUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
            }).filter(m => m.displayName);
        } else {
            members = troubleshooting.members.filter(member => {
                const userProfile = allUsers.find(u => u.uid === member.uid);
                return userProfile?.role !== 'admin' && userProfile?.role !== 'client';
            });
            memberUids = members.map(m => m.uid);
        }

        return { ...troubleshooting, members, memberUids, timeAtSite: timeAtSite || '' };
      });
      
    if (filterUnassigned) {
        return filteredSessions.filter(session => (session.members && session.members.length > 0) || session.assistanceUid);
    }
    return filteredSessions;
  }, [troubleshootings, date, allUsers, filterUnassigned, scheduleForDate]);

  const scheduledGeneralTasksForDate = useMemo(() => {
    if (!generalTasks || !date || !allUsers) return [];
    let filteredTasks = generalTasks.filter(task => {
        const isOnDate = task.dueDate === date;
        const isOngoing = task.status !== 'Done';
        if (!task.createdAt) return isOnDate;
        const taskCreationDate = task.createdAt.split('T')[0];
        const isAfterCreationDate = date >= taskCreationDate;
        return isOnDate || (isOngoing && isAfterCreationDate);
    }).map(task => {
        const assignedUids = scheduleForDate?.assignments?.generalTasks?.[task.id];
        const timeAtSite = scheduleForDate?.times?.generalTasks?.[task.id];
        
        if (assignedUids) {
            const assignedTo = assignedUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                return { uid, displayName: user?.displayName || user?.email || '' };
            }).filter(m => m.displayName);
            return { ...task, assignedTo, assignedToUids: assignedUids, timeAtSite: timeAtSite || '' };
        }
        return { ...task, timeAtSite: timeAtSite || '' };
    });

    if (filterUnassigned) {
        return filteredTasks.filter(task => task.assignedToUids && task.assignedToUids.length > 0);
    }
    return filteredTasks;
  }, [generalTasks, date, filterUnassigned, scheduleForDate, allUsers]);
  
  const scheduledInspectionsForDate = useMemo(() => {
    if (!inspections || !date || !allUsers) return [];
    let inspectionsForDate = inspections.filter(inspection => {
        const isOnDate = inspection.date === date;
        const isOngoing = inspection.status === 'Scheduled' || inspection.status === 'In Progress';
        return isOnDate && isOngoing;
    }).map(inspection => {
        const assignedUids = scheduleForDate?.assignments?.inspections?.[inspection.id];
        const timeAtSite = scheduleForDate?.times?.inspections?.[inspection.id];
        
        if (assignedUids) {
            const inspectors = assignedUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                return { uid, displayName: user?.displayName || user?.email || '' };
            }).filter(m => m.displayName);
            return { ...inspection, inspectors, inspectorUids: assignedUids, timeAtSite: timeAtSite || '' };
        }
        return { ...inspection, timeAtSite: timeAtSite || '' };
    });

    if (filterUnassigned) {
        return inspectionsForDate.filter(i => i.inspectorUids && i.inspectorUids.length > 0);
    }
    return inspectionsForDate;
  }, [inspections, date, allUsers, filterUnassigned, scheduleForDate]);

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
      const assignedUids = scheduleForDate?.assignments?.projects?.[projectId];
      const timeAtSite = scheduleForDate?.times?.projects?.[projectId];
      
      let membersToShow: ProjectMember[] = [];
      
      if (assignedUids) {
          membersToShow = assignedUids.map(uid => {
              const user = allUsers.find(u => u.uid === uid);
              if (!user) return null;
              return {
                  uid: user.uid,
                  email: user.email,
                  displayName: user.displayName || user.email,
                  role: 'viewer' as const
              } as ProjectMember;
          }).filter((m): m is ProjectMember => m !== null);
      } else {
          membersToShow = (project.members || []).filter((member: ProjectMember) => {
            const userProfile = allUsers.find(u => u.uid === member.uid);
            return userProfile?.role !== 'admin' && userProfile?.role !== 'client';
          });
      }

      const shouldInclude = filterUnassigned ? membersToShow.length > 0 : true;

      if (shouldInclude) {
        if (!acc[projectId]) {
          acc[projectId] = {
            projectName: project.name,
            clientName: project.clientName,
            projectMembers: [],
            tasks: [],
            timeAtSite: timeAtSite || '',
          };
        }
        acc[projectId].projectMembers = membersToShow;
      }
      return acc;
    }, {} as Record<string, { projectName: string; clientName: string; projectMembers: ProjectMember[]; tasks: any[]; timeAtSite?: string }>);
  }, [activeProjects, allUsers, filterUnassigned, scheduleForDate]);

  const scheduledTasksByClient = useMemo(() => {
    const clients: Record<string, { projectMembers: ProjectMember[], tasks: any[], timeAtSite: string }> = {};
    
    Object.values(scheduledTasksByProject).forEach(projectData => {
        if (!clients[projectData.clientName]) {
            clients[projectData.clientName] = { projectMembers: [], tasks: [], timeAtSite: projectData.timeAtSite || '' };
        }
        projectData.projectMembers.forEach(m => {
            if (!clients[projectData.clientName].projectMembers.find(pm => pm.uid === m.uid)) {
                clients[projectData.clientName].projectMembers.push(m);
            }
        });
    });
    return clients;
  }, [scheduledTasksByProject]);

    const activitiesByMember = useMemo(() => {
        if (!date || !allUsers) return [];
        const members: Record<string, { userId: string; userName: string; photoURL: string | null; activities: any[] }> = {};

        const addUserActivity = (userId: string, userName: string | null, activity: any) => {
            if (!userName) return;
            const userProfile = allUsers.find(u => u.uid === userId);
            if (userProfile?.role === 'client') return;

            if (!members[userId]) {
                members[userId] = { userId, userName, photoURL: userProfile?.photoURL || null, activities: [] };
            }
            members[userId].activities.push(activity);
        };

        scheduledVisitsForDate.forEach(visit => {
            visit.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, {
                    type: 'PPM Visit',
                    title: `${visit.clientName}: ${visit.title}${visit.timeAtSite ? ` (${visit.timeAtSite})` : ''}`,
                });
            });
        });

        scheduledAppointmentsForDate.forEach(appt => {
            appt.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, {
                    type: 'Appointment',
                    title: `${appt.clientName || 'Internal'}: ${appt.title}${appt.timeAtSite ? ` (${appt.timeAtSite})` : ''}`,
                });
            });
        });

        scheduledMeetingsForDate.forEach(meeting => {
            meeting.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, {
                    type: 'Meeting',
                    title: `${meeting.clientName || 'Internal'}: ${meeting.title}${meeting.timeAtSite ? ` (${meeting.timeAtSite})` : ''}`,
                });
            });
        });
        
        scheduledSiteVisitsForDate.forEach(visit => {
            visit.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, {
                    type: 'Site Visit',
                    title: `${visit.clientName || 'Internal'}: ${visit.title}${visit.timeAtSite ? ` (${visit.timeAtSite})` : ''}`,
                });
            });
        });

        scheduledTicketsForDate.forEach(ticket => {
            if (ticket.assignedTo && ticket.assignedTo.length > 0) {
                ticket.assignedTo.forEach(assignee => {
                    addUserActivity(assignee.uid, assignee.displayName, {
                        type: 'Ticket',
                        title: `${ticket.clientName}: ${ticket.title}${ticket.timeAtSite ? ` (${ticket.timeAtSite})` : ''}`,
                    });
                });
            }
        });

        scheduledTroubleshootingsForDate.forEach(session => {
            session.members?.forEach(member => {
                 addUserActivity(member.uid, member.displayName, {
                    type: 'Troubleshooting',
                    title: `${session.clientName || 'Internal'}: ${session.title}${session.timeAtSite ? ` (${session.timeAtSite})` : ''}`,
                });
            });
            if(session.assistanceUid && session.assistanceName) {
                 addUserActivity(session.assistanceUid, session.assistanceName, {
                    type: 'Troubleshooting',
                    title: `Assistance for ${session.title}${session.timeAtSite ? ` (${session.timeAtSite})` : ''}`,
                });
            }
        });

        scheduledGeneralTasksForDate.forEach(task => {
            if (task.assignedTo && task.assignedTo.length > 0) {
                task.assignedTo.forEach(assignee => {
                    addUserActivity(assignee.uid, assignee.displayName, {
                        type: 'General Task',
                        title: `${task.title}${task.timeAtSite ? ` (${task.timeAtSite})` : ''}`,
                    });
                });
            }
        });

        scheduledInspectionsForDate.forEach(inspection => {
            if (inspection.inspectors && inspection.inspectors.length > 0) {
                inspection.inspectors.forEach(inspector => {
                    addUserActivity(inspector.uid, inspector.displayName, {
                        type: 'Inspection',
                        title: `${inspection.siteName}: ${inspection.title}${inspection.timeAtSite ? ` (${inspection.timeAtSite})` : ''}`,
                    });
                });
            }
        });

        Object.values(scheduledTasksByProject).forEach(data => {
            data.projectMembers.forEach(member => {
                addUserActivity(member.uid, member.displayName || '', {
                    type: 'Project',
                    title: `Work on ${data.projectName}${data.timeAtSite ? ` (${data.timeAtSite})` : ''}`,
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

  const isLoading = isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isHandoversLoading || isUsersLoading || isTroubleshootingsLoading || isCompanyProfileLoading || isMeetingsLoading || areGeneralTasksLoading || areInspectionsLoading || isSchedulesLoading;

  return {
    isLoading,
    allUsers,
    companyProfile,
    activeProjects,
    scheduledVisitsForDate,
    scheduledAppointmentsForDate,
    scheduledMeetingsForDate,
    scheduledSiteVisitsForDate,
    scheduledTicketsForDate,
    scheduledTasksByProject,
    scheduledTasksByClient,
    amcs,
    appointments,
    meetings,
    siteVisits,
    troubleshootings,
    tickets,
    generalTasks,
    inspections,
    scheduledTroubleshootingsForDate,
    scheduledGeneralTasksForDate,
    scheduledInspectionsForDate,
    activitiesByMember,
    scheduleForDate,
  };
}
