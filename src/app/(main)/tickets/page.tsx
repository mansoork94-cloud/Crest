'use client';

import { useState, useMemo } from 'react';
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Trash2, Columns, ArrowUp, ArrowDown } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, query, where, doc, writeBatch } from 'firebase/firestore';
import type { Ticket, TicketStatus, Client } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";
import { Checkbox } from '@/components/ui/checkbox';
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

const statusColors: Record<TicketStatus, string> = {
    Open: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    'In Progress': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Resolved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Closed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

export default function TicketsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  
  type SortableKey = keyof Ticket;
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    clientName: true,
    assignedTo: true,
    project: true,
    status: true,
    priority: true,
    lastUpdated: false,
  });

  const ticketsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    const baseQuery = collection(firestore, 'tickets');
    if (profile.role === 'client') {
      const ids = profile.clientIds || (profile.clientId ? [profile.clientId] : []);
      if (ids.length === 0) return null;
      // Use 'in' operator for multiple client IDs
      return query(baseQuery, where('clientId', 'in', ids));
    }
    if (profile.role === 'staff' || profile.role === 'sales') {
        return query(baseQuery, where('assignedToUids', 'array-contains', profile.uid));
    }
    return baseQuery;
  }, [firestore, profile]);

  const { data: tickets, isLoading: isTicketsLoading } = useCollection<Ticket>(ticketsQuery);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);
  
  const isLoading = isAuthLoading || isTicketsLoading || isClientsLoading;

  const enrichedAndSortedTickets = useMemo(() => {
    if (!tickets || !clients) return [];
    
    const enriched = tickets.map(ticket => {
      const client = clients.find(c => c.id === ticket.clientId);
      return {
        ...ticket,
        clientData: client,
      };
    });

    if (sortConfig !== null) {
      enriched.sort((a, b) => {
        const aValue = a[sortConfig.key] || '';
        const bValue = b[sortConfig.key] || '';
        if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      });
    } else {
        enriched.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    }

    return enriched;
  }, [tickets, clients, sortConfig]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) return null;
    return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
  };

  const canManageTickets = useMemo(() => {
      if (!profile) return false;
      return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const handleBatchDelete = async () => {
    if (!firestore || selectedTicketIds.length === 0) return;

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

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedTicketIds(enrichedAndSortedTickets?.map(t => t.id) || []);
    } else {
      setSelectedTicketIds([]);
    }
  };

  const handleSelect = (ticketId: string, checked: boolean) => {
    setSelectedTicketIds(prev =>
      checked ? [...prev, ticketId] : prev.filter(id => id !== ticketId)
    );
  };

  const numSelected = selectedTicketIds.length;
  const allSelected = enrichedAndSortedTickets && enrichedAndSortedTickets.length > 0 && numSelected === enrichedAndSortedTickets.length;
  const isIndeterminate = numSelected > 0 && numSelected < (enrichedAndSortedTickets?.length || 0);

  const visibleColumns = Object.keys(columnVisibility).filter(key => columnVisibility[key as keyof typeof columnVisibility]);
  const colSpan = (canManageTickets ? 1 : 0) + 1 + visibleColumns.length;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Support Tickets</h1>
        {profile?.role === 'client' && (
          <Button asChild>
            <Link href="/tickets/new">
              <PlusCircle />
              Create New Ticket
            </Link>
          </Button>
        )}
      </div>

      {canManageTickets && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} ticket{numSelected > 1 ? 's' : ''} selected</span>
            <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
            </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Your Tickets</CardTitle>
              <CardDescription>
                {profile?.role === 'client' ? 'Here are all the support tickets you have submitted.' : 'Manage all user-assigned tickets.'}
              </CardDescription>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <Columns className="mr-2 h-4 w-4" /> Columns
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {Object.keys(columnVisibility).map((key) => (
                  <DropdownMenuCheckboxItem
                    key={key}
                    className="capitalize"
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
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {canManageTickets && (
                    <TableHead className="w-[50px] px-4">
                      <Checkbox
                        checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                        onCheckedChange={handleSelectAll}
                        aria-label="Select all tickets"
                      />
                    </TableHead>
                  )}
                  <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('title')}>Title {getSortIndicator('title')}</Button></TableHead>
                  {columnVisibility.clientName && <TableHead className="hidden sm:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('clientName')}>Client Name {getSortIndicator('clientName')}</Button></TableHead>}
                  {columnVisibility.assignedTo && <TableHead className="hidden lg:table-cell">Assigned To</TableHead>}
                  {columnVisibility.project && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('projectName')}>Project {getSortIndicator('projectName')}</Button></TableHead>}
                  {columnVisibility.status && <TableHead><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('status')}>Status {getSortIndicator('status')}</Button></TableHead>}
                  {columnVisibility.priority && <TableHead className="hidden md:table-cell"><Button variant="ghost" className="p-0 hover:bg-transparent" onClick={() => requestSort('priority')}>Priority {getSortIndicator('priority')}</Button></TableHead>}
                  {columnVisibility.lastUpdated && <TableHead className="hidden lg:table-cell">Last Updated</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {enrichedAndSortedTickets && enrichedAndSortedTickets.length > 0 ? (
                  enrichedAndSortedTickets.map(ticket => (
                    <TableRow 
                      key={ticket.id}
                      data-state={selectedTicketIds.includes(ticket.id) ? "selected" : ""}
                      onClick={(e) => {
                          const target = e.target as HTMLElement;
                          if (target.closest('[role="checkbox"]')) return;
                          router.push(`/tickets/${ticket.id}`)
                      }}
                      className="cursor-pointer"
                    >
                      {canManageTickets && (
                        <TableCell className="px-4">
                          <Checkbox
                            checked={selectedTicketIds.includes(ticket.id)}
                            onCheckedChange={(checked) => handleSelect(ticket.id, !!checked)}
                            aria-label={`Select ticket "${ticket.title}"`}
                          />
                        </TableCell>
                      )}
                      <TableCell className="font-medium">{ticket.title}</TableCell>
                      {columnVisibility.clientName && <TableCell className="hidden sm:table-cell">{ticket.clientData?.name || 'N/A'}</TableCell>}
                      {columnVisibility.assignedTo && (
                        <TableCell className="hidden lg:table-cell">
                          {ticket.assignedTo && ticket.assignedTo.length > 0 
                            ? ticket.assignedTo.map(a => a.displayName).join(', ') 
                            : 'Unassigned'}
                        </TableCell>
                      )}
                      {columnVisibility.project && <TableCell className="hidden md:table-cell">{ticket.projectName || 'N/A'}</TableCell>}
                      {columnVisibility.status && 
                        <TableCell>
                          <Badge className={statusColors[ticket.status]}>{ticket.status}</Badge>
                        </TableCell>
                      }
                      {columnVisibility.priority && <TableCell className="hidden md:table-cell">{ticket.priority}</TableCell>}
                      {columnVisibility.lastUpdated && <TableCell className="hidden lg:table-cell">{formatDistanceToNow(new Date(ticket.updatedAt), { addSuffix: true })}</TableCell>}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={colSpan} className="text-center h-24">
                      No tickets found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {numSelected} selected tickets. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: "destructive" })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
