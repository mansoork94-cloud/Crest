
'use client';

import * as React from 'react';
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
  UserCheck,
  Search,
  PhoneForwarded,
  Car,
  Building2,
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
  const isSales = profile?.role === 'sales';
  const isClient = profile?.role === 'client';
  const isOfficeStaff = profile?.role === 'office-staff';

  const isCollapsed = state === "collapsed";

  const canSeeReports = isAdmin || isManager || isSales || isOfficeStaff;
  const isSystemManager = isAdmin || isManager || isOfficeStaff;
  const canManageHR = isAdmin || isManager;

  return (
    <Sidebar collapsible="icon" className="print:hidden border-r border-sidebar-border shadow-2xl transition-all duration-300 ease-in-out">
      <SidebarHeader className="border-b border-sidebar-border py-6 bg-sidebar-background/50">
        <div className="flex items-center justify-center">
          <SafeLink href="/" className="flex items-center gap-3">
             <div className="bg-primary p-2 rounded-xl flex items-center justify-center shadow-lg shadow-primary/40 transition-transform hover:rotate-6 active:scale-90">
                <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
            </div>
            <span className={cn(
              "font-headline text-2xl font-black tracking-tighter text-white transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
              isCollapsed ? "max-w-0 opacity-0 ml-0" : "max-w-[200px] opacity-100 ml-0"
            )}>
              Crest
            </span>
          </SafeLink>
        </div>
      </SidebarHeader>
      
      <SidebarContent className="py-6 px-2">
        <SidebarGroup>
            <SidebarMenu>
                <SidebarMenuItem>
                    <SidebarMenuButton 
                        asChild
                        isActive={pathname.includes('/dashboard')}
                        tooltip="Dashboard"
                        className="h-10 hover:bg-sidebar-accent transition-all duration-300"
                    >
                        <SafeLink href="/dashboard">
                            <LayoutDashboard className="h-5 w-5" />
                            <span className={cn(
                              "font-semibold transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                              isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                            )}>
                              Dashboard
                            </span>
                        </SafeLink>
                    </SidebarMenuButton>
                </SidebarMenuItem>
            </SidebarMenu>
        </SidebarGroup>

        {(isSystemManager || isStaff) && (
            <Collapsible defaultOpen={false} className="group/project">
                <SidebarGroup>
                    <CollapsibleTrigger asChild>
                        <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:text-white transition-colors duration-200 py-2 rounded-md mb-2 px-3 text-sidebar-foreground">
                            <div className="flex items-center gap-3">
                                <FolderKanban className="h-4 w-4 text-primary" />
                                <span className={cn(
                                  "font-headline text-[10px] font-black uppercase tracking-widest transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                  isCollapsed ? "max-w-0 opacity-0" : "max-w-[100px] opacity-70"
                                )}>
                                  Project
                                </span>
                            </div>
                            {!isCollapsed && <ChevronRight className="h-3 w-3 transition-transform duration-300 group-data-[state=open]/project:rotate-90 opacity-40" />}
                        </SidebarGroupLabel>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="transition-all duration-300 ease-in-out animate-collapsible-down data-[state=closed]:animate-collapsible-up overflow-hidden">
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/clients')} tooltip="Clients">
                                    <SafeLink href="/clients">
                                        <Building className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Clients</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/schedule')} tooltip="Schedule">
                                    <SafeLink href="/schedule">
                                        <Calendar className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Schedule</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/projects')} tooltip="Projects">
                                    <SafeLink href="/projects">
                                        <FolderKanban className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Projects</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/amc')} tooltip="AMC">
                                    <SafeLink href="/amc">
                                        <Wrench className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>AMC</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/troubleshooting')} tooltip="Troubleshooting">
                                    <SafeLink href="/troubleshooting">
                                        <ShieldQuestion className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Troubleshooting</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/general-tasks')} tooltip="General Task">
                                    <SafeLink href="/general-tasks">
                                        <ClipboardList className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>General Task</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/tickets')} tooltip="Tickets">
                                    <SafeLink href="/tickets">
                                        <LifeBuoy className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Tickets</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/site-visit')} tooltip="Site Visit">
                                    <SafeLink href="/site-visit">
                                        <MapPin className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Site Visit</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/inspection')} tooltip="Inspection">
                                    <SafeLink href="/inspection">
                                        <ClipboardCheck className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Inspection</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/tools-and-assets')} tooltip="Tools and Assets">
                                    <SafeLink href="/tools-and-assets">
                                        <Package className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Tools and Assets</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith("/site-details")} tooltip="Site Details">
                                    <SafeLink href="/site-details">
                                        <ClipboardList className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Site Details</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/cctv-calculator')} tooltip="CCTV Calculator">
                                    <SafeLink href="/cctv-calculator">
                                        <Calculator className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>CCTV Calculator</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/purchase-request')} tooltip="Purchase Request">
                                    <SafeLink href="/purchase-request">
                                        <ShoppingBasket className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Purchase Request</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </CollapsibleContent>
                </SidebarGroup>
            </Collapsible>
        )}

        {(isSystemManager || isSales) && (
            <Collapsible defaultOpen={false} className="group/sales">
                <SidebarGroup>
                    <CollapsibleTrigger asChild>
                        <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:text-white transition-colors duration-200 py-2 rounded-md mb-2 px-3 text-sidebar-foreground">
                            <div className="flex items-center gap-3">
                                <Video className="h-4 w-4 text-primary" />
                                <span className={cn(
                                  "font-headline text-[10px] font-black uppercase tracking-widest transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                  isCollapsed ? "max-w-0 opacity-0" : "max-w-[100px] opacity-70"
                                )}>
                                  Sales
                                </span>
                            </div>
                            {!isCollapsed && <ChevronRight className="h-3 w-3 transition-transform duration-300 group-data-[state=open]/sales:rotate-90 opacity-40" />}
                        </SidebarGroupLabel>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="transition-all duration-300 ease-in-out animate-collapsible-down data-[state=closed]:animate-collapsible-up overflow-hidden">
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/leads')} tooltip="Leads">
                                    <SafeLink href="/leads">
                                        <UserCheck className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Leads</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/enquiry')} tooltip="Enquiry">
                                    <SafeLink href="/enquiry">
                                        <Search className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Enquiry</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/follow-up')} tooltip="Follow up">
                                    <SafeLink href="/follow-up">
                                        <PhoneForwarded className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Follow up</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith('/appointment')}
                                    tooltip="Appointment"
                                >
                                    <SafeLink href="/appointment">
                                        <CalendarPlus className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Appointment</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>

                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith('/meeting')}
                                    tooltip="Meeting"
                                >
                                    <SafeLink href="/meeting">
                                        <Video className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Meeting</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </CollapsibleContent>
                </SidebarGroup>
            </Collapsible>
        )}

        {isSystemManager && (
            <Collapsible defaultOpen={false} className="group/fleet">
                <SidebarGroup>
                    <CollapsibleTrigger asChild>
                        <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:text-white transition-colors duration-200 py-2 rounded-md mb-2 px-3 text-sidebar-foreground">
                            <div className="flex items-center gap-3">
                                <Car className="h-4 w-4 text-primary" />
                                <span className={cn(
                                  "font-headline text-[10px] font-black uppercase tracking-widest transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                  isCollapsed ? "max-w-0 opacity-0" : "max-w-[100px] opacity-70"
                                )}>
                                  Fleet
                                </span>
                            </div>
                            {!isCollapsed && <ChevronRight className="h-3 w-3 transition-transform duration-300 group-data-[state=open]/fleet:rotate-90 opacity-40" />}
                        </SidebarGroupLabel>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="transition-all duration-300 ease-in-out animate-collapsible-down data-[state=closed]:animate-collapsible-up overflow-hidden">
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <SidebarMenuButton asChild isActive={pathname.startsWith('/vehicles')} tooltip="Vehicles">
                                    <SafeLink href="/vehicles">
                                        <Car className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>Vehicles</span>
                                    </SafeLink>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </CollapsibleContent>
                </SidebarGroup>
            </Collapsible>
        )}

        {!isClient && (
            <Collapsible defaultOpen={false} className="group/hr">
                <SidebarGroup>
                    <CollapsibleTrigger asChild>
                        <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:text-white transition-colors duration-200 py-2 rounded-md mb-2 px-3 text-sidebar-foreground">
                            <div className="flex items-center gap-3">
                                <Users className="h-4 w-4 text-primary" />
                                <span className={cn(
                                  "font-headline text-[10px] font-black uppercase tracking-widest transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                  isCollapsed ? "max-w-0 opacity-0" : "max-w-[100px] opacity-70"
                                )}>
                                  HR
                                </span>
                            </div>
                            {!isCollapsed && <ChevronRight className="h-3 w-3 transition-transform duration-300 group-data-[state=open]/hr:rotate-90 opacity-40" />}
                        </SidebarGroupLabel>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="transition-all duration-300 ease-in-out animate-collapsible-down data-[state=closed]:animate-collapsible-up overflow-hidden">
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith('/attendance')}
                                    tooltip={canManageHR ? "Attendance Management" : "Attendance"}
                                >
                                    <SafeLink href="/attendance">
                                        <Clock className="h-4 w-4" />
                                        <span className={cn(
                                          "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                          isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                        )}>{canManageHR ? "Attendance Management" : "Attendance"}</span>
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
                                            <span className={cn(
                                              "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                              isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                            )}>Users</span>
                                        </SafeLink>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            )}
                        </SidebarMenu>
                    </CollapsibleContent>
                </SidebarGroup>
            </Collapsible>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border py-6 px-2">
          <SidebarMenu>
                {canSeeReports && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            isActive={pathname.startsWith('/reports')}
                            tooltip="Reports"
                        >
                            <SafeLink href="/reports">
                                <FileText className="h-4 w-4" />
                                <span className={cn(
                                  "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                  isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                )}>Reports</span>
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
                                <span className={cn(
                                  "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                  isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                                )}>Settings</span>
                            </SafeLink>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}
          </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
