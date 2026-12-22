import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { crestApi, DEFAULT_SERVER_URL } from './src/api/crestApi';

const EAS_PROJECT_ID = 'e4f0c30f-3f75-4851-aafe-88cc39622285';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});
import { Colors } from './src/theme';
import { useResponsive } from './src/utils/responsive';
import { CompanyLogo, CrestModalFooter, CrestModalShell, EmptyStateCard, LaunchSplashOverlay, UserAvatar } from './src/components/Common';
import { LoginScreen } from './src/screens/LoginScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { ManagerDashboardScreen } from './src/screens/ManagerDashboardScreen';
import { AttendanceScreen } from './src/screens/AttendanceScreen';
import { ProjectsScreen } from './src/screens/ProjectsScreen';
import { TasksScreen, TasksSubTab } from './src/screens/TasksScreen';
import { FieldScreen, FieldSubTab } from './src/screens/FieldScreen';
import { ProfileModal } from './src/screens/ProfileScreen';
import { ScheduleBuilderModal } from './src/screens/ScheduleBuilderModal';
import {
  AdminUserFormModal,
  CreatableModuleType,
  CreateModuleEntryModal,
} from './src/screens/MobileCreateModals';
import {
  AdminBusinessScreen,
  AdminOverviewScreen,
  AdminPeopleScreen,
} from './src/screens/AdminScreens';
import {
  AdminMobileSummary,
  AmcItem,
  AnnouncementItem,
  AppNotificationItem,
  AssignedAssetVerificationItem,
  AttendanceRecord,
  AttendanceRequestItem,
  CompanyProfileInfo,
  DailyScheduleSummary,
  MonthlyAssetVerificationSummary,
  DailyTaskLogEntry,
  GeneralTaskItem,
  InspectionItemData,
  LeaveBalanceSummary,
  ProjectItem,
  SiteVisitItem,
  StaffUser,
  ToolItem,
  TroubleshootingItem,
  UserPointsSummary,
  UserSession,
  SavedAccount,
} from './src/types';

type MainTab = 'home' | 'attend' | 'projects' | 'tasks' | 'field';
type AdminTab = 'overview' | 'people' | 'ops' | 'field' | 'business';

const TABS: {
  key: MainTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}[] = [
    { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
    { key: 'attend', label: 'Attend', icon: 'finger-print-outline', activeIcon: 'finger-print' },
    { key: 'projects', label: 'Projects', icon: 'folder-outline', activeIcon: 'folder' },
    { key: 'tasks', label: 'Tasks', icon: 'construct-outline', activeIcon: 'construct' },
    { key: 'field', label: 'Field', icon: 'briefcase-outline', activeIcon: 'briefcase' },
  ];

const ADMIN_TABS: {
  key: AdminTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}[] = [
    { key: 'overview', label: 'Overview', icon: 'grid-outline', activeIcon: 'grid' },
    { key: 'people', label: 'People', icon: 'people-outline', activeIcon: 'people' },
    { key: 'ops', label: 'Ops', icon: 'layers-outline', activeIcon: 'layers' },
    { key: 'field', label: 'Field', icon: 'briefcase-outline', activeIcon: 'briefcase' },
    { key: 'business', label: 'Business', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
  ];

const MANAGER_TABS: {
  key: MainTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}[] = [
    { key: 'home', label: 'Hub', icon: 'pulse-outline', activeIcon: 'pulse' },
    { key: 'attend', label: 'Attend', icon: 'finger-print-outline', activeIcon: 'finger-print' },
    { key: 'projects', label: 'Projects', icon: 'folder-outline', activeIcon: 'folder' },
    { key: 'tasks', label: 'Tasks', icon: 'construct-outline', activeIcon: 'construct' },
    { key: 'field', label: 'Field', icon: 'briefcase-outline', activeIcon: 'briefcase' },
  ];

export default function App() {
  return (
    <SafeAreaProvider>
      <CrestAppRoot />
    </SafeAreaProvider>
  );
}

function CrestAppRoot() {
  const insets = useSafeAreaInsets();
  const { isTablet, isSmallPhone, horizontalPadding, hitSlop } = useResponsive();
  const [booting, setBooting] = useState(true);
  const [splashMinElapsed, setSplashMinElapsed] = useState(false);
  const loadInFlightRef = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setSplashMinElapsed(true), 500);
    return () => clearTimeout(t);
  }, []);
  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER_URL);
  const [companyProfile, setCompanyProfile] = useState<CompanyProfileInfo>({
    name: 'CREST',
    logoUrl: null,
  });
  const [user, setUser] = useState<UserSession | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [adminOpsSub, setAdminOpsSub] = useState<'projects' | 'tasks'>('projects');
  const [managerAttendSub, setManagerAttendSub] = useState<'punch' | 'team'>('punch');
  const [adminSummary, setAdminSummary] = useState<AdminMobileSummary | null>(null);
  const [adminRequests, setAdminRequests] = useState<AttendanceRequestItem[]>([]);
  const [tasksSubTab, setTasksSubTab] = useState<TasksSubTab>('troubleshooting');
  const [fieldSubTab, setFieldSubTab] = useState<FieldSubTab>('ppm');
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
  const [focusedInspectionId, setFocusedInspectionId] = useState<string | null>(null);

  const [showNotifModal, setShowNotifModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>([]);
  const [showAccountSwitcher, setShowAccountSwitcher] = useState(false);
  const [showAddAccountModal, setShowAddAccountModal] = useState(false);
  const [addAccEmail, setAddAccEmail] = useState('');
  const [addAccPassword, setAddAccPassword] = useState('');
  const [addAccServerUrl, setAddAccServerUrl] = useState(DEFAULT_SERVER_URL);
  const [addAccError, setAddAccError] = useState<string | null>(null);
  const [scheduleBuilderDate, setScheduleBuilderDate] = useState<string | null>(null);
  const [creatingModuleType, setCreatingModuleType] = useState<CreatableModuleType | null>(null);
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [editingAdminUser, setEditingAdminUser] = useState<import('./src/types').AdminUserRecord | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Domain state
  const [points, setPoints] = useState<UserPointsSummary>({
    totalPoints: 0,
    monthlyPoints: 0,
    isEnabled: true,
  });
  const [dailySchedule, setDailySchedule] = useState<DailyScheduleSummary | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [assetVerification, setAssetVerification] =
    useState<MonthlyAssetVerificationSummary | null>(null);
  const [leaveBalance, setLeaveBalance] = useState<LeaveBalanceSummary | null>(null);
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [siteDetails, setSiteDetails] = useState<import('./src/types').SiteDetailItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [troubleshootingList, setTroubleshootingList] = useState<TroubleshootingItem[]>([]);
  const [generalTasks, setGeneralTasks] = useState<GeneralTaskItem[]>([]);
  const [amcs, setAmcs] = useState<AmcItem[]>([]);
  const [siteVisits, setSiteVisits] = useState<SiteVisitItem[]>([]);
  const [inspections, setInspections] = useState<InspectionItemData[]>([]);
  const [tools, setTools] = useState<ToolItem[]>([]);
  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);

  const showToast = useCallback((msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => {
      setBannerMsg((cur) => (cur === msg ? null : cur));
    }, 3000);
  }, []);

  const loadAllData = useCallback(async (session: UserSession, silent = false) => {
    if (silent && loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    if (!silent) setRefreshing(true);
    try {
      const savedList = await crestApi.getSavedAccounts();
      const isAdminRole = ['admin', 'administrator', 'manager'].includes(
        String(session.role || '').toLowerCase()
      );
      const [
        profileRes,
        pointsRes,
        scheduleRes,
        attRes,
        projRes,
        tsRes,
        gtRes,
        amcRes,
        svRes,
        inspRes,
        notifRes,
        staffRes,
        leaveBalRes,
        announcementsRes,
        assetVerifRes,
        siteDetailsRes,
        allToolsRes,
        adminSummaryRes,
        adminReqsRes,
      ] = await Promise.all([
        silent ? Promise.resolve(null) : crestApi.getCompanyProfile(),
        crestApi.getUserPoints(),
        crestApi.getMyDailySchedule(),
        crestApi.getAttendances(session.uid),
        crestApi.getProjects(session.uid, session.role),
        crestApi.getTroubleshooting(session.uid, session.role),
        crestApi.getGeneralTasks(session.uid, session.role),
        crestApi.getAmcs(session.uid, session.role),
        crestApi.getSiteVisits(session.uid, session.role),
        crestApi.getInspections(session.uid, session.role),
        crestApi.getNotificationsForAccounts(savedList, session),
        crestApi.getStaffUsers(),
        crestApi.getMyLeaveBalance(),
        crestApi.getAnnouncements(),
        crestApi.getMyAssetVerification(),
        crestApi.getSiteDetails(),
        crestApi.getAllToolsUnfiltered(),
        isAdminRole ? crestApi.getAdminMobileSummary() : Promise.resolve(null),
        isAdminRole ? crestApi.getAttendanceRequests() : Promise.resolve(null),
      ]);
      if (profileRes) setCompanyProfile(profileRes);
      setPoints(pointsRes);
      setDailySchedule(scheduleRes);
      setLeaveBalance(leaveBalRes);
      setAnnouncements(announcementsRes);
      setAssetVerification(assetVerifRes);
      setAttendances(attRes);
      setSiteDetails(siteDetailsRes);
      setProjects(projRes);
      setTroubleshootingList(tsRes);
      setGeneralTasks(gtRes);
      setAmcs(amcRes);
      setSiteVisits(svRes);
      setInspections(inspRes);
      setTools(
        crestApi.filterToolsForUser(
          allToolsRes,
          session.uid,
          session.role,
          projRes.map((p) => p.id)
        )
      );
      setNotifications(notifRes);
      setStaffUsers(staffRes);
      if (isAdminRole) {
        if (adminSummaryRes) setAdminSummary(adminSummaryRes);
        if (adminReqsRes) setAdminRequests(adminReqsRes.data);
      }
    } catch {
      // keep existing state on transient LAN error
    } finally {
      loadInFlightRef.current = false;
      if (!silent) setRefreshing(false);
    }
  }, []);

  const handleSubmitAssetVerification = useCallback(
    async (month: string, items: AssignedAssetVerificationItem[]) => {
      setIsBusy(true);
      try {
        const count = await crestApi.submitAssetVerification(month, items);
        const fresh = await crestApi.getMyAssetVerification();
        setAssetVerification(fresh);
        showToast(`Verified ${count} assigned asset(s)`);
      } catch (e: any) {
        Alert.alert('Verification Failed', e?.message || 'Could not verify assets');
      } finally {
        setIsBusy(false);
      }
    },
    [showToast]
  );

  const handlePublishAnnouncement = useCallback(
    async (payload: {
      title: string;
      message: string;
      priority: 'normal' | 'important' | 'urgent';
      targetRoles: string[];
      targetUserIds?: string[];
    }) => {
      if (!user) return;
      setIsBusy(true);
      try {
        const count = await crestApi.publishAnnouncement(payload);
        const fresh = await crestApi.getAnnouncements();
        setAnnouncements(fresh);
        showToast(`Announcement sent to ${count} user(s)`);
      } catch (e: any) {
        Alert.alert('Announcement Failed', e?.message || 'Could not publish announcement');
      } finally {
        setIsBusy(false);
      }
    },
    [user, showToast]
  );

  const handleDeleteAnnouncement = useCallback(
    async (id: string) => {
      setIsBusy(true);
      try {
        await crestApi.deleteAnnouncement(id);
        setAnnouncements((prev) => prev.filter((a) => a.id !== id));
        showToast('Announcement deleted');
      } catch (e: any) {
        Alert.alert('Delete Failed', e?.message || 'Could not delete announcement');
      } finally {
        setIsBusy(false);
      }
    },
    [showToast]
  );

  // Boot & session restore (instant cached restore + non-blocking live verify)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { baseUrl, savedUser } = await crestApi.init();
        if (!mounted) return;
        setServerUrl(baseUrl);

        // Fetch company branding in background so boot never hangs
        crestApi
          .getCompanyProfile()
          .then((profile) => {
            if (mounted) setCompanyProfile(profile);
          })
          .catch(() => { });

        const accounts = await crestApi.getSavedAccounts();
        if (!mounted) return;
        setSavedAccounts(accounts);

        if (savedUser) {
          // Restore cached session immediately so the app opens instantly without waiting on network
          setUser(savedUser);
          setBooting(false);
          loadAllData(savedUser).catch(() => { });

          // Verify/refresh session in background
          crestApi
            .checkSessionDetailed()
            .then(async ({ user: liveUser, unauthorized }) => {
              if (!mounted) return;
              if (liveUser) {
                setUser(liveUser);
                setSavedAccounts(await crestApi.getSavedAccounts());
              } else if (unauthorized) {
                setUser(null);
                setSavedAccounts(await crestApi.getSavedAccounts());
              }
            })
            .catch(() => { });
          return;
        }
      } catch {
        // Ignore boot network errors and show login screen
      } finally {
        if (mounted) setBooting(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadAllData]);

  const routeByNotification = useCallback(
    (rawUrl?: string | null, fallbackText?: string) => {
      const roleLower = String(user?.role || '').toLowerCase();
      const admin = ['admin', 'administrator'].includes(roleLower);

      const clean = (rawUrl || '').trim().split('?')[0].replace(/^\/+|\/+$/g, '');
      const parts = clean ? clean.split('/').filter(Boolean) : [];
      const section = (parts[0] || '').toLowerCase();
      const rawId = parts[1] || '';
      const candidateId =
        rawId && !['new', 'edit', 'report', 'manage-leaves', 'request-leave'].includes(rawId.toLowerCase())
          ? rawId
          : null;
      const hint = `${rawUrl || ''} ${fallbackText || ''}`.toLowerCase();

      const goProject = () => {
        if (candidateId) setFocusedProjectId(candidateId);
        if (admin) {
          setAdminOpsSub('projects');
          setAdminTab('ops');
        } else {
          setActiveTab('projects');
        }
      };
      const goTroubleshooting = () => {
        setTasksSubTab('troubleshooting');
        if (candidateId) setFocusedTaskId(candidateId);
        if (admin) {
          setAdminOpsSub('tasks');
          setAdminTab('ops');
        } else {
          setActiveTab('tasks');
        }
      };
      const goGeneralTasks = () => {
        setTasksSubTab('general');
        if (candidateId) setFocusedTaskId(candidateId);
        if (admin) {
          setAdminOpsSub('tasks');
          setAdminTab('ops');
        } else {
          setActiveTab('tasks');
        }
      };
      const goField = (sub: FieldSubTab) => {
        setFieldSubTab(sub);
        if (sub === 'inspections' && candidateId) {
          setFocusedInspectionId(candidateId);
        }
        if (admin) {
          setAdminTab('field');
        } else {
          setActiveTab('field');
        }
      };
      const goAttendance = () => {
        if (admin) setAdminTab('people');
        else setActiveTab('attend');
      };
      const goBusinessOrHome = () => {
        if (admin) setAdminTab('business');
        else setActiveTab('home');
      };
      const goHome = () => {
        if (admin) setAdminTab('overview');
        else setActiveTab('home');
      };

      if (section.startsWith('project') || (!section && hint.includes('project'))) {
        goProject();
      } else if (section.startsWith('troubleshoot') || (!section && hint.includes('troubleshoot'))) {
        goTroubleshooting();
      } else if (
        section.startsWith('general-task') ||
        section.startsWith('generaltask') ||
        section === 'tasks' ||
        (!section && hint.includes('general task'))
      ) {
        goGeneralTasks();
      } else if (
        section.startsWith('amc') ||
        section.startsWith('ppm') ||
        (!section && (hint.includes('ppm') || hint.includes('amc')))
      ) {
        goField('ppm');
      } else if (
        section.startsWith('site-visit') ||
        section.startsWith('sitevisit') ||
        (!section && hint.includes('site visit'))
      ) {
        goField('siteVisits');
      } else if (section.startsWith('inspection') || (!section && hint.includes('inspection'))) {
        goField('inspections');
      } else if (
        section.startsWith('general-tool') ||
        section.startsWith('tool') ||
        (!section && hint.includes('tool'))
      ) {
        goField('tools');
      } else if (
        section.startsWith('attendance') ||
        section.startsWith('hr-leave') ||
        section.startsWith('leave') ||
        (!section &&
          (hint.includes('leave') ||
            hint.includes('attendance') ||
            hint.includes('check-in') ||
            hint.includes('overtime')))
      ) {
        goAttendance();
      } else if (
        section.startsWith('schedule') ||
        section.startsWith('ticket') ||
        section.startsWith('meeting') ||
        section.startsWith('appointment') ||
        section.startsWith('client') ||
        section.startsWith('enquir') ||
        section.startsWith('purchase') ||
        section.startsWith('sales')
      ) {
        goBusinessOrHome();
      } else {
        goHome();
      }
    },
    [user?.role]
  );

  // Smooth 30s background sync + instant foreground resume sync (never overlaps)
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        loadAllData(user, true).catch(() => { });
      }
    }, 30000);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        loadAllData(user, true).catch(() => { });
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [user, loadAllData]);

  const handleLogin = async (email: string, password: string, url: string) => {
    setIsBusy(true);
    setLoginError(null);
    try {
      await crestApi.setBaseUrl(url);
      setServerUrl(crestApi.baseUrl);
      const session = await crestApi.login(email, password);
      setActiveTab('home');
      setAdminTab('overview');
      setUser(session);
      setSavedAccounts(await crestApi.getSavedAccounts());
      setIsBusy(false);
      loadAllData(session).catch(() => { });
    } catch (e: any) {
      setLoginError(e?.message || 'Unable to connect to CREST server.');
      setIsBusy(false);
    }
  };

  const handleSwitchAccount = async (account: SavedAccount) => {
    if (user?.uid === account.uid) {
      setShowAccountSwitcher(false);
      return;
    }
    setIsBusy(true);
    try {
      const nextUser = await crestApi.switchAccount(account);
      setServerUrl(crestApi.baseUrl);
      setUser(nextUser);
      setSavedAccounts(await crestApi.getSavedAccounts());
      setActiveTab('home');
      setAdminTab('overview');
      setShowAccountSwitcher(false);
      await loadAllData(nextUser);
      showToast(`Switched to ${nextUser.displayName}`);
    } catch (e: any) {
      Alert.alert('Switch Account Failed', e?.message || 'Could not switch account.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddAnotherAccount = async () => {
    if (!addAccEmail.trim() || !addAccPassword) return;
    setIsBusy(true);
    setAddAccError(null);
    const prevAccount = user ? savedAccounts.find((a) => a.uid === user.uid) : null;
    try {
      await crestApi.setBaseUrl(addAccServerUrl.trim() || serverUrl);
      const nextUser = await crestApi.login(addAccEmail.trim(), addAccPassword);
      setServerUrl(crestApi.baseUrl);
      setUser(nextUser);
      setSavedAccounts(await crestApi.getSavedAccounts());
      setActiveTab('home');
      setAdminTab('overview');
      setShowAddAccountModal(false);
      setAddAccEmail('');
      setAddAccPassword('');
      await loadAllData(nextUser);
      showToast(`Signed in as ${nextUser.displayName}`);
    } catch (e: any) {
      if (prevAccount) {
        await crestApi.switchAccount(prevAccount).catch(() => {});
      }
      setAddAccError(e?.message || 'Login failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemoveSavedAccount = async (uid: string) => {
    if (user?.uid === uid) {
      handleLogout();
      return;
    }
    const next = await crestApi.removeSavedAccount(uid);
    setSavedAccounts(next);
    showToast('Account removed');
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of CREST?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await crestApi.logout(user?.uid);
          setSavedAccounts(await crestApi.getSavedAccounts());
          setUser(null);
          setActiveTab('home');
        },
      },
    ]);
  };

  const handleNotificationTap = async (notif: AppNotificationItem) => {
    setShowNotifModal(false);
    const targetAccount =
      user && notif.userId !== user.uid
        ? savedAccounts.find((a) => a.uid === notif.userId)
        : undefined;

    if (!notif.read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
      );
      crestApi.markNotificationRead(notif.id, targetAccount);
    }

    if (targetAccount) {
      await handleSwitchAccount(targetAccount);
    }
    routeByNotification(notif.url, `${notif.title} ${notif.body}`);
    if (user && !targetAccount) {
      loadAllData(user, true).catch(() => { });
    }
  };

  const [pushDebugStatus, setPushDebugStatus] = useState<string>('Checking push notifications...');

  const syncIosPushToken = useCallback(async () => {
    if (!user) return;
    try {
      const perm = await Notifications.getPermissionsAsync();
      let finalStatus = perm.status;
      if (finalStatus !== 'granted') {
        const req = await Notifications.requestPermissionsAsync({
          ios: { allowAlert: true, allowBadge: true, allowSound: true },
        });
        finalStatus = req.status;
      }
      if (finalStatus !== 'granted') {
        setPushDebugStatus(`Permission: ${finalStatus} (enable in iPhone Settings → Notifications)`);
        return;
      }

      let pushToken = '';
      let lastErr: any = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const tokenResp = await Notifications.getExpoPushTokenAsync({
            projectId: EAS_PROJECT_ID,
          });
          pushToken = tokenResp?.data?.trim() || '';
          if (pushToken) break;
        } catch (err: any) {
          lastErr = err;
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 1500));
          }
        }
      }

      if (!pushToken) {
        setPushDebugStatus(`Token error: ${lastErr?.message || 'Unable to get APNs/Expo token'}`);
        return;
      }

      const res = await crestApi.registerPushTokenForAccounts(pushToken, savedAccounts, user.uid);
      if (res.ok) {
        setPushDebugStatus(`Push Active ✓ (${pushToken.slice(0, 26)}...)`);
      } else {
        setPushDebugStatus(`Server error: ${res.error || 'Registration failed'}`);
      }
    } catch (err: any) {
      setPushDebugStatus(`Push error: ${err?.message || 'Unknown error'}`);
    }
  }, [user, savedAccounts]);

  // Register iOS APNs / Expo Push Token on login, account change, and foreground resume
  useEffect(() => {
    if (!user) return;
    syncIosPushToken();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        syncIosPushToken();
      }
    });
    return () => {
      sub.remove();
    };
  }, [syncIosPushToken, user?.uid]);

  // Handle tapping a system push notification (background or cold launch)
  useEffect(() => {
    if (!user) return;

    const handlePushResponse = async (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const content = response.notification.request.content;
      const data = (content.data || {}) as Record<string, any>;
      const url = typeof data.url === 'string' ? data.url : undefined;
      const targetUid = typeof data.targetUid === 'string' ? data.targetUid : undefined;
      const title = String(content.title || data.title || '');
      const body = String(content.body || data.body || '');

      if (targetUid && targetUid !== user.uid) {
        const targetAcc = savedAccounts.find((a) => a.uid === targetUid);
        if (targetAcc) {
          await handleSwitchAccount(targetAcc);
        }
      }
      routeByNotification(url, `${title} ${body}`);
    };

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handlePushResponse(response).catch(() => {});
    });

    Notifications.getLastNotificationResponseAsync()
      .then((last) => {
        if (last) handlePushResponse(last).catch(() => {});
      })
      .catch(() => {});

    return () => {
      sub.remove();
    };
  }, [user?.uid, savedAccounts]);

  const handleClearNotifications = async () => {
    try {
      await crestApi.clearNotificationsForAccounts(savedAccounts, user?.uid);
      setNotifications([]);
      showToast('All notifications cleared');
    } catch {
      Alert.alert('Error', 'Could not clear notifications.');
    }
  };

  if (booting || !splashMinElapsed) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#173824',
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
      >
        <StatusBar style="light" animated />
        <LaunchSplashOverlay
          companyName={companyProfile.name}
          logoUrl={companyProfile.logoUrl}
          serverBaseUrl={serverUrl}
        />
      </View>
    );
  }

  if (!user) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: Colors.bg,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
      >
        <StatusBar style="dark" animated />
        <LoginScreen
          initialServerUrl={serverUrl}
          companyProfile={companyProfile}
          isLoading={isBusy}
          errorMessage={loginError}
          onLogin={handleLogin}
          onSignUp={async (payload) => {
            setIsBusy(true);
            try {
              return await crestApi.signup(payload);
            } finally {
              setIsBusy(false);
            }
          }}
        />
      </View>
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;
  const userRoleLower = String(user.role || '').toLowerCase();
  const isAdminMode = ['admin', 'administrator'].includes(userRoleLower);
  const isManagerMode = userRoleLower === 'manager';
  const isDarkChrome = isAdminMode || isManagerMode;
  const canCreateModules = isAdminMode || (adminSummary?.mobilePermissions?.canCreateModules ?? isManagerMode);
  const canManageUsers = isAdminMode || (adminSummary?.mobilePermissions?.canManageUsers ?? isManagerMode);

  const handleRemindModule = async (
    module: 'troubleshooting' | 'generalTasks' | 'siteVisits' | 'inspections',
    itemId?: string
  ) => {
    setIsBusy(true);
    try {
      const { notifiedUsers, unresolvedCount } = await crestApi.remindModule(module, itemId);
      showToast(
        notifiedUsers > 0
          ? `Reminder sent to ${notifiedUsers} user(s) (${unresolvedCount} pending)`
          : 'No assigned users found to remind'
      );
    } catch (e: any) {
      Alert.alert('Reminder Failed', e?.message || 'Could not send reminder.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemindTroubleshooting = async (troubleshootingId?: string) => {
    setIsBusy(true);
    try {
      const { notifiedUsers, unresolvedCount } = await crestApi.remindTroubleshooting(
        troubleshootingId
      );
      showToast(
        notifiedUsers > 0
          ? `Reminder sent to ${notifiedUsers} user(s) (${unresolvedCount} unresolved)`
          : 'No assigned users found to remind'
      );
    } catch (e: any) {
      Alert.alert('Reminder Failed', e?.message || 'Could not send reminder.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleBroadcastSchedule = async (date: string) => {
    setIsBusy(true);
    try {
      const count = await crestApi.broadcastSchedulePush(date);
      showToast(`Schedule push sent to ${count} staff`);
    } catch (e: any) {
      Alert.alert('Push Failed', e?.message || 'Could not notify staff.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemindNotCheckedIn = async (uids: string[]) => {
    setIsBusy(true);
    try {
      const count = await crestApi.sendCheckInReminderPush(uids);
      showToast(`Check-in reminder sent to ${count} staff`);
    } catch (e: any) {
      Alert.alert('Reminder Failed', e?.message || 'Could not send reminder.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleAdminReviewRequest = async (id: string, status: 'Approved' | 'Rejected') => {
    setIsBusy(true);
    try {
      await crestApi.reviewAttendanceRequest(id, status);
      await loadAllData(user, true);
      showToast(`Request ${status} & staff notified`);
    } catch (e: any) {
      Alert.alert('Action Failed', e?.message || 'Could not update request.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleUserStatus = async (uid: string, nextStatus: 'active' | 'inactive') => {
    setIsBusy(true);
    try {
      await crestApi.toggleUserStatus(uid, nextStatus);
      await loadAllData(user, true);
      showToast(`User marked ${nextStatus}`);
    } catch (e: any) {
      Alert.alert('Update Failed', e?.message || 'Could not update user.');
    } finally {
      setIsBusy(false);
    }
  };

  const chromeBg = isAdminMode ? '#0F291E' : isManagerMode ? '#1E293B' : Colors.card;
  const chromeBorder = isAdminMode ? '#1E4D37' : isManagerMode ? '#334155' : Colors.mintBorder;
  const activeNavList = isAdminMode ? ADMIN_TABS : isManagerMode ? MANAGER_TABS : TABS;
  const activeTabLabel =
    activeNavList.find((t) => t.key === (isAdminMode ? adminTab : activeTab))?.label || 'Home';

  return (
    <View style={[styles.safeRoot, { backgroundColor: chromeBg }]}>
      <StatusBar style={isDarkChrome ? 'light' : 'dark'} animated />

      {/* Top Header Bar (flows seamlessly behind Dynamic Island & status bar) */}
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: chromeBg,
            borderBottomColor: chromeBorder,
            paddingTop: Math.max(insets.top, 12) + 4,
            paddingLeft: Math.max(insets.left, horizontalPadding),
            paddingRight: Math.max(insets.right, horizontalPadding),
          },
        ]}
      >
        <View
          style={[
            styles.topBarInner,
            isTablet && { maxWidth: 1180, alignSelf: 'center' },
          ]}
        >
          <View style={styles.brandRow}>
            <CompanyLogo
              logoUrl={companyProfile.logoUrl}
              serverBaseUrl={serverUrl}
              size={isTablet ? 38 : isSmallPhone ? 32 : 34}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={[
                  styles.brandName,
                  isSmallPhone && { fontSize: 13.5 },
                  isDarkChrome && { color: '#FFFFFF' },
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {companyProfile.name || 'CREST'}
              </Text>
              <Text
                style={[
                  styles.brandSub,
                  isAdminMode && { color: '#FBBF24' },
                  isManagerMode && { color: '#5EEAD4' },
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {isAdminMode
                  ? `ADMIN COMMAND • ${activeTabLabel}`
                  : isManagerMode
                    ? `MANAGER HUB • ${activeTabLabel}`
                    : `CREST Field • ${activeTabLabel}`}
              </Text>
            </View>
          </View>

          <View style={styles.topActions}>
            <TouchableOpacity
              onPress={() => setShowAccountSwitcher(true)}
              activeOpacity={0.75}
              hitSlop={hitSlop}
              style={styles.avatarBtn}
            >
              <UserAvatar
                photoUrl={user.photoURL}
                displayName={user.displayName}
                serverBaseUrl={serverUrl}
                size={31}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.iconBtn,
                isDarkChrome ? styles.iconBtnDark : styles.iconBtnLight,
              ]}
              activeOpacity={0.75}
              hitSlop={hitSlop}
              onPress={() => setShowNotifModal(true)}
            >
              <Ionicons
                name="notifications-outline"
                size={19}
                color={isAdminMode ? '#FBBF24' : isManagerMode ? '#5EEAD4' : Colors.forest}
              />
              {unreadCount > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.iconBtn,
                isDarkChrome ? styles.iconBtnDark : styles.iconBtnLight,
              ]}
              activeOpacity={0.75}
              hitSlop={hitSlop}
              onPress={() => loadAllData(user)}
            >
              <Ionicons
                name="refresh-outline"
                size={18}
                color={isAdminMode ? '#A7F3D0' : isManagerMode ? '#5EEAD4' : Colors.forest}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.iconBtn,
                isDarkChrome ? styles.iconBtnDark : styles.iconBtnLight,
              ]}
              activeOpacity={0.75}
              hitSlop={hitSlop}
              onPress={handleLogout}
            >
              <Ionicons
                name="log-out-outline"
                size={18}
                color={isDarkChrome ? '#FCA5A5' : Colors.red}
              />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Transient Feedback Banner */}
      {bannerMsg && (
        <View style={styles.toastBannerWrap}>
          <View style={styles.toastBanner}>
            <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
            <Text style={styles.toastText} numberOfLines={2}>
              {bannerMsg}
            </Text>
          </View>
        </View>
      )}

      {/* Main Content Area */}
      <View
        style={[
          styles.contentWrap,
          { paddingLeft: insets.left, paddingRight: insets.right },
        ]}
      >
        <View style={{ flex: 1, width: '100%', maxWidth: isTablet ? 1180 : undefined, alignSelf: 'center' }}>
        {isAdminMode && adminTab === 'overview' && (
          <AdminOverviewScreen
            summary={adminSummary}
            requests={adminRequests}
            projects={projects}
            troubleshootingList={troubleshootingList}
            generalTasks={generalTasks}
            amcs={amcs}
            tools={tools}
            specialDay={dailySchedule?.specialDay}
            announcements={announcements}
            staffList={staffUsers}
            onPublishAnnouncement={handlePublishAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
            isBusy={isBusy}
            onCreateSchedule={(d) => setScheduleBuilderDate(d)}
            onBroadcastSchedule={handleBroadcastSchedule}
            onRemindNotCheckedIn={handleRemindNotCheckedIn}
            onReviewRequest={handleAdminReviewRequest}
            onJumpTab={(t) => setAdminTab(t)}
          />
        )}

        {isAdminMode && adminTab === 'people' && (
          <AdminPeopleScreen
            summary={adminSummary}
            requests={adminRequests}
            isBusy={isBusy}
            canManageUsers={canManageUsers}
            onCreateUser={() => setShowCreateUserModal(true)}
            onEditUser={(u) => setEditingAdminUser(u)}
            onRemindNotCheckedIn={handleRemindNotCheckedIn}
            onReviewRequest={handleAdminReviewRequest}
            onToggleUserStatus={handleToggleUserStatus}
          />
        )}

        {isAdminMode && adminTab === 'business' && (
          <AdminBusinessScreen
            summary={adminSummary}
            projects={projects}
            troubleshootingList={troubleshootingList}
            amcs={amcs}
            inspections={inspections}
            tools={tools}
            isBusy={isBusy}
            onBroadcastSchedule={handleBroadcastSchedule}
          />
        )}

        {isAdminMode && adminTab === 'ops' && (
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 10 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: adminOpsSub === 'projects' ? '#0F291E' : '#FFF',
                  borderWidth: 1,
                  borderColor: Colors.mintBorder,
                }}
                onPress={() => setAdminOpsSub('projects')}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '800',
                    color: adminOpsSub === 'projects' ? '#FBBF24' : Colors.forest,
                  }}
                >
                  Projects ({projects.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: adminOpsSub === 'tasks' ? '#0F291E' : '#FFF',
                  borderWidth: 1,
                  borderColor: Colors.mintBorder,
                }}
                onPress={() => setAdminOpsSub('tasks')}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '800',
                    color: adminOpsSub === 'tasks' ? '#FBBF24' : Colors.forest,
                  }}
                >
                  TS & Tasks ({troubleshootingList.length + generalTasks.length})
                </Text>
              </TouchableOpacity>
            </View>
            {adminOpsSub === 'projects' ? (
              <ProjectsScreen
                projects={projects}
                currentUser={user}
                staffUsers={staffUsers}
                isBusy={isBusy}
                focusedProjectId={focusedProjectId}
                onFocusConsumed={() => setFocusedProjectId(null)}
                onLogWork={async (
                  projectId,
                  date,
                  timeIn,
                  timeOut,
                  hours,
                  selectedStaff,
                  loggedTasks
                ) => {
                  setIsBusy(true);
                  try {
                    await crestApi.logProjectWork(
                      projectId,
                      date,
                      timeIn,
                      timeOut,
                      hours,
                      selectedStaff,
                      loggedTasks,
                      user
                    );
                    await loadAllData(user, true);
                    showToast('Daily task log saved');
                  } catch (e: any) {
                    Alert.alert('Save Failed', e?.message || 'Could not save daily task log.');
                  } finally {
                    setIsBusy(false);
                  }
                }}
              />
            ) : (
              <TasksScreen
                troubleshootingList={troubleshootingList}
                generalTasks={generalTasks}
                staffUsers={staffUsers}
                isBusy={isBusy}
                initialSubTab={tasksSubTab}
                focusedItemId={focusedTaskId}
                onFocusConsumed={() => setFocusedTaskId(null)}
                canRemind={isAdminMode || isManagerMode}
                canCreate={canCreateModules}
                onCreateModule={(m) => setCreatingModuleType(m)}
                onRemindTroubleshooting={handleRemindTroubleshooting}
                onRemindGeneralTask={(id) => handleRemindModule('generalTasks', id)}
                onUpdateTroubleshooting={async (
                  id,
                  status,
                  timeIn,
                  timeOut,
                  summary,
                  assistanceUids,
                  assistanceName
                ) => {
                  setIsBusy(true);
                  try {
                    await crestApi.updateTroubleshooting(
                      id,
                      status,
                      timeIn,
                      timeOut,
                      summary,
                      assistanceUids,
                      assistanceName,
                      user.uid
                    );
                    await loadAllData(user, true);
                    showToast('Troubleshooting ticket updated');
                  } finally {
                    setIsBusy(false);
                  }
                }}
                onUpdateGeneralTask={async (
                  id,
                  status,
                  timeIn,
                  timeOut,
                  description,
                  assistanceStaff
                ) => {
                  setIsBusy(true);
                  try {
                    await crestApi.updateGeneralTask(
                      id,
                      status,
                      timeIn,
                      timeOut,
                      description,
                      user.uid,
                      assistanceStaff
                    );
                    await loadAllData(user, true);
                    showToast('General task updated');
                  } finally {
                    setIsBusy(false);
                  }
                }}
              />
            )}
          </View>
        )}

        {isManagerMode && activeTab === 'home' && (
          <ManagerDashboardScreen
            user={user}
            summary={adminSummary}
            requests={adminRequests}
            projects={projects}
            troubleshootingList={troubleshootingList}
            generalTasks={generalTasks}
            amcs={amcs}
            siteVisits={siteVisits}
            inspections={inspections}
            tools={tools}
            notifications={notifications}
            specialDay={dailySchedule?.specialDay}
            announcements={announcements}
            staffList={staffUsers}
            onPublishAnnouncement={handlePublishAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
            isBusy={isBusy}
            refreshing={refreshing}
            onRefresh={() => loadAllData(user)}
            onCreateSchedule={(d) => setScheduleBuilderDate(d)}
            onBroadcastSchedule={handleBroadcastSchedule}
            onRemindNotCheckedIn={handleRemindNotCheckedIn}
            onReviewRequest={handleAdminReviewRequest}
            onJumpTab={(t) => setActiveTab(t)}
            onJumpTasksSub={(sub) => {
              setTasksSubTab(sub);
              setActiveTab('tasks');
            }}
            onJumpFieldSub={(sub) => {
              setFieldSubTab(sub);
              setActiveTab('field');
            }}
            onOpenNotification={handleNotificationTap}
          />
        )}

        {isManagerMode && activeTab === 'attend' && (
          <View style={{ flex: 1 }}>
            <View
              style={{
                flexDirection: 'row',
                gap: 8,
                paddingHorizontal: 14,
                paddingVertical: 8,
                backgroundColor: '#FFFFFF',
                borderBottomWidth: 1,
                borderBottomColor: '#E5E7EB',
              }}
            >
              <TouchableOpacity
                onPress={() => setManagerAttendSub('punch')}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 999,
                  alignItems: 'center',
                  backgroundColor: managerAttendSub === 'punch' ? '#0D9488' : '#F1F5F9',
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: managerAttendSub === 'punch' ? '#FFFFFF' : '#475569',
                  }}
                >
                  My Punch
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setManagerAttendSub('team')}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 999,
                  alignItems: 'center',
                  backgroundColor: managerAttendSub === 'team' ? '#0D9488' : '#F1F5F9',
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: managerAttendSub === 'team' ? '#FFFFFF' : '#475569',
                  }}
                >
                  Team & HR
                </Text>
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1 }}>
              {managerAttendSub === 'punch' ? (
                <AttendanceScreen
                  attendances={attendances}
                  currentUser={user}
                  isBusy={isBusy}
                  onCheckIn={async (lat, lng) => {
                    setIsBusy(true);
                    try {
                      await crestApi.checkIn(user.uid, lat, lng);
                      await loadAllData(user, true);
                      showToast('Checked in successfully');
                    } catch (e: any) {
                      Alert.alert('Check-In Failed', e?.message || 'Could not record check-in.');
                    } finally {
                      setIsBusy(false);
                    }
                  }}
                  onCheckOut={async (recordId, lat, lng) => {
                    setIsBusy(true);
                    try {
                      await crestApi.checkOut(recordId, lat, lng);
                      await loadAllData(user, true);
                      showToast('Checked out successfully');
                    } catch (e: any) {
                      Alert.alert('Check-Out Failed', e?.message || 'Could not record check-out.');
                    } finally {
                      setIsBusy(false);
                    }
                  }}
                />
              ) : (
                <AdminPeopleScreen
                  summary={adminSummary}
                  requests={adminRequests}
                  isBusy={isBusy}
                  canManageUsers={canManageUsers}
                  onCreateUser={() => setShowCreateUserModal(true)}
                  onEditUser={(u) => setEditingAdminUser(u)}
                  onRemindNotCheckedIn={handleRemindNotCheckedIn}
                  onReviewRequest={handleAdminReviewRequest}
                  onToggleUserStatus={handleToggleUserStatus}
                />
              )}
            </View>
          </View>
        )}

        {!isAdminMode && !isManagerMode && activeTab === 'home' && (
          <DashboardScreen
            user={user}
            serverBaseUrl={serverUrl}
            points={points}
            dailySchedule={dailySchedule}
            leaveBalance={leaveBalance}
            assetVerification={assetVerification}
            onSubmitAssetVerification={handleSubmitAssetVerification}
            announcements={announcements}
            isBusy={isBusy}
            onPublishAnnouncement={handlePublishAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
            attendances={attendances}
            projects={projects}
            troubleshootingList={troubleshootingList}
            amcs={amcs}
            generalTasks={generalTasks}
            siteVisits={siteVisits}
            inspections={inspections}
            refreshing={refreshing}
            onRefresh={() => loadAllData(user)}
            onOpenAttendance={() => setActiveTab('attend')}
            onOpenProject={(id) => {
              setFocusedProjectId(id);
              setActiveTab('projects');
            }}
            onOpenTroubleshooting={(id) => {
              setTasksSubTab('troubleshooting');
              setFocusedTaskId(id);
              setActiveTab('tasks');
            }}
            onOpenGeneralTask={(id) => {
              setTasksSubTab('general');
              setFocusedTaskId(id);
              setActiveTab('tasks');
            }}
            onOpenPpm={() => {
              setFieldSubTab('ppm');
              setActiveTab('field');
            }}
            onOpenSiteVisits={() => {
              setFieldSubTab('siteVisits');
              setActiveTab('field');
            }}
            onOpenInspection={(id) => {
              setFieldSubTab('inspections');
              setFocusedInspectionId(id);
              setActiveTab('field');
            }}
          />
        )}

        {!isAdminMode && !isManagerMode && activeTab === 'attend' && (
          <AttendanceScreen
            attendances={attendances}
            currentUser={user}
            isBusy={isBusy}
            onCheckIn={async (lat, lng) => {
              setIsBusy(true);
              try {
                await crestApi.checkIn(user.uid, lat, lng);
                await loadAllData(user, true);
                showToast('Checked in successfully');
              } catch (e: any) {
                Alert.alert('Check-In Failed', e?.message || 'Could not record check-in.');
              } finally {
                setIsBusy(false);
              }
            }}
            onCheckOut={async (recordId, lat, lng) => {
              setIsBusy(true);
              try {
                await crestApi.checkOut(recordId, lat, lng);
                await loadAllData(user, true);
                showToast('Checked out successfully');
              } catch (e: any) {
                Alert.alert('Check-Out Failed', e?.message || 'Could not record check-out.');
              } finally {
                setIsBusy(false);
              }
            }}
          />
        )}

        {!isAdminMode && activeTab === 'projects' && (
          <ProjectsScreen
            projects={projects}
            currentUser={user}
            staffUsers={staffUsers}
            isBusy={isBusy}
            focusedProjectId={focusedProjectId}
            onFocusConsumed={() => setFocusedProjectId(null)}
            onLogWork={async (
              projectId: string,
              date: string,
              timeIn: string,
              timeOut: string,
              hours: number,
              selectedStaff: StaffUser[],
              loggedTasks: DailyTaskLogEntry[]
            ) => {
              setIsBusy(true);
              try {
                await crestApi.logProjectWork(
                  projectId,
                  date,
                  timeIn,
                  timeOut,
                  hours,
                  selectedStaff,
                  loggedTasks,
                  user
                );
                await loadAllData(user, true);
                showToast('Daily task log saved');
              } catch (e: any) {
                Alert.alert('Save Failed', e?.message || 'Could not save daily task log.');
              } finally {
                setIsBusy(false);
              }
            }}
          />
        )}

        {!isAdminMode && activeTab === 'tasks' && (
          <TasksScreen
            troubleshootingList={troubleshootingList}
            generalTasks={generalTasks}
            staffUsers={staffUsers}
            isBusy={isBusy}
            initialSubTab={tasksSubTab}
            focusedItemId={focusedTaskId}
            onFocusConsumed={() => setFocusedTaskId(null)}
            canRemind={isAdminMode || isManagerMode}
            canCreate={canCreateModules}
            onCreateModule={(m) => setCreatingModuleType(m)}
            onRemindTroubleshooting={handleRemindTroubleshooting}
            onRemindGeneralTask={(id) => handleRemindModule('generalTasks', id)}
            onUpdateTroubleshooting={async (
              id,
              status,
              timeIn,
              timeOut,
              resolvedSummary,
              assistanceUids,
              assistanceName
            ) => {
              setIsBusy(true);
              try {
                await crestApi.updateTroubleshooting(
                  id,
                  status,
                  timeIn,
                  timeOut,
                  resolvedSummary,
                  assistanceUids,
                  assistanceName,
                  user.uid
                );
                await loadAllData(user, true);
                showToast('Troubleshooting ticket updated');
              } finally {
                setIsBusy(false);
              }
            }}
            onUpdateGeneralTask={async (
              id,
              status,
              timeIn,
              timeOut,
              description,
              assistanceStaff
            ) => {
              setIsBusy(true);
              try {
                await crestApi.updateGeneralTask(
                  id,
                  status,
                  timeIn,
                  timeOut,
                  description,
                  user.uid,
                  assistanceStaff
                );
                await loadAllData(user, true);
                showToast('General task updated');
              } finally {
                setIsBusy(false);
              }
            }}
          />
        )}

        {((!isAdminMode && activeTab === 'field') || (isAdminMode && adminTab === 'field')) && (
          <FieldScreen
            amcs={amcs}
            siteVisits={siteVisits}
            siteDetails={siteDetails}
            inspections={inspections}
            tools={tools}
            projects={projects}
            staffUsers={staffUsers}
            currentUser={user}
            isBusy={isBusy}
            initialSubTab={fieldSubTab}
            focusedInspectionId={focusedInspectionId}
            onFocusConsumed={() => setFocusedInspectionId(null)}
            canRemind={isAdminMode || isManagerMode}
            canCreate={canCreateModules}
            onCreateModule={(m) => setCreatingModuleType(m)}
            onRemindModule={(mod, id) => handleRemindModule(mod, id)}
            onUpdatePpmVisit={async (amcId, visitId, status, notes) => {
              setIsBusy(true);
              try {
                await crestApi.updatePpmVisit(amcId, visitId, status, notes, user.uid);
                await loadAllData(user, true);
                showToast('PPM visit updated');
              } finally {
                setIsBusy(false);
              }
            }}
            onUpdateSiteVisit={async (visitId, updates) => {
              setIsBusy(true);
              try {
                await crestApi.updateSiteVisit(visitId, updates);
                await loadAllData(user, true);
                showToast('Site visit updated');
              } finally {
                setIsBusy(false);
              }
            }}
            onUpdateInspection={async (inspectionId, updates) => {
              setIsBusy(true);
              try {
                await crestApi.updateInspection(inspectionId, updates, user.uid);
                await loadAllData(user, true);
                showToast('Inspection updated');
              } finally {
                setIsBusy(false);
              }
            }}
            onUpdateTool={async (toolId, updates) => {
              setIsBusy(true);
              try {
                await crestApi.updateToolAllocation(toolId, updates);
                await loadAllData(user, true);
                showToast('Tool allocation updated');
              } finally {
                setIsBusy(false);
              }
            }}
            onUpdateSiteDetail={async (siteId, verificationStatus, operationalStatus, notes) => {
              setIsBusy(true);
              try {
                await crestApi.updateSiteDetail(siteId, verificationStatus, operationalStatus, notes);
                await loadAllData(user, true);
                showToast('Site details updated');
              } finally {
                setIsBusy(false);
              }
            }}
            onUpdateSiteDeviceCredentials={async (siteId, subcollection, deviceId, username, password) => {
              setIsBusy(true);
              try {
                await crestApi.updateSiteDeviceCredentials(siteId, subcollection, deviceId, username, password);
                await loadAllData(user, true);
                showToast('Credentials updated');
              } finally {
                setIsBusy(false);
              }
            }}
            onSaveSiteDevice={async (siteId, subcollection, deviceId, payload, successLabel) => {
              setIsBusy(true);
              try {
                await crestApi.saveSiteDevice(siteId, subcollection, deviceId, payload);
                await loadAllData(user, true);
                showToast(successLabel);
              } catch (err: any) {
                showToast(err?.message || 'Failed to save device');
              } finally {
                setIsBusy(false);
              }
            }}
          />
        )}
        </View>
      </View>

      {/* Bottom 5-Tab Navigation Bar (flows seamlessly behind Home Indicator) */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: chromeBg,
            borderTopColor: chromeBorder,
            paddingBottom: Math.max(insets.bottom, 8),
            paddingLeft: Math.max(insets.left, 6),
            paddingRight: Math.max(insets.right, 6),
          },
        ]}
      >
        <View style={{ flexDirection: 'row', width: '100%', maxWidth: isTablet ? 780 : undefined, alignSelf: 'center' }}>
        {activeNavList.map((t) => {
          const active = isAdminMode ? adminTab === t.key : activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={styles.tabItem}
              onPress={() =>
                isAdminMode ? setAdminTab(t.key as AdminTab) : setActiveTab(t.key as MainTab)
              }
              activeOpacity={0.75}
            >
              <View
                style={[
                  styles.tabPill,
                  active &&
                  (isAdminMode
                    ? { backgroundColor: 'rgba(251,191,36,0.2)' }
                    : isManagerMode
                      ? { backgroundColor: 'rgba(20,184,166,0.22)' }
                      : styles.tabPillActive),
                ]}
              >
                <Ionicons
                  name={active ? t.activeIcon : t.icon}
                  size={20}
                  color={
                    isAdminMode
                      ? active
                        ? '#FBBF24'
                        : '#94A3B8'
                      : isManagerMode
                        ? active
                          ? '#5EEAD4'
                          : '#94A3B8'
                        : active
                          ? Colors.forest
                          : Colors.textMuted
                  }
                />
              </View>
              <Text
                style={[
                  styles.tabLabel,
                  isAdminMode && { color: active ? '#FBBF24' : '#94A3B8' },
                  isManagerMode && { color: active ? '#5EEAD4' : '#94A3B8' },
                  !isDarkChrome && active && styles.tabLabelActive,
                ]}
                numberOfLines={1}
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
        </View>
      </View>

      {/* Accounts & Profile Switcher Modal */}
      <CrestModalShell
        visible={showAccountSwitcher}
        onClose={() => setShowAccountSwitcher(false)}
        title="Accounts & Profile"
        subtitle={`${Math.max(1, savedAccounts.length)} account(s) on this device`}
        icon="people-outline"
        footer={
          <CrestModalFooter
            cancelLabel="Close"
            onCancel={() => setShowAccountSwitcher(false)}
            confirmLabel="+ Add Account"
            confirmDisabled={isBusy}
            onConfirm={() => {
              setShowAccountSwitcher(false);
              setAddAccServerUrl(serverUrl);
              setAddAccError(null);
              setShowAddAccountModal(true);
            }}
          />
        }
      >
        <View style={{ gap: 10 }}>
          <TouchableOpacity
            onPress={() => {
              setShowAccountSwitcher(false);
              setShowProfileModal(true);
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingVertical: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: Colors.green,
              backgroundColor: Colors.mintBg,
            }}
          >
            <Ionicons name="person-outline" size={16} color={Colors.forest} />
            <Text style={{ fontSize: 13, fontWeight: '700', color: Colors.forest }}>
              View / Edit My Profile
            </Text>
          </TouchableOpacity>

          <View
            style={{
              padding: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: pushDebugStatus.startsWith('Push Active') ? '#A7F3D0' : '#FDE68A',
              backgroundColor: pushDebugStatus.startsWith('Push Active') ? '#ECFDF5' : '#FFFBEB',
              gap: 6,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 10, fontWeight: '800', color: Colors.forest }}>
                PUSH NOTIFICATIONS
              </Text>
              <TouchableOpacity onPress={() => syncIosPushToken()}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: Colors.green }}>
                  Retry
                </Text>
              </TouchableOpacity>
            </View>
            <Text selectable style={{ fontSize: 11, color: '#374151' }}>
              {pushDebugStatus}
            </Text>
          </View>

          <Text style={{ fontSize: 11, fontWeight: '800', color: Colors.textMuted, marginTop: 4 }}>
            SWITCH ACCOUNT
          </Text>

          {savedAccounts.map((acc) => {
            const isActive = acc.uid === user.uid;
            return (
              <TouchableOpacity
                key={acc.uid}
                disabled={isBusy}
                onPress={() => handleSwitchAccount(acc)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 10,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: isActive ? Colors.green : '#E5E7EB',
                  backgroundColor: isActive ? Colors.mintBg : '#F9FAFB',
                }}
              >
                <UserAvatar
                  photoUrl={acc.photoURL}
                  displayName={acc.displayName || acc.email}
                  serverBaseUrl={acc.serverUrl}
                  size={36}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#111827' }} numberOfLines={1}>
                    {acc.displayName || acc.email}
                  </Text>
                  <Text style={{ fontSize: 11, color: Colors.textMuted }} numberOfLines={1}>
                    {acc.email} • {acc.role.toUpperCase()}
                  </Text>
                </View>
                {isActive ? (
                  <Ionicons name="checkmark-circle" size={20} color={Colors.green} />
                ) : (
                  <TouchableOpacity
                    onPress={() => handleRemoveSavedAccount(acc.uid)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close-circle-outline" size={20} color={Colors.textMuted} />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </CrestModalShell>

      {/* Add Another Account Modal */}
      <CrestModalShell
        visible={showAddAccountModal}
        onClose={() => !isBusy && setShowAddAccountModal(false)}
        title="Add Another Account"
        subtitle="Sign in without logging out your current account"
        icon="person-add-outline"
        footer={
          <CrestModalFooter
            cancelLabel="Cancel"
            onCancel={() => setShowAddAccountModal(false)}
            confirmLabel={isBusy ? 'Signing in...' : 'Sign In & Switch'}
            confirmDisabled={isBusy || !addAccEmail.trim() || !addAccPassword}
            onConfirm={handleAddAnotherAccount}
          />
        }
      >
        <View style={{ gap: 10 }}>
          {addAccError ? (
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>{addAccError}</Text>
          ) : null}
          <TextInput
            value={addAccEmail}
            onChangeText={setAddAccEmail}
            placeholder="Email Address"
            autoCapitalize="none"
            keyboardType="email-address"
            style={{
              borderWidth: 1,
              borderColor: '#D1D5DB',
              borderRadius: 12,
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: 13,
              backgroundColor: '#FFFFFF',
            }}
          />
          <TextInput
            value={addAccPassword}
            onChangeText={setAddAccPassword}
            placeholder="Password"
            secureTextEntry
            style={{
              borderWidth: 1,
              borderColor: '#D1D5DB',
              borderRadius: 12,
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: 13,
              backgroundColor: '#FFFFFF',
            }}
          />
          <TextInput
            value={addAccServerUrl}
            onChangeText={setAddAccServerUrl}
            placeholder="Server URL"
            autoCapitalize="none"
            style={{
              borderWidth: 1,
              borderColor: '#D1D5DB',
              borderRadius: 12,
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: 13,
              backgroundColor: '#FFFFFF',
            }}
          />
        </View>
      </CrestModalShell>

      {/* Profile Modal */}
      <ProfileModal
        visible={showProfileModal}
        user={user}
        serverBaseUrl={serverUrl}
        points={points}
        onClose={() => setShowProfileModal(false)}
        onProfileUpdated={(updated) => {
          setUser(updated);
          showToast('Profile updated');
        }}
        onLogout={handleLogout}
      />

      {/* Notifications Modal */}
      <CrestModalShell
        visible={showNotifModal}
        onClose={() => setShowNotifModal(false)}
        title="Notifications"
        subtitle={`${notifications.length} total`}
        icon="notifications-outline"
        footer={
          notifications.length > 0 ? (
            <CrestModalFooter
              cancelLabel="Close"
              onCancel={() => setShowNotifModal(false)}
              confirmLabel="Clear All"
              confirmColor="#DC2626"
              onConfirm={handleClearNotifications}
            />
          ) : undefined
        }
      >
            {notifications.length === 0 ? (
              <EmptyStateCard
                title="All Caught Up"
                subtitle="You have no notifications right now."
              />
            ) : (
              notifications.map((n) => (
                <TouchableOpacity
                  key={n.id}
                  style={[styles.notifCard, !n.read && styles.notifCardUnread]}
                  onPress={() => handleNotificationTap(n)}
                >
                  <View style={styles.notifCardTop}>
                    {!n.read && <View style={styles.unreadDot} />}
                    <Text style={[styles.notifTitle, { flex: 1 }]} numberOfLines={1}>
                      {n.title}
                    </Text>
                    {savedAccounts.length > 1 && n.accountName ? (
                      <View
                        style={{
                          paddingHorizontal: 6,
                          paddingVertical: 2,
                          borderRadius: 6,
                          backgroundColor: n.userId === user.uid ? '#D1FAE5' : '#E0E7FF',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 9,
                            fontWeight: '700',
                            color: n.userId === user.uid ? '#065F46' : '#3730A3',
                          }}
                        >
                          {n.accountName}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.notifBody}>{n.body}</Text>
                  {n.createdAt ? (
                    <Text style={styles.notifTime}>
                      {new Date(n.createdAt).toLocaleString()}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              ))
            )}
      </CrestModalShell>

      {/* Mobile Schedule Planner Modal (Admin & Manager) */}
      <ScheduleBuilderModal
        visible={!!scheduleBuilderDate}
        initialDate={scheduleBuilderDate || new Date().toISOString().slice(0, 10)}
        isBusy={isBusy}
        staffUsers={staffUsers}
        projects={projects}
        troubleshootingList={troubleshootingList}
        generalTasks={generalTasks}
        siteVisits={siteVisits}
        inspections={inspections}
        amcs={amcs}
        onLoadDraft={(d) => crestApi.getScheduleDraft(d)}
        onSaveDraft={async (draft, notifyStaff) => {
          setIsBusy(true);
          try {
            const { notifiedCount } = await crestApi.saveScheduleDraft(
              draft,
              user.uid,
              user.displayName || user.email,
              notifyStaff
            );
            await loadAllData(user, true);
            showToast(
              notifyStaff && notifiedCount !== null
                ? `Schedule saved & sent to ${notifiedCount} staff`
                : `Schedule saved for ${draft.date}`
            );
          } finally {
            setIsBusy(false);
          }
        }}
        onClose={() => setScheduleBuilderDate(null)}
      />

      {/* Mobile Create Module Entry Modal (Admin & Manager) */}
      <CreateModuleEntryModal
        moduleType={creatingModuleType}
        staffUsers={staffUsers}
        isBusy={isBusy}
        onCreate={async (modType, payload) => {
          setIsBusy(true);
          try {
            await crestApi.createModuleEntry(
              modType,
              payload,
              user.uid,
              user.displayName || user.email
            );
            await loadAllData(user, true);
            showToast('Created successfully');
          } finally {
            setIsBusy(false);
          }
        }}
        onClose={() => setCreatingModuleType(null)}
      />

      {/* Mobile Admin User Management Modal */}
      <AdminUserFormModal
        visible={showCreateUserModal || !!editingAdminUser}
        existing={editingAdminUser}
        isBusy={isBusy}
        onCreate={async (payload) => {
          setIsBusy(true);
          try {
            await crestApi.createAdminUser(payload);
            await loadAllData(user, true);
            showToast(`User created: ${payload.displayName}`);
          } finally {
            setIsBusy(false);
          }
        }}
        onUpdate={async (payload) => {
          setIsBusy(true);
          try {
            await crestApi.updateAdminUser(payload);
            await loadAllData(user, true);
            showToast(`User updated: ${payload.displayName}`);
          } finally {
            setIsBusy(false);
          }
        }}
        onClose={() => {
          setShowCreateUserModal(false);
          setEditingAdminUser(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safeRoot: {
    flex: 1,
    backgroundColor: Colors.card,
  },
  bootWrap: {
    flex: 1,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  bootTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.forest,
  },
  topBar: {
    paddingBottom: 10,
    backgroundColor: Colors.card,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.mintBorder,
  },
  topBarInner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  brandName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.forest,
    letterSpacing: -0.2,
  },
  brandSub: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 0.3,
    marginTop: 1,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  avatarBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconBtnDark: {
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  iconBtnLight: {
    backgroundColor: '#F3F7F4',
  },
  notifBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  notifBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  toastBannerWrap: {
    backgroundColor: Colors.bg,
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.forest,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#0F291E',
        shadowOpacity: 0.16,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
      },
      default: {},
    }),
  },
  toastText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  contentWrap: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.mintBorder,
    paddingTop: 8,
  },
  tabItem: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 15,
  },
  tabPillActive: {
    backgroundColor: Colors.mintBg,
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  tabLabelActive: {
    color: Colors.forest,
    fontWeight: '800',
  },
  notifModalRoot: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  notifHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.mintBorder,
  },
  notifHeaderTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.forest,
  },
  notifHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  clearAllBtn: {
    backgroundColor: Colors.redBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  clearAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.red,
  },
  notifList: {
    padding: 14,
    gap: 10,
  },
  notifCard: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 4,
  },
  notifCardUnread: {
    backgroundColor: Colors.mintSoft,
    borderColor: Colors.green,
  },
  notifCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.green,
  },
  notifTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  notifBody: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  notifTime: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 2,
  },
});
