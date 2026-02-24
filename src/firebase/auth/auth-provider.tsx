
'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from 'firebase/auth';
import { doc, onSnapshot, setDoc, updateDoc, arrayUnion } from 'firebase/firestore';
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
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const firestore = useFirestore();

  useEffect(() => {
    if (user && firestore) {
      setIsProfileLoading(true);
      const profileRef = doc(firestore, 'users', user.uid);
      
      const unsubscribe = onSnapshot(profileRef, async (docSnap) => {
        if (docSnap.exists()) {
            const userProfile = docSnap.data() as UserProfile;
            const now = new Date().toISOString();
            
            let profileChanged = false;
            // Self-healing for admin role
            if (userProfile.email === 'admin@crest.app' && userProfile.role !== 'admin') {
                userProfile.role = 'admin';
                profileChanged = true;
            }
            
            // Self-healing for missing name fields
            if (!userProfile.firstName && userProfile.displayName) {
              const nameParts = userProfile.displayName.split(' ');
              userProfile.firstName = nameParts[0] || '';
              userProfile.lastName = nameParts.slice(1).join(' ');
              profileChanged = true;
            }

            // Self-healing for login tracking
            if (!userProfile.lastLoginAt) {
                userProfile.lastLoginAt = now;
                userProfile.loginHistory = arrayUnion(now) as unknown as string[];
                profileChanged = true;
            }

            if (profileChanged) {
              await setDoc(profileRef, userProfile, { merge: true });
            }

            setProfile(userProfile);
        } else {
            const displayName = user.displayName || '';
            const nameParts = displayName.split(' ');
            const firstName = nameParts[0] || '';
            const lastName = nameParts.slice(1).join(' ');
            const now = new Date().toISOString();

            const newProfile: UserProfile = {
                uid: user.uid,
                email: user.email!,
                firstName: firstName,
                lastName: lastName,
                displayName: displayName,
                photoURL: user.photoURL,
                phoneNumber: user.phoneNumber || undefined,
                role: user.email === 'admin@crest.app' ? 'admin' : 'sales',
                status: 'active',
                lastLoginAt: now,
                loginHistory: [now],
                createdAt: now,
                updatedAt: now,
            };
            await setDoc(profileRef, newProfile);
            setProfile(newProfile);
        }
        setIsProfileLoading(false);
      }, (e) => {
        console.error("Failed to fetch user profile", e);
        setProfile(null);
        setIsProfileLoading(false);
      });

      return () => unsubscribe();

    } else if (!isUserLoading && !user) {
      setProfile(null);
      setIsProfileLoading(false);
    }
  }, [user, firestore, isUserLoading]);

  const isLoading = isUserLoading || isProfileLoading;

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
