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
                  if (userProfile.email === 'admin@crest.app' && userProfile.role !== 'admin') {
                      userProfile.role = 'admin';
                      await setDoc(profileRef, userProfile, { merge: true });
                  }
                  
                  // Self-healing for missing name fields
                  if (!userProfile.firstName && userProfile.displayName) {
                    const nameParts = userProfile.displayName.split(' ');
                    userProfile.firstName = nameParts[0] || '';
                    userProfile.lastName = nameParts.slice(1).join(' ');
                    await setDoc(profileRef, { 
                        firstName: userProfile.firstName, 
                        lastName: userProfile.lastName 
                    }, { merge: true });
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
                      createdAt: now,
                      updatedAt: now,
                  };
                  await setDoc(profileRef, newProfile);
                  setProfile(newProfile);
              }
          } catch (e) {
              console.error("Failed to fetch or create user profile", e);
              setProfile(null);
          }
      };

      fetchProfile();

    } else if (!isUserLoading && !user) {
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
