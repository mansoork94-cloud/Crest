import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  View,
  Text,
  Image,
  StyleSheet,
  ViewStyle,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { useResponsive } from '../utils/responsive';
import {
  AnnouncementItem,
  StaffUser,
  AssignedAssetVerificationItem,
  MonthlyAssetVerificationSummary,
  SpecialDayInfo,
} from '../types';

function resolveImageUri(raw: string | null | undefined, serverBaseUrl: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const base = serverBaseUrl.replace(/\/+$/, '');
  const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${base}${path}`;
}

export function UserAvatar({
  photoUrl,
  displayName,
  serverBaseUrl,
  size = 44,
}: {
  photoUrl?: string | null;
  displayName: string;
  serverBaseUrl: string;
  size?: number;
}) {
  const uri = resolveImageUri(photoUrl, serverBaseUrl);
  const initial = (displayName || 'U').trim().charAt(0).toUpperCase();

  return (
    <View
      style={[
        styles.avatarWrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: size - 3, height: size - 3, borderRadius: (size - 3) / 2 }}
          resizeMode="cover"
        />
      ) : (
        <Text style={[styles.avatarInitial, { fontSize: size * 0.4 }]}>{initial}</Text>
      )}
    </View>
  );
}

export function CompanyLogo({
  logoUrl,
  serverBaseUrl,
  size = 36,
}: {
  logoUrl?: string | null;
  serverBaseUrl: string;
  size?: number;
}) {
  const uri = resolveImageUri(logoUrl, serverBaseUrl);
  return (
    <View
      style={[
        styles.logoWrap,
        { width: size, height: size, borderRadius: Math.round(size * 0.25) },
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: size - 4, height: size - 4, borderRadius: Math.round(size * 0.2) }}
          resizeMode="contain"
        />
      ) : (
        <Text style={[styles.logoText, { fontSize: size * 0.42 }]}>C</Text>
      )}
    </View>
  );
}

export function KpiMiniCard({
  label,
  value,
  style,
}: {
  label: string;
  value: string;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.kpiCard, style]}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>{value}</Text>
    </View>
  );
}

export function EmptyStateCard({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySub}>{subtitle}</Text>
    </View>
  );
}

export function StatusPill({ status }: { status: string }) {
  const lower = status.toLowerCase();
  const isDone = lower === 'done' || lower === 'completed' || lower === 'resolved';
  const isActive = lower === 'in progress' || lower === 'planned' || lower === 'scheduled';

  const bg = isDone ? '#EAF7EE' : isActive ? Colors.amberBg : '#F3F4F6';
  const color = isDone ? '#15803D' : isActive ? Colors.amberText : '#4B5563';

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.pillText, { color }]}>{status.toUpperCase()}</Text>
    </View>
  );
}

export function ProgressBar({ percent, height = 7 }: { percent: number; height?: number }) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <View style={[styles.progressTrack, { height, borderRadius: height / 2 }]}>
      <View
        style={[
          styles.progressFill,
          { width: `${clamped}%`, height, borderRadius: height / 2 },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  avatarWrap: {
    backgroundColor: Colors.mintBg,
    borderWidth: 1.5,
    borderColor: Colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInitial: {
    fontWeight: '800',
    color: Colors.forest,
  },
  logoWrap: {
    backgroundColor: Colors.mintBg,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoText: {
    fontWeight: '900',
    color: Colors.forest,
  },
  kpiCard: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    alignItems: 'center',
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.forest,
    marginTop: 2,
  },
  emptyCard: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  emptySub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 4,
    textAlign: 'center',
  },
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  pillText: {
    fontSize: 9,
    fontWeight: '800',
  },
  progressTrack: {
    flex: 1,
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: Colors.green,
  },
  specialDayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  specialDayEmojiWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  specialDayEmoji: {
    fontSize: 22,
  },
  specialDayBadge: {
    alignSelf: 'flex-start',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginBottom: 2,
  },
  specialDayBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#FFF',
  },
  specialDayTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  specialDayMsg: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    marginTop: 2,
  },
});

export function SpecialDayBanner({ specialDay }: { specialDay: SpecialDayInfo }) {
  const isHoliday = Boolean(specialDay.isPublicHoliday);
  const bg = isHoliday ? '#FFFBEB' : '#EEF2FF';
  const border = isHoliday ? '#FCD34D' : '#A5B4FC';
  const emojiBg = isHoliday ? '#FDE68A' : '#C7D2FE';
  const badgeBg = isHoliday ? '#D97706' : '#4F46E5';
  const titleColor = isHoliday ? '#78350F' : '#1E1B4B';
  const msgColor = isHoliday ? '#92400E' : '#3730A3';

  return (
    <View style={[styles.specialDayCard, { backgroundColor: bg, borderColor: border }]}>
      <View style={[styles.specialDayEmojiWrap, { backgroundColor: emojiBg }]}>
        <Text style={styles.specialDayEmoji}>{specialDay.emoji || '🎉'}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={[styles.specialDayBadge, { backgroundColor: badgeBg }]}>
          <Text style={styles.specialDayBadgeText}>
            {(specialDay.badge || 'SPECIAL DAY').toUpperCase()}
          </Text>
        </View>
        <Text style={[styles.specialDayTitle, { color: titleColor }]}>
          {specialDay.title}
        </Text>
        {!!specialDay.message && (
          <Text style={[styles.specialDayMsg, { color: msgColor }]}>
            {specialDay.message}
          </Text>
        )}
      </View>
    </View>
  );
}

const IOS_ANNOUNCEMENT_ROLES = [
  { value: 'all', label: 'All Staff' },
  { value: 'project staff', label: 'Project Staff' },
  { value: 'sales', label: 'Sales' },
  { value: 'office-staff', label: 'Office Staff' },
  { value: 'supervisor', label: 'Supervisor' },
  { value: 'storekeeper', label: 'Storekeeper' },
  { value: 'manager', label: 'Manager' },
  { value: 'admin', label: 'Admin' },
  { value: 'client', label: 'Client' },
];

function iosRoleLabel(role: string): string {
  const found = IOS_ANNOUNCEMENT_ROLES.find((r) => r.value === role.toLowerCase());
  return found ? found.label : role;
}

export function AnnouncementsCard({
  announcements,
  canPublish,
  isBusy,
  staffList = [],
  onPublish,
  onDelete,
}: {
  announcements: AnnouncementItem[];
  canPublish: boolean;
  isBusy?: boolean;
  staffList?: StaffUser[];
  onPublish?: (payload: {
    title: string;
    message: string;
    priority: 'normal' | 'important' | 'urgent';
    targetRoles: string[];
    targetUserIds?: string[];
  }) => void;
  onDelete?: (id: string) => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<'normal' | 'important' | 'urgent'>('normal');
  const [targetMode, setTargetMode] = useState<'roles' | 'staff'>('roles');
  const [selectedRoles, setSelectedRoles] = useState<string[]>(['all']);
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [staffSearch, setStaffSearch] = useState('');

  if (announcements.length === 0 && !canPublish) return null;

  const toggleRole = (val: string) => {
    if (val === 'all') {
      setSelectedRoles(['all']);
      return;
    }
    setSelectedRoles((prev) => {
      const withoutAll = prev.filter((r) => r !== 'all');
      const next = withoutAll.includes(val)
        ? withoutAll.filter((r) => r !== val)
        : [...withoutAll, val];
      return next.length === 0 ? ['all'] : next;
    });
  };

  return (
    <View
      style={{
        backgroundColor: '#FFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#FDE68A',
        overflow: 'hidden',
        shadowColor: '#92400E',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#FFFBEB',
          paddingHorizontal: 14,
          paddingVertical: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Ionicons name="megaphone" size={16} color="#B45309" />
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400E', letterSpacing: 0.7 }}>
            ANNOUNCEMENTS
          </Text>
          {announcements.length > 0 && (
            <View
              style={{
                backgroundColor: '#D97706',
                borderRadius: 10,
                paddingHorizontal: 7,
                paddingVertical: 1,
              }}
            >
              <Text style={{ fontSize: 10, fontWeight: '800', color: '#FFF' }}>
                {announcements.length}
              </Text>
            </View>
          )}
        </View>
        {canPublish && (
          <TouchableOpacity
            disabled={isBusy}
            onPress={() => setShowModal(true)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
              backgroundColor: Colors.forest,
              borderRadius: 10,
              paddingHorizontal: 10,
              paddingVertical: 5,
            }}
          >
            <Ionicons name="add" size={14} color="#FFF" />
            <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFF' }}>Announce</Text>
          </TouchableOpacity>
        )}
      </View>

      {announcements.length === 0 ? (
        <Text style={{ fontSize: 12, color: Colors.textMuted, padding: 14 }}>
          No announcements yet. Tap Announce to broadcast a role-targeted update.
        </Text>
      ) : (
        announcements.slice(0, 3).map((item, idx) => {
          const isUrgent = item.priority === 'urgent';
          const isImportant = item.priority === 'important';
          return (
            <View
              key={item.id}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderTopWidth: idx > 0 ? 1 : 0,
                borderTopColor: '#F3F4F6',
                gap: 4,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                  <View
                    style={{
                      backgroundColor: isUrgent ? '#FEE2E2' : isImportant ? '#FEF3C7' : '#ECFDF5',
                      borderRadius: 6,
                      paddingHorizontal: 6,
                      paddingVertical: 2,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 9,
                        fontWeight: '800',
                        color: isUrgent ? '#B91C1C' : isImportant ? '#B45309' : Colors.forest,
                      }}
                    >
                      {isUrgent ? 'URGENT' : isImportant ? 'IMPORTANT' : 'NOTICE'}
                    </Text>
                  </View>
                  {(item.targetUserNames && item.targetUserNames.length > 0) ? (
                    item.targetUserNames.map((uName) => (
                      <View
                        key={uName}
                        style={{
                          backgroundColor: '#ECFDF5',
                          borderRadius: 6,
                          paddingHorizontal: 6,
                          paddingVertical: 2,
                        }}
                      >
                        <Text style={{ fontSize: 9, fontWeight: '700', color: Colors.forest }}>
                          {uName}
                        </Text>
                      </View>
                    ))
                  ) : (
                    item.targetRoles.map((r) => (
                      <View
                        key={r}
                        style={{
                          backgroundColor: '#F1F5F9',
                          borderRadius: 6,
                          paddingHorizontal: 6,
                          paddingVertical: 2,
                        }}
                      >
                        <Text style={{ fontSize: 9, fontWeight: '600', color: '#475569' }}>
                          {iosRoleLabel(r)}
                        </Text>
                      </View>
                    ))
                  )}
                </ScrollView>
                {canPublish && onDelete && (
                  <TouchableOpacity disabled={isBusy} onPress={() => onDelete(item.id)}>
                    <Ionicons name="trash-outline" size={15} color="#9CA3AF" />
                  </TouchableOpacity>
                )}
              </View>
              <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text }}>{item.title}</Text>
              <Text style={{ fontSize: 12, lineHeight: 16, color: '#4B5563' }}>{item.message}</Text>
              <Text style={{ fontSize: 10, fontWeight: '500', color: Colors.textMuted }}>
                By {item.createdByName} ({iosRoleLabel(item.createdByRole)}) • Notified {item.notifiedCount}
              </Text>
            </View>
          );
        })
      )}

      <CrestModalShell
        visible={showModal}
        onClose={() => setShowModal(false)}
        title="New Announcement"
        subtitle="Broadcast notice and push notification"
        icon="megaphone-outline"
        footer={
          <CrestModalFooter
            cancelLabel="Cancel"
            onCancel={() => setShowModal(false)}
            confirmLabel="Publish & Notify"
            confirmDisabled={
              isBusy ||
              title.trim().length < 2 ||
              message.trim().length < 3 ||
              (targetMode === 'staff' && selectedStaffIds.length === 0)
            }
            onConfirm={() => {
              onPublish?.({
                title: title.trim(),
                message: message.trim(),
                priority,
                targetRoles: targetMode === 'staff' ? ['direct'] : selectedRoles,
                targetUserIds: targetMode === 'staff' ? selectedStaffIds : [],
              });
              setTitle('');
              setMessage('');
              setPriority('normal');
              setTargetMode('roles');
              setSelectedRoles(['all']);
              setSelectedStaffIds([]);
              setStaffSearch('');
              setShowModal(false);
            }}
          />
        }
      >
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Announcement Title"
                style={{
                  borderWidth: 1,
                  borderColor: '#D1D5DB',
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  fontSize: 14,
                }}
              />
              <TextInput
                value={message}
                onChangeText={setMessage}
                placeholder="Write announcement details..."
                multiline
                numberOfLines={4}
                style={{
                  borderWidth: 1,
                  borderColor: '#D1D5DB',
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  fontSize: 13,
                  minHeight: 84,
                  textAlignVertical: 'top',
                }}
              />
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#4B5563' }}>Priority</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {(['normal', 'important', 'urgent'] as const).map((p) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => setPriority(p)}
                    style={{
                      flex: 1,
                      paddingVertical: 7,
                      borderRadius: 10,
                      alignItems: 'center',
                      borderWidth: 1,
                      borderColor: priority === p ? Colors.forest : '#D1D5DB',
                      backgroundColor: priority === p ? Colors.forest : '#FFF',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: priority === p ? '#FFF' : '#374151',
                        textTransform: 'capitalize',
                      }}
                    >
                      {p}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#4B5563' }}>
                Target Audience (Notification Recipients)
              </Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity
                  onPress={() => setTargetMode('roles')}
                  style={{
                    flex: 1,
                    paddingVertical: 7,
                    borderRadius: 10,
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: targetMode === 'roles' ? Colors.forest : '#D1D5DB',
                    backgroundColor: targetMode === 'roles' ? Colors.forest : '#FFF',
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: targetMode === 'roles' ? '#FFF' : '#374151' }}>
                    By Role
                  </Text>
                </TouchableOpacity>
                {staffList.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setTargetMode('staff')}
                    style={{
                      flex: 1,
                      paddingVertical: 7,
                      borderRadius: 10,
                      alignItems: 'center',
                      borderWidth: 1,
                      borderColor: targetMode === 'staff' ? Colors.forest : '#D1D5DB',
                      backgroundColor: targetMode === 'staff' ? Colors.forest : '#FFF',
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: targetMode === 'staff' ? '#FFF' : '#374151' }}>
                      {selectedStaffIds.length > 0
                        ? `Specific Staff (${selectedStaffIds.length})`
                        : 'Single / Specific Staff'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
              {targetMode === 'roles' ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {IOS_ANNOUNCEMENT_ROLES.map((opt) => {
                    const active = selectedRoles.includes(opt.value);
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        onPress={() => toggleRole(opt.value)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 16,
                          borderWidth: 1,
                          borderColor: active ? Colors.forest : '#D1D5DB',
                          backgroundColor: active ? Colors.forest : '#FFF',
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#FFF' : '#374151' }}>
                          {active ? '✓ ' : ''}
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  <TextInput
                    value={staffSearch}
                    onChangeText={setStaffSearch}
                    placeholder="Search staff by name or role..."
                    style={{
                      borderWidth: 1,
                      borderColor: '#A7F3D0',
                      borderRadius: 10,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      fontSize: 12,
                      backgroundColor: '#F8FBF9',
                    }}
                  />
                  <View
                    style={{
                      maxHeight: 170,
                      borderWidth: 1,
                      borderColor: '#A7F3D0',
                      borderRadius: 10,
                      overflow: 'hidden',
                    }}
                  >
                    <ScrollView nestedScrollEnabled>
                      {staffList
                        .filter((s) => {
                          const q = staffSearch.trim().toLowerCase();
                          return (
                            !q ||
                            (s.displayName || '').toLowerCase().includes(q) ||
                            (s.role || '').toLowerCase().includes(q)
                          );
                        })
                        .map((s) => {
                          const active = selectedStaffIds.includes(s.uid);
                          return (
                            <TouchableOpacity
                              key={s.uid}
                              onPress={() =>
                                setSelectedStaffIds((prev) =>
                                  prev.includes(s.uid)
                                    ? prev.filter((id) => id !== s.uid)
                                    : [...prev, s.uid]
                                )
                              }
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                paddingHorizontal: 10,
                                paddingVertical: 8,
                                backgroundColor: active ? '#ECFDF5' : '#FFFFFF',
                                borderBottomWidth: 1,
                                borderBottomColor: '#F3F4F6',
                              }}
                            >
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={{
                                    fontSize: 12,
                                    fontWeight: active ? '800' : '600',
                                    color: active ? Colors.forest : '#111827',
                                  }}
                                >
                                  {s.displayName}
                                </Text>
                                <Text style={{ fontSize: 10, color: '#6B7280' }}>
                                  {iosRoleLabel(s.role)}
                                </Text>
                              </View>
                              <Text
                                style={{
                                  fontSize: 11,
                                  fontWeight: '800',
                                  color: active ? Colors.forest : '#9CA3AF',
                                }}
                              >
                                {active ? '✓ Selected' : 'Select'}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                    </ScrollView>
                  </View>
                </View>
              )}
      </CrestModalShell>
    </View>
  );
}


export function AssetVerificationCard({
  summary,
  isBusy,
  onSubmitVerification,
}: {
  summary?: MonthlyAssetVerificationSummary | null;
  isBusy?: boolean;
  onSubmitVerification?: (month: string, items: AssignedAssetVerificationItem[]) => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [drafts, setDrafts] = useState<AssignedAssetVerificationItem[]>([]);

  if (!summary || !summary.myAssets || summary.myAssets.length === 0 || !summary.isVerificationWindow || summary.pendingCount === 0) return null;

  const isDueNow = summary.isVerificationWindow && summary.pendingCount > 0;
  const allVerified = summary.pendingCount === 0;
  const bg = isDueNow ? '#FFFBEB' : allVerified ? '#ECFDF5' : '#FFF';
  const border = isDueNow ? '#F59E0B' : allVerified ? '#6EE7B7' : '#E2E8F0';
  const accent = isDueNow ? '#B45309' : allVerified ? Colors.forest : '#1E293B';

  const openModal = () => {
    setDrafts(summary.myAssets.map((a) => ({ ...a })));
    setShowModal(true);
  };

  return (
    <View
      style={{
        backgroundColor: bg,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: border,
        paddingHorizontal: 14,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
        <Ionicons
          name={allVerified ? 'checkmark-circle' : 'shield-checkmark'}
          size={22}
          color={accent}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 10, fontWeight: '800', color: accent, letterSpacing: 0.6 }}>
            {isDueNow
              ? `ASSET VERIFICATION DUE (${summary.month})`
              : `MONTHLY ASSET VERIFICATION (${summary.month})`}
          </Text>
          <Text style={{ fontSize: 13, fontWeight: '700', color: Colors.text }}>
            {allVerified
              ? `All ${summary.totalAssigned} assigned asset(s) verified`
              : `${summary.pendingCount} of ${summary.totalAssigned} asset(s) pending`}
          </Text>
          <Text style={{ fontSize: 11, color: Colors.textMuted }}>
            Due before month end ({summary.windowStartDate} – {summary.deadlineDate})
          </Text>
        </View>
      </View>

      <TouchableOpacity
        disabled={isBusy}
        onPress={openModal}
        style={{
          backgroundColor: isDueNow ? '#D97706' : Colors.forest,
          borderRadius: 10,
          paddingHorizontal: 11,
          paddingVertical: 7,
        }}
      >
        <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFF' }}>
          {allVerified ? 'Review' : 'Verify'}
        </Text>
      </TouchableOpacity>

      <CrestModalShell
        visible={showModal}
        onClose={() => setShowModal(false)}
        title={`Verify Assigned Assets`}
        subtitle={`Monthly check (${summary.month})`}
        icon="shield-checkmark-outline"
        footer={
          <CrestModalFooter
            cancelLabel="Cancel"
            onCancel={() => setShowModal(false)}
            confirmLabel={`Confirm & Verify (${drafts.length})`}
            confirmDisabled={Boolean(isBusy)}
            onConfirm={() => {
              onSubmitVerification?.(summary.month, drafts);
              setShowModal(false);
            }}
          />
        }
      >
            <Text style={{ fontSize: 11, color: Colors.textMuted }}>
              Confirm status & condition for each assigned tool/vehicle. Damaged or Missing alerts Management immediately.
            </Text>
              {drafts.map((item, idx) => (
                <View
                  key={`${item.assetType}-${item.assetId}`}
                  style={{
                    backgroundColor: '#F8FAFC',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#E2E8F0',
                    padding: 10,
                    gap: 6,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A' }}>{item.assetName}</Text>
                  {(item.subtitle || item.serialOrPlate) && (
                    <Text style={{ fontSize: 11, color: '#64748B' }}>
                      {[item.subtitle, item.serialOrPlate ? `SN/Plate: ${item.serialOrPlate}` : '']
                        .filter(Boolean)
                        .join(' • ')}
                    </Text>
                  )}
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {(['Verified', 'Damaged', 'Missing'] as const).map((st) => (
                      <TouchableOpacity
                        key={st}
                        onPress={() =>
                          setDrafts((prev) =>
                            prev.map((d, i) =>
                              i === idx
                                ? {
                                    ...d,
                                    verificationStatus: st,
                                    verifiedCondition: st === 'Damaged' ? 'Damaged' : d.verifiedCondition,
                                  }
                                : d
                            )
                          )
                        }
                        style={{
                          flex: 1,
                          paddingVertical: 6,
                          borderRadius: 8,
                          alignItems: 'center',
                          borderWidth: 1,
                          borderColor: item.verificationStatus === st ? Colors.forest : '#CBD5E1',
                          backgroundColor: item.verificationStatus === st ? Colors.forest : '#FFF',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: item.verificationStatus === st ? '#FFF' : '#334155',
                          }}
                        >
                          {st}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                    {['Good', 'Fair', 'Needs Repair', 'Damaged'].map((cond) => (
                      <TouchableOpacity
                        key={cond}
                        onPress={() =>
                          setDrafts((prev) =>
                            prev.map((d, i) => (i === idx ? { ...d, verifiedCondition: cond } : d))
                          )
                        }
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: item.verifiedCondition === cond ? '#0284C7' : '#CBD5E1',
                          backgroundColor: item.verifiedCondition === cond ? '#E0F2FE' : '#FFF',
                        }}
                      >
                        <Text style={{ fontSize: 10, fontWeight: '600', color: '#0F172A' }}>{cond}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    value={item.note}
                    onChangeText={(txt) =>
                      setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, note: txt } : d)))
                    }
                    placeholder="Optional note..."
                    style={{
                      borderWidth: 1,
                      borderColor: '#CBD5E1',
                      borderRadius: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      fontSize: 12,
                      backgroundColor: '#FFF',
                    }}
                  />
                </View>
              ))}
      </CrestModalShell>
    </View>
  );
}

// ============================================================
// REUSABLE SELECTION-ONLY DATE / TIME / DATETIME PICKERS (iOS)
// ============================================================

const PICKER_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const PICKER_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PICKER_WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MINUTE_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function getCurrentHm(): string {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function getCurrentLocalDateTimeIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function parseYmdParts(raw?: string | null): { y: number; m: number; d: number } | null {
  if (!raw) return null;
  const match = raw.trim().slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

function parseHmParts(raw?: string | null): { hour24: number; minute: number } | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hour24 = Math.min(23, Math.max(0, Number(match[1])));
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  return { hour24, minute };
}

export function formatYmdPretty(raw?: string | null): string {
  const p = parseYmdParts(raw);
  if (!p) return raw?.trim() || '';
  return `${pad2(p.d)} ${PICKER_MONTHS_SHORT[p.m - 1]} ${p.y}`;
}

export function formatHmPretty(raw?: string | null): string {
  const p = parseHmParts(raw);
  if (!p) return raw?.trim() || '';
  const isPm = p.hour24 >= 12;
  const h12 = p.hour24 % 12 === 0 ? 12 : p.hour24 % 12;
  return `${pad2(h12)}:${pad2(p.minute)} ${isPm ? 'PM' : 'AM'}`;
}

export function formatDateTimePretty(raw?: string | null): string {
  if (!raw || !raw.trim()) return '';
  const trimmed = raw.trim();
  const [datePart, timePart] = trimmed.split('T');
  const dp = parseYmdParts(datePart);
  const tp = parseHmParts(timePart);
  if (!dp) return trimmed;
  const dateFmt = `${pad2(dp.d)}/${pad2(dp.m)}/${dp.y}`;
  return tp ? `${dateFmt} ${formatHmPretty(timePart)}` : dateFmt;
}

function CalendarPanel({
  selectedYmd,
  onSelectYmd,
  onClear,
}: {
  selectedYmd: string;
  onSelectYmd: (ymd: string) => void;
  onClear?: () => void;
}) {
  const parsed = parseYmdParts(selectedYmd);
  const now = new Date();
  const [viewYear, setViewYear] = useState(parsed?.y ?? now.getFullYear());
  const [viewMonth, setViewMonth] = useState((parsed?.m ?? now.getMonth() + 1) - 1); // 0..11
  const [showYears, setShowYears] = useState(false);

  const todayYmd = getTodayYmd();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowYmd = `${tomorrow.getFullYear()}-${pad2(tomorrow.getMonth() + 1)}-${pad2(tomorrow.getDate())}`;

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: Array<number | null> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const yearList: number[] = [];
  for (let y = now.getFullYear() + 5; y >= 1945; y--) yearList.push(y);

  return (
    <View style={{ gap: 10 }}>
      {/* Quick Presets */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <TouchableOpacity
          onPress={() => onSelectYmd(todayYmd)}
          style={{
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: 14,
            backgroundColor: selectedYmd === todayYmd ? Colors.forest : '#EDF6F0',
            borderWidth: 1,
            borderColor: selectedYmd === todayYmd ? Colors.forest : '#CBE4D4',
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: selectedYmd === todayYmd ? '#FFF' : Colors.forest }}>
            Today
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onSelectYmd(tomorrowYmd)}
          style={{
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: 14,
            backgroundColor: selectedYmd === tomorrowYmd ? Colors.forest : '#F1F5F9',
            borderWidth: 1,
            borderColor: selectedYmd === tomorrowYmd ? Colors.forest : '#CBD5E1',
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: selectedYmd === tomorrowYmd ? '#FFF' : '#334155' }}>
            Tomorrow
          </Text>
        </TouchableOpacity>
        {onClear && (
          <TouchableOpacity
            onPress={onClear}
            style={{
              marginLeft: 'auto',
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 14,
              backgroundColor: '#FFF1F2',
              borderWidth: 1,
              borderColor: '#FECDD3',
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: '#BE123C' }}>Clear</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Month / Year Bar */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#F8FAF9',
          borderRadius: 10,
          borderWidth: 1,
          borderColor: '#E2E8F0',
          paddingHorizontal: 8,
          paddingVertical: 6,
        }}
      >
        <TouchableOpacity onPress={() => shiftMonth(-1)} style={{ padding: 6 }}>
          <Ionicons name="chevron-back" size={18} color={Colors.forest} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setShowYears((v) => !v)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4 }}
        >
          <Text style={{ fontSize: 14, fontWeight: '800', color: Colors.text }}>
            {PICKER_MONTHS[viewMonth]} {viewYear}
          </Text>
          <Ionicons name={showYears ? 'chevron-up' : 'chevron-down'} size={14} color={Colors.forest} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => shiftMonth(1)} style={{ padding: 6 }}>
          <Ionicons name="chevron-forward" size={18} color={Colors.forest} />
        </TouchableOpacity>
      </View>

      {showYears ? (
        <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {yearList.map((yr) => {
            const active = yr === viewYear;
            return (
              <TouchableOpacity
                key={yr}
                onPress={() => {
                  setViewYear(yr);
                  setShowYears(false);
                }}
                style={{
                  width: '23%',
                  paddingVertical: 8,
                  borderRadius: 8,
                  alignItems: 'center',
                  backgroundColor: active ? Colors.forest : '#F8FAFC',
                  borderWidth: 1,
                  borderColor: active ? Colors.forest : '#E2E8F0',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFF' : Colors.text }}>{yr}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : (
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row' }}>
            {PICKER_WEEKDAYS.map((wd) => (
              <Text
                key={wd}
                style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: '#64748B', paddingVertical: 4 }}
              >
                {wd}
              </Text>
            ))}
          </View>
          {Array.from({ length: cells.length / 7 }).map((_, rIdx) => (
            <View key={rIdx} style={{ flexDirection: 'row', gap: 2 }}>
              {cells.slice(rIdx * 7, rIdx * 7 + 7).map((day, cIdx) => {
                if (!day) return <View key={cIdx} style={{ flex: 1, height: 36 }} />;
                const ymd = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
                const isSelected = ymd === selectedYmd;
                const isToday = ymd === todayYmd;
                return (
                  <TouchableOpacity
                    key={ymd}
                    onPress={() => onSelectYmd(ymd)}
                    style={{
                      flex: 1,
                      height: 36,
                      borderRadius: 9,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isSelected ? Colors.forest : isToday ? '#EDF6F0' : 'transparent',
                      borderWidth: isToday && !isSelected ? 1 : 0,
                      borderColor: Colors.green,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: isSelected || isToday ? '800' : '500',
                        color: isSelected ? '#FFF' : isToday ? Colors.forest : Colors.text,
                      }}
                    >
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function ClockPanel({
  selectedHm,
  onConfirmHm,
  onClear,
}: {
  selectedHm: string;
  onConfirmHm: (hm: string) => void;
  onClear?: () => void;
}) {
  const init = parseHmParts(selectedHm) ?? (() => {
    const d = new Date();
    return { hour24: d.getHours(), minute: d.getMinutes() };
  })();
  const [isPm, setIsPm] = useState(init.hour24 >= 12);
  const [hour12, setHour12] = useState(init.hour24 % 12 === 0 ? 12 : init.hour24 % 12);
  const [minute, setMinute] = useState(init.minute);

  const toHm24 = (h12: number, min: number, pm: boolean) => {
    const h24 = pm ? (h12 === 12 ? 12 : h12 + 12) : h12 === 12 ? 0 : h12;
    return `${pad2(h24)}:${pad2(min)}`;
  };

  const currentDraftHm = toHm24(hour12, minute, isPm);

  return (
    <View style={{ gap: 12 }}>
      {/* Live Readout + AM/PM + Now */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#EDF6F0',
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 10,
          borderWidth: 1,
          borderColor: '#CBE4D4',
        }}
      >
        <Text style={{ fontSize: 20, fontWeight: '900', color: Colors.forest }}>
          {pad2(hour12)}:{pad2(minute)} {isPm ? 'PM' : 'AM'}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {(['AM', 'PM'] as const).map((period) => {
            const active = period === 'PM' ? isPm : !isPm;
            return (
              <TouchableOpacity
                key={period}
                onPress={() => setIsPm(period === 'PM')}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 8,
                  backgroundColor: active ? Colors.forest : '#FFF',
                  borderWidth: 1,
                  borderColor: active ? Colors.forest : '#CBD5E1',
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: active ? '#FFF' : Colors.text }}>
                  {period}
                </Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            onPress={() => {
              const d = new Date();
              setIsPm(d.getHours() >= 12);
              setHour12(d.getHours() % 12 === 0 ? 12 : d.getHours() % 12);
              setMinute(d.getMinutes());
            }}
            style={{
              paddingHorizontal: 9,
              paddingVertical: 6,
              borderRadius: 8,
              backgroundColor: '#FFF',
              borderWidth: 1,
              borderColor: Colors.green,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: Colors.forest }}>Now</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Hour Grid (1-12) */}
      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.6 }}>HOUR</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => {
            const active = h === hour12;
            return (
              <TouchableOpacity
                key={h}
                onPress={() => setHour12(h)}
                style={{
                  width: '14.8%',
                  paddingVertical: 8,
                  borderRadius: 8,
                  alignItems: 'center',
                  backgroundColor: active ? Colors.forest : '#F8FAFC',
                  borderWidth: 1,
                  borderColor: active ? Colors.forest : '#E2E8F0',
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: active ? '#FFF' : Colors.text }}>{h}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Minute Grid + Fine Step */}
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B', letterSpacing: 0.6 }}>MINUTE</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              onPress={() => setMinute((m) => (m + 59) % 60)}
              style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: '#F1F5F9' }}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: Colors.text }}>-1m</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMinute((m) => (m + 1) % 60)}
              style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: '#F1F5F9' }}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: Colors.text }}>+1m</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {MINUTE_STEPS.map((m) => {
            const active = m === minute;
            return (
              <TouchableOpacity
                key={m}
                onPress={() => setMinute(m)}
                style={{
                  width: '14.8%',
                  paddingVertical: 8,
                  borderRadius: 8,
                  alignItems: 'center',
                  backgroundColor: active ? Colors.forest : '#F8FAFC',
                  borderWidth: 1,
                  borderColor: active ? Colors.forest : '#E2E8F0',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFF' : Colors.text }}>
                  :{pad2(m)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
        {onClear && (
          <TouchableOpacity
            onPress={onClear}
            style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, backgroundColor: '#FFF1F2' }}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#BE123C' }}>Clear</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => onConfirmHm(currentDraftHm)}
          style={{
            flex: 1,
            backgroundColor: Colors.forest,
            borderRadius: 10,
            paddingVertical: 10,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFF' }}>
            Select {formatHmPretty(currentDraftHm)}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function LaunchSplashOverlay({
  companyName,
  logoUrl,
  serverBaseUrl,
}: {
  companyName: string;
  logoUrl?: string | null;
  serverBaseUrl: string;
}) {
  const logoScale = useRef(new Animated.Value(0.55)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const textTranslateY = useRef(new Animated.Value(20)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const ringScale = useRef(new Animated.Value(0.92)).current;
  const ringOpacity = useRef(new Animated.Value(0.45)).current;
  const barWidth = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 6,
        tension: 70,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(180),
        Animated.parallel([
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 480,
            useNativeDriver: true,
          }),
          Animated.timing(textTranslateY, {
            toValue: 0,
            duration: 500,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.timing(barWidth, {
        toValue: 1,
        duration: 1650,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();

    const pulseLoop = Animated.loop(
      Animated.parallel([
        Animated.timing(ringScale, {
          toValue: 1.4,
          duration: 1400,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(ringOpacity, {
          toValue: 0,
          duration: 1400,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    // Optional gentle chime if expo-av is installed in the Expo runtime
    try {
      const av = require('expo-av');
      if (av?.Audio?.Sound) {
        const sampleRate = 22050;
        const durationSec = 1.1;
        const numSamples = Math.floor(sampleRate * durationSec);
        const buffer = new ArrayBuffer(44 + numSamples * 2);
        const view = new DataView(buffer);
        const writeStr = (off: number, s: string) => {
          for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
        };
        writeStr(0, 'RIFF');
        view.setUint32(4, 36 + numSamples * 2, true);
        writeStr(8, 'WAVE');
        writeStr(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeStr(36, 'data');
        view.setUint32(40, numSamples * 2, true);
        const notes: [number, number][] = [
          [0.0, 523.25],
          [0.14, 659.25],
          [0.28, 783.99],
          [0.42, 1174.66],
        ];
        for (let i = 0; i < numSamples; i++) {
          const t = i / sampleRate;
          let s = 0;
          for (const [st, f] of notes) {
            const dt = t - st;
            if (dt >= 0) {
              const att = Math.min(1, dt / 0.025);
              const dec = Math.exp(-dt * 3.6);
              s += att * dec * (Math.sin(2 * Math.PI * f * dt) + 0.2 * Math.sin(4 * Math.PI * f * dt));
            }
          }
          const val = Math.max(-32767, Math.min(32767, Math.round(s * 0.18 * 32767)));
          view.setInt16(44 + i * 2, val, true);
        }
        const bytes = new Uint8Array(buffer);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const uri = `data:audio/wav;base64,${typeof btoa === 'function' ? btoa(bin) : ''}`;
        if (uri.length > 50) {
          av.Audio.Sound.createAsync({ uri }, { shouldPlay: true, volume: 0.45 })
            .then(({ sound }: any) => {
              setTimeout(() => sound?.unloadAsync?.().catch(() => {}), 1500);
            })
            .catch(() => {});
        }
      }
    } catch {
      // expo-av optional
    }

    return () => pulseLoop.stop();
  }, [barWidth, logoOpacity, logoScale, ringOpacity, ringScale, textOpacity, textTranslateY]);

  const progressInterpolate = barWidth.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#173824',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
      }}
    >
      <View style={{ alignItems: 'center', gap: 18 }}>
        <View style={{ width: 140, height: 140, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View
            style={{
              position: 'absolute',
              width: 120,
              height: 120,
              borderRadius: 60,
              borderWidth: 2,
              borderColor: '#6EE7B7',
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            }}
          />
          <Animated.View
            style={{
              width: 98,
              height: 98,
              borderRadius: 24,
              backgroundColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: logoOpacity,
              transform: [{ scale: logoScale }],
            }}
          >
            <CompanyLogo logoUrl={logoUrl} serverBaseUrl={serverBaseUrl} size={76} />
          </Animated.View>
        </View>

        <Animated.View
          style={{
            alignItems: 'center',
            gap: 5,
            opacity: textOpacity,
            transform: [{ translateY: textTranslateY }],
          }}
        >
          <Text style={{ fontSize: 20, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.5 }}>
            {companyName || 'CREST Field'}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: '600', color: '#A7F3D0' }}>
            Field Operations &amp; Live Dispatch
          </Text>
        </Animated.View>

        <View
          style={{
            width: 150,
            height: 4,
            borderRadius: 2,
            backgroundColor: 'rgba(255,255,255,0.18)',
            overflow: 'hidden',
          }}
        >
          <Animated.View
            style={{
              width: progressInterpolate,
              height: 4,
              borderRadius: 2,
              backgroundColor: '#6EE7B7',
            }}
          />
        </View>
      </View>
    </View>
  );
}

export function DatePickerField({
  label,
  value,
  onChange,
  placeholder = 'Select date',
  allowClear = false,
  disabled = false,
  darkHeaderMode = false,
  style,
}: {
  label?: string;
  value: string;
  onChange: (ymd: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  disabled?: boolean;
  darkHeaderMode?: boolean;
  style?: ViewStyle;
}) {
  const [open, setOpen] = useState(false);
  const pretty = formatYmdPretty(value);
  const hasValue = Boolean(value && value.trim());

  return (
    <View style={[{ gap: 4 }, style]}>
      {label ? (
        <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.forest }}>{label}</Text>
      ) : null}
      <TouchableOpacity
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: darkHeaderMode
            ? 'rgba(255,255,255,0.28)'
            : hasValue
              ? 'rgba(82,171,118,0.55)'
              : '#D1D5DB',
          backgroundColor: darkHeaderMode
            ? 'rgba(255,255,255,0.14)'
            : disabled
              ? '#F3F4F6'
              : hasValue
                ? '#F4FBF7'
                : '#FFFFFF',
          paddingHorizontal: 11,
          paddingVertical: darkHeaderMode ? 7 : 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
          <Ionicons
            name="calendar-outline"
            size={16}
            color={darkHeaderMode ? '#6EE7B7' : disabled ? '#9CA3AF' : Colors.forest}
          />
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: hasValue ? '700' : '500',
              color: darkHeaderMode
                ? '#FFFFFF'
                : disabled
                  ? '#9CA3AF'
                  : hasValue
                    ? Colors.text
                    : Colors.textMuted,
              flex: 1,
            }}
          >
            {pretty || placeholder}
          </Text>
        </View>
        {!disabled && allowClear && hasValue ? (
          <TouchableOpacity onPress={() => onChange('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={16} color="#9CA3AF" />
          </TouchableOpacity>
        ) : !disabled ? (
          <Ionicons
            name="chevron-down"
            size={15}
            color={darkHeaderMode ? 'rgba(255,255,255,0.8)' : '#6B7280'}
          />
        ) : null}
      </TouchableOpacity>

      <CrestModalShell
        visible={open}
        onClose={() => setOpen(false)}
        title={label || 'Select Date'}
        subtitle="Tap a date to select"
        icon="calendar-outline"
        scrollable={false}
      >
            <CalendarPanel
              selectedYmd={value}
              onSelectYmd={(ymd) => {
                onChange(ymd);
                setOpen(false);
              }}
              onClear={
                allowClear
                  ? () => {
                      onChange('');
                      setOpen(false);
                    }
                  : undefined
              }
            />
      </CrestModalShell>
    </View>
  );
}

export function TimePickerField({
  label,
  value,
  onChange,
  placeholder = 'Select time',
  allowClear = false,
  disabled = false,
  style,
}: {
  label?: string;
  value: string;
  onChange: (hm: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const [open, setOpen] = useState(false);
  const pretty = formatHmPretty(value);
  const hasValue = Boolean(value && value.trim());

  return (
    <View style={[{ gap: 4 }, style]}>
      {label ? (
        <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.forest }}>{label}</Text>
      ) : null}
      <TouchableOpacity
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: hasValue ? 'rgba(82,171,118,0.55)' : '#D1D5DB',
          backgroundColor: disabled ? '#F3F4F6' : hasValue ? '#F4FBF7' : '#FFFFFF',
          paddingHorizontal: 11,
          paddingVertical: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
          <Ionicons name="time-outline" size={16} color={disabled ? '#9CA3AF' : Colors.forest} />
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: hasValue ? '700' : '500',
              color: disabled ? '#9CA3AF' : hasValue ? Colors.text : Colors.textMuted,
              flex: 1,
            }}
          >
            {pretty || placeholder}
          </Text>
        </View>
        {!disabled && allowClear && hasValue ? (
          <TouchableOpacity onPress={() => onChange('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={16} color="#9CA3AF" />
          </TouchableOpacity>
        ) : !disabled ? (
          <Ionicons name="chevron-down" size={15} color="#6B7280" />
        ) : null}
      </TouchableOpacity>

      <CrestModalShell
        visible={open}
        onClose={() => setOpen(false)}
        title={label || 'Select Time'}
        subtitle="Choose hour and minute"
        icon="time-outline"
        scrollable={false}
      >
            <ClockPanel
              selectedHm={value}
              onConfirmHm={(hm) => {
                onChange(hm);
                setOpen(false);
              }}
              onClear={
                allowClear
                  ? () => {
                      onChange('');
                      setOpen(false);
                    }
                  : undefined
              }
            />
      </CrestModalShell>
    </View>
  );
}

export function DateTimePickerField({
  label,
  value,
  onChange,
  placeholder = 'Select date & time',
  allowClear = true,
  disabled = false,
  showNowButton = true,
  style,
}: {
  label?: string;
  value: string;
  onChange: (isoLocal: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  disabled?: boolean;
  showNowButton?: boolean;
  style?: ViewStyle;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'date' | 'time'>('date');
  const initialDate = parseYmdParts(value?.split('T')[0]) ? value.split('T')[0] : getTodayYmd();
  const initialHm = parseHmParts(value?.split('T')[1]) ? value.split('T')[1].slice(0, 5) : getCurrentHm();
  const [draftDate, setDraftDate] = useState(initialDate);
  const [draftHm, setDraftHm] = useState(initialHm);

  const openModal = () => {
    const dp = parseYmdParts(value?.split('T')[0]);
    const tp = parseHmParts(value?.split('T')[1]);
    setDraftDate(dp ? value.split('T')[0] : getTodayYmd());
    setDraftHm(tp ? value.split('T')[1].slice(0, 5) : getCurrentHm());
    setStep('date');
    setOpen(true);
  };

  const pretty = formatDateTimePretty(value);
  const hasValue = Boolean(value && value.trim());

  return (
    <View style={[{ gap: 4 }, style]}>
      {(label || (showNowButton && !disabled)) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {label ? (
            <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.forest }}>{label}</Text>
          ) : (
            <View />
          )}
          {showNowButton && !disabled && (
            <TouchableOpacity onPress={() => onChange(getCurrentLocalDateTimeIso())}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.green }}>Set Now</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <TouchableOpacity
        disabled={disabled}
        onPress={openModal}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: hasValue ? 'rgba(82,171,118,0.55)' : '#D1D5DB',
          backgroundColor: disabled ? '#F3F4F6' : hasValue ? '#F4FBF7' : '#FFFFFF',
          paddingHorizontal: 11,
          paddingVertical: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
          <Ionicons name="calendar-outline" size={16} color={disabled ? '#9CA3AF' : Colors.forest} />
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: hasValue ? '700' : '500',
              color: disabled ? '#9CA3AF' : hasValue ? Colors.text : Colors.textMuted,
              flex: 1,
            }}
          >
            {pretty || placeholder}
          </Text>
        </View>
        {!disabled && allowClear && hasValue ? (
          <TouchableOpacity onPress={() => onChange('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={16} color="#9CA3AF" />
          </TouchableOpacity>
        ) : !disabled ? (
          <Ionicons name="chevron-down" size={15} color="#6B7280" />
        ) : null}
      </TouchableOpacity>

      <CrestModalShell
        visible={open}
        onClose={() => setOpen(false)}
        title={label || 'Select Date & Time'}
        subtitle="Pick date then time"
        icon="calendar-outline"
        scrollable={false}
      >

            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TouchableOpacity
                onPress={() => setStep('date')}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: step === 'date' ? Colors.forest : '#F1F5F9',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: step === 'date' ? '#FFF' : Colors.text }}>
                  1. {formatYmdPretty(draftDate)}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setStep('time')}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: step === 'time' ? Colors.forest : '#F1F5F9',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: step === 'time' ? '#FFF' : Colors.text }}>
                  2. {formatHmPretty(draftHm)}
                </Text>
              </TouchableOpacity>
            </View>

            {step === 'date' ? (
              <CalendarPanel
                selectedYmd={draftDate}
                onSelectYmd={(ymd) => {
                  setDraftDate(ymd);
                  setStep('time');
                }}
                onClear={
                  allowClear
                    ? () => {
                        onChange('');
                        setOpen(false);
                      }
                    : undefined
                }
              />
            ) : (
              <ClockPanel
                selectedHm={draftHm}
                onConfirmHm={(hm) => {
                  onChange(`${draftDate}T${hm}`);
                  setOpen(false);
                }}
                onClear={
                  allowClear
                    ? () => {
                        onChange('');
                        setOpen(false);
                      }
                    : undefined
                }
              />
            )}
      </CrestModalShell>
    </View>
  );
}

export function CrestModalShell({
  visible,
  onClose,
  title,
  subtitle,
  icon = 'layers-outline',
  maxHeight = '88%',
  scrollable = true,
  footer,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  maxHeight?: number | `${number}%`;
  scrollable?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height, modalMaxWidth, modalMaxHeight } = useResponsive();
  const safeAvailableHeight = Math.max(320, height - insets.top - insets.bottom - 24);
  const resolvedMaxHeight =
    maxHeight === '88%'
      ? Math.min(modalMaxHeight, safeAvailableHeight)
      : typeof maxHeight === 'number'
        ? Math.min(maxHeight, safeAvailableHeight)
        : maxHeight;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.52)',
            justifyContent: 'center',
            paddingLeft: Math.max(insets.left, 14),
            paddingRight: Math.max(insets.right, 14),
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          }}
        >
          <View
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: 22,
              overflow: 'hidden',
              width: '100%',
              maxWidth: modalMaxWidth,
              alignSelf: 'center',
              maxHeight: resolvedMaxHeight,
              shadowColor: '#000',
              shadowOpacity: 0.22,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 8 },
              elevation: 10,
            }}
          >
          {/* CREST Forest Emerald Hero Header */}
          <View
            style={{
              backgroundColor: '#1E462E',
              paddingHorizontal: 16,
              paddingVertical: 14,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              borderBottomWidth: 1,
              borderBottomColor: '#2E5B3E',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 11,
                  backgroundColor: 'rgba(255,255,255,0.16)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={icon} size={19} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 16 }} numberOfLines={1}>
                  {title}
                </Text>
                {subtitle ? (
                  <Text style={{ color: '#D1FAE5', fontSize: 11, marginTop: 1 }} numberOfLines={1}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: 'rgba(255,255,255,0.14)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="close" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {scrollable ? (
            <ScrollView
              contentContainerStyle={{ padding: 16, gap: 12 }}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : (
            <View style={{ padding: 16, gap: 12 }}>{children}</View>
          )}

          {footer ? (
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: '#E5E7EB',
                backgroundColor: '#FAFAFA',
                paddingHorizontal: 16,
                paddingVertical: 12,
              }}
            >
              {footer}
            </View>
          ) : null}
        </View>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function CrestModalFooter({
  cancelLabel = 'Cancel',
  onCancel,
  confirmLabel,
  onConfirm,
  confirmDisabled = false,
  confirmColor = Colors.forest,
}: {
  cancelLabel?: string;
  onCancel: () => void;
  confirmLabel: string;
  onConfirm: () => void;
  confirmDisabled?: boolean;
  confirmColor?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <TouchableOpacity
        onPress={onCancel}
        style={{
          flex: 1,
          height: 44,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: '#D1D5DB',
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: '700', color: '#374151' }}>{cancelLabel}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        disabled={confirmDisabled}
        onPress={onConfirm}
        style={{
          flex: 1.35,
          height: 44,
          borderRadius: 12,
          backgroundColor: confirmColor,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: confirmDisabled ? 0.5 : 1,
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>{confirmLabel}</Text>
      </TouchableOpacity>
    </View>
  );
}
