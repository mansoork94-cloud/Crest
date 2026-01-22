'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, setDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import AppSidebar from '@/components/layout/app-sidebar';
import { ProjectsProvider } from '@/context/projects-context';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import type { UserProfile } from '@/lib/types';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/auth');
    }
    if (firestore && user) {
      const userRef = doc(firestore, 'users', user.uid);
      
      // The first user to sign up with this email will be an admin
      const adminEmail = 'admin@daylight.app';

      const profileData: Partial<UserProfile> = {
        id: user.uid,
        email: user.email || `anon-${user.uid.slice(0, 5)}@daylight.app`,
        role: user.email === adminEmail ? 'admin' : 'member',
      };

      if (user.displayName) {
        const nameParts = user.displayName.split(' ');
        profileData.firstName = nameParts[0];
        if (nameParts.length > 1) {
          profileData.lastName = nameParts.slice(1).join(' ');
        }
      } else if (user.isAnonymous) {
        profileData.firstName = 'Anonymous';
        profileData.lastName = 'User';
      }

      setDocumentNonBlocking(userRef, profileData, { merge: true });
    }
  }, [user, isUserLoading, router, firestore]);

  if (isUserLoading || !user) {
    return (
      <div className="flex h-screen w-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-[250px]" />
            <Skeleton className="h-4 w-[200px]" />
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <ProjectsProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>{children}</SidebarInset>
      </SidebarProvider>
    </ProjectsProvider>
  );
}
