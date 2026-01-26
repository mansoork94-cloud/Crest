'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, setDocumentNonBlocking, updateDocumentNonBlocking, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import AppSidebar from '@/components/layout/app-sidebar';
import { ProjectsProvider } from '@/context/projects-context';
import { SidebarProvider } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import type { UserProfile } from '@/lib/types';
import AppHeader from '@/components/layout/app-header';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserProfileLoading } = useDoc<UserProfile>(userProfileRef);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/auth');
    }
    if (firestore && user && !isUserProfileLoading && !userProfile) {
      const userRef = doc(firestore, 'users', user.uid);

      const nameParts = user.displayName ? user.displayName.split(' ') : [];
      const firstName = nameParts[0] || (user.isAnonymous ? 'Anonymous' : '');
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : (user.isAnonymous ? 'User' : '');
      
      const isAdminByEmail = user.email === 'admin@daylight.app';

      const profileData: Partial<UserProfile> = {
        id: user.uid,
        email: user.email || `anon-${user.uid.slice(0, 5)}@daylight.app`,
        role: isAdminByEmail ? 'admin' : 'user',
        status: 'active',
        firstName,
        lastName,
      };

      if (user.photoURL) {
        profileData.photoUrl = user.photoURL;
      }

      setDocumentNonBlocking(userRef, profileData, { merge: true });
    }
  }, [user, isUserLoading, userProfile, isUserProfileLoading, router, firestore]);

  // Ensure admin@daylight.app always has the admin role if the profile already exists
  useEffect(() => {
      if (firestore && userProfile && userProfile.email === 'admin@daylight.app' && userProfile.role !== 'admin') {
          const userRef = doc(firestore, 'users', userProfile.id);
          updateDocumentNonBlocking(userRef, { role: 'admin' });
      }
  }, [firestore, userProfile]);

  if (isUserLoading || !user || isUserProfileLoading) {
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
  
  if (!userProfile) {
    // This can happen briefly while the profile is being created.
    return (
       <div className="flex h-screen w-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <p>Creating user profile...</p>
        </div>
      </div>
    )
  }
  
  return (
    <ProjectsProvider>
      <SidebarProvider>
        <AppSidebar userProfile={userProfile} />
        <div className="flex flex-1 flex-col">
            <AppHeader />
            <main className="flex-1 overflow-y-auto p-4 sm:p-6">
                {children}
            </main>
        </div>
      </SidebarProvider>
    </ProjectsProvider>
  );
}
