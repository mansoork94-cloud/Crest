'use client';

import { useAuth } from "@/firebase/auth/auth-provider";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && user) {
      router.push('/dashboard');
    }
  }, [user, isLoading, router]);
  
  if (isLoading || user) {
      return (
          <div className="flex h-screen w-screen items-center justify-center">
              <p>Loading...</p>
          </div>
      );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/50 p-4">
      {children}
    </div>
  );
}
