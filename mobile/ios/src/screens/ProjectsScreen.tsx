import React, { useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import {
  CrestModalFooter,
  CrestModalShell,
  DatePickerField,
  EmptyStateCard,
  KpiMiniCard,
  ProgressBar,
  StatusPill,
  TimePickerField,
} from '../components/Common';
import {
  DailyTaskLogEntry,
  ProjectItem,
  ProjectTaskItem,
  ProjectWorkScope,
  StaffUser,
  UserSession,
} from '../types';

function calcScopeProgress(ws: ProjectWorkScope): number {
  if (ws.tasks.length === 0) return 0;
  const totalQty = ws.tasks.reduce((acc, t) => acc + Math.max(0, t.quantity || 0), 0);
  const doneQty = ws.tasks.reduce((acc, t) => acc + Math.max(0, t.quantityDone || 0), 0);
  if (totalQty > 0) return Math.min(100, Math.max(0, Math.round((doneQty / totalQty) * 100)));
  const doneCount = ws.tasks.filter((t) => t.status.toLowerCase() === 'done').length;
  return Math.min(100, Math.max(0, Math.round((doneCount / ws.tasks.length) * 100)));
}

function formatDueDatePretty(raw: string): string {
  if (!raw?.trim()) return 'No due date';
  const d = new Date(raw.trim().slice(0, 10) + 'T00:00:00');
  if (isNaN(d.getTime())) return raw.trim().slice(0, 10);
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

function calcHours(timeIn: string, timeOut: string): number {
  const [h1, m1] = timeIn.split(':').map((n) => parseInt(n, 10) || 0);
  const [h2, m2] = timeOut.split(':').map((n) => parseInt(n, 10) || 0);
  const s = h1 * 60 + m1;
  let e = h2 * 60 + m2;
  if (e <= s) e += 24 * 60;
  return Math.round(((e - s) / 60) * 100) / 100;
}

export function ProjectsScreen({
  projects,
  currentUser,
  staffUsers,
  isBusy,
  focusedProjectId,
  onFocusConsumed,
  onLogWork,
}: {
  projects: ProjectItem[];
  currentUser: UserSession;
  staffUsers: StaffUser[];
  isBusy: boolean;
  focusedProjectId?: string | null;
  onFocusConsumed: () => void;
  onLogWork: (
    projectId: string,
    date: string,
    timeIn: string,
    timeOut: string,
    hours: number,
    selectedStaff: StaffUser[],
    loggedTasks: DailyTaskLogEntry[]
  ) => void;
}) {
  const [search, setSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [expandedScopes, setExpandedScopes] = useState<Record<string, boolean>>({});
  const [logTarget, setLogTarget] = useState<ProjectItem | null>(null);

  const selectedProject = useMemo(
    () => (selectedProjectId ? projects.find((p) => p.id === selectedProjectId) || null : null),
    [selectedProjectId, projects]
  );

  useEffect(() => {
    if (focusedProjectId) {
      const found = projects.find((p) => p.id === focusedProjectId);
      if (found) {
        setSelectedProjectId(found.id);
        if (found.workScopes[0]) {
          setExpandedScopes({ [found.workScopes[0].id]: true });
        }
        onFocusConsumed();
      }
    }
  }, [focusedProjectId, projects, onFocusConsumed]);

  const openProject = (proj: ProjectItem) => {
    setSelectedProjectId(proj.id);
    if (proj.workScopes[0]) {
      setExpandedScopes({ [proj.workScopes[0].id]: true });
    } else {
      setExpandedScopes({});
    }
  };

  const [statusFilter, setStatusFilter] = useState<'Active' | 'Completed' | 'All'>('Active');

  const activeCount = useMemo(() => projects.filter((p) => p.progressPercent < 100).length, [projects]);
  const doneCount = useMemo(() => projects.filter((p) => p.progressPercent >= 100).length, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesStatus =
        statusFilter === 'Active'
          ? p.progressPercent < 100
          : statusFilter === 'Completed'
            ? p.progressPercent >= 100
            : true;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [projects, search, statusFilter]);

  if (selectedProject) {
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={styles.content}>
          {/* Top Bar */}
          <View style={styles.detailTopBar}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => setSelectedProjectId(null)}
            >
              <Ionicons name="arrow-back" size={18} color={Colors.forest} />
              <Text style={styles.backText}>Projects</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setLogTarget(selectedProject)}
            >
              <Ionicons name="add" size={16} color="#FFF" />
              <Text style={styles.primaryBtnText}>Daily Task</Text>
            </TouchableOpacity>
          </View>

          {/* Project Summary Header */}
          <View style={styles.card}>
            <View style={styles.projHeaderRow}>
              <View style={styles.projBadge}>
                <Text style={styles.projBadgeText}>
                  {(selectedProject.name[0] || 'P').toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.projName}>{selectedProject.name}</Text>
                <Text style={styles.projClient}>
                  {selectedProject.clientName || 'No Client'}
                </Text>
                {selectedProject.leadName ? (() => {
                  const resolvedPhoto =
                    selectedProject.leadPhotoUrl ||
                    staffUsers.find(
                      (u) =>
                        u.displayName?.toLowerCase() === selectedProject.leadName?.toLowerCase() ||
                        u.email?.toLowerCase() === selectedProject.leadName?.toLowerCase()
                    )?.photoURL ||
                    null;
                  return (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    {resolvedPhoto ? (
                      <Image
                        source={{ uri: resolvedPhoto }}
                        style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: Colors.green }}
                      />
                    ) : (
                      <View
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 24,
                          backgroundColor: Colors.mintBg,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ fontSize: 16, fontWeight: '800', color: Colors.forest }}>
                          {selectedProject.leadName[0]?.toUpperCase() || 'L'}
                        </Text>
                      </View>
                    )}
                    <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.forest }} numberOfLines={1}>
                      Project Lead: {selectedProject.leadName}
                    </Text>
                  </View>
                  );
                })() : null}
              </View>
              <View style={styles.catPill}>
                <Text style={styles.catPillText}>{selectedProject.category}</Text>
              </View>
            </View>
            <View style={styles.progressRow}>
              <ProgressBar percent={selectedProject.progressPercent} height={8} />
              <View style={styles.pctPill}>
                <Text style={styles.pctPillText}>{selectedProject.progressPercent}%</Text>
              </View>
            </View>
          </View>

          {/* Work Scopes Section Title */}
          <View style={styles.scopeHeadingRow}>
            <Ionicons name="folder-open-outline" size={20} color={Colors.green} />
            <Text style={styles.scopeHeading}>Work Scopes</Text>
          </View>

          {/* Work Scopes Accordion Card */}
          <View style={styles.scopeTableCard}>
            <View style={styles.scopeHeaderBar}>
              <Text style={[styles.th, { width: 40 }]}>NO.</Text>
              <Text style={[styles.th, { flex: 1 }]}>NAME</Text>
              <Text style={[styles.th, { width: 52, textAlign: 'right' }]}>TASKS</Text>
              <Text style={[styles.th, { width: 92, textAlign: 'right' }]}>PROGRESS</Text>
            </View>

            {selectedProject.workScopes.length === 0 ? (
              <Text style={styles.emptyInline}>No work scopes defined for this project.</Text>
            ) : (
              selectedProject.workScopes.map((ws, index) => {
                const isExp = Boolean(expandedScopes[ws.id]);
                const pct = calcScopeProgress(ws);
                return (
                  <View key={ws.id}>
                    {index > 0 && <View style={styles.scopeDivider} />}
                    <TouchableOpacity
                      style={styles.scopeRow}
                      onPress={() =>
                        setExpandedScopes((prev) => ({ ...prev, [ws.id]: !prev[ws.id] }))
                      }
                    >
                      <View style={{ width: 40, flexDirection: 'row', alignItems: 'center' }}>
                        <Ionicons
                          name={isExp ? 'chevron-down' : 'chevron-forward'}
                          size={15}
                          color={Colors.textSecondary}
                        />
                        <Text style={styles.scopeNo}>{index + 1}</Text>
                      </View>
                      <View style={{ flex: 1, paddingRight: 6 }}>
                        <Text style={styles.scopeName}>{ws.name}</Text>
                        <Text
                          style={[
                            styles.scopeDesc,
                            !ws.description && { fontStyle: 'italic' },
                          ]}
                          numberOfLines={1}
                        >
                          {ws.description || 'No description provided'}
                        </Text>
                      </View>
                      <Text style={styles.scopeTaskCount}>
                        {ws.tasks.length} {ws.tasks.length === 1 ? 'item' : 'items'}
                      </Text>
                      <View style={styles.scopeProgWrap}>
                        <ProgressBar percent={pct} height={6} />
                        <View style={styles.pctPillSm}>
                          <Text style={styles.pctPillSmText}>{pct}%</Text>
                        </View>
                      </View>
                    </TouchableOpacity>

                    {isExp && (
                      <View style={styles.breakdownWrap}>
                        <Text style={styles.breakdownTitle}>
                          DELIVERABLES BREAKDOWN: {ws.name.toUpperCase()}
                        </Text>
                        <View style={styles.breakdownInner}>
                          <View style={styles.breakdownHeader}>
                            <Text style={styles.thSm}>TASK DELIVERABLE</Text>
                            <Text style={styles.thSm}>DONE/TARGET • STATUS • PROGRESS</Text>
                          </View>
                          {ws.tasks.length === 0 ? (
                            <Text style={styles.emptyInline}>No deliverables yet.</Text>
                          ) : (
                            ws.tasks.map((tk, tIdx) => (
                              <DeliverableRow key={tk.id || String(tIdx)} task={tk} first={tIdx === 0} />
                            ))
                          )}
                        </View>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>

          {/* Recent Daily Logs */}
          <View style={styles.card}>
            <Text style={styles.logsTitle}>
              Recent Daily Logs ({selectedProject.groupWorkLogs.length})
            </Text>
            {selectedProject.groupWorkLogs.length === 0 ? (
              <Text style={styles.projClient}>No daily logs recorded yet.</Text>
            ) : (
              selectedProject.groupWorkLogs.slice(0, 5).map((log, i) => (
                <View key={log.id || String(i)} style={i > 0 ? styles.logRowBorder : undefined}>
                  <Text style={styles.logDate}>
                    {log.date} ({log.timeIn} - {log.timeOut}) • {log.hours}h
                  </Text>
                  <Text style={styles.logUsers}>{log.usersSummary}</Text>
                  <Text style={styles.logTasks}>{log.taskSummary}</Text>
                </View>
              ))
            )}
          </View>
        </ScrollView>

        {logTarget && (
          <DailyTaskModal
            project={logTarget}
            currentUser={currentUser}
            staffUsers={staffUsers}
            isBusy={isBusy}
            onClose={() => setLogTarget(null)}
            onSubmit={(date, timeIn, timeOut, hours, staff, entries) => {
              onLogWork(logTarget.id, date, timeIn, timeOut, hours, staff, entries);
              setLogTarget(null);
            }}
          />
        )}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.kpiRow}>
          <KpiMiniCard label="Total" value={String(projects.length)} style={{ flex: 1 }} />
          <KpiMiniCard label="Active" value={String(activeCount)} style={{ flex: 1 }} />
          <KpiMiniCard label="Done" value={String(doneCount)} style={{ flex: 1 }} />
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(
            [
              ['Active', activeCount],
              ['Completed', doneCount],
              ['All', projects.length],
            ] as const
          ).map(([label, count]) => {
            const active = statusFilter === label;
            return (
              <TouchableOpacity
                key={label}
                onPress={() => setStatusFilter(label)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: active ? Colors.green : '#E5E7EB',
                  backgroundColor: active ? Colors.mintBg : '#FFFFFF',
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '700',
                    color: active ? Colors.forest : Colors.textMuted,
                  }}
                >
                  {label} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={16} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search project, client, category..."
          />
        </View>

        {filtered.length === 0 ? (
          <EmptyStateCard
            title="No projects found"
            subtitle="No assigned projects match your search."
          />
        ) : (
          filtered.map((project) => {
            const totalTasks = project.workScopes.reduce((s, w) => s + w.tasks.length, 0);
            return (
              <TouchableOpacity
                key={project.id}
                style={styles.card}
                onPress={() => openProject(project)}
              >
                <View style={styles.projHeaderRow}>
                  <View style={styles.projBadge}>
                    <Text style={styles.projBadgeText}>
                      {(project.name[0] || 'P').toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.projName}>{project.name}</Text>
                    <Text style={styles.projClient}>
                      {project.clientName || 'No Client'}
                    </Text>
                    {project.leadName ? (() => {
                      const resolvedPhoto =
                        project.leadPhotoUrl ||
                        staffUsers.find(
                          (u) =>
                            u.displayName?.toLowerCase() === project.leadName?.toLowerCase() ||
                            u.email?.toLowerCase() === project.leadName?.toLowerCase()
                        )?.photoURL ||
                        null;
                      return (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                        {resolvedPhoto ? (
                          <Image
                            source={{ uri: resolvedPhoto }}
                            style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: Colors.green }}
                          />
                        ) : (
                          <View
                            style={{
                              width: 42,
                              height: 42,
                              borderRadius: 21,
                              backgroundColor: Colors.mintBg,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 14, fontWeight: '800', color: Colors.forest }}>
                              {project.leadName[0]?.toUpperCase() || 'L'}
                            </Text>
                          </View>
                        )}
                        <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.forest }} numberOfLines={1}>
                          Lead: {project.leadName}
                        </Text>
                      </View>
                      );
                    })() : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    {project.isScheduledToday ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          backgroundColor: '#D1FAE5',
                          borderRadius: 20,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                        }}
                      >
                        <View
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: '#10B981',
                          }}
                        />
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: '800',
                            color: '#065F46',
                          }}
                        >
                          Progress
                        </Text>
                      </View>
                    ) : null}
                    <View style={styles.catPill}>
                      <Text style={styles.catPillText}>{project.category}</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.progressRow}>
                  <ProgressBar percent={project.progressPercent} height={7} />
                  <Text style={styles.pctText}>{project.progressPercent}%</Text>
                </View>

                <View style={styles.cardFooter}>
                  <Text style={styles.metaText}>
                    {project.workScopes.length} scopes • {totalTasks} tasks •{' '}
                    {project.groupWorkLogs.length} logs
                  </Text>
                  <TouchableOpacity
                    style={styles.outlineBtn}
                    onPress={() => setLogTarget(project)}
                  >
                    <Ionicons name="add" size={14} color={Colors.forest} />
                    <Text style={styles.outlineBtnText}>Daily Task</Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {logTarget && (
        <DailyTaskModal
          project={logTarget}
          currentUser={currentUser}
          staffUsers={staffUsers}
          isBusy={isBusy}
          onClose={() => setLogTarget(null)}
          onSubmit={(date, timeIn, timeOut, hours, staff, entries) => {
            onLogWork(logTarget.id, date, timeIn, timeOut, hours, staff, entries);
            setLogTarget(null);
          }}
        />
      )}
    </View>
  );
}

function DeliverableRow({ task, first }: { task: ProjectTaskItem; first: boolean }) {
  const isDone = task.status.toLowerCase() === 'done';
  const targetQty = task.quantity && task.quantity > 0 ? task.quantity : 1;
  const doneQty =
    task.quantity && task.quantity > 0 ? Math.max(0, task.quantityDone || 0) : isDone ? 1 : 0;
  const pct =
    task.quantity && task.quantity > 0
      ? Math.min(100, Math.max(0, Math.round((doneQty / targetQty) * 100)))
      : isDone
        ? 100
        : task.status.toLowerCase() === 'in progress'
          ? 50
          : 0;

  return (
    <View style={[styles.delivRow, !first && styles.delivBorder]}>
      <View style={styles.delivTop}>
        <Text style={styles.delivName} numberOfLines={2}>
          {task.name}
        </Text>
        <StatusPill status={task.status} />
      </View>
      <View style={styles.delivBottom}>
        <Text style={styles.delivQty}>
          <Text style={{ color: '#15803D', fontWeight: '800' }}>{doneQty}</Text> / {targetQty}
        </Text>
        <Text style={styles.delivDate} numberOfLines={1}>
          •  {formatDueDatePretty(task.dueDate)}
        </Text>
        <View style={styles.delivProg}>
          <ProgressBar percent={pct} height={6} />
          <View style={styles.pctPillSm}>
            <Text style={styles.pctPillSmText}>{pct}%</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function DailyTaskModal({
  project,
  currentUser,
  staffUsers,
  isBusy,
  onClose,
  onSubmit,
}: {
  project: ProjectItem;
  currentUser: UserSession;
  staffUsers: StaffUser[];
  isBusy: boolean;
  onClose: () => void;
  onSubmit: (
    date: string,
    timeIn: string,
    timeOut: string,
    hours: number,
    staff: StaffUser[],
    entries: DailyTaskLogEntry[]
  ) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [timeIn, setTimeIn] = useState('09:00');
  const [timeOut, setTimeOut] = useState('17:00');
  const [selectedScopeId, setSelectedScopeId] = useState(project.workScopes[0]?.id || '');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [qtyText, setQtyText] = useState('1');
  const [note, setNote] = useState('');
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([currentUser.uid]);

  const scope = project.workScopes.find((s) => s.id === selectedScopeId);
  const hours = calcHours(timeIn, timeOut);

  const toggleStaff = (uid: string) => {
    setSelectedStaffIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSave = () => {
    if (!selectedScopeId || !selectedTaskId) {
      Alert.alert('Missing Task', 'Please select a work scope and task.');
      return;
    }
    const staffList = staffUsers.filter((s) => selectedStaffIds.includes(s.uid));
    onSubmit(date, timeIn, timeOut, hours, staffList, [
      {
        workScopeId: selectedScopeId,
        taskId: selectedTaskId,
        quantityDone: parseInt(qtyText, 10) || 0,
        logStatus: 'Complete',
        showAgainInList: false,
        note: note.trim() || null,
      },
    ]);
  };

  return (
    <CrestModalShell
      visible
      onClose={onClose}
      title="Daily Task Log"
      subtitle={project.name}
      icon="document-text-outline"
      footer={
        <CrestModalFooter
          cancelLabel="Cancel"
          onCancel={onClose}
          confirmLabel="Save Daily Log"
          confirmDisabled={isBusy}
          onConfirm={handleSave}
        />
      }
    >
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <DatePickerField
                label="Date"
                value={date}
                onChange={setDate}
                style={{ flex: 1 }}
              />
              <View style={{ width: 88 }}>
                <Text style={styles.fieldLabel}>Hours</Text>
                <View style={styles.readonlyBox}>
                  <Text style={styles.readonlyText}>{hours}h</Text>
                </View>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TimePickerField
                label="Time In"
                value={timeIn}
                onChange={setTimeIn}
                style={{ flex: 1 }}
              />
              <TimePickerField
                label="Time Out"
                value={timeOut}
                onChange={setTimeOut}
                style={{ flex: 1 }}
              />
            </View>

            <Text style={styles.fieldLabel}>Work Scope</Text>
            <View style={styles.chipWrap}>
              {project.workScopes.map((ws) => (
                <TouchableOpacity
                  key={ws.id}
                  style={[styles.chip, selectedScopeId === ws.id && styles.chipActive]}
                  onPress={() => {
                    setSelectedScopeId(ws.id);
                    setSelectedTaskId('');
                  }}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selectedScopeId === ws.id && styles.chipTextActive,
                    ]}
                  >
                    {ws.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Task</Text>
            <View style={styles.chipWrap}>
              {(scope?.tasks || [])
                .filter((t) => t.status.toLowerCase() !== 'done')
                .map((tk) => (
                  <TouchableOpacity
                    key={tk.id}
                    style={[styles.chip, selectedTaskId === tk.id && styles.chipActive]}
                    onPress={() => setSelectedTaskId(tk.id)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selectedTaskId === tk.id && styles.chipTextActive,
                      ]}
                    >
                      {tk.name}
                    </Text>
                  </TouchableOpacity>
                ))}
            </View>

            <Text style={styles.fieldLabel}>Quantity Done</Text>
            <TextInput
              style={styles.fieldInput}
              value={qtyText}
              onChangeText={setQtyText}
              keyboardType="numeric"
            />

            <Text style={styles.fieldLabel}>Technical Staff ({selectedStaffIds.length})</Text>
            <View style={styles.chipWrap}>
              {staffUsers.slice(0, 15).map((st) => {
                const active = selectedStaffIds.includes(st.uid);
                return (
                  <TouchableOpacity
                    key={st.uid}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => toggleStaff(st.uid)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {st.displayName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Note (Optional)</Text>
            <TextInput
              style={styles.fieldInput}
              value={note}
              onChangeText={setNote}
              placeholder="Work summary..."
            />
    </CrestModalShell>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: 14, gap: 12, paddingBottom: 28 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13, color: Colors.text },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 10,
  },
  projHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  projBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Colors.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  projBadgeText: { color: '#FFF', fontWeight: '800', fontSize: 15 },
  projName: { fontSize: 15, fontWeight: '800', color: Colors.text },
  projClient: { fontSize: 12, color: Colors.textMuted },
  catPill: {
    backgroundColor: Colors.mintBg,
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  catPillText: { fontSize: 10, fontWeight: '800', color: Colors.forest },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pctText: { fontSize: 12, fontWeight: '800', color: Colors.forest },
  pctPill: {
    backgroundColor: Colors.mintBg,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pctPillText: { fontSize: 11, fontWeight: '800', color: Colors.forest },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaText: { fontSize: 11, color: Colors.textMuted },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: Colors.green,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  outlineBtnText: { fontSize: 12, fontWeight: '700', color: Colors.forest },
  detailTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6 },
  backText: { fontSize: 14, fontWeight: '700', color: Colors.forest },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.green,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  primaryBtnText: { color: '#FFF', fontWeight: '800', fontSize: 12 },
  scopeHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  scopeHeading: { fontSize: 18, fontWeight: '800', color: Colors.text },
  scopeTableCard: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    overflow: 'hidden',
  },
  scopeHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.mintHeader,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  th: { fontSize: 10, fontWeight: '800', color: Colors.forest },
  thSm: { fontSize: 9, fontWeight: '800', color: Colors.forest },
  scopeDivider: { height: 1, backgroundColor: '#E5EFE9' },
  scopeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  scopeNo: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary, marginLeft: 2 },
  scopeName: { fontSize: 13, fontWeight: '700', color: Colors.text },
  scopeDesc: { fontSize: 11, color: '#9CA3AF', marginTop: 1 },
  scopeTaskCount: { width: 52, textAlign: 'right', fontSize: 11, fontWeight: '700', color: Colors.text },
  scopeProgWrap: {
    width: 92,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 8,
  },
  pctPillSm: {
    backgroundColor: Colors.mintBg,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  pctPillSmText: { fontSize: 10, fontWeight: '800', color: Colors.forest },
  breakdownWrap: {
    backgroundColor: Colors.mintSoft,
    padding: 10,
    gap: 8,
  },
  breakdownTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: 0.4,
    paddingHorizontal: 4,
  },
  breakdownInner: {
    backgroundColor: Colors.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5EFE9',
    overflow: 'hidden',
  },
  breakdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#EEF6F1',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  delivRow: { paddingHorizontal: 10, paddingVertical: 10, gap: 6 },
  delivBorder: { borderTopWidth: 1, borderTopColor: '#F1F5F3' },
  delivTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  delivName: { flex: 1, fontSize: 13, fontWeight: '700', color: Colors.text },
  delivBottom: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  delivQty: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  delivDate: { flex: 1, fontSize: 11, color: Colors.textMuted },
  delivProg: { width: 100, flexDirection: 'row', alignItems: 'center', gap: 5 },
  emptyInline: { padding: 14, fontSize: 12, color: Colors.textMuted, textAlign: 'center' },
  logsTitle: { fontSize: 13, fontWeight: '800', color: Colors.forest },
  logRowBorder: { borderTopWidth: 1, borderTopColor: '#F3F4F6', paddingTop: 8 },
  logDate: { fontSize: 12, fontWeight: '700', color: Colors.text },
  logUsers: { fontSize: 11, color: Colors.forest, fontWeight: '600' },
  logTasks: { fontSize: 11, color: Colors.textMuted },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: { backgroundColor: '#FFF', borderRadius: 18, overflow: 'hidden' },
  modalHeader: { backgroundColor: Colors.mintBg, padding: 14 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: Colors.forest },
  modalSub: { fontSize: 12, color: Colors.textSecondary },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary, marginBottom: 4 },
  fieldInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
    color: Colors.text,
  },
  readonlyBox: {
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  readonlyText: { fontSize: 13, fontWeight: '800', color: Colors.forest },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFF',
  },
  chipActive: { backgroundColor: Colors.mintBg, borderColor: Colors.green },
  chipText: { fontSize: 11, color: Colors.textSecondary, fontWeight: '600' },
  chipTextActive: { color: Colors.forest, fontWeight: '800' },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9 },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: Colors.textMuted },
});
