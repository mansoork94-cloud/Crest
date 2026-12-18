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
import { CrestModalFooter, CrestModalShell, DatePickerField, EmptyStateCard, KpiMiniCard, StatusPill } from '../components/Common';
import {
  AmcItem,
  InspectionItemData,
  InspectionUpdatePayload,
  PpmVisitItem,
  ProjectItem,
  SiteDetailItem,
  SiteVisitItem,
  StaffUser,
  ToolItem,
  ToolTransferLog,
  UserSession,
} from '../types';

export type FieldSubTab = 'ppm' | 'siteVisits' | 'inspections' | 'tools' | 'siteDetails';

interface AssignedPpmRow {
  amc: AmcItem;
  visit: PpmVisitItem;
}

const PPM_STATUSES = ['Scheduled', 'In Progress', 'Completed'] as const;
const SV_STATUSES = ['planned', 'in progress', 'completed'] as const;
const INSP_TYPES = ['ADMCC', 'SIRA', 'NONE'] as const;
const INSP_STATUSES = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'] as const;
const INSP_RESULTS = ['Complied', 'Failed'] as const;

export function FieldScreen({
  amcs,
  siteVisits,
  siteDetails = [],
  inspections,
  tools,
  projects,
  staffUsers,
  currentUser,
  isBusy,
  initialSubTab,
  focusedInspectionId,
  onFocusConsumed,
  canRemind = false,
  canCreate = false,
  onCreateModule,
  onRemindModule,
  onUpdatePpmVisit,
  onUpdateSiteVisit,
  onUpdateInspection,
  onUpdateTool,
  onUpdateSiteDetail,
  onUpdateSiteDeviceCredentials,
}: {
  amcs: AmcItem[];
  siteVisits: SiteVisitItem[];
  siteDetails?: SiteDetailItem[];
  inspections: InspectionItemData[];
  tools: ToolItem[];
  projects: ProjectItem[];
  staffUsers: StaffUser[];
  currentUser: UserSession;
  isBusy: boolean;
  initialSubTab: FieldSubTab;
  focusedInspectionId?: string | null;
  onFocusConsumed: () => void;
  canRemind?: boolean;
  canCreate?: boolean;
  onCreateModule?: (module: 'siteVisits' | 'inspections') => void;
  onRemindModule?: (module: 'siteVisits' | 'inspections', itemId?: string) => Promise<void>;
  onUpdatePpmVisit: (
    amcId: string,
    visitId: string,
    status: string,
    notes: string
  ) => Promise<void>;
  onUpdateSiteVisit: (
    visitId: string,
    updates: { status?: string; notes?: string; mapLocation?: string }
  ) => Promise<void>;
  onUpdateInspection: (
    inspectionId: string,
    updates: InspectionUpdatePayload
  ) => Promise<void>;
  onUpdateTool: (
    toolId: string,
    updates: {
      projectId: string | null;
      projectName: string | null;
      assignedToUid: string | null;
      assignedToName: string | null;
      toolType: 'general' | 'project' | 'personal';
      status: string;
      condition: string;
      assignedDate?: string | null;
      returnDate?: string | null;
      history: ToolTransferLog[];
    }
  ) => Promise<void>;
  onUpdateSiteDetail?: (
    siteId: string,
    verificationStatus: string,
    operationalStatus: string,
    notes: string
  ) => Promise<void>;
  onUpdateSiteDeviceCredentials?: (
    siteId: string,
    subcollection: 'nvrs' | 'cameras' | 'otherDevices',
    deviceId: string,
    username: string,
    password: string
  ) => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<FieldSubTab>(initialSubTab);
  const [editingPpm, setEditingPpm] = useState<AssignedPpmRow | null>(null);
  const [editingSv, setEditingSv] = useState<SiteVisitItem | null>(null);
  const [editingInsp, setEditingInsp] = useState<InspectionItemData | null>(null);
  const [editingTool, setEditingTool] = useState<ToolItem | null>(null);
  const [editingSiteId, setEditingSiteId] = useState<string | null>(null);
  const editingSite = useMemo(
    () => siteDetails.find((s) => s.id === editingSiteId) || null,
    [siteDetails, editingSiteId]
  );
  const [svFilter, setSvFilter] = useState<'planned' | 'completed' | 'all'>('planned');
  const [svSearch, setSvSearch] = useState('');
  const [inspFilter, setInspFilter] = useState<'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled' | 'All'>('Scheduled');
  const [inspSearch, setInspSearch] = useState('');
  const [siteSearch, setSiteSearch] = useState('');
  const [siteTypeFilter, setSiteTypeFilter] = useState<'All' | 'CCTV' | 'Networking' | 'Both'>('All');
  const [toolFilter, setToolFilter] = useState<'All' | 'My Kit' | 'Projects' | 'Store'>('All');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (!focusedInspectionId) return;
    const found = inspections.find((i) => i.id === focusedInspectionId);
    if (found) {
      setSubTab('inspections');
      setEditingInsp(found);
    }
    onFocusConsumed();
  }, [focusedInspectionId, inspections, onFocusConsumed]);

  const assignedPpmRows = useMemo<AssignedPpmRow[]>(() => {
    const rows: AssignedPpmRow[] = [];
    for (const amc of amcs) {
      for (const visit of amc.ppmVisits) {
        if (visit.isAssignedToMe) {
          rows.push({ amc, visit });
        }
      }
    }
    return rows.sort((a, b) =>
      (b.visit.scheduledDate || '').localeCompare(a.visit.scheduledDate || '')
    );
  }, [amcs]);

  const openMap = (sv: SiteVisitItem) => {
    const url =
      sv.mapLocation ||
      (sv.latitude != null && sv.longitude != null
        ? `https://maps.google.com/?q=${sv.latitude},${sv.longitude}`
        : null);
    if (!url) {
      Alert.alert('No Location', 'No map location URL or GPS coordinates saved for this visit.');
      return;
    }
    Linking.openURL(url).catch(() =>
      Alert.alert('Unable to Open Map', 'Could not open the map link on this device.')
    );
  };

  return (
    <View style={styles.root}>
      {/* Sub-tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={styles.subTabRow}
      >
        <TouchableOpacity
          style={[styles.subTabBtn, subTab === 'ppm' && styles.subTabBtnActive]}
          onPress={() => setSubTab('ppm')}
        >
          <Text style={[styles.subTabText, subTab === 'ppm' && styles.subTabTextActive]}>
            PPM ({assignedPpmRows.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.subTabBtn, subTab === 'siteVisits' && styles.subTabBtnActive]}
          onPress={() => setSubTab('siteVisits')}
        >
          <Text
            style={[styles.subTabText, subTab === 'siteVisits' && styles.subTabTextActive]}
          >
            Site Visits ({siteVisits.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.subTabBtn, subTab === 'inspections' && styles.subTabBtnActive]}
          onPress={() => setSubTab('inspections')}
        >
          <Text
            style={[styles.subTabText, subTab === 'inspections' && styles.subTabTextActive]}
          >
            Inspect ({inspections.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.subTabBtn, subTab === 'tools' && styles.subTabBtnActive]}
          onPress={() => setSubTab('tools')}
        >
          <Text
            style={[styles.subTabText, subTab === 'tools' && styles.subTabTextActive]}
          >
            Tools ({tools.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.subTabBtn, subTab === 'siteDetails' && styles.subTabBtnActive]}
          onPress={() => setSubTab('siteDetails')}
        >
          <Text
            style={[styles.subTabText, subTab === 'siteDetails' && styles.subTabTextActive]}
          >
            Site Details ({siteDetails.length})
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {subTab === 'ppm' && (
          <>
            <View style={styles.kpiRow}>
              <KpiMiniCard
                label="Assigned"
                value={String(assignedPpmRows.length)}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="Pending"
                value={String(
                  assignedPpmRows.filter(
                    (r) => r.visit.status.toLowerCase() !== 'completed'
                  ).length
                )}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="Completed"
                value={String(
                  assignedPpmRows.filter(
                    (r) => r.visit.status.toLowerCase() === 'completed'
                  ).length
                )}
                style={styles.kpiFlex}
              />
            </View>

            {assignedPpmRows.length === 0 ? (
              <EmptyStateCard
                title="No Assigned PPM Visits"
                subtitle="Preventive maintenance visits assigned to you will appear here."
              />
            ) : (
              assignedPpmRows.map(({ amc, visit }) => (
                <TouchableOpacity
                  key={`${amc.id}-${visit.id}`}
                  style={styles.card}
                  activeOpacity={0.85}
                  onPress={() => setEditingPpm({ amc, visit })}
                >
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{amc.name}</Text>
                      <Text style={styles.cardMeta}>
                        {amc.clientName} • {amc.amcType}
                        {amc.mccId ? ` • MCC: ${amc.mccId}` : ''}
                      </Text>
                    </View>
                    <StatusPill status={visit.status} />
                  </View>

                  <View style={styles.infoRow}>
                    <Ionicons name="calendar-outline" size={13} color={Colors.textMuted} />
                    <Text style={styles.infoText}>
                      Scheduled: {visit.scheduledDate || 'Not set'}
                    </Text>
                  </View>

                  {visit.technicianNames ? (
                    <View style={styles.infoRow}>
                      <Ionicons name="people-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.infoText}>{visit.technicianNames}</Text>
                    </View>
                  ) : null}

                  {visit.notes ? (
                    <Text style={styles.notesPreview} numberOfLines={2}>
                      {visit.notes}
                    </Text>
                  ) : null}

                  <View style={styles.cardFooter}>
                    <Text style={styles.tapHint}>Tap to update PPM status & notes</Text>
                    <Ionicons name="chevron-forward" size={16} color={Colors.green} />
                  </View>
                </TouchableOpacity>
              ))
            )}
          </>
        )}

        {subTab === 'siteVisits' && (
          <>
            <View style={styles.kpiRow}>
              <KpiMiniCard
                label="Total"
                value={String(siteVisits.length)}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="Planned"
                value={String(
                  siteVisits.filter((s) => s.status.toLowerCase() !== 'completed').length
                )}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="Completed"
                value={String(
                  siteVisits.filter((s) => s.status.toLowerCase() === 'completed').length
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
                onPress={() => onCreateModule('siteVisits')}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                  + New Site Visit
                </Text>
              </TouchableOpacity>
            )}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {([
                ['planned', `Planned (${siteVisits.filter((s) => s.status.toLowerCase() === 'planned').length})`],
                ['completed', `Completed (${siteVisits.filter((s) => s.status.toLowerCase() === 'completed').length})`],
                ['all', `All (${siteVisits.length})`],
              ] as const).map(([key, label]) => {
                const active = svFilter === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.statusOption,
                      active && styles.statusOptionActive,
                      { paddingHorizontal: 14, paddingVertical: 7, flex: 0 },
                    ]}
                    onPress={() => setSvFilter(key)}
                  >
                    <Text style={[styles.statusOptionText, active && styles.statusOptionTextActive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TextInput
              style={styles.input}
              value={svSearch}
              onChangeText={setSvSearch}
              placeholder="Search site visit, client, project..."
              placeholderTextColor={Colors.textMuted}
            />

            {(() => {
              const q = svSearch.trim().toLowerCase();
              const filteredVisits = siteVisits.filter((sv) => {
                const matchFilter = svFilter === 'all' || sv.status.toLowerCase() === svFilter;
                const matchSearch =
                  !q ||
                  sv.title.toLowerCase().includes(q) ||
                  (sv.clientName || '').toLowerCase().includes(q) ||
                  (sv.projectName || '').toLowerCase().includes(q);
                return matchFilter && matchSearch;
              });
              if (filteredVisits.length === 0) {
                return (
                  <EmptyStateCard
                    title="No Site Visits Found"
                    subtitle="Site visits matching your filter will appear here."
                  />
                );
              }
              return filteredVisits.map((sv) => (
                <TouchableOpacity
                  key={sv.id}
                  style={styles.card}
                  activeOpacity={0.85}
                  onPress={() => setEditingSv(sv)}
                >
                  <View style={styles.cardTop}>
                    <Text style={styles.cardTitle} numberOfLines={2}>
                      {sv.title}
                    </Text>
                    <StatusPill status={sv.status} />
                  </View>

                  {canRemind &&
                    onRemindModule &&
                    !['completed', 'cancelled', 'closed'].includes(sv.status.toLowerCase()) && (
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
                        onPress={() => onRemindModule('siteVisits', sv.id)}
                      >
                        <Ionicons name="notifications-outline" size={12} color="#B45309" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#B45309' }}>
                          Remind Assigned User
                        </Text>
                      </TouchableOpacity>
                    )}

                  {(sv.clientName || sv.projectName) && (
                    <Text style={styles.cardMeta}>
                      {[sv.clientName, sv.projectName].filter(Boolean).join(' • ')}
                    </Text>
                  )}

                  <View style={styles.infoRow}>
                    <Ionicons name="calendar-outline" size={13} color={Colors.textMuted} />
                    <Text style={styles.infoText}>
                      {sv.date || 'No date'}
                      {sv.time ? `  •  ${sv.time}` : ''}
                    </Text>
                  </View>

                  {sv.notes ? (
                    <Text style={styles.notesPreview} numberOfLines={2}>
                      {sv.notes}
                    </Text>
                  ) : null}

                  <View style={styles.cardFooter}>
                    <TouchableOpacity
                      style={styles.mapBtn}
                      onPress={() => openMap(sv)}
                    >
                      <Ionicons name="navigate-outline" size={13} color={Colors.forest} />
                      <Text style={styles.mapBtnText}>Open Map</Text>
                    </TouchableOpacity>
                    <View style={styles.editHintRow}>
                      <Text style={styles.tapHint}>Update Visit</Text>
                      <Ionicons name="chevron-forward" size={16} color={Colors.green} />
                    </View>
                  </View>
                </TouchableOpacity>
              ));
            })()}
          </>
        )}

        {subTab === 'inspections' && (
          <>
            <View style={styles.kpiRow}>
              <KpiMiniCard
                label="Total"
                value={String(inspections.length)}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="Open"
                value={String(
                  inspections.filter((i) => i.status.toLowerCase() !== 'completed').length
                )}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="Completed"
                value={String(
                  inspections.filter((i) => i.status.toLowerCase() === 'completed').length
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
                onPress={() => onCreateModule('inspections')}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                  + New Inspection
                </Text>
              </TouchableOpacity>
            )}

            {canRemind &&
              onRemindModule &&
              inspections.some(
                (i) => !['completed', 'cancelled', 'closed'].includes(i.status.toLowerCase())
              ) && (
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
                  onPress={() => onRemindModule('inspections')}
                >
                  <Ionicons name="notifications" size={15} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                    Remind Assigned Users (
                    {
                      inspections.filter(
                        (i) =>
                          !['completed', 'cancelled', 'closed'].includes(i.status.toLowerCase())
                      ).length
                    }{' '}
                    Pending)
                  </Text>
                </TouchableOpacity>
              )}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {(['Scheduled', 'In Progress', 'Completed', 'Cancelled', 'All'] as const).map((tab) => {
                const active = inspFilter === tab;
                const count =
                  tab === 'All'
                    ? inspections.length
                    : inspections.filter((i) => i.status.toLowerCase() === tab.toLowerCase()).length;
                return (
                  <TouchableOpacity
                    key={tab}
                    style={[
                      styles.statusOption,
                      active && styles.statusOptionActive,
                      { paddingHorizontal: 14, paddingVertical: 7, flex: 0 },
                    ]}
                    onPress={() => setInspFilter(tab)}
                  >
                    <Text style={[styles.statusOptionText, active && styles.statusOptionTextActive]}>
                      {tab} ({count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TextInput
              style={styles.input}
              value={inspSearch}
              onChangeText={setInspSearch}
              placeholder="Search inspection, site, inspector..."
              placeholderTextColor={Colors.textMuted}
            />

            {(() => {
              const q = inspSearch.trim().toLowerCase();
              const filteredInsp = inspections.filter((insp) => {
                const matchFilter =
                  inspFilter === 'All' || insp.status.toLowerCase() === inspFilter.toLowerCase();
                const matchSearch =
                  !q ||
                  insp.title.toLowerCase().includes(q) ||
                  (insp.siteName || '').toLowerCase().includes(q) ||
                  (insp.inspectionType || '').toLowerCase().includes(q) ||
                  (insp.admccInspectorName || '').toLowerCase().includes(q);
                return matchFilter && matchSearch;
              });
              if (filteredInsp.length === 0) {
                return (
                  <EmptyStateCard
                    title="No Inspections Found"
                    subtitle="Inspections matching your filter will appear here."
                  />
                );
              }
              return filteredInsp.map((insp) => (
                <TouchableOpacity
                  key={insp.id}
                  style={styles.card}
                  activeOpacity={0.85}
                  onPress={() => setEditingInsp(insp)}
                >
                  <View style={styles.cardTop}>
                    <Text style={styles.cardTitle} numberOfLines={2}>
                      {insp.title}
                    </Text>
                    <StatusPill status={insp.status} />
                  </View>

                  {canRemind &&
                    onRemindModule &&
                    !['completed', 'cancelled', 'closed'].includes(insp.status.toLowerCase()) && (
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
                        onPress={() => onRemindModule('inspections', insp.id)}
                      >
                        <Ionicons name="notifications-outline" size={12} color="#B45309" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#B45309' }}>
                          Remind Assigned User
                        </Text>
                      </TouchableOpacity>
                    )}

                  {insp.siteName ? (
                    <Text style={styles.cardMeta}>{insp.siteName}</Text>
                  ) : null}

                  <View style={styles.infoRow}>
                    <Ionicons name="calendar-outline" size={13} color={Colors.textMuted} />
                    <Text style={styles.infoText}>
                      {insp.date || 'No date'}
                      {insp.inspectionType ? `  •  ${insp.inspectionType}` : ''}
                      {insp.result ? `  •  Result: ${insp.result}` : ''}
                    </Text>
                  </View>

                  {insp.admccInspectorName ? (
                    <View style={styles.infoRow}>
                      <Ionicons name="shield-checkmark-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.infoText}>
                        Inspector: {insp.admccInspectorName}
                      </Text>
                      {insp.admccInspectorMobile ? (
                        <TouchableOpacity
                          style={styles.callChip}
                          onPress={() =>
                            Linking.openURL(`tel:${insp.admccInspectorMobile}`)
                          }
                        >
                          <Ionicons name="call-outline" size={11} color={Colors.forest} />
                          <Text style={styles.callChipText}>
                            {insp.admccInspectorMobile}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : null}

                  {insp.summary ? (
                    <Text style={styles.notesPreview} numberOfLines={2}>
                      {insp.summary}
                    </Text>
                  ) : null}

                  <View style={styles.cardFooter}>
                    <Text style={styles.tapHint}>
                      {insp.itemsCount > 0
                        ? `${insp.itemsCount} checklist items • Tap to update`
                        : 'Tap to update inspection'}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={Colors.green} />
                  </View>
                </TouchableOpacity>
              ));
            })()}
          </>
        )}

        {subTab === 'tools' && (
          <>
            <View style={styles.kpiRow}>
              <KpiMiniCard
                label="My Kit"
                value={String(tools.filter((t) => t.assignedToUid === currentUser.uid).length)}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="On Projects"
                value={String(tools.filter((t) => Boolean(t.projectId)).length)}
                style={styles.kpiFlex}
              />
              <KpiMiniCard
                label="Total"
                value={String(tools.length)}
                style={styles.kpiFlex}
              />
            </View>

            <View style={styles.statusRow}>
              {(['All', 'My Kit', 'Projects', 'Store'] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[styles.statusOption, toolFilter === f && styles.statusOptionActive]}
                  onPress={() => setToolFilter(f)}
                >
                  <Text
                    style={[
                      styles.statusOptionText,
                      toolFilter === f && styles.statusOptionTextActive,
                    ]}
                  >
                    {f}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {(() => {
              const filtered = tools.filter((t) => {
                if (toolFilter === 'My Kit') return t.assignedToUid === currentUser.uid;
                if (toolFilter === 'Projects') return Boolean(t.projectId);
                if (toolFilter === 'Store') return !t.projectId && !t.assignedToUid;
                return true;
              });
              if (filtered.length === 0) {
                return (
                  <EmptyStateCard
                    title="No Tools Found"
                    subtitle="Tools assigned to you or your projects will appear here."
                  />
                );
              }
              return filtered.map((tool) => (
                <TouchableOpacity
                  key={tool.id}
                  style={styles.card}
                  activeOpacity={0.85}
                  onPress={() => setEditingTool(tool)}
                >
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{tool.assetType}</Text>
                      <Text style={styles.cardMeta}>
                        {[tool.brand, tool.modelNumber, tool.serialNumber ? `SN: ${tool.serialNumber}` : '']
                          .filter(Boolean)
                          .join(' • ') || `Qty: ${tool.quantity}`}
                      </Text>
                    </View>
                    <StatusPill status={tool.status} />
                  </View>

                  <View style={styles.infoRow}>
                    <Ionicons name="folder-outline" size={13} color={Colors.textMuted} />
                    <Text style={styles.infoText}>
                      {tool.projectName || 'Main Store'}
                      {tool.assignedToName ? `  •  ${tool.assignedToName}` : ''}
                    </Text>
                  </View>

                  <View style={styles.infoRow}>
                    <Ionicons name="construct-outline" size={13} color={Colors.textMuted} />
                    <Text style={styles.infoText}>
                      Qty: {tool.quantity}  •  Condition: {tool.condition}
                    </Text>
                  </View>

                  <View style={styles.cardFooter}>
                    <Text style={styles.tapHint}>Tap to Transfer or Return to Store</Text>
                    <Ionicons name="chevron-forward" size={16} color={Colors.green} />
                  </View>
                </TouchableOpacity>
              ));
            })()}
          </>
        )}

        {subTab === 'siteDetails' && (
          <>
            <View style={styles.kpiRow}>
              <KpiMiniCard
                label="Total Sites"
                value={String(siteDetails.length)}
              />
              <KpiMiniCard
                label="Verified"
                value={String(
                  siteDetails.filter(
                    (s) => s.verificationStatus.toLowerCase() === 'verified'
                  ).length
                )}
              />
              <KpiMiniCard
                label="Open"
                value={String(
                  siteDetails.filter(
                    (s) => s.operationalStatus.toLowerCase() === 'open'
                  ).length
                )}
              />
            </View>

            <TextInput
              style={styles.input}
              value={siteSearch}
              onChangeText={setSiteSearch}
              placeholder="Search site, client, MCC ID, address..."
              placeholderTextColor={Colors.textMuted}
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {(['All', 'CCTV', 'Networking', 'Both'] as const).map((t) => {
                const active = siteTypeFilter === t;
                return (
                  <TouchableOpacity
                    key={t}
                    style={[
                      styles.statusOption,
                      active && styles.statusOptionActive,
                      { paddingHorizontal: 14, flex: 0 },
                    ]}
                    onPress={() => setSiteTypeFilter(t)}
                  >
                    <Text
                      style={[
                        styles.statusOptionText,
                        active && styles.statusOptionTextActive,
                      ]}
                    >
                      {t}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {(() => {
              const q = siteSearch.trim().toLowerCase();
              const filteredSites = siteDetails.filter((site) => {
                const matchType =
                  siteTypeFilter === 'All' ||
                  (site.siteType || '').toLowerCase() === siteTypeFilter.toLowerCase();
                const matchQ =
                  !q ||
                  site.name.toLowerCase().includes(q) ||
                  site.clientName.toLowerCase().includes(q) ||
                  (site.projectName || '').toLowerCase().includes(q) ||
                  (site.mccId || '').toLowerCase().includes(q) ||
                  (site.address || '').toLowerCase().includes(q);
                return matchType && matchQ;
              });

              if (filteredSites.length === 0) {
                return (
                  <EmptyStateCard
                    title="No Sites Found"
                    subtitle="Site details matching your filter will appear here."
                  />
                );
              }

              return filteredSites.map((site) => (
                <TouchableOpacity
                  key={site.id}
                  style={styles.card}
                  onPress={() => setEditingSiteId(site.id)}
                >
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{site.name}</Text>
                      <Text style={styles.cardSub} numberOfLines={1}>
                        {[site.clientName, site.projectName].filter(Boolean).join(' • ') ||
                          'Site Details'}
                      </Text>
                    </View>
                    <StatusPill status={site.verificationStatus} />
                  </View>

                  <View style={styles.infoRow}>
                    <Ionicons name="videocam-outline" size={13} color={Colors.textMuted} />
                    <Text style={styles.infoText}>
                      {[
                        site.siteType,
                        site.mccId ? `MCC: ${site.mccId}` : '',
                        `${site.totalCameras} Cam • ${site.totalNvrs} NVR`,
                        site.operationalStatus,
                      ]
                        .filter(Boolean)
                        .join('  •  ')}
                    </Text>
                  </View>

                  {site.address ? (
                    <View style={styles.infoRow}>
                      <Ionicons name="location-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.infoText} numberOfLines={1}>
                        {site.address}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.cardFooter}>
                    <Text style={styles.tapHint}>Tap to view cameras, NVRs &amp; status</Text>
                    <Ionicons name="chevron-forward" size={16} color={Colors.green} />
                  </View>
                </TouchableOpacity>
              ));
            })()}
          </>
        )}
      </ScrollView>

      {/* Site Details Modal */}
      {editingSite && (
        <SiteDetailModal
          site={editingSite}
          isBusy={isBusy}
          onClose={() => setEditingSiteId(null)}
          onSave={async (verificationStatus, operationalStatus, notes) => {
            if (onUpdateSiteDetail) {
              await onUpdateSiteDetail(
                editingSite.id,
                verificationStatus,
                operationalStatus,
                notes
              );
            }
            setEditingSiteId(null);
          }}
          onUpdateCredentials={async (subcollection, deviceId, username, password) => {
            if (onUpdateSiteDeviceCredentials) {
              await onUpdateSiteDeviceCredentials(
                editingSite.id,
                subcollection,
                deviceId,
                username,
                password
              );
            }
          }}
        />
      )}

      {/* PPM Edit Modal */}
      {editingPpm && (
        <PpmModal
          row={editingPpm}
          isBusy={isBusy}
          onClose={() => setEditingPpm(null)}
          onSave={async (status, notes) => {
            await onUpdatePpmVisit(editingPpm.amc.id, editingPpm.visit.id, status, notes);
            setEditingPpm(null);
          }}
        />
      )}

      {/* Site Visit Edit Modal */}
      {editingSv && (
        <SiteVisitModal
          visit={editingSv}
          isBusy={isBusy}
          onClose={() => setEditingSv(null)}
          onSave={async (updates) => {
            await onUpdateSiteVisit(editingSv.id, updates);
            setEditingSv(null);
          }}
        />
      )}

      {/* Inspection Edit Modal */}
      {editingInsp && (
        <InspectionModal
          inspection={editingInsp}
          isBusy={isBusy}
          onClose={() => setEditingInsp(null)}
          onSave={async (updates) => {
            await onUpdateInspection(editingInsp.id, updates);
            setEditingInsp(null);
          }}
        />
      )}

      {/* Tool Transfer / Return Modal */}
      {editingTool && (
        <ToolTransferModal
          tool={editingTool}
          projects={projects}
          staffUsers={staffUsers}
          currentUser={currentUser}
          isBusy={isBusy}
          onClose={() => setEditingTool(null)}
          onSave={async (updates) => {
            await onUpdateTool(editingTool.id, updates);
            setEditingTool(null);
          }}
        />
      )}
    </View>
  );
}

function ToolTransferModal({
  tool,
  projects,
  staffUsers,
  currentUser,
  isBusy,
  onClose,
  onSave,
}: {
  tool: ToolItem;
  projects: ProjectItem[];
  staffUsers: StaffUser[];
  currentUser: UserSession;
  isBusy: boolean;
  onClose: () => void;
  onSave: (updates: {
    projectId: string | null;
    projectName: string | null;
    assignedToUid: string | null;
    assignedToName: string | null;
    toolType: 'general' | 'project' | 'personal';
    status: string;
    condition: string;
    assignedDate?: string | null;
    returnDate?: string | null;
    history: ToolTransferLog[];
  }) => Promise<void>;
}) {
  const [projectId, setProjectId] = useState<string>(tool.projectId || '');
  const [staffUid, setStaffUid] = useState<string>(tool.assignedToUid || '');
  const [condition, setCondition] = useState<string>(tool.condition || 'Good');
  const [note, setNote] = useState<string>('');

  const handleTransfer = async () => {
    if (!projectId && !staffUid) {
      Alert.alert('Select Target', 'Select a Project and/or Staff member, or tap Return to Store.');
      return;
    }
    const proj = projects.find((p) => p.id === projectId);
    const staff = staffUsers.find((u) => u.uid === staffUid);
    const wasAllocated = Boolean(tool.projectId || tool.assignedToUid);
    const log: ToolTransferLog = {
      id: `log-${Date.now()}`,
      action: wasAllocated ? 'Transferred' : 'Issued',
      date: new Date().toISOString(),
      byName: currentUser.displayName,
      fromProjectName: tool.projectName || null,
      toProjectName: proj?.name || null,
      fromStaffName: tool.assignedToName || null,
      toStaffName: staff?.displayName || null,
      condition,
      note: note.trim() || null,
    };
    try {
      await onSave({
        projectId: proj ? proj.id : null,
        projectName: proj ? proj.name : null,
        assignedToUid: staff ? staff.uid : null,
        assignedToName: staff ? staff.displayName : null,
        toolType: proj ? 'project' : 'personal',
        status: condition === 'Damaged' ? 'Damaged' : condition === 'Needs Repair' ? 'Maintenance' : 'In Use',
        condition,
        assignedDate: new Date().toISOString().slice(0, 10),
        returnDate: tool.returnDate || null,
        history: [log, ...(tool.history || [])].slice(0, 30),
      });
    } catch (e: any) {
      Alert.alert('Update Failed', e?.message || 'Could not transfer tool.');
    }
  };

  const handleReturn = async () => {
    const log: ToolTransferLog = {
      id: `log-${Date.now()}`,
      action: 'Returned',
      date: new Date().toISOString(),
      byName: currentUser.displayName,
      fromProjectName: tool.projectName || null,
      toProjectName: 'Main Store',
      fromStaffName: tool.assignedToName || null,
      toStaffName: null,
      condition,
      note: note.trim() || null,
    };
    try {
      await onSave({
        projectId: null,
        projectName: null,
        assignedToUid: null,
        assignedToName: null,
        toolType: 'general',
        status: condition === 'Damaged' ? 'Damaged' : condition === 'Needs Repair' ? 'Maintenance' : 'Available',
        condition,
        returnDate: new Date().toISOString().slice(0, 10),
        history: [log, ...(tool.history || [])].slice(0, 30),
      });
    } catch (e: any) {
      Alert.alert('Return Failed', e?.message || 'Could not return tool.');
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Transfer / Return Tool</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.modalBody}>
          <Text style={styles.modalItemTitle}>{tool.assetType}</Text>
          <Text style={styles.modalItemSub}>
            Current: {tool.projectName || 'Main Store'} {tool.assignedToName ? `• ${tool.assignedToName}` : ''}
          </Text>

          <Text style={styles.fieldLabel}>Target Project</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <TouchableOpacity
              style={[styles.statusOption, !projectId && styles.statusOptionActive, { paddingHorizontal: 12 }]}
              onPress={() => setProjectId('')}
            >
              <Text style={[styles.statusOptionText, !projectId && styles.statusOptionTextActive]}>Personal Only</Text>
            </TouchableOpacity>
            {projects.map((p) => (
              <TouchableOpacity
                key={p.id}
                style={[styles.statusOption, projectId === p.id && styles.statusOptionActive, { paddingHorizontal: 12 }]}
                onPress={() => setProjectId(p.id)}
              >
                <Text style={[styles.statusOptionText, projectId === p.id && styles.statusOptionTextActive]} numberOfLines={1}>
                  {p.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.fieldLabel}>Target Staff Custodian</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <TouchableOpacity
              style={[styles.statusOption, !staffUid && styles.statusOptionActive, { paddingHorizontal: 12 }]}
              onPress={() => setStaffUid('')}
            >
              <Text style={[styles.statusOptionText, !staffUid && styles.statusOptionTextActive]}>Site Pool</Text>
            </TouchableOpacity>
            {staffUsers.map((u) => (
              <TouchableOpacity
                key={u.uid}
                style={[styles.statusOption, staffUid === u.uid && styles.statusOptionActive, { paddingHorizontal: 12 }]}
                onPress={() => setStaffUid(u.uid)}
              >
                <Text style={[styles.statusOptionText, staffUid === u.uid && styles.statusOptionTextActive]}>
                  {u.displayName}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.fieldLabel}>Condition</Text>
          <View style={styles.statusRow}>
            {(['Good', 'Fair', 'Needs Repair', 'Damaged'] as const).map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.statusOption, condition === c && styles.statusOptionActive]}
                onPress={() => setCondition(c)}
              >
                <Text style={[styles.statusOptionText, condition === c && styles.statusOptionTextActive]}>
                  {c}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.fieldLabel}>Transfer / Return Note</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            value={note}
            onChangeText={setNote}
            placeholder="Optional handover or condition note..."
            placeholderTextColor={Colors.textMuted}
          />
        </ScrollView>

        <View style={styles.modalFooter}>
          {(tool.projectId || tool.assignedToUid) && (
            <TouchableOpacity
              style={[styles.cancelBtn, { borderColor: Colors.forest }]}
              disabled={isBusy}
              onPress={handleReturn}
            >
              <Text style={[styles.cancelBtnText, { color: Colors.forest }]}>Return to Store</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.saveBtn, isBusy && { opacity: 0.6 }]}
            disabled={isBusy}
            onPress={handleTransfer}
          >
            <Text style={styles.saveBtnText}>{isBusy ? 'Saving...' : 'Confirm Transfer'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function PpmModal({
  row,
  isBusy,
  onClose,
  onSave,
}: {
  row: AssignedPpmRow;
  isBusy: boolean;
  onClose: () => void;
  onSave: (status: string, notes: string) => Promise<void>;
}) {
  const [status, setStatus] = useState(row.visit.status || 'Scheduled');
  const [notes, setNotes] = useState(row.visit.notes || '');

  const handleSave = async () => {
    try {
      await onSave(status, notes.trim());
    } catch (e: any) {
      Alert.alert('Update Failed', e?.message || 'Could not update PPM visit.');
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Update PPM Visit</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalBody}>
          <Text style={styles.modalItemTitle}>{row.amc.name}</Text>
          <Text style={styles.modalItemSub}>
            {row.amc.clientName} • Scheduled {row.visit.scheduledDate || 'N/A'}
          </Text>

          <Text style={styles.fieldLabel}>Visit Status</Text>
          <View style={styles.statusRow}>
            {PPM_STATUSES.map((st) => {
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

          <Text style={styles.fieldLabel}>Maintenance Notes</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            value={notes}
            onChangeText={setNotes}
            placeholder="Enter PPM findings, replaced parts, or checklist notes..."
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
            <Text style={styles.saveBtnText}>{isBusy ? 'Saving...' : 'Save PPM'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function SiteVisitModal({
  visit,
  isBusy,
  onClose,
  onSave,
}: {
  visit: SiteVisitItem;
  isBusy: boolean;
  onClose: () => void;
  onSave: (updates: { status?: string; notes?: string; mapLocation?: string }) => Promise<void>;
}) {
  const [status, setStatus] = useState(visit.status || 'planned');
  const [mapLocation, setMapLocation] = useState(visit.mapLocation || '');
  const [notes, setNotes] = useState(visit.notes || '');

  const handleSave = async () => {
    try {
      await onSave({
        status,
        mapLocation: mapLocation.trim(),
        notes: notes.trim(),
      });
    } catch (e: any) {
      Alert.alert('Update Failed', e?.message || 'Could not update site visit.');
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Site Visit Details</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalBody}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionNum}>
              <Text style={styles.sectionNumText}>1</Text>
            </View>
            <Text style={styles.sectionTitle}>VISIT OVERVIEW</Text>
          </View>

          <View style={styles.overviewCard}>
            <Text style={styles.modalItemTitle}>{visit.title}</Text>
            <Text style={styles.modalItemSub}>
              {[visit.clientName, visit.projectName].filter(Boolean).join(' • ') ||
                'General Site Visit'}
            </Text>
            <Text style={styles.infoText}>
              Date & Time: {visit.date || '—'} {visit.time || ''}
            </Text>
          </View>

          <Text style={styles.fieldLabel}>Status</Text>
          <View style={styles.statusRow}>
            {SV_STATUSES.map((st) => {
              const active = status.toLowerCase() === st.toLowerCase();
              const label = st.charAt(0).toUpperCase() + st.slice(1);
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
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>Map Location URL (Optional)</Text>
          <TextInput
            style={styles.input}
            value={mapLocation}
            onChangeText={setMapLocation}
            placeholder="https://maps.google.com/..."
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
          />

          <View style={[styles.sectionHeader, { marginTop: 8 }]}>
            <View style={styles.sectionNum}>
              <Text style={styles.sectionNumText}>2</Text>
            </View>
            <Text style={styles.sectionTitle}>VISIT NOTES</Text>
          </View>

          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={5}
            textAlignVertical="top"
            value={notes}
            onChangeText={setNotes}
            placeholder="Enter site visit details, instructions, or findings..."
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
            <Text style={styles.saveBtnText}>{isBusy ? 'Saving...' : 'Save Visit'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function InspectionModal({
  inspection,
  isBusy,
  onClose,
  onSave,
}: {
  inspection: InspectionItemData;
  isBusy: boolean;
  onClose: () => void;
  onSave: (updates: InspectionUpdatePayload) => Promise<void>;
}) {
  const initialType =
    INSP_TYPES.find((t) => t.toLowerCase() === (inspection.inspectionType || '').toLowerCase()) ||
    'ADMCC';
  const initialResult =
    INSP_RESULTS.find((r) => r.toLowerCase() === (inspection.result || '').toLowerCase()) || '';

  const [inspectionType, setInspectionType] = useState<string>(initialType);
  const [title, setTitle] = useState(inspection.title || '');
  const [date, setDate] = useState(inspection.date || '');
  const [status, setStatus] = useState(inspection.status || 'Scheduled');
  const [result, setResult] = useState<string>(initialResult);
  const [admccInspectorName, setAdmccInspectorName] = useState(
    inspection.admccInspectorName || ''
  );
  const [admccInspectorMobile, setAdmccInspectorMobile] = useState(
    inspection.admccInspectorMobile || ''
  );
  const [summary, setSummary] = useState(inspection.summary || '');

  const isCompleted = status.toLowerCase() === 'completed';

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert('Validation Error', 'Inspection Site / Title is required.');
      return;
    }
    if (!date.trim()) {
      Alert.alert('Validation Error', 'Inspection Date is required.');
      return;
    }
    if (isCompleted && !result) {
      Alert.alert('Validation Error', 'Result is required when status is Completed.');
      return;
    }
    try {
      await onSave({
        title: title.trim(),
        siteId: inspection.siteId || title.trim(),
        siteName: title.trim(),
        clientId: inspection.clientId || null,
        date: date.trim(),
        status,
        result: isCompleted ? result : null,
        inspectionType,
        admccInspectorName: admccInspectorName.trim(),
        admccInspectorMobile: admccInspectorMobile.trim(),
        summary: summary.trim(),
      });
    } catch (e: any) {
      Alert.alert('Update Failed', e?.message || 'Could not update inspection.');
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Edit Inspection</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalBody}>
          <Text style={styles.fieldLabel}>Inspection Type</Text>
          <View style={styles.statusRow}>
            {INSP_TYPES.map((t) => {
              const active = inspectionType.toLowerCase() === t.toLowerCase();
              return (
                <TouchableOpacity
                  key={t}
                  style={[styles.statusOption, active && styles.statusOptionActive]}
                  onPress={() => setInspectionType(t)}
                >
                  <Text
                    style={[
                      styles.statusOptionText,
                      active && styles.statusOptionTextActive,
                    ]}
                  >
                    {t}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>Inspection Site / Title</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Quarterly Site Check"
            placeholderTextColor={Colors.textMuted}
          />

          <DatePickerField
            label="Inspection Date"
            value={date}
            onChange={setDate}
          />

          <Text style={styles.fieldLabel}>Status</Text>
          <View style={styles.statusRow}>
            {INSP_STATUSES.map((st) => {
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

          {isCompleted && (
            <>
              <Text style={styles.fieldLabel}>Inspection Result</Text>
              <View style={styles.statusRow}>
                {INSP_RESULTS.map((res) => {
                  const active = result.toLowerCase() === res.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={res}
                      style={[styles.statusOption, active && styles.statusOptionActive]}
                      onPress={() => setResult(res)}
                    >
                      <Text
                        style={[
                          styles.statusOptionText,
                          active && styles.statusOptionTextActive,
                        ]}
                      >
                        {res}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          <Text style={styles.fieldLabel}>Inspector Name (Optional)</Text>
          <TextInput
            style={styles.input}
            value={admccInspectorName}
            onChangeText={setAdmccInspectorName}
            placeholder="Inspector's Name"
            placeholderTextColor={Colors.textMuted}
          />

          <Text style={styles.fieldLabel}>Mobile Number (Optional)</Text>
          <TextInput
            style={styles.input}
            value={admccInspectorMobile}
            onChangeText={setAdmccInspectorMobile}
            placeholder="Inspector's Mobile"
            keyboardType="phone-pad"
            placeholderTextColor={Colors.textMuted}
          />

          <Text style={styles.fieldLabel}>Overall Summary &amp; Recommendations</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            value={summary}
            onChangeText={setSummary}
            placeholder="Provide a summary of the visit, observations, and recommendations..."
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
            <Text style={styles.saveBtnText}>
              {isBusy ? 'Saving...' : 'Save Changes'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function SiteDetailModal({
  site,
  isBusy,
  onClose,
  onSave,
  onUpdateCredentials,
}: {
  site: SiteDetailItem;
  isBusy: boolean;
  onClose: () => void;
  onSave: (
    verificationStatus: string,
    operationalStatus: string,
    notes: string
  ) => Promise<void>;
  onUpdateCredentials: (
    subcollection: 'nvrs' | 'cameras' | 'otherDevices',
    deviceId: string,
    username: string,
    password: string
  ) => Promise<void>;
}) {
  const [detailTab, setDetailTab] = useState<'overview' | 'nvrs' | 'cameras' | 'devices' | 'status'>('overview');
  const [showPasswords, setShowPasswords] = useState(true);
  const [camSearch, setCamSearch] = useState('');
  const [editingCredKey, setEditingCredKey] = useState<string | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [verificationStatus, setVerificationStatus] = useState(
    site.verificationStatus || 'Unverified'
  );
  const [operationalStatus, setOperationalStatus] = useState(
    site.operationalStatus || 'Open'
  );
  const [notes, setNotes] = useState(site.notes || '');

  const filteredCams = useMemo(() => {
    const q = camSearch.trim().toLowerCase();
    if (!q) return site.cameras;
    return site.cameras.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.ipAddress || '').toLowerCase().includes(q) ||
        (c.nvr || '').toLowerCase().includes(q) ||
        (c.location || '').toLowerCase().includes(q)
    );
  }, [site.cameras, camSearch]);

  const renderCredEditChip = (
    credKey: string,
    currentUsername?: string,
    currentPassword?: string
  ) => (
    <TouchableOpacity
      onPress={() => {
        setEditingCredKey(credKey);
        setEditUsername(currentUsername || '');
        setEditPassword(currentPassword || '');
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        borderRadius: 8,
        paddingHorizontal: 8,
        paddingVertical: 4,
      }}
    >
      <Ionicons name="create-outline" size={12} color={Colors.forest} />
      <Text style={{ fontSize: 10, fontWeight: '700', color: Colors.forest }}>Edit</Text>
    </TouchableOpacity>
  );

  const renderCredEditorOrBox = (
    credKey: string,
    subcollection: 'nvrs' | 'cameras' | 'otherDevices',
    deviceId: string,
    username?: string,
    password?: string
  ) => {
    if (editingCredKey === credKey) {
      return (
        <View
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: 10,
            borderWidth: 1,
            borderColor: '#86EFAC',
            padding: 10,
            gap: 8,
            marginTop: 4,
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '800', color: Colors.forest }}>
            Edit Username & Password
          </Text>
          <TextInput
            style={styles.input}
            value={editUsername}
            onChangeText={setEditUsername}
            placeholder="Username"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
          />
          <TextInput
            style={styles.input}
            value={editPassword}
            onChangeText={setEditPassword}
            placeholder="Password"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
          />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <TouchableOpacity
              onPress={() => setEditingCredKey(null)}
              disabled={isBusy}
              style={{ paddingHorizontal: 10, paddingVertical: 6 }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.textMuted }}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={async () => {
                await onUpdateCredentials(subcollection, deviceId, editUsername.trim(), editPassword);
                setEditingCredKey(null);
              }}
              disabled={isBusy}
              style={{
                backgroundColor: Colors.forest,
                borderRadius: 8,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>
                {isBusy ? 'Saving...' : 'Save'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }
    return renderCredentials(username, password);
  };

  const renderCredentials = (username?: string, password?: string) => {
    if (!username && !password) return null;
    return (
      <View
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: 8,
          borderWidth: 1,
          borderColor: '#E5E7EB',
          paddingHorizontal: 10,
          paddingVertical: 6,
          gap: 4,
          marginTop: 4,
        }}
      >
        {username ? (
          <View>
            <Text style={{ fontSize: 9, fontWeight: '800', color: '#64748B' }}>USERNAME</Text>
            <Text selectable style={{ fontSize: 12, fontWeight: '700', color: Colors.text, fontFamily: 'Courier' }}>
              {username}
            </Text>
          </View>
        ) : null}
        {password ? (
          <View>
            <Text style={{ fontSize: 9, fontWeight: '800', color: '#64748B' }}>PASSWORD</Text>
            <Text selectable style={{ fontSize: 12, fontWeight: '700', color: Colors.text, fontFamily: 'Courier' }}>
              {showPasswords ? password : '••••••••'}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  const renderPasswordToggle = () => (
    <TouchableOpacity
      onPress={() => setShowPasswords((v) => !v)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
        <Ionicons name="key-outline" size={15} color={Colors.forest} />
        <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.forest }}>
          {showPasswords
            ? 'Passwords Visible (Hold IP/User/Pass to Copy)'
            : 'Passwords Hidden (Tap to Reveal)'}
        </Text>
      </View>
      <Ionicons name={showPasswords ? 'eye-off-outline' : 'eye-outline'} size={16} color={Colors.forest} />
    </TouchableOpacity>
  );

  return (
    <CrestModalShell
      visible
      onClose={onClose}
      title={site.name}
      subtitle={[site.clientName, site.siteType].filter(Boolean).join(' • ') || 'Site Technical Reference'}
      icon="business-outline"
      footer={
        <CrestModalFooter
          cancelLabel="Close"
          onCancel={onClose}
          confirmLabel={isBusy ? 'Saving...' : 'Save Status'}
          confirmDisabled={isBusy}
          onConfirm={() => onSave(verificationStatus, operationalStatus, notes.trim())}
        />
      }
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {(
          [
            ['overview', 'Overview'],
            ['nvrs', `NVRs (${site.nvrs.length})`],
            ['cameras', `Cameras (${site.cameras.length})`],
            ['devices', `Devices (${site.otherDevices.length})`],
            ['status', 'Status & Notes'],
          ] as const
        ).map(([k, lbl]) => {
          const active = detailTab === k;
          return (
            <TouchableOpacity
              key={k}
              onPress={() => setDetailTab(k)}
              style={[
                styles.statusOption,
                active && styles.statusOptionActive,
                { paddingHorizontal: 12, paddingVertical: 7, flex: 0 },
              ]}
            >
              <Text style={[styles.statusOptionText, active && styles.statusOptionTextActive]}>
                {lbl}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {detailTab === 'overview' && (
        <>
          <View style={styles.overviewCard}>
            <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B' }}>CLIENT</Text>
            <Text style={styles.modalItemSub}>{site.clientName || 'N/A'}</Text>
            {site.projectName ? (
              <>
                <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B', marginTop: 4 }}>PROJECT</Text>
                <Text style={styles.infoText}>{site.projectName}</Text>
              </>
            ) : null}
            {site.mccId ? (
              <>
                <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B', marginTop: 4 }}>MCC ID</Text>
                <Text selectable style={styles.infoText}>{site.mccId}</Text>
              </>
            ) : null}
            {site.amcType ? <Text style={styles.infoText}>AMC Type: {site.amcType}</Text> : null}
            {site.entityStatus ? <Text style={styles.infoText}>Entity Status: {site.entityStatus}</Text> : null}
            <Text style={styles.infoText}>
              Totals: {site.totalCameras} Cameras • {site.totalNvrs} NVRs • {site.otherDevices.length} Other Devices
            </Text>
            {site.contactPerson || site.contactPhone ? (
              <>
                <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B', marginTop: 4 }}>CONTACT</Text>
                <Text selectable style={styles.infoText}>
                  {[site.contactPerson, site.contactPhone].filter(Boolean).join(' • ')}
                </Text>
              </>
            ) : null}
            {site.address ? (
              <>
                <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B', marginTop: 4 }}>ADDRESS</Text>
                <Text selectable style={styles.infoText}>{site.address}</Text>
              </>
            ) : null}
            {site.latitude != null && site.longitude != null ? (
              <TouchableOpacity
                onPress={() => {
                  Linking.openURL(
                    `https://www.google.com/maps/search/?api=1&query=${site.latitude},${site.longitude}`
                  ).catch(() => {});
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: 6,
                  alignSelf: 'flex-start',
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.mintBorder,
                  backgroundColor: Colors.mintBg,
                }}
              >
                <Ionicons name="location-outline" size={14} color={Colors.forest} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.forest }}>
                  Open Site Location in Maps
                </Text>
              </TouchableOpacity>
            ) : null}
            {site.notes ? (
              <>
                <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B', marginTop: 4 }}>SITE NOTES</Text>
                <Text style={styles.infoText}>{site.notes}</Text>
              </>
            ) : null}
          </View>

          {site.attachments && site.attachments.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>Attachments ({site.attachments.length})</Text>
              {site.attachments.map((att) => (
                <TouchableOpacity
                  key={att.id || att.url}
                  style={styles.overviewCard}
                  onPress={() => Linking.openURL(att.url).catch(() => {})}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.forest }}>
                    {att.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
        </>
      )}

      {detailTab === 'nvrs' && (
        <>
          {renderPasswordToggle()}
          {site.nvrs.length === 0 ? (
            <EmptyStateCard title="No NVRs" subtitle="No NVRs recorded for this site." />
          ) : (
            site.nvrs.map((nvr) => {
              const credKey = `nvrs:${nvr.id}`;
              return (
              <View key={nvr.id} style={styles.overviewCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: Colors.text, flex: 1 }}>
                    {nvr.nvrNumber || 'NVR'}
                  </Text>
                  {renderCredEditChip(credKey, nvr.username, nvr.password)}
                </View>
                <Text style={styles.infoText}>
                  {[
                    nvr.brand,
                    nvr.model,
                    nvr.totalChannels != null ? `${nvr.totalChannels}ch` : '',
                    nvr.firmwareVersion ? `FW: ${nvr.firmwareVersion}` : '',
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </Text>
                {nvr.hdds && nvr.hdds.length > 0 ? (
                  <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.forest }}>
                    HDDs: {nvr.hdds.map((h) => `${h.size} × ${h.count}`).join(', ')}
                  </Text>
                ) : null}
                {nvr.ipAddress ? (
                  <View style={{ marginTop: 2 }}>
                    <Text style={{ fontSize: 9, fontWeight: '800', color: '#64748B' }}>IP ADDRESS</Text>
                    <Text selectable style={{ fontSize: 12, fontWeight: '700', color: Colors.text, fontFamily: 'Courier' }}>
                      {nvr.ipAddress}
                    </Text>
                  </View>
                ) : null}
                {renderCredEditorOrBox(credKey, 'nvrs', nvr.id, nvr.username, nvr.password)}
              </View>
              );
            })
          )}
        </>
      )}

      {detailTab === 'cameras' && (
        <>
          {renderPasswordToggle()}
          <TextInput
            style={styles.input}
            value={camSearch}
            onChangeText={setCamSearch}
            placeholder="Filter cameras by name, IP, NVR, location..."
            placeholderTextColor={Colors.textMuted}
          />
          {filteredCams.length === 0 ? (
            <EmptyStateCard title="No Cameras" subtitle="No cameras match your filter." />
          ) : (
            filteredCams.map((cam) => {
              const credKey = `cameras:${cam.id}`;
              return (
              <View key={cam.id} style={styles.overviewCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: Colors.text, flex: 1 }}>
                    {cam.name}
                  </Text>
                  {renderCredEditChip(credKey, cam.username, cam.password)}
                </View>
                <Text style={styles.infoText}>
                  {[
                    cam.brand,
                    cam.model,
                    cam.nvr ? `NVR: ${cam.nvr}` : '',
                    cam.level ? `Lvl: ${cam.level}` : '',
                    cam.drawingNumber ? `Dwg: ${cam.drawingNumber}` : '',
                    cam.location,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </Text>
                {cam.resolution || cam.encoding || cam.frameRate || cam.bitrate ? (
                  <Text style={styles.infoText}>
                    Stream:{' '}
                    {[
                      cam.resolution,
                      cam.encoding,
                      cam.frameRate ? `${cam.frameRate}fps` : '',
                      cam.bitrate ? `${cam.bitrate}kbps` : '',
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </Text>
                ) : null}
                {cam.ipAddress ? (
                  <View style={{ marginTop: 2 }}>
                    <Text style={{ fontSize: 9, fontWeight: '800', color: '#64748B' }}>IP ADDRESS</Text>
                    <Text selectable style={{ fontSize: 12, fontWeight: '700', color: Colors.text, fontFamily: 'Courier' }}>
                      {cam.ipAddress}
                    </Text>
                  </View>
                ) : null}
                {renderCredEditorOrBox(credKey, 'cameras', cam.id, cam.username, cam.password)}
              </View>
              );
            })
          )}
        </>
      )}

      {detailTab === 'devices' && (
        <>
          {renderPasswordToggle()}
          {site.otherDevices.length === 0 ? (
            <EmptyStateCard title="No Other Devices" subtitle="No other devices recorded for this site." />
          ) : (
            site.otherDevices.map((dev) => {
              const credKey = `otherDevices:${dev.id}`;
              return (
              <View key={dev.id} style={styles.overviewCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: Colors.text, flex: 1 }}>
                    {dev.name}
                  </Text>
                  {renderCredEditChip(credKey, dev.username, dev.password)}
                </View>
                <Text style={styles.infoText}>
                  {[
                    dev.deviceType,
                    dev.brand,
                    dev.model,
                    dev.quantity != null ? `Qty: ${dev.quantity}` : '',
                    dev.firmware ? `FW: ${dev.firmware}` : '',
                    dev.location,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </Text>
                {dev.ipAddress ? (
                  <View style={{ marginTop: 2 }}>
                    <Text style={{ fontSize: 9, fontWeight: '800', color: '#64748B' }}>IP ADDRESS</Text>
                    <Text selectable style={{ fontSize: 12, fontWeight: '700', color: Colors.text, fontFamily: 'Courier' }}>
                      {dev.ipAddress}
                    </Text>
                  </View>
                ) : null}
                {renderCredEditorOrBox(credKey, 'otherDevices', dev.id, dev.username, dev.password)}
              </View>
              );
            })
          )}
        </>
      )}

      {detailTab === 'status' && (
        <>
          <Text style={styles.fieldLabel}>Verification Status</Text>
          <View style={styles.statusRow}>
            {(['Verified', 'Unverified'] as const).map((st) => {
              const active = verificationStatus.toLowerCase() === st.toLowerCase();
              return (
                <TouchableOpacity
                  key={st}
                  style={[styles.statusOption, active && styles.statusOptionActive]}
                  onPress={() => setVerificationStatus(st)}
                >
                  <Text style={[styles.statusOptionText, active && styles.statusOptionTextActive]}>
                    {st}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>Operational Status</Text>
          <View style={styles.statusRow}>
            {(['Open', 'Closed'] as const).map((op) => {
              const active = operationalStatus.toLowerCase() === op.toLowerCase();
              return (
                <TouchableOpacity
                  key={op}
                  style={[styles.statusOption, active && styles.statusOptionActive]}
                  onPress={() => setOperationalStatus(op)}
                >
                  <Text style={[styles.statusOptionText, active && styles.statusOptionTextActive]}>
                    {op}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>Site Notes</Text>
          <TextInput
            style={[styles.input, { minHeight: 80 }]}
            multiline
            textAlignVertical="top"
            value={notes}
            onChangeText={setNotes}
            placeholder="Site notes..."
            placeholderTextColor={Colors.textMuted}
          />
        </>
      )}
    </CrestModalShell>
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
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    alignItems: 'center',
  },
  subTabBtnActive: {
    backgroundColor: Colors.forest,
    borderColor: Colors.forest,
  },
  subTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.forest,
  },
  subTabTextActive: {
    color: '#FFFFFF',
  },
  scroll: {
    flex: 1,
  },
  content: {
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
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 8,
    marginTop: 2,
  },
  mapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.mintBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  mapBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.forest,
  },
  editHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.mintBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionNumText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.forest,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.forest,
    letterSpacing: 0.5,
  },
  overviewCard: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 4,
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
    minHeight: 110,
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
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
});
