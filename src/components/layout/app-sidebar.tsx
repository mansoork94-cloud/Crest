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
  SidebarFooter,
  useSidebar,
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
  ChevronRight,
  Zap
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

export default function AppSidebar() {
  const pathname = usePathname();
  const { profile } = useAuth();
  const { state } = useSidebar();
  
  const isAdmin = profile?.role === 'admin';
  const isManager = profile?.role === 'manager';
  const isStaff = profile?.role === 'staff';
  const isClient = profile?.role === 'client';

  const isCollapsed = state === "collapsed";

  return (
    <Sidebar collapsible="icon" className="print:hidden border-r shadow-sm transition-all duration-300">
      <SidebarHeader className="border-b py-4">
        <div className="flex items-center justify-center">
          <SafeLink href="/" className="flex items-center gap-3">
             <div className="bg-primary p-2 rounded-xl flex items-center justify-center shadow-lg shadow-primary/20 transition-transform hover:scale-105 active:scale-95">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
            </div>
            {!isCollapsed && <span className="font-headline text-2xl font-black tracking-tighter text-primary">Crest</span>}
          </SafeLink>
        </div>
      </SidebarHeader>
      
      <SidebarContent className="py-4">
        {/* --- CORE SYSTEM --- */}
        <SidebarGroup>
            {!isCollapsed && <SidebarGroupLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 mb-2 px-4">Core</SidebarGroupLabel>}
            <SidebarMenu>
                <SidebarMenuItem>
                    <SidebarMenuButton 
                        asChild
                        isActive={pathname.includes('/dashboard')}
                        tooltip="Dashboard"
                        className="transition-all duration-200"
                    >
                        <SafeLink href="/dashboard">
                            <LayoutDashboard className="h-4 w-4" />
                            <span>Dashboard</span>
                        </SafeLink>
                    </SidebarMenuButton>
                </SidebarMenuItem>
            </SidebarMenu>
        </SidebarGroup>

        {/* --- 1. HR CATEGORY --- */}
        {!isClient && (
            <Collapsible defaultOpen={!isCollapsed} className="group/hr">
                <SidebarGroup>
                    <CollapsibleTrigger asChild>
                        <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200 py-2 rounded-md mb-1 px-4 group-data-[state=collapsed]:px-2">
                            <div className="flex items-center gap-2">
                                <Users className="h-4 w-4 text-primary/70" />
                                {!isCollapsed && <span className="text-[10px] font-black uppercase tracking-widest">HR</span>}
                            </div>
                            {!isCollapsed && <ChevronRight className="h-3 w-3 transition-transform duration-200 group-data-[state=open]/hr:rotate-90 opacity-50" />}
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
                                        <Clock className="h-4 w-4" />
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
                                            <Users className="h-4 w-4" />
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

        {/* --- 2. PROJECTS CATEGORY --- */}
        <Collapsible defaultOpen={!isCollapsed} className="group/project">
            <SidebarGroup>
                <CollapsibleTrigger asChild>
                    <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200 py-2 rounded-md mb-1 px-4 group-data-[state=collapsed]:px-2">
                        <div className="flex items-center gap-2">
                            <FolderKanban className="h-4 w-4 text-primary/70" />
                            {!isCollapsed && <span className="text-[10px] font-black uppercase tracking-widest">PROJECTS</span>}
                        </div>
                        {!isCollapsed && <ChevronRight className="h-3 w-3 transition-transform duration-200 group-data-[state=open]/project:rotate-90 opacity-50" />}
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
                                    <Building className="h-4 w-4" />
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
                                    <Calendar className="h-4 w-4" />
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
                                        <FolderKanban className="h-4 w-4" />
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
                                        <Wrench className="h-4 w-4" />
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
                                        <ShieldQuestion className="h-4 w-4" />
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
                                        <ClipboardList className="h-4 w-4" />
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
                                    <LifeBuoy className="h-4 w-4" />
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
                                        <MapPin className="h-4 w-4" />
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
                                <ClipboardCheck className="h-4 w-4" />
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
                                        <Package className="h-4 w-4" />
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
                                <ClipboardList className="h-4 w-4" />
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
                                        <Calculator className="h-4 w-4" />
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
                                        <ShoppingBasket className="h-4 w-4" />
                                        <span>Purchase Request</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        )}
                    </SidebarMenu>
                </CollapsibleContent>
            </SidebarGroup>
        </Collapsible>

        {/* --- 3. SALES CATEGORY --- */}
        {!isClient && (
            <Collapsible defaultOpen={!isCollapsed} className="group/sales">
                <SidebarGroup>
                    <CollapsibleTrigger asChild>
                        <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200 py-2 rounded-md mb-1 px-4 group-data-[state=collapsed]:px-2">
                            <div className="flex items-center gap-2">
                                <Video className="h-4 w-4 text-primary/70" />
                                {!isCollapsed && <span className="text-[10px] font-black uppercase tracking-widest">SALES</span>}
                            </div>
                            {!isCollapsed && <ChevronRight className="h-3 w-3 transition-transform duration-200 group-data-[state=open]/sales:rotate-90 opacity-50" />}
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
                                            <CalendarPlus className="h-4 w-4" />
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
                                        <Video className="h-4 w-4" />
                                        <span>Meeting</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </CollapsibleContent>
                </SidebarGroup>
            </Collapsible>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t py-4">
          <SidebarMenu>
                {isAdmin && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/reports')}
                            tooltip="Reports"
                        >
                            <SafeLink href="/reports">
                                <FileText className="h-4 w-4" />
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
                                <Settings className="h-4 w-4" />
                                <span>Settings</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}
          </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
