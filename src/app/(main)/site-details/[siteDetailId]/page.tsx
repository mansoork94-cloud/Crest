'use client';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection, writeBatch } from 'firebase/firestore';
import type { SiteDetail, Camera, NVR, OtherDevice } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Edit, MapPin, PlusCircle, Trash2 } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function SiteDetailPage() {
    const firestore = useFirestore();
    const params = useParams<{ siteDetailId: string }>();
    const siteDetailId = params.siteDetailId;
    const { toast } = useToast();
    const [selectedCameraIds, setSelectedCameraIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
    const [selectedNvrIds, setSelectedNvrIds] = useState<string[]>([]);
    const [showNvrBatchDeleteConfirm, setShowNvrBatchDeleteConfirm] = useState(false);
    const [selectedOtherDeviceIds, setSelectedOtherDeviceIds] = useState<string[]>([]);
    const [showOtherDeviceBatchDeleteConfirm, setShowOtherDeviceBatchDeleteConfirm] = useState(false);
    const [activeTab, setActiveTab] = useState('nvrs');

    const siteDetailRef = useMemoFirebase(() => {
        if (!firestore || !siteDetailId) return null;
        return doc(firestore, 'siteDetails', siteDetailId);
    }, [firestore, siteDetailId]);
    const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

    const camerasCollectionRef = useMemoFirebase(() => {
        if (!siteDetailRef) return null;
        return collection(siteDetailRef, 'cameras');
    }, [siteDetailRef]);
    const { data: cameras, isLoading: areCamerasLoading } = useCollection<Camera>(camerasCollectionRef);

    const nvrsCollectionRef = useMemoFirebase(() => {
        if (!siteDetailRef) return null;
        return collection(siteDetailRef, 'nvrs');
    }, [siteDetailRef]);
    const { data: nvrs, isLoading: areNvrsLoading } = useCollection<NVR>(nvrsCollectionRef);

    const otherDevicesCollectionRef = useMemoFirebase(() => {
        if (!siteDetailRef) return null;
        return collection(siteDetailRef, 'otherDevices');
    }, [siteDetailRef]);
    const { data: otherDevices, isLoading: areOtherDevicesLoading } = useCollection<OtherDevice>(otherDevicesCollectionRef);

    const handleBatchDelete = async () => {
        if (!firestore || selectedCameraIds.length === 0 || !camerasCollectionRef) return;

        const batch = writeBatch(firestore);
        selectedCameraIds.forEach(id => {
            const docRef = doc(camerasCollectionRef, id);
            batch.delete(docRef);
        });

        try {
            await batch.commit();
            toast({
                title: 'Batch Delete Successful',
                description: `${selectedCameraIds.length} camera(s) have been deleted.`
            });
            setSelectedCameraIds([]);
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Batch Delete Failed',
                description: error.message,
            });
        }
        setShowBatchDeleteConfirm(false);
    };

    const handleNvrBatchDelete = async () => {
        if (!firestore || selectedNvrIds.length === 0 || !nvrsCollectionRef) return;

        const batch = writeBatch(firestore);
        selectedNvrIds.forEach(id => {
            const docRef = doc(nvrsCollectionRef, id);
            batch.delete(docRef);
        });

        try {
            await batch.commit();
            toast({
                title: 'Batch Delete Successful',
                description: `${selectedNvrIds.length} NVR(s) have been deleted.`
            });
            setSelectedNvrIds([]);
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Batch Delete Failed',
                description: error.message,
            });
        }
        setShowNvrBatchDeleteConfirm(false);
    };
    
    const handleOtherDeviceBatchDelete = async () => {
        if (!firestore || selectedOtherDeviceIds.length === 0 || !otherDevicesCollectionRef) return;

        const batch = writeBatch(firestore);
        selectedOtherDeviceIds.forEach(id => {
            const docRef = doc(otherDevicesCollectionRef, id);
            batch.delete(docRef);
        });

        try {
            await batch.commit();
            toast({
                title: 'Batch Delete Successful',
                description: `${selectedOtherDeviceIds.length} device(s) have been deleted.`
            });
            setSelectedOtherDeviceIds([]);
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Batch Delete Failed',
                description: error.message,
            });
        }
        setShowOtherDeviceBatchDeleteConfirm(false);
    };

    const handleSelectAll = (checked: boolean | 'indeterminate') => {
        if (checked) {
            setSelectedCameraIds(cameras?.map(c => c.id) || []);
        } else {
            setSelectedCameraIds([]);
        }
    };
    
    const handleSelect = (id: string, checked: boolean) => {
        setSelectedCameraIds(prev => 
            checked ? [...prev, id] : prev.filter(item => item !== id)
        );
    };
    
    const numSelected = selectedCameraIds.length;
    const allSelected = cameras && cameras.length > 0 && numSelected === cameras.length;
    const isIndeterminate = numSelected > 0 && numSelected < (cameras?.length || 0);

    const handleNvrSelectAll = (checked: boolean | 'indeterminate') => {
        if (checked) {
            setSelectedNvrIds(nvrs?.map(n => n.id) || []);
        } else {
            setSelectedNvrIds([]);
        }
    };
    
    const handleNvrSelect = (id: string, checked: boolean) => {
        setSelectedNvrIds(prev => 
            checked ? [...prev, id] : prev.filter(item => item !== id)
        );
    };
    
    const numNvrSelected = selectedNvrIds.length;
    const allNvrSelected = nvrs && nvrs.length > 0 && numNvrSelected === nvrs.length;
    const isNvrIndeterminate = numNvrSelected > 0 && numNvrSelected < (nvrs?.length || 0);
    
    const handleOtherDeviceSelectAll = (checked: boolean | 'indeterminate') => {
        if (checked) {
            setSelectedOtherDeviceIds(otherDevices?.map(d => d.id) || []);
        } else {
            setSelectedOtherDeviceIds([]);
        }
    };

    const handleOtherDeviceSelect = (id: string, checked: boolean) => {
        setSelectedOtherDeviceIds(prev =>
            checked ? [...prev, id] : prev.filter(item => item !== id)
        );
    };

    const numOtherDeviceSelected = selectedOtherDeviceIds.length;
    const allOtherDeviceSelected = otherDevices && otherDevices.length > 0 && numOtherDeviceSelected === otherDevices.length;
    const isOtherDeviceIndeterminate = numOtherDeviceSelected > 0 && numOtherDeviceSelected < (otherDevices?.length || 0);

    if (isSiteDetailLoading) {
        return (
            <div>
                <Skeleton className="h-8 w-36 mb-6" />
                <Card>
                    <CardHeader>
                        <Skeleton className="h-7 w-48" />
                        <Skeleton className="h-4 w-64 mt-2" />
                    </CardHeader>
                    <CardContent className="space-y-6 pt-6">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-48 w-full" />
                    </CardContent>
                </Card>
            </div>
        );
    }
    
    if (!siteDetail) {
        return <div>Site Detail not found.</div>;
    }

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/site-details">
                    <ArrowLeft />
                    Back to Site Details
                </Link>
            </Button>
            <Card className="mb-6">
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div>
                            <CardTitle className="font-headline text-2xl">{siteDetail.name}</CardTitle>
                            <CardDescription>
                                Details for the site with {siteDetail.clientName}.
                            </CardDescription>
                        </div>
                        <Button asChild>
                            <Link href={`/site-details/${siteDetail.id}/edit`}>
                                <Edit className="mr-2 h-4 w-4" /> Edit
                            </Link>
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm pt-4">
                        <div><span className="font-semibold">Client: </span>{siteDetail.clientName}</div>
                        <div><span className="font-semibold">Project: </span>{siteDetail.projectName || 'N/A'}</div>
                        <div><span className="font-semibold">Site Type: </span>{siteDetail.siteType || 'N/A'}</div>
                        {siteDetail.siteType === 'CCTV' && siteDetail.amcType && (
                            <div><span className="font-semibold">CCTV Type: </span>{siteDetail.amcType}</div>
                        )}
                        <div><span className="font-semibold">Address: </span>{siteDetail.address || 'N/A'}</div>
                        {siteDetail.siteType === 'CCTV' && (
                            <>
                                {siteDetail.amcType === 'ADMCC' && <div><span className="font-semibold">MCC ID: </span>{siteDetail.mccId || 'N/A'}</div>}
                                <div><span className="font-semibold">Total Cameras: </span>{siteDetail.totalCameras ?? 'N/A'}</div>
                                <div><span className="font-semibold">Total NVRs: </span>{siteDetail.totalNvrs ?? 'N/A'}</div>
                            </>
                        )}
                        <div><span className="font-semibold">Contact Person: </span>{siteDetail.contactPerson || 'N/A'}</div>
                        <div><span className="font-semibold">Contact Phone: </span>{siteDetail.contactPhone || 'N/A'}</div>
                        {siteDetail.latitude && siteDetail.longitude && (
                             <div>
                                <span className="font-semibold">Location: </span>
                                <a
                                    href={`https://www.google.com/maps/search/?api=1&query=${siteDetail.latitude},${siteDetail.longitude}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-primary hover:underline"
                                >
                                    <MapPin className="h-4 w-4" />
                                    View Map
                                </a>
                            </div>
                        )}
                    </div>
                    {siteDetail.notes && <div className="mt-4"><p className="font-semibold">Notes:</p><p className="text-muted-foreground">{siteDetail.notes}</p></div>}
                </CardContent>
            </Card>

            <Card>
                <Tabs defaultValue="nvrs" onValueChange={setActiveTab}>
                    <CardHeader>
                        <div className="flex justify-between items-center">
                            <TabsList>
                                <TabsTrigger value="nvrs">NVRs</TabsTrigger>
                                <TabsTrigger value="cameras">Cameras</TabsTrigger>
                                <TabsTrigger value="other-devices">Other Devices</TabsTrigger>
                            </TabsList>
                            <div className="flex items-center gap-2">
                                {activeTab === 'nvrs' && (
                                     siteDetail.siteType === 'CCTV' ? (
                                        <Button asChild>
                                            <Link href={`/site-details/${siteDetailId}/nvrs/new`}>
                                                <PlusCircle className="mr-2 h-4 w-4" /> Add NVR
                                            </Link>
                                        </Button>
                                    ) : (
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger>
                                                    <Button disabled>
                                                        <PlusCircle className="mr-2 h-4 w-4" /> Add NVR
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p>Set Site Type to "CCTV" to add NVRs.</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    )
                                )}
                                {activeTab === 'cameras' && (
                                     siteDetail.siteType === 'CCTV' ? (
                                        <Button asChild>
                                            <Link href={`/site-details/${siteDetailId}/cameras/new`}>
                                                <PlusCircle className="mr-2 h-4 w-4" /> Add Camera
                                            </Link>
                                        </Button>
                                    ) : (
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger>
                                                    <Button disabled>
                                                        <PlusCircle className="mr-2 h-4 w-4" /> Add Camera
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p>Set Site Type to "CCTV" to add cameras.</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    )
                                )}
                                {activeTab === 'other-devices' && (
                                     <Button asChild>
                                        <Link href={`/site-details/${siteDetailId}/other-devices/new`}>
                                            <PlusCircle className="mr-2 h-4 w-4" /> Add Device
                                        </Link>
                                    </Button>
                                )}
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <TabsContent value="nvrs">
                            {siteDetail.siteType === 'CCTV' ? (
                                <>
                                {numNvrSelected > 0 && (
                                    <div className="flex items-center justify-end mb-2">
                                        <Button variant="destructive" size="sm" onClick={() => setShowNvrBatchDeleteConfirm(true)}>
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            Delete {numNvrSelected} NVR(s)
                                        </Button>
                                    </div>
                                )}
                                {areNvrsLoading ? (
                                    <Skeleton className="h-48 w-full" />
                                ) : (
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="w-[50px] px-4">
                                                    <Checkbox
                                                        checked={allNvrSelected ? true : (isNvrIndeterminate ? 'indeterminate' : false)}
                                                        onCheckedChange={handleNvrSelectAll}
                                                        aria-label="Select all NVRs"
                                                    />
                                                </TableHead>
                                                <TableHead>NVR Number</TableHead>
                                                <TableHead>Total Channels</TableHead>
                                                <TableHead>Brand</TableHead>
                                                <TableHead>Model</TableHead>
                                                <TableHead>IP Address</TableHead>
                                                <TableHead>HDD Count</TableHead>
                                                <TableHead>HDD Size</TableHead>
                                                <TableHead className="text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {nvrs && nvrs.length > 0 ? (
                                                nvrs.map(nvr => (
                                                    <TableRow key={nvr.id}>
                                                        <TableCell className="px-4">
                                                            <Checkbox
                                                                checked={selectedNvrIds.includes(nvr.id)}
                                                                onCheckedChange={(checked) => handleNvrSelect(nvr.id, !!checked)}
                                                            />
                                                        </TableCell>
                                                        <TableCell className="font-medium">{nvr.nvrNumber}</TableCell>
                                                        <TableCell>{nvr.totalChannels ?? 'N/A'}</TableCell>
                                                        <TableCell>{nvr.brand || 'N/A'}</TableCell>
                                                        <TableCell>{nvr.model || 'N/A'}</TableCell>
                                                        <TableCell>{nvr.ipAddress}</TableCell>
                                                        <TableCell>{nvr.hddCount ?? 'N/A'}</TableCell>
                                                        <TableCell>{nvr.hddSize || 'N/A'}</TableCell>
                                                        <TableCell className="text-right">
                                                            <Button variant="ghost" size="icon" asChild>
                                                                <Link href={`/site-details/${siteDetailId}/nvrs/${nvr.id}/edit`}>
                                                                    <Edit className="h-4 w-4" />
                                                                </Link>
                                                            </Button>
                                                        </TableCell>
                                                    </TableRow>
                                                ))
                                            ) : (
                                                <TableRow>
                                                    <TableCell colSpan={9} className="text-center h-24">
                                                        No NVRs added to this site yet.
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                )}
                                </>
                            ) : (
                                <div className="text-center py-10">
                                    <p className="text-muted-foreground">
                                        NVR management is only available for sites with type "CCTV".
                                    </p>
                                </div>
                            )}
                        </TabsContent>
                        <TabsContent value="cameras">
                             {siteDetail.siteType === 'CCTV' ? (
                                <>
                                {numSelected > 0 && (
                                    <div className="flex items-center justify-end mb-2">
                                        <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            Delete {numSelected} Camera(s)
                                        </Button>
                                    </div>
                                )}
                                {areCamerasLoading ? (
                                    <Skeleton className="h-48 w-full" />
                                ) : (
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="w-[50px] px-4">
                                                    <Checkbox
                                                        checked={allSelected ? true : (isIndeterminate ? 'indeterminate' : false)}
                                                        onCheckedChange={handleSelectAll}
                                                        aria-label="Select all cameras"
                                                    />
                                                </TableHead>
                                                <TableHead>Name</TableHead>
                                                <TableHead>Brand</TableHead>
                                                <TableHead>Model</TableHead>
                                                <TableHead>IP Address</TableHead>
                                                <TableHead>Location</TableHead>
                                                <TableHead className="text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {cameras && cameras.length > 0 ? (
                                                cameras.map(camera => (
                                                    <TableRow key={camera.id}>
                                                        <TableCell className="px-4">
                                                            <Checkbox
                                                                checked={selectedCameraIds.includes(camera.id)}
                                                                onCheckedChange={(checked) => handleSelect(camera.id, !!checked)}
                                                            />
                                                        </TableCell>
                                                        <TableCell className="font-medium">{camera.name}</TableCell>
                                                        <TableCell>{camera.brand || 'N/A'}</TableCell>
                                                        <TableCell>{camera.model || 'N/A'}</TableCell>
                                                        <TableCell>{camera.ipAddress}</TableCell>
                                                        <TableCell>{camera.location || 'N/A'}</TableCell>
                                                        <TableCell className="text-right">
                                                            <Button variant="ghost" size="icon" asChild>
                                                                <Link href={`/site-details/${siteDetailId}/cameras/${camera.id}/edit`}>
                                                                    <Edit className="h-4 w-4" />
                                                                </Link>
                                                            </Button>
                                                        </TableCell>
                                                    </TableRow>
                                                ))
                                            ) : (
                                                <TableRow>
                                                    <TableCell colSpan={7} className="text-center h-24">
                                                        No cameras added to this site yet.
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                )}
                                </>
                            ) : (
                                <div className="text-center py-10">
                                    <p className="text-muted-foreground">
                                        Camera management is only available for sites with type "CCTV".
                                    </p>
                                    <Button variant="link" asChild className="mt-2">
                                        <Link href={`/site-details/${siteDetail.id}/edit`}>Edit site to change type</Link>
                                    </Button>
                                </div>
                            )}
                        </TabsContent>
                        <TabsContent value="other-devices">
                           {numOtherDeviceSelected > 0 && (
                                <div className="flex items-center justify-end mb-2">
                                    <Button variant="destructive" size="sm" onClick={() => setShowOtherDeviceBatchDeleteConfirm(true)}>
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        Delete {numOtherDeviceSelected} Device(s)
                                    </Button>
                                </div>
                            )}
                            {areOtherDevicesLoading ? (
                                <Skeleton className="h-48 w-full" />
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-[50px] px-4">
                                                <Checkbox
                                                    checked={allOtherDeviceSelected ? true : (isOtherDeviceIndeterminate ? 'indeterminate' : false)}
                                                    onCheckedChange={handleOtherDeviceSelectAll}
                                                    aria-label="Select all other devices"
                                                />
                                            </TableHead>
                                            <TableHead>Device</TableHead>
                                            <TableHead>Brand</TableHead>
                                            <TableHead>Quantity</TableHead>
                                            <TableHead>Model</TableHead>
                                            <TableHead>Firmware/Size</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {otherDevices && otherDevices.length > 0 ? (
                                            otherDevices.map(device => (
                                                <TableRow key={device.id}>
                                                    <TableCell className="px-4">
                                                        <Checkbox
                                                            checked={selectedOtherDeviceIds.includes(device.id)}
                                                            onCheckedChange={(checked) => handleOtherDeviceSelect(device.id, !!checked)}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="font-medium">{device.device}</TableCell>
                                                    <TableCell>{device.brand || 'N/A'}</TableCell>
                                                    <TableCell>{device.quantity ?? 'N/A'}</TableCell>
                                                    <TableCell>{device.model || 'N/A'}</TableCell>
                                                    <TableCell>
                                                      {
                                                        device.device === 'Rack' && device.firmware 
                                                          ? `${device.firmware}U` 
                                                          : device.device === 'Screen' && device.firmware
                                                          ? `${device.firmware}"`
                                                          : device.firmware || 'N/A'
                                                      }
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Button variant="ghost" size="icon" asChild>
                                                            <Link href={`/site-details/${siteDetailId}/other-devices/${device.id}/edit`}>
                                                                <Edit className="h-4 w-4" />
                                                            </Link>
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        ) : (
                                            <TableRow>
                                                <TableCell colSpan={7} className="text-center h-24">
                                                    No other devices added to this site yet.
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            )}
                        </TabsContent>
                    </CardContent>
                </Tabs>
            </Card>

            <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete {numSelected} camera(s). This action cannot be undone.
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
            <AlertDialog open={showNvrBatchDeleteConfirm} onOpenChange={setShowNvrBatchDeleteConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete {numNvrSelected} NVR(s). This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleNvrBatchDelete} className={buttonVariants({ variant: "destructive" })}>
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <AlertDialog open={showOtherDeviceBatchDeleteConfirm} onOpenChange={setShowOtherDeviceBatchDeleteConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete {numOtherDeviceSelected} device(s). This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleOtherDeviceBatchDelete} className={buttonVariants({ variant: "destructive" })}>
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
