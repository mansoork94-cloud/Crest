'use client';

import { useEffect, useState, ChangeEvent, useMemo, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { doc, collection } from 'firebase/firestore';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { apiUpdateDoc } from '@/lib/api-mutations';
import { sendNotification } from '@/app/notifications/actions';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { useToast } from '@/hooks/use-toast';
import type {
  UserProfile,
  UserRole,
  UserStatus,
  UserGender,
  UserJobType,
  UserJobTitle,
  Client,
  ProjectMember,
  UserDutyStatus,
} from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MultiSelect } from '@/components/ui/multi-select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import {
  ArrowLeft,
  BellRing,
  Briefcase,
  Camera,
  Eye,
  EyeOff,
  FileImage,
  KeyRound,
  Loader2,
  Mail,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  UserCog,
  UserMinus,
  UserX,
} from 'lucide-react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import {
  DEFAULT_USER_NOTIFICATION_PREFS,
  getUserNotificationPreferences,
  mergeUserNotificationPreferencesIntoDashboardSettings,
  type UserNotificationPreferences,
} from '@/lib/user-notification-prefs';
import { UserNotificationSwitches } from '@/components/users/user-notification-controls';

const ROLES: UserRole[] = [
  'admin',
  'hr',
  'manager',
  'supervisor',
  'project staff',
  'storekeeper',
  'office-staff',
  'sales',
  'client',
];
const STATUSES: UserStatus[] = ['active', 'disabled', 'inactive'];
const DUTY_STATUSES: UserDutyStatus[] = ['on-duty', 'off-duty', 'on-leave'];
const GENDERS: UserGender[] = ['Male', 'Female', 'Other', 'Prefer not to say'];
const JOB_TYPES: UserJobType[] = ['Full-time', 'Part-time', 'Contract', 'Resigned', 'Terminated'];
const JOB_TITLES: UserJobTitle[] = [
  'Project Manager',
  'Engineer',
  'Designer',
  'Technician',
  'Accountant',
  'Supervisor',
];

function parseStringArray(raw: any): string[] {
  if (Array.isArray(raw)) return raw.filter((v) => typeof v === 'string' && v.trim().length > 0);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string' && v.trim().length > 0) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export default function EditUserPage() {
  const { profile: currentUserProfile, isLoading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ userId: string }>();
  const userId = params.userId;
  const { toast } = useToast();

  const { projects, isLoading: isProjectsLoading, updateProject } = useProjects();
  const clientsCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'clients') : null),
    [firestore]
  );
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const userDocRef = useMemoFirebase(
    () => (firestore && userId ? doc(firestore, 'users', userId) : null),
    [firestore, userId]
  );
  const { data: userToEdit, isLoading: isUserLoading } = useDoc<UserProfile>(userDocRef);

  const companyProfileRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'companyProfile', 'main') : null),
    [firestore]
  );
  const { data: companyProfile } = useDoc<any>(companyProfileRef);

  const branchOptions = useMemo(() => {
    const opts: string[] = [];
    const mainLabel = companyProfile?.city ? `Main Branch (${companyProfile.city})` : 'Main Branch';
    opts.push(mainLabel);
    const rawBranches = Array.isArray(companyProfile?.branches) ? companyProfile.branches : [];
    for (const b of rawBranches) {
      const bName = String(b?.name || '').trim();
      if (!bName) continue;
      const bCity = String(b?.city || '').trim();
      const label = bCity && !bName.toLowerCase().includes(bCity.toLowerCase()) ? `${bName} (${bCity})` : bName;
      if (!opts.includes(label)) opts.push(label);
    }
    return opts;
  }, [companyProfile]);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [signatureURL, setSignatureURL] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [staffId, setStaffId] = useState('');
  const [emiratesId, setEmiratesId] = useState('');
  const [jobTitle, setJobTitle] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<string>('');
  const [jobType, setJobType] = useState<string>('');
  const [joinDate, setJoinDate] = useState('');
  const [branch, setBranch] = useState('');
  const [role, setRole] = useState<UserRole>('project staff');
  const [status, setStatus] = useState<UserStatus>('active');
  const [dutyStatus, setDutyStatus] = useState<UserDutyStatus>('on-duty');
  const [clientIds, setClientIds] = useState<string[]>([]);
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [notifPrefs, setNotifPrefs] = useState<UserNotificationPreferences>(DEFAULT_USER_NOTIFICATION_PREFS);

  const [isSaving, setIsSaving] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [showResignConfirm, setShowResignConfirm] = useState(false);
  const [showTerminateConfirm, setShowTerminateConfirm] = useState(false);

  // Admin password reset
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Webcam
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isAuthLoading && currentUserProfile?.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [currentUserProfile, isAuthLoading, router]);

  useEffect(() => {
    if (!userToEdit) return;
    setFirstName(userToEdit.firstName || '');
    setLastName(userToEdit.lastName || '');
    setEmail(userToEdit.email || '');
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
    setBranch((userToEdit as any).branch || '');
    setRole(userToEdit.role);
    setStatus(userToEdit.status);
    setDutyStatus(userToEdit.dutyStatus || 'on-duty');

    setProjectIds(parseStringArray(userToEdit.projectIds));
    const parsedClients = parseStringArray(userToEdit.clientIds);
    setClientIds(parsedClients.length > 0 ? parsedClients : userToEdit.clientId ? [userToEdit.clientId] : []);
    setNotifPrefs(getUserNotificationPreferences((userToEdit as any).dashboardSettings, userToEdit.role));
  }, [userToEdit]);

  const isDirty = useMemo(() => {
    if (!userToEdit) return false;
    const initClients = parseStringArray(userToEdit.clientIds);
    const normInitClients = initClients.length > 0 ? initClients : userToEdit.clientId ? [userToEdit.clientId] : [];
    const initProjects = parseStringArray(userToEdit.projectIds);

    return (
      firstName !== (userToEdit.firstName || '') ||
      lastName !== (userToEdit.lastName || '') ||
      email.trim().toLowerCase() !== (userToEdit.email || '').trim().toLowerCase() ||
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
      branch !== ((userToEdit as any).branch || '') ||
      role !== userToEdit.role ||
      status !== userToEdit.status ||
      dutyStatus !== (userToEdit.dutyStatus || 'on-duty') ||
      JSON.stringify([...clientIds].sort()) !== JSON.stringify([...normInitClients].sort()) ||
      JSON.stringify([...projectIds].sort()) !== JSON.stringify([...initProjects].sort())
    );
  }, [
    userToEdit,
    firstName,
    lastName,
    email,
    photoURL,
    signatureURL,
    phoneNumber,
    staffId,
    emiratesId,
    jobTitle,
    dateOfBirth,
    gender,
    jobType,
    joinDate,
    role,
    status,
    dutyStatus,
    clientIds,
    projectIds,
  ]);

  useLeavePrompt(isDirty);

  const availableProjects = useMemo(() => {
    if (clientIds.length === 0) return [];
    return (projects || []).filter((p) => clientIds.includes(p.clientId));
  }, [projects, clientIds]);

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 350 * 1024) {
      toast({ variant: 'destructive', title: 'Image Too Large', description: 'Please upload an image under 350KB.' });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') setPhotoURL(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSignatureUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'image/png') {
      toast({ variant: 'destructive', title: 'PNG Required', description: 'Please upload a transparent PNG.' });
      return;
    }
    if (file.size > 200 * 1024) {
      toast({ variant: 'destructive', title: 'Signature Too Large', description: 'Please upload a PNG under 200KB.' });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') setSignatureURL(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
      });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      toast({ variant: 'destructive', title: 'Camera Denied', description: 'Enable camera permission in browser.' });
      setShowCamera(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = Math.min(video.videoWidth, video.videoHeight);
    canvas.width = 400;
    canvas.height = 400;
    ctx.drawImage(video, (video.videoWidth - size) / 2, (video.videoHeight - size) / 2, size, size, 0, 0, 400, 400);
    setPhotoURL(canvas.toDataURL('image/jpeg', 0.8));
    stopCamera();
    setShowCamera(false);
  };

  const handleSaveChanges = async () => {
    if (!userId || !userToEdit) return;
    const normalizedEmail = email.trim().toLowerCase();
    const currentEmail = (userToEdit.email || '').trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      toast({
        variant: 'destructive',
        title: 'Invalid Email',
        description: 'Please enter a valid email address before saving.',
      });
      return;
    }

    setIsSaving(true);
    try {
      if (normalizedEmail !== currentEmail) {
        const emailRes = await fetch('/api/auth/change-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, newEmail: normalizedEmail }),
        });
        const emailData = await emailRes.json();
        if (!emailRes.ok) {
          throw new Error(emailData.error || 'Failed to update email address.');
        }
      }

      const displayName = `${firstName} ${lastName}`.trim() || normalizedEmail;
      await apiUpdateDoc(`users/${userId}`, {
        firstName,
        lastName,
        displayName,
        email: normalizedEmail,
        photoURL: photoURL || null,
        signatureURL: signatureURL || null,
        phoneNumber,
        staffId,
        emiratesId,
        jobTitle: jobTitle || null,
        dateOfBirth,
        gender: gender || null,
        jobType: jobType || null,
        joinDate,
        branch: branch || null,
        role,
        status,
        dutyStatus,
        clientId: role === 'client' ? clientIds[0] || '' : '',
        clientIds: role === 'client' ? clientIds : [],
        projectIds: role === 'client' ? projectIds : [],
        dashboardSettings: mergeUserNotificationPreferencesIntoDashboardSettings(
          (userToEdit as any).dashboardSettings,
          notifPrefs,
          role
        ),
        updatedAt: new Date().toISOString(),
      });

      if (userToEdit.role !== role) {
        await sendNotification(userToEdit.uid, {
          title: 'Your Role Has Been Updated',
          body: `An administrator changed your role to: ${role}.`,
          url: '/profile',
        });
      }

      const oldProjectIds = parseStringArray(userToEdit.projectIds);
      const targetProjectIds = role === 'client' && clientIds.length > 0 ? projectIds : [];
      const toAdd = targetProjectIds.filter((id) => !oldProjectIds.includes(id));
      const toRemove = oldProjectIds.filter((id) => !targetProjectIds.includes(id));

      for (const pid of toAdd) {
        const proj = projects.find((p) => p.id === pid);
        if (proj && !proj.members.some((m) => m.uid === userToEdit.uid)) {
          const newMember: ProjectMember = {
            uid: userToEdit.uid,
            email: userToEdit.email,
            displayName,
            role: 'viewer',
          };
          updateProject({ ...proj, members: [...proj.members, newMember] });
        }
      }
      for (const pid of toRemove) {
        const proj = projects.find((p) => p.id === pid);
        const existing = proj?.members.find((m) => m.uid === userToEdit.uid);
        if (proj && existing?.role === 'viewer') {
          updateProject({ ...proj, members: proj.members.filter((m) => m.uid !== userToEdit.uid) });
        }
      }

      toast({ title: 'User Saved', description: `${displayName} has been updated successfully.` });
      router.push('/users');
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSetNewPassword = async () => {
    if (!userToEdit || !userId) return;
    if (newPassword.length < 6) {
      toast({ variant: 'destructive', title: 'Password Too Short', description: 'Minimum 6 characters required.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({ variant: 'destructive', title: 'Mismatch', description: 'Both password fields must match.' });
      return;
    }
    setIsUpdatingPassword(true);
    try {
      const res = await fetch('/api/auth/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update password.');
      toast({
        title: 'Password Updated',
        description: `New password set for ${userToEdit.displayName || userToEdit.email}.`,
      });
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Password Error', description: error.message });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleOffboard = async (mode: 'Resigned' | 'Terminated') => {
    if (!userId) return;
    setIsSaving(true);
    try {
      await apiUpdateDoc(`users/${userId}`, {
        jobType: mode,
        status: 'disabled',
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: `User Marked ${mode}`,
        description: `Employment marked as ${mode} and system access disabled.`,
      });
      router.push('/users');
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
      setIsSaving(false);
      setShowResignConfirm(false);
      setShowTerminateConfirm(false);
    }
  };

  const handleSendTestNotification = async () => {
    if (!userToEdit) return;
    setIsSendingTest(true);
    try {
      const res = await sendNotification(userToEdit.uid, {
        title: 'CREST Test Alert',
        body: `Hello ${firstName || userToEdit.displayName}, notifications are working!`,
        url: '/dashboard',
      });
      toast({
        title: res?.success ? 'Notification Sent' : 'Send Failed',
        description: res?.success ? 'Test notification dispatched.' : res?.error || 'Could not send notification.',
        variant: res?.success ? 'default' : 'destructive',
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  const isLoading = isAuthLoading || isUserLoading || isClientsLoading || isProjectsLoading;

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  if (!userToEdit) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="User Not Found"
          subtitle="The requested user account could not be found."
          icon={<UserCog className="h-5 w-5" />}
          actions={
            <Button asChild variant="outline" className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20">
              <Link href="/users">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to Users
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const displayName = `${firstName} ${lastName}`.trim() || userToEdit.displayName || userToEdit.email;
  const initials = displayName.charAt(0).toUpperCase();

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Hero Banner */}
      <PageHeroBanner
        title={displayName}
        subtitle={`${userToEdit.email}${staffId ? ` • ID: ${staffId}` : ''}`}
        badge={`${role.toUpperCase()} • ${status.toUpperCase()}`}
        icon={<UserCog className="h-5 w-5" />}
        actions={
          <>
            <Button
              asChild
              variant="outline"
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20"
            >
              <Link href="/users">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to Users
              </Link>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={handleSendTestNotification}
              disabled={isSendingTest}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20 gap-1.5"
            >
              {isSendingTest ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />}
              Send Test Alert
            </Button>

            <Button
              type="button"
              onClick={handleSaveChanges}
              disabled={isSaving}
              className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all gap-1.5"
            >
              {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save User Changes
            </Button>
          </>
        }
      />

      {/* 4-Tab Editor */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs defaultValue="access" className="w-full">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <TabsList className="bg-gray-100/70 p-1 rounded-xl border border-gray-200/50 h-auto flex flex-wrap gap-1 w-full sm:w-auto justify-start">
              <TabsTrigger
                value="access"
                className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 py-2 gap-1.5 transition-all"
              >
                <Briefcase className="h-3.5 w-3.5" />
                Role &amp; Employment
              </TabsTrigger>
              <TabsTrigger
                value="personal"
                className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 py-2 gap-1.5 transition-all"
              >
                <User className="h-3.5 w-3.5" />
                Personal Info
              </TabsTrigger>
              <TabsTrigger
                value="media"
                className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 py-2 gap-1.5 transition-all"
              >
                <Camera className="h-3.5 w-3.5" />
                Photo &amp; Signature
              </TabsTrigger>
              <TabsTrigger
                value="security"
                className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 py-2 gap-1.5 transition-all"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Password &amp; Offboarding
              </TabsTrigger>
              <TabsTrigger
                value="notifications"
                className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 py-2 gap-1.5 transition-all"
              >
                <BellRing className="h-3.5 w-3.5" />
                Notifications
              </TabsTrigger>
            </TabsList>
          </CardHeader>

          {/* TAB 1: ROLE, ACCESS & EMPLOYMENT */}
          <TabsContent value="access" className="p-5 sm:p-6 space-y-5 m-0">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">System Role</Label>
                <Select
                  value={role}
                  onValueChange={(v: UserRole) => {
                    setRole(v);
                    if (v !== 'client') {
                      setClientIds([]);
                      setProjectIds([]);
                    }
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((r) => (
                      <SelectItem key={r} value={r} className="text-xs capitalize">
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Account Status</Label>
                <Select value={status} onValueChange={(v: UserStatus) => setStatus(v)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s} value={s} className="text-xs capitalize">
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Duty Status</Label>
                <Select value={dutyStatus} onValueChange={(v: UserDutyStatus) => setDutyStatus(v)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DUTY_STATUSES.map((d) => (
                      <SelectItem key={d} value={d} className="text-xs capitalize">
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Branch</Label>
                <Select value={branch} onValueChange={setBranch}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select company branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {branchOptions.map((b) => (
                      <SelectItem key={b} value={b} className="text-xs">
                        {b}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {role === 'client' && (
              <div className="rounded-xl border border-emerald-200/80 bg-[#f7fbf8] p-4 space-y-4">
                <p className="text-xs font-bold uppercase text-[#2e5b3e]">Client Portal Access</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Represented Clients</Label>
                    <MultiSelect
                      options={(clients || []).map((c) => ({ label: c.companyName || c.name, value: c.id }))}
                      selected={clientIds}
                      onChange={(vals) => {
                        setClientIds(vals);
                        setProjectIds((prev) =>
                          prev.filter((pid) => {
                            const p = projects.find((pr) => pr.id === pid);
                            return p && vals.includes(p.clientId);
                          })
                        );
                      }}
                      placeholder="Select client(s)..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Assigned Projects</Label>
                    <MultiSelect
                      options={availableProjects.map((p) => ({ label: p.name, value: p.id }))}
                      selected={projectIds}
                      onChange={setProjectIds}
                      placeholder={clientIds.length ? 'Select project(s)...' : 'Select a client first'}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-gray-100">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Staff ID</Label>
                <Input value={staffId} onChange={(e) => setStaffId(e.target.value)} placeholder="EMP-001" className="h-9 text-xs font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Job Title</Label>
                <Select value={jobTitle} onValueChange={setJobTitle}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select title" />
                  </SelectTrigger>
                  <SelectContent>
                    {JOB_TITLES.map((t) => (
                      <SelectItem key={t} value={t} className="text-xs">
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Employment Type</Label>
                <Select value={jobType} onValueChange={setJobType}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {JOB_TYPES.map((t) => (
                      <SelectItem key={t} value={t} className="text-xs">
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Join Date</Label>
                <Input type="date" value={joinDate} onChange={(e) => setJoinDate(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
          </TabsContent>

          {/* TAB 2: PERSONAL INFO */}
          <TabsContent value="personal" className="p-5 sm:p-6 m-0">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5 md:col-span-2">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#2e5b3e]" />
                  Login Email Address
                </Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@company.com"
                  className="h-9 text-xs"
                />
                <p className="text-[11px] text-gray-500">
                  Changing this updates the user&apos;s sign-in email for Web, Android, and iOS.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">First Name</Label>
                <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Last Name</Label>
                <Input value={lastName} onChange={(e) => setLastName(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Phone Number</Label>
                <Input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="+971 50 000 0000" className="h-9 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Emirates ID</Label>
                <Input value={emiratesId} onChange={(e) => setEmiratesId(e.target.value)} placeholder="784-XXXX-XXXXXXX-X" className="h-9 text-xs font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Date of Birth</Label>
                <Input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Gender</Label>
                <Select value={gender} onValueChange={setGender}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    {GENDERS.map((g) => (
                      <SelectItem key={g} value={g} className="text-xs">
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </TabsContent>

          {/* TAB 3: PHOTO & SIGNATURE */}
          <TabsContent value="media" className="p-5 sm:p-6 m-0">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-gray-100 p-4 space-y-3 bg-[#fafcfb]">
                <Label className="text-xs font-bold uppercase text-[#2e5b3e]">Profile Photo</Label>
                <div className="flex items-center gap-4">
                  <Avatar className="h-20 w-20 border border-emerald-200">
                    {photoURL ? <AvatarImage src={photoURL} alt={displayName} className="object-cover" /> : null}
                    <AvatarFallback className="bg-emerald-50 text-[#2e5b3e] text-xl font-bold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold cursor-pointer hover:bg-emerald-50">
                      <Upload className="h-3.5 w-3.5 text-[#2e5b3e]" />
                      Upload Photo
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs gap-1.5"
                      onClick={() => {
                        setShowCamera(true);
                        setTimeout(startCamera, 150);
                      }}
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Camera
                    </Button>
                    {photoURL && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-red-600 hover:bg-red-50 justify-start px-2"
                        onClick={() => setPhotoURL('')}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-gray-100 p-4 space-y-3 bg-[#fafcfb]">
                <Label className="text-xs font-bold uppercase text-[#2e5b3e]">
                  Official Signature (Transparent PNG)
                </Label>
                <div className="h-24 rounded-lg border border-dashed border-gray-300 bg-white flex items-center justify-center overflow-hidden p-2">
                  {signatureURL ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={signatureURL} alt="Signature" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-xs text-gray-400 flex items-center gap-1.5">
                      <FileImage className="h-4 w-4" /> No signature uploaded
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold cursor-pointer hover:bg-emerald-50">
                    <Upload className="h-3.5 w-3.5 text-[#2e5b3e]" />
                    Upload PNG
                    <input type="file" accept="image/png" onChange={handleSignatureUpload} className="hidden" />
                  </label>
                  {signatureURL && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-red-600 hover:bg-red-50"
                      onClick={() => setSignatureURL('')}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </TabsContent>

          {/* TAB 4: PASSWORD & OFFBOARDING */}
          <TabsContent value="security" className="p-5 sm:p-6 space-y-6 m-0">
            <div className="rounded-xl border border-emerald-100 bg-[#fafcfb] p-4 space-y-4 max-w-lg">
              <div className="flex items-center gap-2 text-[#2e5b3e]">
                <ShieldCheck className="h-5 w-5" />
                <div>
                  <CardTitle className="text-sm font-bold text-gray-900">Admin Set New Password</CardTitle>
                  <CardDescription className="text-xs">
                    Immediately sets a new login password for Web, Android, and iOS.
                  </CardDescription>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">New Password (min 6 chars)</Label>
                  <div className="relative">
                    <Input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="h-9 text-xs pr-9 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Confirm Password</Label>
                  <Input
                    type={showNewPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-9 text-xs bg-white"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSetNewPassword}
                  disabled={isUpdatingPassword || !newPassword}
                  className="bg-[#2e5b3e] hover:bg-[#234730] text-xs font-semibold gap-1.5"
                >
                  {isUpdatingPassword ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  Set New Password
                </Button>
              </div>
            </div>

            {/* Danger Zone */}
            <div className="rounded-xl border border-red-200 bg-red-50/40 p-4 space-y-3">
              <div>
                <p className="text-xs font-extrabold uppercase text-red-700">Employment Offboarding</p>
                <p className="text-xs text-gray-600 mt-0.5">
                  Revokes login access immediately while preserving historical project &amp; attendance records.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowResignConfirm(true)}
                  className="h-8 text-xs font-semibold border-amber-300 text-amber-800 hover:bg-amber-50 gap-1.5"
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  Mark as Resigned
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setShowTerminateConfirm(true)}
                  className="h-8 text-xs font-semibold gap-1.5"
                >
                  <UserX className="h-3.5 w-3.5" />
                  Terminate Employment
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* TAB 5: NOTIFICATION CONTROLS */}
          <TabsContent value="notifications" className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900">User Notification Controls</h3>
                <p className="text-xs text-gray-500">
                  Enable or mute specific FCM push and system alert categories for {displayName}. Click &quot;Save User Changes&quot; to apply.
                </p>
              </div>
            </div>
            <UserNotificationSwitches prefs={notifPrefs} onChange={setNotifPrefs} userRole={role} />
          </TabsContent>
        </Tabs>
      </Card>

      {/* Camera Dialog */}
      <Dialog
        open={showCamera}
        onOpenChange={(open) => {
          if (!open) stopCamera();
          setShowCamera(open);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Capture User Photo</DialogTitle>
            <DialogDescription className="text-xs">Center face and click Capture.</DialogDescription>
          </DialogHeader>
          <div className="rounded-xl overflow-hidden bg-black aspect-square">
            <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => { stopCamera(); setShowCamera(false); }}>
              Cancel
            </Button>
            <Button size="sm" onClick={capturePhoto} className="bg-[#2e5b3e] hover:bg-[#234730]">
              Capture Photo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Resign Confirm */}
      <AlertDialog open={showResignConfirm} onOpenChange={setShowResignConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark {displayName} as Resigned?</AlertDialogTitle>
            <AlertDialogDescription>
              This will set their employment type to Resigned and disable their login access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => handleOffboard('Resigned')} className="bg-amber-600 hover:bg-amber-700">
              Confirm Resigned
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Terminate Confirm */}
      <AlertDialog open={showTerminateConfirm} onOpenChange={setShowTerminateConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terminate {displayName}?</AlertDialogTitle>
            <AlertDialogDescription>
              This will mark their employment as Terminated and immediately revoke system access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => handleOffboard('Terminated')} className="bg-red-600 hover:bg-red-700">
              Confirm Termination
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
