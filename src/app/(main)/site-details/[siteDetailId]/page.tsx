'use client';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection, writeBatch } from 'firebase/firestore';
import type { SiteDetail, Camera, NVR, OtherDevice } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Edit, MapPin, PlusCircle, Search, Trash2, X } from 'lucide-react';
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
import { useState, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';

const cameraLevels = ["Identification", "Recognition", "Detection", "Vehicle view", "Client purpose"];
const encodingOptions = ["H264", "H264+", "H265", "H265+"];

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

    const [cameraSearchTerm, setCameraSearchTerm] = useState('');
    const [levelFilter, setLevelFilter] = useState('');
    const [nvrFilter, setNvrFilter] = useState('');
    const [modelFilter, setModelFilter] = useState('');
    const [brandFilter, setBrandFilter] = useState('');
    const [encodingFilter, setEncodingFilter] = useState('');
    const [resolutionFilter, setResolutionFilter] = useState('');
    const [drawingNumberFilter, setDrawingNumberFilter] = useState('');
    const [frameRateFilter, setFrameRateFilter] = useState('');

    const [showLevelFilter, setShowLevelFilter] = useState(false);
    const [showNvrFilter, setShowNvrFilter] = useState(false);
    const [showModelFilter, setShowModelFilter] = useState(false);
    const [showBrandFilter, setShowBrandFilter] = useState(false);
    const [showEncodingFilter, setShowEncodingFilter] = useState(false);
    const [showResolutionFilter, setShowResolutionFilter] = useState(false);
    const [showDrawingNumberFilter, setShowDrawingNumberFilter] = useState(false);
    const [showFrameRateFilter, setShowFrameRateFilter] = useState(false);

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

    const nvrOptions = useMemo(() => {
        if (!siteDetail?.totalNvrs || siteDetail.totalNvrs <= 0) {
            return [];
        }
        return Array.from({ length: siteDetail.totalNvrs }, (_, i) => `NVR${(i + 1).toString().padStart(2, '0')}`);
    }, [siteDetail?.totalNvrs]);

    const cameraModels = useMemo(() => {
        if (!cameras) return [];
        const models = cameras.map(camera => camera.model).filter((model): model is string => !!model);
        return [...new Set(models)];
    }, [cameras]);
    
    const cameraBrands = useMemo(() => {
        if (!cameras) return [];
        const brands = cameras.map(camera => camera.brand).filter((brand): brand is string => !!brand);
        return [...new Set(brands)];
    }, [cameras]);

    const cameraResolutions = useMemo(() => {
        if (!cameras) return [];
        const resolutions = cameras.map(camera => camera.resolution).filter((res): res is string => !!res);
        return [...new Set(resolutions)];
    }, [cameras]);

    const filteredCameras = useMemo(() => {
        if (!cameras) return [];
        let filtered = cameras;

        if (levelFilter) {
            filtered = filtered.filter(camera => camera.level === levelFilter);
        }
        if (nvrFilter) {
            filtered = filtered.filter(camera => camera.nvr === nvrFilter);
        }
        if (modelFilter) {
            filtered = filtered.filter(camera => camera.model === modelFilter);
        }
        if (brandFilter) {
            filtered = filtered.filter(camera => camera.brand === brandFilter);
        }
        if (encodingFilter) {
            filtered = filtered.filter(camera => camera.encoding === encodingFilter);
        }
        if (resolutionFilter) {
            filtered = filtered.filter(camera => camera.resolution === resolutionFilter);
        }
        if (drawingNumberFilter) {
            filtered = filtered.filter(camera => camera.drawingNumber?.toLowerCase().includes(drawingNumberFilter.toLowerCase()));
        }
        if (frameRateFilter) {
            const rate = parseInt(frameRateFilter, 10);
            if (!isNaN(rate)) {
                filtered = filtered.filter(camera => camera.frameRate === rate);
            }
        }
        if (cameraSearchTerm) {
            const lowercasedFilter = cameraSearchTerm.toLowerCase();
            filtered = filtered.filter(camera => 
                camera.name.toLowerCase().includes(lowercasedFilter) ||
                (camera.brand || '').toLowerCase().includes(lowercasedFilter) ||
                (camera.model || '').toLowerCase().includes(lowercasedFilter) ||
                camera.ipAddress.toLowerCase().includes(lowercasedFilter) ||
                (camera.location || '').toLowerCase().includes(lowercasedFilter)
            );
        }
        return filtered;
    }, [cameras, cameraSearchTerm, levelFilter, nvrFilter, modelFilter, brandFilter, encodingFilter, resolutionFilter, drawingNumberFilter, frameRateFilter]);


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
            setSelectedCameraIds(filteredCameras?.map(c => c.id) || []);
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
    const allSelected = filteredCameras && filteredCameras.length > 0 && numSelected === filteredCameras.length;
    const isIndeterminate = numSelected > 0 && numSelected < (filteredCameras?.length || 0);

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

    const isAnyCameraFilterActive = !!cameraSearchTerm || !!levelFilter || !!nvrFilter || !!modelFilter || !!brandFilter || !!encodingFilter || !!resolutionFilter || !!drawingNumberFilter || !!frameRateFilter;

    const handleClearFilters = () => {
        setCameraSearchTerm('');
        setLevelFilter('');
        setNvrFilter('');
        setModelFilter('');
        setBrandFilter('');
        setEncodingFilter('');
        setResolutionFilter('');
        setDrawingNumberFilter('');
        setFrameRateFilter('');
        
        setShowLevelFilter(false);
        setShowNvrFilter(false);
        setShowModelFilter(false);
        setShowBrandFilter(false);
        setShowEncodingFilter(false);
        setShowResolutionFilter(false);
        setShowDrawingNumberFilter(false);
        setShowFrameRateFilter(false);
    };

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
                                                <TableHead className="hidden lg:table-cell">Total Channels</TableHead>
                                                <TableHead className="hidden md:table-cell">Brand</TableHead>
                                                <TableHead className="hidden md:table-cell">Model</TableHead>
                                                <TableHead>IP Address</TableHead>
                                                <TableHead className="hidden lg:table-cell">Storage</TableHead>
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
                                                        <TableCell className="hidden lg:table-cell">{nvr.totalChannels ?? 'N/A'}</TableCell>
                                                        <TableCell className="hidden md:table-cell">{nvr.brand || 'N/A'}</TableCell>
                                                        <TableCell className="hidden md:table-cell">{nvr.model || 'N/A'}</TableCell>
                                                        <TableCell>{nvr.ipAddress}</TableCell>
                                                        <TableCell className="hidden lg:table-cell">
                                                            {nvr.hdds && nvr.hdds.length > 0
                                                                ? nvr.hdds.map(hdd => `${hdd.count} x ${hdd.size}`).join(', ')
                                                                : 'N/A'
                                                            }
                                                        </TableCell>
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
                                                    <TableCell colSpan={8} className="text-center h-24">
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
                                <div className="flex items-center justify-between mb-4">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <div className="relative w-full max-w-xs">
                                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                      <Input
                                        placeholder="Search cameras..."
                                        value={cameraSearchTerm}
                                        onChange={(e) => setCameraSearchTerm(e.target.value)}
                                        className="pl-8"
                                      />
                                    </div>
                                    
                                    {showLevelFilter && (
                                        <div className="flex items-center gap-1 p-1 border rounded-md bg-background">
                                            <span className="text-sm font-medium text-muted-foreground pl-2">Level:</span>
                                            <Select value={levelFilter} onValueChange={(value) => setLevelFilter(value === 'all' ? '' : value)}>
                                                <SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0">
                                                    <SelectValue placeholder="Any" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">Any</SelectItem>
                                                    {cameraLevels.map(level => <SelectItem key={level} value={level}>{level}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowLevelFilter(false); setLevelFilter(''); }}>
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    )}

                                    {showNvrFilter && (
                                        <div className="flex items-center gap-1 p-1 border rounded-md bg-background">
                                            <span className="text-sm font-medium text-muted-foreground pl-2">NVR:</span>
                                            <Select value={nvrFilter} onValueChange={(value) => setNvrFilter(value === 'all' ? '' : value)} disabled={nvrOptions.length === 0}>
                                                <SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0">
                                                    <SelectValue placeholder="Any" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">Any</SelectItem>
                                                    {nvrOptions.map(nvr => <SelectItem key={nvr} value={nvr}>{nvr}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowNvrFilter(false); setNvrFilter(''); }}>
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    )}
                                    
                                    {showBrandFilter && (
                                        <div className="flex items-center gap-1 p-1 border rounded-md bg-background">
                                            <span className="text-sm font-medium text-muted-foreground pl-2">Brand:</span>
                                            <Select value={brandFilter} onValueChange={(value) => setBrandFilter(value === 'all' ? '' : value)}>
                                                <SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0">
                                                    <SelectValue placeholder="Any" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">Any</SelectItem>
                                                    {cameraBrands.map(brand => <SelectItem key={brand} value={brand}>{brand}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowBrandFilter(false); setBrandFilter(''); }}>
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    )}

                                    {showModelFilter && (
                                        <div className="flex items-center gap-1 p-1 border rounded-md bg-background">
                                            <span className="text-sm font-medium text-muted-foreground pl-2">Model:</span>
                                            <Select value={modelFilter} onValueChange={(value) => setModelFilter(value === 'all' ? '' : value)}>
                                                <SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0">
                                                    <SelectValue placeholder="Any" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">Any</SelectItem>
                                                    {cameraModels.map(model => <SelectItem key={model} value={model}>{model}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowModelFilter(false); setModelFilter(''); }}>
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    )}

                                    {showEncodingFilter && (
                                        <div className="flex items-center gap-1 p-1 border rounded-md bg-background">
                                            <span className="text-sm font-medium text-muted-foreground pl-2">Encoding:</span>
                                            <Select value={encodingFilter} onValueChange={(value) => setEncodingFilter(value === 'all' ? '' : value)}>
                                                <SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0">
                                                    <SelectValue placeholder="Any" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">Any</SelectItem>
                                                    {encodingOptions.map(encoding => <SelectItem key={encoding} value={encoding}>{encoding}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowEncodingFilter(false); setEncodingFilter(''); }}>
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    )}

                                    {showResolutionFilter && (
                                        <div className="flex items-center gap-1 p-1 border rounded-md bg-background">
                                            <span className="text-sm font-medium text-muted-foreground pl-2">Resolution:</span>
                                            <Select value={resolutionFilter} onValueChange={(value) => setResolutionFilter(value === 'all' ? '' : value)}>
                                                <SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0">
                                                    <SelectValue placeholder="Any" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">Any</SelectItem>
                                                    {cameraResolutions.map(res => <SelectItem key={res} value={res}>{res}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowResolutionFilter(false); setResolutionFilter(''); }}>
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    )}
                                    {showDrawingNumberFilter && (
                                        <div className="flex items-center gap-1 p-1 border rounded-md bg-background">
                                            <span className="text-sm font-medium text-muted-foreground pl-2">Drawing No:</span>
                                            <Input
                                                placeholder="Search..."
                                                value={drawingNumberFilter}
                                                onChange={(e) => setDrawingNumberFilter(e.target.value)}
                                                className="h-8"
                                            />
                                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowDrawingNumberFilter(false); setDrawingNumberFilter(''); }}>
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    )}
                                    {showFrameRateFilter && (
                                        <div className="flex items-center gap-1 p-1 border rounded-md bg-background">
                                            <span className="text-sm font-medium text-muted-foreground pl-2">Frame Rate:</span>
                                            <Input
                                                type="number"
                                                placeholder="e.g. 25"
                                                value={frameRateFilter}
                                                onChange={(e) => setFrameRateFilter(e.target.value)}
                                                className="h-8 w-24"
                                            />
                                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowFrameRateFilter(false); setFrameRateFilter(''); }}>
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    )}

                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button variant="outline" size="sm">
                                          <PlusCircle className="mr-2 h-4 w-4" />
                                          Add Filter
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent>
                                        <DropdownMenuItem onSelect={() => setShowLevelFilter(true)} disabled={showLevelFilter}>Level</DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setShowNvrFilter(true)} disabled={showNvrFilter}>NVR</DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setShowBrandFilter(true)} disabled={showBrandFilter}>Brand</DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setShowModelFilter(true)} disabled={showModelFilter}>Model</DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setShowEncodingFilter(true)} disabled={showEncodingFilter}>Encoding</DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setShowResolutionFilter(true)} disabled={showResolutionFilter}>Resolution</DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setShowDrawingNumberFilter(true)} disabled={showDrawingNumberFilter}>Drawing Number</DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setShowFrameRateFilter(true)} disabled={showFrameRateFilter}>Frame Rate</DropdownMenuItem>
                                      </DropdownMenuContent>
                                    </DropdownMenu>

                                    {isAnyCameraFilterActive && (
                                        <Button variant="ghost" onClick={handleClearFilters}>Clear Filters</Button>
                                    )}
                                  </div>
                                  {numSelected > 0 && (
                                      <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                                          <Trash2 className="mr-2 h-4 w-4" />
                                          Delete {numSelected} Camera(s)
                                      </Button>
                                  )}
                                </div>
                                <CardDescription>Total cameras matching filters: {filteredCameras.length}</CardDescription>
                                {areCamerasLoading ? (
                                    <Skeleton className="h-48 w-full mt-4" />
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
                                                <TableHead className="hidden md:table-cell">Brand</TableHead>
                                                <TableHead className="hidden lg:table-cell">Model</TableHead>
                                                <TableHead className="hidden lg:table-cell">Drawing No.</TableHead>
                                                <TableHead className="hidden lg:table-cell">Frame Rate</TableHead>
                                                <TableHead>IP Address</TableHead>
                                                <TableHead className="hidden md:table-cell">Location</TableHead>
                                                <TableHead className="hidden lg:table-cell">Encoding</TableHead>
                                                <TableHead className="hidden lg:table-cell">Resolution</TableHead>
                                                <TableHead className="text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredCameras && filteredCameras.length > 0 ? (
                                                filteredCameras.map(camera => (
                                                    <TableRow key={camera.id}>
                                                        <TableCell className="px-4">
                                                            <Checkbox
                                                                checked={selectedCameraIds.includes(camera.id)}
                                                                onCheckedChange={(checked) => handleSelect(camera.id, !!checked)}
                                                            />
                                                        </TableCell>
                                                        <TableCell className="font-medium">{camera.name}</TableCell>
                                                        <TableCell className="hidden md:table-cell">{camera.brand || 'N/A'}</TableCell>
                                                        <TableCell className="hidden lg:table-cell">{camera.model || 'N/A'}</TableCell>
                                                        <TableCell className="hidden lg:table-cell">{camera.drawingNumber || 'N/A'}</TableCell>
                                                        <TableCell className="hidden lg:table-cell">{camera.frameRate ?? 'N/A'}</TableCell>
                                                        <TableCell>{camera.ipAddress}</TableCell>
                                                        <TableCell className="hidden md:table-cell">{camera.location || 'N/A'}</TableCell>
                                                        <TableCell className="hidden lg:table-cell">{camera.encoding || 'N/A'}</TableCell>
                                                        <TableCell className="hidden lg:table-cell">{camera.resolution || 'N/A'}</TableCell>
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
                                                    <TableCell colSpan={11} className="text-center h-24">
                                                        {isAnyCameraFilterActive ? "No cameras match your filters." : "No cameras added to this site yet."}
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
                                            <TableHead className="hidden md:table-cell">Brand</TableHead>
                                            <TableHead>Quantity</TableHead>
                                            <TableHead className="hidden lg:table-cell">Model</TableHead>
                                            <TableHead className="hidden md:table-cell">Firmware/Size</TableHead>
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
                                                    <TableCell className="hidden md:table-cell">{device.brand || 'N/A'}</TableCell>
                                                    <TableCell>{device.quantity ?? 'N/A'}</TableCell>
                                                    <TableCell className="hidden lg:table-cell">{device.model || 'N/A'}</TableCell>
                                                    <TableCell className="hidden md:table-cell">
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
