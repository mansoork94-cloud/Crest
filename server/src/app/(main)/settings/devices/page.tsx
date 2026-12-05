'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Database } from 'lucide-react';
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
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-24 w-full rounded-2xl" />
                <Skeleton className="h-96 w-full rounded-xl" />
            </div>
        );
    }

    const totalBrands = (cameraBrands?.length || 0) + (nvrBrands?.length || 0) + (otherDeviceBrands?.length || 0);

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title="Device Brand & Model Catalog"
                subtitle="Manage brands and models for cameras, NVRs, and other ELV devices."
                badge={`${totalBrands} Brands`}
                icon={<Database className="h-5 w-5" />}
                actions={
                    <Button
                        variant="outline"
                        asChild
                        className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
                    >
                        <Link href="/settings">
                            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                            Back to Settings
                        </Link>
                    </Button>
                }
            />
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <Tabs defaultValue="cameras">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <CardTitle className="text-base font-bold text-[#2e5b3e]">Device Database</CardTitle>
                                <CardDescription className="text-xs text-gray-500">
                                    Configure standardized hardware brands and models used across site surveys.
                                </CardDescription>
                            </div>
                            <TabsList className="bg-gray-100/70 p-1 rounded-xl border border-gray-200/50 h-9.5 w-full sm:w-auto justify-start overflow-x-auto">
                                <TabsTrigger
                                    value="cameras"
                                    className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 transition-all"
                                >
                                    Camera Brands
                                </TabsTrigger>
                                <TabsTrigger
                                    value="nvrs"
                                    className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 transition-all"
                                >
                                    NVR Brands
                                </TabsTrigger>
                                <TabsTrigger
                                    value="other-devices"
                                    className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 transition-all"
                                >
                                    Other Device Brands
                                </TabsTrigger>
                            </TabsList>
                        </div>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-5">
                        <TabsContent value="cameras" className="m-0">
                            <DeviceBrandManager 
                                title="Camera Brands"
                                collectionName="cameraBrands"
                                brands={cameraBrands || []}
                            />
                        </TabsContent>
                        <TabsContent value="nvrs" className="m-0">
                             <DeviceBrandManager 
                                title="NVR Brands"
                                collectionName="nvrBrands"
                                brands={nvrBrands || []}
                            />
                        </TabsContent>
                        <TabsContent value="other-devices" className="m-0">
                             <DeviceBrandManager 
                                title="Other Device Brands"
                                collectionName="otherDeviceBrands"
                                brands={otherDeviceBrands || []}
                            />
                        </TabsContent>
                    </CardContent>
                </Tabs>
            </Card>
        </div>
    );
}
