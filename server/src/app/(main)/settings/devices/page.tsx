'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import DeviceBrandManager from '@/components/settings/device-brand-manager';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { CameraBrand, NVRBrand, OtherDeviceBrand } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/firebase/auth/auth-provider';
import { usePermissionMatrix } from '@/hooks/use-permission-matrix';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function DeviceSettingsPage() {
    const firestore = useFirestore();
    const { profile, isLoading: isAuthLoading } = useAuth();
    const { hasAccess, isLoading: isPermissionsLoading } = usePermissionMatrix();
    const canManage = profile?.role === 'admin' || hasAccess('settings_devices');
    const router = useRouter();

    const cameraBrandsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'cameraBrands') : null), [firestore]);
    const { data: cameraBrands, isLoading: areCameraBrandsLoading } = useCollection<CameraBrand>(cameraBrandsCollection);

    const nvrBrandsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'nvrBrands') : null), [firestore]);
    const { data: nvrBrands, isLoading: areNvrBrandsLoading } = useCollection<NVRBrand>(nvrBrandsCollection);

    const otherDeviceBrandsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'otherDeviceBrands') : null), [firestore]);
    const { data: otherDeviceBrands, isLoading: areOtherDeviceBrandsLoading } = useCollection<OtherDeviceBrand>(otherDeviceBrandsCollection);
    
    useEffect(() => {
        if (!isAuthLoading && !isPermissionsLoading && profile && !canManage) {
            router.push('/dashboard');
        }
    }, [profile, isAuthLoading, isPermissionsLoading, canManage, router]);
    
    const isLoading = areCameraBrandsLoading || areNvrBrandsLoading || areOtherDeviceBrandsLoading || isAuthLoading || isPermissionsLoading;

    if (isLoading || !canManage) {
        return <Skeleton className="h-screen w-full" />
    }

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/settings">
                    <ArrowLeft />
                    Back to Settings
                </Link>
            </Button>
            <Card>
                <CardHeader>
                    <CardTitle>Device Database</CardTitle>
                    <CardDescription>
                        Manage brands and models for cameras, NVRs, and other devices.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Tabs defaultValue="cameras">
                        <TabsList>
                            <TabsTrigger value="cameras">Camera Brands</TabsTrigger>
                            <TabsTrigger value="nvrs">NVR Brands</TabsTrigger>
                            <TabsTrigger value="other-devices">Other Device Brands</TabsTrigger>
                        </TabsList>
                        <TabsContent value="cameras" className="mt-4">
                            <DeviceBrandManager 
                                title="Camera Brands"
                                collectionName="cameraBrands"
                                brands={cameraBrands || []}
                            />
                        </TabsContent>
                        <TabsContent value="nvrs" className="mt-4">
                             <DeviceBrandManager 
                                title="NVR Brands"
                                collectionName="nvrBrands"
                                brands={nvrBrands || []}
                            />
                        </TabsContent>
                        <TabsContent value="other-devices" className="mt-4">
                             <DeviceBrandManager 
                                title="Other Device Brands"
                                collectionName="otherDeviceBrands"
                                brands={otherDeviceBrands || []}
                            />
                        </TabsContent>
                    </Tabs>
                </CardContent>
            </Card>
        </div>
    );
}
