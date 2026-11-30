'use client';

import { isPrivilegedRole, isAssignedToRecord, safeArray } from '@/lib/access-filter';

import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Plus,
  Trash2,
  Columns,
  ArrowUp,
  ArrowDown,
  LifeBuoy,
  Clock,
  CheckCircle2,
  ShieldCheck,
  Search,
  Building2,
  FolderKanban,
  Users,
  Tag,
  AlertCircle
} from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, query, where, doc, writeBatch } from 'firebase/firestore';
import type { Ticket, TicketStatus, TicketPriority, Client } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const priorityBadgeStyles: Record<TicketPriority, string> = {
  Urgent: 'bg-rose-50/90 text-rose-800 border-rose-200/80',
  High: 'bg-red-50/90 text-red-800 border-red-200/80',
  Medium: 'bg-amber-50/90 text-amber-800 border-amber-200/80',
  Low: 'bg-emerald-50/90 text-emerald-800 border-emerald-200/80',
};

const statusBadgeStyles: Record<TicketStatus, string> = {
  Open: 'bg-blue-50 text-blue-700 border-blue-200/80',
  'In Progress': 'bg-amber-50 text-amber-800 border-amber-200/80',
  Resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  Closed: 'bg-gray-100 text-gray-700 border-gray-200/80',
};

export default function TicketsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  type SortableKey = keyof Ticket | 'clientName';
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    clientName: true,
    project: true,
    assignedTo: true,
    priority: true,
    status: true,
    createdAt: true,
  });

  const ticketsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    return collection(firestore, 'tickets');
  }, [firestore, profile]);

  const { data: rawTickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsQuery);

  const tickets = useMemo(() => {
    if (!rawTickets || !profile) return [];
    if (isPrivilegedRole(profile.role)) return rawTickets;
    if ((profile.role || '').toLowerCase() === 'client') {
      const cIds = safeArray(profile.clientIds);
      const ids = cIds.length > 0 ? cIds : profile.clientId ? [profile.clientId] : [];
      return rawTickets.filter(t => (t.clientId && ids.includes(t.clientId)) || isAssignedToRecord(t, profile));
    }
    return rawTickets.filter(t => isAssignedToRecord(t, profile));
  }, [rawTickets, profile]);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const isLoading = isAuthLoading || isTicketsLoading || isClientsLoading;

  const canManageTickets = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending'
      ? <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" />
      : <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />;
  };

  const enrichedTickets = useMemo(() => {
    if (!tickets) return [];
    return tickets.map(ticket => {
      const client = clients?.find(c => c.id === ticket.clientId);
      return {
        ...ticket,
        clientData: client,
        displayClientName: ticket.clientName || client?.name || client?.companyName || 'N/A',
      };
    });
  }, [tickets, clients]);

  const filteredTickets = useMemo(() => {
    if (!searchTerm) return enrichedTickets;
    const lower = searchTerm.toLowerCase();
    return enrichedTickets.filter(t =>
      (t.title && t.title.toLowerCase().includes(lower)) ||
      (t.displayClientName && t.displayClientName.toLowerCase().includes(lower)) ||
      (t.projectName && t.projectName.toLowerCase().includes(lower)) ||
      (t.submittedByName && t.submittedByName.toLowerCase().includes(lower)) ||
      (t.priority && t.priority.toLowerCase().includes(lower)) ||
      (t.status && t.status.toLowerCase().includes(lower))
    );
  }, [enrichedTickets, searchTerm]);

  const sortedTickets = useMemo(() => {
    let items = [...filteredTickets];
    if (sortConfig !== null) {
      items.sort((a, b) => {
        let aValue: any = a[sortConfig.key as keyof typeof a] || '';
        let bValue: any = b[sortConfig.key as keyof typeof b] || '';
        if (sortConfig.key === 'clientName') {
          aValue = a.displayClientName;
          bValue = b.displayClientName;
        }
        if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      });
    } else {
      items.sort((a, b) => new Date(b.createdAt || b.updatedAt).getTime() - new Date(a.createdAt || a.updatedAt).getTime());
    }
    return items;
  }, [filteredTickets, sortConfig]);

  const { activeTickets, openTickets, inProgressTickets, resolvedTickets, closedTickets } = useMemo(() => {
    const active: typeof sortedTickets = [];
    const open: typeof sortedTickets = [];
    const inProgress: typeof sortedTickets = [];
    const resolved: typeof sortedTickets = [];
    const closed: typeof sortedTickets = [];

    sortedTickets.forEach(t => {
      if (t.status === 'Open') {
        open.push(t);
        active.push(t);
      } else if (t.status === 'In Progress') {
        inProgress.push(t);
        active.push(t);
      } else if (t.status === 'Resolved') {
        resolved.push(t);
      } else if (t.status === 'Closed') {
        closed.push(t);
      } else {
        active.push(t);
      }
    });

    return {
      activeTickets: active,
      openTickets: open,
      inProgressTickets: inProgress,
      resolvedTickets: resolved,
      closedTickets: closed,
    };
  }, [sortedTickets]);

  const handleBatchDelete = async () => {
    if (!firestore || selectedTicketIds.length === 0 || !canManageTickets) return;

    const batch = writeBatch(firestore);
    selectedTicketIds.forEach(ticketId => {
      const ticketDocRef = doc(firestore, 'tickets', ticketId);
      batch.delete(ticketDocRef);
    });

    try {
      await batch.commit();
      toast({
        title: 'Batch Delete Successful',
        description: `${selectedTicketIds.length} ticket(s) have been deleted.`
      });
      setSelectedTicketIds([]);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Batch Delete Failed',
        description: error.message,
      });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAll = (checked: boolean | 'indeterminate', currentList: typeof sortedTickets) => {
    if (checked === true) {
      const ids = currentList.map(t => t.id);
      setSelectedTicketIds(prev => Array.from(new Set([...prev, ...ids])));
    } else {
      const currentIds = new Set(currentList.map(t => t.id));
      setSelectedTicketIds(prev => prev.filter(id => !currentIds.has(id)));
    }
  };

  const handleSelect = (ticketId: string, checked: boolean) => {
    setSelectedTicketIds(prev =>
      checked ? [...prev, ticketId] : prev.filter(id => id !== ticketId)
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-44 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const renderTicketsTable = (ticketList: typeof sortedTickets) => {
    const listSelectedCount = ticketList.filter(t => selectedTicketIds.includes(t.id)).length;
    const allInListSelected = ticketList.length > 0 && listSelectedCount === ticketList.length;
    const isListIndeterminate = listSelectedCount > 0 && listSelectedCount < ticketList.length;

    let colSpan = 2; // Title + Status
    if (canManageTickets) colSpan++;
    if (columnVisibility.clientName) colSpan++;
    if (columnVisibility.project) colSpan++;
    if (columnVisibility.assignedTo) colSpan++;
    if (columnVisibility.priority) colSpan++;
    if (columnVisibility.createdAt) colSpan++;

    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
            <TableRow className="hover:bg-transparent border-none">
              {canManageTickets && (
                <TableHead className="w-[45px] py-2.5 pl-4 h-9">
                  <Checkbox
                    checked={allInListSelected ? true : isListIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={(checked) => handleSelectAll(checked, ticketList)}
                    aria-label="Select all tickets in view"
                    className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                  />
                </TableHead>
              )}
              <TableHead className="py-2.5 pl-4 h-9">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => requestSort('title')}
                  className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                >
                  Ticket Subject
                  {getSortIndicator('title')}
                </Button>
              </TableHead>

              {columnVisibility.clientName && (
                <TableHead className="py-2.5 hidden sm:table-cell h-9">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => requestSort('clientName')}
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Client
                    {getSortIndicator('clientName')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.project && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => requestSort('projectName')}
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Project
                    {getSortIndicator('projectName')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.assignedTo && (
                <TableHead className="py-2.5 hidden lg:table-cell text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">
                  Assigned Team
                </TableHead>
              )}

              {columnVisibility.priority && (
                <TableHead className="py-2.5 hidden md:table-cell h-9">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => requestSort('priority')}
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Priority
                    {getSortIndicator('priority')}
                  </Button>
                </TableHead>
              )}

              {columnVisibility.createdAt && (
                <TableHead className="py-2.5 hidden lg:table-cell h-9">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => requestSort('createdAt')}
                    className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2"
                  >
                    Created Date
                    {getSortIndicator('createdAt')}
                  </Button>
                </TableHead>
              )}

              <TableHead className="py-2.5 pr-5 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider text-right h-9">
                Status
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {ticketList.length > 0 ? (
              ticketList.map(ticket => {
                const initial = ticket.title ? ticket.title.charAt(0).toUpperCase() : 'T';
                const isSelected = selectedTicketIds.includes(ticket.id);

                const assigneesStr = Array.isArray(ticket.assignedTo) && ticket.assignedTo.length > 0
                  ? ticket.assignedTo.map(a => typeof a === 'string' ? a : (a?.displayName || (a as any)?.name || '')).filter(Boolean).join(', ')
                  : (typeof ticket.assignedTo === 'string' ? ticket.assignedTo : '');

                return (
                  <TableRow
                    key={ticket.id}
                    data-state={isSelected ? "selected" : undefined}
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest('[role="checkbox"]')) return;
                      router.push(`/tickets/${ticket.id}`);
                    }}
                    className="cursor-pointer hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80 group"
                  >
                    {canManageTickets && (
                      <TableCell className="py-3 pl-4">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(checked) => handleSelect(ticket.id, !!checked)}
                          aria-label={`Select ticket "${ticket.title}"`}
                          className="border-gray-300 data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]"
                        />
                      </TableCell>
                    )}

                    <TableCell className="py-3 pl-4">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                          {initial}
                        </div>
                        <div>
                          <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors block">
                            {ticket.title}
                          </span>
                          <span className="text-[10px] text-gray-400 sm:hidden block truncate max-w-[180px]">
                            {ticket.displayClientName !== 'N/A' ? ticket.displayClientName : (ticket.projectName || 'General')}
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    {columnVisibility.clientName && (
                      <TableCell className="py-3 hidden sm:table-cell text-xs font-semibold text-gray-800">
                        {ticket.displayClientName !== 'N/A' ? (
                          <div className="flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                            <span className="truncate max-w-[160px]">{ticket.displayClientName}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                    )}

                    {columnVisibility.project && (
                      <TableCell className="py-3 hidden md:table-cell text-xs text-gray-700 font-medium">
                        {ticket.projectName ? (
                          <div className="flex items-center gap-1.5">
                            <FolderKanban className="h-3.5 w-3.5 text-[#52ab76] shrink-0" />
                            <span className="truncate max-w-[160px]">{ticket.projectName}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                    )}

                    {columnVisibility.assignedTo && (
                      <TableCell className="py-3 hidden lg:table-cell text-xs text-gray-700 font-medium max-w-xs truncate">
                        {assigneesStr ? (
                          <div className="flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 text-[#52ab76] shrink-0" />
                            <span className="truncate">{assigneesStr}</span>
                          </div>
                        ) : (
                          <span className="italic text-gray-400 text-xs">Unassigned</span>
                        )}
                      </TableCell>
                    )}

                    {columnVisibility.priority && (
                      <TableCell className="py-3 hidden md:table-cell">
                        <Badge variant="outline" className={`text-[10px] font-semibold border px-2.5 py-0.5 rounded-full ${priorityBadgeStyles[ticket.priority] || 'bg-gray-50 text-gray-700 border-gray-200'}`}>
                          {ticket.priority} Priority
                        </Badge>
                      </TableCell>
                    )}

                    {columnVisibility.createdAt && (
                      <TableCell className="py-3 hidden lg:table-cell text-xs text-gray-500 font-medium">
                        {ticket.createdAt ? format(new Date(ticket.createdAt), 'MMM dd, yyyy') : 'N/A'}
                      </TableCell>
                    )}

                    <TableCell className="py-3 pr-5 text-right">
                      <Badge variant="outline" className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${statusBadgeStyles[ticket.status] || 'bg-gray-100 text-gray-800'}`}>
                        {ticket.status === 'Resolved' && <CheckCircle2 className="h-3 w-3" />}
                        {ticket.status === 'In Progress' && <Clock className="h-3 w-3" />}
                        {ticket.status === 'Open' && <LifeBuoy className="h-3 w-3" />}
                        {ticket.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={colSpan} className="text-center py-10">
                  <div className="flex flex-col items-center justify-center space-y-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                      <LifeBuoy className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-gray-900">No tickets found</p>
                      <p className="text-xs text-gray-500">
                        {searchTerm ? 'No support tickets match your search criteria.' : 'No support tickets have been submitted yet.'}
                      </p>
                    </div>
                    {!searchTerm && profile?.role === 'client' && (
                      <Button asChild size="sm" className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white">
                        <Link href="/tickets/new">
                          <Plus className="mr-1 h-3.5 w-3.5" /> Create Ticket
                        </Link>
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    );
  };

  const numSelected = selectedTicketIds.length;

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Support Tickets</h1>
            <Badge variant="outline" className="rounded-full px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-[#2e5b3e] border border-emerald-200/80">
              {enrichedTickets.length} Total
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            {profile?.role === 'client'
              ? 'Real-time overview of your submitted technical support tickets and requests.'
              : 'Monitor, manage, and resolve technical support tickets across clients.'}
          </p>
        </div>

        {profile?.role === 'client' && (
          <Button asChild className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all">
            <Link href="/tickets/new">
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Create Ticket
            </Link>
          </Button>
        )}
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Open Tickets</p>
              <p className="text-xl font-bold text-gray-900">{openTickets.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <LifeBuoy className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">In Progress</p>
              <p className="text-xl font-bold text-amber-700">{inProgressTickets.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Resolved</p>
              <p className="text-xl font-bold text-[#2e5b3e]">{resolvedTickets.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Closed</p>
              <p className="text-xl font-bold text-indigo-700">{closedTickets.length}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Batch Actions Bar (Admin/Manager) */}
      {canManageTickets && numSelected > 0 && (
        <div className="flex items-center justify-between bg-emerald-50/80 border border-emerald-200/80 px-4 py-2.5 rounded-xl shadow-2xs">
          <div className="flex items-center gap-2">
            <Badge className="bg-[#52ab76] text-white font-bold rounded-md px-2 py-0.5 text-xs">
              {numSelected} Selected
            </Badge>
            <span className="text-xs font-semibold text-[#2e5b3e]">
              ticket{numSelected > 1 ? 's' : ''} selected for batch management
            </span>
          </div>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setShowBatchDeleteConfirm(true)}
            className="h-8 text-xs font-bold rounded-lg px-3 gap-1.5 shadow-2xs"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Selected
          </Button>
        </div>
      )}

      {/* Main Table Card */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Tabs defaultValue="active">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto overflow-x-auto justify-start">
                <TabsTrigger value="active" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <LifeBuoy className="h-3.5 w-3.5" />
                  Active
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {activeTickets.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="open" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Open
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-blue-50 text-blue-700">
                    {openTickets.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="inProgress" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Clock className="h-3.5 w-3.5" />
                  In Progress
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-amber-50 text-amber-700">
                    {inProgressTickets.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="resolved" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Resolved
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                    {resolvedTickets.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="closed" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Closed
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-gray-100 text-gray-700">
                    {closedTickets.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger value="all" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                  <Tag className="h-3.5 w-3.5" />
                  All
                  <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-gray-100 text-gray-700">
                    {sortedTickets.length}
                  </Badge>
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                  <Input
                    placeholder="Search by ticket, client, project..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8.5 h-8.5 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                  />
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8.5 rounded-lg text-xs gap-1.5 border-gray-200 font-medium shrink-0">
                      <Columns className="h-3.5 w-3.5" /> Columns
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="rounded-xl">
                    <DropdownMenuLabel className="text-xs font-bold">Toggle columns</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {Object.keys(columnVisibility).map((key) => (
                      <DropdownMenuCheckboxItem
                        key={key}
                        className="capitalize text-xs rounded-lg"
                        checked={columnVisibility[key as keyof typeof columnVisibility]}
                        onCheckedChange={(value) =>
                          setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                        }
                      >
                        {key.replace(/([A-Z])/g, ' $1')}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <TabsContent value="active" className="m-0">
              {renderTicketsTable(activeTickets)}
            </TabsContent>

            <TabsContent value="open" className="m-0">
              {renderTicketsTable(openTickets)}
            </TabsContent>

            <TabsContent value="inProgress" className="m-0">
              {renderTicketsTable(inProgressTickets)}
            </TabsContent>

            <TabsContent value="resolved" className="m-0">
              {renderTicketsTable(resolvedTickets)}
            </TabsContent>

            <TabsContent value="closed" className="m-0">
              {renderTicketsTable(closedTickets)}
            </TabsContent>

            <TabsContent value="all" className="m-0">
              {renderTicketsTable(sortedTickets)}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      {/* Batch Delete Confirmation Modal */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold text-gray-900">Confirm Batch Delete</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-gray-500">
              Are you sure you want to permanently delete {numSelected} selected ticket{numSelected > 1 ? 's' : ''}? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg text-xs font-semibold">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white">
              Delete Tickets
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

