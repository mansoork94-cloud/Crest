import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { DatePickerField, TimePickerField } from '../components/Common';
import {
  AmcItem,
  GeneralTaskItem,
  InspectionItemData,
  ProjectItem,
  ScheduleDraft,
  SiteVisitItem,
  StaffUser,
  TroubleshootingItem,
} from '../types';

interface SchedulableRow {
  categoryKey: string;
  id: string;
  title: string;
  subtitle: string;
}

function addDaysYmd(ymd: string, delta: number): string {
  const parts = ymd.split('-').map(Number);
  const d =
    parts.length === 3 && parts[0] && parts[1] && parts[2]
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  d.setDate(d.getDate() + delta);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function ScheduleBuilderModal({
  visible,
  initialDate,
  isBusy,
  staffUsers,
  projects,
  troubleshootingList,
  generalTasks,
  siteVisits,
  inspections,
  amcs,
  onLoadDraft,
  onSaveDraft,
  onClose,
}: {
  visible: boolean;
  initialDate: string;
  isBusy: boolean;
  staffUsers: StaffUser[];
  projects: ProjectItem[];
  troubleshootingList: TroubleshootingItem[];
  generalTasks: GeneralTaskItem[];
  siteVisits: SiteVisitItem[];
  inspections: InspectionItemData[];
  amcs: AmcItem[];
  onLoadDraft: (date: string) => Promise<ScheduleDraft>;
  onSaveDraft: (draft: ScheduleDraft, notifyStaff: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const tomorrowStr = addDaysYmd(todayStr, 1);

  const [selectedDate, setSelectedDate] = useState(initialDate || todayStr);
  const [loading, setLoading] = useState(false);

  const [offDayUids, setOffDayUids] = useState<string[]>([]);
  const [dayInLieuUids, setDayInLieuUids] = useState<string[]>([]);
  const [restDaySwapUids, setRestDaySwapUids] = useState<string[]>([]);
  const [approvedLeaveUids, setApprovedLeaveUids] = useState<string[]>([]);
  const [offDayNote, setOffDayNote] = useState('');
  const [assignments, setAssignments] = useState<Record<string, Record<string, string[]>>>({});
  const [times, setTimes] = useState<Record<string, Record<string, string>>>({});
  const [notes, setNotes] = useState<Record<string, Record<string, string>>>({});
  const [isExisting, setIsExisting] = useState(false);

  // All sections collapsed by default
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [includeAllRoles, setIncludeAllRoles] = useState(false);
  const [editingRow, setEditingRow] = useState<SchedulableRow | null>(null);
  const [rowUids, setRowUids] = useState<string[]>([]);
  const [rowTime, setRowTime] = useState('');
  const [rowNote, setRowNote] = useState('');

  useEffect(() => {
    if (!visible) return;
    setSelectedDate(initialDate || todayStr);
  }, [visible, initialDate]);

  useEffect(() => {
    if (!visible || !selectedDate) return;
    let active = true;
    setExpanded({});
    setLoading(true);
    onLoadDraft(selectedDate)
      .then((draft) => {
        if (!active) return;
        setOffDayUids(draft.offDayUids || []);
        setDayInLieuUids(draft.dayInLieuUids || []);
        setRestDaySwapUids(draft.restDaySwapUids || []);
        setApprovedLeaveUids(draft.approvedLeaveUids || []);
        setOffDayNote(draft.offDayNote || '');
        setAssignments(draft.assignments || {});
        setTimes(draft.times || {});
        setNotes(draft.notes || {});
        setIsExisting(draft.isExisting);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, selectedDate]);

  const eligibleStaff = useMemo(() => {
    const allStaffRoles = new Set([
      'project staff',
      'admin',
      'administrator',
      'manager',
      'supervisor',
      'office-staff',
      'office staff',
      'sales',
    ]);
    return staffUsers.filter((u) => {
      const r = (u.role || '').trim().toLowerCase();
      return includeAllRoles ? allStaffRoles.has(r) : r === 'project staff';
    });
  }, [staffUsers, includeAllRoles]);

  const staffNameByUid = useMemo(() => {
    const map: Record<string, string> = {};
    staffUsers.forEach((u) => {
      map[u.uid] = u.displayName || u.email;
    });
    return map;
  }, [staffUsers]);

  const blockedSet = useMemo(
    () => new Set([...offDayUids, ...dayInLieuUids, ...restDaySwapUids, ...approvedLeaveUids]),
    [offDayUids, dayInLieuUids, restDaySwapUids, approvedLeaveUids]
  );

  const availableStaff = useMemo(
    () => eligibleStaff.filter((u) => !blockedSet.has(u.uid)),
    [eligibleStaff, blockedSet]
  );

  const assignedUidSet = useMemo(() => {
    const s = new Set<string>();
    Object.values(assignments).forEach((catMap) => {
      Object.values(catMap || {}).forEach((uids) => {
        (uids || []).forEach((uid) => {
          if (!blockedSet.has(uid)) s.add(uid);
        });
      });
    });
    return s;
  }, [assignments, blockedSet]);

  const projectRows = useMemo<SchedulableRow[]>(
    () =>
      projects.map((p) => ({
        categoryKey: 'projects',
        id: p.id,
        title: p.name,
        subtitle:
          [p.clientName, p.leadName ? `Lead: ${p.leadName}` : '']
            .filter(Boolean)
            .join(' • ') || 'Project',
      })),
    [projects]
  );

  const tsRows = useMemo<SchedulableRow[]>(
    () =>
      troubleshootingList
        .filter((t) => !['resolved', 'completed', 'cancelled', 'closed'].includes((t.status || '').toLowerCase()))
        .map((t) => ({
          categoryKey: 'troubleshootings',
          id: t.id,
          title: t.title,
          subtitle: [t.clientName, t.projectName].filter(Boolean).join(' • ') || t.status,
        })),
    [troubleshootingList]
  );

  const gtRows = useMemo<SchedulableRow[]>(
    () =>
      generalTasks
        .filter((g) => !['done', 'completed', 'cancelled', 'closed'].includes((g.status || '').toLowerCase()))
        .map((g) => ({
          categoryKey: 'generalTasks',
          id: g.id,
          title: g.title,
          subtitle: [g.clientName, g.projectName].filter(Boolean).join(' • ') || 'General Task',
        })),
    [generalTasks]
  );

  const officeRows = useMemo<SchedulableRow[]>(
    () => [
      {
        categoryKey: 'officeDuty',
        id: 'office',
        title: 'Duty at Office',
        subtitle: 'In-Office Technical / Admin Duty',
      },
    ],
    []
  );

  const svRows = useMemo<SchedulableRow[]>(
    () =>
      siteVisits
        .filter((s) => !['completed', 'cancelled'].includes((s.status || '').toLowerCase()))
        .map((s) => ({
          categoryKey: 'siteVisits',
          id: s.id,
          title: s.title,
          subtitle: s.clientName || s.date,
        })),
    [siteVisits]
  );

  const inspRows = useMemo<SchedulableRow[]>(
    () =>
      inspections
        .filter((i) => !['completed', 'cancelled'].includes((i.status || '').toLowerCase()))
        .map((i) => ({
          categoryKey: 'inspections',
          id: i.id,
          title: i.title,
          subtitle: i.siteName || i.date,
        })),
    [inspections]
  );

  const ppmRows = useMemo<SchedulableRow[]>(() => {
    const out: SchedulableRow[] = [];
    amcs.forEach((amc) => {
      (amc.ppmVisits || []).forEach((v) => {
        if ((v.status || '').toLowerCase() === 'scheduled') {
          out.push({
            categoryKey: 'ppmVisits',
            id: v.id,
            title: `${amc.clientName || amc.name} — PPM`,
            subtitle: `Scheduled: ${v.scheduledDate}`,
          });
        }
      });
    });
    return out;
  }, [amcs]);

  const toggleSection = (key: string) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleUidInList = (
    uid: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    locked = false
  ) => {
    if (locked) return;
    setter(list.includes(uid) ? list.filter((x) => x !== uid) : [...list, uid]);
  };

  const openRowEditor = (row: SchedulableRow) => {
    setEditingRow(row);
    const existing = assignments[row.categoryKey]?.[row.id] || [];
    setRowUids(existing.filter((uid) => !blockedSet.has(uid)));
    setRowTime(times[row.categoryKey]?.[row.id] || '');
    setRowNote(notes[row.categoryKey]?.[row.id] || '');
  };

  const applyRowEditor = () => {
    if (!editingRow) return;
    const { categoryKey, id } = editingRow;
    setAssignments((prev) => ({
      ...prev,
      [categoryKey]: { ...(prev[categoryKey] || {}), [id]: Array.from(new Set(rowUids)) },
    }));
    setTimes((prev) => {
      const nextCat = { ...(prev[categoryKey] || {}) };
      if (rowTime.trim()) nextCat[id] = rowTime.trim();
      else delete nextCat[id];
      return { ...prev, [categoryKey]: nextCat };
    });
    setNotes((prev) => {
      const nextCat = { ...(prev[categoryKey] || {}) };
      if (rowNote.trim()) nextCat[id] = rowNote.trim();
      else delete nextCat[id];
      return { ...prev, [categoryKey]: nextCat };
    });
    setEditingRow(null);
  };

  const handleSave = async (notifyStaff: boolean) => {
    try {
      await onSaveDraft(
        {
          date: selectedDate,
          offDayUids: Array.from(new Set([...offDayUids, ...approvedLeaveUids])),
          dayInLieuUids,
          restDaySwapUids,
          offDayNote: offDayNote.trim(),
          assignments,
          times,
          notes,
          approvedLeaveUids,
          isExisting,
        },
        notifyStaff
      );
      onClose();
    } catch (e: any) {
      Alert.alert('Save Failed', e?.message || 'Could not save schedule.');
    }
  };

  const renderCategory = (key: string, title: string, accent: string, rows: SchedulableRow[]) => {
    const isOpen = !!expanded[key];
    return (
      <View key={key} style={styles.sectionCard}>
        <TouchableOpacity style={styles.sectionHeader} onPress={() => toggleSection(key)}>
          <View style={styles.sectionTitleRow}>
            <View style={[styles.countPill, { backgroundColor: `${accent}20` }]}>
              <Text style={[styles.countPillText, { color: accent }]}>{rows.length}</Text>
            </View>
            <Text style={styles.sectionTitle}>{title}</Text>
          </View>
          <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted} />
        </TouchableOpacity>

        {isOpen && (
          <View style={styles.sectionBody}>
            {rows.length === 0 ? (
              <Text style={styles.emptyText}>No open items in {title}.</Text>
            ) : (
              rows.map((row) => {
                const uids = assignments[row.categoryKey]?.[row.id] || [];
                const names = uids.map((u) => staffNameByUid[u]).filter(Boolean);
                const t = times[row.categoryKey]?.[row.id] || '';
                return (
                  <TouchableOpacity
                    key={row.id}
                    style={[styles.itemRow, names.length > 0 && styles.itemRowAssigned]}
                    onPress={() => openRowEditor(row)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle} numberOfLines={1}>
                        {row.title}
                      </Text>
                      <Text style={styles.itemSub} numberOfLines={1}>
                        {row.subtitle}
                      </Text>
                      <Text
                        style={[styles.itemStaff, names.length === 0 && { color: Colors.textMuted }]}
                        numberOfLines={2}
                      >
                        {names.length > 0
                          ? `${names.join(', ')}${t ? ` • @${t}` : ''}`
                          : 'Tap to assign staff...'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.assignBadge,
                        names.length > 0 ? { backgroundColor: Colors.green } : { backgroundColor: '#E5E7EB' },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '800',
                          color: names.length > 0 ? '#FFFFFF' : '#374151',
                        }}
                      >
                        {names.length > 0 ? names.length : '+'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.root}>
        {/* Hero Header */}
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTag}>
                {isExisting ? 'EDIT DAILY SCHEDULE' : 'CREATE NEW SCHEDULE'}
              </Text>
              <Text style={styles.heroTitle}>Daily Schedule Planner</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.dateRow}>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => setSelectedDate(addDaysYmd(selectedDate, -1))}
            >
              <Ionicons name="chevron-back" size={16} color="#FFFFFF" />
            </TouchableOpacity>
            <DatePickerField
              value={selectedDate}
              onChange={setSelectedDate}
              darkHeaderMode
              style={{ flex: 1 }}
            />
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => setSelectedDate(addDaysYmd(selectedDate, 1))}
            >
              <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.presetPill, selectedDate === todayStr && styles.presetPillActive]}
              onPress={() => setSelectedDate(todayStr)}
            >
              <Text style={[styles.presetText, selectedDate === todayStr && styles.presetTextActive]}>
                Today
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.presetPill, selectedDate === tomorrowStr && styles.presetPillActive]}
              onPress={() => setSelectedDate(tomorrowStr)}
            >
              <Text style={[styles.presetText, selectedDate === tomorrowStr && styles.presetTextActive]}>
                Tmrw
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          {/* KPI Strip */}
          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>ASSIGNED</Text>
              <Text style={[styles.kpiVal, { color: Colors.green }]}>{assignedUidSet.size}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>AVAILABLE</Text>
              <Text style={[styles.kpiVal, { color: Colors.forest }]}>
                {Math.max(0, availableStaff.length - assignedUidSet.size)}
              </Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>LEAVE / OFF</Text>
              <Text style={[styles.kpiVal, { color: '#BE123C' }]}>{blockedSet.size}</Text>
            </View>
          </View>

          {/* Staff Filter Toggle */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#FFFFFF',
              borderRadius: 12,
              borderWidth: 1,
              borderColor: '#E5E7EB',
              paddingHorizontal: 12,
              paddingVertical: 9,
            }}
          >
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: Colors.text }}>
                Show All Active Staff
              </Text>
              <Text style={{ fontSize: 10, color: Colors.textMuted, marginTop: 1 }}>
                {includeAllRoles
                  ? `Admin, Manager, Supervisor, Office, Sales & Project Staff (${eligibleStaff.length})`
                  : `Project Staff only (${eligibleStaff.length})`}
              </Text>
            </View>
            <Switch
              value={includeAllRoles}
              onValueChange={setIncludeAllRoles}
              trackColor={{ false: '#D1D5DB', true: Colors.green }}
            />
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={Colors.green} style={{ marginVertical: 28 }} />
          ) : (
            <>
              {/* Absence & Leave Accordion */}
              <View style={styles.sectionCard}>
                <TouchableOpacity style={styles.sectionHeader} onPress={() => toggleSection('off')}>
                  <View style={styles.sectionTitleRow}>
                    <View style={[styles.countPill, { backgroundColor: '#FFE4E6' }]}>
                      <Text style={[styles.countPillText, { color: '#BE123C' }]}>{blockedSet.size}</Text>
                    </View>
                    <Text style={styles.sectionTitle}>Absence, Leave & Swaps</Text>
                  </View>
                  <Ionicons
                    name={expanded.off ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={Colors.textMuted}
                  />
                </TouchableOpacity>

                {expanded.off && (
                  <View style={styles.sectionBody}>
                    {approvedLeaveUids.length > 0 && (
                      <View style={styles.approvedBox}>
                        <Text style={styles.approvedTitle}>APPROVED LEAVE (AUTO-LISTED)</Text>
                        <Text style={styles.approvedNames}>
                          {approvedLeaveUids.map((u) => staffNameByUid[u]).filter(Boolean).join(', ')}
                        </Text>
                      </View>
                    )}

                    <Text style={styles.subLabel}>Staff on Leave / Off-Day</Text>
                    <View style={styles.chipWrap}>
                      {eligibleStaff.map((s) => {
                        const isApproved = approvedLeaveUids.includes(s.uid);
                        const selected = offDayUids.includes(s.uid) || isApproved;
                        return (
                          <TouchableOpacity
                            key={s.uid}
                            style={[styles.staffChip, selected && styles.staffChipOff]}
                            onPress={() => toggleUidInList(s.uid, offDayUids, setOffDayUids, isApproved)}
                          >
                            <Text style={[styles.staffChipText, selected && { color: '#9F1239' }]}>
                              {s.displayName || s.email}
                              {isApproved ? ' (Leave)' : ''}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.subLabel}>Staff on Day in Lieu</Text>
                    <View style={styles.chipWrap}>
                      {eligibleStaff.map((s) => {
                        const selected = dayInLieuUids.includes(s.uid);
                        return (
                          <TouchableOpacity
                            key={s.uid}
                            style={[styles.staffChip, selected && styles.staffChipLieu]}
                            onPress={() => toggleUidInList(s.uid, dayInLieuUids, setDayInLieuUids)}
                          >
                            <Text style={[styles.staffChipText, selected && { color: '#92400E' }]}>
                              {s.displayName || s.email}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.subLabel}>General / Off-Day Note</Text>
                    <TextInput
                      style={styles.input}
                      value={offDayNote}
                      onChangeText={setOffDayNote}
                      placeholder="Optional note for today's absences..."
                      placeholderTextColor={Colors.textMuted}
                    />
                  </View>
                )}
              </View>

              {renderCategory('officeDuty', 'Duty at Office', '#0F766E', officeRows)}
              {renderCategory('projects', 'Projects', Colors.green, projectRows)}
              {renderCategory('troubleshootings', 'Troubleshooting', '#D97706', tsRows)}
              {renderCategory('generalTasks', 'General Tasks', '#0284C7', gtRows)}
              {renderCategory('siteVisits', 'Site Visits', '#0D9488', svRows)}
              {renderCategory('inspections', 'Inspections', '#7C3AED', inspRows)}
              {renderCategory('ppmVisits', 'PPM Visits', '#2563EB', ppmRows)}
            </>
          )}
        </ScrollView>

        {/* Footer Actions */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.saveOutlineBtn, (isBusy || loading) && { opacity: 0.6 }]}
            disabled={isBusy || loading}
            onPress={() => handleSave(false)}
          >
            <Text style={styles.saveOutlineText}>Save Plan</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.savePrimaryBtn, (isBusy || loading) && { opacity: 0.6 }]}
            disabled={isBusy || loading}
            onPress={() => handleSave(true)}
          >
            <Ionicons name="notifications" size={15} color="#FFFFFF" />
            <Text style={styles.savePrimaryText}>{isBusy ? 'Saving...' : 'Save & Notify'}</Text>
          </TouchableOpacity>
        </View>

        {/* Item Assignment Sub-Modal */}
        <Modal
          visible={!!editingRow}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setEditingRow(null)}
        >
          <View style={styles.root}>
            <View style={styles.subModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.subModalTitle} numberOfLines={1}>
                  {editingRow?.title}
                </Text>
                <Text style={styles.subModalSub} numberOfLines={1}>
                  {editingRow?.subtitle}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setEditingRow(null)} style={styles.closeBtn}>
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.body}>
              <TimePickerField
                label="Time at Site (Optional)"
                value={rowTime}
                onChange={setRowTime}
                placeholder="Select time at site"
                allowClear
              />

              <Text style={styles.subLabel}>Dispatch Note</Text>
              <TextInput
                style={styles.input}
                value={rowNote}
                onChangeText={setRowNote}
                placeholder="Optional site note..."
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.subLabel}>Assign Staff ({rowUids.length} selected)</Text>
              <View style={styles.chipWrap}>
                {availableStaff.map((s) => {
                  const selected = rowUids.includes(s.uid);
                  return (
                    <TouchableOpacity
                      key={s.uid}
                      style={[styles.staffChip, selected && styles.staffChipActive]}
                      onPress={() => toggleUidInList(s.uid, rowUids, setRowUids)}
                    >
                      <Text style={[styles.staffChipText, selected && { color: '#FFFFFF' }]}>
                        {s.displayName || s.email}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
            <View style={styles.footer}>
              <TouchableOpacity style={styles.saveOutlineBtn} onPress={() => setEditingRow(null)}>
                <Text style={styles.saveOutlineText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.savePrimaryBtn} onPress={applyRowEditor}>
                <Text style={styles.savePrimaryText}>Apply Assignment</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F3F6F4' },
  hero: {
    backgroundColor: '#143325',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 14,
    gap: 10,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroTag: { color: '#6EE7B7', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  heroTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '900', marginTop: 2 },
  closeBtn: { padding: 6 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: {
    padding: 8,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  dateInput: {
    flex: 1,
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    textAlign: 'center',
  },
  presetPill: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  presetPillActive: { backgroundColor: '#6EE7B7' },
  presetText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  presetTextActive: { color: '#0F291E' },
  body: { padding: 14, gap: 10, paddingBottom: 24 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  kpiLabel: { fontSize: 9, fontWeight: '800', color: Colors.textMuted },
  kpiVal: { fontSize: 20, fontWeight: '900', marginTop: 2 },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  countPillText: { fontSize: 11, fontWeight: '800' },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: Colors.text },
  sectionBody: { paddingHorizontal: 14, paddingBottom: 14, gap: 8 },
  emptyText: { fontSize: 12, color: Colors.textMuted, fontStyle: 'italic' },
  approvedBox: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  approvedTitle: { fontSize: 10, fontWeight: '800', color: '#BE123C' },
  approvedNames: { fontSize: 12, fontWeight: '700', color: '#881337' },
  subLabel: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary, marginTop: 4 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  staffChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  staffChipActive: { backgroundColor: Colors.green, borderColor: Colors.green },
  staffChipOff: { backgroundColor: '#FFE4E6', borderColor: '#FDA4AF' },
  staffChipLieu: { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' },
  staffChipText: { fontSize: 11, fontWeight: '700', color: Colors.text },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: Colors.text,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  itemRowAssigned: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  itemTitle: { fontSize: 13, fontWeight: '800', color: Colors.text },
  itemSub: { fontSize: 11, color: Colors.textMuted },
  itemStaff: { fontSize: 11, fontWeight: '700', color: Colors.forest, marginTop: 2 },
  assignBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
  },
  saveOutlineBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveOutlineText: { fontSize: 13, fontWeight: '800', color: Colors.forest },
  savePrimaryBtn: {
    flex: 1.25,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: Colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savePrimaryText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  subModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#1E462E',
    borderBottomWidth: 1,
    borderColor: '#2E5B3E',
  },
  subModalTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  subModalSub: { fontSize: 11, color: '#D1FAE5' },
});
