'use client';

import { useMemo } from 'react';
import { useDoc, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, Project, AMC, Appointment, Meeting, SiteVisit, Ticket, Troubleshooting, GeneralTask, Inspection, Schedule, ProjectMember, PPMVisitMember, ProjectHandover, CompanyProfile, LeaveRequest } from '@/lib/types';

function getOrdinalSuffix(i: number) {
    const j = i % 10, k = i % 100;
    if (j === 1 && k !== 11) { return "st"; }
    if (j === 2 && k !== 12) { return "nd"; }
    if (j === 3 && k !== 13) { return "rd"; }
    return "th";
}

const ALL_STAFF_ROLES = new Set([
    'project staff',
    'admin',
    'administrator',
    'manager',
    'supervisor',
    'office-staff',
    'office staff',
    'sales',
]);

/**
 * Utility to identify if a user should be part of the daily technical deployment plan.
 */
const isEligibleStaff = (user: UserProfile | undefined, includeAllRoles: boolean) => {
    if (!user) return false;
    const jobType = String(user.jobType || '').toLowerCase();
    const dutyStatus = String(user.dutyStatus || '').toLowerCase();
    const isInactive = jobType === 'resigned' || jobType === 'terminated' || dutyStatus === 'on-vacation';
    const isStatusActive = String(user.status || '').toLowerCase() === 'active';
    if (!isStatusActive || isInactive) return false;

    const role = String(user.role || '').trim().toLowerCase();
    if (includeAllRoles) {
        return ALL_STAFF_ROLES.has(role);
    }
    return role === 'project staff';
}

export function useScheduleReportData(date: string | null, includeAllRoles = false, filterUnassigned = false) {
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

  const leaveRequestsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'leave-requests') : null), [firestore]);
  const { data: leaveRequests, isLoading: isLeaveRequestsLoading } = useCollection<LeaveRequest>(leaveRequestsCollection);

  const scheduleForDate = useMemo(() => {
    if (!existingSchedules || !date) return null;
    return existingSchedules.find(s => s.date === date);
  }, [existingSchedules, date]);

  const approvedLeaveRequestsForDate = useMemo(() => {
    if (!leaveRequests || !date) return [];
    const targetDate = String(date).slice(0, 10);
    return leaveRequests.filter((req) => {
      if (String(req.status || '').toLowerCase() !== 'approved') return false;
      const reqType = String(req.requestType || 'Leave').trim().toLowerCase();
      if (!reqType.includes('leave') && !reqType.includes('lieu') && !reqType.includes('off')) return false;
      const start = String(req.startDate || '').slice(0, 10);
      const end = String(req.endDate || req.startDate || '').slice(0, 10);
      if (!start) return false;
      return targetDate >= start && targetDate <= (end || start);
    });
  }, [leaveRequests, date]);

  const approvedLeaveUids = useMemo(() => {
    return Array.from(new Set(approvedLeaveRequestsForDate.map((r) => r.userId).filter(Boolean)));
  }, [approvedLeaveRequestsForDate]);

  const offDayUids = useMemo(() => {
    return Array.from(new Set([...(scheduleForDate?.offDayUids || []), ...approvedLeaveUids]));
  }, [scheduleForDate, approvedLeaveUids]);

  const scheduledVisitsForDate = useMemo(() => {
    if (!amcs || !date || !allUsers) return [];
    
    let visitsForDate: (PPMVisit & {amcId: string, clientName: string, title: string, timeAtSite?: string, note?: string})[] = [];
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
                        .filter(uid => !offDayUids.includes(uid)) 
                        .map(uid => {
                            const user = allUsers.find(u => u.uid === uid);
                            if (!isEligibleStaff(user, includeAllRoles)) return null;
                            return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' as PPMVisitRole };
                        }).filter((m): m is PPMVisitMember => !!m && !!m.displayName);
                } else {
                    membersToShow = (visit.members || [])
                        .filter(member => !offDayUids.includes(member.uid))
                        .filter(member => {
                            const userProfile = allUsers.find(u => u.uid === member.uid);
                            return isEligibleStaff(userProfile, includeAllRoles);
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

  }, [amcs, date, allUsers, filterUnassigned, scheduleForDate, offDayUids, includeAllRoles]);

  const scheduledAppointmentsForDate = useMemo(() => {
    if (!appointments || !date || !allUsers) return [];
    let appointmentsForDate = appointments.filter(appointment => appointment.date === date).map(appointment => {
        const assignedUids = scheduleForDate?.assignments?.meetings?.[appointment.id];
        const timeAtSite = scheduleForDate?.times?.meetings?.[appointment.id];
        const note = scheduleForDate?.notes?.meetings?.[appointment.id];
        
        let members: any[] = [];
        let memberUids: string[] = [];
        if (assignedUids) {
            memberUids = assignedUids.filter(uid => !offDayUids.includes(uid));
            members = memberUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                if (!isEligibleStaff(user, includeAllRoles)) return null;
                return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
            }).filter(m => m && m.displayName);
        } else {
            members = (appointment.members || [])
                .filter(member => member.role !== 'owner') 
                .filter(member => !offDayUids.includes(member.uid))
                .filter(member => {
                    const userProfile = allUsers.find(u => u.uid === member.uid);
                    return isEligibleStaff(userProfile, includeAllRoles);
                });
            memberUids = members.map(m => m.uid);
        }

        return { ...appointment, members, memberUids, timeAtSite: timeAtSite || '', note: note || '' };
    });
    
    if (filterUnassigned) {
        return appointmentsForDate.filter(appointment => appointment.members.length > 0);
    }
    return appointmentsForDate;
  }, [appointments, date, allUsers, filterUnassigned, scheduleForDate, offDayUids, includeAllRoles]);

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
            memberUids = assignedUids.filter(uid => !offDayUids.includes(uid));
            members = memberUids.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                if (!isEligibleStaff(user, includeAllRoles)) return null;
                return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
            }).filter(m => m && m.displayName);
        } else {
            members = (meeting.members || [])
                .filter(member => member.role !== 'owner')
                .filter(member => !offDayUids.includes(member.uid))
                .filter(member => {
                    const userProfile = allUsers.find(u => u.uid === member.uid);
                    return isEligibleStaff(userProfile, includeAllRoles);
                });
            memberUids = members.map(m => m.uid);
        }

        return { ...meeting, members, memberUids, timeAtSite: timeAtSite || '', note: note || '' };
      });

    if (filterUnassigned) {
        return meetingsForDate.filter(meeting => meeting.members.length > 0);
    }
    return meetingsForDate;
  }, [meetings, date, allUsers, filterUnassigned, scheduleForDate, offDayUids, includeAllRoles]);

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
                memberUids = assignedUids.filter(uid => !offDayUids.includes(uid));
                members = memberUids.map(uid => {
                    const user = allUsers.find(u => u.uid === uid);
                    if (!isEligibleStaff(user, includeAllRoles)) return null;
                    return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
                }).filter(m => m && m.displayName);
            } else {
                members = (visit.members || [])
                    .filter(member => member.role !== 'owner')
                    .filter(member => !offDayUids.includes(member.uid))
                    .filter(member => {
                        const userProfile = allUsers.find(u => u.uid === member.uid);
                        return isEligibleStaff(userProfile, includeAllRoles);
                    });
                memberUids = members.map(m => m.uid);
            }

            return { ...visit, members, memberUids, timeAtSite: timeAtSite || '', note: note || '' };
        });

    if (filterUnassigned) {
        return visitsForDate.filter(visit => visit.members.length > 0);
    }
    return visitsForDate;
  }, [siteVisits, date, allUsers, filterUnassigned, scheduleForDate, offDayUids, includeAllRoles]);

  const scheduledTicketsForDate = useMemo(() => {
    if (!tickets || !date || !allUsers) return [];
    let filteredTickets = tickets.filter(ticket => ticket.scheduledDate === date).map(ticket => {
        const assignedUids = scheduleForDate?.assignments?.tickets?.[ticket.id];
        const timeAtSite = scheduleForDate?.times?.tickets?.[ticket.id];
        const note = scheduleForDate?.notes?.tickets?.[ticket.id];
        
        const defaultUids = (ticket.assignedToUids || []).filter(uid => {
            const user = allUsers.find(u => u.uid === uid);
            return isEligibleStaff(user, includeAllRoles);
        });

        const effectiveIds = (assignedUids || defaultUids).filter(uid => !offDayUids.includes(uid));

        const assignedTo = effectiveIds.map(uid => {
            const user = allUsers.find(u => u.uid === uid);
            if (!isEligibleStaff(user, includeAllRoles)) return null;
            return { uid, displayName: user?.displayName || user?.email || '' };
        }).filter((m): m is {uid: string, displayName: string} => !!m && !!m.displayName);

        return { ...ticket, assignedTo, assignedToUids: assignedTo.map(m => m.uid), timeAtSite: timeAtSite || '', note: note || '' };
    });
    
    if (filterUnassigned) {
        return filteredTickets.filter(ticket => ticket.assignedToUids && ticket.assignedToUids.length > 0);
    }
    return filteredTickets;
  }, [tickets, date, filterUnassigned, scheduleForDate, allUsers, offDayUids, includeAllRoles]);
  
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
                if (!isEligibleStaff(user, includeAllRoles)) return null;
                return { uid, displayName: user?.displayName || user?.email || '', role: 'viewer' };
            }).filter(m => m && m.displayName);
        } else {
            members = (troubleshooting.members || [])
                .filter(member => member.role !== 'owner')
                .filter(member => !offDayUids.includes(member.uid))
                .filter(member => {
                    const userProfile = allUsers.find(u => u.uid === member.uid);
                    return isEligibleStaff(userProfile, includeAllRoles);
                });
            memberUids = members.map(m => m.uid);
        }

        // If the daily schedule explicitly overrides staff for this troubleshooting (e.g. Wipe All Staff -> []),
        // respect the override instead of keeping old assistanceUids assigned.
        const effectiveAssistanceUids = assignedUids
            ? []
            : (troubleshooting.assistanceUids || []).filter(uid => {
                const user = allUsers.find(u => u.uid === uid);
                return !offDayUids.includes(uid) && isEligibleStaff(user, includeAllRoles);
            });

        return { ...troubleshooting, members, memberUids, assistanceUids: effectiveAssistanceUids, timeAtSite: timeAtSite || '', note: note || '' };
      });
      
    if (filterUnassigned) {
        return filteredSessions.filter(session => (session.members && session.members.length > 0) || (session.assistanceUids && session.assistanceUids.length > 0));
    }
    return filteredSessions;
  }, [troubleshootings, date, allUsers, filterUnassigned, scheduleForDate, offDayUids, includeAllRoles]);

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
                return isEligibleStaff(user, includeAllRoles);
            })
            .map(m => m.uid);

        const effectiveIds = (assignedUids || defaultUids).filter(uid => !offDayUids.includes(uid));

        const assignedTo = effectiveIds.map(uid => {
            const user = allUsers.find(u => u.uid === uid);
            if (!isEligibleStaff(user, includeAllRoles)) return null;
            return { uid, displayName: user?.displayName || user?.email || '' };
        }).filter((m): m is {uid: string, displayName: string} => !!m && !!m.displayName);

        return { ...task, assignedTo, assignedToUids: assignedTo.map(m => m.uid), timeAtSite: timeAtSite || '', note: note || '' };
    });

    if (filterUnassigned) {
        return filteredTasks.filter(task => task.assignedToUids && task.assignedToUids.length > 0);
    }
    return filteredTasks;
  }, [generalTasks, date, filterUnassigned, scheduleForDate, allUsers, offDayUids, includeAllRoles]);
  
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
                    return isEligibleStaff(user, includeAllRoles);
                })
                .map(m => m.uid);

            const effectiveIds = (assignedUids || defaultUids).filter(uid => !offDayUids.includes(uid));

            const inspectors = effectiveIds.map(uid => {
                const user = allUsers.find(u => u.uid === uid);
                if (!isEligibleStaff(user, includeAllRoles)) return null;
                return { uid, displayName: user?.displayName || user?.email || '' };
            }).filter((m): m is {uid: string, displayName: string} => !!m && !!m.displayName);

            return { ...inspection, inspectors, inspectorUids: inspectors.map(m => m.uid), timeAtSite: timeAtSite || '', note: note || '' };
        });

    if (filterUnassigned) {
        return inspectionsForDate.filter(i => i.inspectorUids && i.inspectorUids.length > 0);
    }
    return inspectionsForDate;
  }, [inspections, date, allUsers, filterUnassigned, scheduleForDate, offDayUids, includeAllRoles]);

function getSafeWorkScopes(wsData: any): any[] {
  if (!wsData) return [];
  if (Array.isArray(wsData)) return wsData;
  if (typeof wsData === 'string') {
    try {
      const parsed = JSON.parse(wsData);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

  const activeProjects = useMemo(() => {
    if (!projects) return [];
    return projects.filter(project => {
        const hasAssignmentOnThisDate = !!scheduleForDate?.assignments?.projects?.[project.id];
        if (hasAssignmentOnThisDate) return true;

        if (!project.allowMultipleSites) {
            const allTasks = getSafeWorkScopes(project.workScopes).flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
            if (allTasks.length === 0) return true;
            const totalQty = allTasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
            if (totalQty > 0) {
                const doneQty = allTasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
                return (doneQty / totalQty) * 100 < 100;
            }
            return !allTasks.every(t => t.status === 'Done');
        } else {
            const sites = project.projectSites || [];
            if (sites.length === 0) return true;
            return sites.some(site => {
                const tasks = getSafeWorkScopes(site.workScopes).flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
                if (tasks.length === 0) return true;
                const totalQty = tasks.reduce((acc, t) => acc + (t.quantity || 0), 0);
                if (totalQty > 0) {
                    const doneQty = tasks.reduce((acc, t) => acc + (t.quantityDone || 0), 0);
                    return (doneQty / totalQty) * 100 < 100;
                }
                return !tasks.every(t => t.status === 'Done');
            });
        }
    });
  }, [projects, scheduleForDate]);

  const schedulableProjectItems = useMemo(() => {
    if (!activeProjects) return [];
    const items: any[] = [];
    activeProjects.forEach(project => {
      if (project.allowMultipleSites && project.projectSites && project.projectSites.length > 0) {
        project.projectSites.forEach(site => {
            const allSiteTasks = getSafeWorkScopes(site.workScopes).flatMap(ws => (ws && Array.isArray(ws.tasks)) ? ws.tasks : []);
            const isSiteDone = allSiteTasks.length > 0 && allSiteTasks.every(t => t.status === 'Done');
            if (!isSiteDone) {
                items.push({
                    id: site.id,
                    parentId: project.id,
                    name: site.name,
                    projectName: project.name,
                    clientName: project.clientName,
                    type: 'site',
                    members: project.members, 
                });
            }
        });
      } else {
        items.push({
          id: project.id,
          name: project.name,
          clientName: project.clientName,
          type: 'project',
          members: project.members,
        });
      }
    });
    return items;
  }, [activeProjects]);
  
  const scheduledTasksByProject = useMemo(() => {
    if (!schedulableProjectItems || !allUsers) return {};
    return schedulableProjectItems.reduce((acc, item) => {
      const itemId = item.id;
      const isSite = item.type === 'site';
      const assignmentCategory = isSite ? 'projectSites' : 'projects';

      const assignments = scheduleForDate?.assignments as any;
      const times = scheduleForDate?.times as any;
      const notes = scheduleForDate?.notes as any;

      const assignedUids: string[] | undefined = assignments?.[assignmentCategory]?.[itemId];
      const timeAtSite: string | undefined = times?.[assignmentCategory]?.[itemId];
      const note: string | undefined = notes?.[assignmentCategory]?.[itemId];
      
      const defaultUids = (item.members || [])
        .filter((m: any) => m.role !== 'owner')
        .filter((m: any) => {
            const user = allUsers.find(u => u.uid === m.uid);
            return isEligibleStaff(user, includeAllRoles);
        })
        .map((m: any) => m.uid);

      const effectiveIds: string[] = (assignedUids || defaultUids).filter((uid: string) => !offDayUids.includes(uid));

      const membersToShow = effectiveIds.map((uid: string) => {
          const user = allUsers.find(u => u.uid === uid);
          if (!user || !isEligibleStaff(user, includeAllRoles)) return null;
          return { uid: user.uid, email: user.email, displayName: user.displayName || user.email, role: 'viewer' as const } as ProjectMember;
      }).filter((m): m is ProjectMember => m !== null);

      if (!filterUnassigned || membersToShow.length > 0) {
        acc[itemId] = {
          id: itemId,
          type: item.type,
          projectName: item.projectName || item.name,
          siteName: isSite ? item.name : undefined,
          clientName: item.clientName,
          projectMembers: membersToShow,
          timeAtSite: timeAtSite || '',
          note: note || '',
        };
      }
      return acc;
    }, {} as Record<string, { id: string; type: 'project' | 'site'; projectName: string; siteName?: string; clientName: string; projectMembers: ProjectMember[]; timeAtSite?: string, note?: string }>);
  }, [schedulableProjectItems, allUsers, filterUnassigned, scheduleForDate, offDayUids, includeAllRoles]);

  const scheduledTasksByClient = useMemo(() => {
    const clients: Record<string, { projectMembers: ProjectMember[], tasks: any[], timeAtSite: string, note: string }> = {};
    Object.values(scheduledTasksByProject).forEach((projectData: any) => {
        if (!clients[projectData.clientName]) {
            clients[projectData.clientName] = { projectMembers: [], tasks: [], timeAtSite: projectData.timeAtSite || '', note: projectData.note || '' };
        }
        projectData.projectMembers.forEach((m: any) => {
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
            activities: { type: string, title: string, timeAtSite?: string, note?: string }[] 
        }> = {};

        const addUserActivity = (userId: string, userName: string | null, type: string, title: string, timeAtSite?: string, note?: string) => {
            if (!userName) return;
            const userProfile = allUsers.find(u => u.uid === userId);
            if (!isEligibleStaff(userProfile, includeAllRoles)) return; 
            if (!members[userId]) members[userId] = { userId, userName, photoURL: userProfile?.photoURL || null, activities: [] };
            if (!members[userId].activities.some(a => a.title === title && a.timeAtSite === timeAtSite && a.note === note)) {
                members[userId].activities.push({ type, title, timeAtSite, note });
            }
        };

        scheduledVisitsForDate.forEach(v => v.members?.forEach(m => addUserActivity(m.uid, m.displayName, 'PPM Visit', `${v.clientName}: ${v.title}`, v.timeAtSite, v.note)));
        scheduledAppointmentsForDate.forEach(a => a.members?.forEach(m => addUserActivity(m.uid, m.displayName, 'Appointment', `${a.clientName || 'Internal'}: ${a.title}`, a.timeAtSite, a.note)));
        scheduledMeetingsForDate.forEach(m => m.members?.forEach(mem => addUserActivity(mem.uid, mem.displayName, 'Meeting', `${m.clientName || 'Internal'}: ${m.title}`, m.timeAtSite, m.note)));
        scheduledSiteVisitsForDate.forEach(v => v.members?.forEach(m => addUserActivity(m.uid, m.displayName, 'Site Visit', `${v.clientName || 'Internal'}: ${v.title}`, v.timeAtSite, v.note)));
        scheduledTicketsForDate.forEach(t => t.assignedTo?.forEach(a => addUserActivity(a.uid, a.displayName, 'Ticket', `${t.clientName}: ${t.title}`, t.timeAtSite, t.note)));
        scheduledTroubleshootingsForDate.forEach(s => {
            s.members?.forEach(m => addUserActivity(m.uid, m.displayName, 'Troubleshooting', `${s.clientName || 'Internal'}: ${s.title}`, s.timeAtSite, s.note));
            s.assistanceUids?.forEach(uid => { const u = allUsers.find(usr => usr.uid === uid); if (u) addUserActivity(uid, u.displayName || u.email, 'Troubleshooting', `Assistance: ${s.title}`, s.timeAtSite, s.note); });
        });
        scheduledGeneralTasksForDate.forEach(t => t.assignedTo?.forEach(a => addUserActivity(a.uid, a.displayName, 'General Task', t.title, t.timeAtSite, t.note)));
        scheduledInspectionsForDate.forEach(i => i.inspectors?.forEach(ins => addUserActivity(ins.uid, ins.displayName, 'Inspection', `${i.siteName}: ${i.title}`, i.timeAtSite, i.note)));
        Object.values(scheduledTasksByProject).forEach((d: any) => {
            const title = d.type === 'site' ? `${d.projectName} (${d.siteName})` : d.projectName;
            d.projectMembers.forEach((m: any) => addUserActivity(m.uid, m.displayName || '', 'Project Work', title, d.timeAtSite, d.note));
        });

        const memberList = Object.values(members).map(m => {
            const sortedActivities = m.activities.sort((a, b) => {
                const timeA = a.timeAtSite || '99:99';
                const timeB = b.timeAtSite || '99:99';
                return timeA.localeCompare(timeB);
            });
            return { ...m, activities: sortedActivities };
        });

        return memberList.sort((a,b) => a.userName.localeCompare(b.userName));
    }, [date, allUsers, scheduledVisitsForDate, scheduledAppointmentsForDate, scheduledMeetingsForDate, scheduledSiteVisitsForDate, scheduledTicketsForDate, scheduledTasksByProject, scheduledTroubleshootingsForDate, scheduledGeneralTasksForDate, scheduledInspectionsForDate, includeAllRoles]);

  return {
    isLoading: isProjectsLoading || isAmcsLoading || isAppointmentsLoading || isSiteVisitsLoading || isTicketsLoading || isHandoversLoading || isUsersLoading || isTroubleshootingsLoading || isCompanyProfileLoading || isMeetingsLoading || areGeneralTasksLoading || areInspectionsLoading || isSchedulesLoading || isLeaveRequestsLoading,
    allUsers, companyProfile, activeProjects, schedulableProjectItems, scheduledVisitsForDate, scheduledAppointmentsForDate, scheduledMeetingsForDate, scheduledSiteVisitsForDate, scheduledTicketsForDate, scheduledTasksByProject, scheduledTasksByClient, amcs, appointments, meetings, siteVisits, troubleshootings, tickets, generalTasks, inspections, scheduledTroubleshootingsForDate, scheduledGeneralTasksForDate, scheduledInspectionsForDate, activitiesByMember, scheduleForDate, leaveRequests, approvedLeaveRequestsForDate, approvedLeaveUids,
  };
}
