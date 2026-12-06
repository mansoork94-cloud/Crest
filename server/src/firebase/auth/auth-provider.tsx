'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useUser } from './use-user';
import type { UserProfile } from '@/lib/types';

interface AuthContextType {
  user: any | null;
  setUser: (user: any | null) => void;
  profile: UserProfile | null;
  setProfile: (profile: UserProfile | null) => void;
  isLoading: boolean;
  error: Error | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { user, setUser, isLoading, error } = useUser();
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadProfile() {
      if (!user) {
        if (isMounted) setProfile(null);
        return;
      }

      try {
        const res = await fetch(`/api/db/users/${user.uid}`);
        const json = await res.json();

        if (isMounted) {
          if (json && json.data) {
            setProfile(json.data);
          } else {
            setProfile({
              uid: user.uid,
              email: user.email || '',
              firstName: user.displayName?.split(' ')[0] || '',
              lastName: user.displayName?.split(' ').slice(1).join(' ') || '',
              displayName: user.displayName || user.email,
              photoURL: null,
              role: (user.role as any) || 'admin',
              status: user.status || 'active',
              dutyStatus: 'on-duty',
            });
          }
        }
      } catch {
        if (isMounted) {
          setProfile({
            uid: user.uid,
            email: user.email || '',
            firstName: user.displayName?.split(' ')[0] || '',
            lastName: user.displayName?.split(' ').slice(1).join(' ') || '',
            displayName: user.displayName || user.email,
            photoURL: null,
            role: (user.role as any) || 'admin',
            status: user.status || 'active',
            dutyStatus: 'on-duty',
          });
        }
      }
    }

    loadProfile();

    const handleMutation = (e: any) => {
      if (user && e.detail?.path?.includes(`users/${user.uid}`)) {
        loadProfile();
      }
    };

    const handleRealtime = (e: any) => {
      const detail = e?.detail;
      if (!user || !detail?.collection) return;
      const col = String(detail.collection).toLowerCase();
      if ((col === 'users' || col === 'userprofiles') && (!detail.id || detail.id === user.uid)) {
        loadProfile();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('db-mutation', handleMutation);
      window.addEventListener('db-realtime', handleRealtime);
    }

    return () => {
      isMounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('db-mutation', handleMutation);
        window.removeEventListener('db-realtime', handleRealtime);
      }
    };
  }, [user]);

  const value = {
    user,
    setUser,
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
