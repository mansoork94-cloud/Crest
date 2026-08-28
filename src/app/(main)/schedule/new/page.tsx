'use client';

import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase, useAuth, setDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, deleteDoc } from 'firebase/firestore';
import type { Schedule, UserProfile, WorkLogUser, ProjectMember, PPMVisitMember, Project, UserDutyStatus } from '@/lib/types';
import { ArrowLeft, Wrench, CalendarPlus, MapPin, LifeBuoy, ClipboardList, ShieldQuestion, FolderKanban, Video, ClipboardCheck, Moon, RefreshCw, Replace, Info, Users, UserCheck, UserMinus, Search, Trash2, Clock, RotateCcw, ShieldAlert, Eraser, Building, Check, ChevronsUpDown, PlusCircle, X, LayoutGrid, Filter, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import { useProjects } from '@/context/projects-context';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { format } from 'date-fns';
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

export default function CreateSchedulePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const initialDate = searchParams.get('date');
  const [date, setDate] = useState(initialDate || new Date().toISOString().split('T')[0]);
  const firestore = useFirestore();
  const { profile } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [projectSearch, setProjectSearch] = useState('');
  const [activeView, setActiveView] = useState<'sites' | 'timeline'>('sites');
  const [includeAllRoles, setIncludeAllRoles] = useState(false);
  const [showOnlyAssigned, setShowOnlyAssigned] = useState(false);
  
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
    scheduleForDate,
    scheduledTasksByProject,
    activitiesByMember,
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
  const inactiveUids = useMemo(() => new Set([...offDayUids, ...dayInLieuUids, ...restDaySwapUids]), [offDayUids, dayInLieuUids, restDaySwapUids]);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => {
        const isActive = user.status === 'active';
        const isNotClient = user.role !== 'client';
        if (!includeAllRoles) {
            return isActive && user.role === 'project staff';
        }
        return isActive && isNotClient;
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
        if (u.dutyStatus === 'on-vacation') status = 'Vacation';
        else if (offDayUids.includes(u.uid)) status = 'Off Day';
        else if (dayInLieuUids.includes(u.uid)) status = 'Day in Lieu';
        else if (restDaySwapUids.includes(u.uid)) status = 'Rest Swap';
        return { userId: u.uid, userName: u.displayName || u.email || 'Unknown', photoURL: u.photoURL, status };
    });
    const available = staffUsers
        .filter(u => !['admin'].includes(u.role))
        .filter(u => !assignedUids.has(u.uid) && !allOffDutyUids.has(u.uid))
        .map(u => ({ userId: u.uid, userName: u.displayName || u.email || 'Unknown', photoURL: u.photoURL }));
    return { assigned, offDuty, available };
  }, [staffUsers, activitiesByMember, inactiveUids, vacationUids, offDayUids, dayInLieuUids, restDaySwapUids]);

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

    return keys;
  }, [filteredVisits, filteredMeetings, filteredSiteVisits, scheduledTasksByProject, filteredTickets, filteredTroubleshootings, filteredGeneralTasks, filteredInspections, scheduleForDate]);

  useEffect(() => {
    if (!isLoading && activeAssignedKeys.length > 0 && !hasInitializedAccordion.current) {
        setAccordionValue(activeAssignedKeys);
        
        // Also auto-expand assigned projects in the nested accordion
        const assignedProjects = projectsForSchedule
            .filter(p => {
                const hasProjectAssignment = scheduledTasksByProject[p.id]?.projectMembers?.length > 0;
                const hasSiteAssignment = p.projectSites?.some(s => scheduledTasksByProject[s.id]?.projectMembers?.length > 0);
                return hasProjectAssignment || hasSiteAssignment;
            })
            .map(p => p.id);
        setProjectAccordionValue(assignedProjects);

        hasInitializedAccordion.current = true;
    }
  }, [isLoading, activeAssignedKeys, projectsForSchedule, scheduledTasksByProject]);

  // Reset initialization tracker when date changes
  useEffect(() => {
      hasInitializedAccordion.current = false;
  }, [date]);

  const getBaseScheduleData = useCallback(() => {
    if (!profile) return null;
    const nowStr = new Date().toISOString();
    const baseData: any = {
        date,
        updatedAt: nowStr,
        createdBy: {
            uid: profile.uid,
            displayName: profile.displayName || profile.email,
        },
    };
    if (!scheduleForDate) {
        baseData.createdAt = nowStr;
    }
    return baseData;
  }, [profile, date, scheduleForDate]);

  const updateScheduleAssignment = (category: string, entityId: string, memberIds: string[]) => {
    if (!firestore || !profile || !date) return;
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
    if (!firestore || !profile || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    setDocumentNonBlocking(scheduleRef, { ...baseData, offDayUids: uids }, { merge: true });
  };

  const updateDayInLieuUids = (uids: string[]) => {
    if (!firestore || !profile || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    setDocumentNonBlocking(scheduleRef, { ...baseData, dayInLieuUids: uids }, { merge: true });
  };

  const updateRestDaySwapUids = (uids: string[]) => {
    if (!firestore || !profile || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    setDocumentNonBlocking(scheduleRef, { ...baseData, restDaySwapUids: uids }, { merge: true });
  };

  const updateOffDayNote = (note: string) => {
    if (!firestore || !profile || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    const baseData = getBaseScheduleData();
    if (!baseData) return;
    setDocumentNonBlocking(scheduleRef, { ...baseData, offDayNote: note }, { merge: true });
  };

  const updateScheduleTime = (category: string, entityId: string, timeAtSite: string) => {
    if (!firestore || !profile || !date) return;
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
    if (!firestore || !profile || !date) return;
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
    if (!firestore || !profile || !date) return;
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
    if (!firestore || !date) return;
    const scheduleRef = doc(firestore, 'schedules', date);
    try {
        await deleteDoc(scheduleRef);
        toast({ title: 'Assignments Cleared', description: `All planning for ${date} has been reset.` });
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  const handleSaveOrUpdate = () => {
    if (!date) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a date.' });
      return;
    }
    toast({ title: 'Schedule Finalized', description: `All assignments for ${date} have been confirmed.` });
    router.push('/schedule');
  };

  const assignmentBadgeStyles = "bg-primary/20 text-primary border-primary/30 hover:bg-primary/30 font-bold";

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12 relative">
      <Button variant="ghost" asChild className="mb-2">
        <Link href="/schedule">
          <ArrowLeft />
          Back to Schedule
        </Link>
      </Button>
      <Card className="shadow-sm">
        <CardHeader className="pb-4 border-b">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-headline font-bold text-foreground">{isEditing ? 'Daily Staff Plan' : 'New Schedule Plan'}</CardTitle>
              <CardDescription>
                {isEditing ? `Managing operational plan for ${date}.` : 'Select a date to begin planning assignments.'}
              </CardDescription>
            </div>
            <div className="flex items-center gap-4">
                <div className="relative w-full md:w-64">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search items..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-8 h-9"
                    />
                </div>
                <div className="grid gap-1.5 w-full md:w-auto">
                    <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} className="h-9 font-medium" />
                </div>
                <LiveClock />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
            
            {/* MANAGEMENT TOOLBAR */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 border rounded-xl bg-muted/20 border-primary/10 shadow-inner mb-6">
                <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                        <ShieldAlert className="h-4 w-4 text-primary opacity-50" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Operational Configuration</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-6 mt-1">
                        <div className="flex items-center space-x-2">
                            <Switch id="include-all-roles" checked={includeAllRoles} onCheckedChange={setIncludeAllRoles} />
                            <Label htmlFor="include-all-roles" className="text-xs font-bold cursor-pointer">Include All Roles</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                            <Switch id="show-only-assigned" checked={showOnlyAssigned} onCheckedChange={setShowOnlyAssigned} />
                            <Label htmlFor="show-only-assigned" className="text-xs font-bold cursor-pointer flex items-center gap-1.5">
                                <Filter className="h-3 w-3" /> Show Only Assigned
                            </Label>
                        </div>
                    </div>
                </div>
                
                <div className="flex flex-wrap items-center gap-2">
                    {date && (
                        <>
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-9 px-4 border-primary/20 text-primary bg-background hover:bg-primary/5 font-bold shadow-sm">
                                        <RotateCcw className="h-4 w-4 mr-2" />
                                        Revert to Defaults
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogTitle>Reset Staff Assignments?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        This will clear all manual personnel overrides for {date}. 
                                        Every project, visit, and ticket will revert back to its pre-assigned technical team. 
                                        Notes and scheduled times will be preserved.
                                    </AlertDialogDescription>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={handleResetStaffToDefaults} className="font-bold">Reset Staffing</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>

                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-9 px-4 border-destructive/20 text-destructive bg-background hover:bg-destructive/5 font-bold shadow-sm">
                                        <Eraser className="h-4 w-4 mr-2" />
                                        Wipe All Staff
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogTitle>Clear All Staff Assignments?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        This will set every scheduled item for {date} to "Unassigned". 
                                        It clears both manual overrides AND ignores pre-assigned defaults for this specific date.
                                    </AlertDialogDescription>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={handleWipeAllStaffAssignments} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 font-bold">Wipe Staffing</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </>
                    )}
                    
                    {isEditing && (
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="sm" className="h-9 px-4 text-destructive hover:text-destructive hover:bg-destructive/10 font-bold">
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Clear Daily Plan
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogTitle>Wipe Daily Plan?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    This will permanently delete all assignments, notes, times, and off-day data for {date}. 
                                    This action cannot be undone.
                                </AlertDialogDescription>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={handleClearAllAssignments} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 font-bold">
                                        Clear Everything
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                </div>
            </div>

            <Tabs value={activeView} onValueChange={(v: any) => setActiveView(v)}>
                <div className="flex justify-between items-center mb-4">
                    <TabsList className="bg-muted p-1">
                        <TabsTrigger value="sites" className="flex items-center gap-2 data-[state=active]:bg-background">
                            <LayoutGrid className="h-4 w-4" />
                            Site Assignments
                        </TabsTrigger>
                        <TabsTrigger value="timeline" className="flex items-center gap-2 data-[state=active]:bg-background">
                            <Clock className="h-4 w-4" />
                            Staff Timelines
                        </TabsTrigger>
                    </TabsList>
                </div>

                <TabsContent value="sites">
                    <Accordion type="multiple" value={accordionValue} onValueChange={setAccordionValue} className="w-full space-y-4">
                    {/* Off Day Section */}
                    <AccordionItem value="off-day" className="border rounded-lg overflow-hidden bg-card">
                        <AccordionTrigger className="px-4 py-3 text-sm font-bold hover:no-underline bg-muted/30 text-primary">
                        <div className="flex items-center gap-3">
                            <Moon className="h-4 w-4 text-primary"/>
                            <span>Absence & Day Swaps</span>
                            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{ (scheduleForDate?.offDayUids?.length || 0) + (scheduleForDate?.dayInLieuUids?.length || 0) + (scheduleForDate?.restDaySwapUids?.length || 0) }</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-6 border-t">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="space-y-1.5">
                                <Label className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1.5">
                                    <Moon className="h-3 w-3" /> Staff on Off-Day
                                </Label>
                                <MultiSelect
                                options={staffUserOptions}
                                selected={scheduleForDate?.offDayUids || []}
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
                                options={staffUserOptions}
                                selected={scheduleForDate?.dayInLieuUids || []}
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
                                options={staffUserOptions}
                                selected={scheduleForDate?.restDaySwapUids || []}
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

                    {/* Category: PPM Visits */}
                    <AccordionItem value="ppm-visits" className="border rounded-lg overflow-hidden bg-card">
                        <AccordionTrigger className="px-4 py-3 text-sm font-bold hover:no-underline bg-muted/30 text-primary">
                        <div className="flex items-center gap-3">
                            <Wrench className="h-4 w-4 text-primary"/>
                            <span>PPM Visits</span>
                            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{filteredVisits.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredVisits.length > 0 ? (
                                filteredVisits.map(visit => (
                                    <div key={visit.id} className="p-3 border rounded-md bg-muted/10 space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <p className="font-bold text-sm leading-tight">{visit.clientName}: {visit.title}</p>
                                                <p className="text-[10px] text-muted-foreground uppercase mt-0.5">AMC Service</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="flex-1 md:w-28">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={visit.timeAtSite || ''} onSave={(val) => updateScheduleTime('ppmVisits', visit.id, val)} className="h-8" />
                                                </div>
                                                <div className="flex-1 md:w-36">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Date</Label>
                                                    <Input type="date" value={visit.scheduledDate} onChange={(e) => handlePpmVisitDateChange(visit.amcId, visit.id, e.target.value)} className="h-8" />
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
                    <AccordionItem value="meetings" className="border rounded-lg overflow-hidden bg-card">
                        <AccordionTrigger className="px-4 py-3 text-sm font-bold hover:no-underline bg-muted/30 text-primary">
                        <div className="flex items-center gap-3">
                            <Video className="h-4 w-4 text-primary"/>
                            <span>Meetings & Appointments</span>
                            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{filteredMeetings.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredMeetings.length > 0 ? (
                                filteredMeetings.map(meeting => (
                                    <div key={meeting.id} className="p-3 border rounded-md bg-muted/10 space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <p className="font-bold text-sm leading-tight">
                                                    <Link href={meeting.id.startsWith('meeting') ? `/meeting/${meeting.id}/edit` : `/appointment/${meeting.id}/edit`} className="hover:underline">
                                                        {meeting.title}
                                                    </Link>
                                                </p>
                                                <p className="text-[10px] text-muted-foreground uppercase mt-0.5">{meeting.clientName || 'Internal'}</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="flex-1 md:w-28">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={meeting.timeAtSite || ''} onSave={(val) => updateScheduleTime('meetings', meeting.id, val)} className="h-8" />
                                                </div>
                                                <div className="flex-1 md:w-36">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Date</Label>
                                                    <Input type="date" value={meeting.date} onChange={(e) => handleMeetingDateChange(meeting.id, e.target.value)} className="h-8" />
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
                    <AccordionItem value="site-visits" className="border rounded-lg overflow-hidden bg-card">
                        <AccordionTrigger className="px-4 py-3 text-sm font-bold hover:no-underline bg-muted/30 text-primary">
                        <div className="flex items-center gap-3">
                            <MapPin className="h-4 w-4 text-primary"/>
                            <span>Site Visits</span>
                            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{filteredSiteVisits.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredSiteVisits.length > 0 ? (
                                filteredSiteVisits.map(visit => (
                                    <div key={visit.id} className="p-3 border rounded-md bg-muted/10 space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <p className="font-bold text-sm leading-tight">
                                                    <Link href={`/site-visit/${visit.id}/edit`} className="hover:underline">
                                                        {visit.title}
                                                    </Link>
                                                </p>
                                                <p className="text-[10px] text-muted-foreground uppercase mt-0.5">{visit.clientName || 'Internal'}</p>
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
                    <AccordionItem value="projects" className="border rounded-lg overflow-hidden bg-card">
                        <AccordionTrigger className="px-4 py-3 text-sm font-bold hover:no-underline bg-muted/30 text-primary">
                        <div className="flex items-center gap-3">
                            <FolderKanban className="h-4 w-4 text-primary"/>
                            <span>Project Work</span>
                            <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">{projectsForSchedule.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-6 border-t">
                            <div className="relative w-full max-w-sm mb-4">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Filter projects or clients..."
                                    value={projectSearch}
                                    onChange={(e) => setProjectSearch(e.target.value)}
                                    className="pl-8 h-9 bg-background"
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
                                            <AccordionItem key={project.id} value={project.id} className="border rounded-xl bg-card shadow-sm px-4 py-1 data-[state=open]:pb-4">
                                                <AccordionTrigger className="hover:no-underline py-3">
                                                    <div className="flex flex-1 items-center justify-between pr-4">
                                                        <div className="text-left">
                                                            <h3 className="font-headline text-base font-bold text-foreground leading-tight">{project.name}</h3>
                                                            <div className="flex items-center gap-1.5 text-[9px] font-black uppercase text-primary tracking-widest mt-0.5">
                                                                <Building className="h-2.5 w-2.5" /> {project.clientName}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            {assignedCount > 0 && <Badge variant="default" className="h-5 px-1.5 text-[9px] font-black">{assignedCount} Assigned</Badge>}
                                                            {isMultiSite && <Badge variant="outline" className="h-5 px-1.5 text-[9px] uppercase font-bold opacity-60">Partitioned</Badge>}
                                                        </div>
                                                    </div>
                                                </AccordionTrigger>
                                                <AccordionContent className="pt-2">
                                                    <div className="space-y-4 border-t border-dashed pt-4">
                                                        {isMultiSite && (
                                                            <div className="flex items-center gap-3 bg-muted/50 p-2 rounded-lg border mb-2">
                                                                <Label className="text-[10px] font-black uppercase text-muted-foreground whitespace-nowrap">Schedule Sites:</Label>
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
                                                                    badgeClassName="bg-primary text-primary-foreground"
                                                                    disabled={showOnlyAssigned}
                                                                />
                                                            </div>
                                                        )}

                                                        <div className="space-y-4">
                                                            {!isMultiSite ? (
                                                                <div className="p-3 border rounded-lg bg-muted/10 space-y-3">
                                                                    <div className="flex justify-between items-start gap-4">
                                                                        <div className="flex-1">
                                                                            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Standard Deployment</p>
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
                                                                            <div key={sid} className="p-3 border rounded-lg bg-muted/5 space-y-3 relative group/site">
                                                                                <div className="flex justify-between items-start gap-4">
                                                                                    <div className="flex-1">
                                                                                        <div className="flex items-center gap-2">
                                                                                            <LayoutGrid className="h-3 w-3 text-primary" />
                                                                                            <p className="font-black text-xs uppercase tracking-tight">{site.name}</p>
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
                                                                        <div className="py-6 text-center border border-dashed rounded-lg opacity-40">
                                                                            <p className="text-[10px] font-bold uppercase tracking-widest">No Sites Scheduled Today</p>
                                                                            <p className="text-[9px] mt-1">Use the selector above to add buildings or phases.</p>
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
                    <AccordionItem value="tickets" className="border rounded-lg overflow-hidden bg-card">
                        <AccordionTrigger className="px-4 py-3 text-sm font-bold hover:no-underline bg-muted/30 text-primary">
                        <div className="flex items-center gap-3">
                            <LifeBuoy className="h-4 w-4 text-primary"/>
                            <span>Tickets</span>
                            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{filteredTickets.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredTickets.length > 0 ? (
                                filteredTickets.map(ticket => (
                                    <div key={ticket.id} className="p-3 border rounded-md bg-muted/10 space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <p className="font-bold text-sm leading-tight">
                                                    <Link href={`/tickets/${ticket.id}`} className="hover:underline">{ticket.title}</Link>
                                                </p>
                                                <p className="text-[10px] text-muted-foreground uppercase mt-0.5">{ticket.clientName}</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="flex-1 md:w-28">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={ticket.timeAtSite || ''} onSave={(val) => updateScheduleTime('tickets', ticket.id, val)} className="h-8" />
                                                </div>
                                                <div className="flex-1 md:w-36">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Scheduled Date</Label>
                                                    <Input type="date" value={ticket.scheduledDate || ''} onChange={(e) => handleTicketDateChange(ticket.id, e.target.value)} className="h-8" />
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
                    <AccordionItem value="troubleshooting" className="border rounded-lg overflow-hidden bg-card">
                        <AccordionTrigger className="px-4 py-3 text-sm font-bold hover:no-underline bg-muted/30 text-primary">
                        <div className="flex items-center gap-3">
                            <ShieldQuestion className="h-4 w-4 text-primary" />
                            <span>Troubleshooting</span>
                            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{filteredTroubleshootings.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredTroubleshootings.length > 0 ? (
                            filteredTroubleshootings.map(session => (
                                <div key={session.id} className="p-3 border rounded-md bg-muted/10 space-y-3">
                                    <div className="flex flex-col md:flex-row gap-3 items-start">
                                        <div className="flex-1">
                                            <p className="font-bold text-sm leading-tight">
                                                <Link href={`/troubleshooting/${session.id}/edit`} className="hover:underline">
                                                    {session.title}
                                                </Link>
                                            </p>
                                            <p className="text-[10px] text-muted-foreground uppercase mt-0.5">{session.clientName || 'Internal'}</p>
                                        </div>
                                        <div className="flex gap-2 w-full md:w-auto">
                                            <div className="flex-1 md:w-28">
                                                <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                <DebouncedInput type="time" value={session.timeAtSite || ''} onSave={(val) => updateScheduleTime('troubleshootings', session.id, val)} className="h-8" />
                                            </div>
                                            <div className="flex-1 md:w-36">
                                                <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Scheduled Date</Label>
                                                <Input type="date" value={session.date} onChange={(e) => handleTroubleshootingDateChange(session.id, e.target.value)} className="h-8" />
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
                    <AccordionItem value="general-tasks" className="border rounded-lg overflow-hidden bg-card">
                        <AccordionTrigger className="px-4 py-3 text-sm font-bold hover:no-underline bg-muted/30 text-primary">
                        <div className="flex items-center gap-3">
                            <ClipboardList className="h-4 w-4 text-primary"/>
                            <span>General Tasks</span>
                            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{filteredGeneralTasks.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredGeneralTasks.length > 0 ? (
                                filteredGeneralTasks.map(task => (
                                    <div key={task.id} className="p-3 border rounded-md bg-muted/10 space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2">
                                                    <p className="font-bold text-sm leading-tight">{task.title}</p>
                                                    <Badge variant="outline" className="text-[8px] h-4 uppercase">{task.priority}</Badge>
                                                </div>
                                                <p className="text-[10px] text-muted-foreground uppercase mt-0.5">Internal Task</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="flex-1 md:w-28">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={task.timeAtSite || ''} onSave={(val) => updateScheduleTime('generalTasks', task.id, val)} className="h-8" />
                                                </div>
                                                <div className="flex-1 md:w-36">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Due Date</Label>
                                                    <Input type="date" value={task.dueDate} onChange={(e) => handleGeneralTaskDateChange(task.id, e.target.value)} className="h-8" />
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
                    <AccordionItem value="inspections" className="border rounded-lg overflow-hidden bg-card">
                        <AccordionTrigger className="px-4 py-3 text-sm font-bold hover:no-underline bg-muted/30 text-primary">
                        <div className="flex items-center gap-3">
                            <ClipboardCheck className="h-4 w-4 text-primary"/>
                            <span>Inspections</span>
                            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{filteredInspections.length}</Badge>
                        </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 py-4 space-y-4 border-t">
                            {filteredInspections.length > 0 ? (
                                filteredInspections.map(inspection => (
                                    <div key={inspection.id} className="p-3 border rounded-md bg-muted/10 space-y-3">
                                        <div className="flex flex-col md:flex-row gap-3 items-start">
                                            <div className="flex-1">
                                                <p className="font-bold text-sm leading-tight">{inspection.title}</p>
                                                <p className="text-[10px] text-muted-foreground uppercase mt-0.5">{inspection.siteName}</p>
                                            </div>
                                            <div className="flex gap-2 w-full md:w-auto">
                                                <div className="flex-1 md:w-28">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Time at Site</Label>
                                                    <DebouncedInput type="time" value={inspection.timeAtSite || ''} onSave={(val) => updateScheduleTime('inspections', inspection.id, val)} className="h-8" />
                                                </div>
                                                <div className="flex-1 md:w-36">
                                                    <Label className="text-[9px] uppercase font-bold text-muted-foreground mb-1 block">Date</Label>
                                                    <Input type="date" value={inspection.date || ''} onChange={(e) => handleInspectionDateChange(inspection.id, e.target.value)} className="h-8" />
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
                    <div className="grid gap-6">
                        {activitiesByMember.filter(m => !inactiveUids.has(m.userId)).map(staff => (
                            <Card key={staff.userId} className="border shadow-none bg-muted/5">
                                <CardHeader className="py-3 px-4 border-b bg-muted/20">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-8 w-8 border">
                                            <AvatarImage src={staff.photoURL || undefined} />
                                            <AvatarFallback>{staff.userName.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <CardTitle className="text-sm font-bold">{staff.userName}</CardTitle>
                                            <p className="text-[10px] text-muted-foreground uppercase font-medium">Timeline View</p>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-4 space-y-4">
                                    {staff.activities.length > 0 ? (
                                        <div className="relative pl-6 border-l-2 border-primary/20 space-y-6 print:space-y-1">
                                            {staff.activities.map((activity, idx) => (
                                                <div key={idx} className="relative">
                                                    <div className="absolute -left-[31px] top-1 h-4 w-4 rounded-full border-2 border-primary bg-background shadow-sm" />
                                                    <div className="flex flex-col gap-1">
                                                        <div className="flex items-center justify-between">
                                                            <Badge variant="outline" className="text-[9px] h-4 uppercase font-black bg-primary/10 text-primary border-primary/10">
                                                                {activity.type}
                                                            </Badge>
                                                            {activity.timeAtSite && (
                                                                <span className="text-xs font-bold text-destructive">
                                                                    <Clock className="inline h-3 w-3 mr-1" />
                                                                    {formatTime12h(activity.timeAtSite)}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="font-bold text-sm leading-tight mt-1">{activity.title}</p>
                                                        {activity.note && (
                                                            <p className="text-xs text-muted-foreground italic mt-1 pl-2 border-l-2 border-muted-foreground/20">
                                                                {activity.note}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center py-6 border border-dashed rounded bg-background">
                                            <p className="text-xs text-muted-foreground italic">No specific activities assigned chronologically.</p>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        ))}
                        {activitiesByMember.filter(m => !inactiveUids.has(m.userId)).length === 0 && (
                            <div className="text-center py-12 border border-dashed rounded-lg">
                                <Users className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                                <p className="text-muted-foreground italic">No staff assigned to any activities yet.</p>
                            </div>
                        )}
                    </div>
                </TabsContent>
            </Tabs>
        </CardContent>
        <CardFooter className="justify-end bg-muted/10 border-t py-4">
          <Button onClick={handleSaveOrUpdate} disabled={!date || isLoading} className="w-full md:w-auto">
            {isEditing ? 'Confirm Staff Plan' : 'Save Daily Plan'}
          </Button>
        </CardFooter>
      </Card>

      {/* Floating Staffing Summary Bubble */}
      <Sheet>
        <SheetTrigger asChild>
            <Button 
                size="lg" 
                className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-2xl z-50 p-0 group"
                variant="default"
            >
                <div className="relative">
                    <Users className="h-6 w-6" />
                    {staffingSummary.assigned.length > 0 && (
                        <Badge className="absolute -top-3 -right-3 h-5 min-w-[1.25rem] flex items-center justify-center p-0 text-[10px] bg-white text-primary border-primary">
                            {staffingSummary.assigned.length}
                        </Badge>
                    )}
                </div>
                <span className="sr-only">Staffing Summary</span>
            </Button>
        </SheetTrigger>
        <SheetContent side="right" className="w-full sm:max-w-md p-0 overflow-hidden flex flex-col">
            <SheetHeader className="p-6 border-b bg-primary/5">
                <div className="flex items-center gap-3">
                    <Users className="h-6 w-6 text-primary" />
                    <div>
                        <SheetTitle className="text-xl">Staffing Summary</SheetTitle>
                        <SheetDescription>Operational overview for {format(new Date(date), 'MMM dd, yyyy')}</SheetDescription>
                    </div>
                </div>
            </SheetHeader>
            
            <ScrollArea className="flex-1">
                <div className="p-6 space-y-8">
                    {/* 1. Assigned Staff */}
                    <section className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-black uppercase tracking-widest text-primary flex items-center gap-2">
                                <UserCheck className="h-4 w-4" /> Assigned
                            </h3>
                            <Badge variant="secondary" className="h-5">{staffingSummary.assigned.length}</Badge>
                        </div>
                        <div className="space-y-3">
                            {staffingSummary.assigned.map(staff => (
                                <div key={staff.userId} className="p-3 border rounded-lg bg-card shadow-sm space-y-2">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-8 w-8">
                                            <AvatarImage src={staff.photoURL || undefined} className="object-cover" />
                                            <AvatarFallback>{staff.userName.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <span className="font-bold text-sm bg-primary/10 text-primary px-2 py-0.5 rounded">{staff.userName}</span>
                                    </div>
                                    <div className="grid gap-1.5 pl-11">
                                        <ul className="space-y-2">
                                            {staff.activities.map((item, i) => (
                                                <li key={i} className="text-[11px] leading-tight flex flex-col">
                                                    <div className="flex items-center gap-2 mb-0.5">
                                                        <span className="text-[8px] font-black uppercase tracking-tighter text-muted-foreground/60">{item.type}</span>
                                                        {item.timeAtSite && <span className="text-[9px] text-destructive font-black">@{formatTime12h(item.timeAtSite)}</span>}
                                                    </div>
                                                    <span className="font-bold text-foreground/90">• {item.title}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            ))}
                            {staffingSummary.assigned.length === 0 && <p className="text-xs text-muted-foreground text-center py-4 italic border rounded-lg border-dashed">No staff assigned yet.</p>}
                        </div>
                    </section>

                    <Separator />

                    {/* 2. Off Duty Staff */}
                    <section className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-black uppercase tracking-widest text-destructive flex items-center gap-2">
                                <Moon className="h-4 w-4" /> Off-Duty
                            </h3>
                            <Badge variant="outline" className="h-5 border-destructive text-destructive">{staffingSummary.offDuty.length}</Badge>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                            {staffingSummary.offDuty.map(staff => (
                                <div key={staff.userId} className="flex items-center justify-between p-2.5 border rounded-md bg-destructive/5 border-destructive/10">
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
                            <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                <UserMinus className="h-4 w-4" /> Available
                            </h3>
                            <Badge variant="secondary" className="h-5">{staffingSummary.available.length}</Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            {staffingSummary.available.map(staff => (
                                <div key={staff.userId} className="flex items-center gap-2 p-2 border rounded-md bg-muted/30">
                                    <Avatar className="h-6 w-6">
                                        <AvatarImage src={staff.photoURL || undefined} />
                                        <AvatarFallback className="text-[9px]">{staff.userName.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                    <span className="text-[11px] font-medium truncate bg-primary/10 text-primary px-1 rounded">{staff.userName}</span>
                                </div>
                            ))}
                            {staffingSummary.available.length === 0 && <p className="col-span-2 text-xs text-muted-foreground text-center py-4 italic border rounded-lg border-dashed">All staff fully utilized.</p>}
                        </div>
                    </section>
                </div>
            </ScrollArea>
        </SheetContent>
      </Sheet>
    </div>
  );
}
