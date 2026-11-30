
'use client';

import { isAssignedToRecord } from '@/lib/access-filter';

import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlusCircle, Search, Car, Calendar, User, ArrowUp, ArrowDown, Trash2 } from "lucide-react";
import Link from 'next/link';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Vehicle } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";
import { format, isAfter, addMonths } from 'date-fns';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

const statusColors: Record<string, string> = {
    available: 'bg-green-100 text-green-800 border-green-200',
    maintenance: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    assigned: 'bg-blue-100 text-blue-800 border-blue-200',
};

export default function VehiclesPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { profile } = useAuth();
    const { toast } = useToast();
    
    const [searchTerm, setSearchTerm] = useState('');
    const [sortConfig, setSortConfig] = useState<{ key: keyof Vehicle; direction: 'ascending' | 'descending' } | null>({ key: 'plateNumber', direction: 'ascending' });

    const vehiclesCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'vehicles') : null), [firestore]);
    const { data: rawVehicles, isLoading } = useCollection<Vehicle>(vehiclesCollection);

    const vehicles = useMemo(() => {
        if (!rawVehicles || !profile) return [];
        return rawVehicles.filter(v => isAssignedToRecord(v, profile));
    }, [rawVehicles, profile]);

    const isAdmin = profile?.role === 'admin' || profile?.role === 'manager';

    const requestSort = (key: keyof Vehicle) => {
        let direction: 'ascending' | 'descending' = 'ascending';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
            direction = 'descending';
        }
        setSortConfig({ key, direction });
    };

    const getSortIndicator = (key: keyof Vehicle) => {
        if (!sortConfig || sortConfig.key !== key) return null;
        return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
    };

    const filteredVehicles = useMemo(() => {
        if (!vehicles) return [];
        let result = [...vehicles];

        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            result = result.filter(v => 
                v.plateNumber.toLowerCase().includes(lower) ||
                v.brand.toLowerCase().includes(lower) ||
                v.model.toLowerCase().includes(lower) ||
                (v.assignedToName || '').toLowerCase().includes(lower)
            );
        }

        if (sortConfig !== null) {
            result.sort((a, b) => {
                const aValue = String(a[sortConfig.key] || '');
                const bValue = String(b[sortConfig.key] || '');
                if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
                if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
                return 0;
            });
        }

        return result;
    }, [vehicles, searchTerm, sortConfig]);

    const handleDeleteVehicle = async (id: string) => {
        if (!firestore) return;
        try {
            await deleteDoc(doc(firestore, 'vehicles', id));
            toast({ title: 'Vehicle Removed' });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Error', description: e.message });
        }
    };

    if (isLoading) {
        return <div className="p-8"><Skeleton className="h-screen w-full" /></div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-headline font-bold">Fleet Management</h1>
                {isAdmin && (
                    <Button asChild>
                        <Link href="/vehicles/new">
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Add Vehicle
                        </Link>
                    </Button>
                )}
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Car className="h-5 w-5 text-primary" />
                        Vehicle Inventory
                    </CardTitle>
                    <CardDescription>Monitor registration, insurance, and maintenance for the company fleet.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center py-4">
                        <div className="relative w-full max-w-sm">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by plate, brand, model or user..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-8"
                            />
                        </div>
                    </div>

                    <div className="rounded-md border overflow-hidden">
                        <Table>
                            <TableHeader className="bg-muted/50">
                                <TableRow>
                                    <TableHead><Button variant="ghost" onClick={() => requestSort('plateNumber')} className="-ml-4 hover:bg-transparent font-bold">Plate No. {getSortIndicator('plateNumber')}</Button></TableHead>
                                    <TableHead><Button variant="ghost" onClick={() => requestSort('brand')} className="-ml-4 hover:bg-transparent font-bold">Make & Model {getSortIndicator('brand')}</Button></TableHead>
                                    <TableHead className="font-bold">Assigned To</TableHead>
                                    <TableHead className="font-bold">Registration / Mulkia</TableHead>
                                    <TableHead className="font-bold">Next Service</TableHead>
                                    <TableHead><Button variant="ghost" onClick={() => requestSort('status')} className="-ml-4 hover:bg-transparent font-bold">Status {getSortIndicator('status')}</Button></TableHead>
                                    <TableHead className="text-right font-bold">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredVehicles.length > 0 ? (
                                    filteredVehicles.map(v => {
                                        const isMulkiaNear = v.mulkiaExpiry && isAfter(new Date(), addMonths(new Date(v.mulkiaExpiry), -1));
                                        const isServiceNear = v.nextServiceDate && isAfter(new Date(), addMonths(new Date(v.nextServiceDate), -1));

                                        return (
                                            <TableRow key={v.id} onClick={() => router.push(`/vehicles/${v.id}/edit`)} className="cursor-pointer group">
                                                <TableCell className="font-black text-sm uppercase tracking-tight">{v.plateNumber}</TableCell>
                                                <TableCell>
                                                    <div className="flex flex-col">
                                                        <span className="font-bold text-sm">{v.brand} {v.model}</span>
                                                        <span className="text-[10px] text-muted-foreground uppercase">{v.year || '---'}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    {v.assignedToName ? (
                                                        <div className="flex items-center gap-2">
                                                            <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center">
                                                                <User className="h-3 w-3 text-primary" />
                                                            </div>
                                                            <span className="text-xs font-medium">{v.assignedToName}</span>
                                                        </div>
                                                    ) : (
                                                        <span className="text-[10px] text-muted-foreground italic">Pool Vehicle</span>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <div className={cn("flex items-center gap-2 text-xs", isMulkiaNear ? "text-destructive font-bold" : "")}>
                                                        <Calendar className="h-3 w-3 opacity-50" />
                                                        {v.mulkiaExpiry ? format(new Date(v.mulkiaExpiry), 'MMM dd, yyyy') : '---'}
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <div className={cn("flex items-center gap-2 text-xs", isServiceNear ? "text-orange-600 font-bold" : "")}>
                                                        <Clock className="h-3 w-3 opacity-50" />
                                                        {v.nextServiceDate ? format(new Date(v.nextServiceDate), 'MMM dd, yyyy') : '---'}
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className={cn("h-5 text-[8px] font-black uppercase", statusColors[v.status])}>
                                                        {v.status}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                                                    <div className="flex justify-end gap-2">
                                                        <Button variant="ghost" size="icon" asChild>
                                                            <Link href={`/vehicles/${v.id}/edit`}>
                                                                <Edit className="h-4 w-4" />
                                                            </Link>
                                                        </Button>
                                                        {isAdmin && (
                                                            <AlertDialog>
                                                                <AlertDialogTrigger asChild>
                                                                    <Button variant="ghost" size="icon" className="text-destructive">
                                                                        <Trash2 className="h-4 w-4" />
                                                                    </Button>
                                                                </AlertDialogTrigger>
                                                                <AlertDialogContent>
                                                                    <AlertDialogHeader>
                                                                        <AlertDialogTitle>Remove Vehicle?</AlertDialogTitle>
                                                                        <AlertDialogDescription>Permanently remove {v.plateNumber} from the inventory?</AlertDialogDescription>
                                                                    </AlertDialogHeader>
                                                                    <AlertDialogFooter>
                                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                        <AlertDialogAction onClick={() => handleDeleteVehicle(v.id)} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
                                                                    </AlertDialogFooter>
                                                                </AlertDialogContent>
                                                            </AlertDialog>
                                                        )}
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={7} className="text-center h-24 text-muted-foreground italic">No vehicles found.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
