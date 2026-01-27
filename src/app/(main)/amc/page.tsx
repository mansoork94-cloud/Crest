'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { AMC } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";

export default function AmcPage() {
  const firestore = useFirestore();
  const router = useRouter();

  const amcCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'amcs');
  }, [firestore]);

  const { data: amcs, isLoading } = useCollection<AMC>(amcCollection);

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">AMC</h1>
        <Button asChild>
          <Link href="/amc/new">
            <PlusCircle />
            Create AMC
          </Link>
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>AMC Management</CardTitle>
          <CardDescription>
            Manage all Annual Maintenance Contracts.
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
                  <TableHead>Client</TableHead>
                  <TableHead>AMC Type</TableHead>
                  <TableHead>MCC ID</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>End Date</TableHead>
                  <TableHead>Contract Value</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Entity Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {amcs && amcs.length > 0 ? (
                  amcs.map(amc => (
                    <TableRow key={amc.id} onClick={() => router.push(`/amc/${amc.id}/edit`)} className="cursor-pointer">
                      <TableCell className="font-medium">{amc.clientName}</TableCell>
                      <TableCell>{amc.amcType}</TableCell>
                      <TableCell>{amc.mccId || 'N/A'}</TableCell>
                      <TableCell>{amc.startDate ? format(new Date(amc.startDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                      <TableCell>{amc.endDate ? format(new Date(amc.endDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                      <TableCell>{(amc.contractValue || 0).toLocaleString()}</TableCell>
                      <TableCell>
                        <Badge variant={amc.status === 'active' ? 'default' : 'secondary'} className="capitalize">
                          {amc.status}
                        </Badge>
                      </TableCell>
                      <TableCell>{amc.entityStatus || 'N/A'}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center">
                      No AMCs found.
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
