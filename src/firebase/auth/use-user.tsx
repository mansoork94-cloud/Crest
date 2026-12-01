'use client';
import { apiFetch } from '@/lib/api-client';

import { useState, useEffect } from 'react';

export interface UserHookResult {
  user: any | null;
  setUser: (user: any | null) => void;
  isLoading: boolean;
  error: Error | null;
}

export const useUser = (): UserHookResult => {
  const [user, setUser] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function fetchUser() {
      try {
        const res = await apiFetch('/api/auth/me');
        const data = await res.json();
        if (isMounted) {
          if (data && data.user) {
            setUser(data.user);
          } else {
            setUser(null);
          }
          setIsLoading(false);
        }
      } catch (err: any) {
        if (isMounted) {
          setError(err);
          setUser(null);
          setIsLoading(false);
        }
      }
    }

    fetchUser();
    return () => {
      isMounted = false;
    };
  }, []);

  return { user, setUser, isLoading, error };
};
