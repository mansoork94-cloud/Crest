import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { useResponsive } from '../utils/responsive';
import { DatePickerField, EmptyStateCard, KpiMiniCard, TimePickerField } from '../components/Common';
import { AttendanceRecord, AttendanceRequestItem, UserSession } from '../types';
import { crestApi } from '../api/crestApi';

const REQUEST_TYPES = [
  'Leave',
  'Missed Check-In',
  'Missed Check-Out',
  'Time Correction',
  'Off-Day Swap',
  'Overtime',
  'Half Day',
];

const LEAVE_TYPE_OPTIONS = [
  { value: 'Leave', label: 'Regular Leave / Off-Day' },
  { value: 'Day in Lieu', label: 'Day in Lieu (Comp-Off)' },
  { value: 'Advance Leave', label: 'Advance Leave' },
  { value: 'Annual Leave', label: 'Annual Leave' },
  { value: 'Sick Leave', label: 'Sick Leave' },
  { value: 'Emergency Leave', label: 'Emergency Leave' },
];

function formatIsoTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function AttendanceScreen({
  attendances,
  currentUser,
  isBusy,
  onCheckIn,
  onCheckOut,
}: {
  attendances: AttendanceRecord[];
  currentUser?: UserSession | null;
  isBusy: boolean;
  onCheckIn: (lat: number | null, lng: number | null) => void;
  onCheckOut: (recordId: string, lat: number | null, lng: number | null) => void;
}) {
  const { horizontalPadding, cardGap } = useResponsive();
  const [subTab, setSubTab] = useState<'checkin' | 'requests'>('checkin');
  const [locating, setLocating] = useState(false);

  // Requests state
  const [requests, setRequests] = useState<AttendanceRequestItem[]>([]);
  const [canApprove, setCanApprove] = useState(false);
  const [loadingReqs, setLoadingReqs] = useState(false);

  // Submit Request Modal
  const [showModal, setShowModal] = useState(false);
  const [reqType, setReqType] = useState('Leave');
  const [leaveSubType, setLeaveSubType] = useState('');
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [timeIn, setTimeIn] = useState('09:00');
  const [timeOut, setTimeOut] = useState('18:00');
  const [swapWithDate, setSwapWithDate] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoadingReqs(true);
    try {
      const res = await crestApi.getAttendanceRequests();
      setRequests(res.data);
      setCanApprove(res.canApprove);
    } finally {
      setLoadingReqs(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const activeShift = attendances.find((a) => a.date === todayStr && !a.checkOutTime);
  const pendingCount = requests.filter((r) => r.status === 'Pending').length;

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

  const handleSubmitRequest = async () => {
    if (reqType === 'Leave' && !leaveSubType) {
      Alert.alert('Leave Type Required', 'Please select a Leave Type before submitting.');
      return;
    }
    if (!startDate.trim() || reason.trim().length < 3) {
      Alert.alert('Missing Details', 'Please select a date and enter a valid reason.');
      return;
    }
    setSubmitting(true);
    try {
      const needsIn = ['Missed Check-In', 'Time Correction', 'Overtime'].includes(reqType);
      const needsOut = ['Missed Check-Out', 'Time Correction', 'Overtime'].includes(reqType);
      const effectiveType = reqType === 'Leave' ? leaveSubType : reqType;
      const res = await crestApi.submitAttendanceRequest({
        requestType: effectiveType,
        startDate: startDate.trim(),
        endDate: reqType === 'Leave' ? endDate.trim() || startDate.trim() : startDate.trim(),
        requestedTimeIn: needsIn ? timeIn.trim() : null,
        requestedTimeOut: needsOut ? timeOut.trim() : null,
        swapWithDate: reqType === 'Off-Day Swap' ? swapWithDate.trim() || null : null,
        reason: reason.trim(),
      });
      setShowModal(false);
      setReason('');
      setLeaveSubType('');
      await loadRequests();
      Alert.alert(
        'Request Sent',
        `Your ${effectiveType} request was submitted and pushed to ${res.notifiedAdmins} admin/manager(s).`
      );
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (id: string, status: 'Approved' | 'Rejected') => {
    setReviewingId(id);
    try {
      await crestApi.reviewAttendanceRequest(id, status);
      await loadRequests();
      Alert.alert(`Request ${status}`, 'Staff member has been notified via push notification.');
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not update request.');
    } finally {
      setReviewingId(null);
    }
  };

  const statusBadgeStyle = (status: string) => {
    if (status === 'Approved') return { bg: Colors.mintBg, fg: Colors.forest };
    if (status === 'Rejected') return { bg: '#FEE2E2', fg: '#B91C1C' };
    return { bg: Colors.amberBg, fg: Colors.amberText };
  };

  const dayCount = (() => {
    if (reqType !== 'Leave') return 1;
    const s = new Date(`${startDate}T00:00:00`);
    const e = new Date(`${(endDate || startDate)}T00:00:00`);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
    return Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1);
  })();
  const leaveTypeValid = reqType !== 'Leave' || Boolean(leaveSubType);
  const canSubmitReq = !submitting && Boolean(startDate) && reason.trim().length >= 3 && leaveTypeValid;

  const REQUEST_TYPE_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
    Leave: 'sunny-outline',
    'Missed Check-In': 'log-in-outline',
    'Missed Check-Out': 'log-out-outline',
    'Time Correction': 'time-outline',
    'Off-Day Swap': 'swap-horizontal-outline',
    Overtime: 'timer-outline',
    'Half Day': 'hourglass-outline',
  };

  return (
    <View style={styles.root}>
      {/* Sub-tab Switcher */}
      <View style={[styles.subTabBar, { paddingHorizontal: horizontalPadding }]}>
        <TouchableOpacity
          style={[styles.subTabBtn, subTab === 'checkin' && styles.subTabBtnActive]}
          onPress={() => setSubTab('checkin')}
        >
          <Ionicons
            name="finger-print-outline"
            size={15}
            color={subTab === 'checkin' ? '#FFF' : Colors.forest}
          />
          <Text style={[styles.subTabText, subTab === 'checkin' && styles.subTabTextActive]}>
            Check-In
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subTabBtn, subTab === 'requests' && styles.subTabBtnActive]}
          onPress={() => {
            setSubTab('requests');
            loadRequests();
          }}
        >
          <Ionicons
            name="mail-unread-outline"
            size={15}
            color={subTab === 'requests' ? '#FFF' : Colors.forest}
          />
          <Text style={[styles.subTabText, subTab === 'requests' && styles.subTabTextActive]}>
            Requests {pendingCount > 0 ? `(${pendingCount})` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {subTab === 'checkin' ? (
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding, gap: cardGap }]}
        >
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

            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => {
                setReqType('Leave');
                setStartDate(todayStr);
                setEndDate(todayStr);
                setShowModal(true);
              }}
            >
              <Ionicons name="paper-plane-outline" size={16} color={Colors.forest} />
              <Text style={styles.secondaryBtnText}>Submit Leave / Punch Request to Admin</Text>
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
                  In: {formatIsoTime(rec.checkInTime)} • Out: {formatIsoTime(rec.checkOutTime)}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <TouchableOpacity
            style={[styles.mainBtn, { backgroundColor: Colors.forest }]}
            onPress={() => {
              setReqType('Leave');
              setStartDate(todayStr);
              setEndDate(todayStr);
              setShowModal(true);
            }}
          >
            <Ionicons name="add-circle-outline" size={18} color="#FFF" />
            <Text style={styles.mainBtnText}>New Request to Admin</Text>
          </TouchableOpacity>

          {loadingReqs ? (
            <ActivityIndicator color={Colors.forest} style={{ marginTop: 24 }} />
          ) : requests.length === 0 ? (
            <EmptyStateCard
              title="No requests yet"
              subtitle="Submit leave, missed punch, time correction, or overtime requests here."
            />
          ) : (
            requests.map((req) => {
              const st = statusBadgeStyle(req.status);
              const showApproveRow =
                canApprove && req.status === 'Pending' && req.userId !== currentUser?.uid;
              return (
                <View key={req.id} style={styles.historyCard}>
                  <View style={styles.historyTop}>
                    <Text style={styles.historyDate}>
                      {canApprove ? `${req.userName} • ` : ''}
                      {req.requestType || 'Leave'}
                    </Text>
                    <View style={[styles.badge, { backgroundColor: st.bg }]}>
                      <Text style={[styles.badgeText, { color: st.fg }]}>
                        {req.status.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.historyTime}>
                    Date:{' '}
                    {req.startDate === req.endDate
                      ? req.startDate
                      : `${req.startDate} → ${req.endDate}`}
                    {req.requestedTimeIn || req.requestedTimeOut
                      ? `  (${req.requestedTimeIn || '--'} - ${req.requestedTimeOut || '--'})`
                      : ''}
                  </Text>
                  <Text style={styles.reqReason}>{req.reason}</Text>
                  {req.adminNote ? (
                    <Text style={styles.adminNote}>Admin Note: {req.adminNote}</Text>
                  ) : null}

                  {showApproveRow && (
                    <View style={styles.approveRow}>
                      <TouchableOpacity
                        style={[styles.approveBtn, { backgroundColor: Colors.green }]}
                        disabled={reviewingId === req.id}
                        onPress={() => handleReview(req.id, 'Approved')}
                      >
                        <Text style={styles.approveBtnText}>Approve</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.approveBtn, { backgroundColor: Colors.red }]}
                        disabled={reviewingId === req.id}
                        onPress={() => handleReview(req.id, 'Rejected')}
                      >
                        <Text style={styles.approveBtnText}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* New Request Modal */}
      <Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {/* CREST Forest-Emerald Modal Header */}
            <View style={styles.modalHeroHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={styles.modalHeroIcon}>
                  <Ionicons name="paper-plane" size={18} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalHeroTitle}>Submit Request to Admin</Text>
                  <Text style={styles.modalHeroSub}>Leave, punch correction, swap or overtime</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowModal(false)}>
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 500 }} contentContainerStyle={{ padding: 16, gap: 14 }}>
              <View style={{ gap: 6 }}>
                <Text style={styles.sectionMiniLabel}>REQUEST TYPE</Text>
                <View style={styles.chipWrap}>
                  {REQUEST_TYPES.map((t) => {
                    const active = reqType === t;
                    return (
                      <TouchableOpacity
                        key={t}
                        style={[styles.typePill, active && styles.typePillActive]}
                        onPress={() => setReqType(t)}
                      >
                        <Ionicons
                          name={REQUEST_TYPE_ICONS[t] || 'document-text-outline'}
                          size={14}
                          color={active ? '#FFFFFF' : Colors.forest}
                        />
                        <Text style={[styles.typePillText, active && styles.typePillTextActive]}>
                          {t}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {reqType === 'Leave' && (
                <View style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[styles.sectionMiniLabel, !leaveSubType && { color: '#B45309' }]}>
                      LEAVE TYPE *
                    </Text>
                    {!leaveSubType && (
                      <Text style={{ fontSize: 10, fontWeight: '700', color: '#D97706' }}>
                        Select one option
                      </Text>
                    )}
                  </View>
                  <View style={styles.leaveGrid}>
                    {LEAVE_TYPE_OPTIONS.map((opt) => {
                      const active = leaveSubType === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          style={[styles.leaveCard, active && styles.leaveCardActive]}
                          onPress={() => setLeaveSubType(opt.value)}
                        >
                          <View style={[styles.leaveRadio, active && styles.leaveRadioActive]}>
                            {active && <Ionicons name="checkmark" size={11} color="#FFFFFF" />}
                          </View>
                          <Text
                            numberOfLines={2}
                            style={[styles.leaveCardText, active && styles.leaveCardTextActive]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {reqType === 'Leave' ? (
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <DatePickerField
                      label="Start Date"
                      value={startDate}
                      onChange={(picked) => {
                        setStartDate(picked);
                        if (!endDate || endDate < picked) setEndDate(picked);
                      }}
                      style={{ flex: 1 }}
                    />
                    <DatePickerField
                      label="End Date"
                      value={endDate}
                      onChange={(picked) => setEndDate(picked < startDate ? startDate : picked)}
                      style={{ flex: 1 }}
                    />
                  </View>
                  <View style={styles.durationBanner}>
                    <Ionicons name="calendar-number-outline" size={14} color={Colors.forest} />
                    <Text style={styles.durationBannerText}>
                      Duration: {dayCount} {dayCount === 1 ? 'Day' : 'Days'}
                    </Text>
                  </View>
                </View>
              ) : reqType === 'Off-Day Swap' ? (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <DatePickerField
                    label="Work Date"
                    value={startDate}
                    onChange={setStartDate}
                    style={{ flex: 1 }}
                  />
                  <DatePickerField
                    label="Swap With Off-Day"
                    value={swapWithDate}
                    onChange={setSwapWithDate}
                    placeholder="Select date"
                    allowClear
                    style={{ flex: 1 }}
                  />
                </View>
              ) : (
                <DatePickerField
                  label="Date"
                  value={startDate}
                  onChange={setStartDate}
                />
              )}

              {(['Missed Check-In', 'Time Correction', 'Overtime'].includes(reqType) ||
                ['Missed Check-Out', 'Time Correction', 'Overtime'].includes(reqType)) && (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {['Missed Check-In', 'Time Correction', 'Overtime'].includes(reqType) && (
                    <TimePickerField
                      label="Check-In / Start Time"
                      value={timeIn}
                      onChange={setTimeIn}
                      style={{ flex: 1 }}
                    />
                  )}
                  {['Missed Check-Out', 'Time Correction', 'Overtime'].includes(reqType) && (
                    <TimePickerField
                      label="Check-Out / End Time"
                      value={timeOut}
                      onChange={setTimeOut}
                      style={{ flex: 1 }}
                    />
                  )}
                </View>
              )}

              <View style={{ gap: 5 }}>
                <Text style={styles.sectionMiniLabel}>REASON / DETAILS *</Text>
                <TextInput
                  style={[styles.input, { height: 78, textAlignVertical: 'top' }]}
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  placeholder="Write a short reason (min 3 characters)..."
                  placeholderTextColor={Colors.textMuted}
                />
              </View>
            </ScrollView>

            <View style={styles.modalFooterBar}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowModal(false)}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.mainBtn,
                  {
                    flex: 1.5,
                    backgroundColor: Colors.forest,
                    opacity: canSubmitReq ? 1 : 0.45,
                  },
                ]}
                disabled={!canSubmitReq}
                onPress={handleSubmitRequest}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <Ionicons name="send" size={14} color="#FFFFFF" />
                    <Text style={styles.mainBtnText}>Send Request</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  subTabBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  subTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  subTabBtnActive: {
    backgroundColor: Colors.forest,
    borderColor: Colors.forest,
  },
  subTabText: { fontSize: 12, fontWeight: '800', color: Colors.forest },
  subTabTextActive: { color: '#FFF' },
  content: { padding: 16, gap: 12, paddingBottom: 28 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  actionCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 12,
  },
  actionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionTitle: { fontSize: 16, fontWeight: '800', color: Colors.text },
  actionSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  mainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  mainBtnText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.mintBg,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  secondaryBtnText: { color: Colors.forest, fontWeight: '700', fontSize: 12 },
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
    gap: 5,
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  historyDate: { fontSize: 13, fontWeight: '700', color: Colors.text, flex: 1 },
  historyTime: { fontSize: 12, color: Colors.textSecondary },
  reqReason: { fontSize: 12, color: Colors.text, marginTop: 2 },
  adminNote: {
    fontSize: 11,
    color: Colors.forest,
    backgroundColor: Colors.mintBg,
    padding: 6,
    borderRadius: 6,
    marginTop: 2,
  },
  approveRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  approveBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  approveBtnText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  badgeText: { fontSize: 9, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    overflow: 'hidden',
    maxHeight: '90%',
  },
  modalHeroHeader: {
    backgroundColor: Colors.forest,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalHeroIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeroTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  modalHeroSub: { fontSize: 11, color: '#D1FAE5', marginTop: 1 },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionMiniLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.forest,
    letterSpacing: 0.6,
  },
  typePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    backgroundColor: '#F8FAF9',
  },
  typePillActive: {
    backgroundColor: Colors.forest,
    borderColor: Colors.forest,
  },
  typePillText: { fontSize: 11, fontWeight: '700', color: Colors.text },
  typePillTextActive: { color: '#FFFFFF' },
  leaveGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  leaveCard: {
    width: '48.6%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    backgroundColor: '#FFFFFF',
  },
  leaveCardActive: {
    backgroundColor: Colors.mintBg,
    borderColor: Colors.green,
    borderWidth: 1.5,
  },
  leaveRadio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveRadioActive: {
    backgroundColor: Colors.forest,
  },
  leaveCardText: { flex: 1, fontSize: 11, fontWeight: '600', color: '#374151' },
  leaveCardTextActive: { fontWeight: '800', color: Colors.forest },
  durationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: Colors.mintBg,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  durationBannerText: { fontSize: 11, fontWeight: '700', color: Colors.forest },
  modalFooterBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.mintBorder,
    backgroundColor: '#FAFCFB',
  },
  modalCancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  modalCancelBtnText: { fontSize: 13, fontWeight: '700', color: '#4B5563' },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: Colors.text,
    backgroundColor: '#FAFAFA',
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    backgroundColor: '#FFF',
  },
  chipActive: { backgroundColor: Colors.forest, borderColor: Colors.forest },
  chipText: { fontSize: 11, fontWeight: '700', color: Colors.forest },
  chipTextActive: { color: '#FFF' },
});
