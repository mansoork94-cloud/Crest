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
  CalendarPlus,
  Megaphone,
  Banknote,
  HandCoins,
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';
import { usePermissionMatrix } from '@/hooks/use-permission-matrix';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

export default function AppSidebar() {
  const pathname = usePathname();
  const { user, profile } = useAuth();
  const { state } = useSidebar();
  const activeRole = String(profile?.role || user?.role || '').trim().toLowerCase();
  const formattedRoleLabel =
    activeRole === 'hr'
      ? 'HR'
      : activeRole === 'office-staff'
        ? 'Office Staff'
        : activeRole === 'project staff'
          ? 'Project Staff'
          : activeRole
            ? activeRole.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
            : '';
  const isAdmin = profile?.role === 'admin';
  const isHR = profile?.role === 'hr';
  const isManager = profile?.role === 'manager';
  const isSupervisor = profile?.role === 'supervisor';
  const isProjectStaff = profile?.role === 'project staff';
  const isStorekeeper = profile?.role === 'storekeeper';
  const isSales = profile?.role === 'sales';
  const isClient = profile?.role === 'client';
  const isOfficeStaff = profile?.role === 'office-staff';
  const showTopCheckIn = isSales || isSupervisor || isProjectStaff || isStorekeeper || isOfficeStaff;

  const isCollapsed = state === "collapsed";
  const { hasAccess } = usePermissionMatrix();
  const canSeeHrModule = hasAccess('hr_module');

  const canSeeReports = isAdmin || isHR || isManager || isSales || isOfficeStaff;
  const isSystemManager = isAdmin || isManager || isOfficeStaff;
  const canManageHR = isAdmin || isHR || canSeeHrModule;

  return (
    <Sidebar 
      collapsible="icon" 
      className="print:hidden border-r border-emerald-300/15 shadow-2xl [&_[data-sidebar=sidebar]]:bg-gradient-to-b [&_[data-sidebar=sidebar]]:from-[#132e1e] [&_[data-sidebar=sidebar]]:via-[#1d442d] [&_[data-sidebar=sidebar]]:to-[#153322] transition-all duration-300 ease-in-out select-none"
      suppressHydrationWarning
    >
      {/* Brand Header */}
      <SidebarHeader className="border-b border-white/10 py-5 px-4 bg-white/[0.03]" suppressHydrationWarning>
        <div className="flex items-center justify-center">
          <SafeLink href="/" className="flex items-center gap-3 group">
            <div className="relative bg-white/15 border border-white/20 backdrop-blur-md p-2.5 rounded-2xl flex items-center justify-center shadow-lg transition-all duration-300 group-hover:scale-105 group-hover:bg-white/20 group-active:scale-95">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="text-white drop-shadow"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
            </div>
            
            <div className={cn(
              "flex flex-col transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
              isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
            )}>
              <span className="font-headline text-xl font-black tracking-tight text-white flex items-center gap-1.5">
                CREST
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
              </span>
              <span className="text-[10px] font-semibold text-emerald-200/80 uppercase tracking-[0.16em] -mt-0.5">
                Infratech Solutions
              </span>
              {formattedRoleLabel && (
                <span className="mt-1 inline-flex w-fit items-center rounded-md bg-emerald-400/15 border border-emerald-300/30 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-100">
                  {formattedRoleLabel}
                </span>
              )}
            </div>
          </SafeLink>
        </div>
      </SidebarHeader>
      
      <SidebarContent className="py-4 px-3 space-y-3 scrollbar-none" suppressHydrationWarning>
        {/* Dashboard Link */}
        <SidebarGroup className="p-0">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton 
                asChild
                isActive={pathname.includes('/dashboard')}
                tooltip="Dashboard"
                className={cn(
                  "h-11 px-3.5 rounded-xl transition-all duration-200 group/item",
                  pathname.includes('/dashboard')
                    ? "bg-gradient-to-r from-primary/25 via-primary/15 to-transparent text-white font-bold border-l-2 border-primary shadow-sm shadow-primary/10"
                    : "text-sidebar-foreground/80 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                )}
              >
                <SafeLink href="/dashboard">
                  <div className={cn(
                    "p-1.5 rounded-lg transition-colors",
                    pathname.includes('/dashboard') ? "bg-primary/20 text-primary-foreground" : "text-primary group-hover/item:text-primary-foreground group-hover/item:bg-primary/15"
                  )}>
                    <LayoutDashboard className="h-4 w-4" />
                  </div>
                  <span className={cn(
                    "font-medium text-sm transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                    isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                  )}>
                    Dashboard
                  </span>
                </SafeLink>
              </SidebarMenuButton>
            </SidebarMenuItem>

            {/* Check In Link (right below Dashboard for Sales, Supervisor, Project Staff, Storekeeper & Office Staff) */}
            {showTopCheckIn && (
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={pathname.startsWith('/attendance')}
                  tooltip="Check In"
                  className={cn(
                    "h-11 px-3.5 rounded-xl transition-all duration-200 group/item",
                    pathname.startsWith('/attendance')
                      ? "bg-gradient-to-r from-emerald-500/25 via-emerald-500/15 to-transparent text-white font-bold border-l-2 border-emerald-400 shadow-sm shadow-emerald-500/10"
                      : "text-sidebar-foreground/80 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                  )}
                >
                  <SafeLink href="/attendance">
                    <div className={cn(
                      "p-1.5 rounded-lg transition-colors",
                      pathname.startsWith('/attendance') ? "bg-emerald-500/20 text-emerald-300" : "text-emerald-400 group-hover/item:text-emerald-200 group-hover/item:bg-emerald-500/15"
                    )}>
                      <Clock className="h-4 w-4" />
                    </div>
                    <span className={cn(
                      "font-medium text-sm transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                      isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                    )}>
                      Check In
                    </span>
                  </SafeLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )}

            {/* Announcements Link */}
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={pathname.startsWith('/announcements')}
                tooltip="Announcements"
                className={cn(
                  "h-11 px-3.5 rounded-xl transition-all duration-200 group/item",
                  pathname.startsWith('/announcements')
                    ? "bg-gradient-to-r from-amber-500/25 via-amber-500/15 to-transparent text-white font-bold border-l-2 border-amber-400 shadow-sm shadow-amber-500/10"
                    : "text-sidebar-foreground/80 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                )}
              >
                <SafeLink href="/announcements">
                  <div className={cn(
                    "p-1.5 rounded-lg transition-colors",
                    pathname.startsWith('/announcements') ? "bg-amber-500/20 text-amber-300" : "text-amber-400 group-hover/item:text-amber-200 group-hover/item:bg-amber-500/15"
                  )}>
                    <Megaphone className="h-4 w-4" />
                  </div>
                  <span className={cn(
                    "font-medium text-sm transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                    isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                  )}>
                    Announcements
                  </span>
                </SafeLink>
              </SidebarMenuButton>
            </SidebarMenuItem>

            {/* Staff Requests Link (right below Announcements — completely separate from Check In) */}
            {!isClient && (
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={pathname.startsWith('/staff-requests')}
                  tooltip="Staff Requests"
                  className={cn(
                    "h-11 px-3.5 rounded-xl transition-all duration-200 group/item",
                    pathname.startsWith('/staff-requests')
                      ? "bg-gradient-to-r from-sky-500/25 via-sky-500/15 to-transparent text-white font-bold border-l-2 border-sky-400 shadow-sm shadow-sky-500/10"
                      : "text-sidebar-foreground/80 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                  )}
                >
                  <SafeLink href="/staff-requests">
                    <div className={cn(
                      "p-1.5 rounded-lg transition-colors",
                      pathname.startsWith('/staff-requests') ? "bg-sky-500/20 text-sky-300" : "text-sky-400 group-hover/item:text-sky-200 group-hover/item:bg-sky-500/15"
                    )}>
                      <ClipboardList className="h-4 w-4" />
                    </div>
                    <span className={cn(
                      "font-medium text-sm transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                      isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                    )}>
                      Staff Requests
                    </span>
                  </SafeLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )}
          </SidebarMenu>
        </SidebarGroup>

        {/* PROJECT Group */}
        {(isSystemManager || isProjectStaff || isClient) && (
          <Collapsible defaultOpen={false} className="group/project">
            <SidebarGroup className="p-0">
              <CollapsibleTrigger asChild aria-controls="collapsible-content-project">
                <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:bg-white/5 transition-all duration-200 py-2.5 rounded-xl px-3 text-sidebar-foreground/80 hover:text-white border border-transparent hover:border-white/5">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-400 group-hover/project:bg-cyan-500/20 transition-colors">
                      <FolderKanban className="h-4 w-4" />
                    </div>
                    <span className={cn(
                      "font-headline text-[11px] font-extrabold uppercase tracking-widest text-sidebar-foreground/70 group-hover/project:text-white transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                      isCollapsed ? "max-w-0 opacity-0" : "max-w-[120px] opacity-100"
                    )}>
                      PROJECT
                    </span>
                  </div>
                  {!isCollapsed && (
                    <ChevronRight className="h-3.5 w-3.5 transition-transform duration-300 group-data-[state=open]/project:rotate-90 text-sidebar-foreground/50 group-hover/project:text-white" />
                  )}
                </SidebarGroupLabel>
              </CollapsibleTrigger>

              <CollapsibleContent id="collapsible-content-project">
                <div className="pl-3 ml-3 border-l border-white/10 my-1 space-y-0.5">
                  <SidebarMenu>
                    {!isClient && (
                      <SidebarMenuItem>
                        <SidebarMenuButton 
                          asChild 
                          isActive={pathname.startsWith('/clients')} 
                          tooltip="Clients"
                          className={cn(
                            "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                            pathname.startsWith('/clients')
                              ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                              : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                          )}
                        >
                          <SafeLink href="/clients">
                            <Building className="h-3.5 w-3.5" />
                            <span className={cn(
                              "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                              isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                            )}>Clients</span>
                          </SafeLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )}

                    {!isClient && (
                      <SidebarMenuItem>
                        <SidebarMenuButton 
                          asChild 
                          isActive={pathname.startsWith('/schedule')} 
                          tooltip="Schedule"
                          className={cn(
                            "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                            pathname.startsWith('/schedule')
                              ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                              : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                          )}
                        >
                          <SafeLink href="/schedule">
                            <Calendar className="h-3.5 w-3.5" />
                            <span className={cn(
                              "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                              isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                            )}>Schedule</span>
                          </SafeLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )}

                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        asChild 
                        isActive={pathname.startsWith('/projects')} 
                        tooltip="Projects"
                        className={cn(
                          "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                          pathname.startsWith('/projects')
                            ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                            : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                        )}
                      >
                        <SafeLink href="/projects">
                          <FolderKanban className="h-3.5 w-3.5" />
                          <span className={cn(
                            "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                            isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                          )}>Projects</span>
                        </SafeLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        asChild 
                        isActive={pathname.startsWith('/tickets')} 
                        tooltip="Tickets"
                        className={cn(
                          "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                          pathname.startsWith('/tickets')
                            ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                            : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                        )}
                      >
                        <SafeLink href="/tickets">
                          <LifeBuoy className="h-3.5 w-3.5" />
                          <span className={cn(
                            "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                            isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                          )}>Tickets</span>
                        </SafeLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    {!isClient && (
                      <>
                        <SidebarMenuItem>
                          <SidebarMenuButton 
                            asChild 
                            isActive={pathname.startsWith('/amc')} 
                            tooltip="AMC"
                            className={cn(
                              "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                              pathname.startsWith('/amc')
                                ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                                : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                            )}
                          >
                            <SafeLink href="/amc">
                              <Wrench className="h-3.5 w-3.5" />
                              <span className={cn(
                                "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                              )}>AMC</span>
                            </SafeLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>

                        <SidebarMenuItem>
                          <SidebarMenuButton 
                            asChild 
                            isActive={pathname.startsWith('/troubleshooting')} 
                            tooltip="Troubleshooting"
                            className={cn(
                              "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                              pathname.startsWith('/troubleshooting')
                                ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                                : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                            )}
                          >
                            <SafeLink href="/troubleshooting">
                              <ShieldQuestion className="h-3.5 w-3.5" />
                              <span className={cn(
                                "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                              )}>Troubleshooting</span>
                            </SafeLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>

                        <SidebarMenuItem>
                          <SidebarMenuButton 
                            asChild 
                            isActive={pathname.startsWith('/general-tasks')} 
                            tooltip="General Task"
                            className={cn(
                              "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                              pathname.startsWith('/general-tasks')
                                ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                                : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                            )}
                          >
                            <SafeLink href="/general-tasks">
                              <ClipboardList className="h-3.5 w-3.5" />
                              <span className={cn(
                                "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                              )}>General Task</span>
                            </SafeLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>

                        <SidebarMenuItem>
                          <SidebarMenuButton 
                            asChild 
                            isActive={pathname.startsWith('/site-visit')} 
                            tooltip="Site Visit"
                            className={cn(
                              "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                              pathname.startsWith('/site-visit')
                                ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                                : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                            )}
                          >
                            <SafeLink href="/site-visit">
                              <MapPin className="h-3.5 w-3.5" />
                              <span className={cn(
                                "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                              )}>Site Visit</span>
                            </SafeLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>

                        <SidebarMenuItem>
                          <SidebarMenuButton 
                            asChild 
                            isActive={pathname.startsWith('/inspection')} 
                            tooltip="Inspection"
                            className={cn(
                              "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                              pathname.startsWith('/inspection')
                                ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                                : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                            )}
                          >
                            <SafeLink href="/inspection">
                              <ClipboardCheck className="h-3.5 w-3.5" />
                              <span className={cn(
                                "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                              )}>Inspection</span>
                            </SafeLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>

                        <SidebarMenuItem>
                          <SidebarMenuButton 
                            asChild 
                            isActive={pathname.startsWith('/tools-and-assets')} 
                            tooltip="Tools and Assets"
                            className={cn(
                              "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                              pathname.startsWith('/tools-and-assets')
                                ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                                : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                            )}
                          >
                            <SafeLink href="/tools-and-assets">
                              <Package className="h-3.5 w-3.5" />
                              <span className={cn(
                                "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                              )}>Tools and Assets</span>
                            </SafeLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>

                        <SidebarMenuItem>
                          <SidebarMenuButton 
                            asChild 
                            isActive={pathname.startsWith('/site-details')} 
                            tooltip="Site Details"
                            className={cn(
                              "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                              pathname.startsWith('/site-details')
                                ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                                : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                            )}
                          >
                            <SafeLink href="/site-details">
                              <ClipboardList className="h-3.5 w-3.5" />
                              <span className={cn(
                                "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                              )}>Site Details</span>
                            </SafeLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>

                        <SidebarMenuItem>
                          <SidebarMenuButton 
                            asChild 
                            isActive={pathname.startsWith('/cctv-calculator')} 
                            tooltip="CCTV Calculator"
                            className={cn(
                              "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                              pathname.startsWith('/cctv-calculator')
                                ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                                : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                            )}
                          >
                            <SafeLink href="/cctv-calculator">
                              <Calculator className="h-3.5 w-3.5" />
                              <span className={cn(
                                "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                              )}>CCTV Calculator</span>
                            </SafeLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>

                        <SidebarMenuItem>
                          <SidebarMenuButton 
                            asChild 
                            isActive={pathname.startsWith('/purchase-request')} 
                            tooltip="Purchase Request"
                            className={cn(
                              "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                              pathname.startsWith('/purchase-request')
                                ? "bg-primary/20 text-white font-semibold border-l-2 border-cyan-400"
                                : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                            )}
                          >
                            <SafeLink href="/purchase-request">
                              <ShoppingBasket className="h-3.5 w-3.5" />
                              <span className={cn(
                                "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                                isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                              )}>Purchase Request</span>
                            </SafeLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      </>
                    )}
                  </SidebarMenu>
                </div>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>
        )}

        {/* SALES Group */}
        {(isSystemManager || isSales) && (
          <Collapsible defaultOpen={false} className="group/sales">
            <SidebarGroup className="p-0">
              <CollapsibleTrigger asChild aria-controls="collapsible-content-sales">
                <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:bg-white/5 transition-all duration-200 py-2.5 rounded-xl px-3 text-sidebar-foreground/80 hover:text-white border border-transparent hover:border-white/5">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 group-hover/sales:bg-indigo-500/20 transition-colors">
                      <Video className="h-4 w-4" />
                    </div>
                    <span className={cn(
                      "font-headline text-[11px] font-extrabold uppercase tracking-widest text-sidebar-foreground/70 group-hover/sales:text-white transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                      isCollapsed ? "max-w-0 opacity-0" : "max-w-[120px] opacity-100"
                    )}>
                      SALES
                    </span>
                  </div>
                  {!isCollapsed && (
                    <ChevronRight className="h-3.5 w-3.5 transition-transform duration-300 group-data-[state=open]/sales:rotate-90 text-sidebar-foreground/50 group-hover/sales:text-white" />
                  )}
                </SidebarGroupLabel>
              </CollapsibleTrigger>
              <CollapsibleContent id="collapsible-content-sales">
                <div className="pl-3 ml-3 border-l border-white/10 my-1 space-y-0.5">
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        asChild 
                        isActive={pathname.startsWith('/leads')} 
                        tooltip="Leads"
                        className={cn(
                          "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                          pathname.startsWith('/leads')
                            ? "bg-indigo-500/20 text-white font-semibold border-l-2 border-indigo-400"
                            : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                        )}
                      >
                        <SafeLink href="/leads">
                          <UserCheck className="h-3.5 w-3.5" />
                          <span className={cn(
                            "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                            isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                          )}>Leads</span>
                        </SafeLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        asChild 
                        isActive={pathname.startsWith('/enquiry')} 
                        tooltip="Enquiry"
                        className={cn(
                          "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                          pathname.startsWith('/enquiry')
                            ? "bg-indigo-500/20 text-white font-semibold border-l-2 border-indigo-400"
                            : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                        )}
                      >
                        <SafeLink href="/enquiry">
                          <Search className="h-3.5 w-3.5" />
                          <span className={cn(
                            "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                            isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                          )}>Enquiry</span>
                        </SafeLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    <SidebarMenuItem>
                      <SidebarMenuButton 
                        asChild 
                        isActive={pathname.startsWith('/follow-up')} 
                        tooltip="Follow up"
                        className={cn(
                          "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                          pathname.startsWith('/follow-up')
                            ? "bg-indigo-500/20 text-white font-semibold border-l-2 border-indigo-400"
                            : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                        )}
                      >
                        <SafeLink href="/follow-up">
                          <PhoneForwarded className="h-3.5 w-3.5" />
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
                        className={cn(
                          "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                          pathname.startsWith('/appointment')
                            ? "bg-indigo-500/20 text-white font-semibold border-l-2 border-indigo-400"
                            : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                        )}
                      >
                        <SafeLink href="/appointment">
                          <CalendarPlus className="h-3.5 w-3.5" />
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
                        className={cn(
                          "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                          pathname.startsWith('/meeting')
                            ? "bg-indigo-500/20 text-white font-semibold border-l-2 border-indigo-400"
                            : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                        )}
                      >
                        <SafeLink href="/meeting">
                          <Video className="h-3.5 w-3.5" />
                          <span className={cn(
                            "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                            isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                          )}>Meeting</span>
                        </SafeLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </div>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>
        )}

        {/* HR Group — controlled by Roles & Permission Matrix (Admin & HR by default) */}
        {canSeeHrModule && (
          <Collapsible defaultOpen={false} className="group/hr">
            <SidebarGroup className="p-0">
              <CollapsibleTrigger asChild aria-controls="collapsible-content-hr">
                <SidebarGroupLabel className="flex w-full items-center justify-between cursor-pointer hover:bg-white/5 transition-all duration-200 py-2.5 rounded-xl px-3 text-sidebar-foreground/80 hover:text-white border border-transparent hover:border-white/5">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 group-hover/hr:bg-amber-500/20 transition-colors">
                      <Users className="h-4 w-4" />
                    </div>
                    <span className={cn(
                      "font-headline text-[11px] font-extrabold uppercase tracking-widest text-sidebar-foreground/70 group-hover/hr:text-white transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                      isCollapsed ? "max-w-0 opacity-0" : "max-w-[120px] opacity-100"
                    )}>
                      HR
                    </span>
                  </div>
                  {!isCollapsed && (
                    <ChevronRight className="h-3.5 w-3.5 transition-transform duration-300 group-data-[state=open]/hr:rotate-90 text-sidebar-foreground/50 group-hover/hr:text-white" />
                  )}
                </SidebarGroupLabel>
              </CollapsibleTrigger>
              <CollapsibleContent id="collapsible-content-hr">
                <div className="pl-3 ml-3 border-l border-white/10 my-1 space-y-0.5">
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={pathname.startsWith('/attendance')}
                        tooltip={canManageHR ? "Attendance Management" : "Attendance"}
                        className={cn(
                          "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                          pathname.startsWith('/attendance')
                            ? "bg-amber-500/20 text-white font-semibold border-l-2 border-amber-400"
                            : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                        )}
                      >
                        <SafeLink href="/attendance">
                          <Clock className="h-3.5 w-3.5" />
                          <span className={cn(
                            "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                            isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                          )}>{canManageHR ? "Attendance Management" : "Attendance"}</span>
                        </SafeLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={pathname.startsWith('/advances')}
                        tooltip={canManageHR ? "Advances & Deductions" : "Salary Advances"}
                        className={cn(
                          "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                          pathname.startsWith('/advances')
                            ? "bg-amber-500/20 text-white font-semibold border-l-2 border-amber-400"
                            : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                        )}
                      >
                        <SafeLink href="/advances">
                          <HandCoins className="h-3.5 w-3.5" />
                          <span className={cn(
                            "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                            isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                          )}>{canManageHR ? "Advances & Deductions" : "Salary Advances"}</span>
                        </SafeLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={pathname.startsWith('/payroll')}
                        tooltip={canManageHR ? "Payroll Management" : "My Payslips"}
                        className={cn(
                          "h-9 px-3 rounded-lg text-xs font-medium transition-all duration-200",
                          pathname.startsWith('/payroll')
                            ? "bg-amber-500/20 text-white font-semibold border-l-2 border-amber-400"
                            : "text-sidebar-foreground/75 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                        )}
                      >
                        <SafeLink href="/payroll">
                          <Banknote className="h-3.5 w-3.5" />
                          <span className={cn(
                            "transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
                            isCollapsed ? "max-w-0 opacity-0" : "max-w-[200px] opacity-100"
                          )}>{canManageHR ? "Payroll" : "My Payslips"}</span>
                        </SafeLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </div>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>
        )}
      </SidebarContent>

      {/* Sidebar Footer */}
      <SidebarFooter className="border-t border-white/10 py-4 px-3 bg-white/[0.03]">
        <SidebarMenu className="space-y-1">
          {canSeeReports && (
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={pathname.startsWith('/reports')}
                tooltip="Reports"
                className={cn(
                  "h-10 px-3.5 rounded-xl transition-all duration-200 group/footer",
                  pathname.startsWith('/reports')
                    ? "bg-gradient-to-r from-emerald-500/25 via-emerald-500/15 to-transparent text-white font-bold border-l-2 border-emerald-400 shadow-sm shadow-emerald-500/10"
                    : "text-sidebar-foreground/80 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                )}
              >
                <SafeLink href="/reports">
                  <div className={cn(
                    "p-1.5 rounded-lg transition-colors",
                    pathname.startsWith('/reports') ? "bg-emerald-500/20 text-emerald-400" : "text-emerald-400/80 group-hover/footer:text-emerald-400 group-hover/footer:bg-emerald-500/15"
                  )}>
                    <FileText className="h-4 w-4" />
                  </div>
                  <span className={cn(
                    "font-medium text-sm transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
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
                className={cn(
                  "h-10 px-3.5 rounded-xl transition-all duration-200 group/footer",
                  pathname.startsWith('/settings')
                    ? "bg-gradient-to-r from-purple-500/25 via-purple-500/15 to-transparent text-white font-bold border-l-2 border-purple-400 shadow-sm shadow-purple-500/10"
                    : "text-sidebar-foreground/80 hover:text-white hover:bg-white/5 hover:translate-x-0.5"
                )}
              >
                <SafeLink href="/settings">
                  <div className={cn(
                    "p-1.5 rounded-lg transition-colors",
                    pathname.startsWith('/settings') ? "bg-purple-500/20 text-purple-400" : "text-purple-400/80 group-hover/footer:text-purple-400 group-hover/footer:bg-purple-500/15"
                  )}>
                    <Settings className="h-4 w-4" />
                  </div>
                  <span className={cn(
                    "font-medium text-sm transition-all duration-300 ease-in-out overflow-hidden whitespace-nowrap",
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
