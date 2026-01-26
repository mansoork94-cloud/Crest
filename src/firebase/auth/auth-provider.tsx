'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useUser } from './use-user';
import { useFirestore } from '@/firebase';
import type { UserProfile } from '@/lib/types';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  setProfile: (profile: UserProfile | null) => void;
  isLoading: boolean;
  error: Error | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { user, isLoading: isUserLoading, error } = useUser();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const firestore = useFirestore();

  useEffect(() => {
    if (user && firestore) {
      const profileRef = doc(firestore, 'users', user.uid);
      
      const fetchProfile = async () => {
          try {
              const docSnap = await getDoc(profileRef);
              if (docSnap.exists()) {
                  const userProfile = docSnap.data() as UserProfile;
                  // Self-healing for admin role
                  if (userProfile.email === 'admin@daylight.app' && userProfile.role !== 'admin') {
                      userProfile.role = 'admin';
                      await setDoc(profileRef, userProfile);
                  }
                  setProfile(userProfile);
              } else {
                  const newProfile: UserProfile = {
                      uid: user.uid,
                      email: user.email!,
                      displayName: user.displayName,
                      photoURL: user.photoURL,
                      phoneNumber: user.phoneNumber || undefined,
                      role: user.email === 'admin@daylight.app' ? 'admin' : 'user',
                      status: 'active',
                  };
                  await setDoc(profileRef, newProfile);
                  setProfile(newProfile);
              }
          } catch (e) {
              console.error("Failed to fetch or create user profile", e);
              // Set profile to null or handle error state if needed
              setProfile(null);
          }
      };

      fetchProfile();

    } else if (!isUserLoading && !user) {
      // When auth is done loading and there's no user, clear the profile.
      setProfile(null);
    }
  }, [user, firestore, isUserLoading]);

  const isLoading = isUserLoading || (!!user && !profile);

  const value = {
    user,
    profile,
    setProfile,
    isLoading,
    error,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
