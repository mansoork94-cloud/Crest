'use client';

import { useMemo } from 'react';
import { useDoc, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { AMC, Appointment, SiteVisit, Ticket, ProjectMember, ProjectHandover, PPMVisitMember, Project, UserProfile, Troubleshooting, CompanyProfile, Meeting, GeneralTask, Inspection, Schedule } from '@/lib/types';

function getOrdinalSuffix(i: number) {
    const j = i % 10, k = i % 100;
    if (j === 1 && k !== 11) { return "st"; }
    if (j === 2 && k !== 12) { return "nd"; }
    if (j === 3 && k !== 13) { return "rd"; }
    return "th";
}

const isStaff = (user?: UserProfile) => {
    if (!user) return false;
    // Strictly filter to internal operational roles: Manager, Staff
    // Also exclude users who have Resigned or been Terminated
    const isInactive = user.jobType === 'Resigned' || user.jobType === 'Terminated';
    return ['manager', 'staff'].includes(user.role) && !isInactive;
}

export function useScheduleReportData(date: string | null, filterUnassigned = false) {
  const firestore = useFirestore();

  const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
  const { data: projects, isLoading: isProjectsLoading } = useCollection<Project>(projectsCollection);

  const schedulesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'schedules') : null), [firestore]);
  const { data: existingSchedules, isLoading: isSchedulesLoading } = useCollection<Schedule>(schedulesCollection);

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
    if (!existingSchedules || !date) return null;
    return existingSchedules.find(s => s.date === date);
  }, [existingSchedules, date]);

  const offDayUids = useMemo(() => scheduleForDate?.offDayUids || [], [scheduleForDate]);

  const scheduledVisitsForDate = useMemo(() => {
    if (!amcs || !date || !allUsers) return [];
    
    let visitsForDate: (AMC['ppmVisits'][0] & {amcId: string, clientName: string, title: string, timeAtSite?: string, note?: string})[] = [];
    amcs.forEach(amc => {
        const sortedAmcVisits = (amc.ppmVisits || []).sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
        
        sortedAmcVisits.forEach((visit, index) => {
            const isOnDate = visit.scheduledDate === date;
            const isOngoing = visit.status === 'Scheduled';
            const isAfterStartDate = date >= visit.scheduledDate;

            if (isOnDate || (isOngoing && isAfterStartDate)) {
                const assignedUids = scheduleForDate?.assignments?.ppmVisits?.[visit.id];
                const timeAtSite = scheduleForDate?.times?.ppmVisits?.[visit.id];
                const note = scheduleForDate?.notes?.ppmVisits?.[visit.id];
                
                let membersToShow: PPMVisitMember[] = [];
                if (assignedUids) {
                    membersToShow = assignedUids
                        .filter(uid => !offDayUids.includes(uid)) // Filter off-day users
                        .map(uid => {
                            const user = allUsers.find(u => u.uid === uid);
                            if (!isStaff(user)) return null;
                            return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' as const };
                        }).filter((m): m is PPMVisitMember => !!m && !!m.displayName);
                } else {
                    membersToShow = (visit.members || [])
                        .filter(member => !offDayUids.includes(member.uid)) // Filter off-day users
                        .filter(member => {
                            const userProfile = allUsers.find(u => u.uid === member.uid);
                            // Exclude managers from default
                            return isStaff(userProfile) && userProfile?.role !== 'manager';
                        });
                }
                
                visitsForDate.push({
                    ...visit,
                    members: membersToShow,
                    amcId: amc.id,
                    clientName: amc.clientName,
                    title: `${index + 1}${getOrdinalSuffix(index + 1)} PPM`,
                    timeAtSite: timeAtSite || '',
                    note: note || '',
                });
            }
        });
    });

    if (filterUnassigned) {
        return visitsForDate.filter(v => v.members && v.members.length > 0);
    }
    return visitsForDate;

  }, [amcs, date, allUsers, filterUnassigned, scheduleForDate, offDayUids]);

  const scheduledAppointmentsForDate = useMemo(() => {
    if (!appointments || !date || !allUsers) return [];
    let appointmentsForDate = appointments.filter(appointment => appointment.date === date).map(appointment => {
        const assignedUids = scheduleForDate?.assignments?.meetings?.[appointment.id];
        const timeAtSite = scheduleForDate?.times?.meetings?.[appointment.id];
        const note = scheduleForDate?.notes?.meetings?.[appointment.id];
        
        let members: any[] = [];
        let memberUids: string[] = [];
        if (assignedUids) {
            memberUids = assignedUids.filter(uid => !offDayUids.includes(uid)); // Filter off-day users
            members = memberUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                if (!isStaff(user)) return null;
                return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
            }).filter(m => m && m.displayName);
        } else {
            members = (appointment.members || [])
                .filter(member => member.role !== 'owner') // Exclude owners by default
                .filter(member => !offDayUids.includes(member.uid)) // Filter off-day users
                .filter(member => {
                    const userProfile = allUsers.find(u => u.uid === member.uid);
                    // Exclude managers from default
                    return isStaff(userProfile) && userProfile?.role !== 'manager';
                });
            memberUids = members.map(m => m.uid);
        }

        return { ...appointment, members, memberUids, timeAtSite: timeAtSite || '', note: note || '' };
    });
    
    if (filterUnassigned) {
        return appointmentsForDate.filter(appointment => appointment.members.length > 0);
    }
    return appointmentsForDate;
  }, [appointments, date, allUsers, filterUnassigned, scheduleForDate, offDayUids]);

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
        const note = scheduleForDate?.notes?.meetings?.[meeting.id];
        
        let members: any[] = [];
        let memberUids: string[] = [];
        if (assignedUids) {
            memberUids = assignedUids.filter(uid => !offDayUids.includes(uid)); // Filter off-day users
            members = memberUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                if (!isStaff(user)) return null;
                return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
            }).filter(m => m && m.displayName);
        } else {
            members = (meeting.members || [])
                .filter(member => member.role !== 'owner') // Exclude owners by default
                .filter(member => !offDayUids.includes(member.uid)) // Filter off-day users
                .filter(member => {
                    const userProfile = allUsers.find(u => u.uid === member.uid);
                    // Exclude managers from default
                    return isStaff(userProfile) && userProfile?.role !== 'manager';
                });
            memberUids = members.map(m => m.uid);
        }

        return { ...meeting, members, memberUids, timeAtSite: timeAtSite || '', note: note || '' };
      });

    if (filterUnassigned) {
        return meetingsForDate.filter(meeting => meeting.members.length > 0);
    }
    return meetingsForDate;
  }, [meetings, date, allUsers, filterUnassigned, scheduleForDate, offDayUids]);

  const scheduledSiteVisitsForDate = useMemo(() => {
    if (!siteVisits || !date || !allUsers) return [];
    let visitsForDate = siteVisits
        .filter(visit => {
            const isOngoing = visit.status === 'planned';
            const isAfterStartDate = date >= visit.date;
            return visit.date === date || (isOngoing && isAfterStartDate);
        })
        .map(visit => {
            const assignedUids = scheduleForDate?.assignments?.siteVisits?.[visit.id];
            const timeAtSite = scheduleForDate?.times?.siteVisits?.[visit.id];
            const note = scheduleForDate?.notes?.siteVisits?.[visit.id];
            
            let members: any[] = [];
            let memberUids: string[] = [];
            if (assignedUids) {
                memberUids = assignedUids.filter(uid => !offDayUids.includes(uid)); // Filter off-day users
                members = memberUids.map(uid => {
                    const user = allUsers.find(u => u.uid === uid);
                    if (!isStaff(user)) return null;
                    return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
                }).filter(m => m && m.displayName);
            } else {
                members = (visit.members || [])
                    .filter(member => member.role !== 'owner') // Exclude owners by default
                    .filter(member => !offDayUids.includes(member.uid)) // Filter off-day users
                    .filter(member => {
                        const userProfile = allUsers.find(u => u.uid === member.uid);
                        // Exclude managers from default
                        return isStaff(userProfile) && userProfile?.role !== 'manager';
                    });
                memberUids = members.map(m => m.uid);
            }

            return { ...visit, members, memberUids, timeAtSite: timeAtSite || '', note: note || '' };
        });

    if (filterUnassigned) {
        return visitsForDate.filter(visit => visit.members.length > 0);
    }
    return visitsForDate;
  }, [siteVisits, date, allUsers, filterUnassigned, scheduleForDate, offDayUids]);

  const scheduledTicketsForDate = useMemo(() => {
    if (!tickets || !date || !allUsers) return [];
    let filteredTickets = tickets.filter(ticket => ticket.scheduledDate === date).map(ticket => {
        const assignedUids = scheduleForDate?.assignments?.tickets?.[ticket.id];
        const timeAtSite = scheduleForDate?.times?.tickets?.[ticket.id];
        const note = scheduleForDate?.notes?.tickets?.[ticket.id];
        
        // Exclude managers from default if no manual assignment exists
        const defaultUids = (ticket.assignedToUids || []).filter(uid => {
            const user = allUsers.find(u => u.uid === uid);
            return isStaff(user) && user?.role !== 'manager';
        });

        const effectiveIds = (assignedUids || defaultUids).filter(uid => !offDayUids.includes(uid));

        const assignedTo = effectiveIds.map(uid => {
            const user = allUsers.find(u => u.uid === uid);
            if (!isStaff(user)) return null;
            return { uid, displayName: user?.displayName || user?.email || '' };
        }).filter((m): m is {uid: string, displayName: string} => !!m && !!m.displayName);

        return { ...ticket, assignedTo, assignedToUids: assignedTo.map(m => m.uid), timeAtSite: timeAtSite || '', note: note || '' };
    });
    
    if (filterUnassigned) {
        return filteredTickets.filter(ticket => ticket.assignedToUids && ticket.assignedToUids.length > 0);
    }
    return filteredTickets;
  }, [tickets, date, filterUnassigned, scheduleForDate, allUsers, offDayUids]);
  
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
        const note = scheduleForDate?.notes?.troubleshootings?.[troubleshooting.id];
        
        let members: any[] = [];
        let memberUids: string[] = [];
        if (assignedUids) {
            memberUids = assignedUids.filter(uid => !offDayUids.includes(uid));
            members = memberUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                if (!isStaff(user)) return null;
                return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
            }).filter(m => m && m.displayName);
        } else {
            members = (troubleshooting.members || [])
                .filter(member => member.role !== 'owner') // Exclude owners by default
                .filter(member => !offDayUids.includes(member.uid))
                .filter(member => {
                    const userProfile = allUsers.find(u => u.uid === member.uid);
                    // Exclude managers from default
                    return isStaff(userProfile) && userProfile?.role !== 'manager';
                });
            memberUids = members.map(m => m.uid);
        }

        const effectiveAssistanceUids = (troubleshooting.assistanceUids || []).filter(uid => {
            const user = allUsers.find(u => u.uid === uid);
            return !offDayUids.includes(uid) && isStaff(user);
        });

        return { ...troubleshooting, members, memberUids, assistanceUids: effectiveAssistanceUids, timeAtSite: timeAtSite || '', note: note || '' };
      });
      
    if (filterUnassigned) {
        return filteredSessions.filter(session => (session.members && session.members.length > 0) || (session.assistanceUids && session.assistanceUids.length > 0));
    }
    return filteredSessions;
  }, [troubleshootings, date, allUsers, filterUnassigned, scheduleForDate, offDayUids]);

  const scheduledGeneralTasksForDate = useMemo(() => {
    if (!generalTasks || !date || !allUsers) return [];
    let filteredTasks = generalTasks.filter(task => {
        const isOnDate = task.taskDate === date || task.dueDate === date;
        const isOngoing = task.status !== 'Done';
        if (!task.createdAt) return isOnDate;
        const taskCreationDate = task.createdAt.split('T')[0];
        const isAfterCreationDate = date >= (task.taskDate || taskCreationDate);
        return isOnDate || (isOngoing && isAfterCreationDate);
    }).map(task => {
        const assignedUids = scheduleForDate?.assignments?.generalTasks?.[task.id];
        const timeAtSite = scheduleForDate?.times?.generalTasks?.[task.id];
        const note = scheduleForDate?.notes?.generalTasks?.[task.id];
        
        const defaultUids = (task.members || [])
            .filter(m => m.role !== 'owner')
            .filter(m => {
                const user = allUsers.find(u => u.uid === m.uid);
                // Exclude managers from default
                return user?.role !== 'manager';
            })
            .map(m => m.uid);

        const effectiveIds = (assignedUids || defaultUids).filter(uid => !offDayUids.includes(uid));

        const assignedTo = effectiveIds.map(uid => {
            const user = allUsers.find(u => u.uid === uid);
            if (!isStaff(user)) return null;
            return { uid, displayName: user?.displayName || user?.email || '' };
        }).filter((m): m is {uid: string, displayName: string} => !!m && !!m.displayName);

        return { ...task, assignedTo, assignedToUids: assignedTo.map(m => m.uid), timeAtSite: timeAtSite || '', note: note || '' };
    });

    if (filterUnassigned) {
        return filteredTasks.filter(task => task.assignedToUids && task.assignedToUids.length > 0);
    }
    return filteredTasks;
  }, [generalTasks, date, filterUnassigned, scheduleForDate, allUsers, offDayUids]);
  
  const scheduledInspectionsForDate = useMemo(() => {
    if (!inspections || !date || !allUsers) return [];
    let inspectionsForDate = inspections
        .filter(inspection => {
            const isOnDate = inspection.date === date;
            const isOngoing = inspection.status === 'Scheduled' || inspection.status === 'In Progress';
            const isAfterStartDate = date >= inspection.date;
            return (isOnDate && isOngoing) || (isOngoing && isAfterStartDate);
        })
        .map(inspection => {
            const assignedUids = scheduleForDate?.assignments?.inspections?.[inspection.id];
            const timeAtSite = scheduleForDate?.times?.inspections?.[inspection.id];
            const note = scheduleForDate?.notes?.inspections?.[inspection.id];
            
            const defaultUids = (inspection.inspectors || [])
                .filter(m => m.role !== 'owner')
                .filter(m => {
                    const user = allUsers.find(u => u.uid === m.uid);
                    // Exclude managers from default
                    return user?.role !== 'manager';
                })
                .map(m => m.uid);

            const effectiveIds = (assignedUids || defaultUids).filter(uid => !offDayUids.includes(uid));

            const inspectors = effectiveIds.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                if (!isStaff(user)) return null;
                return { uid, displayName: user?.displayName || user?.email || '' };
            }).filter((m): m is {uid: string, displayName: string} => !!m && !!m.displayName);

            return { ...inspection, inspectors, inspectorUids: inspectors.map(m => m.uid), timeAtSite: timeAtSite || '', note: note || '' };
        });

    if (filterUnassigned) {
        return inspectionsForDate.filter(i => i.inspectorUids && i.inspectorUids.length > 0);
    }
    return inspectionsForDate;
  }, [inspections, date, allUsers, filterUnassigned, scheduleForDate, offDayUids]);

  const activeProjects = useMemo(() => {
    if (!projects) return [];
    return projects.filter(project => {
        const allTasks = (project.workScopes || []).flatMap(ws => ws.tasks || []);
        
        // If project has an explicit assignment for THIS date in the schedule document,
        // we MUST include it (primarily for the report view/historical data)
        const hasAssignmentOnThisDate = !!scheduleForDate?.assignments?.projects?.[project.id];
        if (hasAssignmentOnThisDate) return true;

        // Otherwise, check if it's 100% complete based on tasks
        if (allTasks.length === 0) return true;

        const totalProjectQuantity = allTasks.reduce((acc, task) => acc + (task.quantity || 0), 0);
        let isAccomplishedByProgress = false;
        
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
        
        // If it's complete, don't list it in the schedule (unless it was already assigned)
        return !isAccomplishedByProgress;
    });
  }, [projects, scheduleForDate]);
  
  const scheduledTasksByProject = useMemo(() => {
    if (!activeProjects || !allUsers) return {};
    return activeProjects.reduce((acc, project) => {
      const projectId = project.id;
      const assignedUids = scheduleForDate?.assignments?.projects?.[projectId];
      const timeAtSite = scheduleForDate?.times?.projects?.[projectId];
      const note = scheduleForDate?.notes?.projects?.[projectId];
      
      let membersToShow: ProjectMember[] = [];
      
      const defaultUids = (project.members || [])
        .filter(m => m.role !== 'owner')
        .filter(m => {
            const user = allUsers.find(u => u.uid === m.uid);
            // Exclude managers from default
            return user?.role !== 'manager';
        })
        .map(m => m.uid);

      const effectiveIds = (assignedUids || defaultUids).filter(uid => !offDayUids.includes(uid));

      membersToShow = effectiveIds.map(uid => {
          const user = allUsers.find(u => u.uid === uid);
          if (!isStaff(user)) return null;

          return {
              uid: user.uid,
              email: user.email,
              displayName: user.displayName || user.email,
              role: 'viewer' as const
          } as ProjectMember;
      }).filter((m): m is ProjectMember => m !== null);

      const shouldInclude = filterUnassigned ? membersToShow.length > 0 : true;

      if (shouldInclude) {
        if (!acc[projectId]) {
          acc[projectId] = {
            projectName: project.name,
            clientName: project.clientName,
            projectMembers: [],
            tasks: [],
            timeAtSite: timeAtSite || '',
            note: note || '',
          };
        }
        acc[projectId].projectMembers = membersToShow;
      }
      return acc;
    }, {} as Record<string, { projectName: string; clientName: string; projectMembers: ProjectMember[]; tasks: any[]; timeAtSite?: string, note?: string }>);
  }, [activeProjects, allUsers, filterUnassigned, scheduleForDate, offDayUids]);

  const scheduledTasksByClient = useMemo(() => {
    const clients: Record<string, { projectMembers: ProjectMember[], tasks: any[], timeAtSite: string, note: string }> = {};
    
    Object.values(scheduledTasksByProject).forEach(projectData => {
        if (!clients[projectData.clientName]) {
            clients[projectData.clientName] = { projectMembers: [], tasks: [], timeAtSite: projectData.timeAtSite || '', note: projectData.note || '' };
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
        const members: Record<string, { 
            userId: string; 
            userName: string; 
            photoURL: string | null; 
            groupedActivities: Record<string, { title: string, timeAtSite?: string, note?: string }[]> 
        }> = {};

        const addUserActivity = (userId: string, userName: string | null, type: string, title: string, timeAtSite?: string, note?: string) => {
            if (!userName) return;
            const userProfile = allUsers.find(u => u.uid === userId);
            if (!isStaff(userProfile)) return;

            if (!members[userId]) {
                members[userId] = { userId, userName, photoURL: userProfile?.photoURL || null, groupedActivities: {} };
            }
            if (!members[userId].groupedActivities[type]) {
                members[userId].groupedActivities[type] = [];
            }
            
            if (!members[userId].groupedActivities[type].some(a => a.title === title && a.timeAtSite === timeAtSite && a.note === note)) {
                members[userId].groupedActivities[type].push({ title, timeAtSite, note });
            }
        };

        scheduledVisitsForDate.forEach(visit => {
            visit.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, 'PPM Visit', `${visit.clientName}: ${visit.title}`, visit.timeAtSite, visit.note);
            });
        });

        scheduledAppointmentsForDate.forEach(appt => {
            appt.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, 'Appointment', `${appt.clientName || 'Internal'}: ${appt.title}`, appt.timeAtSite, appt.note);
            });
        });

        scheduledMeetingsForDate.forEach(meeting => {
            meeting.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, 'Meeting', `${meeting.clientName || 'Internal'}: ${meeting.title}`, meeting.timeAtSite, meeting.note);
            });
        });
        
        scheduledSiteVisitsForDate.forEach(visit => {
            visit.members?.forEach(member => {
                addUserActivity(member.uid, member.displayName, 'Site Visit', `${visit.clientName || 'Internal'}: ${visit.title}`, visit.timeAtSite, visit.note);
            });
        });

        scheduledTicketsForDate.forEach(ticket => {
            if (ticket.assignedTo && ticket.assignedTo.length > 0) {
                ticket.assignedTo.forEach(assignee => {
                    addUserActivity(assignee.uid, assignee.displayName, 'Ticket', `${ticket.clientName}: ${ticket.title}`, ticket.timeAtSite, ticket.note);
                });
            }
        });

        scheduledTroubleshootingsForDate.forEach(session => {
            session.members?.forEach(member => {
                 addUserActivity(member.uid, member.displayName, 'Troubleshooting', `${session.clientName || 'Internal'}: ${session.title}`, session.timeAtSite, session.note);
            });
            session.assistanceUids?.forEach(uid => {
                const user = allUsers.find(u => u.uid === uid);
                if (user) {
                    addUserActivity(uid, user.displayName || user.email, 'Troubleshooting', `Assistance for ${session.title}`, session.timeAtSite, session.note);
                }
            });
        });

        scheduledGeneralTasksForDate.forEach(task => {
            if (task.assignedTo && task.assignedTo.length > 0) {
                task.assignedTo.forEach(assignee => {
                    addUserActivity(assignee.uid, assignee.displayName, 'General Task', task.title, task.timeAtSite, task.note);
                });
            }
        });

        scheduledInspectionsForDate.forEach(inspection => {
            if (inspection.inspectors && inspection.inspectors.length > 0) {
                inspection.inspectors.forEach(inspector => {
                    addUserActivity(inspector.uid, inspector.displayName, 'Inspection', `${inspection.siteName}: ${inspection.title}`, inspection.timeAtSite, inspection.note);
                });
            }
        });

        Object.values(scheduledTasksByProject).forEach(data => {
            data.projectMembers.forEach(member => {
                addUserActivity(member.uid, member.displayName || '', 'Project Work', data.projectName, data.timeAtSite, data.note);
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
