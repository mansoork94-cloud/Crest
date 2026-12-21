import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { useResponsive } from '../utils/responsive';
import { EmptyStateCard, SpecialDayBanner, AnnouncementsCard } from '../components/Common';
import {
  AdminMobileSummary,
  AmcItem,
  AnnouncementItem,
  AttendanceRequestItem,
  GeneralTaskItem,
  InspectionItemData,
  ProjectItem,
  SpecialDayInfo,
  ToolItem,
  TroubleshootingItem,
} from '../types';

function formatShortTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ==========================================
// 1. ADMIN OVERVIEW (EXECUTIVE DASHBOARD)
// ==========================================
export function AdminOverviewScreen({
  summary,
  requests,
  projects,
  troubleshootingList,
  generalTasks,
  amcs,
  tools,
  specialDay,
  announcements = [],
  staffList = [],
  onPublishAnnouncement,
  onDeleteAnnouncement,
  isBusy,
  onCreateSchedule,
  onBroadcastSchedule,
  onRemindNotCheckedIn,
  onReviewRequest,
  onJumpTab,
}: {
  summary: AdminMobileSummary | null;
  requests: AttendanceRequestItem[];
  projects: ProjectItem[];
  troubleshootingList: TroubleshootingItem[];
  generalTasks: GeneralTaskItem[];
  amcs: AmcItem[];
  tools: ToolItem[];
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
  onCreateSchedule?: (date: string) => void;
  onBroadcastSchedule: (date: string) => void;
  onRemindNotCheckedIn: (uids: string[]) => void;
  onReviewRequest: (id: string, status: 'Approved' | 'Rejected') => void;
  onJumpTab: (tab: 'people' | 'ops' | 'field' | 'business') => void;
}) {
  const { isTablet, isSmallPhone, horizontalPadding, cardGap } = useResponsive();
  const kpiBasis = isTablet ? '31%' : '47%';
  const onShiftCount = (summary?.liveAttendance || []).filter((a) => !a.checkOutTime).length;
  const notInCount = summary?.notCheckedIn?.length || 0;
  const totalTrackable = Math.max(1, onShiftCount + notInCount);
  const readinessPct = Math.min(100, Math.round((onShiftCount / totalTrackable) * 100));
  const activeUsersCount = (summary?.users || []).filter(
    (u) => u.status.toLowerCase() === 'active'
  ).length;
  const inactiveUsersCount = (summary?.users?.length || 0) - activeUsersCount;

  const pendingReqs = requests.filter((r) => r.status === 'Pending');
  const openTs = troubleshootingList.filter(
    (t) => !['resolved', 'cancelled', 'closed'].includes(t.status.toLowerCase())
  ).length;
  const resolvedTs = troubleshootingList.filter(
    (t) => t.status.toLowerCase() === 'resolved'
  ).length;
  const tsPct =
    troubleshootingList.length === 0
      ? 100
      : Math.round((resolvedTs / troubleshootingList.length) * 100);

  const openTasks = generalTasks.filter(
    (t) => !['done', 'completed', 'cancelled', 'closed'].includes(t.status.toLowerCase())
  ).length;
  const doneTasks = generalTasks.filter((t) =>
    ['done', 'completed'].includes(t.status.toLowerCase())
  ).length;
  const taskPct =
    generalTasks.length === 0 ? 100 : Math.round((doneTasks / generalTasks.length) * 100);

  const deployedTools = tools.filter((t) => t.status.toLowerCase() === 'in use').length;
  const toolPct = tools.length === 0 ? 0 : Math.round((deployedTools / tools.length) * 100);
  const openTickets = (summary?.tickets || []).filter(
    (t) => !['resolved', 'closed'].includes(t.status.toLowerCase())
  ).length;
  const todayStr = summary?.date || new Date().toISOString().slice(0, 10);

  return (
    <ScrollView
      style={styles.root}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: horizontalPadding, gap: cardGap + 2 },
      ]}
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

      {/* Executive Command Banner */}
      <View style={styles.heroBanner}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTag}>EXECUTIVE COMMAND CENTER</Text>
            <Text style={styles.heroTitle}>CREST Operations Live</Text>
            <Text style={styles.heroSub}>
              {todayStr} • {summary?.todayScheduleConfigured ? 'Daily Plan Active' : 'Plan Pending'}
            </Text>
          </View>
          <Ionicons name="shield-checkmark" size={32} color="#FBBF24" />
        </View>

        {/* Workforce Readiness Meter */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => onJumpTab('people')}
          style={{
            backgroundColor: 'rgba(255,255,255,0.08)',
            borderRadius: 12,
            padding: 12,
            marginBottom: 12,
            gap: 6,
          }}
        >
          <View style={styles.rowBetween}>
            <Text style={{ color: '#D1FAE5', fontSize: 11, fontWeight: '700' }}>
              Workforce Readiness
            </Text>
            <Text style={{ color: '#6EE7B7', fontSize: 12, fontWeight: '800' }}>
              {onShiftCount} on shift • {readinessPct}%
            </Text>
          </View>
          <View
            style={{
              height: 7,
              borderRadius: 6,
              backgroundColor: 'rgba(255,255,255,0.16)',
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${readinessPct}%`,
                height: '100%',
                backgroundColor: '#34D399',
                borderRadius: 6,
              }}
            />
          </View>
          <View style={styles.rowBetween}>
            <Text style={{ color: '#A7F3D0', fontSize: 10 }}>Active: {activeUsersCount}</Text>
            <Text style={{ color: notInCount > 0 ? '#FBBF24' : '#A7F3D0', fontSize: 10, fontWeight: '700' }}>
              Not In: {notInCount}
            </Text>
            <Text style={{ color: '#94A3B8', fontSize: 10 }}>Inactive: {inactiveUsersCount}</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.quickActionRow}>
          {onCreateSchedule && (
            <TouchableOpacity
              style={[
                styles.goldBtn,
                { backgroundColor: '#10B981' },
              ]}
              activeOpacity={0.85}
              disabled={isBusy}
              onPress={() => onCreateSchedule(todayStr)}
            >
              <Ionicons name="calendar-outline" size={15} color="#06291E" />
              <Text style={[styles.goldBtnText, { color: '#06291E' }]} numberOfLines={1}>
                New Schedule
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.goldBtn}
            activeOpacity={0.85}
            disabled={isBusy}
            onPress={() => onBroadcastSchedule(todayStr)}
          >
            <Ionicons name="notifications-outline" size={15} color="#0F172A" />
            <Text style={styles.goldBtnText} numberOfLines={1}>
              Push Schedule
            </Text>
          </TouchableOpacity>
        </View>
        {notInCount > 0 && (
          <TouchableOpacity
            style={[styles.outlineHeroBtn, { marginTop: 2, justifyContent: 'center' }]}
            activeOpacity={0.85}
            disabled={isBusy}
            onPress={() => onRemindNotCheckedIn(summary!.notCheckedIn.map((u) => u.uid))}
          >
            <Ionicons name="alarm-outline" size={15} color="#FFF" />
            <Text style={styles.outlineHeroBtnText} numberOfLines={1}>
              Remind Not Checked In ({notInCount})
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Operations Health Pulse */}
      <View style={styles.card}>
        <Text style={styles.pulseHeader}>OPERATIONS HEALTH PULSE</Text>
        <View style={{ flexDirection: 'row', gap: isSmallPhone ? 8 : 12 }}>
          <TouchableOpacity style={styles.pulseCol} activeOpacity={0.75} onPress={() => onJumpTab('ops')}>
            <Text style={styles.pulseLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              Troubleshooting
            </Text>
            <Text style={styles.pulseVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              {resolvedTs}/{troubleshootingList.length}
            </Text>
            <View style={styles.pulseTrack}>
              <View style={{ width: `${tsPct}%`, height: '100%', backgroundColor: openTs > 0 ? '#DC2626' : Colors.green, borderRadius: 4 }} />
            </View>
            <Text style={[styles.pulseSub, openTs > 0 && { color: '#DC2626', fontWeight: '700' }]} numberOfLines={1}>
              {openTs} open
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.pulseCol} activeOpacity={0.75} onPress={() => onJumpTab('ops')}>
            <Text style={styles.pulseLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              General Tasks
            </Text>
            <Text style={styles.pulseVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              {doneTasks}/{generalTasks.length}
            </Text>
            <View style={styles.pulseTrack}>
              <View style={{ width: `${taskPct}%`, height: '100%', backgroundColor: '#0284C7', borderRadius: 4 }} />
            </View>
            <Text style={styles.pulseSub} numberOfLines={1}>{openTasks} open</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.pulseCol} activeOpacity={0.75} onPress={() => onJumpTab('field')}>
            <Text style={styles.pulseLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              Tools Deployed
            </Text>
            <Text style={styles.pulseVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              {deployedTools}/{tools.length}
            </Text>
            <View style={styles.pulseTrack}>
              <View style={{ width: `${toolPct}%`, height: '100%', backgroundColor: '#7C3AED', borderRadius: 4 }} />
            </View>
            <Text style={styles.pulseSub} numberOfLines={1}>{toolPct}% active</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 6-KPI Command Grid */}
      <View style={[styles.kpiGrid, { gap: cardGap }]}>
        <TouchableOpacity style={[styles.kpiBox, { flexBasis: kpiBasis }]} activeOpacity={0.8} onPress={() => onJumpTab('people')}>
          <Text style={styles.kpiLabel} numberOfLines={1}>On Shift Now</Text>
          <Text style={[styles.kpiValue, { color: Colors.green }]}>{onShiftCount}</Text>
          <Text style={styles.kpiMeta} numberOfLines={1}>{notInCount} not checked in</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.kpiBox, { flexBasis: kpiBasis }, pendingReqs.length > 0 && styles.kpiAlert]} activeOpacity={0.8} onPress={() => onJumpTab('people')}>
          <Text style={styles.kpiLabel} numberOfLines={1}>Pending Approvals</Text>
          <Text style={[styles.kpiValue, { color: '#B45309' }]}>{pendingReqs.length}</Text>
          <Text style={styles.kpiMeta} numberOfLines={1}>Leave / Punch / OT</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.kpiBox, { flexBasis: kpiBasis }]} activeOpacity={0.8} onPress={() => onJumpTab('ops')}>
          <Text style={styles.kpiLabel} numberOfLines={1}>Active Projects</Text>
          <Text style={styles.kpiValue}>{projects.length}</Text>
          <Text style={styles.kpiMeta} numberOfLines={1}>{openTasks} open tasks</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.kpiBox, { flexBasis: kpiBasis }]} activeOpacity={0.8} onPress={() => onJumpTab('ops')}>
          <Text style={styles.kpiLabel} numberOfLines={1}>Troubleshooting</Text>
          <Text style={[styles.kpiValue, { color: '#DC2626' }]}>{openTs}</Text>
          <Text style={styles.kpiMeta} numberOfLines={1}>{resolvedTs} resolved total</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.kpiBox, { flexBasis: kpiBasis }]} activeOpacity={0.8} onPress={() => onJumpTab('field')}>
          <Text style={styles.kpiLabel} numberOfLines={1}>AMCs &amp; Field</Text>
          <Text style={styles.kpiValue}>{amcs.length}</Text>
          <Text style={styles.kpiMeta} numberOfLines={1}>{deployedTools}/{tools.length} tools in use</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.kpiBox, { flexBasis: kpiBasis }]} activeOpacity={0.8} onPress={() => onJumpTab('business')}>
          <Text style={styles.kpiLabel} numberOfLines={1}>Clients &amp; CRM</Text>
          <Text style={styles.kpiValue}>{summary?.clients?.length || 0}</Text>
          <Text style={styles.kpiMeta} numberOfLines={1}>{summary?.enquiries?.length || 0} enq • {openTickets} tkt</Text>
        </TouchableOpacity>
      </View>

      {/* Active Projects Progress Snapshot */}
      {projects.length > 0 && (
        <>
          <View style={[styles.rowBetween, { marginTop: 4 }]}>
            <Text style={styles.sectionTitle}>Active Projects Progress ({projects.length})</Text>
            <TouchableOpacity onPress={() => onJumpTab('ops')}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: Colors.green }}>View All →</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.card}>
            {projects.slice(0, 4).map((p, idx) => (
              <TouchableOpacity
                key={p.id}
                onPress={() => onJumpTab('ops')}
                style={{
                  paddingTop: idx > 0 ? 10 : 0,
                  marginTop: idx > 0 ? 10 : 0,
                  borderTopWidth: idx > 0 ? 1 : 0,
                  borderTopColor: '#F1F5F9',
                  gap: 4,
                }}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.cardTitle, { flex: 1 }]} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: Colors.forest }}>
                    {p.progressPercent}%
                  </Text>
                </View>
                <View style={{ height: 6, backgroundColor: '#E5E7EB', borderRadius: 4, overflow: 'hidden' }}>
                  <View
                    style={{
                      width: `${Math.min(100, Math.max(0, p.progressPercent))}%`,
                      height: '100%',
                      backgroundColor: Colors.green,
                    }}
                  />
                </View>
                {p.clientName ? (
                  <Text style={styles.cardSub} numberOfLines={1}>{p.clientName}</Text>
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      {/* Pending Approvals Quick Queue */}
      <Text style={styles.sectionTitle}>Pending Staff Approvals ({pendingReqs.length})</Text>
      {pendingReqs.length === 0 ? (
        <View style={styles.okCard}>
          <Ionicons name="checkmark-circle" size={18} color={Colors.green} />
          <Text style={styles.okCardText}>All staff attendance & leave requests are up to date.</Text>
        </View>
      ) : (
        pendingReqs.slice(0, 5).map((req) => (
          <View key={req.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>
                {req.userName} • {req.requestType || 'Leave'}
              </Text>
              <View style={[styles.pill, { backgroundColor: Colors.amberBg }]}>
                <Text style={[styles.pillText, { color: Colors.amberText }]}>PENDING</Text>
              </View>
            </View>
            <Text style={styles.cardSub}>
              {req.startDate === req.endDate ? req.startDate : `${req.startDate} → ${req.endDate}`}
              {req.requestedTimeIn || req.requestedTimeOut
                ? ` (${req.requestedTimeIn || '--'} - ${req.requestedTimeOut || '--'})`
                : ''}
            </Text>
            <Text style={styles.cardBody}>{req.reason}</Text>
            <View style={styles.approveRow}>
              <TouchableOpacity
                style={[styles.approveBtn, { backgroundColor: Colors.green }]}
                disabled={isBusy}
                onPress={() => onReviewRequest(req.id, 'Approved')}
              >
                <Text style={styles.approveBtnText}>Approve</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.approveBtn, { backgroundColor: Colors.red }]}
                disabled={isBusy}
                onPress={() => onReviewRequest(req.id, 'Rejected')}
              >
                <Text style={styles.approveBtnText}>Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      {/* Live Attendance Snapshot */}
      <Text style={styles.sectionTitle}>
        Today&apos;s Live Attendance ({summary?.liveAttendance?.length || 0})
      </Text>
      {(summary?.liveAttendance || []).length === 0 ? (
        <EmptyStateCard title="No punches yet today" subtitle="Staff GPS check-ins will appear here live." />
      ) : (
        summary!.liveAttendance.slice(0, 8).map((a) => (
          <View key={a.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{a.userName}</Text>
              <View
                style={[
                  styles.pill,
                  { backgroundColor: a.checkOutTime ? '#F1F5F9' : Colors.mintBg },
                ]}
              >
                <Text
                  style={[
                    styles.pillText,
                    { color: a.checkOutTime ? '#475569' : Colors.forest },
                  ]}
                >
                  {a.checkOutTime ? 'DONE' : 'ON SHIFT'}
                </Text>
              </View>
            </View>
            <Text style={styles.cardSub}>
              In: {formatShortTime(a.checkInTime)} • Out: {formatShortTime(a.checkOutTime)}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

// ==========================================
// 2. ADMIN PEOPLE (LIVE ATTENDANCE, APPROVALS, STAFF DIRECTORY)
// ==========================================
export function AdminPeopleScreen({
  summary,
  requests,
  isBusy,
  canManageUsers = false,
  onCreateUser,
  onEditUser,
  onRemindNotCheckedIn,
  onReviewRequest,
  onToggleUserStatus,
}: {
  summary: AdminMobileSummary | null;
  requests: AttendanceRequestItem[];
  isBusy: boolean;
  canManageUsers?: boolean;
  onCreateUser?: () => void;
  onEditUser?: (user: import('../types').AdminUserRecord) => void;
  onRemindNotCheckedIn: (uids: string[]) => void;
  onReviewRequest: (id: string, status: 'Approved' | 'Rejected') => void;
  onToggleUserStatus: (uid: string, nextStatus: 'active' | 'inactive') => void;
}) {
  const { horizontalPadding } = useResponsive();
  const [sub, setSub] = useState<'live' | 'approvals' | 'staff'>('live');
  const [search, setSearch] = useState('');
  const pendingCount = requests.filter((r) => r.status === 'Pending').length;

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (summary?.users || []).filter(
      (u) =>
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [summary, search]);

  return (
    <View style={styles.root}>
      <View style={[styles.subBar, { paddingHorizontal: horizontalPadding }]}>
        {[
          { key: 'live', label: `Live (${summary?.liveAttendance?.length || 0})` },
          { key: 'approvals', label: `Approvals (${pendingCount})` },
          { key: 'staff', label: `Staff (${summary?.users?.length || 0})` },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.subBtn, sub === t.key && styles.subBtnActive]}
            onPress={() => setSub(t.key as any)}
          >
            <Text
              style={[styles.subBtnText, sub === t.key && styles.subBtnTextActive]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding }]}
      >
        {sub === 'live' && (
          <>
            {(summary?.notCheckedIn?.length || 0) > 0 && (
              <View style={styles.warnCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.warnTitle}>
                    Not Checked In ({summary!.notCheckedIn.length})
                  </Text>
                  <TouchableOpacity
                    style={styles.smallGoldBtn}
                    disabled={isBusy}
                    onPress={() => onRemindNotCheckedIn(summary!.notCheckedIn.map((u) => u.uid))}
                  >
                    <Text style={styles.smallGoldBtnText}>Remind All</Text>
                  </TouchableOpacity>
                </View>
                {summary!.notCheckedIn.map((u) => (
                  <View key={u.uid} style={styles.notInRow}>
                    <Text style={styles.notInName}>{u.displayName}</Text>
                    <TouchableOpacity
                      disabled={isBusy}
                      onPress={() => onRemindNotCheckedIn([u.uid])}
                    >
                      <Text style={styles.remindLink}>Send Push</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            <Text style={styles.sectionTitle}>Checked In Today</Text>
            {(summary?.liveAttendance || []).length === 0 ? (
              <EmptyStateCard title="No check-ins today" subtitle="Live staff punches appear here." />
            ) : (
              summary!.liveAttendance.map((a) => (
                <View key={a.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{a.userName}</Text>
                    <View
                      style={[
                        styles.pill,
                        { backgroundColor: a.checkOutTime ? '#F1F5F9' : Colors.mintBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          { color: a.checkOutTime ? '#475569' : Colors.forest },
                        ]}
                      >
                        {a.checkOutTime ? 'COMPLETED' : 'ON SHIFT'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardSub}>
                    In: {formatShortTime(a.checkInTime)} • Out: {formatShortTime(a.checkOutTime)}
                  </Text>
                </View>
              ))
            )}
          </>
        )}

        {sub === 'approvals' && (
          <>
            {requests.length === 0 ? (
              <EmptyStateCard title="No requests" subtitle="Staff leave & punch requests appear here." />
            ) : (
              requests.map((req) => (
                <View key={req.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>
                      {req.userName} • {req.requestType || 'Leave'}
                    </Text>
                    <View
                      style={[
                        styles.pill,
                        {
                          backgroundColor:
                            req.status === 'Approved'
                              ? Colors.mintBg
                              : req.status === 'Rejected'
                              ? '#FEE2E2'
                              : Colors.amberBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          {
                            color:
                              req.status === 'Approved'
                                ? Colors.forest
                                : req.status === 'Rejected'
                                ? '#B91C1C'
                                : Colors.amberText,
                          },
                        ]}
                      >
                        {req.status.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardSub}>
                    {req.startDate === req.endDate
                      ? req.startDate
                      : `${req.startDate} → ${req.endDate}`}
                    {req.requestedTimeIn || req.requestedTimeOut
                      ? ` (${req.requestedTimeIn || '--'} - ${req.requestedTimeOut || '--'})`
                      : ''}
                  </Text>
                  <Text style={styles.cardBody}>{req.reason}</Text>
                  {req.status === 'Pending' && (
                    <View style={styles.approveRow}>
                      <TouchableOpacity
                        style={[styles.approveBtn, { backgroundColor: Colors.green }]}
                        disabled={isBusy}
                        onPress={() => onReviewRequest(req.id, 'Approved')}
                      >
                        <Text style={styles.approveBtnText}>Approve</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.approveBtn, { backgroundColor: Colors.red }]}
                        disabled={isBusy}
                        onPress={() => onReviewRequest(req.id, 'Rejected')}
                      >
                        <Text style={styles.approveBtnText}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ))
            )}
          </>
        )}

        {sub === 'staff' && (
          <>
            {canManageUsers && onCreateUser && (
              <TouchableOpacity
                style={[
                  {
                    backgroundColor: Colors.green,
                    paddingVertical: 10,
                    borderRadius: 12,
                    alignItems: 'center',
                    marginBottom: 8,
                  },
                  isBusy && { opacity: 0.6 },
                ]}
                disabled={isBusy}
                onPress={onCreateUser}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                  + Add New User
                </Text>
              </TouchableOpacity>
            )}
            <TextInput
              style={styles.searchInput}
              placeholder="Search staff by name, email, or role..."
              value={search}
              onChangeText={setSearch}
            />
            {filteredUsers.map((u) => {
              const isActive = u.status.toLowerCase() === 'active';
              return (
                <View key={u.uid} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{u.displayName}</Text>
                      <Text style={styles.cardSub}>
                        {u.role.toUpperCase()} • {u.email}
                      </Text>
                      {u.phoneNumber ? (
                        <Text style={styles.cardSub}>Tel: {u.phoneNumber}</Text>
                      ) : null}
                      {(u.lastDeviceModel || u.lastPlatform || u.lastLoginAt) ? (
                        <Text style={[styles.cardSub, { color: '#0F766E', marginTop: 2, fontSize: 10 }]}>
                          📱 {[
                            u.lastPlatform,
                            u.lastDeviceModel,
                            u.lastLoginAt
                              ? new Date(u.lastLoginAt).toLocaleString([], {
                                  month: 'short',
                                  day: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : null,
                            u.lastIp,
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {canManageUsers && onEditUser && (
                        <TouchableOpacity
                          style={[styles.pill, { backgroundColor: '#EFF6FF' }]}
                          onPress={() => onEditUser(u)}
                        >
                          <Text style={[styles.pillText, { color: '#1D4ED8' }]}>EDIT</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={[
                          styles.pill,
                          { backgroundColor: isActive ? Colors.mintBg : '#FEE2E2' },
                        ]}
                        disabled={isBusy || !canManageUsers}
                        onPress={() =>
                          Alert.alert(
                            isActive ? 'Deactivate User?' : 'Activate User?',
                            `Change ${u.displayName} status to ${isActive ? 'inactive' : 'active'}?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Confirm',
                                onPress: () =>
                                  onToggleUserStatus(u.uid, isActive ? 'inactive' : 'active'),
                              },
                            ]
                          )
                        }
                      >
                        <Text
                          style={[
                            styles.pillText,
                            { color: isActive ? Colors.forest : '#B91C1C' },
                          ]}
                        >
                          {isActive ? 'ACTIVE' : 'INACTIVE'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

// ==========================================
// 3. ADMIN BUSINESS (CLIENTS, SALES CRM, REPORTS & SCHEDULES)
// ==========================================
export function AdminBusinessScreen({
  summary,
  projects,
  troubleshootingList,
  amcs,
  inspections,
  tools,
  isBusy,
  onBroadcastSchedule,
}: {
  summary: AdminMobileSummary | null;
  projects: ProjectItem[];
  troubleshootingList: TroubleshootingItem[];
  amcs: AmcItem[];
  inspections: InspectionItemData[];
  tools: ToolItem[];
  isBusy: boolean;
  onBroadcastSchedule: (date: string) => void;
}) {
  const { horizontalPadding } = useResponsive();
  const [sub, setSub] = useState<'clients' | 'crm' | 'schedules' | 'reports'>('clients');
  const [search, setSearch] = useState('');

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (summary?.clients || []).filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.companyName.toLowerCase().includes(q) ||
        c.emirates.toLowerCase().includes(q)
    );
  }, [summary, search]);

  const avgProgress = useMemo(() => {
    if (projects.length === 0) return 0;
    return Math.round(projects.reduce((s, p) => s + p.progressPercent, 0) / projects.length);
  }, [projects]);

  return (
    <View style={styles.root}>
      <View style={[styles.subBar, { paddingHorizontal: horizontalPadding }]}>
        {[
          { key: 'clients', label: 'Clients' },
          { key: 'crm', label: 'Sales CRM' },
          { key: 'schedules', label: 'Schedule' },
          { key: 'reports', label: 'Reports' },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.subBtn, sub === t.key && styles.subBtnActive]}
            onPress={() => setSub(t.key as any)}
          >
            <Text
              style={[styles.subBtnText, sub === t.key && styles.subBtnTextActive]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding }]}
      >
        {sub === 'clients' && (
          <>
            <TextInput
              style={styles.searchInput}
              placeholder="Search clients or emirates..."
              value={search}
              onChangeText={setSearch}
            />
            {filteredClients.length === 0 ? (
              <EmptyStateCard title="No clients found" subtitle="Clients directory is empty." />
            ) : (
              filteredClients.map((c) => (
                <View key={c.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{c.companyName || c.name}</Text>
                    {c.amcType ? (
                      <View style={[styles.pill, { backgroundColor: Colors.mintBg }]}>
                        <Text style={[styles.pillText, { color: Colors.forest }]}>
                          {c.amcType}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.cardSub}>
                    {c.name} {c.emirates ? `• ${c.emirates}` : ''}
                  </Text>
                  {c.mobileNumber ? <Text style={styles.cardSub}>Tel: {c.mobileNumber}</Text> : null}
                </View>
              ))
            )}
          </>
        )}

        {sub === 'crm' && (
          <>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Sales Leads</Text>
                <Text style={styles.kpiValue}>{summary?.salesCompaniesCount || 0}</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Enquiries</Text>
                <Text style={styles.kpiValue}>{summary?.enquiries?.length || 0}</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Follow-Ups</Text>
                <Text style={styles.kpiValue}>{summary?.followUps?.length || 0}</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Meetings</Text>
                <Text style={styles.kpiValue}>{summary?.meetings?.length || 0}</Text>
              </View>
            </View>

            <Text style={styles.sectionTitle}>Recent Enquiries</Text>
            {(summary?.enquiries || []).slice(0, 10).map((e) => (
              <View key={e.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{e.title}</Text>
                  <View style={[styles.pill, { backgroundColor: Colors.amberBg }]}>
                    <Text style={[styles.pillText, { color: Colors.amberText }]}>{e.status}</Text>
                  </View>
                </View>
                <Text style={styles.cardSub}>
                  {e.prospectName} {e.companyName ? `(${e.companyName})` : ''}
                </Text>
              </View>
            ))}

            <Text style={styles.sectionTitle}>Upcoming / Recent Meetings</Text>
            {(summary?.meetings || []).slice(0, 8).map((m) => (
              <View key={m.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{m.title}</Text>
                  <Text style={styles.cardSub}>{m.date}</Text>
                </View>
                <Text style={styles.cardSub}>
                  {m.clientName || 'Internal'} • {m.time} ({m.meetingType})
                </Text>
              </View>
            ))}
          </>
        )}

        {sub === 'schedules' && (
          <>
            <Text style={styles.sectionTitle}>Saved Daily Schedules</Text>
            {(summary?.recentSchedules || []).length === 0 ? (
              <EmptyStateCard title="No schedules saved" subtitle="Create schedules on the web planner." />
            ) : (
              summary!.recentSchedules.map((s) => (
                <View key={s.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View>
                      <Text style={styles.cardTitle}>{s.date}</Text>
                      <Text style={styles.cardSub}>{s.offCount} staff marked off/swap</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.smallGoldBtn}
                      disabled={isBusy}
                      onPress={() => onBroadcastSchedule(s.date)}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#0F172A" />
                      ) : (
                        <Text style={styles.smallGoldBtnText}>Push Notify</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {sub === 'reports' && (
          <>
            <Text style={styles.sectionTitle}>Executive Operational Report</Text>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Avg Project Progress</Text>
                <Text style={[styles.kpiValue, { color: Colors.forest }]}>{avgProgress}%</Text>
                <Text style={styles.kpiMeta}>{projects.length} projects</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Resolved TS</Text>
                <Text style={[styles.kpiValue, { color: Colors.green }]}>
                  {troubleshootingList.filter((t) => t.status.toLowerCase() === 'resolved').length}
                </Text>
                <Text style={styles.kpiMeta}>of {troubleshootingList.length} total</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Active AMCs</Text>
                <Text style={styles.kpiValue}>{amcs.length}</Text>
                <Text style={styles.kpiMeta}>{inspections.length} inspections</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLabel}>Tools Deployed</Text>
                <Text style={styles.kpiValue}>
                  {tools.filter((t) => t.status === 'In Use').length}/{tools.length}
                </Text>
                <Text style={styles.kpiMeta}>
                  {tools.filter((t) => t.status === 'Available').length} in store
                </Text>
              </View>
            </View>

            <Text style={styles.sectionTitle}>
              Open Client Tickets ({summary?.tickets?.length || 0})
            </Text>
            {(summary?.tickets || []).slice(0, 6).map((t) => (
              <View key={t.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{t.title}</Text>
                  <Text style={styles.cardSub}>{t.status}</Text>
                </View>
                <Text style={styles.cardSub}>
                  {t.clientName} • Priority: {t.priority}
                </Text>
              </View>
            ))}

            <Text style={styles.sectionTitle}>
              Purchase Requests ({summary?.purchaseRequests?.length || 0})
            </Text>
            {(summary?.purchaseRequests || []).slice(0, 6).map((pr) => (
              <View key={pr.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{pr.title}</Text>
                  <Text style={styles.cardSub}>{pr.status}</Text>
                </View>
                <Text style={styles.cardSub}>
                  By {pr.requestedByName} {pr.projectName ? `• ${pr.projectName}` : ''}
                </Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: 14, gap: 12, paddingBottom: 28 },
  heroBanner: {
    backgroundColor: '#0F291E',
    borderRadius: 18,
    padding: 16,
    gap: 12,
    shadowColor: '#0F291E',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  heroTag: { fontSize: 10, fontWeight: '800', color: '#FBBF24', letterSpacing: 1 },
  heroTitle: { fontSize: 19, fontWeight: '900', color: '#FFF', marginTop: 2, letterSpacing: -0.3 },
  heroSub: { fontSize: 12, color: '#A7F3D0', marginTop: 2 },
  quickActionRow: { flexDirection: 'row', gap: 8 },
  goldBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FBBF24',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  goldBtnText: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
  outlineHeroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  outlineHeroBtnText: { fontSize: 12, fontWeight: '700', color: '#FFF' },
  pulseHeader: {
    fontSize: 10.5,
    fontWeight: '800',
    color: Colors.forest,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  pulseCol: { flex: 1, minWidth: 0 },
  pulseLabel: { fontSize: 11, fontWeight: '700', color: Colors.textMuted },
  pulseVal: { fontSize: 16, fontWeight: '900', color: Colors.text, marginTop: 3 },
  pulseTrack: {
    height: 6,
    backgroundColor: '#E5E7EB',
    borderRadius: 4,
    marginVertical: 6,
    overflow: 'hidden',
  },
  pulseSub: { fontSize: 10.5, color: Colors.textMuted },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiBox: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 140,
    backgroundColor: '#FFF',
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    shadowColor: '#0F291E',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  kpiAlert: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  kpiLabel: { fontSize: 10, fontWeight: '800', color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.3 },
  kpiValue: { fontSize: 23, fontWeight: '900', color: Colors.text, marginTop: 4 },
  kpiMeta: { fontSize: 11, color: Colors.textSecondary, marginTop: 3 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.forest,
    textTransform: 'uppercase',
    marginTop: 6,
  },
  card: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 4,
    shadowColor: '#0F291E',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  okCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.mintBg,
    borderRadius: 10,
    padding: 12,
  },
  okCardText: { fontSize: 12, fontWeight: '600', color: Colors.forest, flex: 1 },
  warnCard: {
    backgroundColor: '#FFF7ED',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FED7AA',
    gap: 8,
  },
  warnTitle: { fontSize: 13, fontWeight: '800', color: '#9A3412' },
  notInRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    borderTopWidth: 1,
    borderTopColor: '#FFEDD5',
  },
  notInName: { fontSize: 12, fontWeight: '700', color: '#431407' },
  remindLink: { fontSize: 11, fontWeight: '800', color: '#C2410C' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 13, fontWeight: '800', color: Colors.text, flex: 1 },
  cardSub: { fontSize: 11, color: Colors.textSecondary },
  cardBody: { fontSize: 12, color: Colors.text, marginTop: 2 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  pillText: { fontSize: 9, fontWeight: '800' },
  approveRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  approveBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  approveBtnText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  subBar: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 4,
  },
  subBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  subBtnActive: { backgroundColor: '#0F291E', borderColor: '#0F291E' },
  subBtnText: { fontSize: 11, fontWeight: '800', color: Colors.forest },
  subBtnTextActive: { color: '#FBBF24' },
  searchInput: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  smallGoldBtn: {
    backgroundColor: '#FBBF24',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  smallGoldBtnText: { fontSize: 11, fontWeight: '800', color: '#0F172A' },
});
