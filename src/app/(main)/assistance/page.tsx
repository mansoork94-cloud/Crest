'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

export default function AssistancePage() {
    const firestore = useFirestore();
    const [selectedStaffId, setSelectedStaffId] = useState<string>('');

    const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
    const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

    const staffUsers = useMemo(() => {
        if (!allUsers) return [];
        return allUsers.filter(u => u.role === 'staff');
    }, [allUsers]);

    if (isUsersLoading) {
        return (
            <div>
                <h1 className="text-3xl font-headline font-bold mb-6">Assistance</h1>
                <Card>
                    <CardHeader>
                        <Skeleton className="h-7 w-48" />
                        <Skeleton className="h-4 w-64 mt-2" />
                    </CardHeader>
                    <CardContent className="space-y-4 pt-6">
                        <Skeleton className="h-10 w-full" />
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div>
            <h1 className="text-3xl font-headline font-bold mb-6">Assistance</h1>
            <Card>
                <CardHeader>
                    <CardTitle>Request Assistance</CardTitle>
                    <CardDescription>Select a staff member from the list.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid gap-2">
                        <Label htmlFor="staff-select">Staff Member</Label>
                        <Select value={selectedStaffId} onValueChange={setSelectedStaffId}>
                            <SelectTrigger id="staff-select" className="w-[300px]">
                                <SelectValue placeholder="Select a staff member" />
                            </SelectTrigger>
                            <SelectContent>
                                {staffUsers.length > 0 ? (
                                    staffUsers.map(staff => (
                                        <SelectItem key={staff.uid} value={staff.uid}>{staff.displayName || staff.email}</SelectItem>
                                    ))
                                ) : (
                                    <SelectItem value="none" disabled>No staff users found</SelectItem>
                                )}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
