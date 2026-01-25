'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, setDocumentNonBlocking, useDoc, useMemoFirebase, useAuth, initiateSignOut } from '@/firebase';
import { doc } from 'firebase/firestore';
import AppSidebar from '@/components/layout/app-sidebar';
import { ProjectsProvider } from '@/context/projects-context';
import { SidebarProvider } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import type { UserProfile } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import AppHeader from '@/components/layout/app-header';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const auth = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserProfileLoading } = useDoc<UserProfile>(userProfileRef);

  useEffect(() => {
    if (userProfile && userProfile.status === 'disabled' && auth) {
      initiateSignOut(auth);
      toast({
        variant: 'destructive',
        title: 'Account Disabled',
        description: 'Your account has been disabled. Please contact an administrator.',
      });
      router.push('/auth');
    }
  }, [userProfile, auth, router, toast]);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/auth');
    }
    if (firestore && user && !isUserProfileLoading) {
      const userRef = doc(firestore, 'users', user.uid);
      
      const adminEmail = 'admin@daylight.app';

      const profileData: Partial<UserProfile> = {
        id: user.uid,
        email: user.email || `anon-${user.uid.slice(0, 5)}@daylight.app`,
        status: 'active',
      };

      // Only set role if the profile doesn't exist yet
      if(!userProfile){
        profileData.role = user.email === adminEmail ? 'admin' : 'user';
      }

      if (user.displayName) {
        const nameParts = user.displayName.split(' ');
        profileData.firstName = nameParts[0];
        if (nameParts.length > 1) {
          profileData.lastName = nameParts.slice(1).join(' ');
        }
      } else if (user.isAnonymous && !userProfile) {
        profileData.firstName = 'Anonymous';
        profileData.lastName = 'User';
      }

      setDocumentNonBlocking(userRef, profileData, { merge: true });
    }
  }, [user, isUserLoading, userProfile, isUserProfileLoading, router, firestore]);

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
