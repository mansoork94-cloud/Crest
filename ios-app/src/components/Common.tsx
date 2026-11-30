import React from 'react';
import { View, Text, Image, StyleSheet, ViewStyle } from 'react-native';
import { Colors } from '../theme';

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
});
