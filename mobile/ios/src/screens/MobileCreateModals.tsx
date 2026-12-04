import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { AdminUserRecord, StaffUser } from '../types';
import { DatePickerField, DateTimePickerField, TimePickerField } from '../components/Common';

export type CreatableModuleType = 'troubleshooting' | 'generalTasks' | 'siteVisits' | 'inspections';

export function CreateModuleEntryModal({
  moduleType,
  staffUsers,
  isBusy,
  onCreate,
  onClose,
}: {
  moduleType: CreatableModuleType | null;
  staffUsers: StaffUser[];
  isBusy: boolean;
  onCreate: (moduleType: CreatableModuleType, payload: any) => Promise<void>;
  onClose: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('');
  const [clientOrSite, setClientOrSite] = useState('');
  const [projectName, setProjectName] = useState('');
  const [concernPerson, setConcernPerson] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [supportType, setSupportType] = useState('Onsite');
  const [priority, setPriority] = useState('Medium');
  const [inspectionType, setInspectionType] = useState('ADMCC');
  const [timeIn, setTimeIn] = useState('');
  const [timeOut, setTimeOut] = useState('');
  const [notes, setNotes] = useState('');
  const [assignedUids, setAssignedUids] = useState<string[]>([]);
  const [assistanceUids, setAssistanceUids] = useState<string[]>([]);

  useEffect(() => {
    if (!moduleType) return;
    setTitle('');
    setDate(new Date().toISOString().slice(0, 10));
    setTime('');
    setClientOrSite('');
    setProjectName('');
    setConcernPerson('');
    setContactNumber('');
    setSupportType('Onsite');
    setPriority('Medium');
    setInspectionType('ADMCC');
    setTimeIn('');
    setTimeOut('');
    setNotes('');
    setAssignedUids([]);
    setAssistanceUids([]);
  }, [moduleType]);

  const projectStaffOnly = useMemo(
    () => staffUsers.filter((u) => (u.role || '').toLowerCase() === 'project staff'),
    [staffUsers]
  );

  if (!moduleType) return null;

  const toggleUid = (uid: string, list: string[], setter: React.Dispatch<React.SetStateAction<string[]>>) => {
    setter(list.includes(uid) ? list.filter((x) => x !== uid) : [...list, uid]);
  };

  const modalTitle =
    moduleType === 'troubleshooting'
      ? 'New Troubleshooting'
      : moduleType === 'generalTasks'
      ? 'New General Task'
      : moduleType === 'siteVisits'
      ? 'New Site Visit'
      : 'New Inspection';

  const handleSubmit = async () => {
    if (!title.trim()) {
      Alert.alert('Required', 'Please enter a title.');
      return;
    }
    if (moduleType === 'inspections' && !clientOrSite.trim()) {
      Alert.alert('Required', 'Please enter a site name.');
      return;
    }
    const selectedStaff = staffUsers.filter((u) => assignedUids.includes(u.uid));
    const selectedAssist = staffUsers.filter((u) => assistanceUids.includes(u.uid));
    try {
      await onCreate(moduleType, {
        title: title.trim(),
        date: date.trim() || today,
        time: time.trim(),
        clientName: clientOrSite.trim(),
        siteName: clientOrSite.trim(),
        projectName: projectName.trim(),
        concernPerson: concernPerson.trim(),
        contactNumber: contactNumber.trim(),
        supportType,
        priority,
        inspectionType,
        timeIn: timeIn.trim(),
        timeOut: timeOut.trim() || null,
        notes: notes.trim(),
        assignedStaff: selectedStaff,
        assistanceStaff: selectedAssist,
      });
      onClose();
    } catch (e: any) {
      Alert.alert('Create Failed', e?.message || 'Could not create entry.');
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{modalTitle}</Text>
          <TouchableOpacity
            onPress={onClose}
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: 'rgba(255,255,255,0.14)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.label}>Title *</Text>
          <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="Enter title..." />

          <DatePickerField
            label={moduleType === 'generalTasks' ? 'Due Date' : 'Date'}
            value={date}
            onChange={setDate}
          />

          {moduleType === 'troubleshooting' && (
            <>
              <Text style={styles.label}>Client Name</Text>
              <TextInput style={styles.input} value={clientOrSite} onChangeText={setClientOrSite} placeholder="Client name..." />
              <Text style={styles.label}>Project Name (Optional)</Text>
              <TextInput style={styles.input} value={projectName} onChangeText={setProjectName} placeholder="Project..." />
              <Text style={styles.label}>Concern Person</Text>
              <TextInput style={styles.input} value={concernPerson} onChangeText={setConcernPerson} placeholder="Contact person..." />
              <Text style={styles.label}>Contact Number</Text>
              <TextInput style={styles.input} value={contactNumber} onChangeText={setContactNumber} placeholder="+971..." />
              <Text style={styles.label}>Support Type</Text>
              <View style={styles.chipRow}>
                {['Onsite', 'Remote'].map((st) => (
                  <TouchableOpacity
                    key={st}
                    style={[styles.chip, supportType === st && styles.chipActive]}
                    onPress={() => setSupportType(st)}
                  >
                    <Text style={[styles.chipText, supportType === st && styles.chipTextActive]}>{st}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {moduleType === 'generalTasks' && (
            <>
              <Text style={styles.label}>Priority</Text>
              <View style={styles.chipRow}>
                {['Low', 'Medium', 'High', 'Urgent'].map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[styles.chip, priority === p && styles.chipActive]}
                    onPress={() => setPriority(p)}
                  >
                    <Text style={[styles.chipText, priority === p && styles.chipTextActive]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <DateTimePickerField label="Time In (Date & Time)" value={timeIn} onChange={setTimeIn} />
              <DateTimePickerField label="Time Out (Date & Time)" value={timeOut} onChange={setTimeOut} />
            </>
          )}

          {moduleType === 'siteVisits' && (
            <>
              <Text style={styles.label}>Client / Site Name</Text>
              <TextInput style={styles.input} value={clientOrSite} onChangeText={setClientOrSite} placeholder="Client or site..." />
              <TimePickerField
                label="Visit Time (Optional)"
                value={time}
                onChange={setTime}
                placeholder="Select visit time"
                allowClear
              />
            </>
          )}

          {moduleType === 'inspections' && (
            <>
              <Text style={styles.label}>Site Name *</Text>
              <TextInput style={styles.input} value={clientOrSite} onChangeText={setClientOrSite} placeholder="Site name..." />
              <Text style={styles.label}>Inspection Type</Text>
              <View style={styles.chipRow}>
                {['ADMCC', 'SIRA', 'Civil Defense', 'Internal', 'Client'].map((it) => (
                  <TouchableOpacity
                    key={it}
                    style={[styles.chip, inspectionType === it && styles.chipActive]}
                    onPress={() => setInspectionType(it)}
                  >
                    <Text style={[styles.chipText, inspectionType === it && styles.chipTextActive]}>{it}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>ADMCC Inspector Name</Text>
              <TextInput style={styles.input} value={concernPerson} onChangeText={setConcernPerson} placeholder="Inspector name..." />
              <Text style={styles.label}>ADMCC Inspector Mobile</Text>
              <TextInput style={styles.input} value={contactNumber} onChangeText={setContactNumber} placeholder="Mobile..." />
            </>
          )}

          <Text style={styles.label}>{moduleType === 'inspections' ? 'Assign Inspectors' : 'Assign Staff'}</Text>
          <View style={styles.chipRow}>
            {staffUsers.map((s) => {
              const sel = assignedUids.includes(s.uid);
              return (
                <TouchableOpacity
                  key={s.uid}
                  style={[styles.chip, sel && styles.chipActive]}
                  onPress={() => toggleUid(s.uid, assignedUids, setAssignedUids)}
                >
                  <Text style={[styles.chipText, sel && styles.chipTextActive]}>{s.displayName}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {moduleType === 'generalTasks' && projectStaffOnly.length > 0 && (
            <>
              <Text style={styles.label}>Assistance Staff (Optional)</Text>
              <View style={styles.chipRow}>
                {projectStaffOnly.map((s) => {
                  const sel = assistanceUids.includes(s.uid);
                  return (
                    <TouchableOpacity
                      key={s.uid}
                      style={[styles.chip, sel && styles.chipActive]}
                      onPress={() => toggleUid(s.uid, assistanceUids, setAssistanceUids)}
                    >
                      <Text style={[styles.chipText, sel && styles.chipTextActive]}>{s.displayName}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          <Text style={styles.label}>
            {moduleType === 'troubleshooting'
              ? 'Issue Notes'
              : moduleType === 'inspections'
              ? 'Inspection Summary'
              : 'Description / Notes'}
          </Text>
          <TextInput
            style={[styles.input, { minHeight: 84, textAlignVertical: 'top' }]}
            multiline
            value={notes}
            onChangeText={setNotes}
            placeholder="Add details..."
          />
        </ScrollView>
        <View style={styles.footer}>
          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.saveBtn, isBusy && { opacity: 0.6 }]} disabled={isBusy} onPress={handleSubmit}>
            <Text style={styles.saveText}>{isBusy ? 'Creating...' : 'Create'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

export function AdminUserFormModal({
  visible,
  existing,
  isBusy,
  onCreate,
  onUpdate,
  onClose,
}: {
  visible: boolean;
  existing: AdminUserRecord | null;
  isBusy: boolean;
  onCreate: (payload: {
    displayName: string;
    email: string;
    password: string;
    role: string;
    phoneNumber: string;
    status: string;
  }) => Promise<void>;
  onUpdate: (payload: {
    uid: string;
    displayName: string;
    role: string;
    phoneNumber: string;
    status: string;
    password?: string;
  }) => Promise<void>;
  onClose: () => void;
}) {
  const isEdit = !!existing;
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [role, setRole] = useState('project staff');
  const [status, setStatus] = useState('active');

  useEffect(() => {
    if (!visible) return;
    setDisplayName(existing?.displayName || '');
    setEmail(existing?.email || '');
    setPassword('');
    setPhoneNumber(existing?.phoneNumber || '');
    setRole(existing?.role || 'project staff');
    setStatus(existing?.status || 'active');
  }, [visible, existing]);

  const roles = ['project staff', 'supervisor', 'manager', 'office-staff', 'sales', 'storekeeper', 'admin'];
  const statuses = ['active', 'inactive', 'disabled'];

  const handleSave = async () => {
    if (!displayName.trim()) {
      Alert.alert('Required', 'Full name is required.');
      return;
    }
    if (!isEdit && (!email.includes('@') || password.trim().length < 6)) {
      Alert.alert('Required', 'Valid email and password (min 6 chars) are required.');
      return;
    }
    try {
      if (isEdit && existing) {
        await onUpdate({
          uid: existing.uid,
          displayName: displayName.trim(),
          role,
          phoneNumber: phoneNumber.trim(),
          status,
          password: password.trim() || undefined,
        });
      } else {
        await onCreate({
          displayName: displayName.trim(),
          email: email.trim().toLowerCase(),
          password: password.trim(),
          role,
          phoneNumber: phoneNumber.trim(),
          status,
        });
      }
      onClose();
    } catch (e: any) {
      Alert.alert('Save Failed', e?.message || 'Could not save user.');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{isEdit ? 'Edit User Account' : 'Create New User'}</Text>
          <TouchableOpacity
            onPress={onClose}
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: 'rgba(255,255,255,0.14)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.label}>Full Name *</Text>
          <TextInput style={styles.input} value={displayName} onChangeText={setDisplayName} placeholder="Full name..." />

          <Text style={styles.label}>Email Address *</Text>
          <TextInput
            style={[styles.input, isEdit && { backgroundColor: '#F3F4F6', color: '#6B7280' }]}
            editable={!isEdit}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="user@company.com"
          />

          <Text style={styles.label}>
            {isEdit ? 'New Password (Optional, min 6 chars)' : 'Password * (min 6 chars)'}
          </Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••"
          />

          <Text style={styles.label}>Phone Number</Text>
          <TextInput style={styles.input} value={phoneNumber} onChangeText={setPhoneNumber} placeholder="+971..." />

          <Text style={styles.label}>Role</Text>
          <View style={styles.chipRow}>
            {roles.map((r) => (
              <TouchableOpacity
                key={r}
                style={[styles.chip, role === r && styles.chipActive]}
                onPress={() => setRole(r)}
              >
                <Text style={[styles.chipText, role === r && styles.chipTextActive]}>{r}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Account Status</Text>
          <View style={styles.chipRow}>
            {statuses.map((st) => (
              <TouchableOpacity
                key={st}
                style={[styles.chip, status === st && styles.chipActive]}
                onPress={() => setStatus(st)}
              >
                <Text style={[styles.chipText, status === st && styles.chipTextActive]}>{st}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.saveBtn, isBusy && { opacity: 0.6 }]} disabled={isBusy} onPress={handleSave}>
            <Text style={styles.saveText}>{isBusy ? 'Saving...' : isEdit ? 'Save User' : 'Create User'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#1E462E',
    borderBottomWidth: 1,
    borderColor: '#2E5B3E',
  },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  body: { padding: 16, gap: 8, paddingBottom: 28 },
  label: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary, marginTop: 4 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Colors.text,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  chipActive: { backgroundColor: Colors.green, borderColor: Colors.green },
  chipText: { fontSize: 11, fontWeight: '700', color: Colors.text },
  chipTextActive: { color: '#FFFFFF' },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
  },
  cancelText: { fontSize: 13, fontWeight: '700', color: Colors.text },
  saveBtn: {
    flex: 1.3,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.green,
    alignItems: 'center',
  },
  saveText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
