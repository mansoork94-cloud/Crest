'use client';

import { useAuth } from '@/firebase/auth/auth-provider';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import AppSidebar from '@/components/layout/app-sidebar';
import { ProjectsProvider } from '@/context/projects-context';
import { SidebarProvider } from '@/components/ui/sidebar';
import AppHeader from '@/components/layout/app-header';
import { UnsavedChangesProvider } from '@/context/unsaved-changes-context';
import { useNotificationListener } from '@/hooks/use-notification-listener';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  // Active real-time notification monitoring
  useNotificationListener();

  useEffect(() => {
    // If loading is finished and there's no user, redirect to login
    if (!isLoading && !user) {
      router.push('/login');
    }
  }, [user, isLoading, router]);

  if (isLoading) {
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

  if (user) {
    return (
      <ProjectsProvider>
        <UnsavedChangesProvider>
          {/* Default back to open for better sub-category visibility, collapsible=icon is still enabled */}
          <SidebarProvider defaultOpen={true}>
            <AppSidebar />
            <div className="flex flex-1 flex-col overflow-hidden">
              <AppHeader />
              <main className="flex-1 overflow-y-auto print:overflow-visible p-3 sm:p-4 print:p-0 bg-muted/5">
                {children}
              </main>
            </div>
          </SidebarProvider>
        </UnsavedChangesProvider>
      </ProjectsProvider>
    );
  }

  return (
    <div className="flex h-screen w-screen items-center justify-center">
      <p>Loading...</p>
    </div>
  );
}
