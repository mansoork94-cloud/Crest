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
  const { user, isLoading: isUserLoading, error } = useUser();
  const [profile, setProfile] = useState<UserProfile | null>(null);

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
