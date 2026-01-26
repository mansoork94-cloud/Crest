'use client';

import { useState, useEffect } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { useAuthInstance } from '@/firebase/provider';
import { doc, onSnapshot } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import type { UserProfile } from '@/lib/types';

export interface UserHookResult {
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  error: Error | null;
}

export const useUser = (): UserHookResult => {
  const auth = useAuthInstance();
  const firestore = useFirestore();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(
      auth,
      (user) => {
        setUser(user);
        if (!user) {
          setProfile(null);
          setIsLoading(false);
        }
      },
      (error) => {
        setError(error);
        setIsLoading(false);
      }
    );
    
    return () => unsubscribeAuth();
  }, [auth]);

  useEffect(() => {
    if (user && firestore) {
      setIsLoading(true);
      const profileRef = doc(firestore, 'users', user.uid);
      const unsubscribeProfile = onSnapshot(
        profileRef,
        (docSnap) => {
          if (docSnap.exists()) {
            setProfile(docSnap.data() as UserProfile);
          } else {
            // Profile might not be created yet, this is handled in the main layout
            setProfile(null);
          }
          setIsLoading(false);
        },
        (error) => {
          console.error("Error fetching user profile:", error);
          setError(error);
          setProfile(null);
          setIsLoading(false);
        }
      );
      
      return () => unsubscribeProfile();
    }
  }, [user, firestore]);

  return { user, profile, isLoading, error };
};
