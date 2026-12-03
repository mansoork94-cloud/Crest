import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ViewStyle,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import {
  AnnouncementItem,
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
  onPublish,
  onDelete,
}: {
  announcements: AnnouncementItem[];
  canPublish: boolean;
  isBusy?: boolean;
  onPublish?: (payload: {
    title: string;
    message: string;
    priority: 'normal' | 'important' | 'urgent';
    targetRoles: string[];
  }) => void;
  onDelete?: (id: string) => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<'normal' | 'important' | 'urgent'>('normal');
  const [selectedRoles, setSelectedRoles] = useState<string[]>(['all']);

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
                  {item.targetRoles.map((r) => (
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
                  ))}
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

      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 18 }}>
          <View style={{ backgroundColor: '#FFF', borderRadius: 18, padding: 18, gap: 10, maxHeight: '85%' }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: Colors.text }}>New Announcement</Text>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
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
                Target Roles (Notification Recipients)
              </Text>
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
            </ScrollView>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <TouchableOpacity onPress={() => setShowModal(false)} style={{ paddingHorizontal: 14, paddingVertical: 9 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#6B7280' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={isBusy || title.trim().length < 2 || message.trim().length < 3}
                onPress={() => {
                  onPublish?.({
                    title: title.trim(),
                    message: message.trim(),
                    priority,
                    targetRoles: selectedRoles,
                  });
                  setTitle('');
                  setMessage('');
                  setPriority('normal');
                  setSelectedRoles(['all']);
                  setShowModal(false);
                }}
                style={{
                  backgroundColor: Colors.forest,
                  borderRadius: 10,
                  paddingHorizontal: 16,
                  paddingVertical: 9,
                  opacity: isBusy || title.trim().length < 2 || message.trim().length < 3 ? 0.5 : 1,
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFF' }}>Publish & Notify</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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

  if (!summary || !summary.myAssets || summary.myAssets.length === 0) return null;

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
            Last 2 days of month ({summary.windowStartDate} – {summary.deadlineDate})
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

      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 18 }}>
          <View style={{ backgroundColor: '#FFF', borderRadius: 18, padding: 18, gap: 10, maxHeight: '85%' }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: Colors.text }}>
              Verify Assigned Assets ({summary.month})
            </Text>
            <Text style={{ fontSize: 11, color: Colors.textMuted }}>
              Confirm status & condition for each assigned tool/vehicle. Damaged or Missing alerts Management immediately.
            </Text>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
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
            </ScrollView>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <TouchableOpacity onPress={() => setShowModal(false)} style={{ paddingHorizontal: 14, paddingVertical: 9 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#6B7280' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={isBusy}
                onPress={() => {
                  onSubmitVerification?.(summary.month, drafts);
                  setShowModal(false);
                }}
                style={{
                  backgroundColor: Colors.forest,
                  borderRadius: 10,
                  paddingHorizontal: 16,
                  paddingVertical: 9,
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFF' }}>
                  Confirm & Verify ({drafts.length})
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
