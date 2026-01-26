'use client';

import { SidebarTrigger } from '../ui/sidebar';

export default function AppHeader() {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-end gap-4 border-b bg-background px-4 sm:px-6">
        <SidebarTrigger className="mr-auto md:hidden" />
    </header>
  );
}
