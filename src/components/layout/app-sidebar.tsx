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
import { SafeLink } from './safe-link';
import { 
  FolderKanban, 
  LayoutDashboard, 
  Building, 
  Settings, 
  FileText, 
  Users, 
  Wrench, 
  Calendar, 
  CalendarPlus, 
  MapPin, 
  LifeBuoy, 
  Clock, 
  ShieldQuestion, 
  ShoppingBasket, 
  ClipboardList, 
  Package, 
  Video, 
  ClipboardCheck, 
  Calculator,
  ChevronRight
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

export default function AppSidebar() {
  const pathname = usePathname();
  const { profile } = useAuth();
  
  const isAdmin = profile?.role === 'admin';
  const isManager = profile?.role === 'manager';
  const isStaff = profile?.role === 'staff';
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
        {/* --- GENERAL MENU GROUP --- */}
        <SidebarGroup>
            <SidebarGroupLabel>Menu</SidebarGroupLabel>
            <SidebarMenu>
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

        {/* --- HR GROUP (COLLAPSIBLE) --- */}
        {!isClient && (
            <Collapsible defaultOpen className="group/hr">
                <SidebarGroup>
                    <CollapsibleTrigger asChild>
                        <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors py-2">
                            <span>HR</span>
                            <ChevronRight className="h-4 w-4 transition-transform duration-200 group-data-[state=open]/hr:rotate-90" />
                        </SidebarGroupLabel>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                        <SidebarMenu>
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
                        </SidebarMenu>
                    </CollapsibleContent>
                </SidebarGroup>
            </Collapsible>
        )}

        {/* --- SALES GROUP (COLLAPSIBLE) --- */}
        {!isClient && (
            <Collapsible defaultOpen className="group/sales">
                <SidebarGroup>
                    <CollapsibleTrigger asChild>
                        <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors py-2">
                            <span>Sales</span>
                            <ChevronRight className="h-4 w-4 transition-transform duration-200 group-data-[state=open]/sales:rotate-90" />
                        </SidebarGroupLabel>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                        <SidebarMenu>
                            {!isStaff && (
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
                        </SidebarMenu>
                    </CollapsibleContent>
                </SidebarGroup>
            </Collapsible>
        )}

        {/* --- PROJECT SPECIFIC GROUP (COLLAPSIBLE) --- */}
        <Collapsible defaultOpen className="group/project">
            <SidebarGroup>
                <CollapsibleTrigger asChild>
                    <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors py-2">
                        <span>Project</span>
                        <ChevronRight className="h-4 w-4 transition-transform duration-200 group-data-[state=open]/project:rotate-90" />
                    </SidebarGroupLabel>
                </CollapsibleTrigger>
                <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                    <SidebarMenu>
                        {/* 1. Clients */}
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

                        {/* 2. Schedule */}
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

                        {/* 3. Projects */}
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

                        {/* 4. AMC */}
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

                        {/* 5. Troubleshooting */}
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

                        {/* 6. General Task */}
                        {!isClient && (
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith('/general-tasks')}
                                    tooltip="General Tasks"
                                >
                                    <SafeLink href="/general-tasks">
                                        <ClipboardList />
                                        <span>General Task</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        )}

                        {/* 7. Tickets */}
                        {(isClient || isAdmin || isManager || isStaff) && (
                        <SidebarMenuItem>
                            <SidebarMenuButton 
                                asChild
                                isActive={pathname.startsWith('/tickets')}
                                tooltip="Tickets"
                            >
                                <SafeLink href="/tickets">
                                    <LifeBuoy />
                                    <span>Tickets</span>
                                </SafeLink>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                        )}

                        {/* 8. Site Visit */}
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

                        {/* 9. Inspection */}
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

                        {/* 10. Tools and Assets */}
                        {!isClient && (
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith('/tools-and-assets')}
                                    tooltip="Tools and Assets"
                                >
                                    <SafeLink href="/tools-and-assets">
                                        <Package />
                                        <span>Tools and Assets</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        )}

                        {/* 11. Site Details */}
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

                        {/* 12. CCTV Calculator */}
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

                        {/* 13. Purchase Request */}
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
                    </SidebarMenu>
                </CollapsibleContent>
            </SidebarGroup>
        </Collapsible>
      </SidebarContent>
    </Sidebar>
  );
}
