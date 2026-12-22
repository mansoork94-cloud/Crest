import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { CompanyLogo } from '../components/Common';
import { CompanyProfileInfo } from '../types';
import { useResponsive } from '../utils/responsive';

export function LoginScreen({
  initialServerUrl,
  companyProfile,
  isLoading,
  errorMessage,
  onLogin,
  onSignUp,
}: {
  initialServerUrl: string;
  companyProfile: CompanyProfileInfo;
  isLoading: boolean;
  errorMessage: string | null;
  onLogin: (email: string, password: string, serverUrl: string) => void;
  onSignUp?: (payload: {
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    password: string;
  }) => Promise<string>;
}) {
  const [serverUrl, setServerUrl] = useState(initialServerUrl);
  const [showServerField, setShowServerField] = useState(false);
  const [isSignUpMode, setIsSignUpMode] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const passwordInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (initialServerUrl) {
      setServerUrl(initialServerUrl);
    }
  }, [initialServerUrl]);

  const handlePrimaryAction = async () => {
    setLocalError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }
    if (!isSignUpMode) {
      onLogin(trimmedEmail, password, serverUrl.trim() || initialServerUrl);
      return;
    }
    if (!firstName.trim()) {
      setLocalError('Please enter your first name.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    if (!onSignUp) return;
    try {
      const msg = await onSignUp({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: trimmedEmail,
        phoneNumber: phoneNumber.trim(),
        password,
      });
      setSuccessMsg(msg);
      setIsSignUpMode(false);
      setPassword('');
      setConfirmPassword('');
    } catch (e: any) {
      setLocalError(e?.message || 'Sign up failed.');
    }
  };

  const { isTablet, horizontalPadding } = useResponsive();
  const shownError = localError || errorMessage;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingHorizontal: horizontalPadding }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.brandWrap, isTablet && { maxWidth: 480, width: '100%', alignSelf: 'center' }]}>
          <CompanyLogo
            logoUrl={companyProfile.logoUrl}
            serverBaseUrl={serverUrl}
            size={68}
          />
          <Text style={styles.brandName}>{companyProfile.name || 'CREST'}</Text>
          <Text style={styles.brandSub}>Field Operations & Project Portal</Text>
        </View>

        <View style={[styles.card, isTablet && { maxWidth: 480, width: '100%', alignSelf: 'center' }]}>
          <Text style={styles.cardTitle}>
            {isSignUpMode ? 'Create Account' : 'Sign In'}
          </Text>

          {successMsg ? (
            <View
              style={{
                backgroundColor: Colors.mintBg,
                borderRadius: 10,
                padding: 10,
                marginBottom: 8,
              }}
            >
              <Text style={{ color: Colors.forest, fontSize: 12, fontWeight: '700' }}>
                {successMsg}
              </Text>
            </View>
          ) : null}

          {isSignUpMode && (
            <>
              <Text style={styles.label}>First Name *</Text>
              <TextInput
                style={styles.input}
                value={firstName}
                onChangeText={setFirstName}
                placeholder="First name"
              />
              <Text style={styles.label}>Last Name</Text>
              <TextInput
                style={styles.input}
                value={lastName}
                onChangeText={setLastName}
                placeholder="Last name"
              />
              <Text style={styles.label}>Phone Number</Text>
              <TextInput
                style={styles.input}
                value={phoneNumber}
                onChangeText={setPhoneNumber}
                placeholder="+971..."
                keyboardType="phone-pad"
              />
            </>
          )}

          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              if (localError) setLocalError(null);
            }}
            placeholder="you@company.com"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => passwordInputRef.current?.focus()}
          />

          <Text style={styles.label}>Password</Text>
          <View style={styles.pwWrap}>
            <TextInput
              ref={passwordInputRef}
              style={styles.pwInput}
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                if (localError) setLocalError(null);
              }}
              placeholder="Enter password"
              placeholderTextColor={Colors.textMuted}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType={isSignUpMode ? 'newPassword' : 'password'}
              autoComplete={isSignUpMode ? 'password-new' : 'password'}
              returnKeyType={isSignUpMode ? 'next' : 'go'}
              onSubmitEditing={() => {
                if (!isSignUpMode && !isLoading) {
                  handlePrimaryAction();
                }
              }}
            />
            <TouchableOpacity
              onPress={() => setShowPassword((prev) => !prev)}
              style={styles.eyeBtn}
            >
              <Ionicons
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color={Colors.textMuted}
              />
            </TouchableOpacity>
          </View>

          {isSignUpMode && (
            <>
              <Text style={styles.label}>Confirm Password</Text>
              <TextInput
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Re-enter password"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
            </>
          )}

          {shownError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{shownError}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.loginBtn, isLoading && { opacity: 0.7 }]}
            disabled={
              isLoading ||
              !email.trim() ||
              !password ||
              (isSignUpMode && !firstName.trim())
            }
            onPress={handlePrimaryAction}
          >
            {isLoading ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.loginBtnText}>
                {isSignUpMode ? 'Create Account' : 'Sign In'}
              </Text>
            )}
          </TouchableOpacity>

          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              marginTop: 14,
              gap: 6,
            }}
          >
            <Text style={{ fontSize: 12, color: Colors.textMuted }}>
              {isSignUpMode ? 'Already have an account?' : "Don't have an account?"}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setIsSignUpMode((prev) => !prev);
                setLocalError(null);
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: Colors.green }}>
                {isSignUpMode ? 'Sign In' : 'Sign Up'}
              </Text>
            </TouchableOpacity>
          </View>

          {showServerField && (
            <View style={{ marginTop: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.label}>Server URL</Text>
                {serverUrl !== 'https://crestapi.infratechme.com' && (
                  <TouchableOpacity onPress={() => setServerUrl('https://crestapi.infratechme.com')}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.green }}>Reset Default</Text>
                  </TouchableOpacity>
                )}
              </View>
              <TextInput
                style={styles.input}
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="https://crestapi.infratechme.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
            </View>
          )}

          <TouchableOpacity
            onPress={() => setShowServerField((prev) => !prev)}
            style={{
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              marginTop: 10,
              gap: 5,
            }}
          >
            <Ionicons name="cloud-outline" size={14} color={Colors.textMuted} />
            <Text style={{ fontSize: 11, fontWeight: '600', color: Colors.textMuted }}>
              {showServerField ? 'Hide Server Settings' : 'Server Settings'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  brandWrap: {
    alignItems: 'center',
    marginBottom: 24,
  },
  brandName: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.forest,
    marginTop: 10,
    textAlign: 'center',
  },
  brandSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.mintBorder,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 5,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: Colors.text,
    backgroundColor: '#FFF',
  },
  pwWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 11,
    backgroundColor: '#FFF',
  },
  pwInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: Colors.text,
  },
  eyeBtn: {
    paddingHorizontal: 12,
  },
  errorBox: {
    backgroundColor: Colors.redBg,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  errorText: {
    color: Colors.red,
    fontSize: 12,
    fontWeight: '600',
  },
  loginBtn: {
    backgroundColor: Colors.green,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  loginBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 15,
  },
});
