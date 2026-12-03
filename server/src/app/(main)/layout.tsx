'use client';

import { useAuth } from '@/firebase/auth/auth-provider';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import AppSidebar from '@/components/layout/app-sidebar';
import { ProjectsProvider } from '@/context/projects-context';
import { SidebarProvider } from '@/components/ui/sidebar';
import AppHeader from '@/components/layout/app-header';
import { UnsavedChangesProvider } from '@/context/unsaved-changes-context';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push('/login');
    }
  }, [user, isLoading, router]);

  return (
    <ProjectsProvider>
      <UnsavedChangesProvider>
        <SidebarProvider defaultOpen={true} suppressHydrationWarning>
          <AppSidebar />
          <div className="flex flex-1 flex-col min-w-0 overflow-x-clip" suppressHydrationWarning>
            <AppHeader />
            <main className="flex-1 min-w-0 print:overflow-visible p-3 sm:p-4 print:p-0 bg-muted/5">
              {children}
            </main>
          </div>
        </SidebarProvider>
      </UnsavedChangesProvider>
    </ProjectsProvider>
  );
}
