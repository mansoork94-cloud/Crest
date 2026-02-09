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
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
} from '@/components/ui/sidebar';
import Link from 'next/link';
import { FolderKanban, LayoutDashboard, Building, Settings, FileText, Users, Wrench, Calendar, CalendarPlus, MapPin, LifeBuoy, Clock, ShieldQuestion, ShoppingBasket, CalendarDays, ClipboardList, Package, Video } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';

export default function AppSidebar() {
  const pathname = usePathname();
  const { profile } = useAuth();
  
  const isAdmin = profile?.role === 'admin';
  const isManager = profile?.role === 'manager';
  const isStaff = profile?.role === 'staff';
  const isSales = profile?.role === 'sales';
  const isClient = profile?.role === 'client';

  return (
    <Sidebar className="print:hidden">
      <SidebarHeader>
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
             <div className="bg-primary p-1.5 rounded-lg flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
            </div>
            <span className="font-headline text-2xl font-bold">Crest</span>
          </Link>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
            <SidebarGroupLabel>Menu</SidebarGroupLabel>
            <SidebarMenu>
                {/* Dashboard - All users */}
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

                {/* Clients - Admin, Manager */}
                {(isAdmin || isManager) && (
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
                )}

                {/* Schedule - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
                  <SidebarMenuItem>
                      <SidebarMenuButton
                          asChild
                          isActive={pathname.startsWith('/schedule')}
                          tooltip="Schedule"
                      >
                          <Link href="/schedule">
                              <Calendar />
                              <span>Schedule</span>
                          </Link>
                      </SidebarMenuButton>
                  </SidebarMenuItem>
                )}

                {/* Projects - Admin, Manager, Staff, Client */}
                {(isAdmin || isManager || isStaff || isClient) && (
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
                )}

                {/* Tickets - Client, Admin, Manager, Staff */}
                {(isClient || isAdmin || isManager || isStaff) && (
                  <SidebarMenuItem>
                      <SidebarMenuButton 
                          asChild
                          isActive={pathname.startsWith('/tickets')}
                          tooltip="Support Tickets"
                      >
                          <Link href="/tickets">
                              <LifeBuoy />
                              <span>Tickets</span>
                          </Link>
                      </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
                
                {/* AMC - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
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
                )}

                {/* Troubleshooting - All except Client */}
                {!isClient && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/troubleshooting')}
                            tooltip="Troubleshooting"
                        >
                            <Link href="/troubleshooting">
                                <ShieldQuestion />
                                <span>Troubleshooting</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* Tools & Assets - All except Client */}
                {!isClient && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/tools-and-assets')}
                            tooltip="Tools & Assets"
                        >
                            <Link href="/tools-and-assets">
                                <Package />
                                <span>Tools & Assets</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* Appointment - All except Client and Staff */}
                {!isClient && !isStaff && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/appointment')}
                            tooltip="Appointment"
                        >
                            <Link href="/appointment">
                                <CalendarPlus />
                                <span>Appointment</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* Meeting - All except Client and Staff */}
                {!isClient && !isStaff && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/meeting')}
                            tooltip="Meeting"
                        >
                            <Link href="/meeting">
                                <Video />
                                <span>Meeting</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* Site Visit - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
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
                )}

                {/* Site Details - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname.startsWith("/site-details")}
                      tooltip="Site Details"
                    >
                      <Link href="/site-details">
                        <ClipboardList />
                        <span>Site Details</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}

                {/* Purchase Request - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
                     <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/purchase-request')}
                            tooltip="Purchase Request"
                        >
                            <Link href="/purchase-request">
                                <ShoppingBasket />
                                <span>Purchase Request</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* Reports - Admin */}
                {isAdmin && (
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
                )}

                {/* Users - Admin */}
                {isAdmin && (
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
                
                {/* Attendance & Leave Management */}
                {!isClient && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/attendance')}
                            tooltip="Attendance"
                        >
                            <Link href="/attendance">
                                <Clock />
                                <span>Attendance</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* Settings - Admin, Manager */}
                {(isAdmin || isManager) && (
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
                )}
            </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
