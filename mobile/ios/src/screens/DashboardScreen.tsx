import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { useResponsive } from '../utils/responsive';
import { UserAvatar, SpecialDayBanner, AnnouncementsCard, AssetVerificationCard } from '../components/Common';
import {
  AmcItem,
  AnnouncementItem,
  AssignedAssetVerificationItem,
  AttendanceRecord,
  DailyScheduleSummary,
  GeneralTaskItem,
  InspectionItemData,
  LeaveBalanceSummary,
  MonthlyAssetVerificationSummary,
  ProjectItem,
  SiteVisitItem,
  TroubleshootingItem,
  UserPointsSummary,
  UserSession,
} from '../types';

export function DashboardScreen({
  user,
  serverBaseUrl,
  points,
  dailySchedule,
  leaveBalance,
  assetVerification,
  onSubmitAssetVerification,
  announcements = [],
  staffList = [],
  isBusy = false,
  onPublishAnnouncement,
  onDeleteAnnouncement,
  attendances,
  projects,
  troubleshootingList,
  amcs,
  generalTasks,
  siteVisits,
  inspections,
  refreshing,
  onRefresh,
  onOpenAttendance,
  onOpenProject,
  onOpenTroubleshooting,
  onOpenGeneralTask,
  onOpenPpm,
  onOpenSiteVisits,
  onOpenInspection,
}: {
  user: UserSession;
  serverBaseUrl: string;
  points: UserPointsSummary;
  dailySchedule: DailyScheduleSummary | null;
  leaveBalance?: LeaveBalanceSummary | null;
  assetVerification?: MonthlyAssetVerificationSummary | null;
  onSubmitAssetVerification?: (month: string, items: AssignedAssetVerificationItem[]) => void;
  announcements?: AnnouncementItem[];
  staffList?: import('../types').StaffUser[];
  isBusy?: boolean;
  onPublishAnnouncement?: (payload: {
    title: string;
    message: string;
    priority: 'normal' | 'important' | 'urgent';
    targetRoles: string[];
    targetUserIds?: string[];
  }) => void;
  onDeleteAnnouncement?: (id: string) => void;
  attendances: AttendanceRecord[];
  projects: ProjectItem[];
  troubleshootingList: TroubleshootingItem[];
  amcs: AmcItem[];
  generalTasks: GeneralTaskItem[];
  siteVisits: SiteVisitItem[];
  inspections: InspectionItemData[];
  refreshing: boolean;
  onRefresh: () => void;
  onOpenAttendance: () => void;
  onOpenProject: (id: string) => void;
  onOpenTroubleshooting: (id: string) => void;
  onOpenGeneralTask: (id: string) => void;
  onOpenPpm: () => void;
  onOpenSiteVisits: () => void;
  onOpenInspection: (id: string) => void;
}) {
  const { isTablet, horizontalPadding, cardGap } = useResponsive();
  const tileBasis = isTablet ? '31%' : '47%';
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const todayAttendance = attendances.find((a) => a.date === todayStr) || null;
  const isCheckedIn = Boolean(todayAttendance && !todayAttendance.checkOutTime);
  const isCheckedOutToday = Boolean(todayAttendance && todayAttendance.checkOutTime);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!isCheckedIn) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isCheckedIn, todayAttendance?.checkInTime]);

  const checkInMs = todayAttendance?.checkInTime
    ? Date.parse(todayAttendance.checkInTime)
    : NaN;
  const checkOutMs = todayAttendance?.checkOutTime
    ? Date.parse(todayAttendance.checkOutTime)
    : NaN;

  const formatElapsedHms = (totalSec: number) => {
    const safe = Math.max(0, Math.floor(totalSec));
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const elapsedFormatted =
    isCheckedIn && !Number.isNaN(checkInMs)
      ? formatElapsedHms((nowMs - checkInMs) / 1000)
      : isCheckedOutToday && !Number.isNaN(checkInMs) && !Number.isNaN(checkOutMs)
        ? formatElapsedHms((checkOutMs - checkInMs) / 1000)
        : null;

  const checkInLocalTime = !Number.isNaN(checkInMs)
    ? new Date(checkInMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  const openTs = troubleshootingList.filter(
    (t) => t.status.toLowerCase() !== 'resolved'
  );
  const openTasks = generalTasks.filter(
    (t) => t.status.toLowerCase() !== 'done'
  );
  const activeProjects = projects.filter((p) => p.progressPercent < 100);
  const openPpm = amcs.flatMap((a) =>
    a.ppmVisits.filter(
      (v) => v.isAssignedToMe && v.status.toLowerCase() !== 'completed'
    )
  );
  const openSiteVisits = siteVisits.filter(
    (v) => v.status.toLowerCase() !== 'completed'
  );
  const openInspections = inspections.filter(
    (i) => i.status.toLowerCase() !== 'completed'
  );

  const totalUncompleted =
    openTs.length +
    openTasks.length +
    activeProjects.length +
    openPpm.length +
    openSiteVisits.length +
    openInspections.length;

  const summaryTiles = [
    {
      key: 'ts',
      label: 'Troubleshooting',
      sub: 'Pending / Active',
      count: openTs.length,
      icon: 'build-outline' as const,
      bg: '#FEF3C7',
      tint: '#B45309',
      onPress: () => onOpenTroubleshooting(openTs[0]?.id || ''),
    },
    {
      key: 'gt',
      label: 'General Tasks',
      sub: 'To-do / Open',
      count: openTasks.length,
      icon: 'checkbox-outline' as const,
      bg: '#E0F2FE',
      tint: '#0369A1',
      onPress: () => onOpenGeneralTask(openTasks[0]?.id || ''),
    },
    {
      key: 'proj',
      label: 'Active Projects',
      sub: 'In Progress',
      count: activeProjects.length,
      icon: 'folder-outline' as const,
      bg: Colors.mintBg,
      tint: Colors.forest,
      onPress: () => onOpenProject(activeProjects[0]?.id || ''),
    },
    {
      key: 'ppm',
      label: 'PPM Visits',
      sub: 'Scheduled',
      count: openPpm.length,
      icon: 'construct-outline' as const,
      bg: '#DCFCE7',
      tint: '#15803D',
      onPress: onOpenPpm,
    },
    {
      key: 'sv',
      label: 'Site Visits',
      sub: 'Open Visits',
      count: openSiteVisits.length,
      icon: 'location-outline' as const,
      bg: Colors.blueBg,
      tint: Colors.blueText,
      onPress: onOpenSiteVisits,
    },
    {
      key: 'insp',
      label: 'Inspections',
      sub: 'Pending',
      count: openInspections.length,
      icon: 'clipboard-outline' as const,
      bg: Colors.purpleBg,
      tint: Colors.purpleText,
      onPress: () => onOpenInspection(openInspections[0]?.id || ''),
    },
  ].filter((t) => t.count > 0);

  return (
    <ScrollView
      style={styles.root}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: horizontalPadding },
      ]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.green} />
      }
    >
      {/* Profile Greeting Row */}
      <View style={styles.greetingRow}>
        <UserAvatar
          photoUrl={user.photoURL}
          displayName={user.displayName}
          serverBaseUrl={serverBaseUrl}
          size={50}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.greetingSub}>{greeting}</Text>
          <Text style={styles.greetingName} numberOfLines={1}>
            {user.displayName}
          </Text>
          <Text style={styles.greetingRole}>{user.role}</Text>
        </View>
        <TouchableOpacity
          onPress={onOpenAttendance}
          style={[
            styles.attendPill,
            {
              backgroundColor: isCheckedIn
                ? Colors.mintBg
                : isCheckedOutToday
                  ? '#E0F2FE'
                  : '#FEF3C7',
            },
          ]}
        >
          {isCheckedIn ? (
            <View style={styles.liveDot} />
          ) : (
            <Ionicons
              name="time-outline"
              size={14}
              color={isCheckedOutToday ? '#0369A1' : Colors.amberText}
            />
          )}
          <Text
            style={[
              styles.attendText,
              {
                color: isCheckedIn
                  ? Colors.forest
                  : isCheckedOutToday
                    ? '#0369A1'
                    : Colors.amberText,
                fontVariant: isCheckedIn ? ['tabular-nums'] : undefined,
              },
            ]}
          >
            {isCheckedIn
              ? elapsedFormatted || 'Checked In'
              : isCheckedOutToday
                ? 'Shift Done'
                : 'Check In'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Active Shift Live Timer Card */}
      {isCheckedIn && (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onOpenAttendance}
          style={styles.activeShiftCard}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <View style={styles.activeShiftBadgeRow}>
              <View style={styles.liveDotLg} />
              <Text style={styles.activeShiftLabel}>ACTIVE SHIFT • ON DUTY</Text>
            </View>
            <Text style={styles.activeShiftTimer}>
              {elapsedFormatted || '00:00:00'}
            </Text>
            <Text style={styles.activeShiftSub} numberOfLines={1}>
              {checkInLocalTime
                ? `Checked in at ${checkInLocalTime} • Tap to Check Out`
                : 'Shift in progress • Tap to Check Out'}
            </Text>
          </View>
          <View style={styles.checkOutBtn}>
            <Text style={styles.checkOutBtnText}>Check Out</Text>
            <Ionicons name="chevron-forward" size={14} color="#FFF" />
          </View>
        </TouchableOpacity>
      )}

      {!isCheckedIn && isCheckedOutToday && elapsedFormatted && (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onOpenAttendance}
          style={styles.doneShiftCard}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Ionicons name="checkmark-circle" size={18} color="#0284C7" />
            <View>
              <Text style={styles.doneShiftTitle}>Today's Shift Completed</Text>
              <Text style={styles.doneShiftSub}>
                {checkInLocalTime ? `Checked in at ${checkInLocalTime}` : 'Attendance recorded'}
              </Text>
            </View>
          </View>
          <Text style={styles.doneShiftTimer}>{elapsedFormatted}</Text>
        </TouchableOpacity>
      )}

      {/* Special Day of the Year / Public Holiday Banner */}
      {dailySchedule?.specialDay && (
        <SpecialDayBanner specialDay={dailySchedule.specialDay} />
      )}

      {/* Monthly Asset Verification Card */}
      <AssetVerificationCard
        summary={assetVerification}
        isBusy={isBusy}
        onSubmitVerification={onSubmitAssetVerification}
      />

      {/* Announcements Card */}
      <AnnouncementsCard
        announcements={announcements}
        canPublish={['admin', 'administrator', 'manager', 'supervisor'].includes(
          String(user.role || '').trim().toLowerCase()
        )}
        isBusy={isBusy}
        staffList={staffList}
        onPublish={onPublishAnnouncement}
        onDelete={onDeleteAnnouncement}
      />

      {/* Points Hero Card */}
      <View style={styles.pointsCard}>
        <View style={styles.pointsTop}>
          <View>
            <Text style={styles.pointsHeader}>MY TOTAL POINTS</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <Text style={styles.pointsNum}>{points.totalPoints}</Text>
              <Text style={styles.pointsUnit}>pts</Text>
            </View>
          </View>
          <View style={styles.trophyBadge}>
            <Ionicons name="trophy" size={26} color="#FDE047" />
          </View>
        </View>

        <View style={styles.pointsSubRow}>
          <View style={styles.pointsMiniBox}>
            <Ionicons name="star" size={16} color="#FDE047" />
            <View>
              <Text style={styles.pointsMiniLabel}>This Month</Text>
              <Text style={styles.pointsMiniVal}>{points.monthlyPoints} pts</Text>
            </View>
          </View>
          <View style={styles.pointsMiniBox}>
            <Ionicons name="build" size={16} color="#86EFAC" />
            <View>
              <Text style={styles.pointsMiniLabel}>Uncompleted</Text>
              <Text style={styles.pointsMiniVal}>{totalUncompleted} items</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Leave Balance & Advance Leave Card */}
      <View
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: 16,
          padding: 14,
          marginBottom: 12,
          borderWidth: 1,
          borderColor: Colors.mintBorder,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: Colors.forest, letterSpacing: 0.6 }}>
            LEAVE BALANCE &amp; ADVANCE LEAVE
          </Text>
          <TouchableOpacity onPress={onOpenAttendance}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.green }}>My Leaves →</Text>
          </TouchableOpacity>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1, backgroundColor: Colors.mintBg, borderRadius: 12, padding: 10 }}>
            <Text style={{ fontSize: 10, fontWeight: '700', color: Colors.forest }}>Leave Balance</Text>
            <Text style={{ fontSize: 18, fontWeight: '900', color: Colors.forest, marginTop: 2 }}>
              {leaveBalance?.leaveBalanceDays ?? 0}d
            </Text>
            <Text style={{ fontSize: 9, color: '#047857' }}>Earned / Lieu</Text>
          </View>
          <View style={{ flex: 1, backgroundColor: '#FEF3C7', borderRadius: 12, padding: 10 }}>
            <Text style={{ fontSize: 10, fontWeight: '700', color: '#92400E' }}>Advance Leave</Text>
            <Text style={{ fontSize: 18, fontWeight: '900', color: '#B45309', marginTop: 2 }}>
              {leaveBalance?.advanceLeaveDays ?? 0}d
            </Text>
            <Text style={{ fontSize: 9, color: '#92400E' }}>Taken / Upcoming</Text>
          </View>
          <View style={{ flex: 1, backgroundColor: '#F3E8FF', borderRadius: 12, padding: 10 }}>
            <Text style={{ fontSize: 10, fontWeight: '700', color: '#6B21A8' }}>Holiday Work</Text>
            <Text style={{ fontSize: 18, fontWeight: '900', color: '#7E22CE', marginTop: 2 }}>
              {leaveBalance?.holidaysWorkedCount ?? 0}d
            </Text>
            <Text style={{ fontSize: 9, color: '#6B21A8' }}>
              Leaves: {leaveBalance?.leavesTakenDays ?? 0}d
            </Text>
          </View>
        </View>
      </View>

      {/* Unified 1-Tile Today's Schedule */}
      <View style={styles.scheduleCard}>
        <View style={styles.scheduleHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="calendar-outline" size={16} color={Colors.forest} />
            <Text style={styles.scheduleTitle}>SCHEDULE</Text>
            {(dailySchedule?.items.length || 0) > 0 && (
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {dailySchedule?.items.length}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.scheduleDate}>{dailySchedule?.date || todayStr}</Text>
        </View>

        {dailySchedule?.dayStatus ? (
          <View style={styles.offDayBanner}>
            <Text style={styles.offDayText}>
              {dailySchedule.dayStatus}
              {dailySchedule.offDayNote ? ` • ${dailySchedule.offDayNote}` : ''}
            </Text>
          </View>
        ) : null}

        {(!dailySchedule || dailySchedule.items.length === 0) && !dailySchedule?.dayStatus ? (
          <Text style={styles.scheduleEmpty}>
            No daily schedule assigned for {dailySchedule?.date || todayStr}.
          </Text>
        ) : (
          (dailySchedule?.items || []).map((item, idx) => (
            <View key={`${item.category}-${item.itemId}-${idx}`}>
              {idx > 0 && <View style={styles.divider} />}
              <TouchableOpacity
                style={styles.scheduleRow}
                onPress={() => {
                  const c = item.category.toLowerCase();
                  if (c.includes('project')) onOpenProject(item.itemId);
                  else if (c.includes('troubleshoot')) onOpenTroubleshooting(item.itemId);
                  else if (c.includes('general')) onOpenGeneralTask(item.itemId);
                  else if (c.includes('ppm')) onOpenPpm();
                  else if (c.includes('site')) onOpenSiteVisits();
                  else if (c.includes('inspect')) onOpenInspection(item.itemId);
                }}
              >
                <View style={styles.scheduleRowTop}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={styles.catBadge}>
                      <Text style={styles.catBadgeText}>{item.category.toUpperCase()}</Text>
                    </View>
                    {item.isCompleted ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 3,
                          backgroundColor: '#DCFCE7',
                          paddingHorizontal: 6,
                          paddingVertical: 2,
                          borderRadius: 8,
                        }}
                      >
                        <Ionicons name="checkmark-circle" size={12} color="#15803D" />
                        <Text style={{ fontSize: 9, fontWeight: '800', color: '#15803D' }}>
                          {(item.status || 'RESOLVED').toUpperCase()}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {item.time ? <Text style={styles.scheduleTime}>{item.time}</Text> : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  {item.isCompleted ? (
                    <Ionicons name="checkmark-circle" size={16} color="#16A34A" />
                  ) : null}
                  <Text
                    style={[
                      styles.scheduleItemTitle,
                      item.isCompleted ? { color: '#15803D', textDecorationLine: 'line-through' } : null,
                    ]}
                  >
                    {item.title}
                  </Text>
                </View>
                {item.subtitle ? (
                  <Text style={styles.scheduleItemSub}>{item.subtitle}</Text>
                ) : null}
                {item.teammates ? (
                  <Text style={styles.scheduleTeammates}>Team: {item.teammates}</Text>
                ) : null}
                {item.note ? (
                  <Text style={styles.scheduleNote}>Note: {item.note}</Text>
                ) : null}
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      {/* Non-Zero Uncompleted Summary Tiles */}
      {summaryTiles.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text style={styles.sectionLabel}>UNCOMPLETED SUMMARY</Text>
          <View style={[styles.grid, { gap: cardGap }]}>
            {summaryTiles.map((tile) => (
              <TouchableOpacity
                key={tile.key}
                style={[styles.summaryTile, { flexBasis: tileBasis }]}
                activeOpacity={0.8}
                onPress={tile.onPress}
              >
                <View style={styles.summaryTileTop}>
                  <View style={[styles.tileIcon, { backgroundColor: tile.bg }]}>
                    <Ionicons name={tile.icon} size={18} color={tile.tint} />
                  </View>
                  <Text style={styles.tileCount}>{tile.count}</Text>
                </View>
                <Text style={styles.tileLabel} numberOfLines={1}>{tile.label}</Text>
                <Text style={styles.tileSub} numberOfLines={1}>{tile.sub}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  greetingSub: { fontSize: 12, color: Colors.textMuted },
  greetingName: { fontSize: 17, fontWeight: '800', color: Colors.text },
  greetingRole: { fontSize: 11, color: Colors.textMuted, textTransform: 'capitalize' },
  attendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
  },
  attendText: { fontSize: 11, fontWeight: '700' },
  pointsCard: {
    backgroundColor: Colors.forest,
    borderRadius: 18,
    padding: 16,
    gap: 14,
  },
  pointsTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pointsHeader: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.8)',
    letterSpacing: 0.8,
  },
  pointsNum: { fontSize: 34, fontWeight: '900', color: '#FFF' },
  pointsUnit: { fontSize: 15, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  trophyBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointsSubRow: { flexDirection: 'row', gap: 10 },
  pointsMiniBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 12,
    padding: 10,
  },
  pointsMiniLabel: { fontSize: 10, color: 'rgba(255,255,255,0.8)' },
  pointsMiniVal: { fontSize: 13, fontWeight: '800', color: '#FFF' },
  scheduleCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    overflow: 'hidden',
  },
  scheduleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.mintHeader,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  scheduleTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.forest,
    letterSpacing: 0.6,
  },
  countBadge: {
    backgroundColor: Colors.green,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  countBadgeText: { fontSize: 10, fontWeight: '800', color: '#FFF' },
  scheduleDate: { fontSize: 11, fontWeight: '600', color: Colors.textSecondary },
  offDayBanner: {
    backgroundColor: Colors.amberBg,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  offDayText: { fontSize: 12, fontWeight: '700', color: Colors.amberText },
  scheduleEmpty: {
    padding: 16,
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  divider: { height: 1, backgroundColor: '#F1F5F3', marginHorizontal: 14 },
  scheduleRow: { paddingHorizontal: 14, paddingVertical: 11, gap: 3 },
  scheduleRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catBadge: {
    backgroundColor: Colors.mintBg,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  catBadgeText: { fontSize: 9, fontWeight: '800', color: Colors.forest },
  scheduleTime: { fontSize: 11, fontWeight: '700', color: Colors.forest },
  scheduleItemTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
  scheduleItemSub: { fontSize: 12, color: Colors.textMuted },
  scheduleTeammates: { fontSize: 11, color: Colors.forest, fontWeight: '600' },
  scheduleNote: { fontSize: 11, color: Colors.textSecondary, fontStyle: 'italic' },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.6,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  summaryTile: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 140,
    backgroundColor: Colors.card,
    borderRadius: 15,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 6,
    shadowColor: '#0F291E',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  summaryTileTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tileIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileCount: { fontSize: 22, fontWeight: '900', color: Colors.text },
  tileLabel: { fontSize: 13, fontWeight: '700', color: Colors.text },
  tileSub: { fontSize: 11, color: Colors.textMuted },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.green,
  },
  liveDotLg: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.green,
  },
  activeShiftCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#ECFDF5',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#6EE7B7',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  activeShiftBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeShiftLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.forest,
    letterSpacing: 0.7,
  },
  activeShiftTimer: {
    fontSize: 24,
    fontWeight: '900',
    color: '#064E3B',
    fontVariant: ['tabular-nums'],
  },
  activeShiftSub: {
    fontSize: 11,
    fontWeight: '500',
    color: '#047857',
  },
  checkOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.forest,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  checkOutBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFF',
  },
  doneShiftCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#F0F9FF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  doneShiftTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0C4A6E',
  },
  doneShiftSub: {
    fontSize: 11,
    color: '#0369A1',
  },
  doneShiftTimer: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0369A1',
    fontVariant: ['tabular-nums'],
  },
});
