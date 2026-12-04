'use client';

import { useState, useMemo, useEffect, useCallback, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase, useAuth, setDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, deleteDoc } from 'firebase/firestore';
import type { Schedule, UserProfile, WorkLogUser, ProjectMember, PPMVisitMember, Project, UserDutyStatus } from '@/lib/types';
import { ArrowLeft, Wrench, CalendarPlus, MapPin, LifeBuoy, ClipboardList, ShieldQuestion, FolderKanban, Video, ClipboardCheck, Moon, RefreshCw, Replace, Info, Users, UserCheck, UserMinus, Search, Trash2, Clock, RotateCcw, ShieldAlert, Eraser, Building, Check, ChevronsUpDown, PlusCircle, X, LayoutGrid, Filter, ChevronRight, ChevronLeft, ArrowRightLeft, Copy, Sparkles, AlertTriangle, BarChart3, BellRing } from 'lucide-react';
import Link from 'next/link';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import { useProjects } from '@/context/projects-context';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { apiDeleteDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { format, addDays, subDays } from 'date-fns';
import { cn, formatTime12h } from '@/lib/utils';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetDescription } from '@/components/ui/sheet';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { LeaveSwapDialog } from '@/components/schedule/leave-swap-dialog';

/**
 * Isolated clock component to prevent the entire page from re-rendering every second.
 */
function LiveClock() {
    const [now, setNow] = useState<Date | null>(null);

    useEffect(() => {
        setNow(new Date());
        const timer = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    if (!now) return null;

    return (
        <div className="text-right">
            <p className="text-base font-black leading-none">{format(now, 'p')}</p>
            <p className="text-[8px] uppercase font-bold text-muted-foreground mt-0.5">{format(now, 'EEE, MMM dd')}</p>
        </div>
    );
}

/**
 * Enhanced DebouncedInput to prevent cursor jumps.
 * It only syncs with the prop value when the input is not focused.
 */
function DebouncedInput({ 
    value, 
    onSave, 
    placeholder, 
    className, 
    type = "text" 
}: { 
    value: string, 
    onSave: (val: string) => void, 
    placeholder?: string, 
    className?: string,
    type?: string
}) {
    const [localValue, setLocalValue] = useState(value);
    const isFocused = useRef(false);
    
    useEffect(() => {
        if (!isFocused.current) {
            setLocalValue(value);
        }
    }, [value]);

    return (
        <input 
            type={type}
            placeholder={placeholder}
            value={localValue}
            onChange={(e) => setLocalValue(e.target.value)}
            onFocus={() => { isFocused.current = true; }}
            onBlur={() => {
                isFocused.current = false;
                if (localValue !== value) {
                    onSave(localValue);
                }
            }}
            className={cn(
                "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                className
            )}
        />
    );
}

function CreateScheduleContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const initialDate = searchParams.get('date');
  const [date, setDate] = useState(initialDate || new Date().toISOString().split('T')[0]);
  const firestore = useFirestore();
  const { profile, user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [projectSearch, setProjectSearch] = useState('');
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterTab, setRosterTab] = useState<'available' | 'assigned' | 'off'>('available');
  const [activeView, setActiveView] = useState<'sites' | 'timeline' | 'workload'>('sites');
  const [includeAllRoles, setIncludeAllRoles] = useState(false);
  const [showOnlyAssigned, setShowOnlyAssigned] = useState(false);
  const [showLeaveSwapModal, setShowLeaveSwapModal] = useState(false);
  
  // Accordion state
  const [accordionValue, setAccordionValue] = useState<string[]>([]);
  const [projectAccordionValue, setProjectAccordionValue] = useState<string[]>([]);
  const hasInitializedAccordion = useRef(false);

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
    scheduledGeneralTasksForDate,
    scheduledInspectionsForDate,
    scheduledOfficeDuty,
    scheduleForDate,
    scheduledTasksByProject,
    activitiesByMember,
    approvedLeaveRequestsForDate,
    approvedLeaveUids,
  } = useScheduleReportData(date, includeAllRoles, showOnlyAssigned);

  const filteredVisits = useMemo(() => 
    scheduledVisitsForDate.filter(v => 
      v.clientName.toLowerCase().includes(searchTerm.toLowerCase()) || 
      v.title.toLowerCase().includes(searchTerm.toLowerCase())
    ), [scheduledVisitsForDate, searchTerm]);

  const filteredMeetings = useMemo(() => 
    [...scheduledMeetingsForDate, ...(scheduledAppointmentsForDate || [])].filter(m => 
      (m.clientName || 'Internal').toLowerCase().includes(searchTerm.toLowerCase()) || 
      m.title.toLowerCase().includes(searchTerm.toLowerCase())
    ), [scheduledMeetingsForDate, scheduledAppointmentsForDate, searchTerm]);

  const filteredSiteVisits = useMemo(() => 
    scheduledSiteVisitsForDate.filter(v => 
      (v.clientName || 'Internal').toLowerCase().includes(searchTerm.toLowerCase()) || 
      v.title.toLowerCase().includes(searchTerm.toLowerCase())
    ), [scheduledSiteVisitsForDate, searchTerm]);

  const projectsForSchedule = useMemo(() => {
    if (!activeProjects) return [];
    const combinedSearch = (projectSearch || searchTerm).toLowerCase();
    
    const list = activeProjects.filter(p => {
        const matchesSearch = p.name.toLowerCase().includes(combinedSearch) || 
                              p.clientName.toLowerCase().includes(combinedSearch);
        const siteMatches = p.allowMultipleSites && p.projectSites?.some(s => s.name.toLowerCase().includes(combinedSearch));
        
        if (showOnlyAssigned) {
           const hasProjectAssignment = scheduledTasksByProject[p.id]?.projectMembers?.length > 0;
           const hasSiteAssignment = p.projectSites?.some(s => scheduledTasksByProject[s.id]?.projectMembers?.length > 0);
           return (matchesSearch || siteMatches) && (hasProjectAssignment || hasSiteAssignment);
        }
        
        return matchesSearch || siteMatches;
    });

    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [activeProjects, searchTerm, projectSearch, showOnlyAssigned, scheduledTasksByProject]);

  const filteredTickets = useMemo(() => 
    scheduledTicketsForDate.filter(t => 
      t.clientName.toLowerCase().includes(searchTerm.toLowerCase()) || 
      t.title.toLowerCase().includes(searchTerm.toLowerCase())
    ), [scheduledTicketsForDate, searchTerm]);

  const filteredTroubleshootings = useMemo(() => 
    scheduledTroubleshootingsForDate.filter(s => 
      (s.clientName || 'Internal').toLowerCase().includes(searchTerm.toLowerCase()) || 
      s.title.toLowerCase().includes(searchTerm.toLowerCase())
    ), [scheduledTroubleshootingsForDate, searchTerm]);

  const filteredGeneralTasks = useMemo(() => 
    scheduledGeneralTasksForDate.filter(t => 
      t.title.toLowerCase().includes(searchTerm.toLowerCase())
    ), [scheduledGeneralTasksForDate, searchTerm]);

  const filteredInspections = useMemo(() => 
    scheduledInspectionsForDate.filter(i => 
      i.siteName.toLowerCase().includes(searchTerm.toLowerCase()) || 
      i.title.toLowerCase().includes(searchTerm.toLowerCase())
    ), [scheduledInspectionsForDate, searchTerm]);

  const isLoading = isSchedulesLoading || isUsersLoading || isDataLoading;
  const isEditing = !!scheduleForDate;

  const offDayUids = useMemo(() => scheduleForDate?.offDayUids || [], [scheduleForDate]);
  const dayInLieuUids = useMemo(() => scheduleForDate?.dayInLieuUids || [], [scheduleForDate]);
  const restDaySwapUids = useMemo(() => scheduleForDate?.restDaySwapUids || [], [scheduleForDate]);
  const approvedLeaveSet = useMemo(() => new Set(approvedLeaveUids || []), [approvedLeaveUids]);
  const effectiveOffDayUids = useMemo(
    () => Array.from(new Set([...offDayUids, ...(approvedLeaveUids || [])])),
    [offDayUids, approvedLeaveUids]
  );
  const inactiveUids = useMemo(
    () => new Set([...effectiveOffDayUids, ...dayInLieuUids, ...restDaySwapUids]),
    [effectiveOffDayUids, dayInLieuUids, restDaySwapUids]
  );

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    const allowedAllStaffRoles = new Set([
      'project staff',
      'admin',
      'administrator',
      'manager',
      'supervisor',
      'office-staff',
      'office staff',
      'sales',
    ]);
    return allUsers.filter(user => {
        const isStatusActive = String(user.status || '').toLowerCase() === 'active';
        const jobType = String(user.jobType || '').toLowerCase();
        const dutyStatus = String(user.dutyStatus || '').toLowerCase();
        const isNotSeparated = jobType !== 'resigned' && jobType !== 'terminated' && dutyStatus !== 'on-vacation';
        if (!isStatusActive || !isNotSeparated) return false;

        const role = String(user.role || '').trim().toLowerCase();
        if (!includeAllRoles) {
            return role === 'project staff';
        }
        return allowedAllStaffRoles.has(role);
    });
  }, [allUsers, includeAllRoles]);

  const vacationUids = useMemo(() => {
    return new Set(staffUsers.filter(u => u.dutyStatus === 'on-vacation').map(u => u.uid));
  }, [staffUsers]);

  const staffUserOptions: OptionType[] = useMemo(() => {
    return staffUsers.map(user => ({
            value: user.uid,
            label: user.displayName || user.email || '',
        }));
  }, [staffUsers]);

  // Include any user from allUsers who is currently in off-day/lieu/swap lists so they never show as "Unknown (...)"
  const absenceStaffOptions: OptionType[] = useMemo(() => {
    const map = new Map<string, OptionType>();
    staffUserOptions.forEach(opt => map.set(opt.value, opt));
    const selectedAbsenceIds = new Set([
      ...effectiveOffDayUids,
      ...dayInLieuUids,
      ...restDaySwapUids,
    ]);
    (allUsers || []).forEach(u => {
      if (selectedAbsenceIds.has(u.uid) && !map.has(u.uid)) {
        map.set(u.uid, {
          value: u.uid,
          label: u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || u.uid,
        });
      }
    });
    return Array.from(map.values());
  }, [staffUserOptions, allUsers, effectiveOffDayUids, dayInLieuUids, restDaySwapUids]);

  const knownUserIdSet = useMemo(() => new Set((allUsers || []).map(u => u.uid)), [allUsers]);
  const cleanEffectiveOffDayUids = useMemo(
    () => (allUsers && allUsers.length > 0 ? effectiveOffDayUids.filter(id => knownUserIdSet.has(id)) : effectiveOffDayUids),
    [effectiveOffDayUids, allUsers, knownUserIdSet]
  );
  const cleanDayInLieuUids = useMemo(
    () => (allUsers && allUsers.length > 0 ? dayInLieuUids.filter(id => knownUserIdSet.has(id)) : dayInLieuUids),
    [dayInLieuUids, allUsers, knownUserIdSet]
  );
  const cleanRestDaySwapUids = useMemo(
    () => (allUsers && allUsers.length > 0 ? restDaySwapUids.filter(id => knownUserIdSet.has(id)) : restDaySwapUids),
    [restDaySwapUids, allUsers, knownUserIdSet]
  );

  const availableStaffOptions = useMemo(() => {
    return staffUserOptions.filter(opt => !inactiveUids.has(opt.value) && !vacationUids.has(opt.value));
  }, [staffUserOptions, inactiveUids, vacationUids]);

  const monthlyOffDayCounts = useMemo(() => {
    if (!existingSchedules || !date) return {};
    const currentMonthPrefix = date.substring(0, 7); 
    const counts: Record<string, number> = {};
    existingSchedules.forEach(s => {
      if (s.date.startsWith(currentMonthPrefix)) {
        const uidsForDay = new Set([
            ...(s.offDayUids || []),
            ...(s.dayInLieuUids || []),
            ...(s.restDaySwapUids || [])
        ]);
        uidsForDay.forEach(uid => {
            counts[uid] = (counts[uid] || 0) + 1;
        });
      }
    });
    return counts;
  }, [existingSchedules, date]);

  const staffingSummary = useMemo(() => {
    if (!staffUsers || !activitiesByMember) return { assigned: [], offDuty: [], available: [] };
    const assigned = activitiesByMember.filter(m => !inactiveUids.has(m.userId));
    const assignedUids = new Set(assigned.map(m => m.userId));
    const allOffDutyUids = new Set([...Array.from(inactiveUids), ...Array.from(vacationUids)]);
    const offDuty = staffUsers.filter(u => allOffDutyUids.has(u.uid)).map(u => {
        let status = 'Unknown';
        if (approvedLeaveSet.has(u.uid)) status = 'Approved Leave';
        else if (u.dutyStatus === 'on-vacation') status = 'Vacation';
        else if (offDayUids.includes(u.uid)) status = 'Off Day';
        else if (dayInLieuUids.includes(u.uid)) status = 'Day in Lieu';
        else if (restDaySwapUids.includes(u.uid)) status = 'Rest Swap';
        return { userId: u.uid, userName: u.displayName || u.email || 'Unknown', photoURL: u.photoURL, status };
    });
    const available = staffUsers
        .filter(u => !assignedUids.has(u.uid) && !allOffDutyUids.has(u.uid))
        .map(u => ({ userId: u.uid, userName: u.displayName || u.email || 'Unknown', photoURL: u.photoURL }));
    return { assigned, offDuty, available };
  }, [staffUsers, activitiesByMember, inactiveUids, vacationUids, approvedLeaveSet, offDayUids, dayInLieuUids, restDaySwapUids]);

  const activeAssignedKeys = useMemo(() => {
    const keys: string[] = [];
    
    if (filteredVisits.some(v => v.members && v.members.length > 0)) keys.push('ppm-visits');
    if (filteredMeetings.some(m => m.members && m.members.length > 0)) keys.push('meetings');
    if (filteredSiteVisits.some(v => v.members && v.members.length > 0)) keys.push('site-visits');
    if (Object.values(scheduledTasksByProject).some(p => p.projectMembers.length > 0)) keys.push('projects');
    if (filteredTickets.some(t => t.assignedTo && t.assignedTo.length > 0)) keys.push('tickets');
    if (filteredTroubleshootings.some(s => s.members && s.members.length > 0)) keys.push('troubleshooting');
    if (filteredGeneralTasks.some(t => t.assignedTo && t.assignedTo.length > 0)) keys.push('general-tasks');
    if (filteredInspections.some(i => i.inspectors && i.inspectors.length > 0)) keys.push('inspections');
    
    if (scheduleForDate?.offDayUids?.length || scheduleForDate?.dayInLieuUids?.length || scheduleForDate?.restDaySwapUids?.length || scheduleForDate?.offDayNote) {
        keys.push('off-day');
    }
    if (scheduledOfficeDuty.members.length > 0) {
        keys.push('office-duty');
    }

    return keys;
  }, [filteredVisits, filteredMeetings, filteredSiteVisits, scheduledTasksByProject, filteredTickets, filteredTroubleshootings, filteredGeneralTasks, filteredInspections, scheduledOfficeDuty, scheduleForDate]);

  // Keep all schedule sections & nested project accordions collapsed by default (and reset on date change)
  useEffect(() => {
    setAccordionValue([]);
    setProjectAccordionValue([]);
    hasInitializedAccordion.current = true;
  }, [date]);

  const getBaseScheduleData = useCallback(() => {
    const nowStr = new Date().toISOString();
    const baseData: any = {
        date,
        updatedAt: nowStr,
        createdBy: {
            uid: profile?.uid || user?.uid || 'planner',
            displayName: profile?.displayName || profile?.email || user?.displayName || user?.email || 'Planner',
        },
    };
    if (!scheduleForDate) {
        baseData.createdAt = nowStr;
    }
    return baseData;
  }, [profile, user, date, scheduleForDate]);

  const updateScheduleAssignment = (category: string, entityId: string, memberIds: string[]) => {
    if (!firestore || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    
    const payload = {
        ...baseData,
        assignments: {
            [category]: {
                [entityId]: memberIds
            }
        }
    };
    setDocumentNonBlocking(scheduleRef, payload, { merge: true });
  };

  const updateOffDays = (uids: string[]) => {
    if (!firestore || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    setDocumentNonBlocking(scheduleRef, { ...baseData, offDayUids: uids }, { merge: true });
  };

  const updateDayInLieuUids = (uids: string[]) => {
    if (!firestore || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    setDocumentNonBlocking(scheduleRef, { ...baseData, dayInLieuUids: uids }, { merge: true });
  };

  const updateRestDaySwapUids = (uids: string[]) => {
    if (!firestore || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    setDocumentNonBlocking(scheduleRef, { ...baseData, restDaySwapUids: uids }, { merge: true });
  };

  const updateOffDayNote = (note: string) => {
    if (!firestore || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    setDocumentNonBlocking(scheduleRef, { ...baseData, offDayNote: note }, { merge: true });
  };

  const updateScheduleTime = (category: string, entityId: string, timeAtSite: string) => {
    if (!firestore || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    
    const payload = {
        ...baseData,
        times: {
            [category]: {
                [entityId]: timeAtSite
            }
        }
    };
    setDocumentNonBlocking(scheduleRef, payload, { merge: true });
  };

  const updateScheduleNote = (category: string, entityId: string, note: string) => {
    if (!firestore || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    
    const payload = {
        ...baseData,
        notes: {
            [category]: {
                [entityId]: note
            }
        }
    };
    setDocumentNonBlocking(scheduleRef, payload, { merge: true });
  };

  const handlePpmVisitDateChange = (amcId: string, visitId: string, newDate: string) => {
    if (!firestore || !amcs) return;
    const amc = amcs.find(a => a.id === amcId);
    if (!amc) return;
    const updatedVisits = amc.ppmVisits?.map(v => v.id === visitId ? { ...v, scheduledDate: newDate } : v);
    if (updatedVisits) {
        const amcRef = doc(firestore, 'amcs', amcId);
        updateDocumentNonBlocking(amcRef, { ppmVisits: updatedVisits });
        toast({ title: "PPM Visit Rescheduled", description: `Moved to ${newDate}.` });
    }
  };
  
  const handlePpmVisitMembersChange = (amcId: string, visitId: string, newMemberIds: string[]) => {
    updateScheduleAssignment('ppmVisits', visitId, newMemberIds);
    toast({ title: "PPM Visit Members Updated" });
  };

  const handleMeetingDateChange = (meetingId: string, newDate: string) => {
    if (!firestore) return;
    const meetingRef = doc(firestore, 'meetings', meetingId);
    updateDocumentNonBlocking(meetingRef, { date: newDate });
    toast({ title: "Meeting Rescheduled", description: `Moved to ${newDate}.` });
  };

  const handleMeetingMembersChange = (meetingId: string, newMemberIds: string[]) => {
      updateScheduleAssignment('meetings', meetingId, newMemberIds);
      toast({ title: "Meeting Members Updated" });
  };

  const handleSiteVisitMembersChange = (visitId: string, newMemberIds: string[]) => {
      updateScheduleAssignment('siteVisits', visitId, newMemberIds);
      toast({ title: "Site Visit Members Updated" });
  };

  const handleTicketDateChange = (ticketId: string, newDate: string) => {
    if (!firestore) return;
    const ticketRef = doc(firestore, 'tickets', ticketId);
    updateDocumentNonBlocking(ticketRef, { scheduledDate: newDate, updatedAt: new Date().toISOString() });
    toast({ title: "Ticket Rescheduled", description: `Moved to ${newDate}.` });
  };

  const handleTicketAssignmentChange = (ticketId: string, newAssigneeIds: string[]) => {
      updateScheduleAssignment('tickets', ticketId, newAssigneeIds);
      toast({ title: "Ticket Assignments Updated" });
  };

  const handleTroubleshootingDateChange = (troubleshootingId: string, newDate: string) => {
    if (!firestore) return;
    const troubleshootingRef = doc(firestore, 'troubleshooting', troubleshootingId);
    updateDocumentNonBlocking(troubleshootingRef, { date: newDate });
    toast({ title: "Troubleshooting Session Rescheduled", description: `Moved to ${newDate}.` });
  };

  const handleTroubleshootingMembersChange = (troubleshootingId: string, newMemberIds: string[]) => {
      updateScheduleAssignment('troubleshootings', troubleshootingId, newMemberIds);
      toast({ title: "Troubleshooting Members Updated" });
  };

  const handleProjectItemMembersChange = (id: string, type: 'project' | 'site', newMemberIds: string[]) => {
    const category = type === 'site' ? 'projectSites' : 'projects';
    updateScheduleAssignment(category, id, newMemberIds);
    toast({ title: `${type === 'site' ? 'Site' : 'Project'} Staffing Updated` });
  };

  const handleGeneralTaskDateChange = (taskId: string, newDate: string) => {
    if (!firestore) return;
    const taskRef = doc(firestore, 'generalTasks', taskId);
    updateDocumentNonBlocking(taskRef, { dueDate: newDate, updatedAt: new Date().toISOString() });
    toast({ title: "Task Rescheduled", description: `Moved to ${newDate}.` });
  };

  const handleGeneralTaskAssignmentChange = (taskId: string, newAssigneeIds: string[]) => {
      updateScheduleAssignment('generalTasks', taskId, newAssigneeIds);
      toast({ title: "General Task Assignments Updated" });
  };

  const handleInspectionDateChange = (inspectionId: string, newDate: string) => {
    if (!firestore) return;
    const inspectionRef = doc(firestore, 'inspections', inspectionId);
    updateDocumentNonBlocking(inspectionRef, { date: newDate, updatedAt: new Date().toISOString() });
    toast({ title: "Inspection Rescheduled", description: `Moved to ${newDate}.` });
  };

  const handleInspectionAssignmentChange = (inspectionId: string, newInspectorUids: string[]) => {
    updateScheduleAssignment('inspections', inspectionId, newInspectorUids);
    toast({ title: "Inspection Reassigned" });
  };

  const handleOfficeDutyMembersChange = (newMemberIds: string[]) => {
    updateScheduleAssignment('officeDuty', 'office', newMemberIds);
    toast({ title: "Office Duty Updated" });
  };

  const handleResetStaffToDefaults = () => {
    if (!firestore || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    setDocumentNonBlocking(scheduleRef, { 
        ...getBaseScheduleData(),
        assignments: {} 
    }, { merge: true });
    toast({ title: 'Staffing Reset', description: 'Manual overrides cleared. Reverting to pre-assigned defaults.' });
  };

  const handleWipeAllStaffAssignments = () => {
    if (!firestore || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;

    const emptyAssignments: any = {
        projects: {},
        projectSites: {},
        ppmVisits: {},
        meetings: {},
        siteVisits: {},
        tickets: {},
        troubleshootings: {},
        generalTasks: {},
        inspections: {},
        officeDuty: {},
    };

    Object.values(scheduledTasksByProject).forEach(p => {
        const category = p.type === 'site' ? 'projectSites' : 'projects';
        emptyAssignments[category][p.id] = [];
    });
    scheduledVisitsForDate.forEach(v => emptyAssignments.ppmVisits[v.id] = []);
    [...scheduledMeetingsForDate, ...scheduledAppointmentsForDate].forEach(m => emptyAssignments.meetings[m.id] = []);
    scheduledSiteVisitsForDate.forEach(v => emptyAssignments.siteVisits[v.id] = []);
    scheduledTicketsForDate.forEach(t => emptyAssignments.tickets[t.id] = []);
    scheduledTroubleshootingsForDate.forEach(s => emptyAssignments.troubleshootings[s.id] = []);
    scheduledGeneralTasksForDate.forEach(t => emptyAssignments.generalTasks[t.id] = []);
    scheduledInspectionsForDate.forEach(i => emptyAssignments.inspections[i.id] = []);

    setDocumentNonBlocking(scheduleRef, {
        ...baseData,
        assignments: emptyAssignments
    }, { merge: true });

    toast({ title: 'Assignments Wiped', description: 'All items have been set to Unassigned.' });
  };

  const handleClearAllAssignments = async () => {
    if (!date) return;
    try {
        await apiDeleteDoc(`schedules/${encodeURIComponent(date)}`);
        toast({ title: 'Assignments Cleared', description: `All planning for ${date} has been reset.` });
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  const [isFinalizing, setIsFinalizing] = useState(false);

  const handleSaveOrUpdate = async (shouldNotify = true) => {
    if (!date) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a date.' });
      return;
    }
    setIsFinalizing(true);
    try {
      const baseData = getBaseScheduleData();
      if (effectiveOffDayUids.length > 0) {
        baseData.offDayUids = effectiveOffDayUids;
      }
      await apiUpdateDoc(`schedules/${encodeURIComponent(date)}`, baseData);

      let notifiedCount: number | null = null;
      if (shouldNotify) {
        try {
          const notifyRes = await fetch('/api/schedule/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ date }),
          });
          if (notifyRes.ok) {
            const notifyJson = await notifyRes.json().catch(() => null);
            if (typeof notifyJson?.notifiedCount === 'number') {
              notifiedCount = notifyJson.notifiedCount;
            }
          }
        } catch (notifyErr) {
          console.warn('Daily schedule notify failed:', notifyErr);
        }
      }

      toast({
        title: shouldNotify ? 'Schedule Confirmed & Notified' : 'Schedule Confirmed',
        description:
          shouldNotify && notifiedCount !== null
            ? `Schedule for ${date} saved and notification sent to ${notifiedCount} user(s).`
            : `All assignments for ${date} have been saved (no notification sent).`,
      });
      router.push('/schedule');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err?.message || 'Could not save schedule.' });
    } finally {
      setIsFinalizing(false);
    }
  };

  const assignmentBadgeStyles = "bg-primary/20 text-primary border-primary/30 hover:bg-primary/30 font-bold";

  const ALL_SECTION_KEYS = ['off-day', 'office-duty', 'ppm-visits', 'meetings', 'site-visits', 'projects', 'tickets', 'troubleshooting', 'general-tasks', 'inspections'];

  const shiftDate = (days: number) => {
    const base = date ? new Date(`${date}T00:00:00`) : new Date();
    const next = days >= 0 ? addDays(base, days) : subDays(base, Math.abs(days));
    setDate(format(next, 'yyyy-MM-dd'));
  };

  const setPresetDate = (offsetDays: number) => {
    const target = offsetDays === 0 ? new Date() : addDays(new Date(), offsetDays);
    setDate(format(target, 'yyyy-MM-dd'));
  };

  // Intelligent schedule insights: unassigned items, heavy load, and time overlaps
  const scheduleInsights = useMemo(() => {
    const unassignedCount =
      filteredVisits.filter(v => !v.members || v.members.length === 0).length +
      filteredMeetings.filter(m => !m.members || m.members.length === 0).length +
      filteredSiteVisits.filter(v => !v.members || v.members.length === 0).length +
      filteredTickets.filter(t => !t.assignedTo || t.assignedTo.length === 0).length +
      filteredTroubleshootings.filter(s => !s.members || s.members.length === 0).length +
      filteredGeneralTasks.filter(t => !t.assignedTo || t.assignedTo.length === 0).length +
      filteredInspections.filter(i => !i.inspectors || i.inspectors.length === 0).length;

    const timeConflicts: { userName: string; time: string; count: number }[] = [];
    const heavyLoad: { userName: string; count: number }[] = [];

    staffingSummary.assigned.forEach((m) => {
      if (m.activities.length >= 3) {
        heavyLoad.push({ userName: m.userName, count: m.activities.length });
      }
      const byTime: Record<string, number> = {};
      m.activities.forEach((a) => {
        if (a.timeAtSite && a.timeAtSite.trim()) {
          const t = a.timeAtSite.trim();
          byTime[t] = (byTime[t] || 0) + 1;
        }
      });
      Object.entries(byTime).forEach(([t, cnt]) => {
        if (cnt > 1) {
          timeConflicts.push({ userName: m.userName, time: t, count: cnt });
        }
      });
    });

    const deployableTotal = staffingSummary.assigned.length + staffingSummary.available.length;
    const utilizationPct = deployableTotal > 0
      ? Math.round((staffingSummary.assigned.length / deployableTotal) * 100)
      : 0;

    return { unassignedCount, timeConflicts, heavyLoad, deployableTotal, utilizationPct };
  }, [
    filteredVisits,
    filteredMeetings,
    filteredSiteVisits,
    filteredTickets,
    filteredTroubleshootings,
    filteredGeneralTasks,
    filteredInspections,
    staffingSummary,
  ]);

  const handleCopyPreviousDay = () => {
    if (!firestore || !date || !existingSchedules) return;
    const prevDate = format(subDays(new Date(`${date}T00:00:00`), 1), 'yyyy-MM-dd');
    const prevSchedule = existingSchedules.find(s => s.date === prevDate);
    if (!prevSchedule) {
      toast({
        variant: 'destructive',
        title: 'No Previous Schedule Found',
        description: `There is no saved schedule for ${prevDate} to copy.`,
      });
      return;
    }

    const blockedToday = new Set([...Array.from(inactiveUids), ...Array.from(vacationUids)]);
    const filteredAssignments: Record<string, Record<string, string[]>> = {};
    if (prevSchedule.assignments) {
      Object.entries(prevSchedule.assignments).forEach(([cat, map]) => {
        if (!map || typeof map !== 'object') return;
        filteredAssignments[cat] = {};
        Object.entries(map as Record<string, string[]>).forEach(([entityId, uids]) => {
          if (Array.isArray(uids)) {
            filteredAssignments[cat][entityId] = uids.filter(uid => !blockedToday.has(uid));
          }
        });
      });
    }

    const scheduleRef = doc(firestore, 'schedules', date);
    setDocumentNonBlocking(
      scheduleRef,
      {
        ...getBaseScheduleData(),
        assignments: filteredAssignments,
        times: prevSchedule.times || {},
        notes: prevSchedule.notes || {},
        offDayUids: effectiveOffDayUids,
      },
      { merge: true }
    );

    toast({
      title: 'Previous Day Copied Smartly',
      description: `Copied plan from ${prevDate} and automatically excluded staff on leave or off-duty today.`,
    });
  };

  const toggleExpandAll = () => {
    if (accordionValue.length > 0) {
      setAccordionValue([]);
      setProjectAccordionValue([]);
    } else {
      setAccordionValue(ALL_SECTION_KEYS);
    }
  };

  return (
    <div className="space-y-5 pb-16 max-w-[1440px] mx-auto p-3 sm:p-5">
      {/* Hero Command Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#143325] via-[#1f4c36] to-[#2e5b3e] text-white shadow-lg border border-emerald-800/40 p-4 sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-12 -bottom-16 h-48 w-48 rounded-full bg-teal-300/10 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Button variant="ghost" size="sm" asChild className="rounded-xl h-9 px-2.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15 shrink-0 mt-0.5">
              <Link href="/schedule">
                <ArrowLeft className="mr-1 h-3.5 w-3.5" /> Back
              </Link>
            </Button>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  {isEditing ? 'Daily Schedule Planner' : 'New Schedule Plan'}
                </h1>
                <Badge className={cn(
                  "rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider border",
                  isEditing
                    ? "bg-emerald-400/20 text-emerald-100 border-emerald-300/40"
                    : "bg-amber-400/20 text-amber-100 border-amber-300/40"
                )}>
                  {isEditing ? 'Saved Plan' : 'New Draft'}
                </Badge>
              </div>
              <p className="text-xs text-emerald-100/80">
                {date ? format(new Date(`${date}T00:00:00`), 'EEEE, MMMM dd, yyyy') : 'Select a date'} • Intelligent team dispatch, leave-aware staffing & live workload balancing
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-xl bg-white/10 border border-white/15 p-1 backdrop-blur-xs">
              <Button type="button" variant="ghost" size="icon" onClick={() => shiftDate(-1)} className="h-7 w-7 rounded-lg text-white hover:bg-white/20">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Input
                id="date"
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="h-7 w-[134px] border-0 bg-transparent text-xs font-bold text-white focus-visible:ring-0 [color-scheme:dark]"
              />
              <Button type="button" variant="ghost" size="icon" onClick={() => shiftDate(1)} className="h-7 w-7 rounded-lg text-white hover:bg-white/20">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex items-center gap-1">
              <Button type="button" size="sm" variant="ghost" onClick={() => setPresetDate(0)} className="h-8 rounded-lg px-2.5 text-[11px] font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15">
                Today
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setPresetDate(1)} className="h-8 rounded-lg px-2.5 text-[11px] font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15">
                Tomorrow
              </Button>
            </div>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleCopyPreviousDay}
              disabled={!date || isLoading}
              className="h-9 rounded-xl px-3 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15"
            >
              <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy Prev Day
            </Button>

            <Button
              type="button"
              onClick={() => handleSaveOrUpdate(false)}
              disabled={!date || isLoading || isFinalizing}
              className="rounded-xl px-4 h-9 text-xs font-extrabold bg-white/15 hover:bg-white/25 text-white border border-white/25 shadow-xs transition-all"
            >
              <Check className="mr-1.5 h-3.5 w-3.5" />
              {isFinalizing ? 'Saving...' : 'Confirm'}
            </Button>

            <Button
              type="button"
              onClick={() => handleSaveOrUpdate(true)}
              disabled={!date || isLoading || isFinalizing}
              className="rounded-xl px-4 h-9 text-xs font-extrabold bg-emerald-400 hover:bg-emerald-300 text-[#0f291e] shadow-md transition-all"
            >
              <BellRing className="mr-1.5 h-3.5 w-3.5" />
              {isFinalizing ? 'Saving & Notifying...' : (isEditing ? 'Confirm & Notify' : 'Save & Notify')}
            </Button>
          </div>
        </div>
      </div>

      {/* Intelligent KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-all bg-white">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Team Deployed</p>
                <div className="flex items-baseline gap-1.5">
                  <p className="text-2xl font-black text-gray-900">{staffingSummary.assigned.length}</p>
                  <span className="text-xs font-bold text-emerald-600">/ {scheduleInsights.deployableTotal} ({scheduleInsights.utilizationPct}%)</span>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
                <UserCheck className="h-5 w-5" />
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#52ab76] to-[#2e5b3e] transition-all duration-300"
                style={{ width: `${scheduleInsights.utilizationPct}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-all bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Available / Bench</p>
              <p className="text-2xl font-black text-[#2e5b3e]">{staffingSummary.available.length}</p>
              <p className="text-[10px] font-semibold text-gray-400">Ready for assignment</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className={cn(
          "rounded-xl border shadow-2xs transition-all bg-white",
          scheduleInsights.unassignedCount > 0 ? "border-amber-200 bg-amber-50/20" : "border-gray-100 hover:border-cyan-200"
        )}>
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Unassigned Items</p>
              <p className={cn("text-2xl font-black", scheduleInsights.unassignedCount > 0 ? "text-amber-700" : "text-cyan-700")}>
                {scheduleInsights.unassignedCount}
              </p>
              <p className="text-[10px] font-semibold text-gray-400">{projectsForSchedule.length} active projects</p>
            </div>
            <div className={cn("p-2.5 rounded-xl", scheduleInsights.unassignedCount > 0 ? "bg-amber-100 text-amber-700" : "bg-cyan-50 text-cyan-600")}>
              <Sparkles className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className={cn(
          "rounded-xl border shadow-2xs transition-all bg-white",
          approvedLeaveRequestsForDate.length > 0 ? "border-rose-200 bg-rose-50/20" : "border-gray-100 hover:border-amber-200"
        )}>
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Leave & Off-Duty</p>
              <p className="text-2xl font-black text-rose-700">{staffingSummary.offDuty.length}</p>
              <p className="text-[10px] font-semibold text-gray-400">
                {approvedLeaveRequestsForDate.length > 0
                  ? `${approvedLeaveRequestsForDate.length} approved leave auto-listed`
                  : 'Off-days, swaps & vacation'}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
              <Moon className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Smart Alerts Strip (Conflicts / Heavy Load / Approved Leave) */}
      {(scheduleInsights.timeConflicts.length > 0 || scheduleInsights.heavyLoad.length > 0 || approvedLeaveRequestsForDate.length > 0) && (
        <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-xl bg-white border border-gray-200/80 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#2e5b3e] pr-2 border-r border-gray-200">
            <Sparkles className="h-3.5 w-3.5 text-[#52ab76]" /> Smart Alerts
          </div>
          {approvedLeaveRequestsForDate.length > 0 && (
            <button
              type="button"
              onClick={() => setAccordionValue((prev) => prev.includes('off-day') ? prev : [...prev, 'off-day'])}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold hover:bg-rose-100 transition-colors"
            >
              <UserMinus className="h-3 w-3" />
              {approvedLeaveRequestsForDate.length} staff on Approved Leave (auto-excluded)
            </button>
          )}
          {scheduleInsights.timeConflicts.map((c, idx) => (
            <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              <AlertTriangle className="h-3 w-3" />
              Time overlap: {c.userName} ({c.count} items @ {formatTime12h(c.time)})
            </span>
          ))}
          {scheduleInsights.heavyLoad.map((h, idx) => (
            <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold">
              <BarChart3 className="h-3 w-3" />
              High load: {h.userName} ({h.count} tasks)
            </span>
          ))}
        </div>
      )}

      {/* 2-Column Command Center: Main Planner + Sticky Live Team Roster */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <div className="xl:col-span-8 min-w-0">
      {/* Main Content Card */}
      <Card className="rounded-2xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs value={activeView} onValueChange={(v: any) => setActiveView(v)}>
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto">
                <TabsTrigger value="sites" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 gap-1.5 transition-all">
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Assignments
                </TabsTrigger>
                <TabsTrigger value="timeline" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 gap-1.5 transition-all">
                  <Clock className="h-3.5 w-3.5" />
                  Timelines
                </TabsTrigger>
                <TabsTrigger value="workload" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 gap-1.5 transition-all">
                  <BarChart3 className="h-3.5 w-3.5" />
                  Workload
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    placeholder="Search items, projects..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                  />
                </div>
                {activeView === 'sites' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={toggleExpandAll}
                    className="h-9 rounded-lg px-2.5 text-[11px] font-bold border-gray-200 text-gray-700 hover:bg-emerald-50 shrink-0"
                  >
                    <ChevronsUpDown className="h-3.5 w-3.5 mr-1 text-[#52ab76]" />
                    {accordionValue.length > 0 ? 'Collapse All' : 'Expand All'}
                  </Button>
                )}
                <LiveClock />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 space-y-6">
            {/* MANAGEMENT TOOLBAR */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 border rounded-xl bg-emerald-50/30 border-emerald-100/80 mb-6">
                <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                        <ShieldAlert className="h-3.5 w-3.5 text-[#52ab76]" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-600">Operational Configuration</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-6">
                        <div className="flex items-center space-x-2">
                            <Switch id="include-all-roles" checked={includeAllRoles} onCheckedChange={setIncludeAllRoles} />
                            <Label htmlFor="include-all-roles" className="text-xs font-semibold cursor-pointer text-gray-700">
                              Show All Staff (Admin, Manager, Supervisor, Office, Sales)
                            </Label>
                        </div>
                        <div className="flex items-center space-x-2">
                            <Switch id="show-only-assigned" checked={showOnlyAssigned} onCheckedChange={setShowOnlyAssigned} />
                            <Label htmlFor="show-only-assigned" className="text-xs font-semibold cursor-pointer flex items-center gap-1.5 text-gray-700">
                                <Filter className="h-3 w-3 text-[#52ab76]" /> Show Only Assigned
                            </Label>
                        </div>
                    </div>
                </div>
                
                <div className="flex flex-wrap items-center gap-2">
                    {date && (
                        <>
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-8 rounded-lg px-3 text-xs border-gray-200 text-gray-700 hover:bg-emerald-50/50 hover:text-[#2e5b3e] font-semibold">
                                        <RotateCcw className="h-3.5 w-3.5 mr-1.5 text-[#52ab76]" />
                                        Revert to Defaults
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent className="rounded-2xl">
                                    <AlertDialogTitle className="font-bold">Reset Staff Assignments?</AlertDialogTitle>
                                    <AlertDialogDescription className="text-xs text-gray-500">
                                        This will clear all manual personnel overrides for {date}. 
                                        Every project, visit, and ticket will revert back to its pre-assigned technical team. 
                                        Notes and scheduled times will be preserved.
                                    </AlertDialogDescription>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel className="rounded-xl text-xs font-bold">Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={handleResetStaffToDefaults} className="rounded-xl text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white">Reset Staffing</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>

                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-8 rounded-lg px-3 text-xs border-destructive/20 text-destructive hover:bg-destructive/10 font-semibold">
                                        <Eraser className="h-3.5 w-3.5 mr-1.5 text-destructive" />
                                        Wipe All Staff
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent className="rounded-2xl">
                                    <AlertDialogTitle className="font-bold">Clear All Staff Assignments?</AlertDialogTitle>
                                    <AlertDialogDescription className="text-xs text-gray-500">
                                        This will set every scheduled item for {date} to "Unassigned". 
                                        It clears both manual overrides AND ignores pre-assigned defaults for this specific date.
                                    </AlertDialogDescription>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel className="rounded-xl text-xs font-bold">Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={handleWipeAllStaffAssignments} className="rounded-xl text-xs font-bold bg-destructive text-destructive-foreground hover:bg-destructive/90">Wipe Staffing</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </>
                    )}
                    
                    {isEditing && (
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="sm" className="h-8 rounded-lg px-3 text-xs text-destructive hover:bg-destructive/10 font-semibold">
                                    <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                                    Clear Daily Plan
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="rounded-2xl">
                                <AlertDialogTitle className="font-bold">Wipe Daily Plan?</AlertDialogTitle>
                                <AlertDialogDescription className="text-xs text-gray-500">
                                    This will permanently delete all assignments, notes, times, and off-day data for {date}. 
                                    This action cannot be undone.
                                </AlertDialogDescription>
                                <AlertDialogFooter>
                                    <AlertDialogCancel className="rounded-xl text-xs font-bold">Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={handleClearAllAssignments} className="rounded-xl text-xs font-bold bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                        Clear Everything
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                </div>
            </div>

            <TabsContent value="sites" className="m-0">
                <Accordion type="multiple" value={accordionValue} onValueChange={setAccordionValue} className="w-full space-y-4">
                    {/* Off Day Section */}
                    <AccordionItem value="off-day" className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white mb-3">
                        <AccordionTrigger className="px-4 py-3 text-xs font-bold hover:no-underline bg-[#fafcfb] hover:bg-[#f2f7f4] text-[#2e5b3e] transition-colors border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded-lg bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                                <Moon className="h-3.5 w-3.5 text-[#52ab76]"/>
                            </div>
                            <span className="text-sm font-bold text-gray-900">Absence & Day Swaps</span>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{ new Set([...effectiveOffDayUids, ...(scheduleForDate?.dayInLieuUids || []), ...(scheduleForDate?.restDaySwapUids || [])]).size }</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-6 border-t">
                        {approvedLeaveRequestsForDate && approvedLeaveRequestsForDate.length > 0 && (
                            <div className="p-3.5 rounded-xl border border-rose-200/80 bg-rose-50/60 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                                        <UserMinus className="h-3.5 w-3.5 text-rose-600" /> Staff on Approved Leave ({approvedLeaveRequestsForDate.length})
                                    </p>
                                    <Badge variant="outline" className="text-[9px] h-5 font-extrabold uppercase bg-white text-rose-700 border-rose-200">
                                        Auto-Listed from Leave Requests
                                    </Badge>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {approvedLeaveRequestsForDate.map((req) => {
                                        const leaveUser = allUsers?.find(u => u.uid === req.userId);
                                        const displayName = leaveUser?.displayName || req.userName || leaveUser?.email || 'Unknown Staff';
                                        const dateRange = req.endDate && req.endDate !== req.startDate
                                            ? `${req.startDate} to ${req.endDate}`
                                            : req.startDate;
                                        return (
                                            <div key={req.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-rose-100 shadow-2xs">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <Avatar className="h-7 w-7 border border-rose-200 shrink-0">
                                                        <AvatarImage src={leaveUser?.photoURL || undefined} />
                                                        <AvatarFallback className="bg-rose-50 text-rose-700 text-[10px] font-bold">
                                                            {displayName.charAt(0)}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-bold text-gray-900 truncate">{displayName}</p>
                                                        <p className="text-[10px] text-gray-500 truncate">
                                                            {dateRange}{req.reason ? ` • ${req.reason}` : ''}
                                                        </p>
                                                    </div>
                                                </div>
                                                <Badge variant="outline" className="text-[9px] h-4 uppercase font-black bg-rose-50 text-rose-700 border-rose-200 shrink-0">
                                                    On Leave
                                                </Badge>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/80">
                            <div className="space-y-0.5">
                                <p className="text-xs font-bold text-[#2e5b3e] flex items-center gap-1.5">
                                    <ArrowRightLeft className="h-3.5 w-3.5 text-[#52ab76]" /> Swap Particular Day Leave to Another Day
                                </p>
                                <p className="text-[11px] text-gray-600">
                                    Shift a staff member's off-day/rest-day from a specific date to another date.
                                </p>
                            </div>
                            <Button size="sm" type="button" onClick={() => setShowLeaveSwapModal(true)} className="rounded-lg text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shrink-0">
                                <ArrowRightLeft className="mr-1.5 h-3.5 w-3.5" /> Manage Day Swap
                            </Button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="space-y-1.5">
                                <Label className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1.5">
                                    <Moon className="h-3 w-3" /> Staff on Leave / Off-Day
                                </Label>
                                <MultiSelect
                                options={absenceStaffOptions}
                                selected={cleanEffectiveOffDayUids}
                                onChange={updateOffDays}
                                placeholder="Select off-staff..."
                                className="w-full"
                                disabled={isUsersLoading}
                                badgeClassName="bg-destructive/10 text-destructive border-destructive/20"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1.5">
                                    <RefreshCw className="h-3 w-3" /> Staff on Day in Lieu
                                </Label>
                                <MultiSelect
                                options={absenceStaffOptions}
                                selected={cleanDayInLieuUids}
                                onChange={updateDayInLieuUids}
                                placeholder="Select staff on lieu..."
                                className="w-full"
                                disabled={isUsersLoading}
                                badgeClassName="bg-amber-100 text-amber-800 border-amber-200"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1.5">
                                    <Replace className="h-3 w-3" /> Rest Day Swap
                                </Label>
                                <MultiSelect
                                options={absenceStaffOptions}
                                selected={cleanRestDaySwapUids}
                                onChange={updateRestDaySwapUids}
                                placeholder="Select staff on swap..."
                                className="w-full"
                                disabled={isUsersLoading}
                                badgeClassName="bg-sky-100 text-sky-800 border-sky-200"
                                />
                            </div>
                        </div>

                        {/* Monthly Stats Summary */}
                        {(offDayUids.length > 0 || dayInLieuUids.length > 0 || restDaySwapUids.length > 0) && (
                            <div className="pt-4 border-t border-dashed space-y-3">
                                <div className="flex items-center gap-2">
                                    <Info className="h-3.5 w-3.5 text-primary" />
                                    <p className="text-[10px] uppercase font-black text-muted-foreground">Total Off Days Already Given ({format(new Date(date), 'MMMM yyyy')})</p>
                                </div>
                                <div className="flex flex-wrap gap-3">
                                    {Array.from(new Set([...offDayUids, ...dayInLieuUids, ...restDaySwapUids])).map(uid => {
                                        const user = allUsers?.find(u => u.uid === uid);
                                        if (!user) return null;
                                        const count = monthlyOffDayCounts[uid] || 0;
                                        return (
                                            <div key={uid} className="flex items-center gap-2 px-2.5 py-1.5 bg-muted rounded-md text-xs border">
                                                <span className="font-bold text-foreground/80">{user.displayName || user.email}:</span>
                                                <Badge 
                                                    variant={count > 4 ? "destructive" : "secondary"} 
                                                    className={cn("h-5 px-1.5 text-[9px] font-black uppercase", count > 4 ? "animate-pulse" : "bg-primary/10 text-primary border-primary/20")}
                                                >
                                                    {count} Days
                                                </Badge>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label htmlFor="offDayNote" className="text-[10px] uppercase font-bold text-muted-foreground">General Note</Label>
                            <DebouncedInput 
                                value={scheduleForDate?.offDayNote || ''}
                                onSave={updateOffDayNote}
                                placeholder="Add general context for today's absences or swaps..."
                                className="h-9"
                            />
                        </div>
                        </AccordionContent>
                    </AccordionItem>

                    {/* Duty at Office Section */}
                    <AccordionItem value="office-duty" className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white mb-3">
                        <AccordionTrigger className="px-4 py-3 text-xs font-bold hover:no-underline bg-[#fafcfb] hover:bg-[#f2f7f4] text-[#2e5b3e] transition-colors border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded-lg bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                                <Building className="h-3.5 w-3.5 text-[#52ab76]"/>
                            </div>
                            <span className="text-sm font-bold text-gray-900">Duty at Office</span>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{scheduledOfficeDuty.members.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            <div className="p-3.5 border border-gray-100 rounded-xl bg-[#fafcfb]/60 space-y-3">
                                <div className="flex flex-col md:flex-row gap-3 items-start justify-between">
                                    <div className="flex-1 space-y-0.5">
                                        <p className="font-bold text-sm leading-tight text-gray-900">In-Office Duty Assignment</p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Assign staff working from CREST Head Office (updates Live Roster, dispatch sheet &amp; mobile schedule).
                                        </p>
                                    </div>
                                    <div className="flex items-end gap-2 w-full md:w-auto">
                                        <div className="flex-1 md:w-28">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Duty Time</Label>
                                            <DebouncedInput
                                                type="time"
                                                value={scheduledOfficeDuty.timeAtSite || ''}
                                                onSave={(val) => updateScheduleTime('officeDuty', 'office', val)}
                                                className="h-8"
                                            />
                                        </div>
                                        {staffingSummary.available.length > 0 && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => {
                                                    const merged = Array.from(
                                                        new Set([
                                                            ...scheduledOfficeDuty.memberUids,
                                                            ...staffingSummary.available.map((s) => s.userId),
                                                        ])
                                                    );
                                                    handleOfficeDutyMembersChange(merged);
                                                }}
                                                className="h-8 rounded-lg px-2.5 text-[11px] font-bold border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 shrink-0"
                                            >
                                                <PlusCircle className="mr-1 h-3.5 w-3.5 text-[#52ab76]" />
                                                Add Bench ({staffingSummary.available.length})
                                            </Button>
                                        )}
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Staff on Office Duty</Label>
                                    <MultiSelect
                                        options={availableStaffOptions}
                                        selected={scheduledOfficeDuty.memberUids}
                                        onChange={handleOfficeDutyMembersChange}
                                        placeholder="Select staff for duty at office..."
                                        disabled={isUsersLoading}
                                        badgeClassName={assignmentBadgeStyles}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Office Duty Note</Label>
                                    <DebouncedInput
                                        placeholder="e.g. Testing, documentation, standby support, workshop prep..."
                                        value={scheduledOfficeDuty.note || ''}
                                        onSave={(val) => updateScheduleNote('officeDuty', 'office', val)}
                                        className="h-8"
                                    />
                                </div>
                            </div>
                        </AccordionContent>
                    </AccordionItem>

                    {/* Category: PPM Visits */}
                    <AccordionItem value="ppm-visits" className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white mb-3">
                        <AccordionTrigger className="px-4 py-3 text-xs font-bold hover:no-underline bg-[#fafcfb] hover:bg-[#f2f7f4] text-[#2e5b3e] transition-colors border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded-lg bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                                <Wrench className="h-3.5 w-3.5 text-[#52ab76]"/>
                            </div>
                            <span className="text-sm font-bold text-gray-900">PPM Visits</span>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{filteredVisits.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredVisits.length > 0 ? (
                                filteredVisits.map(visit => (
                                    <div key={visit.id} className="p-3.5 border border-gray-100 rounded-xl bg-[#fafcfb]/60 hover:bg-[#f2f7f4]/40 transition-colors space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <p className="font-bold text-sm leading-tight text-gray-900">{visit.clientName}: {visit.title}</p>
                                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mt-0.5">AMC Service</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="flex-1 md:w-28">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={visit.timeAtSite || ''} onSave={(val) => updateScheduleTime('ppmVisits', visit.id, val)} className="h-8" />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Staff</Label>
                                            <MultiSelect
                                                options={availableStaffOptions}
                                                selected={visit.members?.map((m: any) => m.uid) || []}
                                                onChange={(newMemberIds) => handlePpmVisitMembersChange(visit.amcId, visit.id, newMemberIds)}
                                                placeholder="Select staff..."
                                                disabled={isUsersLoading}
                                                badgeClassName={assignmentBadgeStyles}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Visit Note</Label>
                                            <DebouncedInput 
                                                placeholder="Specific instructions for this visit..." 
                                                value={visit.note || ''} 
                                                onSave={(val) => updateScheduleNote('ppmVisits', visit.id, val)} 
                                                className="h-8" 
                                            />
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-muted-foreground text-center py-4 italic">No matching PPM visits.</p>
                            )}
                        </AccordionContent>
                    </AccordionItem>

                    {/* Category: Meetings & Appointments */}
                    <AccordionItem value="meetings" className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white mb-3">
                        <AccordionTrigger className="px-4 py-3 text-xs font-bold hover:no-underline bg-[#fafcfb] hover:bg-[#f2f7f4] text-[#2e5b3e] transition-colors border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded-lg bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                                <Video className="h-3.5 w-3.5 text-[#52ab76]"/>
                            </div>
                            <span className="text-sm font-bold text-gray-900">Meetings & Appointments</span>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{filteredMeetings.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredMeetings.length > 0 ? (
                                filteredMeetings.map(meeting => (
                                    <div key={meeting.id} className="p-3.5 border border-gray-100 rounded-xl bg-[#fafcfb]/60 hover:bg-[#f2f7f4]/40 transition-colors space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <p className="font-bold text-sm leading-tight text-gray-900">
                                                    <Link href={meeting.id.startsWith('meeting') ? `/meeting/${meeting.id}/edit` : `/appointment/${meeting.id}/edit`} className="hover:underline">
                                                        {meeting.title}
                                                    </Link>
                                                </p>
                                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mt-0.5">{meeting.clientName || 'Internal'}</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="flex-1 md:w-28">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={meeting.timeAtSite || ''} onSave={(val) => updateScheduleTime('meetings', meeting.id, val)} className="h-8" />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Staff</Label>
                                            <MultiSelect
                                                options={availableStaffOptions}
                                                selected={meeting.members?.map((m: any) => m.uid) || []}
                                                onChange={(newMemberIds) => handleMeetingMembersChange(meeting.id, newMemberIds)}
                                                placeholder="Select staff..."
                                                disabled={isUsersLoading}
                                                badgeClassName={assignmentBadgeStyles}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Meeting Note</Label>
                                            <DebouncedInput 
                                                placeholder="Specific instructions..." 
                                                value={meeting.note || ''} 
                                                onSave={(val) => updateScheduleNote('meetings', meeting.id, val)} 
                                                className="h-8" 
                                            />
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-muted-foreground text-center py-4 italic">No matching meetings.</p>
                            )}
                        </AccordionContent>
                    </AccordionItem>

                    {/* Category: Site Visits */}
                    <AccordionItem value="site-visits" className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white mb-3">
                        <AccordionTrigger className="px-4 py-3 text-xs font-bold hover:no-underline bg-[#fafcfb] hover:bg-[#f2f7f4] text-[#2e5b3e] transition-colors border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded-lg bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                                <MapPin className="h-3.5 w-3.5 text-[#52ab76]"/>
                            </div>
                            <span className="text-sm font-bold text-gray-900">Site Visits</span>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{filteredSiteVisits.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredSiteVisits.length > 0 ? (
                                filteredSiteVisits.map(visit => (
                                    <div key={visit.id} className="p-3.5 border border-gray-100 rounded-xl bg-[#fafcfb]/60 hover:bg-[#f2f7f4]/40 transition-colors space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <p className="font-bold text-sm leading-tight text-gray-900">
                                                    <Link href={`/site-visit/${visit.id}/edit`} className="hover:underline">
                                                        {visit.title}
                                                    </Link>
                                                </p>
                                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mt-0.5">{visit.clientName || 'Internal'}</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="w-full md:w-32">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={visit.timeAtSite || ''} onSave={(val) => updateScheduleTime('siteVisits', visit.id, val)} className="h-8" />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Staff</Label>
                                            <MultiSelect
                                                options={availableStaffOptions}
                                                selected={visit.members?.map((m: any) => m.uid) || []}
                                                onChange={(newMemberIds) => handleSiteVisitMembersChange(visit.id, newMemberIds)}
                                                placeholder="Select staff..."
                                                disabled={isUsersLoading}
                                                badgeClassName={assignmentBadgeStyles}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Visit Note</Label>
                                            <DebouncedInput 
                                                placeholder="Add specific details for this visit..." 
                                                value={visit.note || ''} 
                                                onSave={(val) => updateScheduleNote('siteVisits', visit.id, val)} 
                                                className="h-8" 
                                            />
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-muted-foreground text-center py-4 italic">No matching site visits.</p>
                            )}
                        </AccordionContent>
                    </AccordionItem>
                    
                    {/* Category: Projects */}
                    <AccordionItem value="projects" className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white mb-3">
                        <AccordionTrigger className="px-4 py-3 text-xs font-bold hover:no-underline bg-[#fafcfb] hover:bg-[#f2f7f4] text-[#2e5b3e] transition-colors border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded-lg bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                                <FolderKanban className="h-3.5 w-3.5 text-[#52ab76]"/>
                            </div>
                            <span className="text-sm font-bold text-gray-900">Project Work</span>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{projectsForSchedule.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-6 border-t">
                            <div className="relative w-full max-w-sm mb-4">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Filter projects or clients..."
                                    value={projectSearch}
                                    onChange={(e) => setProjectSearch(e.target.value)}
                                    className="pl-8 h-9 bg-[#fafcfb] border-gray-200 focus-visible:ring-[#52ab76]"
                                />
                            </div>

                            {projectsForSchedule && projectsForSchedule.length > 0 ? (
                                <Accordion type="multiple" value={projectAccordionValue} onValueChange={setProjectAccordionValue} className="space-y-3">
                                    {projectsForSchedule.map((project) => {
                                        const isMultiSite = !!project.allowMultipleSites;
                                        const scheduledSiteIds = Object.keys(scheduleForDate?.assignments?.projectSites || {}).filter(sid => 
                                            project.projectSites?.some(ps => ps.id === sid)
                                        );

                                        const siteOptions: OptionType[] = (project.projectSites || [])
                                            .filter(site => {
                                                const allSiteTasks = (site.workScopes || []).flatMap(ws => ws.tasks || []);
                                                const isSiteDone = allSiteTasks.length > 0 && allSiteTasks.every(t => t.status === 'Done');
                                                return !isSiteDone;
                                            })
                                            .map(s => ({ value: s.id, label: s.name }));
                                        
                                        const assignedCount = isMultiSite 
                                            ? scheduledSiteIds.reduce((acc, sid) => acc + (scheduledTasksByProject[sid]?.projectMembers.length || 0), 0)
                                            : (scheduledTasksByProject[project.id]?.projectMembers.length || 0);

                                        return (
                                            <AccordionItem key={project.id} value={project.id} className="rounded-xl border border-gray-100 bg-[#fafcfb]/60 shadow-2xs px-4 py-1 data-[state=open]:pb-4">
                                                <AccordionTrigger className="hover:no-underline py-3">
                                                    <div className="flex flex-1 items-center justify-between pr-4">
                                                        <div className="text-left">
                                                            <h3 className="font-headline text-base font-bold text-gray-900 leading-tight">{project.name}</h3>
                                                            <div className="flex items-center gap-1.5 text-[9px] font-black uppercase text-[#52ab76] tracking-widest mt-0.5">
                                                                <Building className="h-2.5 w-2.5" /> {project.clientName}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            {assignedCount > 0 && <Badge className="h-5 px-2 text-[9px] font-black bg-[#52ab76] text-white hover:bg-[#52ab76]">{assignedCount} Assigned</Badge>}
                                                            {isMultiSite && <Badge variant="outline" className="h-5 px-1.5 text-[9px] uppercase font-bold border-gray-200 text-gray-600">Partitioned</Badge>}
                                                        </div>
                                                    </div>
                                                </AccordionTrigger>
                                                <AccordionContent className="pt-2">
                                                    <div className="space-y-4 border-t border-dashed border-gray-200 pt-4">
                                                        {isMultiSite && (
                                                            <div className="flex items-center gap-3 bg-white p-2.5 rounded-xl border border-gray-100 shadow-2xs mb-2">
                                                                <Label className="text-[10px] font-black uppercase text-[#2e5b3e] whitespace-nowrap">Schedule Sites:</Label>
                                                                <MultiSelect
                                                                    options={siteOptions}
                                                                    selected={scheduledSiteIds}
                                                                    onChange={(newIds) => {
                                                                        const category = 'projectSites';
                                                                        newIds.forEach(sid => {
                                                                            if (!scheduledSiteIds.includes(sid)) {
                                                                                const existingStaff = scheduleForDate?.assignments?.[category]?.[sid] || [];
                                                                                updateScheduleAssignment(category, sid, existingStaff);
                                                                            }
                                                                        });
                                                                        scheduledSiteIds.forEach(sid => {
                                                                            if (!newIds.includes(sid)) {
                                                                                updateScheduleAssignment(category, sid, []);
                                                                            }
                                                                        });
                                                                    }}
                                                                    placeholder="Select active sites..."
                                                                    className="w-full"
                                                                    badgeClassName="bg-[#52ab76] text-white"
                                                                    disabled={showOnlyAssigned}
                                                                />
                                                            </div>
                                                        )}

                                                        <div className="space-y-4">
                                                            {!isMultiSite ? (
                                                                <div className="p-3.5 border border-gray-100 rounded-xl bg-white space-y-3 shadow-2xs">
                                                                    <div className="flex justify-between items-start gap-4">
                                                                        <div className="flex-1">
                                                                            <p className="text-[10px] font-black uppercase tracking-widest text-[#2e5b3e]">Standard Deployment</p>
                                                                        </div>
                                                                        <div className="w-28">
                                                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                                            <DebouncedInput 
                                                                                type="time" 
                                                                                value={scheduleForDate?.times?.projects?.[project.id] || ''} 
                                                                                onSave={(val) => updateScheduleTime('projects', project.id, val)} 
                                                                                className="h-8" 
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                    <div className="space-y-1">
                                                                        <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Staff Assignment</Label>
                                                                        <MultiSelect
                                                                            options={availableStaffOptions}
                                                                            selected={scheduledTasksByProject[project.id]?.projectMembers.map(m => m.uid) || []}
                                                                            onChange={(newIds) => handleProjectItemMembersChange(project.id, 'project', newIds)}
                                                                            placeholder="Select staff..."
                                                                            disabled={isUsersLoading}
                                                                            badgeClassName={assignmentBadgeStyles}
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1">
                                                                        <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Planning Note</Label>
                                                                        <DebouncedInput 
                                                                            placeholder="Instructions..." 
                                                                            value={scheduleForDate?.notes?.projects?.[project.id] || ''} 
                                                                            onSave={(val) => updateScheduleNote('projects', project.id, val)} 
                                                                            className="h-8" 
                                                                        />
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <div className="grid gap-3">
                                                                    {scheduledSiteIds.map(sid => {
                                                                        const site = project.projectSites?.find(ps => ps.id === sid);
                                                                        if (!site) return null;
                                                                        return (
                                                                            <div key={sid} className="p-3.5 border border-gray-100 rounded-xl bg-white space-y-3 relative group/site shadow-2xs">
                                                                                <div className="flex justify-between items-start gap-4">
                                                                                    <div className="flex-1">
                                                                                        <div className="flex items-center gap-2">
                                                                                            <LayoutGrid className="h-3 w-3 text-[#52ab76]" />
                                                                                            <p className="font-bold text-xs uppercase tracking-tight text-gray-900">{site.name}</p>
                                                                                        </div>
                                                                                    </div>
                                                                                    <div className="w-24">
                                                                                        <Label className="text-[8px] uppercase font-black text-muted-foreground mb-1 block">Time</Label>
                                                                                        <DebouncedInput 
                                                                                            type="time" 
                                                                                            value={scheduleForDate?.times?.projectSites?.[sid] || ''} 
                                                                                            onSave={(val) => updateScheduleTime('projectSites', sid, val)} 
                                                                                            className="h-7 text-xs" 
                                                                                        />
                                                                                    </div>
                                                                                    <Button 
                                                                                        variant="ghost" 
                                                                                        size="icon" 
                                                                                        className="h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover/site:opacity-100 transition-opacity z-10"
                                                                                        onClick={() => {
                                                                                            const scheduleRef = doc(firestore, 'schedules', date);
                                                                                            const assignments = { ...scheduleForDate?.assignments?.projectSites };
                                                                                            delete assignments[sid];
                                                                                            updateDocumentNonBlocking(scheduleRef, { 'assignments.projectSites': assignments });
                                                                                        }}
                                                                                        disabled={showOnlyAssigned}
                                                                                    >
                                                                                        <X className="h-3 w-3" />
                                                                                    </Button>
                                                                                </div>
                                                                                <div className="space-y-1">
                                                                                    <MultiSelect
                                                                                        options={availableStaffOptions}
                                                                                        selected={scheduledTasksByProject[sid]?.projectMembers.map(m => m.uid) || []}
                                                                                        onChange={(newIds) => handleProjectItemMembersChange(sid, 'site', newIds)}
                                                                                        placeholder="Assign team for this site..."
                                                                                        disabled={isUsersLoading}
                                                                                        badgeClassName={assignmentBadgeStyles}
                                                                                    />
                                                                                </div>
                                                                                <DebouncedInput 
                                                                                    placeholder="Site-specific note..." 
                                                                                    value={scheduleForDate?.notes?.projectSites?.[sid] || ''} 
                                                                                    onSave={(val) => updateScheduleNote('projectSites', sid, val)} 
                                                                                    className="h-7 text-[11px]" 
                                                                                />
                                                                            </div>
                                                                        )
                                                                    })}
                                                                    {scheduledSiteIds.length === 0 && (
                                                                        <div className="py-6 text-center border border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                                                                            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">No Sites Scheduled Today</p>
                                                                            <p className="text-[9px] mt-1 text-muted-foreground">Use the selector above to add buildings or phases.</p>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </AccordionContent>
                                            </AccordionItem>
                                        );
                                    })}
                                </Accordion>
                            ) : (
                                <p className="text-xs text-muted-foreground text-center py-4 italic">No matching projects found.</p>
                            )}
                        </AccordionContent>
                    </AccordionItem>

                    {/* Category: Tickets */}
                    <AccordionItem value="tickets" className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white mb-3">
                        <AccordionTrigger className="px-4 py-3 text-xs font-bold hover:no-underline bg-[#fafcfb] hover:bg-[#f2f7f4] text-[#2e5b3e] transition-colors border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded-lg bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                                <LifeBuoy className="h-3.5 w-3.5 text-[#52ab76]"/>
                            </div>
                            <span className="text-sm font-bold text-gray-900">Tickets</span>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{filteredTickets.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredTickets.length > 0 ? (
                                filteredTickets.map(ticket => (
                                    <div key={ticket.id} className="p-3.5 border border-gray-100 rounded-xl bg-[#fafcfb]/60 hover:bg-[#f2f7f4]/40 transition-colors space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <p className="font-bold text-sm leading-tight text-gray-900">
                                                    <Link href={`/tickets/${ticket.id}`} className="hover:underline">{ticket.title}</Link>
                                                </p>
                                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mt-0.5">{ticket.clientName}</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="flex-1 md:w-28">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={ticket.timeAtSite || ''} onSave={(val) => updateScheduleTime('tickets', ticket.id, val)} className="h-8" />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Assigned Staff</Label>
                                            <MultiSelect
                                                options={availableStaffOptions}
                                                selected={ticket.assignedToUids || []}
                                                onChange={(newIds) => handleTicketAssignmentChange(ticket.id, newIds)}
                                                placeholder="Select staff..."
                                                disabled={isUsersLoading}
                                                badgeClassName={assignmentBadgeStyles}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Ticket Note</Label>
                                            <DebouncedInput 
                                                placeholder="Add instructions for this ticket..." 
                                                value={ticket.note || ''} 
                                                onSave={(val) => updateScheduleNote('tickets', ticket.id, val)} 
                                                className="h-8" 
                                            />
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-muted-foreground text-center py-4 italic">No matching tickets.</p>
                            )}
                        </AccordionContent>
                    </AccordionItem>

                    {/* Category: Troubleshooting */}
                    <AccordionItem value="troubleshooting" className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white mb-3">
                        <AccordionTrigger className="px-4 py-3 text-xs font-bold hover:no-underline bg-[#fafcfb] hover:bg-[#f2f7f4] text-[#2e5b3e] transition-colors border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded-lg bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                                <ShieldQuestion className="h-3.5 w-3.5 text-[#52ab76]" />
                            </div>
                            <span className="text-sm font-bold text-gray-900">Troubleshooting</span>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{filteredTroubleshootings.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredTroubleshootings.length > 0 ? (
                            filteredTroubleshootings.map(session => (
                                <div key={session.id} className="p-3.5 border border-gray-100 rounded-xl bg-[#fafcfb]/60 hover:bg-[#f2f7f4]/40 transition-colors space-y-3">
                                    <div className="flex flex-col md:flex-row gap-3 items-start">
                                        <div className="flex-1">
                                            <p className="font-bold text-sm leading-tight text-gray-900">
                                                <Link href={`/troubleshooting/${session.id}/edit`} className="hover:underline">
                                                    {session.title}
                                                </Link>
                                            </p>
                                            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mt-0.5">{session.clientName || 'Internal'}</p>
                                        </div>
                                        <div className="flex gap-2 w-full md:w-auto">
                                            <div className="flex-1 md:w-28">
                                                <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                <DebouncedInput type="time" value={session.timeAtSite || ''} onSave={(val) => updateScheduleTime('troubleshootings', session.id, val)} className="h-8" />
                                            </div>
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Staff Assignment</Label>
                                        <MultiSelect
                                            options={availableStaffOptions}
                                            selected={session.members?.map((m: any) => m.uid) || []}
                                            onChange={(newMemberIds) => handleTroubleshootingMembersChange(session.id, newMemberIds)}
                                            placeholder="Select members..."
                                            disabled={isUsersLoading}
                                            badgeClassName={assignmentBadgeStyles}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Troubleshooting Note</Label>
                                        <DebouncedInput 
                                            placeholder="Specific instructions for this session..." 
                                            value={session.note || ''} 
                                            onSave={(val) => updateScheduleNote('troubleshootings', session.id, val)} 
                                            className="h-8" 
                                        />
                                    </div>
                                </div>
                            ))
                            ) : (
                            <p className="text-xs text-muted-foreground text-center py-4 italic">No matching sessions.</p>
                            )}
                        </AccordionContent>
                    </AccordionItem>

                    {/* Category: General Tasks */}
                    <AccordionItem value="general-tasks" className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white mb-3">
                        <AccordionTrigger className="px-4 py-3 text-xs font-bold hover:no-underline bg-[#fafcfb] hover:bg-[#f2f7f4] text-[#2e5b3e] transition-colors border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded-lg bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                                <ClipboardList className="h-3.5 w-3.5 text-[#52ab76]"/>
                            </div>
                            <span className="text-sm font-bold text-gray-900">General Tasks</span>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{filteredGeneralTasks.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredGeneralTasks.length > 0 ? (
                                filteredGeneralTasks.map(task => (
                                    <div key={task.id} className="p-3.5 border border-gray-100 rounded-xl bg-[#fafcfb]/60 hover:bg-[#f2f7f4]/40 transition-colors space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2">
                                                    <p className="font-bold text-sm leading-tight text-gray-900">{task.title}</p>
                                                    <Badge variant="outline" className="text-[8px] h-4 uppercase font-bold border-gray-200">{task.priority}</Badge>
                                                </div>
                                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mt-0.5">Internal Task</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="flex-1 md:w-28">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={task.timeAtSite || ''} onSave={(val) => updateScheduleTime('generalTasks', task.id, val)} className="h-8" />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Assigned Staff</Label>
                                            <MultiSelect
                                                options={availableStaffOptions}
                                                selected={task.assignedToUids || []}
                                                onChange={(newIds) => handleGeneralTaskAssignmentChange(task.id, newIds)}
                                                placeholder="Select staff..."
                                                disabled={isUsersLoading}
                                                badgeClassName={assignmentBadgeStyles}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Task Note</Label>
                                            <DebouncedInput 
                                                placeholder="Additional context for this task..." 
                                                value={task.note || ''} 
                                                onSave={(val) => updateScheduleNote('generalTasks', task.id, val)} 
                                                className="h-8" 
                                            />
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-muted-foreground text-center py-4 italic">No matching general tasks.</p>
                            )}
                        </AccordionContent>
                    </AccordionItem>

                    {/* Category: Inspections */}
                    <AccordionItem value="inspections" className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white mb-3">
                        <AccordionTrigger className="px-4 py-3 text-xs font-bold hover:no-underline bg-[#fafcfb] hover:bg-[#f2f7f4] text-[#2e5b3e] transition-colors border-b border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded-lg bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                                <ClipboardCheck className="h-3.5 w-3.5 text-[#52ab76]"/>
                            </div>
                            <span className="text-sm font-bold text-gray-900">Inspections</span>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{filteredInspections.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredInspections.length > 0 ? (
                                filteredInspections.map(inspection => (
                                    <div key={inspection.id} className="p-3.5 border border-gray-100 rounded-xl bg-[#fafcfb]/60 hover:bg-[#f2f7f4]/40 transition-colors space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <p className="font-bold text-sm leading-tight text-gray-900">{inspection.title}</p>
                                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mt-0.5">{inspection.siteName}</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="flex-1 md:w-28">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={inspection.timeAtSite || ''} onSave={(val) => updateScheduleTime('inspections', inspection.id, val)} className="h-8" />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Inspectors</Label>
                                            <MultiSelect
                                            options={availableStaffOptions}
                                            selected={inspection.inspectorUids || []}
                                            onChange={(newUids) => handleInspectionAssignmentChange(inspection.id, newUids)}
                                            placeholder="Select inspectors..."
                                            disabled={isUsersLoading}
                                            badgeClassName={assignmentBadgeStyles}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[9px] uppercase font-bold text-muted-foreground block">Inspection Note</Label>
                                            <DebouncedInput 
                                                placeholder="Specific audit focus or notes..." 
                                                value={inspection.note || ''} 
                                                onSave={(val) => updateScheduleNote('inspections', inspection.id, val)} 
                                                className="h-8" 
                                            />
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-muted-foreground text-center py-4 italic">No matching inspections.</p>
                            )}
                        </AccordionContent>
                    </AccordionItem>

                    </Accordion>
                </TabsContent>

                <TabsContent value="timeline" className="mt-0">
                    <div className="grid gap-4">
                        {activitiesByMember.filter(m => !inactiveUids.has(m.userId)).map(staff => (
                            <Card key={staff.userId} className="rounded-xl border border-gray-100 shadow-2xs overflow-hidden bg-white">
                                <CardHeader className="py-3 px-4 border-b border-gray-100 bg-[#fafcfb]">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-8 w-8 border border-emerald-200/60">
                                            <AvatarImage src={staff.photoURL || undefined} />
                                            <AvatarFallback className="bg-emerald-50 text-[#2e5b3e] font-bold text-xs">{staff.userName.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <CardTitle className="text-sm font-bold text-gray-900">{staff.userName}</CardTitle>
                                            <p className="text-[10px] text-[#52ab76] uppercase font-bold tracking-wider">Timeline Schedule</p>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-4 space-y-4">
                                    {staff.activities.length > 0 ? (
                                        <div className="relative pl-6 border-l-2 border-emerald-200/80 space-y-5 print:space-y-1">
                                            {staff.activities.map((activity, idx) => (
                                                <div key={idx} className="relative">
                                                    <div className="absolute -left-[31px] top-1 h-3.5 w-3.5 rounded-full border-2 border-[#52ab76] bg-white shadow-xs" />
                                                    <div className="flex flex-col gap-1">
                                                        <div className="flex items-center justify-between">
                                                            <Badge variant="outline" className="text-[9px] h-4 uppercase font-extrabold bg-emerald-50 text-[#2e5b3e] border-emerald-200/60">
                                                                {activity.type}
                                                            </Badge>
                                                            {activity.timeAtSite && (
                                                                <span className="text-xs font-bold text-[#52ab76] flex items-center gap-1">
                                                                    <Clock className="h-3 w-3" />
                                                                    {formatTime12h(activity.timeAtSite)}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="font-bold text-sm leading-tight text-gray-900 mt-1">{activity.title}</p>
                                                        {activity.note && (
                                                            <p className="text-xs text-muted-foreground italic mt-1 pl-2 border-l-2 border-gray-200">
                                                                {activity.note}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center py-6 border border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                                            <p className="text-xs text-muted-foreground italic">No specific activities assigned chronologically.</p>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        ))}
                        {activitiesByMember.filter(m => !inactiveUids.has(m.userId)).length === 0 && (
                            <div className="text-center py-12 border border-dashed border-gray-200 rounded-xl bg-gray-50/30">
                                <Users className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                                <p className="text-muted-foreground italic text-xs">No staff assigned to any activities yet.</p>
                            </div>
                        )}
                    </div>
                </TabsContent>

                <TabsContent value="workload" className="mt-0 space-y-3">
                    {staffUsers.map((u) => {
                        const memberActivity = staffingSummary.assigned.find(m => m.userId === u.uid);
                        const offEntry = staffingSummary.offDuty.find(o => o.userId === u.uid);
                        const taskCount = memberActivity?.activities.length || 0;
                        const loadPct = Math.min(100, taskCount * 33);
                        const loadBarColor = offEntry
                            ? 'bg-rose-400'
                            : taskCount >= 3
                            ? 'bg-amber-500'
                            : taskCount > 0
                            ? 'bg-[#52ab76]'
                            : 'bg-gray-200';
                        return (
                            <div key={u.uid} className="p-3.5 rounded-xl border border-gray-100 bg-[#fafcfb] hover:bg-white transition-colors space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <Avatar className="h-8 w-8 border border-emerald-200/60 shrink-0">
                                            <AvatarImage src={u.photoURL || undefined} />
                                            <AvatarFallback className="bg-emerald-50 text-[#2e5b3e] text-xs font-bold">
                                                {(u.displayName || u.email || 'U').charAt(0)}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-gray-900 truncate">{u.displayName || u.email}</p>
                                            <p className="text-[10px] text-gray-500 capitalize">{u.role}</p>
                                        </div>
                                    </div>
                                    {offEntry ? (
                                        <Badge variant="outline" className="text-[10px] font-extrabold bg-rose-50 text-rose-700 border-rose-200">
                                            {offEntry.status}
                                        </Badge>
                                    ) : taskCount > 0 ? (
                                        <Badge className={cn(
                                            "text-[10px] font-extrabold border",
                                            taskCount >= 3
                                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                                : "bg-emerald-50 text-[#2e5b3e] border-emerald-200"
                                        )}>
                                            {taskCount} {taskCount === 1 ? 'Task' : 'Tasks'}
                                        </Badge>
                                    ) : (
                                        <Badge variant="outline" className="text-[10px] font-bold text-gray-500 border-gray-200 bg-white">
                                            Available
                                        </Badge>
                                    )}
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
                                    <div className={cn("h-full rounded-full transition-all", loadBarColor)} style={{ width: offEntry ? '100%' : `${loadPct}%` }} />
                                </div>
                                {memberActivity && memberActivity.activities.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        {memberActivity.activities.map((act, idx) => (
                                            <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-gray-200 text-[10px] font-semibold text-gray-700">
                                                <span className="text-[#52ab76] font-extrabold uppercase">{act.type}</span>
                                                <span className="truncate max-w-[180px]">{act.title}</span>
                                                {act.timeAtSite && <span className="text-amber-600 font-bold">@{formatTime12h(act.timeAtSite)}</span>}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </TabsContent>
            </CardContent>
            <CardFooter className="justify-end gap-2.5 bg-[#fafcfb] border-t border-gray-100 py-3.5 px-4 sm:px-5">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleSaveOrUpdate(false)}
                disabled={!date || isLoading || isFinalizing}
                className="rounded-xl px-5 h-9 text-xs font-bold border-emerald-300 text-[#2e5b3e] hover:bg-emerald-50 transition-all"
              >
                <Check className="mr-1.5 h-3.5 w-3.5" />
                {isFinalizing ? 'Saving...' : 'Confirm'}
              </Button>
              <Button
                type="button"
                onClick={() => handleSaveOrUpdate(true)}
                disabled={!date || isLoading || isFinalizing}
                className="rounded-xl px-6 h-9 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all"
              >
                <BellRing className="mr-1.5 h-3.5 w-3.5" />
                {isFinalizing ? 'Saving & Notifying...' : (isEditing ? 'Confirm & Notify' : 'Save & Notify')}
              </Button>
            </CardFooter>
          </Tabs>
      </Card>
      </div>

      {/* Right Sticky Live Team Roster Sidebar (Desktop xl+) */}
      <aside className="hidden xl:block xl:col-span-4 xl:sticky xl:top-20 xl:self-start">
        <Card className="rounded-2xl border border-gray-100 shadow-sm overflow-hidden bg-white max-h-[calc(100vh-6rem)] flex flex-col">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-emerald-50 text-[#52ab76] flex items-center justify-center">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-sm font-black text-gray-900">Live Team Roster</CardTitle>
                  <CardDescription className="text-[11px]">{date ? format(new Date(`${date}T00:00:00`), 'EEE, MMM dd') : ''}</CardDescription>
                </div>
              </div>
              <Badge variant="outline" className="text-[10px] font-extrabold bg-emerald-50 text-[#2e5b3e] border-emerald-200">
                {scheduleInsights.utilizationPct}% Utilized
              </Badge>
            </div>

            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
              <Input
                placeholder="Filter staff by name..."
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                className="pl-8 h-8 rounded-lg text-xs bg-white border-gray-200"
              />
            </div>

            <div className="grid grid-cols-3 gap-1 bg-gray-100/80 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setRosterTab('available')}
                className={cn(
                  "py-1.5 rounded-lg text-[11px] font-bold transition-all",
                  rosterTab === 'available' ? "bg-white text-[#2e5b3e] shadow-2xs" : "text-gray-500 hover:text-gray-800"
                )}
              >
                Free ({staffingSummary.available.length})
              </button>
              <button
                type="button"
                onClick={() => setRosterTab('assigned')}
                className={cn(
                  "py-1.5 rounded-lg text-[11px] font-bold transition-all",
                  rosterTab === 'assigned' ? "bg-white text-[#2e5b3e] shadow-2xs" : "text-gray-500 hover:text-gray-800"
                )}
              >
                Assigned ({staffingSummary.assigned.length})
              </button>
              <button
                type="button"
                onClick={() => setRosterTab('off')}
                className={cn(
                  "py-1.5 rounded-lg text-[11px] font-bold transition-all",
                  rosterTab === 'off' ? "bg-white text-rose-700 shadow-2xs" : "text-gray-500 hover:text-gray-800"
                )}
              >
                Off ({staffingSummary.offDuty.length})
              </button>
            </div>
          </CardHeader>

          <ScrollArea className="h-[calc(100vh-310px)] min-h-[360px]">
            <div className="p-3.5 space-y-2">
              {rosterTab === 'available' && (
                <>
                  {staffingSummary.available
                    .filter(s => !rosterSearch.trim() || s.userName.toLowerCase().includes(rosterSearch.toLowerCase()))
                    .map(staff => (
                      <div key={staff.userId} className="flex items-center justify-between p-2.5 rounded-xl border border-gray-100 bg-[#fafcfb] hover:border-emerald-200 transition-colors">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="h-7 w-7 border border-gray-200 shrink-0">
                            <AvatarImage src={staff.photoURL || undefined} />
                            <AvatarFallback className="text-[10px] font-bold bg-emerald-50 text-[#2e5b3e]">{staff.userName.charAt(0)}</AvatarFallback>
                          </Avatar>
                          <span className="text-xs font-bold text-gray-800 truncate">{staff.userName}</span>
                        </div>
                        <Badge variant="outline" className="text-[9px] h-4.5 font-extrabold bg-emerald-50/70 text-[#2e5b3e] border-emerald-200 shrink-0">
                          Ready
                        </Badge>
                      </div>
                    ))}
                  {staffingSummary.available.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-8 italic">All deployable staff are assigned!</p>
                  )}
                </>
              )}

              {rosterTab === 'assigned' && (
                <>
                  {staffingSummary.assigned
                    .filter(s => !rosterSearch.trim() || s.userName.toLowerCase().includes(rosterSearch.toLowerCase()))
                    .map(staff => (
                      <div key={staff.userId} className="p-2.5 rounded-xl border border-gray-100 bg-white shadow-2xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar className="h-7 w-7 border border-emerald-200/60 shrink-0">
                              <AvatarImage src={staff.photoURL || undefined} />
                              <AvatarFallback className="bg-emerald-50 text-[#2e5b3e] text-[10px] font-bold">{staff.userName.charAt(0)}</AvatarFallback>
                            </Avatar>
                            <span className="text-xs font-bold text-gray-900 truncate">{staff.userName}</span>
                          </div>
                          <Badge className="text-[9px] h-4.5 bg-emerald-50 text-[#2e5b3e] border border-emerald-200 font-extrabold shrink-0">
                            {staff.activities.length}
                          </Badge>
                        </div>
                        <div className="pl-9 space-y-1">
                          {staff.activities.map((item, i) => (
                            <p key={i} className="text-[11px] leading-tight text-gray-600 truncate">
                              <span className="font-extrabold text-[#52ab76] uppercase text-[9px] mr-1">{item.type}</span>
                              {item.title}
                            </p>
                          ))}
                        </div>
                      </div>
                    ))}
                  {staffingSummary.assigned.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-8 italic">No staff assigned yet.</p>
                  )}
                </>
              )}

              {rosterTab === 'off' && (
                <>
                  {staffingSummary.offDuty
                    .filter(s => !rosterSearch.trim() || s.userName.toLowerCase().includes(rosterSearch.toLowerCase()))
                    .map(staff => (
                      <div key={staff.userId} className="flex items-center justify-between p-2.5 rounded-xl border border-rose-100 bg-rose-50/40">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="h-7 w-7 border border-rose-200 shrink-0">
                            <AvatarImage src={staff.photoURL || undefined} />
                            <AvatarFallback className="text-[10px] font-bold bg-rose-50 text-rose-700">{staff.userName.charAt(0)}</AvatarFallback>
                          </Avatar>
                          <span className="text-xs font-bold text-gray-800 truncate">{staff.userName}</span>
                        </div>
                        <Badge variant="outline" className="text-[9px] h-4.5 uppercase font-black bg-white text-rose-700 border-rose-200 shrink-0">
                          {staff.status}
                        </Badge>
                      </div>
                    ))}
                  {staffingSummary.offDuty.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-8 italic">Full team available.</p>
                  )}
                </>
              )}
            </div>
          </ScrollArea>
        </Card>
      </aside>
      </div>

      {/* Floating Staffing Summary Bubble (Tablet & Mobile only; Desktop uses Sticky Sidebar) */}
      <Sheet>
        <SheetTrigger asChild>
            <Button 
                size="lg" 
                className="xl:hidden fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-2xl z-50 p-0 group bg-[#52ab76] hover:bg-[#439663] text-white"
            >
                <div className="relative">
                    <Users className="h-6 w-6" />
                    {staffingSummary.assigned.length > 0 && (
                        <Badge className="absolute -top-3 -right-3 h-5 min-w-[1.25rem] flex items-center justify-center p-0 text-[10px] bg-white text-[#2e5b3e] border border-emerald-200 font-extrabold shadow-sm">
                            {staffingSummary.assigned.length}
                        </Badge>
                    )}
                </div>
                <span className="sr-only">Staffing Summary</span>
            </Button>
        </SheetTrigger>
        <SheetContent side="right" className="w-full sm:max-w-md p-0 overflow-hidden flex flex-col">
            <SheetHeader className="p-6 border-b border-gray-100 bg-[#fafcfb]">
                <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-xl bg-emerald-50 text-[#52ab76] flex items-center justify-center font-bold shrink-0">
                        <Users className="h-5 w-5 text-[#52ab76]" />
                    </div>
                    <div>
                        <SheetTitle className="text-xl font-bold text-gray-900">Staffing Summary</SheetTitle>
                        <SheetDescription className="text-xs text-gray-500">Operational overview for {format(new Date(date), 'MMM dd, yyyy')}</SheetDescription>
                    </div>
                </div>
            </SheetHeader>
            
            <ScrollArea className="flex-1">
                <div className="p-6 space-y-6">
                    {/* 1. Assigned Staff */}
                    <section className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xs font-black uppercase tracking-widest text-[#2e5b3e] flex items-center gap-2">
                                <UserCheck className="h-4 w-4 text-[#52ab76]" /> Assigned
                            </h3>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">{staffingSummary.assigned.length}</Badge>
                        </div>
                        <div className="space-y-3">
                            {staffingSummary.assigned.map(staff => (
                                <div key={staff.userId} className="p-3 border border-gray-100 rounded-xl bg-white shadow-2xs space-y-2">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-8 w-8 border border-emerald-200/50">
                                            <AvatarImage src={staff.photoURL || undefined} className="object-cover" />
                                            <AvatarFallback className="bg-emerald-50 text-[#2e5b3e] text-xs font-bold">{staff.userName.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <span className="font-bold text-xs bg-emerald-50 text-[#2e5b3e] px-2 py-0.5 rounded-md border border-emerald-200/50">{staff.userName}</span>
                                    </div>
                                    <div className="grid gap-1.5 pl-11">
                                        <ul className="space-y-2">
                                            {staff.activities.map((item, i) => (
                                                <li key={i} className="text-[11px] leading-tight flex flex-col">
                                                    <div className="flex items-center gap-2 mb-0.5">
                                                        <span className="text-[8px] font-black uppercase tracking-tighter text-[#52ab76]">{item.type}</span>
                                                        {item.timeAtSite && <span className="text-[9px] text-amber-600 font-black">@{formatTime12h(item.timeAtSite)}</span>}
                                                    </div>
                                                    <span className="font-bold text-gray-900">• {item.title}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            ))}
                            {staffingSummary.assigned.length === 0 && <p className="text-xs text-muted-foreground text-center py-4 italic border rounded-xl border-dashed border-gray-200">No staff assigned yet.</p>}
                        </div>
                    </section>

                    <Separator />

                    {/* 2. Off Duty Staff */}
                    <section className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xs font-black uppercase tracking-widest text-destructive flex items-center gap-2">
                                <Moon className="h-4 w-4" /> Off-Duty
                            </h3>
                            <Badge variant="outline" className="h-5 px-2 text-[10px] font-extrabold rounded-full border-destructive/30 text-destructive">{staffingSummary.offDuty.length}</Badge>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                            {staffingSummary.offDuty.map(staff => (
                                <div key={staff.userId} className="flex items-center justify-between p-2.5 border rounded-xl bg-destructive/5 border-destructive/10">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-7 w-7 border-destructive/20 border">
                                            <AvatarImage src={staff.photoURL || undefined} />
                                            <AvatarFallback className="text-[10px]">{staff.userName.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <span className="text-xs font-semibold">{staff.userName}</span>
                                    </div>
                                    <Badge variant="outline" className="text-[9px] h-4 uppercase font-black bg-white text-destructive border-destructive/30">
                                        {staff.status}
                                    </Badge>
                                </div>
                            ))}
                            {staffingSummary.offDuty.length === 0 && <p className="text-xs text-muted-foreground text-center py-2 opacity-50 italic">Full team available.</p>}
                        </div>
                    </section>

                    <Separator />

                    {/* 3. Available Staff */}
                    <section className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xs font-black uppercase tracking-widest text-gray-500 flex items-center gap-2">
                                <UserMinus className="h-4 w-4" /> Available
                            </h3>
                            <Badge variant="secondary" className="h-5 px-2 text-[10px] font-extrabold rounded-full">{staffingSummary.available.length}</Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                            {staffingSummary.available.map(staff => (
                                <div key={staff.userId} className="flex items-center gap-2 p-2 border border-gray-100 rounded-xl bg-[#fafcfb]">
                                    <Avatar className="h-6 w-6">
                                        <AvatarImage src={staff.photoURL || undefined} />
                                        <AvatarFallback className="text-[9px]">{staff.userName.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                    <span className="text-[11px] font-bold truncate text-gray-700">{staff.userName}</span>
                                </div>
                            ))}
                            {staffingSummary.available.length === 0 && <p className="col-span-2 text-xs text-muted-foreground text-center py-4 italic border rounded-xl border-dashed border-gray-200">All staff fully utilized.</p>}
                        </div>
                    </section>
                </div>
            </ScrollArea>
        </SheetContent>
      </Sheet>

      <LeaveSwapDialog open={showLeaveSwapModal} onOpenChange={setShowLeaveSwapModal} defaultOriginalDate={date} />
    </div>
  );
}

export default function CreateSchedulePage() {
  return (
    <Suspense fallback={<div className="p-6 text-center">Loading schedule...</div>}>
      <CreateScheduleContent />
    </Suspense>
  );
}

