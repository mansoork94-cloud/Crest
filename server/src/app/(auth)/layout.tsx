'use client';

import { useAuth } from "@/firebase/auth/auth-provider";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && user && pathname !== '/signup') {
      router.push('/dashboard');
    }
  }, [user, isLoading, pathname, router]);

  return (
    <div className="min-h-screen relative flex items-center justify-center bg-gradient-to-br from-background via-muted/30 to-primary/5 p-4 overflow-hidden" suppressHydrationWarning>
      {/* Background Decorative Ambient Aura Glows */}
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />
      
      <div className="relative z-10 w-full flex items-center justify-center">
        {children}
      </div>
    </div>
  );
}
