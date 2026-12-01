'use client';
import { apiFetch } from '@/lib/api-client';

import { useEffect, useState, ChangeEvent, useMemo, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, updateDoc, collection } from 'firebase/firestore';
import type { UserProfile, UserRole, UserStatus, UserGender, UserJobType, UserJobTitle, Client, Project, ProjectMember, UserDutyStatus, AMC, Troubleshooting, GeneralTask, Inspection, PointWeights, PPMReport, SiteVisit } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown, Clock, Calendar, FileImage, Trash2, Camera, Loader2, UserX, UserMinus, Trophy, Zap, BellRing, TrendingUp, KeyRound, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { useProjects } from '@/context/projects-context';
import { MultiSelect } from '@/components/ui/multi-select';
import { Switch } from '@/components/ui/switch';
import { sendNotification } from '@/app/notifications/actions';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { format, startOfMonth, endOfDay, isWithinInterval, startOfDay } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const roles: UserRole[] = ['admin', 'manager', 'project staff', 'sales', 'client', 'office-staff'];
const statuses: UserStatus[] = ['active', 'disabled', 'inactive'];
const genders: UserGender[] = ['Male', 'Female', 'Other', 'Prefer not to say'];
const jobTypes: UserJobType[] = ['Full-time', 'Part-time', 'Contract', 'Resigned', 'Terminated'];
const jobTitles: UserJobTitle[] = ['Project Manager', 'Engineer', 'Designer', 'Technician', 'Accountant', 'Supervisor'];

export default function EditUserPage() {
  const { profile: currentUserProfile, isLoading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ userId: string }>();
  const userId = params.userId;
  const { toast } = useToast();

  const { projects, isLoading: isProjectsLoading, updateProject } = useProjects();
  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !userId) return null;
    return doc(firestore, 'users', userId);
  }, [firestore, userId]);
  const { data: userToEdit, isLoading: isUserLoading } = useDoc<UserProfile>(userDocRef);

  // COLLECTIONS FOR POINT CALCULATION
  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs } = useCollection<AMC>(amcsCollection);

  const troubleshootingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
  const { data: troubleshootings } = useCollection<Troubleshooting>(troubleshootingsCollection);

  const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
  const { data: generalTasks } = useCollection<GeneralTask>(generalTasksCollection);

  const inspectionsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'inspections') : null), [firestore]);
  const { data: inspections } = useCollection<Inspection>(inspectionsCollection);

  const reportsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'ppm-reports') : null), [firestore]);
  const { data: ppmReports } = useCollection<PPMReport>(reportsCollection);

  const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
  const { data: siteVisits } = useCollection<SiteVisit>(siteVisitsCollection);

  const weightsRef = useMemoFirebase(() => (firestore ? doc(firestore, 'pointWeights', 'main') : null), [firestore]);
  const { data: weights } = useDoc<PointWeights>(weightsRef);

  const isPointsEnabled = weights?.isEnabled ?? true;

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [signatureURL, setSignatureURL] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [staffId, setStaffId] = useState('');
  const [emiratesId, setEmiratesId] = useState('');
  const [jobTitle, setJobTitle] = useState<UserJobTitle | ''>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<UserGender | ''>('');
  const [jobType, setJobType] = useState<UserJobType | ''>('');
  const [joinDate, setJoinDate] = useState('');
  const [role, setRole] = useState<UserRole>('sales');
  const [status, setStatus] = useState<UserStatus>('active');
  const [dutyStatus, setDutyStatus] = useState<UserDutyStatus>('on-duty');
  const [clientId, setClientId] = useState('');
  const [clientIds, setClientIds] = useState<string[]>([]);
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [showResignConfirm, setShowResignConfirm] = useState(false);
  const [showTerminateConfirm, setShowTerminateConfirm] = useState(false);

  // Admin password reset states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Camera states
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  // POINT CALCULATION LOGIC
  const performanceData = useMemo(() => {
    if (!mounted || !userToEdit || !projects || !troubleshootings || !amcs || !generalTasks || !inspections || !ppmReports || !siteVisits || !isPointsEnabled || !weights) return { monthly: 0, overall: 0 };

    const now = new Date();
    const monthRange = { start: startOfMonth(now), end: endOfDay(now) };
    const overallRange = weights?.calculationStartDate 
        ? { start: startOfDay(new Date(weights.calculationStartDate)), end: endOfDay(now) }
        : null;

    const w = {
      projectWork: weights?.projectWork ?? 10,
      troubleshooting: weights?.troubleshooting ?? 15,
      ppmVisit: weights?.ppmVisit ?? 12,
      inspection: weights?.inspection ?? 20,
      generalTask: weights?.generalTask ?? 5,
      siteVisit: weights?.siteVisit ?? 10,
      appUpdate: weights?.appUpdate ?? 2,
      projectLead: weights?.projectLead ?? 5,
    };

    let overallPoints = 0;
    let monthlyPoints = 0;
    const targetUserId = userToEdit.uid;

    projects.forEach(p => {
        const overallUniqueDates = new Set<string>();
        const monthlyUniqueDates = new Set<string>();
        const isLead = p.members?.find(m => m.uid === targetUserId)?.role === 'lead';
        const dailyRate = (w.projectWork || 0) + (isLead ? (w.projectLead || 0) : 0);

        (p.groupWorkLogs || []).forEach(log => {
            const logDate = new Date(log.date);
            if (log.users.some(u => u.uid === targetUserId)) {
                if (isWithinInterval(logDate, monthRange)) {
                    monthlyUniqueDates.add(log.date);
                }
                if (!overallRange || isWithinInterval(logDate, overallRange)) {
                    overallUniqueDates.add(log.date);
                }
            }
            if (log.createdByUid === targetUserId) {
                if (isWithinInterval(logDate, monthRange)) {
                    monthlyPoints += (w.appUpdate || 0);
                }
                if (!overallRange || isWithinInterval(logDate, overallRange)) {
                    overallPoints += (w.appUpdate || 0);
                }
            }
        });
        overallPoints += overallUniqueDates.size * dailyRate;
        monthlyPoints += monthlyUniqueDates.size * dailyRate;
    });

    troubleshootings.forEach(ts => {
        if (ts.status === 'Resolved') {
            const tsDate = ts.date ? new Date(ts.date) : null;
            const updateDate = ts.updatedAt ? new Date(ts.updatedAt) : null;

            if (tsDate && (ts.memberUids?.includes(targetUserId) || ts.assistanceUids?.includes(targetUserId))) {
                if (isWithinInterval(tsDate, monthRange)) {
                    monthlyPoints += (w.troubleshooting || 0);
                }
                if (!overallRange || isWithinInterval(tsDate, overallRange)) {
                    overallPoints += (w.troubleshooting || 0);
                }
            }
            if (updateDate && ts.updatedByUid === targetUserId) {
                if (isWithinInterval(updateDate, monthRange)) {
                    monthlyPoints += (w.appUpdate || 0);
                }
                if (!overallRange || isWithinInterval(updateDate, overallRange)) {
                    overallPoints += (w.appUpdate || 0);
                }
            }
        }
    });

    amcs.forEach(amc => {
        (amc.ppmVisits || []).forEach(v => {
            const visitDate = v.scheduledDate ? new Date(v.scheduledDate) : null;
            if (v.status === 'Completed' && v.members?.some(m => m.uid === targetUserId) && visitDate) {
                if (isWithinInterval(visitDate, monthRange)) {
                    monthlyPoints += (w.ppmVisit || 0);
                }
                if (!overallRange || isWithinInterval(visitDate, overallRange)) {
                    overallPoints += (w.ppmVisit || 0);
                }
            }
        });
    });

    ppmReports.forEach(r => {
        const rDate = r.createdAt ? new Date(r.createdAt) : null;
        if (rDate && r.createdByUid === targetUserId) {
            if (isWithinInterval(rDate, monthRange)) {
                monthlyPoints += (w.appUpdate || 0);
            }
            if (!overallRange || isWithinInterval(rDate, overallRange)) {
                overallPoints += (w.appUpdate || 0);
            }
        }
    });

    generalTasks.forEach(gt => {
        const taskDate = gt.dueDate ? new Date(gt.dueDate) : null;
        const updateDate = gt.updatedAt ? new Date(gt.updatedAt) : null;

        if (gt.status === 'Done' && (gt.memberUids?.includes(targetUserId) || gt.assistanceUids?.includes(targetUserId)) && taskDate) {
            if (isWithinInterval(taskDate, monthRange)) {
                monthlyPoints += (w.generalTask || 0);
            }
            if (!overallRange || isWithinInterval(taskDate, overallRange)) {
                overallPoints += (w.generalTask || 0);
            }
        }
        if (updateDate && gt.updatedByUid === targetUserId) {
            if (isWithinInterval(updateDate, monthRange)) {
                monthlyPoints += (w.appUpdate || 0);
            }
            if (!overallRange || isWithinInterval(updateDate, overallRange)) {
                overallPoints += (w.appUpdate || 0);
            }
        }
    });

    inspections.forEach(i => {
        const iDate = i.date ? new Date(i.date) : null;
        const updateDate = i.updatedAt ? new Date(i.updatedAt) : null;

        if (i.status === 'Completed' && i.inspectorUids?.includes(targetUserId) && iDate) {
            if (isWithinInterval(iDate, monthRange)) {
                monthlyPoints += (w.inspection || 0);
            }
            if (!overallRange || isWithinInterval(iDate, overallRange)) {
                overallPoints += (w.inspection || 0);
            }
        }
        if (updateDate && i.updatedByUid === targetUserId) {
            if (isWithinInterval(updateDate, monthRange)) {
                monthlyPoints += (w.appUpdate || 0);
            }
            if (!overallRange || isWithinInterval(updateDate, overallRange)) {
                overallPoints += (w.appUpdate || 0);
            }
        }
    });
    
    siteVisits.forEach(v => {
        const vDate = v.date ? new Date(v.date) : null;
        if (v.status === 'completed' && v.memberUids?.includes(targetUserId) && vDate) {
            if (isWithinInterval(vDate, monthRange)) {
                monthlyPoints += (w.siteVisit || 0);
            }
            if (!overallRange || isWithinInterval(vDate, overallRange)) {
                overallPoints += (w.siteVisit || 0);
            }
        }
    });

    return {
        monthly: Math.round(monthlyPoints),
        overall: Math.round(overallPoints)
    };
  }, [mounted, userToEdit, projects, troubleshootings, amcs, generalTasks, inspections, siteVisits, ppmReports, weights, isPointsEnabled]);

  const isDirty = useMemo(() => {
    if (!userToEdit) return false;
    const safeProjectIds = Array.isArray(projectIds) ? projectIds : [];
    const safeClientIds = Array.isArray(clientIds) ? clientIds : [];

    let initialProjectIds: string[] = [];
    if (Array.isArray(userToEdit.projectIds)) {
      initialProjectIds = userToEdit.projectIds;
    } else if (typeof userToEdit.projectIds === 'string') {
      try { initialProjectIds = JSON.parse(userToEdit.projectIds); } catch { initialProjectIds = []; }
    }

    let initialClientIds: string[] = [];
    if (Array.isArray(userToEdit.clientIds)) {
      initialClientIds = userToEdit.clientIds;
    } else if (typeof userToEdit.clientIds === 'string') {
      try { initialClientIds = JSON.parse(userToEdit.clientIds); } catch { initialClientIds = []; }
    }
    if (initialClientIds.length === 0 && userToEdit.clientId) {
      initialClientIds = [userToEdit.clientId];
    }

    const safeInitProjects = Array.isArray(initialProjectIds) ? initialProjectIds : [];
    const safeInitClients = Array.isArray(initialClientIds) ? initialClientIds : [];
    
    const projectIdsChanged = safeProjectIds.length !== safeInitProjects.length || safeProjectIds.some(id => !safeInitProjects.includes(id)) || safeInitProjects.some(id => !safeProjectIds.includes(id));
    const clientIdsChanged = safeClientIds.length !== safeInitClients.length || safeClientIds.some(id => !safeInitClients.includes(id)) || safeInitClients.some(id => !safeClientIds.includes(id));
    
    return (
      firstName !== (userToEdit.firstName || '') ||
      lastName !== (userToEdit.lastName || '') ||
      photoURL !== (userToEdit.photoURL || '') ||
      signatureURL !== (userToEdit.signatureURL || '') ||
      phoneNumber !== (userToEdit.phoneNumber || '') ||
      staffId !== (userToEdit.staffId || '') ||
      emiratesId !== (userToEdit.emiratesId || '') ||
      jobTitle !== (userToEdit.jobTitle || '') ||
      dateOfBirth !== (userToEdit.dateOfBirth || '') ||
      gender !== (userToEdit.gender || '') ||
      jobType !== (userToEdit.jobType || '') ||
      joinDate !== (userToEdit.joinDate || '') ||
      role !== userToEdit.role ||
      status !== userToEdit.status ||
      dutyStatus !== (userToEdit.dutyStatus || 'on-duty') ||
      clientIdsChanged ||
      projectIdsChanged
    );
  }, [firstName, lastName, photoURL, signatureURL, phoneNumber, staffId, emiratesId, jobTitle, dateOfBirth, gender, jobType, joinDate, role, status, dutyStatus, clientIds, projectIds, userToEdit]);

  useLeavePrompt(isDirty);

  useEffect(() => {
    if (userToEdit) {
      setFirstName(userToEdit.firstName || '');
      setLastName(userToEdit.lastName || '');
      setPhotoURL(userToEdit.photoURL || '');
      setSignatureURL(userToEdit.signatureURL || '');
      setPhoneNumber(userToEdit.phoneNumber || '');
      setStaffId(userToEdit.staffId || '');
      setEmiratesId(userToEdit.emiratesId || '');
      setJobTitle(userToEdit.jobTitle || '');
      setDateOfBirth(userToEdit.dateOfBirth || '');
      setGender(userToEdit.gender || '');
      setJobType(userToEdit.jobType || '');
      setJoinDate(userToEdit.joinDate || '');
      setRole(userToEdit.role);
      setStatus(userToEdit.status);
      setDutyStatus(userToEdit.dutyStatus || 'on-duty');
      setClientId(userToEdit.clientId || '');

      let pIds: string[] = [];
      if (Array.isArray(userToEdit.projectIds)) {
        pIds = userToEdit.projectIds;
      } else if (typeof userToEdit.projectIds === 'string') {
        try { pIds = JSON.parse(userToEdit.projectIds); } catch { pIds = []; }
      }
      setProjectIds(Array.isArray(pIds) ? pIds : []);

      let cIds: string[] = [];
      if (Array.isArray(userToEdit.clientIds)) {
        cIds = userToEdit.clientIds;
      } else if (typeof userToEdit.clientIds === 'string') {
        try { cIds = JSON.parse(userToEdit.clientIds); } catch { cIds = []; }
      }
      if (cIds.length === 0 && userToEdit.clientId) {
        cIds = [userToEdit.clientId];
      }
      setClientIds(Array.isArray(cIds) ? cIds : []);
    }
  }, [userToEdit]);

  useEffect(() => {
    if (!isAuthLoading && currentUserProfile?.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [currentUserProfile, isAuthLoading, router]);
  
  const availableProjects = useMemo(() => {
    if (clientIds.length === 0) return [];
    return projects.filter(p => clientIds.includes(p.clientId));
  }, [projects, clientIds]);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 250 * 1024) { // 250KB limit
        toast({
          variant: 'destructive',
          title: 'Image too large',
          description: 'Please upload an image smaller than 250KB.',
        });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setPhotoURL(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSignatureUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.type !== 'image/png') {
        toast({
          variant: 'destructive',
          title: 'Invalid File Format',
          description: 'Please upload a transparent PNG for the signature.',
        });
        return;
      }
      if (file.size > 150 * 1024) { // 150KB limit for signature
        toast({
          variant: 'destructive',
          title: 'Image too large',
          description: 'Please upload a signature image smaller than 150KB.',
        });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setSignatureURL(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: 'user', 
          width: { ideal: 1024 }, 
          height: { ideal: 1024 } 
        } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Error accessing camera:", err);
      toast({
        variant: 'destructive',
        title: 'Camera Access Denied',
        description: 'Please enable camera permissions in your browser settings.',
      });
      setShowCamera(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (context) {
        const size = Math.min(video.videoWidth, video.videoHeight);
        const startX = (video.videoWidth - size) / 2;
        const startY = (video.videoHeight - size) / 2;
        
        canvas.width = 512;
        canvas.height = 512;
        context.drawImage(video, startX, startY, size, size, 0, 0, 512, 512);
        
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        setPhotoURL(dataUrl);
        setShowCamera(false);
        stopCamera();
      }
    }
  };
  
  const handleRoleChange = (value: UserRole) => {
    setRole(value);
    if (value !== 'client') {
        setClientIds([]);
        setProjectIds([]);
    }
  };

  const handleClientChange = (values: string[]) => {
      setClientIds(values);
      // Clean up project selections that no longer belong to selected clients
      setProjectIds(prev => prev.filter(pid => {
          const p = projects.find(proj => proj.id === pid);
          return p && values.includes(p.clientId);
      }));
  };

  const handleSaveChanges = async () => {
    if (!userId || !userToEdit) return;
    setIsSaving(true);
    try {

      const { apiUpdateDoc } = await import('@/lib/api-mutations');
      const displayName = `${firstName} ${lastName}`.trim();
      const dataToUpdate: any = {
        firstName,
        lastName,
        displayName,
        photoURL,
        signatureURL,
        phoneNumber,
        staffId,
        emiratesId,
        jobTitle: jobTitle || null,
        dateOfBirth,
        gender: gender || null,
        jobType: jobType || null,
        joinDate,
        role,
        status,
        dutyStatus,
        clientId: role === 'client' ? (clientIds[0] || '') : '',
        clientIds: role === 'client' ? clientIds : [],
        projectIds: role === 'client' ? projectIds : [],
        updatedAt: new Date().toISOString(),
      };

      await apiUpdateDoc(`users/${userId}`, dataToUpdate);

      if (userToEdit.role !== role) {
        await sendNotification(userToEdit.uid, {
          title: "Your Role Has Been Updated",
          body: `An administrator has changed your role to: ${role}.`,
          url: "/profile",
        });
      }

      const oldProjectIds = userToEdit.projectIds || [];
      const targetProjectIds = (role === 'client' && clientIds.length > 0) ? projectIds : [];

      const projectsToAdd = targetProjectIds.filter(id => !oldProjectIds.includes(id));
      const projectsToRemove = oldProjectIds.filter(id => !targetProjectIds.includes(id));
      
      // Add user to new projects
      for (const projectId of projectsToAdd) {
        const projectToUpdate = projects.find(p => p.id === projectId);
        if (projectToUpdate && !projectToUpdate.members.some(m => m.uid === userToEdit.uid)) {
          const newMember: ProjectMember = { uid: userToEdit.uid, email: userToEdit.email, displayName: displayName, role: 'viewer' as const };
          updateProject({ ...projectToUpdate, members: [...projectToUpdate.members, newMember] });
        }
      }

      // Remove user from old projects
      for (const projectId of projectsToRemove) {
        const projectToUpdate = projects.find(p => p.id === projectId);
        const memberInfo = projectToUpdate?.members.find(m => m.uid === userToEdit.uid);
        if (projectToUpdate && memberInfo && memberInfo.role === 'viewer') {
          const updatedMembers = projectToUpdate.members.filter(m => m.uid !== userToEdit.uid);
          updateProject({ ...projectToUpdate, members: updatedMembers });
        }
      }

      toast({
        title: 'User Updated',
        description: 'The user details have been successfully saved.',
      });
      router.push('/users');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: error.message,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResignUser = async () => {
    if (!userId || !userToEdit) return;
    setIsSaving(true);
    try {
        const { apiUpdateDoc } = await import('@/lib/api-mutations');
        await apiUpdateDoc(`users/${userId}`, {
            jobType: 'Resigned',
            status: 'disabled',
            updatedAt: new Date().toISOString(),
        });
        toast({ title: 'User Resigned', description: 'User has been marked as Resigned and account disabled.' });
        router.push('/users');
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
        setIsSaving(false);
        setShowResignConfirm(false);
    }
  };

  const handleTerminateUser = async () => {
    if (!userId || !userToEdit) return;
    setIsSaving(true);
    try {
        const { apiUpdateDoc } = await import('@/lib/api-mutations');
        await apiUpdateDoc(`users/${userId}`, {
            jobType: 'Terminated',
            status: 'disabled',
            updatedAt: new Date().toISOString(),
        });
        toast({ title: 'User Terminated', description: 'Employment terminated and system access revoked.' });
        router.push('/users');
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
        setIsSaving(false);
        setShowTerminateConfirm(false);
    }
  };

  const handleSetNewPassword = async () => {
    if (!userToEdit || !userId) return;
    if (newPassword.length < 6) {
      toast({
        variant: 'destructive',
        title: 'Password Too Short',
        description: 'New password must be at least 6 characters long.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({
        variant: 'destructive',
        title: 'Passwords Do Not Match',
        description: 'Please make sure both password fields match.',
      });
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await apiFetch('/api/auth/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update password.');
      }
      toast({
        title: 'Password Updated',
        description: `New password has been set for ${userToEdit.displayName || userToEdit.email}.`,
      });
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Failed to Set Password',
        description: error.message || 'An error occurred while updating the password.',
      });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleSendTestNotification = async () => {
    if (!userToEdit) return;
    setIsSendingTest(true);
    
    const result = await sendNotification(userToEdit.uid, {
      title: 'Test Notification',
      body: `Hi ${userToEdit.displayName || userToEdit.email}, this is a test notification from the admin panel.`,
      url: '/profile',
    });

    if (result.error) {
      toast({
        variant: 'destructive',
        title: 'Backend Not Implemented',
        description: result.error,
        duration: 10000,
      });
    } else {
      toast({
        title: 'Test Notification Sent',
        description: `A test notification has been sent to ${userToEdit.displayName || userToEdit.email}.`,
      });
    }
    
    setIsSendingTest(false);
  };

  const isLoading = isAuthLoading || isUserLoading || isClientsLoading || isProjectsLoading;

  if (isLoading || currentUserProfile?.role !== 'admin') {
    return (
        <div className="space-y-6">
            <Skeleton className="h-8 w-36 mb-6" />
            <Card>
            <CardHeader>
                <Skeleton className="h-7 w-48" />
                <Skeleton className="h-4 w-64 mt-2" />
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
                <Skeleton className="h-24 w-24 rounded-full mx-auto" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
            </CardContent>
            </Card>
        </div>
    );
  }

  if (!userToEdit) {
    return <div>User not found.</div>;
  }

  const safeFormatDate = (dateStr: string | undefined | null) => {
    if (!dateStr) return 'Never';
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return 'Never';
        return format(d, 'MMM dd, yyyy, p');
    } catch (e) {
        return 'Never';
    }
  };

  const isInactive = jobType === 'Resigned' || jobType === 'Terminated';

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button 
            variant="outline" 
            size="icon" 
            onClick={() => router.back()} 
            className="h-10 w-10 rounded-xl hover:bg-muted transition-colors shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-headline font-bold tracking-tight">Edit User</h1>
              {role !== 'client' && isPointsEnabled && (
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 h-6 px-2.5 font-bold text-[11px] uppercase gap-1.5 rounded-full shadow-sm">
                    <Trophy className="h-3 w-3" /> {performanceData.monthly} Points this Month
                  </Badge>
                  <Badge variant="outline" className="h-6 px-2.5 font-bold text-[11px] uppercase gap-1.5 rounded-full border-dashed">
                    <TrendingUp className="h-3 w-3" /> {performanceData.overall} Overall
                  </Badge>
                </div>
              )}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Update account credentials, job profile, and security preferences for {userToEdit.email}.
            </p>
          </div>
        </div>

        {/* Top Right Duty Status Toggle */}
        {role !== 'client' && (
          <div className="flex items-center gap-3 p-2.5 bg-muted/40 rounded-xl border border-border/60">
            <div className="flex flex-col items-end">
              <Label htmlFor="header-duty-switch" className="text-[10px] uppercase font-black text-muted-foreground leading-none">Duty Status</Label>
              <Badge variant="outline" className={cn(
                "capitalize h-5 px-1.5 font-bold text-[10px] mt-1 border-none bg-transparent",
                isInactive ? "text-muted-foreground opacity-50" :
                dutyStatus === 'on-vacation' ? "text-amber-500" : "text-emerald-500"
              )}>
                {isInactive ? 'N/A' : dutyStatus.replace('-', ' ')}
              </Badge>
            </div>
            <Switch 
              id="header-duty-switch" 
              checked={dutyStatus === 'on-duty'} 
              onCheckedChange={(checked) => setDutyStatus(checked ? 'on-duty' : 'on-vacation')} 
              disabled={isInactive}
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <Card className="rounded-2xl shadow-sm border-border/80 overflow-hidden">
            <CardHeader className="bg-muted/30 border-b border-border/60 py-4 px-6">
              <CardTitle className="text-base font-semibold">User Details & Profile Info</CardTitle>
              <CardDescription className="text-xs">Personal profile photo and contact information.</CardDescription>
            </CardHeader>
                    <CardContent className="pt-6">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                            <div className="md:col-span-1 flex flex-col items-center text-center gap-4">
                                <Avatar className="h-32 w-32 border-4 border-muted">
                                    <AvatarImage src={photoURL || undefined} alt={userToEdit.displayName || ''} className="object-cover" />
                                    <AvatarFallback className="text-4xl">{firstName?.charAt(0) || userToEdit.email.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div className="flex flex-wrap gap-2 justify-center">
                                    <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('photo-upload')?.click()}>
                                        Upload
                                    </Button>
                                    <Button variant="outline" size="sm" type="button" onClick={() => { setShowCamera(true); startCamera(); }}>
                                        <Camera className="mr-2 h-4 w-4" />
                                        Take Photo
                                    </Button>
                                </div>
                                <input 
                                    id="photo-upload"
                                    type="file"
                                    accept="image/png, image/jpeg, image/gif"
                                    className="hidden"
                                    onChange={handlePhotoUpload}
                                />
                                <p className="text-xs text-muted-foreground">Max file size: 250KB</p>
                            </div>
                            <div className="md:col-span-2 grid grid-cols-2 gap-6">
                                <div className="grid gap-2">
                                    <Label htmlFor="firstName">First name</Label>
                                    <Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="lastName">Last name</Label>
                                    <Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="dateOfBirth">Date of Birth</Label>
                                    <Input id="dateOfBirth" type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="gender">Gender</Label>
                                    <Select value={gender || ''} onValueChange={(value: UserGender) => setGender(value)}>
                                        <SelectTrigger id="gender"><SelectValue placeholder="Select..." /></SelectTrigger>
                                        <SelectContent>
                                            {genders.map(g => <SelectItem key={g} value={g} className="capitalize">{g}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid grid-cols-2 gap-4 col-span-2">
                                    <div className="grid gap-2">
                                        <Label htmlFor="phoneNumber">Phone Number</Label>
                                        <Input id="phoneNumber" type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="123-456-7890" />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor="emiratesId">Emirates ID</Label>
                                        <Input id="emiratesId" value={emiratesId} onChange={(e) => setEmiratesId(e.target.value)} placeholder="784-1990-1234567-1" />
                                    </div>
                                </div>
                            </div>
                        </div>
                        
                        <Separator className="my-8" />

                        <div className="space-y-6">
                            <h3 className="text-lg font-medium">Company & Role</h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="grid gap-2">
                                    <Label htmlFor="staffId">Staff ID</Label>
                                    <Input id="staffId" value={staffId} onChange={(e) => setStaffId(e.target.value)} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="joinDate">Join Date</Label>
                                    <Input id="joinDate" type="date" value={joinDate} onChange={(e) => setJoinDate(e.target.value)} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="jobType">Job Type</Label>
                                    <Select value={jobType || ''} onValueChange={(value: UserJobType) => setJobType(value)}>
                                        <SelectTrigger id="jobType"><SelectValue placeholder="Select..." /></SelectTrigger>
                                        <SelectContent>
                                            {jobTypes.map(jt => <SelectItem key={jt} value={jt} className="capitalize">{jt}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="jobTitle">Job Title</Label>
                                    <Select value={jobTitle || ''} onValueChange={(value: UserJobTitle) => setJobTitle(value)}>
                                        <SelectTrigger id="jobTitle"><SelectValue placeholder="Select..." /></SelectTrigger>
                                        <SelectContent>
                                            {jobTitles.map(jt => <SelectItem key={jt} value={jt} className="capitalize">{jt}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="role">Role</Label>
                                    <Select value={role} onValueChange={(value: UserRole) => handleRoleChange(value)}>
                                        <SelectTrigger id="role"><SelectValue placeholder="Select..." /></SelectTrigger>
                                        <SelectContent>
                                            {roles.map(r => <SelectItem key={r} value={r} className="capitalize">{r === 'office-staff' ? 'Office staff' : (r === 'project staff' ? 'Project staff' : r)}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label>Account Status</Label>
                                    <div className="flex items-center space-x-2 pt-2">
                                        <Switch id="status-switch" checked={status === 'active'} onCheckedChange={(checked) => setStatus(checked ? 'active' : 'disabled')} />
                                        <Label htmlFor="status-switch" className="capitalize">{status}</Label>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <Separator className="my-8" />

                        <div className="space-y-6">
                            <h3 className="text-lg font-medium flex items-center gap-2">
                                <FileImage className="h-5 w-5" /> Signature
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                                <div className="space-y-4">
                                    <p className="text-sm text-muted-foreground">
                                        Upload a digital signature PNG for this user.
                                    </p>
                                    <div className="flex gap-2">
                                        <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('signature-upload')?.click()}>
                                            Upload Signature
                                        </Button>
                                        {signatureURL && (
                                            <Button variant="ghost" size="sm" type="button" className="text-destructive" onClick={() => setSignatureURL('')}>
                                                <Trash2 className="h-4 w-4 mr-2" /> Remove
                                            </Button>
                                        )}
                                    </div>
                                    <input 
                                        id="signature-upload"
                                        type="file"
                                        accept="image/png"
                                        className="hidden"
                                        onChange={handleSignatureUpload}
                                    />
                                </div>
                                <div className="border rounded-lg p-4 bg-muted/30 flex flex-col items-center justify-center min-h-[120px]">
                                    {signatureURL ? (
                                        <div className="bg-white dark:bg-white p-2 rounded border shadow-sm">
                                            <img src={signatureURL} alt="Signature Preview" className="max-h-24 object-contain" />
                                        </div>
                                    ) : (
                                        <div className="text-center text-muted-foreground">
                                            <FileImage className="h-8 w-8 mx-auto mb-2 opacity-20" />
                                            <p className="text-xs uppercase tracking-widest font-bold">No Signature</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {role === 'client' && (
                            <>
                                <Separator className="my-8" />
                                <div className="space-y-6">
                                    <h3 className="text-lg font-medium">Client Access</h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="grid gap-2">
                                            <Label htmlFor="clients">Client Organizations</Label>
                                            <MultiSelect
                                                options={clients?.map(c => ({ label: c.name, value: c.id })) || []}
                                                selected={clientIds}
                                                onChange={handleClientChange}
                                                placeholder="Select client organizations..."
                                                className="w-full"
                                                disabled={isClientsLoading}
                                            />
                                        </div>
                                        <div className="grid gap-2">
                                            <Label htmlFor="project">Individual Projects</Label>
                                            <MultiSelect
                                                options={availableProjects.map(p => ({ label: p.name, value: p.id }))}
                                                selected={projectIds}
                                                onChange={setProjectIds}
                                                placeholder="Select projects (optional)..."
                                                className="w-full"
                                                disabled={availableProjects.length === 0}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}
                    </CardContent>
                    <CardFooter className="flex justify-end border-t pt-6">
                        <Button onClick={handleSaveChanges} disabled={isSaving}>
                            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSaving ? 'Saving Progress...' : 'Save All Changes'}
                        </Button>
                    </CardFooter>
                </Card>
            </div>

            <div className="space-y-8">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">Account Activity</CardTitle>
                        <CardDescription>System logs for this user.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground uppercase font-bold">Last Login</Label>
                            <p className="text-sm flex items-center gap-2">
                                <Clock className="h-4 w-4 text-primary" />
                                {safeFormatDate(userToEdit.lastLoginAt)}
                            </p>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground uppercase font-bold">Account Created</Label>
                            <p className="text-sm flex items-center gap-2">
                                <Calendar className="h-4 w-4 text-primary" />
                                {safeFormatDate(userToEdit.createdAt)}
                            </p>
                        </div>
                        {userToEdit.loginHistory && userToEdit.loginHistory.length > 0 && (
                            <div className="pt-2">
                                <Label className="text-xs text-muted-foreground uppercase font-bold">Recent Sessions</Label>
                                <div className="mt-2 space-y-2 max-h-48 overflow-y-auto pr-2 border rounded-md p-2">
                                    {userToEdit.loginHistory.slice(-10).reverse().map((ts, i) => (
                                        <div key={i} className="text-xs p-2 bg-muted/50 rounded flex justify-between items-center">
                                            <span>{format(new Date(ts), 'MMM dd, yyyy')}</span>
                                            <span className="text-muted-foreground">{format(new Date(ts), 'p')}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">Security & Management</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-3 rounded-lg border bg-muted/20 p-3.5">
                            <div className="flex items-center gap-2 text-sm font-semibold">
                                <KeyRound className="h-4 w-4 text-primary" />
                                <span>Set New Password</span>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="admin-new-password" className="text-xs">New Password</Label>
                                <div className="relative">
                                    <Input
                                        id="admin-new-password"
                                        type={showNewPassword ? 'text' : 'password'}
                                        placeholder="Min. 6 characters"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        className="pr-9"
                                        autoComplete="new-password"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowNewPassword((prev) => !prev)}
                                        className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                                        tabIndex={-1}
                                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                                    >
                                        {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="admin-confirm-password" className="text-xs">Confirm Password</Label>
                                <Input
                                    id="admin-confirm-password"
                                    type={showNewPassword ? 'text' : 'password'}
                                    placeholder="Re-enter new password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    autoComplete="new-password"
                                />
                            </div>
                            <Button
                                type="button"
                                className="w-full gap-2"
                                onClick={handleSetNewPassword}
                                disabled={isUpdatingPassword || !newPassword || !confirmPassword}
                            >
                                {isUpdatingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                                {isUpdatingPassword ? 'Updating Password...' : 'Set New Password'}
                            </Button>
                        </div>
                        <Button 
                            type="button" 
                            variant="outline"
                            className="w-full gap-2"
                            onClick={handleSendTestNotification}
                            disabled={isSendingTest}
                        >
                            {isSendingTest ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
                            Send Test Notification
                        </Button>
                        <Separator />
                        <div className="space-y-3 pt-2">
                             {!isInactive ? (
                                <>
                                    <Button 
                                        type="button" 
                                        variant="outline" 
                                        className="w-full gap-2 border-amber-200 text-amber-700 hover:bg-amber-50"
                                        onClick={() => setShowResignConfirm(true)}
                                    >
                                        <UserX className="h-4 w-4" /> Mark as Resigned
                                    </Button>
                                    <Button 
                                        type="button" 
                                        variant="destructive" 
                                        className="w-full gap-2"
                                        onClick={() => setShowTerminateConfirm(true)}
                                    >
                                        <UserMinus className="h-4 w-4" /> Terminate Employment
                                    </Button>
                                </>
                             ) : (
                                <div className="p-4 bg-muted/50 rounded-lg border border-dashed text-center">
                                    <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">Employment Inactive</p>
                                    <p className="text-sm mt-1 font-bold italic text-foreground/70">Marked as {jobType}</p>
                                </div>
                             )}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>

        <Dialog open={showCamera} onOpenChange={(open) => { if(!open) stopCamera(); setShowCamera(open); }}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Take Profile Photo</DialogTitle>
                    <DialogDescription>Position yourself in the center of the frame.</DialogDescription>
                </DialogHeader>
                <div className="relative aspect-square overflow-hidden rounded-lg bg-muted border">
                    <video 
                        ref={videoRef} 
                        className="h-full w-full object-cover -scale-x-100" 
                        autoPlay 
                        muted 
                        playsInline
                    />
                    <canvas ref={canvasRef} className="hidden" width={512} height={512} />
                </div>
                <DialogFooter className="flex-row justify-center gap-2">
                    <Button variant="outline" onClick={() => { stopCamera(); setShowCamera(false); }}>Cancel</Button>
                    <Button onClick={capturePhoto}>Capture</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <AlertDialog open={showResignConfirm} onOpenChange={setShowResignConfirm}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                        This will mark <strong>{userToEdit.displayName || userToEdit.email}</strong> as "Resigned" and disable their account access immediately.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleResignUser} className={buttonVariants({ variant: 'destructive' })}>
                        Confirm Resignation
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={showTerminateConfirm} onOpenChange={setShowTerminateConfirm}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle className="text-destructive">Confirm Termination</AlertDialogTitle>
                    <AlertDialogDescription>
                        You are about to terminate the employment of <strong>{userToEdit.displayName || userToEdit.email}</strong>. This action will immediately disable their system access and is recorded as a formal termination.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleTerminateUser} className={buttonVariants({ variant: 'destructive' })}>
                        Confirm Termination
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
  );
}
