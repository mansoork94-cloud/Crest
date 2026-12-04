import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import * as ImagePicker from 'expo-image-picker';
import { Colors } from '../theme';
import { DatePickerField, UserAvatar } from '../components/Common';
import { crestApi } from '../api/crestApi';
import { UserPointsSummary, UserProfileDetails, UserSession } from '../types';

const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'] as const;

export function ProfileModal({
  visible,
  user,
  serverBaseUrl,
  points,
  onClose,
  onProfileUpdated,
  onLogout,
}: {
  visible: boolean;
  user: UserSession;
  serverBaseUrl: string;
  points: UserPointsSummary;
  onClose: () => void;
  onProfileUpdated: (updated: UserSession) => void;
  onLogout: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [activeTab, setActiveTab] = useState<'info' | 'security'>('info');

  const [details, setDetails] = useState<UserProfileDetails | null>(null);
  const [photoURL, setPhotoURL] = useState<string | null>(user.photoURL || null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [emiratesId, setEmiratesId] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    crestApi
      .getMyProfile()
      .then((p) => {
        setDetails(p);
        setPhotoURL(p.photoURL || null);
        setFirstName(p.firstName || '');
        setLastName(p.lastName || '');
        setPhoneNumber(p.phoneNumber || '');
        setEmiratesId(p.emiratesId || '');
        setDateOfBirth(p.dateOfBirth || '');
        setGender(p.gender || '');
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [visible]);

  const pickAndUploadPhoto = async (source: 'camera' | 'library') => {
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', `Please allow ${source === 'camera' ? 'Camera' : 'Photo Library'} access in iPhone Settings.`);
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.45,
              base64: true,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.45,
              base64: true,
            });

      if (result.canceled || !result.assets?.[0]?.base64) return;
      const dataUri = `data:image/jpeg;base64,${result.assets[0].base64}`;
      setUploadingPhoto(true);
      const updated = await crestApi.updateMyProfile({ photoURL: dataUri });
      setPhotoURL(updated.photoURL || dataUri);
      setDetails(updated);
      onProfileUpdated({
        uid: updated.uid,
        email: updated.email,
        displayName: updated.displayName,
        role: updated.role,
        status: updated.status,
        photoURL: updated.photoURL,
      });
      Alert.alert('Photo Updated', 'Your profile picture has been saved.');
    } catch (e: any) {
      Alert.alert('Upload Failed', e?.message || 'Could not update profile photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveInfo = async () => {
    setSaving(true);
    try {
      const updated = await crestApi.updateMyProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phoneNumber: phoneNumber.trim(),
        emiratesId: emiratesId.trim(),
        dateOfBirth: dateOfBirth.trim(),
        gender,
      });
      setDetails(updated);
      onProfileUpdated({
        uid: updated.uid,
        email: updated.email,
        displayName: updated.displayName,
        role: updated.role,
        status: updated.status,
        photoURL: updated.photoURL,
      });
      Alert.alert('Saved', 'Your profile details have been updated.');
    } catch (e: any) {
      Alert.alert('Save Failed', e?.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword.length < 6) {
      Alert.alert('Password Too Short', 'New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Mismatch', 'New password and confirmation do not match.');
      return;
    }
    setChangingPw(true);
    try {
      await crestApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Password Updated', 'Your password has been changed for web and mobile login.');
    } catch (e: any) {
      Alert.alert('Failed', e?.message || 'Could not change password.');
    } finally {
      setChangingPw(false);
    }
  };

  const fullName =
    `${firstName} ${lastName}`.trim() || details?.displayName || user.displayName;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.root}>
        {/* CREST Forest Emerald Hero Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>My Profile</Text>
            <Text style={{ fontSize: 11, color: '#D1FAE5', marginTop: 1 }}>
              Account, credentials & digital signature
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {loading && !details ? (
          <View style={styles.center}>
            <ActivityIndicator color={Colors.forest} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            {/* Hero Card */}
            <View style={styles.heroCard}>
              <View style={{ alignItems: 'center', gap: 6 }}>
                <UserAvatar
                  photoUrl={photoURL || details?.photoURL || user.photoURL}
                  displayName={fullName}
                  serverBaseUrl={serverBaseUrl}
                  size={64}
                />
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity
                    style={styles.photoBtn}
                    disabled={uploadingPhoto}
                    onPress={() => pickAndUploadPhoto('camera')}
                  >
                    <Ionicons name="camera-outline" size={12} color="#FFFFFF" />
                    <Text style={styles.photoBtnText}>Cam</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.photoBtn}
                    disabled={uploadingPhoto}
                    onPress={() => pickAndUploadPhoto('library')}
                  >
                    <Ionicons name="image-outline" size={12} color="#FFFFFF" />
                    <Text style={styles.photoBtnText}>Pic</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroName} numberOfLines={1}>{fullName}</Text>
                <Text style={styles.heroEmail} numberOfLines={1}>{user.email}</Text>
                <View style={styles.badgeRow}>
                  <View style={styles.rolePill}>
                    <Text style={styles.rolePillText}>{user.role.toUpperCase()}</Text>
                  </View>
                  {details?.dutyStatus ? (
                    <View style={styles.dutyPill}>
                      <Text style={styles.rolePillText}>{details.dutyStatus.toUpperCase()}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Points & Employment Strip */}
            <View style={styles.metaRow}>
              {points.isEnabled && (
                <>
                  <View style={styles.metaCard}>
                    <Text style={styles.metaLabel}>Month Pts</Text>
                    <Text style={styles.metaVal}>{points.monthlyPoints}</Text>
                  </View>
                  <View style={styles.metaCard}>
                    <Text style={styles.metaLabel}>Overall Pts</Text>
                    <Text style={styles.metaVal}>{points.totalPoints}</Text>
                  </View>
                </>
              )}
              <View style={styles.metaCard}>
                <Text style={styles.metaLabel}>Staff ID</Text>
                <Text style={styles.metaValSmall}>{details?.staffId || '—'}</Text>
              </View>
            </View>

            {/* Sub-tab switcher */}
            <View style={styles.tabRow}>
              <TouchableOpacity
                style={[styles.tabBtn, activeTab === 'info' && styles.tabBtnActive]}
                onPress={() => setActiveTab('info')}
              >
                <Ionicons
                  name="person-outline"
                  size={15}
                  color={activeTab === 'info' ? '#FFFFFF' : Colors.forest}
                />
                <Text style={[styles.tabText, activeTab === 'info' && styles.tabTextActive]}>
                  Personal Info
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, activeTab === 'security' && styles.tabBtnActive]}
                onPress={() => setActiveTab('security')}
              >
                <Ionicons
                  name="key-outline"
                  size={15}
                  color={activeTab === 'security' ? '#FFFFFF' : Colors.forest}
                />
                <Text style={[styles.tabText, activeTab === 'security' && styles.tabTextActive]}>
                  Change Password
                </Text>
              </TouchableOpacity>
            </View>

            {activeTab === 'info' ? (
              <View style={styles.formCard}>
                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Text style={styles.label}>First Name</Text>
                    <TextInput
                      style={styles.input}
                      value={firstName}
                      onChangeText={setFirstName}
                      placeholder="First name"
                      placeholderTextColor={Colors.textMuted}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Last Name</Text>
                    <TextInput
                      style={styles.input}
                      value={lastName}
                      onChangeText={setLastName}
                      placeholder="Last name"
                      placeholderTextColor={Colors.textMuted}
                    />
                  </View>
                </View>

                <Text style={styles.label}>Phone Number</Text>
                <TextInput
                  style={styles.input}
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                  keyboardType="phone-pad"
                  placeholder="+971 50 000 0000"
                  placeholderTextColor={Colors.textMuted}
                />

                <Text style={styles.label}>Emirates ID</Text>
                <TextInput
                  style={styles.input}
                  value={emiratesId}
                  onChangeText={setEmiratesId}
                  placeholder="784-XXXX-XXXXXXX-X"
                  placeholderTextColor={Colors.textMuted}
                />

                <DatePickerField
                  label="Date of Birth"
                  value={dateOfBirth}
                  onChange={setDateOfBirth}
                  placeholder="Select date of birth"
                  allowClear
                />

                <Text style={styles.label}>Gender</Text>
                <View style={styles.chipWrap}>
                  {GENDERS.map((g) => {
                    const active = gender === g;
                    return (
                      <TouchableOpacity
                        key={g}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setGender(g)}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{g}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {details?.jobTitle || details?.joinDate ? (
                  <View style={styles.readonlyBox}>
                    <Text style={styles.readonlyText}>
                      Job Title: {details?.jobTitle || '—'}  •  Joined: {details?.joinDate || '—'}
                    </Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  style={[styles.primaryBtn, saving && { opacity: 0.6 }]}
                  disabled={saving}
                  onPress={handleSaveInfo}
                >
                  <Text style={styles.primaryBtnText}>
                    {saving ? 'Saving...' : 'Save Profile Info'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.formCard}>
                <Text style={styles.label}>Current Password</Text>
                <TextInput
                  style={styles.input}
                  secureTextEntry
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  placeholder="Enter current password"
                  placeholderTextColor={Colors.textMuted}
                />

                <Text style={styles.label}>New Password (min 6 chars)</Text>
                <TextInput
                  style={styles.input}
                  secureTextEntry
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="Enter new password"
                  placeholderTextColor={Colors.textMuted}
                />

                <Text style={styles.label}>Confirm New Password</Text>
                <TextInput
                  style={styles.input}
                  secureTextEntry
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter new password"
                  placeholderTextColor={Colors.textMuted}
                />

                <TouchableOpacity
                  style={[styles.primaryBtn, changingPw && { opacity: 0.6 }]}
                  disabled={changingPw}
                  onPress={handleChangePassword}
                >
                  <Text style={styles.primaryBtnText}>
                    {changingPw ? 'Updating...' : 'Update Password'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              style={styles.logoutBtn}
              onPress={() => {
                onClose();
                onLogout();
              }}
            >
              <Ionicons name="log-out-outline" size={18} color={Colors.red} />
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#1E462E',
    borderBottomWidth: 1,
    borderBottomColor: '#2E5B3E',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 14, gap: 12, paddingBottom: 36 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.forest,
    borderRadius: 16,
    padding: 16,
  },
  heroName: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  heroEmail: { fontSize: 12, color: '#D1FAE5', marginTop: 2 },
  badgeRow: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  rolePill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  dutyPill: {
    backgroundColor: 'rgba(82,171,118,0.45)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  rolePillText: { fontSize: 9, fontWeight: '800', color: '#FFFFFF' },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  photoBtnText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  metaRow: { flexDirection: 'row', gap: 8 },
  metaCard: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  metaLabel: { fontSize: 10, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase' },
  metaVal: { fontSize: 18, fontWeight: '900', color: Colors.forest, marginTop: 2 },
  metaValSmall: { fontSize: 13, fontWeight: '800', color: Colors.forest, marginTop: 5 },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: {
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
  tabBtnActive: { backgroundColor: Colors.forest, borderColor: Colors.forest },
  tabText: { fontSize: 13, fontWeight: '700', color: Colors.forest },
  tabTextActive: { color: '#FFFFFF' },
  formCard: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    gap: 8,
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 4 },
  label: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary, marginTop: 4 },
  input: {
    backgroundColor: Colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.text,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
  },
  chipActive: { backgroundColor: Colors.forest, borderColor: Colors.forest },
  chipText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  chipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  readonlyBox: {
    backgroundColor: Colors.mintSoft,
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
  },
  readonlyText: { fontSize: 12, color: Colors.forest, fontWeight: '600' },
  primaryBtn: {
    backgroundColor: Colors.forest,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.redBg,
    borderRadius: 12,
    paddingVertical: 12,
  },
  logoutText: { fontSize: 14, fontWeight: '800', color: Colors.red },
});
