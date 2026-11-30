import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { EmptyStateCard, KpiMiniCard } from '../components/Common';
import { AttendanceRecord } from '../types';

function formatIsoTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function AttendanceScreen({
  attendances,
  isBusy,
  onCheckIn,
  onCheckOut,
}: {
  attendances: AttendanceRecord[];
  isBusy: boolean;
  onCheckIn: (lat: number | null, lng: number | null) => void;
  onCheckOut: (recordId: string, lat: number | null, lng: number | null) => void;
}) {
  const [locating, setLocating] = useState(false);

  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const activeShift = attendances.find(
    (a) => a.date === todayStr && !a.checkOutTime
  );

  const captureCoordsAndRun = async (cb: (lat: number | null, lng: number | null) => void) => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        cb(pos.coords.latitude, pos.coords.longitude);
      } else {
        Alert.alert(
          'Location Optional',
          'Proceeding without GPS coordinates because location permission was denied.'
        );
        cb(null, null);
      }
    } catch {
      cb(null, null);
    } finally {
      setLocating(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.kpiRow}>
        <KpiMiniCard label="Total Logs" value={String(attendances.length)} style={{ flex: 1 }} />
        <KpiMiniCard
          label="Status"
          value={activeShift ? 'On Shift' : 'Off Shift'}
          style={{ flex: 1 }}
        />
      </View>

      <View style={styles.actionCard}>
        <View style={styles.actionHeader}>
          <Ionicons
            name={activeShift ? 'checkmark-circle' : 'time-outline'}
            size={28}
            color={activeShift ? Colors.green : Colors.forest}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.actionTitle}>
              {activeShift ? 'Currently Checked In' : 'Ready for Duty'}
            </Text>
            <Text style={styles.actionSub}>
              {activeShift
                ? `Checked in at ${formatIsoTime(activeShift.checkInTime)}`
                : `Date: ${todayStr}`}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.mainBtn,
            { backgroundColor: activeShift ? Colors.red : Colors.green },
            (isBusy || locating) && { opacity: 0.7 },
          ]}
          disabled={isBusy || locating}
          onPress={() =>
            captureCoordsAndRun((lat, lng) => {
              if (activeShift) onCheckOut(activeShift.id, lat, lng);
              else onCheckIn(lat, lng);
            })
          }
        >
          {isBusy || locating ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <>
              <Ionicons
                name={activeShift ? 'log-out-outline' : 'log-in-outline'}
                size={18}
                color="#FFF"
              />
              <Text style={styles.mainBtnText}>
                {activeShift ? 'Check Out Now (GPS)' : 'Check In Now (GPS)'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>Recent Attendance</Text>
      {attendances.length === 0 ? (
        <EmptyStateCard
          title="No attendance records"
          subtitle="Your check-in and check-out logs will appear here."
        />
      ) : (
        attendances.slice(0, 20).map((rec) => (
          <View key={rec.id} style={styles.historyCard}>
            <View style={styles.historyTop}>
              <Text style={styles.historyDate}>{rec.date}</Text>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: rec.checkOutTime ? Colors.mintBg : Colors.amberBg },
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    { color: rec.checkOutTime ? Colors.forest : Colors.amberText },
                  ]}
                >
                  {rec.checkOutTime ? 'COMPLETED' : 'ACTIVE'}
                </Text>
              </View>
            </View>
            <Text style={styles.historyTime}>
              In: {formatIsoTime(rec.checkInTime)}   •   Out: {formatIsoTime(rec.checkOutTime)}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 28 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  actionCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 14,
  },
  actionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionTitle: { fontSize: 16, fontWeight: '800', color: Colors.text },
  actionSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  mainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  mainBtnText: { color: '#FFF', fontWeight: '800', fontSize: 14 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.forest,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  historyCard: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 4,
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyDate: { fontSize: 14, fontWeight: '700', color: Colors.text },
  historyTime: { fontSize: 12, color: Colors.textSecondary },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  badgeText: { fontSize: 9, fontWeight: '800' },
});
