'use client';

import React, { createContext, useContext, useState, ReactNode } from 'react';
import { User } from 'firebase/auth';
import { useUser } from './use-user';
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
  const { user, isLoading, error } = useUser();
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const value = {
    user,
    profile,
    setProfile,
    isLoading: isLoading || (!!user && !profile), // Also loading if user exists but profile hasn't been fetched yet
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
