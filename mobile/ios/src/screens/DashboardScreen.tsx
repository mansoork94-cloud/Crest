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
import { Colors } from '../theme';
import { UserAvatar } from '../components/Common';
import {
  AmcItem,
  AttendanceRecord,
  DailyScheduleSummary,
  GeneralTaskItem,
  InspectionItemData,
  LeaveBalanceSummary,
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
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const isCheckedIn = attendances.some(
    (a) => a.date === todayStr && !a.checkOutTime
  );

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
      contentContainerStyle={styles.content}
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
            { backgroundColor: isCheckedIn ? Colors.mintBg : '#FEF3C7' },
          ]}
        >
          <Ionicons
            name="time-outline"
            size={14}
            color={isCheckedIn ? Colors.forest : Colors.amberText}
          />
          <Text
            style={[
              styles.attendText,
              { color: isCheckedIn ? Colors.forest : Colors.amberText },
            ]}
          >
            {isCheckedIn ? 'Checked In' : 'Check In'}
          </Text>
        </TouchableOpacity>
      </View>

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
          <View style={styles.grid}>
            {summaryTiles.map((tile) => (
              <TouchableOpacity
                key={tile.key}
                style={styles.summaryTile}
                onPress={tile.onPress}
              >
                <View style={styles.summaryTileTop}>
                  <View style={[styles.tileIcon, { backgroundColor: tile.bg }]}>
                    <Ionicons name={tile.icon} size={18} color={tile.tint} />
                  </View>
                  <Text style={styles.tileCount}>{tile.count}</Text>
                </View>
                <Text style={styles.tileLabel}>{tile.label}</Text>
                <Text style={styles.tileSub}>{tile.sub}</Text>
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
    width: '48%',
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 6,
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
});
