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
import { SafeLink } from './safe-link';
import { FolderKanban, LayoutDashboard, Building, Settings, FileText, Users, Wrench, Calendar, CalendarPlus, MapPin, LifeBuoy, Clock, ShieldQuestion, ShoppingBasket, CalendarDays, ClipboardList, Package, Video, ClipboardCheck, Calculator } from 'lucide-react';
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
          <SafeLink href="/" className="flex items-center gap-3">
             <div className="bg-primary p-1.5 rounded-lg flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
            </div>
            <span className="font-headline text-2xl font-bold">Crest</span>
          </SafeLink>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
            <SidebarGroupLabel>Menu</SidebarGroupLabel>
            <SidebarMenu>
                {/* 1. Dashboard - All users */}
                <SidebarMenuItem>
                    <SidebarMenuButton 
                        asChild
                        isActive={pathname.includes('/dashboard')}
                        tooltip="Dashboard"
                    >
                        <SafeLink href="/dashboard">
                            <LayoutDashboard />
                            <span>Dashboard</span>
                        </SafeLink>
                    </SidebarMenuButton>
                </SidebarMenuItem>

                {/* 2. Clients - Admin, Manager */}
                {(isAdmin || isManager) && (
                  <SidebarMenuItem>
                      <SidebarMenuButton
                          asChild
                          isActive={pathname.startsWith('/clients')}
                          tooltip="Clients"
                      >
                          <SafeLink href="/clients">
                              <Building />
                              <span>Clients</span>
                          </SafeLink>
                      </SidebarMenuButton>
                  </SidebarMenuItem>
                )}

                {/* 3. Schedule - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
                  <SidebarMenuItem>
                      <SidebarMenuButton
                          asChild
                          isActive={pathname.startsWith('/schedule')}
                          tooltip="Schedule"
                      >
                          <SafeLink href="/schedule">
                              <Calendar />
                              <span>Schedule</span>
                          </SafeLink>
                      </SidebarMenuButton>
                  </SidebarMenuItem>
                )}

                {/* 4. Projects - Admin, Manager, Staff, Client */}
                {(isAdmin || isManager || isStaff || isClient) && (
                    <SidebarMenuItem>
                        <SidebarMenuButton 
                            asChild
                            isActive={pathname.startsWith('/projects')}
                            tooltip="Projects"
                        >
                            <SafeLink href="/projects">
                                <FolderKanban />
                                <span>Projects</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 5. AMC - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/amc')}
                            tooltip="AMC"
                        >
                            <SafeLink href="/amc">
                                <Wrench />
                                <span>AMC</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 6. Troubleshooting - All except Client */}
                {!isClient && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/troubleshooting')}
                            tooltip="Troubleshooting"
                        >
                            <SafeLink href="/troubleshooting">
                                <ShieldQuestion />
                                <span>Troubleshooting</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 7. Appointment - All except Client and Staff */}
                {!isClient && !isStaff && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/appointment')}
                            tooltip="Appointment"
                        >
                            <SafeLink href="/appointment">
                                <CalendarPlus />
                                <span>Appointment</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 8. Meeting - All except Client */}
                {!isClient && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/meeting')}
                            tooltip="Meeting"
                        >
                            <SafeLink href="/meeting">
                                <Video />
                                <span>Meeting</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}
                
                {/* 9. General Tasks - All except Client */}
                {!isClient && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/general-tasks')}
                            tooltip="General Tasks"
                        >
                            <SafeLink href="/general-tasks">
                                <ClipboardList />
                                <span>General Tasks</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 10. Tickets - Client, Admin, Manager, Staff */}
                {(isClient || isAdmin || isManager || isStaff) && (
                  <SidebarMenuItem>
                      <SidebarMenuButton 
                          asChild
                          isActive={pathname.startsWith('/tickets')}
                          tooltip="Support Tickets"
                      >
                          <SafeLink href="/tickets">
                              <LifeBuoy />
                              <span>Tickets</span>
                          </SafeLink>
                      </SidebarMenuButton>
                  </SidebarMenuItem>
                )}

                {/* 11. Site Visit - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/site-visit')}
                            tooltip="Site Visit"
                        >
                            <SafeLink href="/site-visit">
                                <MapPin />
                                <span>Site Visit</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 12. Inspection - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname.startsWith('/inspection')}
                      tooltip="Inspection"
                    >
                      <SafeLink href="/inspection">
                        <ClipboardCheck />
                        <span>Inspection</span>
                      </SafeLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}

                {/* 13. Users - Admin */}
                {isAdmin && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/users')}
                            tooltip="Users"
                        >
                            <SafeLink href="/users">
                                <Users />
                                <span>Users</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 14. Tools & Assets - All except Client */}
                {!isClient && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/tools-and-assets')}
                            tooltip="Tools & Assets"
                        >
                            <SafeLink href="/tools-and-assets">
                                <Package />
                                <span>Tools & Assets</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 15. Site Details - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname.startsWith("/site-details")}
                      tooltip="Site Details"
                    >
                      <SafeLink href="/site-details">
                        <ClipboardList />
                        <span>Site Details</span>
                      </SafeLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}

                {/* CCTV Calculator - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/cctv-calculator')}
                            tooltip="CCTV Calculator"
                        >
                            <SafeLink href="/cctv-calculator">
                                <Calculator />
                                <span>CCTV Calculator</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 16. Purchase Request - Admin, Manager, Staff */}
                {(isAdmin || isManager || isStaff) && (
                     <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/purchase-request')}
                            tooltip="Purchase Request"
                        >
                            <SafeLink href="/purchase-request">
                                <ShoppingBasket />
                                <span>Purchase Request</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 17. Attendance & Leave Management */}
                {!isClient && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/attendance')}
                            tooltip="Attendance"
                        >
                            <SafeLink href="/attendance">
                                <Clock />
                                <span>Attendance</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}

                {/* 18. Reports - Admin */}
                {isAdmin && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/reports')}
                            tooltip="Reports"
                        >
                            <SafeLink href="/reports">
                                <FileText />
                                <span>Reports</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}
                
                {/* 19. Settings - Admin, Manager */}
                {(isAdmin || isManager) && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/settings')}
                            tooltip="Settings"
                        >
                            <SafeLink href="/settings">
                                <Settings />
                                <span>Settings</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}
            </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
