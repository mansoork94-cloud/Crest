import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Linking,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { useResponsive } from '../utils/responsive';
import {
  DateTimePickerField,
  EmptyStateCard,
  KpiMiniCard,
  StatusPill,
  TimePickerField,
} from '../components/Common';
import { GeneralTaskItem, StaffUser, TroubleshootingItem } from '../types';

export type TasksSubTab = 'troubleshooting' | 'general';

const TS_FILTERS = ['Pending', 'All', 'In Progress', 'Resolved'] as const;
const TS_STATUSES = ['Pending', 'In Progress', 'Resolved'] as const;
const GT_FILTERS = ['All', 'To-do', 'In Progress', 'Done'] as const;
const GT_STATUSES = ['To-do', 'In Progress', 'Done'] as const;

export function TasksScreen({
  troubleshootingList,
  generalTasks,
  staffUsers,
  isBusy,
  initialSubTab,
  focusedItemId,
  onFocusConsumed,
  canRemind = false,
  canCreate = false,
  onCreateModule,
  onRemindTroubleshooting,
  onRemindGeneralTask,
  onUpdateTroubleshooting,
  onUpdateGeneralTask,
}: {
  troubleshootingList: TroubleshootingItem[];
  generalTasks: GeneralTaskItem[];
  staffUsers: StaffUser[];
  isBusy: boolean;
  initialSubTab: TasksSubTab;
  focusedItemId?: string | null;
  onFocusConsumed: () => void;
  canRemind?: boolean;
  canCreate?: boolean;
  onCreateModule?: (module: 'troubleshooting' | 'generalTasks') => void;
  onRemindTroubleshooting?: (troubleshootingId?: string) => Promise<void>;
  onRemindGeneralTask?: (taskId?: string) => Promise<void>;
  onUpdateTroubleshooting: (
    id: string,
    status: string,
    timeIn: string,
    timeOut: string | null,
    resolvedSummary: string,
    assistanceUids: string[],
    assistanceName: string
  ) => Promise<void>;
  onUpdateGeneralTask: (
    id: string,
    status: string,
    timeIn: string | null,
    timeOut: string | null,
    description: string,
    assistanceStaff: { uid: string; displayName: string }[]
  ) => Promise<void>;
}) {
  const { isTablet, horizontalPadding, cardGap } = useResponsive();
  const [subTab, setSubTab] = useState<TasksSubTab>(initialSubTab);
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [search, setSearch] = useState('');
  const [tsFilter, setTsFilter] = useState<string>('Pending');
  const [gtFilter, setGtFilter] = useState<string>('All');

  const [editingTs, setEditingTs] = useState<TroubleshootingItem | null>(null);
  const [editingGt, setEditingGt] = useState<GeneralTaskItem | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setVisibleLimit(24);
  }, [subTab, tsFilter, gtFilter, search]);

  useEffect(() => {
    if (!focusedItemId) return;
    if (initialSubTab === 'troubleshooting') {
      const found = troubleshootingList.find((t) => t.id === focusedItemId);
      if (found) {
        setSubTab('troubleshooting');
        setTsFilter('All');
        setEditingTs(found);
      }
    } else {
      const found = generalTasks.find((t) => t.id === focusedItemId);
      if (found) {
        setSubTab('general');
        setGtFilter('All');
        setEditingGt(found);
      }
    }
    onFocusConsumed();
  }, [focusedItemId, initialSubTab, troubleshootingList, generalTasks, onFocusConsumed]);

  const tsOpenCount = useMemo(
    () => troubleshootingList.filter((t) => t.status.toLowerCase() !== 'resolved').length,
    [troubleshootingList]
  );

  const gtOpenCount = useMemo(
    () => generalTasks.filter((t) => t.status.toLowerCase() !== 'done').length,
    [generalTasks]
  );

  const filteredTs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return troubleshootingList.filter((item) => {
      if (tsFilter !== 'All' && item.status.toLowerCase() !== tsFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.clientName || '').toLowerCase().includes(q) ||
        (item.projectName || '').toLowerCase().includes(q) ||
        (item.issueNotes || '').toLowerCase().includes(q)
      );
    });
  }, [troubleshootingList, tsFilter, search]);

  const filteredGt = useMemo(() => {
    const q = search.trim().toLowerCase();
    return generalTasks.filter((item) => {
      if (gtFilter !== 'All' && item.status.toLowerCase() !== gtFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.clientName || '').toLowerCase().includes(q) ||
        (item.projectName || '').toLowerCase().includes(q)
      );
    });
  }, [generalTasks, gtFilter, search]);

  return (
    <View style={styles.root}>
      {/* Sub-tab switcher */}
      <View style={[styles.subTabRow, { paddingHorizontal: horizontalPadding }]}>
        <TouchableOpacity
          style={[styles.subTabBtn, subTab === 'troubleshooting' && styles.subTabBtnActive]}
          onPress={() => setSubTab('troubleshooting')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="construct-outline"
            size={15}
            color={subTab === 'troubleshooting' ? '#FFFFFF' : Colors.forest}
          />
          <Text
            style={[
              styles.subTabText,
              subTab === 'troubleshooting' && styles.subTabTextActive,
            ]}
          >
            Troubleshooting
          </Text>
          {tsOpenCount > 0 && (
            <View
              style={[
                styles.countBadge,
                subTab === 'troubleshooting' && styles.countBadgeActive,
              ]}
            >
              <Text
                style={[
                  styles.countBadgeText,
                  subTab === 'troubleshooting' && styles.countBadgeTextActive,
                ]}
              >
                {tsOpenCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.subTabBtn, subTab === 'general' && styles.subTabBtnActive]}
          onPress={() => setSubTab('general')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="checkbox-outline"
            size={15}
            color={subTab === 'general' ? '#FFFFFF' : Colors.forest}
          />
          <Text
            style={[styles.subTabText, subTab === 'general' && styles.subTabTextActive]}
          >
            General Tasks
          </Text>
          {gtOpenCount > 0 && (
            <View
              style={[styles.countBadge, subTab === 'general' && styles.countBadgeActive]}
            >
              <Text
                style={[
                  styles.countBadgeText,
                  subTab === 'general' && styles.countBadgeTextActive,
                ]}
              >
                {gtOpenCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Search bar */}
      <View style={[styles.searchWrap, { marginHorizontal: horizontalPadding }]}>
        <Ionicons name="search-outline" size={16} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder={
            subTab === 'troubleshooting'
              ? 'Search tickets, clients, projects...'
              : 'Search general tasks...'
          }
          placeholderTextColor={Colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={16} color={Colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={[styles.chipRow, { paddingHorizontal: horizontalPadding }]}
      >
        {(subTab === 'troubleshooting' ? TS_FILTERS : GT_FILTERS).map((chip) => {
          const active = (subTab === 'troubleshooting' ? tsFilter : gtFilter) === chip;
          return (
            <TouchableOpacity
              key={chip}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() =>
                subTab === 'troubleshooting' ? setTsFilter(chip) : setGtFilter(chip)
              }
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{chip}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* List */}
      <ScrollView
        style={styles.listScroll}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.listContent, { paddingHorizontal: horizontalPadding, gap: cardGap }]}
      >
        {subTab === 'troubleshooting' ? (
          <>
            <View style={styles.kpiRow}>
              <KpiMiniCard
                label="Pending"
                value={String(
                  troubleshootingList.filter((t) => t.status.toLowerCase() === 'pending')
                    .length
                )}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="In Progress"
                value={String(
                  troubleshootingList.filter(
                    (t) => t.status.toLowerCase() === 'in progress'
                  ).length
                )}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="Resolved"
                value={String(
                  troubleshootingList.filter((t) => t.status.toLowerCase() === 'resolved')
                    .length
                )}
                style={styles.kpiFlex}
              />
            </View>

            {canCreate && onCreateModule && (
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
                onPress={() => onCreateModule('troubleshooting')}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                  + New Troubleshooting
                </Text>
              </TouchableOpacity>
            )}

            {canRemind && tsOpenCount > 0 && onRemindTroubleshooting && (
              <TouchableOpacity
                style={[
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    backgroundColor: '#D97706',
                    paddingVertical: 10,
                    borderRadius: 12,
                    marginBottom: 8,
                  },
                  isBusy && { opacity: 0.6 },
                ]}
                disabled={isBusy}
                onPress={() => onRemindTroubleshooting()}
              >
                <Ionicons name="notifications" size={15} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                  Remind Assigned Users ({tsOpenCount} Unresolved)
                </Text>
              </TouchableOpacity>
            )}

            {filteredTs.length === 0 ? (
              <EmptyStateCard
                title={`No ${tsFilter === 'All' ? '' : tsFilter + ' '}Tickets`}
                subtitle="Assigned troubleshooting tickets matching this filter will appear here."
              />
            ) : (
              <View style={isTablet ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } : { gap: 10 }}>
                {filteredTs.slice(0, visibleLimit).map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.card, isTablet && { width: '48.8%', flexGrow: 1, minWidth: 320 }]}
                    activeOpacity={0.85}
                    onPress={() => setEditingTs(item)}
                  >
                  <View style={styles.cardTop}>
                    <Text style={styles.cardTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <StatusPill status={item.status} />
                  </View>

                  {canRemind &&
                    onRemindTroubleshooting &&
                    !['resolved', 'completed', 'cancelled', 'closed'].includes(
                      item.status.toLowerCase()
                    ) && (
                      <TouchableOpacity
                        style={{
                          alignSelf: 'flex-end',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          borderWidth: 1,
                          borderColor: '#F59E0B',
                          backgroundColor: '#FFFBEB',
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 9,
                          marginTop: 4,
                        }}
                        disabled={isBusy}
                        onPress={() => onRemindTroubleshooting(item.id)}
                      >
                        <Ionicons name="notifications-outline" size={12} color="#B45309" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#B45309' }}>
                          Remind Assigned User
                        </Text>
                      </TouchableOpacity>
                    )}

                  {(item.clientName || item.projectName) && (
                    <Text style={styles.cardMeta} numberOfLines={1}>
                      {[item.clientName, item.projectName].filter(Boolean).join(' • ')}
                    </Text>
                  )}

                  <View style={styles.infoRow}>
                    <Ionicons name="calendar-outline" size={13} color={Colors.textMuted} />
                    <Text style={styles.infoText}>
                      {item.date || 'No date'}
                      {item.timeIn ? `  •  ${item.timeIn}` : ''}
                      {item.timeOut ? ` – ${item.timeOut}` : ''}
                    </Text>
                  </View>

                  {(item.concernPerson || item.contactNumber) && (
                    <View style={styles.infoRow}>
                      <Ionicons name="person-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.infoText}>
                        {item.concernPerson || 'Contact'}
                      </Text>
                      {item.contactNumber ? (
                        <TouchableOpacity
                          style={styles.callChip}
                          onPress={() => Linking.openURL(`tel:${item.contactNumber}`)}
                        >
                          <Ionicons name="call-outline" size={11} color={Colors.forest} />
                          <Text style={styles.callChipText}>{item.contactNumber}</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  )}

                  {item.assistanceNames ? (
                    <View style={styles.infoRow}>
                      <Ionicons name="people-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.infoText} numberOfLines={1}>
                        Assist: {item.assistanceNames}
                      </Text>
                    </View>
                  ) : null}

                  {item.issueNotes ? (
                    <Text style={styles.notesPreview} numberOfLines={2}>
                      {item.issueNotes}
                    </Text>
                  ) : null}

                  {item.resolvedSummary ? (
                    <View style={styles.resolvedBox}>
                      <Text style={styles.resolvedLabel}>Resolution Summary</Text>
                      <Text style={styles.resolvedText} numberOfLines={2}>
                        {item.resolvedSummary}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.cardFooter}>
                    <Text style={styles.tapHint}>
                      {item.status.toLowerCase() === 'resolved'
                        ? 'Tap to edit resolution summary'
                        : 'Tap to update ticket'}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={Colors.green} />
                  </View>
                </TouchableOpacity>
                ))}
                {filteredTs.length > visibleLimit && (
                  <TouchableOpacity
                    style={{
                      width: '100%',
                      paddingVertical: 12,
                      borderRadius: 12,
                      backgroundColor: Colors.mintBg,
                      borderWidth: 1,
                      borderColor: Colors.mintBorder,
                      alignItems: 'center',
                    }}
                    onPress={() => setVisibleLimit((v) => v + 24)}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '800', color: Colors.forest }}>
                      Load More ({filteredTs.length - visibleLimit} remaining)
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </>
        ) : (
          <>
            <View style={styles.kpiRow}>
              <KpiMiniCard
                label="To-do"
                value={String(
                  generalTasks.filter((t) => t.status.toLowerCase() === 'to-do').length
                )}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="In Progress"
                value={String(
                  generalTasks.filter((t) => t.status.toLowerCase() === 'in progress')
                    .length
                )}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="Done"
                value={String(
                  generalTasks.filter((t) => t.status.toLowerCase() === 'done').length
                )}
                style={styles.kpiFlex}
              />
            </View>

            {canCreate && onCreateModule && (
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
                onPress={() => onCreateModule('generalTasks')}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                  + New General Task
                </Text>
              </TouchableOpacity>
            )}

            {canRemind && gtOpenCount > 0 && onRemindGeneralTask && (
              <TouchableOpacity
                style={[
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    backgroundColor: '#D97706',
                    paddingVertical: 10,
                    borderRadius: 12,
                    marginBottom: 8,
                  },
                  isBusy && { opacity: 0.6 },
                ]}
                disabled={isBusy}
                onPress={() => onRemindGeneralTask()}
              >
                <Ionicons name="notifications" size={15} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                  Remind Assigned Users ({gtOpenCount} Pending)
                </Text>
              </TouchableOpacity>
            )}

            {filteredGt.length === 0 ? (
              <EmptyStateCard
                title="No General Tasks"
                subtitle="Tasks assigned to you matching this filter will appear here."
              />
            ) : (
              <View style={isTablet ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } : { gap: 10 }}>
                {filteredGt.slice(0, visibleLimit).map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.card, isTablet && { width: '48.8%', flexGrow: 1, minWidth: 320 }]}
                    activeOpacity={0.85}
                    onPress={() => setEditingGt(item)}
                  >
                  <View style={styles.cardTop}>
                    <Text style={styles.cardTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <StatusPill status={item.status} />
                  </View>

                  {canRemind &&
                    onRemindGeneralTask &&
                    !['done', 'completed', 'cancelled', 'closed'].includes(
                      item.status.toLowerCase()
                    ) && (
                      <TouchableOpacity
                        style={{
                          alignSelf: 'flex-end',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          borderWidth: 1,
                          borderColor: '#F59E0B',
                          backgroundColor: '#FFFBEB',
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 9,
                          marginTop: 4,
                        }}
                        disabled={isBusy}
                        onPress={() => onRemindGeneralTask(item.id)}
                      >
                        <Ionicons name="notifications-outline" size={12} color="#B45309" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#B45309' }}>
                          Remind Assigned User
                        </Text>
                      </TouchableOpacity>
                    )}

                  {(item.clientName || item.projectName) && (
                    <Text style={styles.cardMeta} numberOfLines={1}>
                      {[item.clientName, item.projectName].filter(Boolean).join(' • ')}
                    </Text>
                  )}

                  <View style={styles.infoRow}>
                    <Ionicons name="flag-outline" size={13} color={Colors.textMuted} />
                    <Text style={styles.infoText}>Priority: {item.priority}</Text>
                    {item.dueDate ? (
                      <Text style={styles.infoText}>  •  Due {item.dueDate.slice(0, 10)}</Text>
                    ) : null}
                  </View>

                  {(item.timeIn || item.timeOut) && (
                    <View style={styles.infoRow}>
                      <Ionicons name="time-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.infoText}>
                        {item.timeIn || '—'} – {item.timeOut || '—'}
                      </Text>
                    </View>
                  )}

                  {item.assistanceNames ? (
                    <View style={styles.infoRow}>
                      <Ionicons name="people-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.infoText} numberOfLines={1}>
                        Assist: {item.assistanceNames}
                      </Text>
                    </View>
                  ) : null}

                  {item.description ? (
                    <Text style={styles.notesPreview} numberOfLines={2}>
                      {item.description}
                    </Text>
                  ) : null}

                  <View style={styles.cardFooter}>
                    <Text style={styles.tapHint}>Tap to update task</Text>
                    <Ionicons name="chevron-forward" size={16} color={Colors.green} />
                  </View>
                </TouchableOpacity>
                ))}
                {filteredGt.length > visibleLimit && (
                  <TouchableOpacity
                    style={{
                      width: '100%',
                      paddingVertical: 12,
                      borderRadius: 12,
                      backgroundColor: Colors.mintBg,
                      borderWidth: 1,
                      borderColor: Colors.mintBorder,
                      alignItems: 'center',
                    }}
                    onPress={() => setVisibleLimit((v) => v + 24)}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '800', color: Colors.forest }}>
                      Load More ({filteredGt.length - visibleLimit} remaining)
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Troubleshooting Edit Modal */}
      {editingTs && (
        <TroubleshootingModal
          item={editingTs}
          staffUsers={staffUsers}
          isBusy={isBusy}
          onClose={() => setEditingTs(null)}
          onSave={async (
            status,
            timeIn,
            timeOut,
            resolvedSummary,
            assistanceUids,
            assistanceName
          ) => {
            await onUpdateTroubleshooting(
              editingTs.id,
              status,
              timeIn,
              timeOut,
              resolvedSummary,
              assistanceUids,
              assistanceName
            );
            setEditingTs(null);
          }}
        />
      )}

      {/* General Task Edit Modal */}
      {editingGt && (
        <GeneralTaskModal
          item={editingGt}
          staffUsers={staffUsers}
          isBusy={isBusy}
          onClose={() => setEditingGt(null)}
          onSave={async (status, timeIn, timeOut, description, assistanceStaff) => {
            await onUpdateGeneralTask(
              editingGt.id,
              status,
              timeIn,
              timeOut,
              description,
              assistanceStaff
            );
            setEditingGt(null);
          }}
        />
      )}
    </View>
  );
}

function TroubleshootingModal({
  item,
  staffUsers,
  isBusy,
  onClose,
  onSave,
}: {
  item: TroubleshootingItem;
  staffUsers: StaffUser[];
  isBusy: boolean;
  onClose: () => void;
  onSave: (
    status: string,
    timeIn: string,
    timeOut: string | null,
    resolvedSummary: string,
    assistanceUids: string[],
    assistanceName: string
  ) => Promise<void>;
}) {
  const isLockedResolved = item.status.toLowerCase() === 'resolved';
  const [status, setStatus] = useState(item.status || 'Pending');
  const [timeIn, setTimeIn] = useState(item.timeIn || '');
  const [timeOut, setTimeOut] = useState(item.timeOut || '');
  const [resolvedSummary, setResolvedSummary] = useState(item.resolvedSummary || '');
  const [selectedAssistUids, setSelectedAssistUids] = useState<string[]>(
    item.assistanceUids || []
  );

  const toggleStaff = (uid: string) => {
    if (isLockedResolved) return;
    setSelectedAssistUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSave = async () => {
    const names = staffUsers
      .filter((u) => selectedAssistUids.includes(u.uid))
      .map((u) => u.displayName)
      .join(', ');
    try {
      await onSave(
        isLockedResolved ? item.status : status,
        isLockedResolved ? item.timeIn : timeIn.trim(),
        isLockedResolved ? item.timeOut || null : timeOut.trim() || null,
        resolvedSummary.trim(),
        isLockedResolved ? item.assistanceUids : selectedAssistUids,
        isLockedResolved ? item.assistanceNames : names
      );
    } catch (e: any) {
      Alert.alert('Update Failed', e?.message || 'Could not save troubleshooting ticket.');
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle} numberOfLines={1}>
            Update Ticket
          </Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalBody}>
          <Text style={styles.modalItemTitle}>{item.title}</Text>
          {(item.clientName || item.projectName) && (
            <Text style={styles.modalItemSub}>
              {[item.clientName, item.projectName].filter(Boolean).join(' • ')}
            </Text>
          )}

          {item.issueNotes ? (
            <View style={styles.issueBox}>
              <Text style={styles.fieldLabel}>Issue Notes</Text>
              <Text style={styles.issueText}>{item.issueNotes}</Text>
            </View>
          ) : null}

          {isLockedResolved && (
            <View style={styles.lockBanner}>
              <Ionicons name="lock-closed-outline" size={16} color={Colors.amberText} />
              <Text style={styles.lockBannerText}>
                Ticket is Resolved — status, times, and assistance are locked. Only Resolution
                Summary can be edited.
              </Text>
            </View>
          )}

          <Text style={styles.fieldLabel}>Status</Text>
          <View style={styles.statusRow}>
            {TS_STATUSES.map((st) => {
              const active = status.toLowerCase() === st.toLowerCase();
              return (
                <TouchableOpacity
                  key={st}
                  disabled={isLockedResolved}
                  style={[
                    styles.statusOption,
                    active && styles.statusOptionActive,
                    isLockedResolved && styles.disabledField,
                  ]}
                  onPress={() => setStatus(st)}
                >
                  <Text
                    style={[
                      styles.statusOptionText,
                      active && styles.statusOptionTextActive,
                    ]}
                  >
                    {st}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <TimePickerField
                label="Time In"
                value={timeIn}
                onChange={setTimeIn}
                disabled={isLockedResolved}
                allowClear={!isLockedResolved}
              />
            </View>
            <View style={styles.col}>
              <TimePickerField
                label="Time Out"
                value={timeOut}
                onChange={setTimeOut}
                disabled={isLockedResolved}
                allowClear={!isLockedResolved}
              />
            </View>
          </View>

          <Text style={styles.fieldLabel}>Assistance Staff</Text>
          <View style={styles.staffWrap}>
            {staffUsers.map((staff) => {
              const selected = selectedAssistUids.includes(staff.uid);
              return (
                <TouchableOpacity
                  key={staff.uid}
                  disabled={isLockedResolved}
                  style={[
                    styles.staffChip,
                    selected && styles.staffChipSelected,
                    isLockedResolved && styles.disabledField,
                  ]}
                  onPress={() => toggleStaff(staff.uid)}
                >
                  <Text
                    style={[
                      styles.staffChipText,
                      selected && styles.staffChipTextSelected,
                    ]}
                  >
                    {staff.displayName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>Resolution Summary</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            value={resolvedSummary}
            onChangeText={setResolvedSummary}
            placeholder="Describe troubleshooting steps and resolution..."
            placeholderTextColor={Colors.textMuted}
          />
        </ScrollView>

        <View style={styles.modalFooter}>
          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.saveBtn, isBusy && { opacity: 0.6 }]}
            disabled={isBusy}
            onPress={handleSave}
          >
            <Text style={styles.saveBtnText}>{isBusy ? 'Saving...' : 'Save Changes'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function formatLocalDateTimeNow(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
}

function GeneralTaskModal({
  item,
  staffUsers,
  isBusy,
  onClose,
  onSave,
}: {
  item: GeneralTaskItem;
  staffUsers: StaffUser[];
  isBusy: boolean;
  onClose: () => void;
  onSave: (
    status: string,
    timeIn: string | null,
    timeOut: string | null,
    description: string,
    assistanceStaff: { uid: string; displayName: string }[]
  ) => Promise<void>;
}) {
  const [status, setStatus] = useState(item.status || 'To-do');
  const [timeIn, setTimeIn] = useState(item.timeIn || '');
  const [timeOut, setTimeOut] = useState(item.timeOut || '');
  const [description, setDescription] = useState(item.description || '');
  const [selectedAssistUids, setSelectedAssistUids] = useState<string[]>(
    item.assistanceUids || []
  );

  const projectStaffOnly = useMemo(
    () => staffUsers.filter((u) => (u.role || '').toLowerCase() === 'project staff'),
    [staffUsers]
  );

  const toggleStaff = (uid: string) => {
    setSelectedAssistUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSave = async () => {
    const selectedStaff = staffUsers
      .filter((u) => selectedAssistUids.includes(u.uid))
      .map((u) => ({ uid: u.uid, displayName: u.displayName }));
    try {
      await onSave(
        status,
        timeIn.trim() || null,
        timeOut.trim() || null,
        description.trim(),
        selectedStaff
      );
    } catch (e: any) {
      Alert.alert('Update Failed', e?.message || 'Could not update general task.');
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle} numberOfLines={1}>
            Update General Task
          </Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalBody}>
          <Text style={styles.modalItemTitle}>{item.title}</Text>
          {(item.clientName || item.projectName) && (
            <Text style={styles.modalItemSub}>
              {[item.clientName, item.projectName].filter(Boolean).join(' • ')}
            </Text>
          )}

          <Text style={styles.fieldLabel}>Status</Text>
          <View style={styles.statusRow}>
            {GT_STATUSES.map((st) => {
              const active = status.toLowerCase() === st.toLowerCase();
              return (
                <TouchableOpacity
                  key={st}
                  style={[styles.statusOption, active && styles.statusOptionActive]}
                  onPress={() => setStatus(st)}
                >
                  <Text
                    style={[
                      styles.statusOptionText,
                      active && styles.statusOptionTextActive,
                    ]}
                  >
                    {st}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={styles.fieldLabel}>Assistance Staff (Optional)</Text>
            {selectedAssistUids.length > 0 && (
              <TouchableOpacity onPress={() => setSelectedAssistUids([])}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.green }}>
                  Clear ({selectedAssistUids.length})
                </Text>
              </TouchableOpacity>
            )}
          </View>
          {projectStaffOnly.length === 0 ? (
            <Text style={{ fontSize: 12, color: Colors.textMuted, marginBottom: 4 }}>
              Select project staff for assistance... (No project staff available)
            </Text>
          ) : (
            <View style={styles.staffWrap}>
              {projectStaffOnly.map((staff) => {
                const selected = selectedAssistUids.includes(staff.uid);
                return (
                  <TouchableOpacity
                    key={staff.uid}
                    style={[styles.staffChip, selected && styles.staffChipSelected]}
                    onPress={() => toggleStaff(staff.uid)}
                  >
                    <Text
                      style={[
                        styles.staffChipText,
                        selected && styles.staffChipTextSelected,
                      ]}
                    >
                      {staff.displayName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginTop: 8,
            }}
          >
            <Ionicons name="time-outline" size={15} color={Colors.green} />
            <Text style={{ fontSize: 11, fontWeight: '800', color: Colors.forest }}>
              TIMING & TASK DETAILS
            </Text>
          </View>

          <View style={{ gap: 10 }}>
            <DateTimePickerField
              label="Time In (Date & Time)"
              value={timeIn}
              onChange={setTimeIn}
            />
            <DateTimePickerField
              label="Time Out (Date & Time)"
              value={timeOut}
              onChange={setTimeOut}
            />
          </View>

          <Text style={styles.fieldLabel}>Description / Notes</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            value={description}
            onChangeText={setDescription}
            placeholder="Add progress notes or completion details..."
            placeholderTextColor={Colors.textMuted}
          />
        </ScrollView>

        <View style={styles.modalFooter}>
          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.saveBtn, isBusy && { opacity: 0.6 }]}
            disabled={isBusy}
            onPress={handleSave}
          >
            <Text style={styles.saveBtnText}>{isBusy ? 'Saving...' : 'Save Changes'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  subTabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  subTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  subTabBtnActive: {
    backgroundColor: Colors.forest,
    borderColor: Colors.forest,
  },
  subTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.forest,
  },
  subTabTextActive: {
    color: '#FFFFFF',
  },
  countBadge: {
    backgroundColor: Colors.mintBg,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  countBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.forest,
  },
  countBadgeTextActive: {
    color: '#FFFFFF',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    marginHorizontal: 14,
    marginTop: 10,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.text,
  },
  chipScroll: {
    maxHeight: 44,
    marginTop: 8,
  },
  chipRow: {
    paddingHorizontal: 14,
    gap: 8,
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  chipActive: {
    backgroundColor: Colors.green,
    borderColor: Colors.green,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    padding: 14,
    paddingBottom: 28,
    gap: 10,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  kpiFlex: {
    flex: 1,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 6,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  cardMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.forest,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  infoText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  callChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.mintBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 4,
  },
  callChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.forest,
  },
  notesPreview: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 17,
  },
  resolvedBox: {
    backgroundColor: Colors.mintSoft,
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  resolvedLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.forest,
    textTransform: 'uppercase',
  },
  resolvedText: {
    fontSize: 12,
    color: Colors.text,
    marginTop: 2,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 8,
    marginTop: 2,
  },
  tapHint: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.green,
  },
  modalRoot: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#1E462E',
    borderBottomWidth: 1,
    borderBottomColor: '#2E5B3E',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: 16,
    gap: 10,
  },
  modalItemTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
  },
  modalItemSub: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.forest,
    marginBottom: 4,
  },
  issueBox: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  issueText: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 19,
  },
  lockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.amberBg,
    borderRadius: 10,
    padding: 10,
  },
  lockBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.amberText,
    lineHeight: 17,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginTop: 4,
  },
  statusRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statusOption: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    alignItems: 'center',
  },
  statusOptionActive: {
    backgroundColor: Colors.forest,
    borderColor: Colors.forest,
  },
  statusOptionText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
  statusOptionTextActive: {
    color: '#FFFFFF',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
    gap: 4,
  },
  input: {
    backgroundColor: Colors.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.text,
  },
  textArea: {
    minHeight: 100,
  },
  disabledField: {
    opacity: 0.55,
  },
  staffWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  staffChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  staffChipSelected: {
    backgroundColor: Colors.mintBg,
    borderColor: Colors.green,
  },
  staffChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  staffChipTextSelected: {
    color: Colors.forest,
    fontWeight: '700',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.mintBorder,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  saveBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.forest,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
