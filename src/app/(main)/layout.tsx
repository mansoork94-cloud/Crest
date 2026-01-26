'use client';

import { useAuth } from '@/firebase/auth/auth-provider';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import AppSidebar from '@/components/layout/app-sidebar';
import { ProjectsProvider } from '@/context/projects-context';
import { SidebarProvider } from '@/components/ui/sidebar';
import AppHeader from '@/components/layout/app-header';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import type { UserProfile } from '@/lib/types';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, profile, setProfile } = useAuth();
  const router = useRouter();
  const firestore = useFirestore();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push('/login');
    }
  }, [user, isLoading, router]);
  
  useEffect(() => {
    if (user && !profile && firestore) {
      const profileRef = doc(firestore, 'users', user.uid);
      getDoc(profileRef).then(docSnap => {
        if (!docSnap.exists()) {
          // Create a new profile if it doesn't exist
          const newProfile: UserProfile = {
            uid: user.uid,
            email: user.email!,
            displayName: user.displayName,
            photoURL: user.photoURL,
            role: user.email === 'admin@daylight.app' ? 'admin' : 'user', // Default role
            status: 'active',
          };
          setDoc(profileRef, newProfile).then(() => {
              setProfile(newProfile);
          });
        } else {
            setProfile(docSnap.data() as UserProfile)
        }
      });
    }
  }, [user, profile, firestore, setProfile]);
  

  if (isLoading || !profile) {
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
