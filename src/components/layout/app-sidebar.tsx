'use client';

import { 
  Sidebar, 
  SidebarHeader, 
  SidebarMenu, 
  SidebarMenuItem, 
  SidebarMenuButton, 
  SidebarGroup, 
  SidebarGroupLabel,
  SidebarMenuSkeleton
} from '@/components/ui/sidebar';
import Link from 'next/link';
import { FolderKanban, Sun } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useProjects } from '@/context/projects-context';

export default function AppSidebar() {
  const pathname = usePathname();
  const { projects, isLoading } = useProjects();

  return (
    <Sidebar>
      <SidebarHeader>
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="bg-primary p-2 rounded-lg">
                <Sun className="text-primary-foreground" />
            </div>
            <span className="font-headline text-2xl font-bold">Daylight</span>
          </Link>
        </div>
      </SidebarHeader>
      <SidebarGroup>
        <SidebarGroupLabel>Projects</SidebarGroupLabel>
        <SidebarMenu>
          {isLoading ? (
            <>
              <SidebarMenuSkeleton showIcon />
              <SidebarMenuSkeleton showIcon />
              <SidebarMenuSkeleton showIcon />
            </>
          ) : (
            projects.map(project => (
              <SidebarMenuItem key={project.id}>
                <SidebarMenuButton 
                  asChild
                  isActive={pathname === `/projects/${project.id}`}
                  tooltip={project.name}
                >
                  <Link href={`/projects/${project.id}`}>
                    <FolderKanban />
                    <span>{project.name}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))
          )}
        </SidebarMenu>
      </SidebarGroup>
    </Sidebar>
  );
}
