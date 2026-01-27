'use client';

import {
  Sidebar,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarContent,
} from '@/components/ui/sidebar';
import Link from 'next/link';
import { FolderKanban, LayoutDashboard, Sun, Building, Settings, FileText, Users, Wrench, Calendar, MapPin, CalendarCheck } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';

export default function AppSidebar() {
  const pathname = usePathname();
  const { profile } = useAuth();
  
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
                        isActive={pathname.includes('/dashboard')}
                        tooltip="Dashboard"
                    >
                        <Link href="/dashboard">
                            <LayoutDashboard />
                            <span>Dashboard</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton
                        asChild
                        isActive={pathname.startsWith('/clients')}
                        tooltip="Clients"
                    >
                        <Link href="/clients">
                            <Building />
                            <span>Clients</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton 
                        asChild
                        isActive={pathname.startsWith('/projects')}
                        tooltip="Projects"
                    >
                        <Link href="/projects">
                            <FolderKanban />
                            <span>Projects</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton
                        asChild
                        isActive={pathname.startsWith('/amc')}
                        tooltip="AMC"
                    >
                        <Link href="/amc">
                            <Wrench />
                            <span>AMC</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton
                        asChild
                        isActive={pathname.startsWith('/schedule')}
                        tooltip="Design Schedule"
                    >
                        <Link href="/schedule">
                            <Calendar />
                            <span>Design Schedule</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton
                        asChild
                        isActive={pathname.startsWith('/work-schedule')}
                        tooltip="Work Schedule"
                    >
                        <Link href="/work-schedule">
                            <CalendarCheck />
                            <span>Work Schedule</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton
                        asChild
                        isActive={pathname.startsWith('/site-visit')}
                        tooltip="Site Visit"
                    >
                        <Link href="/site-visit">
                            <MapPin />
                            <span>Site Visit</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton
                        asChild
                        isActive={pathname.startsWith('/reports')}
                        tooltip="Reports"
                    >
                        <Link href="/reports">
                            <FileText />
                            <span>Reports</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
                {profile?.role === 'admin' && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/users')}
                            tooltip="Users"
                        >
                            <Link href="/users">
                                <Users />
                                <span>Users</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}
                <SidebarMenuItem>
                    <SidebarMenuButton
                        asChild
                        isActive={pathname.startsWith('/settings')}
                        tooltip="Settings"
                    >
                        <Link href="/settings">
                            <Settings />
                            <span>Settings</span>
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
            </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
