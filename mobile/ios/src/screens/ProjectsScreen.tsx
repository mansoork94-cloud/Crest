import React, { useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { useResponsive } from '../utils/responsive';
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

function formatHoursHHMM(hours: number): string {
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function isProjectStaffRole(role: string): boolean {
  return String(role || '')
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() === 'project staff';
}

interface DailyTaskRowState {
  localId: string;
  workScopeId: string;
  taskId: string;
  quantityDoneText: string;
  logStatus: 'Complete' | 'Incomplete';
  showAgainInList: boolean;
  hasNote: boolean;
  note: string;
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
  const { isTablet, horizontalPadding, cardGap } = useResponsive();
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
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding, gap: cardGap }]}
        >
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
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding, gap: cardGap }]}
      >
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
          <View style={isTablet ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } : { gap: 10 }}>
          {filtered.map((project) => {
            const totalTasks = project.workScopes.reduce((s, w) => s + w.tasks.length, 0);
            return (
              <TouchableOpacity
                key={project.id}
                style={[styles.card, isTablet && { width: '48.8%', flexGrow: 1, minWidth: 320 }]}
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
          })}
          </View>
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

const DEEP_FOREST = '#1D442D';
const SOFT_INPUT_BG = '#F8FBF9';
const EMERALD_BORDER = '#C7E6D3';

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

  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>(() => {
    const roleLower = (currentUser.role || '').toLowerCase();
    const isAdmin = roleLower === 'admin' || roleLower === 'administrator';
    return !isAdmin && currentUser.uid ? [currentUser.uid] : [];
  });
  const [staffDropdownOpen, setStaffDropdownOpen] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');

  const [rows, setRows] = useState<DailyTaskRowState[]>([
    {
      localId: 'row-0',
      workScopeId: '',
      taskId: '',
      quantityDoneText: '',
      logStatus: 'Complete',
      showAgainInList: false,
      hasNote: false,
      note: '',
    },
  ]);

  const [quickPickScopeId, setQuickPickScopeId] = useState<string>('');
  const [quickPickSearch, setQuickPickSearch] = useState('');
  const [quickPickTaskIds, setQuickPickTaskIds] = useState<string[]>([]);
  const [openScopeMenuKey, setOpenScopeMenuKey] = useState<string | null>(null);
  const [openTaskMenuRowId, setOpenTaskMenuRowId] = useState<string | null>(null);
  const [openStatusMenuRowId, setOpenStatusMenuRowId] = useState<string | null>(null);
  const [addScopeOpen, setAddScopeOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const hours = useMemo(() => calcHours(timeIn, timeOut), [timeIn, timeOut]);

  const staffByUid = useMemo(() => {
    const map = new Map<string, StaffUser>();
    staffUsers.forEach((u) => map.set(u.uid, u));
    if (currentUser.uid && !map.has(currentUser.uid)) {
      map.set(currentUser.uid, {
        uid: currentUser.uid,
        displayName: currentUser.displayName,
        email: currentUser.email,
        role: currentUser.role,
        photoURL: currentUser.photoURL,
      });
    }
    return map;
  }, [staffUsers, currentUser]);

  const projectStaffOnly = useMemo(() => {
    const list = staffUsers.filter((u) => isProjectStaffRole(u.role));
    if (
      currentUser.uid &&
      isProjectStaffRole(currentUser.role) &&
      !list.some((u) => u.uid === currentUser.uid)
    ) {
      list.unshift({
        uid: currentUser.uid,
        displayName: currentUser.displayName,
        email: currentUser.email,
        role: currentUser.role,
        photoURL: currentUser.photoURL,
      });
    }
    return list.sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [staffUsers, currentUser]);

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return projectStaffOnly;
    return projectStaffOnly.filter(
      (u) =>
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
    );
  }, [projectStaffOnly, staffSearch]);

  const allTasksById = useMemo(() => {
    const map = new Map<string, ProjectTaskItem>();
    project.workScopes.forEach((ws) => {
      ws.tasks.forEach((t) => map.set(t.id, t));
    });
    return map;
  }, [project.workScopes]);

  const taskToScopeMap = useMemo(() => {
    const map = new Map<string, { scopeId: string; scopeName: string }>();
    project.workScopes.forEach((ws) => {
      ws.tasks.forEach((t) => map.set(t.id, { scopeId: ws.id, scopeName: ws.name }));
    });
    return map;
  }, [project.workScopes]);

  const getTaskRemainingQty = (
    task: ProjectTaskItem | undefined,
    excludeLocalId?: string,
    taskList: DailyTaskRowState[] = rows
  ): number => {
    if (!task) return 0;
    const total = task.quantity ?? 0;
    const doneOutside = task.quantityDone ?? 0;
    const otherInForm = taskList
      .filter((r) => r.localId !== excludeLocalId && r.taskId === task.id && r.logStatus === 'Complete')
      .reduce((sum, r) => sum + (parseInt(r.quantityDoneText, 10) || 0), 0);
    return Math.max(0, total - doneOutside - otherInForm);
  };

  const selectedLockedTaskIds = useMemo(
    () => new Set(rows.filter((r) => !r.showAgainInList && r.taskId).map((r) => r.taskId)),
    [rows]
  );

  const scopeSummaries = useMemo(
    () =>
      project.workScopes.map((ws) => {
        const openTasks = ws.tasks.filter(
          (t) => t.status.toLowerCase() !== 'done' && !selectedLockedTaskIds.has(t.id)
        );
        return { id: ws.id, name: ws.name, openCount: openTasks.length, openTasks };
      }),
    [project.workScopes, selectedLockedTaskIds]
  );

  const allOpenTasks = useMemo(
    () =>
      scopeSummaries.flatMap((s) =>
        s.openTasks.map((task) => ({ scopeId: s.id, scopeName: s.name, task }))
      ),
    [scopeSummaries]
  );

  const quickPickScope = useMemo(
    () =>
      quickPickScopeId && quickPickScopeId !== 'ALL'
        ? scopeSummaries.find((s) => s.id === quickPickScopeId) || null
        : null,
    [scopeSummaries, quickPickScopeId]
  );

  const filteredQuickPickTasks = useMemo(() => {
    if (!quickPickScopeId) return [];
    const base =
      quickPickScopeId === 'ALL'
        ? allOpenTasks
        : (quickPickScope?.openTasks || []).map((task) => ({
            scopeId: quickPickScope!.id,
            scopeName: quickPickScope!.name,
            task,
          }));
    const q = quickPickSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.task.name.toLowerCase().includes(q) ||
        item.scopeName.toLowerCase().includes(q)
    );
  }, [quickPickScopeId, quickPickScope, allOpenTasks, quickPickSearch]);

  const groupedSections = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, DailyTaskRowState[]>();
    rows.forEach((r) => {
      const key = r.workScopeId || '__unassigned__';
      if (!map.has(key)) {
        order.push(key);
        map.set(key, []);
      }
      map.get(key)!.push(r);
    });
    return order.map((key) => {
      const scopeId = key === '__unassigned__' ? '' : key;
      const scopeObj = scopeId ? project.workScopes.find((ws) => ws.id === scopeId) : null;
      return {
        key,
        scopeId,
        scopeName: scopeObj?.name || 'Choose Scope...',
        rows: map.get(key) || [],
      };
    });
  }, [rows, project.workScopes]);

  const activeScopeIds = useMemo(
    () => new Set(rows.map((r) => r.workScopeId).filter(Boolean)),
    [rows]
  );
  const addedTaskCount = useMemo(() => rows.filter((r) => r.taskId).length, [rows]);

  const toggleStaff = (uid: string) => {
    setSelectedStaffIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const makeEmptyRow = (scopeId: string, suffix: string): DailyTaskRowState => ({
    localId: `row-${Date.now()}-${suffix}-${Math.random().toString(36).slice(2, 6)}`,
    workScopeId: scopeId,
    taskId: '',
    quantityDoneText: '',
    logStatus: 'Complete',
    showAgainInList: false,
    hasNote: false,
    note: '',
  });

  const handleBulkAddTasks = (scopeId: string, taskIds: string[]) => {
    if (taskIds.length === 0) return;
    setRows((current) => {
      const next = current.filter((r) => Boolean(r.taskId));
      taskIds.forEach((tid, idx) => {
        const taskObj = allTasksById.get(tid);
        if (!taskObj) return;
        const resolvedScopeId = scopeId === 'ALL' ? taskToScopeMap.get(tid)?.scopeId || '' : scopeId;
        if (!resolvedScopeId) return;
        const remain = getTaskRemainingQty(taskObj, undefined, next);
        next.push({
          localId: `row-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          workScopeId: resolvedScopeId,
          taskId: tid,
          quantityDoneText: remain > 0 ? String(remain) : '',
          logStatus: 'Complete',
          showAgainInList: false,
          hasNote: false,
          note: '',
        });
      });
      return next.length > 0 ? next : current;
    });
    setQuickPickTaskIds([]);
    setQuickPickSearch('');
  };

  const handleFillAllRemaining = () => {
    setRows((current) => {
      const next = [...current];
      for (let i = 0; i < next.length; i++) {
        const row = next[i];
        if (!row.taskId) continue;
        const taskObj = allTasksById.get(row.taskId);
        if (!taskObj) continue;
        const remain = getTaskRemainingQty(taskObj, row.localId, next);
        next[i] = {
          ...row,
          quantityDoneText: remain > 0 ? String(remain) : '',
          logStatus: 'Complete',
        };
      }
      return next;
    });
  };

  const handleAddTaskToScope = (scopeId: string) => {
    setRows((prev) => [...prev, makeEmptyRow(scopeId, String(prev.length))]);
  };

  const handleAddScopeGroup = (scopeId: string) => {
    setRows((prev) => {
      const cleaned = prev.filter((r) => Boolean(r.taskId || r.workScopeId));
      return [...cleaned, makeEmptyRow(scopeId, String(cleaned.length))];
    });
    setAddScopeOpen(false);
  };

  const handleChangeScopeGroup = (oldScopeId: string, newScopeId: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.workScopeId === oldScopeId
          ? {
              ...r,
              workScopeId: newScopeId,
              taskId: '',
              quantityDoneText: '',
              logStatus: 'Complete',
              showAgainInList: false,
              hasNote: false,
              note: '',
            }
          : r
      )
    );
    setOpenScopeMenuKey(null);
  };

  const handleRemoveScopeGroup = (scopeId: string) => {
    setRows((prev) => {
      const remaining = prev.filter((r) => r.workScopeId !== scopeId);
      return remaining.length > 0 ? remaining : [makeEmptyRow('', '0')];
    });
  };

  const handleSave = () => {
    if (selectedStaffIds.length === 0) {
      setValidationError('Please select at least one technical staff member.');
      return;
    }
    if (rows.some((r) => !r.workScopeId || !r.taskId)) {
      setValidationError('Please select Scope and Task for every row.');
      return;
    }
    setValidationError(null);
    const staffList = selectedStaffIds
      .map((uid) => staffByUid.get(uid))
      .filter((u): u is StaffUser => Boolean(u));
    const entries: DailyTaskLogEntry[] = rows.map((r) => ({
      workScopeId: r.workScopeId,
      taskId: r.taskId,
      quantityDone: parseInt(r.quantityDoneText, 10) || 0,
      logStatus: r.logStatus,
      showAgainInList: r.showAgainInList,
      note: r.hasNote && r.note.trim() ? r.note.trim() : null,
    }));
    onSubmit(date, timeIn, timeOut, hours, staffList, entries);
  };

  const allVisibleQuickIds = filteredQuickPickTasks.map((item) => item.task.id);
  const allQuickChecked =
    allVisibleQuickIds.length > 0 && allVisibleQuickIds.every((id) => quickPickTaskIds.includes(id));

  return (
    <CrestModalShell
      visible
      onClose={onClose}
      title="Daily Task Entry"
      subtitle={project.name}
      icon="clipboard-outline"
      maxHeight="90%"
      footer={
        <CrestModalFooter
          cancelLabel="Cancel"
          onCancel={onClose}
          confirmLabel={isBusy ? 'Saving...' : 'Create Log'}
          confirmColor={DEEP_FOREST}
          confirmDisabled={isBusy}
          onConfirm={handleSave}
        />
      }
    >
      <View style={{ gap: 12 }}>
        {/* Date / Time In / Time Out + Duration Pill */}
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <DatePickerField label="Date" value={date} onChange={setDate} style={{ flex: 1.15 }} />
            <TimePickerField label="Time In" value={timeIn} onChange={setTimeIn} style={{ flex: 1 }} />
            <TimePickerField label="Time Out" value={timeOut} onChange={setTimeOut} style={{ flex: 1 }} />
          </View>
          <View style={styles.durationPill}>
            <Ionicons name="time-outline" size={13} color={Colors.forest} />
            <Text style={styles.durationPillText}>Duration: {formatHoursHHMM(hours)} hrs</Text>
          </View>
        </View>

        {/* Technical Staff with removable chips + inline searchable picker */}
        <View style={{ gap: 5 }}>
          <Text style={styles.dtLabelMuted}>Technical Staff</Text>
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.staffTrigger}
            onPress={() => {
              setStaffDropdownOpen((open) => {
                if (open) setStaffSearch('');
                return !open;
              });
            }}
          >
            {selectedStaffIds.length === 0 ? (
              <Text style={{ fontSize: 12, color: '#9CA3AF', flex: 1 }}>Select technical staff</Text>
            ) : (
              <View style={styles.chipWrapFlex}>
                {selectedStaffIds.map((uid) => {
                  const label = staffByUid.get(uid)?.displayName || uid;
                  return (
                    <View key={uid} style={styles.staffChip}>
                      <Text style={styles.staffChipText} numberOfLines={1}>
                        {label}
                      </Text>
                      <TouchableOpacity
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        onPress={() => toggleStaff(uid)}
                      >
                        <Ionicons name="close" size={13} color={Colors.forest} />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            )}
            <Ionicons
              name={staffDropdownOpen ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={Colors.textMuted}
              style={{ marginLeft: 6 }}
            />
          </TouchableOpacity>

          {staffDropdownOpen && (
            <View style={styles.inlineDropdown}>
              <View style={styles.inlineSearchBox}>
                <Ionicons name="search-outline" size={15} color={Colors.textMuted} />
                <TextInput
                  style={styles.inlineSearchInput}
                  value={staffSearch}
                  onChangeText={setStaffSearch}
                  placeholder="Search project staff..."
                  placeholderTextColor="#9CA3AF"
                />
                {staffSearch.length > 0 && (
                  <TouchableOpacity onPress={() => setStaffSearch('')}>
                    <Ionicons name="close-circle" size={15} color="#9CA3AF" />
                  </TouchableOpacity>
                )}
              </View>
              <ScrollView style={{ maxHeight: 190 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {filteredStaff.length === 0 ? (
                  <Text style={styles.inlineEmptyText}>
                    {projectStaffOnly.length === 0
                      ? 'No project staff users found.'
                      : 'No matching project staff found.'}
                  </Text>
                ) : (
                  filteredStaff.map((st) => {
                    const checked = selectedStaffIds.includes(st.uid);
                    return (
                      <TouchableOpacity
                        key={st.uid}
                        style={[styles.staffOptionRow, checked && styles.staffOptionRowChecked]}
                        onPress={() => toggleStaff(st.uid)}
                      >
                        <Ionicons
                          name={checked ? 'checkbox' : 'square-outline'}
                          size={18}
                          color={checked ? DEEP_FOREST : Colors.green}
                        />
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[styles.staffOptionName, checked && { color: DEEP_FOREST, fontWeight: '700' }]}
                            numberOfLines={1}
                          >
                            {st.displayName}
                          </Text>
                          {st.email && st.email !== st.displayName ? (
                            <Text style={styles.staffOptionEmail} numberOfLines={1}>
                              {st.email}
                            </Text>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            </View>
          )}
        </View>

        {/* TASKS Header + count badge + Fill Remaining */}
        <View style={styles.tasksHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={styles.tasksHeading}>TASKS</Text>
            <View style={styles.addedBadge}>
              <Text style={styles.addedBadgeText}>{addedTaskCount} added</Text>
            </View>
          </View>
          {addedTaskCount > 0 && (
            <TouchableOpacity style={styles.fillRemainBtn} onPress={handleFillAllRemaining}>
              <Ionicons name="sparkles-outline" size={13} color={Colors.green} />
              <Text style={styles.fillRemainText}>Fill Remaining</Text>
            </TouchableOpacity>
          )}
        </View>

        {project.workScopes.length === 0 && (
          <View style={styles.warnBox}>
            <Text style={styles.warnBoxText}>This project has no work scopes/tasks defined yet.</Text>
          </View>
        )}

        {/* Quick Pick Bar (unselected by default) */}
        {allOpenTasks.length > 0 && (
          <View style={styles.quickPickBox}>
            <View style={styles.quickPickPills}>
              <View style={styles.quickPickLabelWrap}>
                <Ionicons name="list-outline" size={14} color={Colors.green} />
                <Text style={styles.quickPickLabel}>QUICK PICK:</Text>
              </View>

              <TouchableOpacity
                style={[styles.qpPill, quickPickScopeId === 'ALL' && styles.qpPillActive]}
                onPress={() => {
                  setQuickPickScopeId((prev) => (prev === 'ALL' ? '' : 'ALL'));
                  setQuickPickTaskIds([]);
                  setQuickPickSearch('');
                }}
              >
                <Text style={[styles.qpPillText, quickPickScopeId === 'ALL' && styles.qpPillTextActive]}>
                  All Scopes
                </Text>
                <View style={[styles.qpCount, quickPickScopeId === 'ALL' && styles.qpCountActive]}>
                  <Text style={[styles.qpCountText, quickPickScopeId === 'ALL' && { color: '#FFF' }]}>
                    {allOpenTasks.length}
                  </Text>
                </View>
              </TouchableOpacity>

              {scopeSummaries
                .filter((s) => s.openCount > 0)
                .map((s) => {
                  const active = quickPickScopeId === s.id;
                  return (
                    <TouchableOpacity
                      key={s.id}
                      style={[styles.qpPill, active && styles.qpPillActive]}
                      onPress={() => {
                        setQuickPickScopeId(active ? '' : s.id);
                        setQuickPickTaskIds([]);
                        setQuickPickSearch('');
                      }}
                    >
                      <Text style={[styles.qpPillText, active && styles.qpPillTextActive]} numberOfLines={1}>
                        {s.name}
                      </Text>
                      <View style={[styles.qpCount, active && styles.qpCountActive]}>
                        <Text style={[styles.qpCountText, active && { color: '#FFF' }]}>{s.openCount}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
            </View>

            {quickPickScopeId !== '' && (
              <View style={styles.qpPanel}>
                <View style={styles.inlineSearchBox}>
                  <Ionicons name="search-outline" size={14} color={Colors.textMuted} />
                  <TextInput
                    style={styles.inlineSearchInput}
                    value={quickPickSearch}
                    onChangeText={setQuickPickSearch}
                    placeholder={
                      quickPickScope ? `Search ${quickPickScope.name} tasks...` : 'Search tasks across all scopes...'
                    }
                    placeholderTextColor="#9CA3AF"
                  />
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity
                    style={styles.qpSelectAllBtn}
                    onPress={() => setQuickPickTaskIds(allQuickChecked ? [] : allVisibleQuickIds)}
                  >
                    <Ionicons name="checkbox-outline" size={13} color={Colors.green} />
                    <Text style={styles.qpSelectAllText}>
                      {allQuickChecked ? 'Unselect All' : `Select All (${filteredQuickPickTasks.length})`}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.qpAddBtn, quickPickTaskIds.length === 0 && { opacity: 0.5 }]}
                    disabled={quickPickTaskIds.length === 0}
                    onPress={() => handleBulkAddTasks(quickPickScopeId, quickPickTaskIds)}
                  >
                    <Ionicons name="checkmark" size={13} color="#FFF" />
                    <Text style={styles.qpAddBtnText}>Add Selected ({quickPickTaskIds.length})</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.qpCloseBtn}
                    onPress={() => {
                      setQuickPickScopeId('');
                      setQuickPickTaskIds([]);
                      setQuickPickSearch('');
                    }}
                  >
                    <Ionicons name="close" size={16} color={Colors.textMuted} />
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ maxHeight: 170 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                  {filteredQuickPickTasks.length === 0 ? (
                    <Text style={styles.inlineEmptyText}>No matching open tasks.</Text>
                  ) : (
                    <View style={{ gap: 5 }}>
                      {filteredQuickPickTasks.map(({ scopeName, task }) => {
                        const checked = quickPickTaskIds.includes(task.id);
                        const rem = getTaskRemainingQty(task);
                        return (
                          <TouchableOpacity
                            key={task.id}
                            style={[styles.qpTaskRow, checked && styles.qpTaskRowChecked]}
                            onPress={() =>
                              setQuickPickTaskIds((prev) =>
                                prev.includes(task.id) ? prev.filter((id) => id !== task.id) : [...prev, task.id]
                              )
                            }
                          >
                            <Ionicons
                              name={checked ? 'checkbox' : 'square-outline'}
                              size={16}
                              color={checked ? DEEP_FOREST : Colors.green}
                            />
                            <View style={{ flex: 1 }}>
                              <Text
                                style={[styles.qpTaskName, checked && { color: DEEP_FOREST, fontWeight: '700' }]}
                                numberOfLines={1}
                              >
                                {task.name}
                              </Text>
                              {quickPickScopeId === 'ALL' && (
                                <Text style={styles.qpTaskScope} numberOfLines={1}>
                                  {scopeName.toUpperCase()}
                                </Text>
                              )}
                            </View>
                            <View style={styles.remMiniBadge}>
                              <Text style={styles.remMiniText}>Rem: {rem}</Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </ScrollView>
              </View>
            )}
          </View>
        )}

        {/* Grouped Scope Cards */}
        <View style={{ gap: 10 }}>
          {groupedSections.map((section) => {
            const sectionTaskCount = section.rows.filter((r) => r.taskId).length;
            const sectionQtyTotal = section.rows.reduce(
              (sum, r) => sum + (parseInt(r.quantityDoneText, 10) || 0),
              0
            );
            const canRemoveSection = groupedSections.length > 1 || Boolean(section.scopeId);
            const summary = section.scopeId ? scopeSummaries.find((s) => s.id === section.scopeId) : null;
            const remainingInScope = summary?.openCount || 0;
            const scopeMenuOpen = openScopeMenuKey === section.key;

            return (
              <View key={section.key} style={styles.scopeGroupCard}>
                <View style={styles.scopeGroupHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={styles.scopeFolderIcon}>
                      <Ionicons name="folder" size={14} color="#FFF" />
                    </View>
                    <TouchableOpacity
                      style={styles.scopeSelectBtn}
                      onPress={() => setOpenScopeMenuKey(scopeMenuOpen ? null : section.key)}
                    >
                      <Text
                        style={[
                          styles.scopeSelectText,
                          !section.scopeId && { color: Colors.textSecondary, fontWeight: '600' },
                        ]}
                        numberOfLines={1}
                      >
                        {section.scopeName}
                      </Text>
                      <Ionicons name="chevron-down" size={15} color={Colors.textMuted} />
                    </TouchableOpacity>
                    <View style={styles.scopeCountPill}>
                      <Text style={styles.scopeCountText}>
                        {sectionTaskCount} {sectionTaskCount === 1 ? 'task' : 'tasks'}
                        {sectionQtyTotal > 0 ? ` • ${sectionQtyTotal} qty` : ''}
                      </Text>
                    </View>
                    {canRemoveSection && (
                      <TouchableOpacity
                        style={{ padding: 4 }}
                        onPress={() => handleRemoveScopeGroup(section.scopeId)}
                      >
                        <Ionicons name="trash-outline" size={16} color="#EF4444" />
                      </TouchableOpacity>
                    )}
                  </View>

                  {section.scopeId !== '' && (
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 6 }}>
                      {remainingInScope > 0 && (
                        <TouchableOpacity
                          style={styles.addAllBtn}
                          onPress={() =>
                            handleBulkAddTasks(
                              section.scopeId,
                              (summary?.openTasks || []).map((t) => t.id)
                            )
                          }
                        >
                          <Ionicons name="checkbox-outline" size={12} color={Colors.green} />
                          <Text style={styles.addAllBtnText}>Add All ({remainingInScope})</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={styles.addTaskBtn}
                        onPress={() => handleAddTaskToScope(section.scopeId)}
                      >
                        <Ionicons name="add-circle-outline" size={12} color="#FFF" />
                        <Text style={styles.addTaskBtnText}>Add Task</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {scopeMenuOpen && (
                    <View style={styles.inlineDropdown}>
                      <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
                        {project.workScopes.map((ws) => {
                          const usedElsewhere = ws.id !== section.scopeId && activeScopeIds.has(ws.id);
                          const isCurrent = ws.id === section.scopeId;
                          return (
                            <TouchableOpacity
                              key={ws.id}
                              disabled={usedElsewhere}
                              style={[
                                styles.inlineMenuItem,
                                isCurrent && styles.inlineMenuItemActive,
                                usedElsewhere && { opacity: 0.45 },
                              ]}
                              onPress={() => handleChangeScopeGroup(section.scopeId, ws.id)}
                            >
                              <Text
                                style={[
                                  styles.inlineMenuItemText,
                                  isCurrent && { color: DEEP_FOREST, fontWeight: '700' },
                                ]}
                              >
                                {ws.name}
                                {usedElsewhere ? ' (added below)' : ''}
                              </Text>
                              {isCurrent && <Ionicons name="checkmark" size={15} color={DEEP_FOREST} />}
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </View>
                  )}
                </View>

                {/* Task Rows */}
                {section.rows.map((row, rIdx) => {
                  const selectedTask = row.taskId ? allTasksById.get(row.taskId) : undefined;
                  const totalQty = selectedTask?.quantity;
                  const remainQty = getTaskRemainingQty(selectedTask, row.localId, rows);
                  const otherSelectedIds = new Set(
                    rows
                      .filter((r) => r.localId !== row.localId && !r.showAgainInList && r.taskId)
                      .map((r) => r.taskId)
                  );
                  const availableTasks = section.scopeId
                    ? (project.workScopes.find((ws) => ws.id === section.scopeId)?.tasks || [])
                        .filter((t) => !otherSelectedIds.has(t.id) && t.status.toLowerCase() !== 'done')
                        .map((task) => ({ scopeId: section.scopeId, scopeName: section.scopeName, task }))
                    : project.workScopes.flatMap((ws) =>
                        ws.tasks
                          .filter((t) => !otherSelectedIds.has(t.id) && t.status.toLowerCase() !== 'done')
                          .map((task) => ({ scopeId: ws.id, scopeName: ws.name, task }))
                      );

                  const taskMenuOpen = openTaskMenuRowId === row.localId;
                  const statusMenuOpen = openStatusMenuRowId === row.localId;

                  return (
                    <View
                      key={row.localId}
                      style={[styles.taskRowWrap, rIdx > 0 && { borderTopWidth: 1, borderTopColor: '#F1F5F3' }]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={styles.colLabel}>TASK</Text>
                          <TouchableOpacity
                            style={styles.taskSelectBtn}
                            onPress={() => setOpenTaskMenuRowId(taskMenuOpen ? null : row.localId)}
                          >
                            <Text
                              style={[styles.taskSelectText, !selectedTask && { color: '#9CA3AF' }]}
                              numberOfLines={1}
                            >
                              {selectedTask?.name ||
                                (section.scopeId
                                  ? `Select task in ${section.scopeName}...`
                                  : 'Pick any task (auto-fills scope)')}
                            </Text>
                            <Ionicons name="chevron-down" size={15} color={Colors.textMuted} />
                          </TouchableOpacity>
                        </View>
                        <TouchableOpacity
                          disabled={rows.length <= 1}
                          style={{ padding: 6, marginBottom: 2, opacity: rows.length <= 1 ? 0.35 : 1 }}
                          onPress={() => setRows((prev) => prev.filter((r) => r.localId !== row.localId))}
                        >
                          <Ionicons name="trash-outline" size={16} color="#EF4444" />
                        </TouchableOpacity>
                      </View>

                      {taskMenuOpen && (
                        <View style={styles.inlineDropdown}>
                          <ScrollView style={{ maxHeight: 190 }} nestedScrollEnabled>
                            {availableTasks.length === 0 ? (
                              <Text style={styles.inlineEmptyText}>No open tasks available.</Text>
                            ) : (
                              availableTasks.map(({ scopeId, scopeName, task }) => {
                                const isCurrent = task.id === row.taskId;
                                return (
                                  <TouchableOpacity
                                    key={task.id}
                                    style={[styles.inlineMenuItem, isCurrent && styles.inlineMenuItemActive]}
                                    onPress={() => {
                                      const autoRemain = getTaskRemainingQty(task, row.localId, rows);
                                      setRows((prev) =>
                                        prev.map((r) =>
                                          r.localId === row.localId
                                            ? {
                                                ...r,
                                                workScopeId: scopeId,
                                                taskId: task.id,
                                                quantityDoneText: autoRemain > 0 ? String(autoRemain) : '',
                                                logStatus: 'Complete',
                                                showAgainInList: false,
                                                hasNote: false,
                                                note: '',
                                              }
                                            : r
                                        )
                                      );
                                      setOpenTaskMenuRowId(null);
                                    }}
                                  >
                                    <Text
                                      style={[
                                        styles.inlineMenuItemText,
                                        isCurrent && { color: DEEP_FOREST, fontWeight: '700' },
                                      ]}
                                    >
                                      {!section.scopeId ? `[${scopeName}] ` : ''}
                                      {task.name}
                                    </Text>
                                    {isCurrent && <Ionicons name="checkmark" size={15} color={DEEP_FOREST} />}
                                  </TouchableOpacity>
                                );
                              })
                            )}
                          </ScrollView>
                        </View>
                      )}

                      {/* TOTAL / REMAIN / QTY DONE */}
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={[styles.colLabel, { textAlign: 'center' }]}>TOTAL</Text>
                          <View style={styles.metricReadonly}>
                            <Text style={styles.metricReadonlyText}>{totalQty ?? ''}</Text>
                          </View>
                        </View>
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={[styles.colLabel, { textAlign: 'center' }]}>REMAIN</Text>
                          <TouchableOpacity
                            disabled={!row.taskId}
                            style={[styles.metricRemain, !row.taskId && { opacity: 0.6 }]}
                            onPress={() =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.localId === row.localId
                                    ? { ...r, quantityDoneText: remainQty > 0 ? String(remainQty) : '' }
                                    : r
                                )
                              )
                            }
                          >
                            <Text style={styles.metricRemainText}>{remainQty}</Text>
                          </TouchableOpacity>
                        </View>
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={[styles.colLabel, { textAlign: 'center' }]}>QTY DONE</Text>
                          <TextInput
                            editable={Boolean(row.taskId)}
                            value={row.quantityDoneText}
                            placeholder="0"
                            placeholderTextColor="#9CA3AF"
                            keyboardType="number-pad"
                            style={[styles.qtyInput, !row.taskId && { backgroundColor: '#F9FAFB', color: '#9CA3AF' }]}
                            onChangeText={(raw) => {
                              const digits = raw.replace(/[^0-9]/g, '').replace(/^0+/, '');
                              const parsed = parseInt(digits, 10);
                              const clamped =
                                !isNaN(parsed) &&
                                totalQty != null &&
                                row.logStatus === 'Complete' &&
                                parsed > remainQty
                                  ? remainQty > 0
                                    ? String(remainQty)
                                    : ''
                                  : digits;
                              setRows((prev) =>
                                prev.map((r) => (r.localId === row.localId ? { ...r, quantityDoneText: clamped } : r))
                              );
                            }}
                          />
                        </View>
                      </View>

                      {/* LOG STATUS / REPEAT / NOTE */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={{ flex: 1.4, gap: 3 }}>
                          <Text style={styles.colLabel}>LOG STATUS</Text>
                          <TouchableOpacity
                            disabled={!row.taskId}
                            style={[styles.taskSelectBtn, !row.taskId && { backgroundColor: '#F9FAFB' }]}
                            onPress={() => setOpenStatusMenuRowId(statusMenuOpen ? null : row.localId)}
                          >
                            <Text style={[styles.taskSelectText, !row.taskId && { color: '#9CA3AF' }]}>
                              {row.logStatus}
                            </Text>
                            <Ionicons name="chevron-down" size={14} color={Colors.textMuted} />
                          </TouchableOpacity>
                        </View>
                        <TouchableOpacity
                          disabled={!row.taskId}
                          style={styles.checkCol}
                          onPress={() =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.localId === row.localId ? { ...r, showAgainInList: !r.showAgainInList } : r
                              )
                            )
                          }
                        >
                          <Text style={styles.colLabel}>REPEAT</Text>
                          <Ionicons
                            name={row.showAgainInList ? 'checkbox' : 'square-outline'}
                            size={20}
                            color={!row.taskId ? '#D1D5DB' : row.showAgainInList ? DEEP_FOREST : Colors.green}
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          disabled={!row.taskId}
                          style={styles.checkCol}
                          onPress={() =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.localId === row.localId
                                  ? { ...r, hasNote: !r.hasNote, note: !r.hasNote ? r.note : '' }
                                  : r
                              )
                            )
                          }
                        >
                          <Text style={styles.colLabel}>NOTE</Text>
                          <Ionicons
                            name={row.hasNote ? 'checkbox' : 'square-outline'}
                            size={20}
                            color={!row.taskId ? '#D1D5DB' : row.hasNote ? DEEP_FOREST : Colors.green}
                          />
                        </TouchableOpacity>
                      </View>

                      {statusMenuOpen && (
                        <View style={styles.inlineDropdown}>
                          {(['Complete', 'Incomplete'] as const).map((st) => {
                            const isCurrent = row.logStatus === st;
                            return (
                              <TouchableOpacity
                                key={st}
                                style={[styles.inlineMenuItem, isCurrent && styles.inlineMenuItemActive]}
                                onPress={() => {
                                  setRows((prev) =>
                                    prev.map((r) => {
                                      if (r.localId !== row.localId) return r;
                                      const curQty = parseInt(r.quantityDoneText, 10) || 0;
                                      const nextQty =
                                        st === 'Complete' && totalQty != null && curQty > remainQty
                                          ? remainQty > 0
                                            ? String(remainQty)
                                            : ''
                                          : r.quantityDoneText;
                                      return { ...r, logStatus: st, quantityDoneText: nextQty };
                                    })
                                  );
                                  setOpenStatusMenuRowId(null);
                                }}
                              >
                                <Text
                                  style={[
                                    styles.inlineMenuItemText,
                                    isCurrent && { color: DEEP_FOREST, fontWeight: '700' },
                                  ]}
                                >
                                  {st}
                                </Text>
                                {isCurrent && <Ionicons name="checkmark" size={15} color={DEEP_FOREST} />}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}

                      {row.hasNote && (
                        <View style={styles.noteBox}>
                          <Ionicons name="document-text-outline" size={15} color={Colors.green} style={{ marginTop: 2 }} />
                          <TextInput
                            style={styles.noteInput}
                            value={row.note}
                            onChangeText={(txt) =>
                              setRows((prev) => prev.map((r) => (r.localId === row.localId ? { ...r, note: txt } : r)))
                            }
                            placeholder="Add a specific note for this work entry..."
                            placeholderTextColor="#9CA3AF"
                            multiline
                          />
                        </View>
                      )}
                    </View>
                  );
                })}

                {section.scopeId !== '' && (
                  <TouchableOpacity
                    style={styles.scopeCardFooter}
                    onPress={() => handleAddTaskToScope(section.scopeId)}
                  >
                    <Ionicons name="add-circle-outline" size={13} color={Colors.green} />
                    <Text style={styles.scopeCardFooterText}>Add Another Task in {section.scopeName}</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </View>

        {/* Bottom dashed "+ Add Scope" */}
        <View style={{ gap: 6 }}>
          <TouchableOpacity
            style={styles.addScopeDashedBtn}
            onPress={() => setAddScopeOpen((prev) => !prev)}
          >
            <Ionicons name="folder-open-outline" size={15} color={Colors.forest} />
            <Text style={styles.addScopeDashedText}>Add Scope</Text>
            <Ionicons
              name={addScopeOpen ? 'chevron-up' : 'chevron-down'}
              size={15}
              color={Colors.forest}
            />
          </TouchableOpacity>

          {addScopeOpen && (
            <View style={styles.inlineDropdown}>
              <Text style={styles.inlineMenuHeading}>SELECT A SCOPE TO ADD</Text>
              <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
                {project.workScopes.map((ws) => {
                  const alreadyAdded = activeScopeIds.has(ws.id);
                  const openCount = scopeSummaries.find((s) => s.id === ws.id)?.openCount || 0;
                  return (
                    <TouchableOpacity
                      key={ws.id}
                      style={[styles.inlineMenuItem, !alreadyAdded && { backgroundColor: SOFT_INPUT_BG }]}
                      onPress={() => handleAddScopeGroup(ws.id)}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                        <Ionicons
                          name="folder"
                          size={15}
                          color={alreadyAdded ? '#9CA3AF' : Colors.green}
                        />
                        <Text
                          style={[
                            styles.inlineMenuItemText,
                            { color: alreadyAdded ? Colors.textMuted : DEEP_FOREST, fontWeight: alreadyAdded ? '500' : '700' },
                          ]}
                          numberOfLines={1}
                        >
                          {ws.name}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.addScopeBadge,
                          { backgroundColor: openCount > 0 ? '#D1FAE5' : '#F3F4F6' },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: '700',
                            color: openCount > 0 ? Colors.forest : Colors.textMuted,
                          }}
                        >
                          {alreadyAdded ? '+1 row' : openCount > 0 ? `${openCount} open` : 'Done'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}
        </View>

        {validationError ? <Text style={styles.validationText}>{validationError}</Text> : null}
      </View>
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
  durationPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.mintBg,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  durationPillText: { fontSize: 11, fontWeight: '700', color: DEEP_FOREST },
  dtLabelMuted: { fontSize: 11, fontWeight: '600', color: Colors.textMuted },
  staffTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipWrapFlex: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  staffChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: EMERALD_BORDER,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  staffChipText: { fontSize: 11, fontWeight: '600', color: Colors.forest, maxWidth: 180 },
  inlineDropdown: {
    borderWidth: 1,
    borderColor: EMERALD_BORDER,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    marginTop: 4,
  },
  inlineSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: SOFT_INPUT_BG,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  inlineSearchInput: { flex: 1, fontSize: 12, color: Colors.text, paddingVertical: 0 },
  inlineEmptyText: {
    fontSize: 11,
    color: Colors.textMuted,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 12,
  },
  staffOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  staffOptionRowChecked: { backgroundColor: '#ECFDF5' },
  staffOptionName: { fontSize: 12, fontWeight: '600', color: Colors.text },
  staffOptionEmail: { fontSize: 10, color: Colors.textMuted },
  tasksHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  tasksHeading: { fontSize: 12, fontWeight: '800', color: Colors.text, letterSpacing: 0.5 },
  addedBadge: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: EMERALD_BORDER,
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  addedBadgeText: { fontSize: 10, fontWeight: '700', color: Colors.forest },
  fillRemainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: EMERALD_BORDER,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  fillRemainText: { fontSize: 10, fontWeight: '700', color: Colors.forest },
  warnBox: { backgroundColor: '#FEF3C7', borderRadius: 10, padding: 10 },
  warnBoxText: { fontSize: 12, color: '#92400E' },
  quickPickBox: {
    backgroundColor: Colors.mintSoft,
    borderWidth: 1,
    borderColor: EMERALD_BORDER,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  quickPickPills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  quickPickLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 2 },
  quickPickLabel: { fontSize: 10, fontWeight: '800', color: Colors.forest, letterSpacing: 0.4 },
  qpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  qpPillActive: { backgroundColor: DEEP_FOREST, borderColor: DEEP_FOREST },
  qpPillText: { fontSize: 11, fontWeight: '700', color: Colors.text, maxWidth: 140 },
  qpPillTextActive: { color: '#FFFFFF' },
  qpCount: {
    backgroundColor: Colors.mintBg,
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  qpCountActive: { backgroundColor: 'rgba(255,255,255,0.2)' },
  qpCountText: { fontSize: 10, fontWeight: '700', color: Colors.forest },
  qpPanel: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1FAE5',
    borderRadius: 10,
    overflow: 'hidden',
    padding: 8,
    gap: 8,
  },
  qpSelectAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  qpSelectAllText: { fontSize: 10, fontWeight: '600', color: Colors.textSecondary },
  qpAddBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: Colors.green,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  qpAddBtnText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  qpCloseBtn: { padding: 4 },
  qpTaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
  },
  qpTaskRowChecked: { backgroundColor: '#ECFDF5', borderColor: '#34D399' },
  qpTaskName: { fontSize: 11, fontWeight: '500', color: Colors.text },
  qpTaskScope: { fontSize: 9, fontWeight: '700', color: Colors.forest, opacity: 0.75 },
  remMiniBadge: {
    backgroundColor: '#D1FAE5',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  remMiniText: { fontSize: 9, fontWeight: '700', color: Colors.forest },
  scopeGroupCard: {
    borderWidth: 1,
    borderColor: EMERALD_BORDER,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  scopeGroupHeader: {
    backgroundColor: Colors.mintBg,
    borderBottomWidth: 1,
    borderBottomColor: '#D1FAE5',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  scopeFolderIcon: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: DEEP_FOREST,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scopeSelectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 32,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#9ED4B4',
    borderRadius: 8,
    paddingHorizontal: 8,
  },
  scopeSelectText: { fontSize: 12, fontWeight: '800', color: DEEP_FOREST, flex: 1 },
  scopeCountPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: EMERALD_BORDER,
    borderRadius: 20,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  scopeCountText: { fontSize: 9, fontWeight: '700', color: Colors.forest },
  addAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#9ED4B4',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  addAllBtnText: { fontSize: 10, fontWeight: '700', color: Colors.forest },
  addTaskBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.green,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  addTaskBtnText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  inlineMenuHeading: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textMuted,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    letterSpacing: 0.4,
  },
  inlineMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  inlineMenuItemActive: { backgroundColor: Colors.mintBg },
  inlineMenuItemText: { fontSize: 12, color: Colors.text, flex: 1 },
  taskRowWrap: { padding: 10, gap: 8 },
  colLabel: { fontSize: 9, fontWeight: '800', color: Colors.forest, letterSpacing: 0.3 },
  taskSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 36,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 9,
  },
  taskSelectText: { fontSize: 12, color: Colors.text, flex: 1 },
  metricReadonly: {
    height: 38,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricReadonlyText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  metricRemain: {
    height: 38,
    borderRadius: 8,
    backgroundColor: Colors.mintBg,
    borderWidth: 1,
    borderColor: EMERALD_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricRemainText: { fontSize: 12, fontWeight: '800', color: DEEP_FOREST },
  qtyInput: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
    paddingHorizontal: 6,
  },
  checkCol: { flex: 0.75, alignItems: 'center', gap: 3 },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: EMERALD_BORDER,
    borderRadius: 8,
    backgroundColor: SOFT_INPUT_BG,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  noteInput: { flex: 1, fontSize: 12, color: Colors.text, minHeight: 36, textAlignVertical: 'top' },
  scopeCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FAFCFB',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F3',
    paddingVertical: 8,
  },
  scopeCardFooterText: { fontSize: 11, fontWeight: '700', color: Colors.forest },
  addScopeDashedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(82, 171, 118, 0.7)',
    borderRadius: 12,
    backgroundColor: 'rgba(236, 253, 245, 0.45)',
  },
  addScopeDashedText: { fontSize: 12, fontWeight: '700', color: DEEP_FOREST },
  addScopeBadge: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 },
  validationText: { fontSize: 12, fontWeight: '600', color: '#DC2626' },
});
