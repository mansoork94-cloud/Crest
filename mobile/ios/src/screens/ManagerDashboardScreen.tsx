import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useResponsive } from '../utils/responsive';
import { SpecialDayBanner, AnnouncementsCard } from '../components/Common';
import {
  AdminMobileSummary,
  AmcItem,
  AnnouncementItem,
  AppNotificationItem,
  AttendanceRequestItem,
  GeneralTaskItem,
  InspectionItemData,
  ProjectItem,
  SiteVisitItem,
  SpecialDayInfo,
  ToolItem,
  TroubleshootingItem,
  UserSession,
} from '../types';

const MANAGER_NAVY = '#1E293B';
const MANAGER_TEAL = '#0D9488';
const MANAGER_TEAL_LIGHT = '#14B8A6';
const MANAGER_TEAL_BG = '#CCFBF1';
const MANAGER_AMBER = '#D97706';
const MANAGER_RED = '#DC2626';
const MANAGER_BLUE = '#2563EB';

export function ManagerDashboardScreen({
  user,
  summary,
  requests,
  projects,
  troubleshootingList,
  generalTasks,
  amcs,
  siteVisits,
  inspections,
  tools,
  notifications,
  specialDay,
  announcements = [],
  staffList = [],
  onPublishAnnouncement,
  onDeleteAnnouncement,
  isBusy,
  refreshing,
  onRefresh,
  onCreateSchedule,
  onBroadcastSchedule,
  onRemindNotCheckedIn,
  onReviewRequest,
  onJumpTab,
  onJumpTasksSub,
  onJumpFieldSub,
  onOpenNotification,
}: {
  user: UserSession;
  summary: AdminMobileSummary | null;
  requests: AttendanceRequestItem[];
  projects: ProjectItem[];
  troubleshootingList: TroubleshootingItem[];
  generalTasks: GeneralTaskItem[];
  amcs: AmcItem[];
  siteVisits: SiteVisitItem[];
  inspections: InspectionItemData[];
  tools: ToolItem[];
  notifications: AppNotificationItem[];
  specialDay?: SpecialDayInfo | null;
  announcements?: AnnouncementItem[];
  staffList?: import('../types').StaffUser[];
  onPublishAnnouncement?: (payload: {
    title: string;
    message: string;
    priority: 'normal' | 'important' | 'urgent';
    targetRoles: string[];
    targetUserIds?: string[];
  }) => void;
  onDeleteAnnouncement?: (id: string) => void;
  isBusy: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onCreateSchedule?: (date: string) => void;
  onBroadcastSchedule: (date: string) => void;
  onRemindNotCheckedIn: (userIds: string[]) => void;
  onReviewRequest: (id: string, status: 'Approved' | 'Rejected') => void;
  onJumpTab: (tab: 'home' | 'attend' | 'projects' | 'tasks' | 'field') => void;
  onJumpTasksSub: (sub: 'troubleshooting' | 'general') => void;
  onJumpFieldSub: (sub: 'ppm' | 'siteVisits' | 'inspections' | 'tools') => void;
  onOpenNotification?: (notif: AppNotificationItem) => void;
}) {
  const { horizontalPadding, cardGap } = useResponsive();
  const todayStr = summary?.date || new Date().toISOString().slice(0, 10);
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = (user.displayName || 'Manager').split(' ')[0];

  const onShiftCount = (summary?.liveAttendance || []).filter(
    (a) => !a.checkOutTime
  ).length;
  const notInList = summary?.notCheckedIn || [];
  const totalTeam = Math.max(1, onShiftCount + notInList.length);
  const readinessPct = Math.min(100, Math.round((onShiftCount / totalTeam) * 100));

  const pendingReqs = requests.filter(
    (r) => String(r.status || '').toLowerCase() === 'pending'
  );
  const openTs = troubleshootingList.filter(
    (t) => !['resolved', 'cancelled', 'closed'].includes(String(t.status || '').toLowerCase())
  ).length;
  const openTasks = generalTasks.filter(
    (t) => !['done', 'completed', 'cancelled'].includes(String(t.status || '').toLowerCase())
  ).length;
  const pendingInspections = inspections.filter(
    (i) => !['completed', 'cancelled'].includes(String(i.status || '').toLowerCase())
  ).length;
  const activeSiteVisits = siteVisits.filter(
    (v) => !['completed', 'cancelled'].includes(String(v.status || '').toLowerCase())
  ).length;
  const pendingPpms = amcs.reduce(
    (acc, amc) =>
      acc +
      amc.ppmVisits.filter(
        (v) => String(v.status || '').toLowerCase() !== 'completed'
      ).length,
    0
  );
  const deployedTools = tools.filter(
    (t) => String(t.status || '').toLowerCase() === 'in use'
  ).length;
  const recentUpdates = notifications.slice(0, 4);

  return (
    <ScrollView
      style={styles.root}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: horizontalPadding, gap: cardGap + 2 },
      ]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={MANAGER_TEAL} />
      }
    >
      {/* Special Day of the Year / Public Holiday Banner */}
      {specialDay && <SpecialDayBanner specialDay={specialDay} />}

      {/* Announcements Card */}
      <AnnouncementsCard
        announcements={announcements}
        canPublish={true}
        isBusy={isBusy}
        staffList={staffList}
        onPublish={onPublishAnnouncement}
        onDelete={onDeleteAnnouncement}
      />

      {/* Operations Hub Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <View style={styles.rolePill}>
              <Text style={styles.rolePillText}>OPERATIONS MANAGER HUB</Text>
            </View>
            <Text style={styles.heroGreeting}>
              {greeting}, {firstName}
            </Text>
            <Text style={styles.heroSub}>
              {todayStr} •{' '}
              {summary?.todayScheduleConfigured ? 'Daily Plan Active' : 'Plan Pending'}
            </Text>
          </View>
          <View style={styles.heroIconWrap}>
            <Ionicons name="people" size={22} color="#5EEAD4" />
          </View>
        </View>

        {/* Team Shift Readiness */}
        <TouchableOpacity
          style={styles.readinessBox}
          activeOpacity={0.85}
          onPress={() => onJumpTab('attend')}
        >
          <View style={styles.readinessHeader}>
            <Text style={styles.readinessLabel}>Team Shift Readiness</Text>
            <Text style={styles.readinessVal}>
              {onShiftCount} on shift • {readinessPct}%
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${readinessPct}%` }]} />
          </View>
          <Text style={styles.readinessSub}>
            {notInList.length === 0
              ? 'All scheduled staff checked in'
              : `${notInList.length} staff not checked in yet`}
          </Text>
        </TouchableOpacity>

        <View style={styles.heroActions}>
          {onCreateSchedule && (
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: '#10B981' }, isBusy && { opacity: 0.6 }]}
              disabled={isBusy}
              onPress={() => onCreateSchedule(todayStr)}
            >
              <Ionicons name="calendar" size={15} color="#06291E" />
              <Text style={[styles.primaryBtnText, { color: '#06291E' }]}>New Schedule</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.primaryBtn, isBusy && { opacity: 0.6 }]}
            disabled={isBusy}
            onPress={() => onBroadcastSchedule(todayStr)}
          >
            <Ionicons name="notifications" size={15} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Push Plan</Text>
          </TouchableOpacity>
        </View>
        {notInList.length > 0 && (
          <TouchableOpacity
            style={[styles.outlineBtn, { marginTop: 8, justifyContent: 'center' }, isBusy && { opacity: 0.6 }]}
            disabled={isBusy}
            onPress={() => onRemindNotCheckedIn(notInList.map((u) => u.uid))}
          >
            <Ionicons name="alarm-outline" size={15} color="#FFFFFF" />
            <Text style={styles.outlineBtnText}>Remind Not Checked In ({notInList.length})</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Needs Attention 2x2 Grid */}
      <Text style={styles.sectionLabel}>NEEDS ATTENTION</Text>
      <View style={styles.gridRow}>
        <TouchableOpacity
          style={styles.statTile}
          activeOpacity={0.85}
          onPress={() => onJumpTab('attend')}
        >
          <View style={styles.statTop}>
            <Text style={styles.statTitle}>Approvals</Text>
            <Ionicons name="time-outline" size={16} color={MANAGER_AMBER} />
          </View>
          <Text style={[styles.statVal, { color: MANAGER_AMBER }]}>
            {pendingReqs.length}
          </Text>
          <Text style={styles.statSub} numberOfLines={1}>
            Leave &amp; punch reqs
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.statTile}
          activeOpacity={0.85}
          onPress={() => onJumpTasksSub('troubleshooting')}
        >
          <View style={styles.statTop}>
            <Text style={styles.statTitle}>Open Issues</Text>
            <Ionicons name="warning-outline" size={16} color={MANAGER_RED} />
          </View>
          <Text style={[styles.statVal, { color: MANAGER_RED }]}>{openTs}</Text>
          <Text style={styles.statSub} numberOfLines={1}>
            {openTasks} general tasks
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.gridRow}>
        <TouchableOpacity
          style={styles.statTile}
          activeOpacity={0.85}
          onPress={() => onJumpFieldSub('inspections')}
        >
          <View style={styles.statTop}>
            <Text style={styles.statTitle}>Inspections</Text>
            <Ionicons name="shield-checkmark-outline" size={16} color={MANAGER_TEAL} />
          </View>
          <Text style={[styles.statVal, { color: MANAGER_TEAL }]}>
            {pendingInspections}
          </Text>
          <Text style={styles.statSub} numberOfLines={1}>
            {inspections.length} total records
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.statTile}
          activeOpacity={0.85}
          onPress={() => onJumpFieldSub('siteVisits')}
        >
          <View style={styles.statTop}>
            <Text style={styles.statTitle}>Site Visits</Text>
            <Ionicons name="location-outline" size={16} color={MANAGER_BLUE} />
          </View>
          <Text style={[styles.statVal, { color: MANAGER_BLUE }]}>
            {activeSiteVisits}
          </Text>
          <Text style={styles.statSub} numberOfLines={1}>
            {pendingPpms} PPM pending
          </Text>
        </TouchableOpacity>
      </View>

      {/* Pending Team Requests */}
      {pendingReqs.length > 0 && (
        <>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionLabel, { color: MANAGER_AMBER, marginBottom: 0 }]}>
              PENDING TEAM REQUESTS ({pendingReqs.length})
            </Text>
            <TouchableOpacity onPress={() => onJumpTab('attend')}>
              <Text style={styles.linkText}>See all</Text>
            </TouchableOpacity>
          </View>
          {pendingReqs.slice(0, 3).map((req) => (
            <View key={req.id} style={styles.card}>
              <View style={styles.reqTop}>
                <Text style={styles.reqName}>{req.userName}</Text>
                <View style={styles.reqBadge}>
                  <Text style={styles.reqBadgeText}>{req.requestType}</Text>
                </View>
              </View>
              <Text style={styles.reqDate}>
                {req.startDate}
                {req.endDate && req.endDate !== req.startDate ? ` → ${req.endDate}` : ''}
              </Text>
              {Boolean(req.reason) && (
                <Text style={styles.reqReason} numberOfLines={2}>
                  {req.reason}
                </Text>
              )}
              <View style={styles.reqActions}>
                <TouchableOpacity
                  style={[styles.approveBtn, isBusy && { opacity: 0.6 }]}
                  disabled={isBusy}
                  onPress={() => onReviewRequest(req.id, 'Approved')}
                >
                  <Text style={styles.approveBtnText}>Approve</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.rejectBtn, isBusy && { opacity: 0.6 }]}
                  disabled={isBusy}
                  onPress={() => onReviewRequest(req.id, 'Rejected')}
                >
                  <Text style={styles.rejectBtnText}>Reject</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </>
      )}

      {/* Projects Health */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionLabel, { marginBottom: 0 }]}>
          PROJECTS HEALTH ({projects.length})
        </Text>
        <TouchableOpacity onPress={() => onJumpTab('projects')}>
          <Text style={styles.linkText}>Open Projects</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.card}>
        {projects.length === 0 ? (
          <Text style={styles.mutedText}>No active projects loaded.</Text>
        ) : (
          projects.slice(0, 4).map((proj, idx) => (
            <TouchableOpacity
              key={proj.id}
              style={[styles.projRow, idx > 0 && styles.projRowBorder]}
              activeOpacity={0.8}
              onPress={() => onJumpTab('projects')}
            >
              <View style={styles.projHeader}>
                <View style={styles.projTitleWrap}>
                  <Ionicons name="folder-outline" size={14} color={MANAGER_TEAL} />
                  <Text style={styles.projName} numberOfLines={1}>
                    {proj.name}
                  </Text>
                </View>
                <Text style={styles.projPct}>{proj.progressPercent}%</Text>
              </View>
              <View style={styles.projTrack}>
                <View
                  style={[
                    styles.projFill,
                    { width: `${Math.min(100, Math.max(0, proj.progressPercent))}%` },
                  ]}
                />
              </View>
              {Boolean(proj.clientName) && (
                <Text style={styles.projClient} numberOfLines={1}>
                  {proj.clientName}
                </Text>
              )}
            </TouchableOpacity>
          ))
        )}
      </View>

      {/* Tools & PPM Quick Bar */}
      <View style={[styles.card, styles.toolsRow]}>
        <TouchableOpacity
          style={styles.toolsLeft}
          activeOpacity={0.8}
          onPress={() => onJumpFieldSub('tools')}
        >
          <View style={styles.toolsIconBox}>
            <Ionicons name="hammer-outline" size={18} color={MANAGER_TEAL} />
          </View>
          <View>
            <Text style={styles.toolsTitle}>Tools &amp; Assets</Text>
            <Text style={styles.toolsSub}>
              {deployedTools} in use • {tools.length} total
            </Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.ppmPill}
          onPress={() => onJumpFieldSub('ppm')}
        >
          <Ionicons name="checkmark-circle-outline" size={14} color={MANAGER_TEAL} />
          <Text style={styles.ppmPillText}>PPM ({amcs.length})</Text>
        </TouchableOpacity>
      </View>

      {/* Recent Team Updates */}
      {recentUpdates.length > 0 && (
        <>
          <Text style={styles.sectionLabel}>RECENT TEAM UPDATES</Text>
          <View style={styles.card}>
            {recentUpdates.map((n, idx) => (
              <TouchableOpacity
                key={n.id}
                activeOpacity={0.75}
                onPress={() => onOpenNotification?.(n)}
                style={[styles.updateRow, idx > 0 && styles.projRowBorder]}
              >
                <Text style={styles.updateTitle} numberOfLines={1}>
                  {n.title}
                </Text>
                <Text style={styles.updateBody} numberOfLines={2}>
                  {n.body}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, gap: 10, paddingBottom: 28 },
  heroCard: {
    backgroundColor: MANAGER_NAVY,
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  rolePill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(13,148,136,0.25)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
    marginBottom: 6,
  },
  rolePillText: { color: '#5EEAD4', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  heroGreeting: { color: '#FFFFFF', fontSize: 19, fontWeight: '900' },
  heroSub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  heroIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(13,148,136,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readinessBox: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  readinessHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  readinessLabel: { color: '#E2E8F0', fontSize: 12, fontWeight: '600' },
  readinessVal: { color: '#5EEAD4', fontSize: 12, fontWeight: '800' },
  progressTrack: {
    height: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
    overflow: 'hidden',
  },
  progressFill: { height: 7, borderRadius: 8, backgroundColor: MANAGER_TEAL_LIGHT },
  readinessSub: { color: '#94A3B8', fontSize: 11 },
  heroActions: { flexDirection: 'row', gap: 8 },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: MANAGER_TEAL,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  outlineBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    marginTop: 4,
    marginBottom: 2,
    letterSpacing: 0.4,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  linkText: { fontSize: 11, fontWeight: '700', color: MANAGER_TEAL },
  gridRow: { flexDirection: 'row', gap: 8 },
  statTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 13,
    gap: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  statTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statTitle: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  statVal: { fontSize: 22, fontWeight: '900' },
  statSub: { fontSize: 11, color: '#64748B' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  reqTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reqName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  reqBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  reqBadgeText: { fontSize: 10, fontWeight: '700', color: '#92400E' },
  reqDate: { fontSize: 11, color: '#64748B' },
  reqReason: { fontSize: 12, color: '#334155' },
  reqActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  approveBtn: {
    flex: 1,
    backgroundColor: MANAGER_TEAL,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  approveBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  rejectBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  rejectBtnText: { color: MANAGER_RED, fontSize: 12, fontWeight: '700' },
  projRow: { paddingVertical: 6, gap: 4 },
  projRowBorder: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10 },
  projHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  projTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, marginRight: 8 },
  projName: { fontSize: 13, fontWeight: '600', color: '#0F172A', flex: 1 },
  projPct: { fontSize: 12, fontWeight: '800', color: MANAGER_TEAL },
  projTrack: { height: 6, borderRadius: 6, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  projFill: { height: 6, borderRadius: 6, backgroundColor: MANAGER_TEAL },
  projClient: { fontSize: 11, color: '#64748B' },
  mutedText: { fontSize: 12, color: '#64748B' },
  toolsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toolsLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  toolsIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: MANAGER_TEAL_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolsTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  toolsSub: { fontSize: 11, color: '#64748B' },
  ppmPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  ppmPillText: { fontSize: 11, fontWeight: '700', color: MANAGER_NAVY },
  updateRow: { gap: 2, paddingVertical: 4 },
  updateTitle: { fontSize: 12, fontWeight: '600', color: '#0F172A' },
  updateBody: { fontSize: 11, color: '#64748B' },
});
