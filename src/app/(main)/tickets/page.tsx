'use client';

import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import type { Ticket, TicketStatus, Client } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";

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
  
  const ticketsQuery = useMemoFirebase(() => {
    if (!firestore || !profile) return null;
    const baseQuery = collection(firestore, 'tickets');
    if (profile.role === 'client') {
      return query(baseQuery, where('clientId', '==', profile.clientId));
    }
    if (profile.role === 'staff' || profile.role === 'user') {
        return query(baseQuery, where('assignedToUid', '==', profile.uid));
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

  const enrichedTickets = useMemo(() => {
    if (!tickets || !clients) return [];
    return tickets.map(ticket => {
      const client = clients.find(c => c.id === ticket.clientId);
      return {
        ...ticket,
        clientData: client,
      };
    });
  }, [tickets, clients]);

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

      <Card>
        <CardHeader>
          <CardTitle>Your Tickets</CardTitle>
          <CardDescription>
            {profile?.role === 'client' ? 'Here are all the support tickets you have submitted.' : 'Manage all user-submitted tickets.'}
          </CardDescription>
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
                  <TableHead>Title</TableHead>
                  <TableHead>Client Name</TableHead>
                  <TableHead>User Name</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Last Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {enrichedTickets && enrichedTickets.length > 0 ? (
                  enrichedTickets.map(ticket => (
                    <TableRow 
                      key={ticket.id} 
                      onClick={() => router.push(`/tickets/${ticket.id}`)} 
                      className="cursor-pointer"
                    >
                      <TableCell className="font-medium">{ticket.title}</TableCell>
                      <TableCell>{ticket.clientData?.name || 'N/A'}</TableCell>
                      <TableCell>{ticket.submittedByName}</TableCell>
                      <TableCell>{ticket.projectName || 'N/A'}</TableCell>
                      <TableCell>
                        <Badge className={statusColors[ticket.status]}>{ticket.status}</Badge>
                      </TableCell>
                      <TableCell>{ticket.priority}</TableCell>
                      <TableCell>{formatDistanceToNow(new Date(ticket.updatedAt), { addSuffix: true })}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center h-24">
                      No tickets found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
