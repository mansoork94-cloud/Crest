'use client';

import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { useRealtimeSubscription } from '@/lib/realtime-client';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useFirestore, useCollection, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { UserProfile, UserDutyStatus, UserStatus } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Button, buttonVariants } from '@/components/ui/button';
import { 
  UserCog, 
  Shield, 
  Briefcase, 
  User as UserIcon, 
  Check, 
  X, 
  Trash2, 
  Search, 
  Building, 
  Columns, 
  Clock, 
  Users, 
  Plane, 
  ChevronDown, 
  UserX, 
  UserMinus, 
  Building2,
  Plus,
  Pencil,
  Sparkles,
  CheckCircle2,
  KeyRound,
  Eye,
  EyeOff,
  Loader2,
  Smartphone,
  Monitor,
  Globe,
  Mail,
  BellRing,
  ArrowUp,
  ArrowDown,
  ArrowUpDown
} from 'lucide-react';
import { UserNotificationDialog } from '@/components/users/user-notification-controls';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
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
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { format } from 'date-fns';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import Link from 'next/link';

const roleIcons = {
  admin: <Shield className="h-3.5 w-3.5 text-red-500" />,
  manager: <UserCog className="h-3.5 w-3.5 text-blue-500" />,
  'project staff': <Briefcase className="h-3.5 w-3.5 text-emerald-500" />,
  sales: <UserIcon className="h-3.5 w-3.5 text-amber-500" />,
  client: <Building className="h-3.5 w-3.5 text-purple-500" />,
  'office-staff': <Building2 className="h-3.5 w-3.5 text-cyan-500" />,
  hr: <Users className="h-3.5 w-3.5 text-amber-500" />,
};

export default function UsersPage() {
  const { profile: currentUserProfile, isLoading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [activeTab, setActiveTab] = useState('company');

  // Set New Password modal state (single | selected | all)
  const [passwordDialogMode, setPasswordDialogMode] = useState<'single' | 'selected' | 'all' | null>(null);
  const [passwordTargetUser, setPasswordTargetUser] = useState<UserProfile | null>(null);
  const [excludeSelf, setExcludeSelf] = useState(true);
  const [excludeAdmins, setExcludeAdmins] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Change Email modal state
  const [emailTargetUser, setEmailTargetUser] = useState<UserProfile | null>(null);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [isUpdatingEmail, setIsUpdatingEmail] = useState(false);

  // Per-user Notification Controls modal state
  const [notifTargetUser, setNotifTargetUser] = useState<UserProfile | null>(null);

  // Device & Login Activity state
  type DeviceLoginRecord = {
    id: string;
    userId: string;
    platform: string;
    deviceModel: string;
    osVersion: string;
    appVersion: string;
    ipAddress: string;
    userAgent: string;
    loginAt?: string;
    loggedInAt?: string;
  };
  const [latestDevicesByUser, setLatestDevicesByUser] = useState<Record<string, DeviceLoginRecord>>({});
  const [deviceDialogUser, setDeviceDialogUser] = useState<UserProfile | null>(null);
  const [deviceHistory, setDeviceHistory] = useState<DeviceLoginRecord[]>([]);
  const [isLoadingDeviceHistory, setIsLoadingDeviceHistory] = useState(false);

  const loadDeviceLogins = useCallback(() => {
    if (!currentUserProfile || currentUserProfile.role !== 'admin') return;
    fetch('/api/admin/device-logins', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.latestByUser) {
          setLatestDevicesByUser(data.latestByUser);
        }
      })
      .catch(() => {});
  }, [currentUserProfile]);

  useEffect(() => {
    loadDeviceLogins();
  }, [loadDeviceLogins]);

  useRealtimeSubscription(['userDevices', 'users'], () => {
    loadDeviceLogins();
  });

  const openDeviceHistoryDialog = async (user: UserProfile) => {
    const userId = user.id || user.uid;
    setDeviceDialogUser(user);
    setDeviceHistory([]);
    setIsLoadingDeviceHistory(true);
    try {
      const res = await fetch(`/api/admin/device-logins?userId=${encodeURIComponent(userId)}`);
      if (res.ok) {
        const data = await res.json();
        const rows = Array.isArray(data?.history) ? data.history : Array.isArray(data?.data) ? data.data : [];
        setDeviceHistory(rows);
      }
    } catch {
      setDeviceHistory([]);
    } finally {
      setIsLoadingDeviceHistory(false);
    }
  };
  
  const [columnVisibility, setColumnVisibility] = useState({
    phoneNumber: true,
    role: true,
    branch: true,
    dutyStatus: true,
    status: true,
    lastLogin: true,
  });

  type UserSortKey = 'staffId' | 'name' | 'phoneNumber' | 'role' | 'branch' | 'dutyStatus' | 'status' | 'lastLogin';
  const [sortConfig, setSortConfig] = useState<{ key: UserSortKey; direction: 'asc' | 'desc' }>({
    key: 'staffId',
    direction: 'asc',
  });

  const requestSort = (key: UserSortKey) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: key === 'lastLogin' ? 'desc' : 'asc' };
    });
  };

  const renderSortIcon = (key: UserSortKey) => {
    if (sortConfig.key !== key) {
      return <ArrowUpDown className="ml-1 h-3 w-3 opacity-45 shrink-0" />;
    }
    return sortConfig.direction === 'asc'
      ? <ArrowUp className="ml-1 h-3 w-3 text-[#1d442d] shrink-0" />
      : <ArrowDown className="ml-1 h-3 w-3 text-[#1d442d] shrink-0" />;
  };

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: rawUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const users = useMemo(() => {
    if (!rawUsers) return [];
    return rawUsers.map((u: any) => ({
      ...u,
      uid: u.id || u.uid,
      id: u.id || u.uid,
    }));
  }, [rawUsers]);

  const { companyUsers, clientUsers, vacationUsers, inactiveUsers } = useMemo(() => {
    if (!users) {
      return { companyUsers: [], clientUsers: [], vacationUsers: [], inactiveUsers: [] };
    }

    const company: UserProfile[] = [];
    const client: UserProfile[] = [];
    const vacation: UserProfile[] = [];
    const inactive: UserProfile[] = [];

    users.forEach(user => {
      if (user.role === 'client') {
        client.push(user);
      } else {
        const isUserInactive = user.status === 'inactive' || user.status === 'disabled' || user.jobType === 'Resigned' || user.jobType === 'Terminated';
        if (isUserInactive) {
            inactive.push(user);
        } else {
            company.push(user);
            if (user.dutyStatus === 'on-vacation') {
                vacation.push(user);
            }
        }
      }
    });

    const getUserName = (u: UserProfile) =>
      (u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || '').toLowerCase();

    const getRoleLabel = (role?: string) => {
      if (!role) return 'unassigned';
      if (role === 'hr') return 'hr';
      if (role === 'office-staff') return 'office staff';
      if (role === 'project staff') return 'project staff';
      return role.toLowerCase();
    };

    const getDutyLabel = (u: UserProfile) => {
      if (u.jobType === 'Resigned' || u.jobType === 'Terminated') return 'n/a';
      return u.dutyStatus === 'on-vacation' ? 'vacation' : 'on duty';
    };

    const getLastLoginMs = (u: UserProfile) => {
      const uid = (u as any).id || u.uid;
      const latestDev = latestDevicesByUser[uid];
      const raw = latestDev?.loginAt || latestDev?.loggedInAt || u.lastLoginAt;
      if (!raw) return 0;
      const ts = new Date(raw).getTime();
      return Number.isNaN(ts) ? 0 : ts;
    };

    const sortAndFilterUsers = (userList: UserProfile[]) => {
      const dir = sortConfig.direction === 'asc' ? 1 : -1;
      const sorted = [...userList].sort((a, b) => {
        let cmp = 0;
        switch (sortConfig.key) {
          case 'staffId': {
            const aId = (a.staffId || '').trim();
            const bId = (b.staffId || '').trim();
            if (aId && !bId) return -1;
            if (!aId && bId) return 1;
            if (aId && bId) {
              cmp = aId.localeCompare(bId, undefined, { numeric: true, sensitivity: 'base' });
            }
            break;
          }
          case 'name': {
            cmp = getUserName(a).localeCompare(getUserName(b), undefined, { sensitivity: 'base' });
            break;
          }
          case 'phoneNumber': {
            const aPhone = (a.phoneNumber || '').trim();
            const bPhone = (b.phoneNumber || '').trim();
            if (aPhone && !bPhone) return -1;
            if (!aPhone && bPhone) return 1;
            cmp = aPhone.localeCompare(bPhone, undefined, { numeric: true, sensitivity: 'base' });
            break;
          }
          case 'role': {
            cmp = getRoleLabel(a.role).localeCompare(getRoleLabel(b.role), undefined, { sensitivity: 'base' });
            break;
          }
          case 'branch': {
            const aBr = String((a as any).branch || '').trim();
            const bBr = String((b as any).branch || '').trim();
            if (aBr && !bBr) return -1;
            if (!aBr && bBr) return 1;
            cmp = aBr.localeCompare(bBr, undefined, { sensitivity: 'base' });
            break;
          }
          case 'dutyStatus': {
            cmp = getDutyLabel(a).localeCompare(getDutyLabel(b), undefined, { sensitivity: 'base' });
            break;
          }
          case 'status': {
            const aStatus = (a.status || 'active').toLowerCase();
            const bStatus = (b.status || 'active').toLowerCase();
            cmp = aStatus.localeCompare(bStatus, undefined, { sensitivity: 'base' });
            break;
          }
          case 'lastLogin': {
            const aMs = getLastLoginMs(a);
            const bMs = getLastLoginMs(b);
            if (aMs > 0 && bMs === 0) return -1;
            if (aMs === 0 && bMs > 0) return 1;
            cmp = aMs - bMs;
            break;
          }
        }
        if (cmp !== 0) return cmp * dir;
        return getUserName(a).localeCompare(getUserName(b), undefined, { sensitivity: 'base' });
      });

      const byBranch =
        branchFilter === 'all'
          ? sorted
          : branchFilter === '__unassigned__'
            ? sorted.filter((u) => !String((u as any).branch || '').trim())
            : sorted.filter((u) => String((u as any).branch || '').trim() === branchFilter);

      if (!searchTerm) {
        return byBranch;
      }
      const lowercasedFilter = searchTerm.toLowerCase();
      return byBranch.filter(user => {
        const name = user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || '';
        const email = user.email || '';
        const phone = user.phoneNumber || '';
        const sid = user.staffId || '';
        const br = String((user as any).branch || '');
        return (
          name.toLowerCase().includes(lowercasedFilter) ||
          email.toLowerCase().includes(lowercasedFilter) ||
          phone.includes(lowercasedFilter) ||
          sid.toLowerCase().includes(lowercasedFilter) ||
          br.toLowerCase().includes(lowercasedFilter)
        );
      });
    };

    return {
      companyUsers: sortAndFilterUsers(company),
      clientUsers: sortAndFilterUsers(client),
      vacationUsers: sortAndFilterUsers(vacation),
      inactiveUsers: sortAndFilterUsers(inactive),
    };
  }, [users, searchTerm, branchFilter, sortConfig, latestDevicesByUser]);

  const branchOptions = useMemo(() => {
    const set = new Set<string>();
    (users || []).forEach((u) => {
      const b = String((u as any).branch || '').trim();
      if (b) set.add(b);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }, [users]);

  const isLoading = isAuthLoading || isUsersLoading;

  useEffect(() => {
    if (!isAuthLoading && currentUserProfile && currentUserProfile.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [currentUserProfile, isAuthLoading, router]);

  const openPasswordDialog = (user: UserProfile) => {
    setPasswordTargetUser(user);
    setPasswordDialogMode('single');
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
  };

  const openEmailDialog = (user: UserProfile) => {
    setEmailTargetUser(user);
    setNewUserEmail(user.email || '');
  };

  const closeEmailDialog = () => {
    setEmailTargetUser(null);
    setNewUserEmail('');
  };

  const handleChangeUserEmail = async () => {
    if (!emailTargetUser) return;
    const trimmed = newUserEmail.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast({
        variant: 'destructive',
        title: 'Invalid Email',
        description: 'Please enter a valid email address.',
      });
      return;
    }

    setIsUpdatingEmail(true);
    try {
      const res = await fetch('/api/auth/change-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: emailTargetUser.id || emailTargetUser.uid,
          newEmail: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update email address.');
      }
      toast({
        title: 'Email Updated',
        description: data.message || `Email updated to ${trimmed}.`,
      });
      closeEmailDialog();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Failed to Update Email',
        description: error.message || 'An error occurred while updating the email.',
      });
    } finally {
      setIsUpdatingEmail(false);
    }
  };

  const openBulkPasswordDialog = (mode: 'selected' | 'all') => {
    setPasswordTargetUser(null);
    setPasswordDialogMode(mode);
    setExcludeSelf(true);
    setExcludeAdmins(false);
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
  };

  const closePasswordDialog = () => {
    setPasswordDialogMode(null);
    setPasswordTargetUser(null);
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
  };

  const handleSetUserPassword = async () => {
    if (!passwordDialogMode) return;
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

    let requestBody: Record<string, any> = { newPassword };
    if (passwordDialogMode === 'single') {
      if (!passwordTargetUser) return;
      requestBody.userId = passwordTargetUser.id || passwordTargetUser.uid;
    } else if (passwordDialogMode === 'selected') {
      if (selectedUserIds.length === 0) return;
      requestBody.userIds = selectedUserIds;
    } else if (passwordDialogMode === 'all') {
      requestBody.applyToAll = true;
      requestBody.excludeSelf = excludeSelf;
      requestBody.excludeAdmins = excludeAdmins;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await fetch('/api/auth/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update password.');
      }
      toast({
        title: 'Password Updated',
        description: data.message || 'Password updated successfully.',
      });
      if (passwordDialogMode === 'selected') {
        setSelectedUserIds([]);
      }
      closePasswordDialog();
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

  const handleToggleDutyStatus = (uid: string, currentStatus: UserDutyStatus | undefined) => {
    if (!firestore) return;
    const newStatus: UserDutyStatus = currentStatus === 'on-vacation' ? 'on-duty' : 'on-vacation';
    const userRef = doc(firestore, 'users', uid);
    updateDocumentNonBlocking(userRef, { dutyStatus: newStatus });
    toast({
        title: 'Status Updated',
        description: `User is now ${newStatus.replace('-', ' ')}.`,
    });
  };

  const handleBatchDutyUpdate = async (newDutyStatus: UserDutyStatus) => {
      if (!firestore || selectedUserIds.length === 0) return;
      
      const batch = writeBatch(firestore);
      selectedUserIds.forEach(userId => {
          const userDocRef = doc(firestore, 'users', userId);
          batch.update(userDocRef, { dutyStatus: newDutyStatus });
      });

      try {
          await batch.commit();
          toast({
              title: 'Batch Update Successful',
              description: `${selectedUserIds.length} user(s) are now ${newDutyStatus.replace('-', ' ')}.`
          });
          setSelectedUserIds([]);
      } catch (error: any) {
          toast({
              variant: 'destructive',
              title: 'Batch Update Failed',
              description: error.message,
          });
      }
  };

  const handleBatchStatusUpdate = async (status: 'active' | 'disabled') => {
      if (!firestore || !currentUserProfile) return;
      
      const batch = writeBatch(firestore);
      const currentUid = currentUserProfile.uid || currentUserProfile.id;
      const usersToUpdate = selectedUserIds.filter(id => id !== currentUid);
      const selfUpdateAttempt = selectedUserIds.some(id => id === currentUid);

      if (selfUpdateAttempt && usersToUpdate.length < selectedUserIds.length) {
          toast({
              variant: 'destructive',
              title: 'Action Partially Forbidden',
              description: 'You cannot change your own status. Other selected users will be updated.',
          });
      }

      if (usersToUpdate.length === 0) {
        setSelectedUserIds([]);
        return;
      }

      usersToUpdate.forEach(userId => {
          const userDocRef = doc(firestore, 'users', userId);
          batch.update(userDocRef, { status });
      });

      try {
          await batch.commit();
          toast({
              title: 'Batch Update Successful',
              description: `${usersToUpdate.length} user(s) are now ${status}.`
          });
          setSelectedUserIds([]);
      } catch (error: any) {
          toast({
              variant: 'destructive',
              title: 'Batch Update Failed',
              description: error.message,
          });
      }
  };

  const handleBatchResign = async () => {
    const currentUid = currentUserProfile?.uid || currentUserProfile?.id;
    if (!firestore || !currentUserProfile || selectedUserIds.length === 0) return;
    
    const batch = writeBatch(firestore);
    const usersToUpdate = selectedUserIds.filter(id => id !== currentUid);

    if (usersToUpdate.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Action Forbidden',
        description: 'You cannot mark your own account as resigned.',
      });
      setSelectedUserIds([]);
      return;
    }

    usersToUpdate.forEach(userId => {
        const userDocRef = doc(firestore, 'users', userId);
        batch.update(userDocRef, { 
            jobType: 'Resigned',
            status: 'disabled',
            updatedAt: new Date().toISOString()
        });
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Action Successful',
            description: `${usersToUpdate.length} user(s) marked as Resigned and accounts disabled.`
        });
        setSelectedUserIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Action Failed',
            description: error.message,
        });
    }
  };

  const handleBatchTerminate = async () => {
    const currentUid = currentUserProfile?.uid || currentUserProfile?.id;
    if (!firestore || !currentUserProfile || selectedUserIds.length === 0) return;
    
    const batch = writeBatch(firestore);
    const usersToUpdate = selectedUserIds.filter(id => id !== currentUid);

    if (usersToUpdate.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Action Forbidden',
        description: 'You cannot terminate your own administrative account.',
      });
      setSelectedUserIds([]);
      return;
    }

    usersToUpdate.forEach(userId => {
        const userDocRef = doc(firestore, 'users', userId);
        batch.update(userDocRef, { 
            jobType: 'Terminated',
            status: 'disabled',
            updatedAt: new Date().toISOString()
        });
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Action Successful',
            description: `${usersToUpdate.length} user(s) terminated and access revoked.`
        });
        setSelectedUserIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Action Failed',
            description: error.message,
        });
    }
  };

  const handleBatchDelete = async () => {
      const currentUid = currentUserProfile?.uid || currentUserProfile?.id;
      if (!currentUserProfile) return;
      
      const usersToDelete = selectedUserIds.filter(id => id !== currentUid);
      const selfDeleteAttempt = selectedUserIds.some(id => id === currentUid);

      if (selfDeleteAttempt && usersToDelete.length < selectedUserIds.length) {
          toast({
              variant: 'destructive',
              title: 'Action Partially Forbidden',
              description: 'You cannot delete your own account. Other selected users will be deleted.',
          });
      }

      if (usersToDelete.length === 0) {
        setSelectedUserIds([]);
        setShowBatchDeleteConfirm(false);
        return;
      }

      try {
          const { apiDeleteDoc } = await import('@/lib/api-mutations');
          await Promise.all(usersToDelete.map(id => apiDeleteDoc(`users/${id}`)));
          toast({
              title: 'Batch Delete Successful',
              description: `${usersToDelete.length} user profile(s) deleted.`
          });
          setSelectedUserIds([]);
      } catch (error: any) {
          toast({
              variant: 'destructive',
              title: 'Batch Delete Failed',
              description: error.message,
          });
      }
      setShowBatchDeleteConfirm(false);
  };

  const usersForCurrentTab = activeTab === 'company' ? companyUsers : activeTab === 'client' ? clientUsers : activeTab === 'vacation' ? vacationUsers : inactiveUsers;

  const numSelected = selectedUserIds.length;
  const allSelected = usersForCurrentTab.length > 0 && usersForCurrentTab.every(u => selectedUserIds.includes(u.id || u.uid));
  const isIndeterminate = numSelected > 0 && !allSelected;

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedUserIds(usersForCurrentTab?.map(u => u.id || u.uid) || []);
    } else {
      setSelectedUserIds([]);
    }
  };

  const handleSelect = (userId: string, checked: boolean) => {
    setSelectedUserIds(prev =>
      checked ? [...prev, userId] : prev.filter(id => id !== userId)
    );
  };

  const handleColumnVisibilityChange = (key: keyof typeof columnVisibility, value: boolean) => {
    const currentUid = currentUserProfile?.uid || currentUserProfile?.id;
    if (!currentUid || !firestore) return;

    const newVisibility = {
        ...columnVisibility,
        [key]: value,
    };
    setColumnVisibility(newVisibility);

    const userDocRef = doc(firestore, 'users', currentUid);
    updateDocumentNonBlocking(userDocRef, {
        'dashboardSettings.userColumns': newVisibility,
    });
  };

  const renderUserTable = (usersToRender: UserProfile[]) => {
    const visibleCols = Object.values(columnVisibility).filter(Boolean).length;
    const colSpan = 4 + visibleCols;
    return (
    <Table>
      <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
        <TableRow className="hover:bg-transparent border-none">
          <TableHead className="w-[44px] pl-6 h-9">
            <Checkbox
              checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
              onCheckedChange={handleSelectAll}
              aria-label="Select all users"
              className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
            />
          </TableHead>
          <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9 w-28">
            <button type="button" onClick={() => requestSort('staffId')} className="inline-flex items-center whitespace-nowrap hover:text-[#1d442d] transition-colors cursor-pointer select-none">
              Staff ID
              {renderSortIcon('staffId')}
            </button>
          </TableHead>
          <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
            <button type="button" onClick={() => requestSort('name')} className="inline-flex items-center whitespace-nowrap hover:text-[#1d442d] transition-colors cursor-pointer select-none">
              User Profile
              {renderSortIcon('name')}
            </button>
          </TableHead>
          {columnVisibility.phoneNumber && (
            <TableHead className="hidden md:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
              <button type="button" onClick={() => requestSort('phoneNumber')} className="inline-flex items-center whitespace-nowrap hover:text-[#1d442d] transition-colors cursor-pointer select-none">
                Phone Number
                {renderSortIcon('phoneNumber')}
              </button>
            </TableHead>
          )}
          {columnVisibility.role && (
            <TableHead className="hidden md:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
              <button type="button" onClick={() => requestSort('role')} className="inline-flex items-center whitespace-nowrap hover:text-[#1d442d] transition-colors cursor-pointer select-none">
                Role
                {renderSortIcon('role')}
              </button>
            </TableHead>
          )}
          {columnVisibility.branch && (
            <TableHead className="hidden lg:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
              <button type="button" onClick={() => requestSort('branch')} className="inline-flex items-center whitespace-nowrap hover:text-[#1d442d] transition-colors cursor-pointer select-none">
                Branch
                {renderSortIcon('branch')}
              </button>
            </TableHead>
          )}
          {columnVisibility.dutyStatus && (activeTab !== 'client' && activeTab !== 'inactive') && (
            <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
              <button type="button" onClick={() => requestSort('dutyStatus')} className="inline-flex items-center whitespace-nowrap hover:text-[#1d442d] transition-colors cursor-pointer select-none">
                Duty Status
                {renderSortIcon('dutyStatus')}
              </button>
            </TableHead>
          )}
          {columnVisibility.status && (
            <TableHead className="text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
              <button type="button" onClick={() => requestSort('status')} className="inline-flex items-center whitespace-nowrap hover:text-[#1d442d] transition-colors cursor-pointer select-none">
                Account Status
                {renderSortIcon('status')}
              </button>
            </TableHead>
          )}
          {columnVisibility.lastLogin && (
            <TableHead className="hidden sm:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
              <button type="button" onClick={() => requestSort('lastLogin')} className="inline-flex items-center whitespace-nowrap hover:text-[#1d442d] transition-colors cursor-pointer select-none">
                Last Login &amp; Device
                {renderSortIcon('lastLogin')}
              </button>
            </TableHead>
          )}
          <TableHead className="pr-6 text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="divide-y divide-border/40">
        {usersToRender && usersToRender.length > 0 ? (
          usersToRender.map(user => {
            const userId = user.id || user.uid;
            const isInactive = user.jobType === 'Resigned' || user.jobType === 'Terminated';
            const nameDisplay = user.displayName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email;
            const initialLetter = nameDisplay ? nameDisplay.charAt(0).toUpperCase() : 'U';

            return (
            <TableRow 
              key={userId} 
              data-state={selectedUserIds.includes(userId) ? "selected" : ""}
              onClick={() => router.push(`/users/${userId}/edit`)}
              className="cursor-pointer hover:bg-muted/40 transition-colors group"
            >
              <TableCell className="pl-6 py-3.5" onClick={(e) => e.stopPropagation()}>
                <Checkbox
                  checked={selectedUserIds.includes(userId)}
                  onCheckedChange={(checked) => handleSelect(userId, !!checked)}
                  aria-label={`Select user ${nameDisplay}`}
                />
              </TableCell>
              <TableCell className="py-3.5">
                {user.staffId ? (
                  <Badge variant="outline" className="font-mono text-[11px] font-bold bg-[#edf6f0] text-[#2e5b3e] border-emerald-200">
                    {user.staffId}
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="py-3.5">
                <div className="flex items-center gap-3">
                  <Avatar className="h-9 w-9 rounded-xl border border-border/60">
                    <AvatarImage src={user.photoURL || undefined} className="object-cover" />
                    <AvatarFallback className="text-xs font-bold bg-primary/10 text-primary">
                      {initialLetter}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground block group-hover:text-primary transition-colors">
                        {nameDisplay}
                      </span>
                      {isInactive && (
                        <Badge 
                          variant="outline" 
                          className={cn(
                            "text-[9px] font-extrabold uppercase px-1.5 py-0 rounded-md tracking-wider",
                            user.jobType === 'Terminated' ? "bg-red-500/10 text-red-500 border-red-500/20" : "bg-muted text-muted-foreground"
                          )}
                        >
                          {user.jobType}
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">{user.email}</span>
                  </div>
                </div>
              </TableCell>
              
              {columnVisibility.phoneNumber && (
                <TableCell className="py-3.5 hidden md:table-cell text-xs font-medium text-foreground/80">
                  {user.phoneNumber || <span className="text-muted-foreground">—</span>}
                </TableCell>
              )}
              
              {columnVisibility.role && (
                <TableCell className="py-3.5 hidden md:table-cell">
                  <div className="flex items-center gap-1.5 text-xs font-semibold capitalize text-foreground/90">
                    {roleIcons[user.role as keyof typeof roleIcons] || <UserIcon className="h-3.5 w-3.5 text-muted-foreground" />}
                    <span>{user.role === 'hr' ? 'HR' : user.role === 'office-staff' ? 'Office Staff' : user.role === 'project staff' ? 'Project Staff' : (user.role || 'Unassigned')}</span>
                  </div>
                </TableCell>
              )}

              {columnVisibility.branch && (
                <TableCell className="py-3.5 hidden lg:table-cell">
                  {(user as any).branch ? (
                    <Badge variant="outline" className="text-[11px] font-semibold bg-emerald-50/70 text-[#2e5b3e] border-emerald-200/80 whitespace-nowrap">
                      {(user as any).branch}
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
              )}

              {columnVisibility.dutyStatus && (activeTab !== 'client' && activeTab !== 'inactive') && (
                <TableCell className="py-3.5" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-2">
                    <Switch 
                      checked={user.dutyStatus !== 'on-vacation'} 
                      onCheckedChange={() => handleToggleDutyStatus(userId, user.dutyStatus)}
                      disabled={isInactive}
                    />
                    <Badge variant="outline" className={cn(
                      "text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full tracking-wider border-none",
                      isInactive ? "bg-muted text-muted-foreground" :
                      user.dutyStatus === 'on-vacation' ? "bg-amber-500/15 text-amber-500 border border-amber-500/30" : "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
                    )}>
                      {isInactive ? 'N/A' : (user.dutyStatus === 'on-vacation' ? 'Vacation' : 'On Duty')}
                    </Badge>
                  </div>
                </TableCell>
              )}

              {columnVisibility.status && (
                <TableCell className="py-3.5">
                  <Badge 
                    variant={user.status === 'active' ? 'default' : 'destructive'} 
                    className={cn(
                      "text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full tracking-wider gap-1 shadow-none",
                      user.status === 'active' ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 hover:bg-emerald-500/20" : ""
                    )}
                  >
                    <span className={cn("w-1.5 h-1.5 rounded-full", user.status === 'active' ? "bg-emerald-500 animate-pulse" : "bg-destructive-foreground")} />
                    {user.status || 'Active'}
                  </Badge>
                </TableCell>
              )}

              {columnVisibility.lastLogin && (() => {
                const latestDev = latestDevicesByUser[userId];
                const loginTime = latestDev?.loginAt || latestDev?.loggedInAt || user.lastLoginAt;
                const isMobilePlatform = latestDev?.platform === 'Android' || latestDev?.platform === 'iOS';
                return (
                <TableCell className="py-3.5 hidden sm:table-cell" onClick={(e) => { e.stopPropagation(); openDeviceHistoryDialog(user); }}>
                  {latestDev || loginTime ? (
                    <div className="space-y-0.5 cursor-pointer group/dev">
                      {latestDev && (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground/90 group-hover/dev:text-primary transition-colors">
                          {isMobilePlatform ? (
                            <Smartphone className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          ) : (
                            <Monitor className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                          )}
                          <span className="truncate max-w-[160px]" title={`${latestDev.platform} • ${latestDev.deviceModel}`}>
                            {latestDev.deviceModel || latestDev.platform}
                          </span>
                        </div>
                      )}
                      {loginTime && (
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3 text-muted-foreground shrink-0" />
                          <span>{format(new Date(loginTime), 'MMM dd, p')}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground italic">No logins recorded</span>
                  )}
                </TableCell>
                );
              })()}

              <TableCell className="py-3.5 pr-6 text-right" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-xl opacity-80 group-hover:opacity-100 hover:bg-blue-500/10 hover:text-blue-600 transition-all"
                    onClick={() => openDeviceHistoryDialog(user)}
                    title="Device & Login Activity"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-xl opacity-80 group-hover:opacity-100 hover:bg-purple-500/10 hover:text-purple-700 transition-all"
                    onClick={() => setNotifTargetUser(user)}
                    title="Notification Controls"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-xl opacity-80 group-hover:opacity-100 hover:bg-emerald-500/10 hover:text-emerald-700 transition-all"
                    onClick={() => openEmailDialog(user)}
                    title="Change Email"
                  >
                    <Mail className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-xl opacity-80 group-hover:opacity-100 hover:bg-amber-500/10 hover:text-amber-600 transition-all"
                    onClick={() => openPasswordDialog(user)}
                    title="Set New Password"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8 rounded-xl opacity-80 group-hover:opacity-100 hover:bg-primary/10 hover:text-primary transition-all"
                    onClick={() => router.push(`/users/${userId}/edit`)}
                    title="Edit User"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          );
        })
      ) : (
        <TableRow>
          <TableCell colSpan={colSpan} className="text-center py-12">
            <div className="flex flex-col items-center justify-center space-y-3">
              <div className="p-3 rounded-full bg-muted">
                <Users className="h-6 w-6 text-muted-foreground" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold">No users found</p>
                <p className="text-xs text-muted-foreground">
                  {searchTerm ? 'No user accounts match your search filter.' : 'No users currently registered under this category.'}
                </p>
              </div>
            </div>
          </TableCell>
        </TableRow>
      )}
      </TableBody>
    </Table>
    );
  };

  if (isLoading || currentUserProfile?.role !== 'admin') {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-9 w-48 rounded-xl" />
          <Skeleton className="h-10 w-36 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
        <Card className="rounded-2xl">
          <CardHeader><Skeleton className="h-6 w-36" /></CardHeader>
          <CardContent><Skeleton className="h-64 w-full rounded-xl" /></CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <PageHeroBanner
        title="User Management"
        subtitle="Manage user roles, duty statuses, security access, and organizational accounts."
        badge={`${users.length} Total`}
        icon={<Briefcase className="h-5 w-5" />}
        actions={
          <>
            <Button
              type="button"
              onClick={() => openBulkPasswordDialog('all')}
              className="rounded-xl px-4 h-9 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-amber-950 shadow-xs"
            >
              <KeyRound className="mr-1.5 h-4 w-4" />
              Change All Passwords
            </Button>
          </>
        }
      />

      {/* KPI Cards Grid */}
      <MatrixKpiGrid>
        <MatrixKpiCard
          label="Company Staff"
          value={companyUsers.length}
          iconBgClassName="bg-[#edf6f0] text-[#2e5b3e]"
          icon={<Briefcase className="h-4.5 w-4.5" />}
        />

        <MatrixKpiCard
          label="On Vacation"
          value={vacationUsers.length}
          valueClassName="text-amber-700"
          iconBgClassName="bg-amber-50 text-amber-600"
          icon={<Plane className="h-4.5 w-4.5" />}
        />

        <MatrixKpiCard
          label="Client Users"
          value={clientUsers.length}
          valueClassName="text-purple-700"
          iconBgClassName="bg-purple-50 text-purple-600"
          icon={<Building2 className="h-4.5 w-4.5" />}
        />

        <MatrixKpiCard
          label="Inactive / Resigned"
          value={inactiveUsers.length}
          valueClassName="text-rose-700"
          iconBgClassName="bg-rose-50 text-rose-600"
          icon={<UserX className="h-4.5 w-4.5" />}
        />
      </MatrixKpiGrid>

      {/* Batch Actions Header */}
      {numSelected > 0 && (
        <div className="flex flex-wrap items-center justify-between bg-primary/10 border border-primary/30 p-3.5 rounded-2xl shadow-md gap-3">
          <div className="flex items-center gap-2 pl-2">
            <Shield className="h-5 w-5 text-primary" />
            <span className="text-sm font-semibold">{numSelected} user{numSelected > 1 ? 's' : ''} selected</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="rounded-xl text-xs font-medium gap-1">
                  Batch Actions <ChevronDown className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-xl">
                <DropdownMenuLabel className="text-xs">Update Status</DropdownMenuLabel>
                <DropdownMenuItem className="text-xs rounded-lg cursor-pointer" onClick={() => handleBatchStatusUpdate('active')}>
                  <Check className="mr-2 h-3.5 w-3.5 text-emerald-500" /> Enable Account Access
                </DropdownMenuItem>
                <DropdownMenuItem className="text-xs rounded-lg cursor-pointer" onClick={() => handleBatchStatusUpdate('disabled')}>
                  <X className="mr-2 h-3.5 w-3.5 text-red-500" /> Disable Account Access
                </DropdownMenuItem>
                
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs">Duty Status</DropdownMenuLabel>
                <DropdownMenuItem className="text-xs rounded-lg cursor-pointer" onClick={() => handleBatchDutyUpdate('on-duty')}>
                  <CheckCircle2 className="mr-2 h-3.5 w-3.5 text-emerald-500" /> Mark On Duty
                </DropdownMenuItem>
                <DropdownMenuItem className="text-xs rounded-lg cursor-pointer" onClick={() => handleBatchDutyUpdate('on-vacation')}>
                  <Plane className="mr-2 h-3.5 w-3.5 text-amber-500" /> Mark On Vacation
                </DropdownMenuItem>

                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs">Security</DropdownMenuLabel>
                <DropdownMenuItem className="text-xs rounded-lg cursor-pointer text-amber-600" onClick={() => openBulkPasswordDialog('selected')}>
                  <KeyRound className="mr-2 h-3.5 w-3.5" /> Set Password for Selected ({numSelected})
                </DropdownMenuItem>

                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs">Employment</DropdownMenuLabel>
                <DropdownMenuItem className="text-xs rounded-lg cursor-pointer text-amber-600" onClick={handleBatchResign}>
                  <UserMinus className="mr-2 h-3.5 w-3.5" /> Mark Resigned
                </DropdownMenuItem>
                <DropdownMenuItem className="text-xs rounded-lg cursor-pointer text-red-600" onClick={handleBatchTerminate}>
                  <UserX className="mr-2 h-3.5 w-3.5" /> Terminate Employment
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)} className="rounded-xl font-medium text-xs">
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
            </Button>
          </div>
        </div>
      )}

      {/* Main Content Tabs & Table Container */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <TabsList className="bg-gray-100/70 p-1 rounded-xl border border-gray-200/50 h-9.5 w-full sm:w-auto overflow-x-auto justify-start">
                <TabsTrigger value="company" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  Company Staff ({companyUsers.length})
                </TabsTrigger>
                <TabsTrigger value="vacation" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  On Vacation ({vacationUsers.length})
                </TabsTrigger>
                <TabsTrigger value="client" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  Clients ({clientUsers.length})
                </TabsTrigger>
                <TabsTrigger value="inactive" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  Inactive ({inactiveUsers.length})
                </TabsTrigger>
              </TabsList>

              <div className="flex flex-wrap items-center gap-2.5">
                <Select value={branchFilter} onValueChange={setBranchFilter}>
                  <SelectTrigger className="h-9 w-full sm:w-48 rounded-xl text-xs bg-background">
                    <Building2 className="h-3.5 w-3.5 mr-1.5 text-[#2e5b3e] shrink-0" />
                    <SelectValue placeholder="All Branches" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" className="text-xs font-semibold">All Branches</SelectItem>
                    {branchOptions.map((b) => (
                      <SelectItem key={b} value={b} className="text-xs">
                        {b}
                      </SelectItem>
                    ))}
                    <SelectItem value="__unassigned__" className="text-xs text-muted-foreground">Unassigned</SelectItem>
                  </SelectContent>
                </Select>

                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by name, email, phone..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-9 rounded-xl text-xs bg-background"
                  />
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs gap-1.5 shrink-0">
                      <Columns className="h-3.5 w-3.5" /> Columns
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="rounded-xl">
                    <DropdownMenuLabel className="text-xs">Toggle columns</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {Object.keys(columnVisibility).map((key) => (
                      <DropdownMenuCheckboxItem
                        key={key}
                        className="capitalize text-xs rounded-lg"
                        checked={columnVisibility[key as keyof typeof columnVisibility]}
                        onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                      >
                        {key === 'lastLogin' ? 'Last Active' : key === 'dutyStatus' ? 'Duty Status' : key.replace(/([A-Z])/g, ' $1')}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="company" className="m-0">
              {renderUserTable(companyUsers)}
            </TabsContent>

            <TabsContent value="vacation" className="m-0">
              {renderUserTable(vacationUsers)}
            </TabsContent>

            <TabsContent value="client" className="m-0">
              {renderUserTable(clientUsers)}
            </TabsContent>

            <TabsContent value="inactive" className="m-0">
              {renderUserTable(inactiveUsers)}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      {/* Set New Password Dialog (Single, Selected, or All Users) */}
      <Dialog open={Boolean(passwordDialogMode)} onOpenChange={(open) => { if (!open) closePasswordDialog(); }}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              {passwordDialogMode === 'all'
                ? 'Change All Users Password'
                : passwordDialogMode === 'selected'
                  ? `Set Password for ${selectedUserIds.length} Selected User${selectedUserIds.length > 1 ? 's' : ''}`
                  : 'Set New Password'}
            </DialogTitle>
            <DialogDescription>
              {passwordDialogMode === 'all' ? (
                <>Set a new login password across all user accounts in the system ({users.length} total users).</>
              ) : passwordDialogMode === 'selected' ? (
                <>Set a new login password for the <strong className="text-foreground">{selectedUserIds.length}</strong> selected user account(s).</>
              ) : (
                <>
                  Set a new login password for{' '}
                  <strong className="text-foreground">
                    {passwordTargetUser?.displayName || passwordTargetUser?.email}
                  </strong>{' '}
                  ({passwordTargetUser?.email}).
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {passwordDialogMode === 'all' && (
              <div className="space-y-2.5 rounded-xl border bg-amber-500/5 border-amber-500/20 p-3">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="exclude-self-pw"
                    checked={excludeSelf}
                    onCheckedChange={(checked) => setExcludeSelf(Boolean(checked))}
                  />
                  <Label htmlFor="exclude-self-pw" className="text-xs font-medium cursor-pointer">
                    Keep my own current admin password unchanged
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="exclude-admins-pw"
                    checked={excludeAdmins}
                    onCheckedChange={(checked) => setExcludeAdmins(Boolean(checked))}
                  />
                  <Label htmlFor="exclude-admins-pw" className="text-xs font-medium cursor-pointer">
                    Skip all Admin accounts (update non-admin users only)
                  </Label>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="dialog-new-password">New Password</Label>
              <div className="relative">
                <Input
                  id="dialog-new-password"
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
              <Label htmlFor="dialog-confirm-password">Confirm Password</Label>
              <Input
                id="dialog-confirm-password"
                type={showNewPassword ? 'text' : 'password'}
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={closePasswordDialog} disabled={isUpdatingPassword} className="rounded-xl">
              Cancel
            </Button>
            <Button
              onClick={handleSetUserPassword}
              disabled={isUpdatingPassword || !newPassword || !confirmPassword}
              className="rounded-xl gap-2"
            >
              {isUpdatingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              {isUpdatingPassword
                ? 'Updating...'
                : passwordDialogMode === 'all'
                  ? 'Update All Passwords'
                  : 'Set New Password'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Device & Login Activity Dialog */}
      <Dialog open={Boolean(deviceDialogUser)} onOpenChange={(open) => { if (!open) setDeviceDialogUser(null); }}>
        <DialogContent className="sm:max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-primary" />
              Device &amp; Login Activity
            </DialogTitle>
            <DialogDescription>
              Recent logins and device details for{' '}
              <strong className="text-foreground">
                {deviceDialogUser?.displayName || deviceDialogUser?.email}
              </strong>{' '}
              ({deviceDialogUser?.email})
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[420px] overflow-y-auto space-y-2.5 py-2 pr-1">
            {isLoadingDeviceHistory ? (
              <div className="flex items-center justify-center py-10 text-muted-foreground gap-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading device login history...
              </div>
            ) : deviceHistory.length === 0 ? (
              <div className="text-center py-10 space-y-1">
                <p className="text-sm font-medium text-foreground">No device logins recorded yet</p>
                <p className="text-xs text-muted-foreground">
                  Device details will appear here automatically the next time this user signs in on Web, Android, or iOS.
                </p>
              </div>
            ) : (
              deviceHistory.map((item, idx) => {
                const isMobile = item.platform === 'Android' || item.platform === 'iOS';
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-xl border p-3 space-y-1.5",
                      idx === 0 ? "border-primary/30 bg-primary/5" : "border-border/60 bg-muted/20"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {isMobile ? (
                          <Smartphone className="h-4 w-4 text-emerald-500 shrink-0" />
                        ) : (
                          <Monitor className="h-4 w-4 text-blue-500 shrink-0" />
                        )}
                        <span className="font-semibold text-sm truncate">
                          {item.deviceModel || item.platform}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] font-bold px-2 py-0 rounded-full",
                            item.platform === 'Android'
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                              : item.platform === 'iOS'
                                ? "bg-purple-500/10 text-purple-600 border-purple-500/30"
                                : "bg-blue-500/10 text-blue-600 border-blue-500/30"
                          )}
                        >
                          {item.platform}
                        </Badge>
                        {idx === 0 && (
                          <Badge variant="outline" className="text-[10px] font-bold px-2 py-0 rounded-full bg-primary/10 text-primary border-primary/20">
                            Latest
                          </Badge>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        {(item.loginAt || item.loggedInAt) ? format(new Date((item.loginAt || item.loggedInAt)!), 'MMM dd, yyyy p') : '—'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground pl-6">
                      {item.osVersion && <span>OS: <strong className="text-foreground/80 font-medium">{item.osVersion}</strong></span>}
                      {item.appVersion && <span>App: <strong className="text-foreground/80 font-medium">v{item.appVersion}</strong></span>}
                      {item.ipAddress && (
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3 w-3" />
                          <span className="font-mono text-[11px]">{item.ipAddress}</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeviceDialogUser(null)} className="rounded-xl">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change User Email Dialog */}
      <Dialog open={!!emailTargetUser} onOpenChange={(open) => { if (!open) closeEmailDialog(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-4 w-4" />
              Change User Email
            </DialogTitle>
            <DialogDescription>
              Update login email for {emailTargetUser?.displayName || emailTargetUser?.email}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Current Email</Label>
              <Input
                value={emailTargetUser?.email || ''}
                disabled
                className="h-9 text-xs bg-muted/40"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">New Email Address *</Label>
              <Input
                type="email"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="new.email@company.com"
                className="h-9 text-xs"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleChangeUserEmail();
                  }
                }}
              />
              <p className="text-[11px] text-muted-foreground">
                The user will sign in with this new email across Web, Android, and iOS.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeEmailDialog} disabled={isUpdatingEmail} className="rounded-xl">
              Cancel
            </Button>
            <Button
              onClick={handleChangeUserEmail}
              disabled={isUpdatingEmail || !newUserEmail.trim()}
              className="rounded-xl bg-[#2e5b3e] hover:bg-[#234730] text-white"
            >
              {isUpdatingEmail ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Mail className="h-4 w-4 mr-1.5" />}
              Update Email
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UserNotificationDialog
        user={notifTargetUser}
        onClose={() => setNotifTargetUser(null)}
      />

      {/* Batch Delete Confirmation Dialog */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Permanent Deletion</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete {numSelected} user account(s)? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={cn(buttonVariants({ variant: "destructive" }), "rounded-xl")}>
              Delete Permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
