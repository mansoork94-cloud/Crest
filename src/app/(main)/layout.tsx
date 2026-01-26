'use client';

import AppSidebar from '@/components/layout/app-sidebar';
import { ProjectsProvider } from '@/context/projects-context';
import { SidebarProvider } from '@/components/ui/sidebar';
import AppHeader from '@/components/layout/app-header';

export default function MainLayout({ children }: { children: React.ReactNode }) {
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
