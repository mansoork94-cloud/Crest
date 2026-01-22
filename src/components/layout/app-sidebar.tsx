'use client';

import { 
  Sidebar, 
  SidebarHeader, 
  SidebarMenu, 
  SidebarMenuItem, 
  SidebarMenuButton, 
  SidebarGroup, 
  SidebarGroupLabel,
  SidebarMenuSkeleton,
  SidebarContent,
  SidebarFooter
} from '@/components/ui/sidebar';
import Link from 'next/link';
import { Briefcase, FolderKanban, LogOut, Sun, Users, LayoutDashboard } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import { useAuth, initiateSignOut } from '@/firebase';

export default function AppSidebar() {
  const pathname = usePathname();
  const { projects, isLoading } = useProjects();
  const auth = useAuth();

  const handleLogout = () => {
    if (auth) {
      initiateSignOut(auth);
    }
  };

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
      <SidebarContent>
        <SidebarGroup>
            <SidebarGroupLabel>Menu</SidebarGroupLabel>
            <SidebarMenu>
                <SidebarMenuItem>
                    <SidebarMenuButton 
                        asChild
                        isActive={pathname === '/projects'}
                        tooltip="Dashboard"
                    >
                        <Link href="/projects">
                            <LayoutDashboard />
                            <span>Dashboard</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton
                        asChild
                        isActive={pathname === '/employees'}
                        tooltip="Employees"
                    >
                        <Link href="/employees">
                            <Briefcase />
                            <span>Employees</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton
                        asChild
                        isActive={pathname === '/users'}
                        tooltip="Users"
                    >
                        <Link href="/users">
                            <Users />
                            <span>Users</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
            </SidebarMenu>
        </SidebarGroup>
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
                    isActive={pathname.startsWith(`/projects/${project.id}`)}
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
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={handleLogout} tooltip="Log Out">
              <LogOut />
              <span>Log Out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
