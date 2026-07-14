
'use client';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useCollection, updateDocumentNonBlocking, useAuth } from '@/firebase';
import { doc, collection, writeBatch } from 'firebase/firestore';
import type { SiteDetail, Camera, NVR, OtherDevice, OtherDeviceType } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Edit, MapPin, PlusCircle, Search, Trash2, X, Columns, ArrowUp, ArrowDown, Upload, CheckCircle2, CircleAlert, HardDrive, Video, Package, Lock, Eye, Paperclip, Wifi, Ban, FolderKanban } from 'lucide-react';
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
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuCheckboxItem } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import SiteAttachments from '@/components/site-details/site-attachments';
import SiteWorkScopeList from '@/components/work-scopes/site-work-scope-list';

const SITE_DETAILS_LAST_TAB_KEY = 'siteDetailsLastTab';

const defaultNetworkDeviceTypes = ["Core Switch", "Distribution Switch", "Edge Switch", "UPS", "Rack"];

export default function SiteDetailPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const params = useParams<{ siteDetailId: string }>();
    const searchParams = useSearchParams();
    const siteDetailId = params.siteDetailId;
    const { toast } = useToast();
    const { profile } = useAuth();
    
    // States for batch actions and filtering
    const [selectedCameraIds, setSelectedCameraIds] = useState<string[]>([]);
    const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
    const [selectedNvrIds, setSelectedNvrIds] = useState<string[]>([]);
    const [showNvrBatchDeleteConfirm, setShowNvrBatchDeleteConfirm] = useState(false);
    const [selectedOtherDeviceIds, setSelectedOtherDeviceIds] = useState<string[]>([]);
    const [showOtherDeviceBatchDeleteConfirm, setShowOtherDeviceBatchDeleteConfirm] = useState(false);
    const [activeTab, setActiveTab] = useState('nvrs');

    // Firestore data fetching
    const siteDetailRef = useMemoFirebase(() => doc(firestore, 'siteDetails', siteDetailId), [firestore, siteDetailId]);
    const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

    const visibleTabs = useMemo(() => {
        if (!siteDetail) return [];
        const tabs = [];
        const isCctv = siteDetail.siteType === 'CCTV' || siteDetail.siteType === 'Both';
        const isNetworking = siteDetail.siteType === 'Networking' || siteDetail.siteType === 'Both';

        if (isCctv) {
            tabs.push({ id: 'nvrs', label: 'NVRs', icon: <HardDrive className="h-4 w-4" /> });
            tabs.push({ id: 'cameras', label: 'Cameras', icon: <Video className="h-4 w-4" /> });
        }
        if (isNetworking) {
            tabs.push({ id: 'network-devices', label: 'Network Devices', icon: <Wifi className="h-4 w-4" /> });
        }
        
        // Always allow work tracking and attachments
        tabs.push({ id: 'work-scopes', label: 'Work Scopes', icon: <FolderKanban className="h-4 w-4" /> });
        
        if (isCctv) {
            tabs.push({ id: 'other-devices', label: 'Other Devices', icon: <Package className="h-4 w-4" /> });
        }
        tabs.push({ id: 'attachments', label: 'Attachments', icon: <Paperclip className="h-4 w-4" /> });
        return tabs;
    }, [siteDetail]);

    useEffect(() => {
        if (!siteDetail) return;

        const allowedTabs = visibleTabs.map(t => t.id);
        const tabFromUrl = searchParams.get('tab');
        const lastTab = localStorage.getItem(SITE_DETAILS_LAST_TAB_KEY);

        if (tabFromUrl && allowedTabs.includes(tabFromUrl)) {
            setActiveTab(tabFromUrl);
        } else if (lastTab && allowedTabs.includes(lastTab)) {
            setActiveTab(lastTab);
        } else if (allowedTabs.length > 0) {
            // Default based on site type preference
            if (siteDetail.siteType === 'Networking' && allowedTabs.includes('network-devices')) {
                setActiveTab('network-devices');
            } else {
                setActiveTab(allowedTabs[0]);
            }
        }
    }, [searchParams, siteDetail, visibleTabs]);

    useEffect(() => {
        if (activeTab) {
            localStorage.setItem(SITE_DETAILS_LAST_TAB_KEY, activeTab);
        }
    }, [activeTab]);

    // States for camera filtering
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

    // States for sorting and column visibility
    const [cameraSortConfig, setCameraSortConfig] = useState<{ key: keyof Camera; direction: 'ascending' | 'descending' } | null>({ key: 'name', direction: 'ascending' });
    const [cameraColumnVisibility, setCameraColumnVisibility] = useState(
      profile?.dashboardSettings?.siteDetailsCameraColumns ?? {
        level: true,
        drawingNumber: false,
        brand: true,
        model: true,
        ipAddress: true,
        nvr: true,
        frameRate: false,
        bitrate: false,
        encoding: false,
        resolution: false,
        location: false,
        username: false,
        password: false
      }
    );
    const [nvrSortConfig, setNvrSortConfig] = useState<{ key: keyof NVR; direction: 'ascending' | 'descending' } | null>({ key: 'nvrNumber', direction: 'ascending' });
    const [nvrColumnVisibility, setNvrColumnVisibility] = useState(
      profile?.dashboardSettings?.siteDetailsNvrColumns ?? { totalChannels: true, model: true, firmwareVersion: true, username: false, password: false, ipAddress: true }
    );
    const [otherDeviceSortConfig, setOtherDeviceSortConfig] = useState<{ key: keyof OtherDevice; direction: 'ascending' | 'descending' } | null>({ key: 'device', direction: 'ascending' });
    const [otherDeviceColumnVisibility, setOtherDeviceColumnVisibility] = useState(
      profile?.dashboardSettings?.siteDetailsOtherDeviceColumns ?? { brand: true, model: true, firmware: true, username: false, password: false }
    );

    const camerasCollectionRef = useMemoFirebase(() => collection(siteDetailRef, 'cameras'), [siteDetailRef]);
    const { data: cameras, isLoading: areCamerasLoading } = useCollection<Camera>(camerasCollectionRef);

    const nvrsCollectionRef = useMemoFirebase(() => collection(siteDetailRef, 'nvrs'), [siteDetailRef]);
    const { data: nvrs, isLoading: areNvrsLoading } = useCollection<NVR>(nvrsCollectionRef);

    const otherDevicesCollectionRef = useMemoFirebase(() => collection(siteDetailRef, 'otherDevices'), [siteDetailRef]);
    const { data: otherDevices, isLoading: areOtherDevicesLoading } = useCollection<OtherDevice>(otherDevicesCollectionRef);

    const typesCollectionRef = useMemoFirebase(() => (firestore ? collection(firestore, 'otherDeviceTypes') : null), [firestore]);
    const { data: customTypes, isLoading: areTypesLoading } = useCollection<OtherDeviceType>(typesCollectionRef);

    const canManage = profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'staff';

    // Automatic Synchronization of Totals
    useEffect(() => {
        if (!canManage || !firestore || !nvrs || !cameras || !siteDetail || isSiteDetailLoading || areNvrsLoading || areCamerasLoading) return;

        const nvrCounts = cameras.reduce((acc, camera) => {
            if (camera.nvr) {
                acc[camera.nvr] = (acc[camera.nvr] || 0) + 1;
            }
            return acc;
        }, {} as Record<string, number>);

        nvrs.forEach(nvr => {
            const expectedCount = nvrCounts[nvr.nvrNumber] || 0;
            if (nvr.totalChannels !== expectedCount) {
                const nvrDocRef = doc(firestore, 'siteDetails', siteDetailId, 'nvrs', nvr.id);
                updateDocumentNonBlocking(nvrDocRef, { totalChannels: expectedCount });
            }
        });

        const totalCamerasAtSite = cameras.length;
        if (siteDetail.totalCameras !== totalCamerasAtSite) {
            updateDocumentNonBlocking(siteDetailRef, { 
                totalCameras: totalCamerasAtSite,
            });
        }
    }, [nvrs, cameras, siteDetail, firestore, siteDetailId, isSiteDetailLoading, areNvrsLoading, areCamerasLoading, canManage, siteDetailRef]);

    // Helper to get available options for a filter based on OTHER active filters (Cascading Facets)
    const getAvailableOptions = useCallback((field: keyof Camera, currentFilters: any) => {
        if (!cameras) return [];
        
        const filtered = cameras.filter(camera => {
            if (currentFilters.searchTerm) {
                const lower = currentFilters.searchTerm.toLowerCase();
                const matchesSearch = Object.values(camera).some(val => String(val).toLowerCase().includes(lower));
                if (!matchesSearch) return false;
            }
            if (currentFilters.drawingNumber) {
                if (!camera.drawingNumber?.toLowerCase().includes(currentFilters.drawingNumber.toLowerCase())) return false;
            }
            if (currentFilters.frameRate) {
                if (camera.frameRate !== parseInt(currentFilters.frameRate, 10)) return false;
            }

            const dropdownFields: (keyof Camera)[] = ['level', 'nvr', 'model', 'brand', 'encoding', 'resolution'];
            for (const f of dropdownFields) {
                if (f === field) continue;
                const filterValue = currentFilters[f];
                if (filterValue && camera[f] !== filterValue) return false;
            }
            return true;
        });

        return [...new Set(filtered.map(c => (c as any)[field]).filter(Boolean) as string[])].sort();
    }, [cameras]);

    const activeFilters = {
        level: levelFilter,
        nvr: nvrFilter,
        model: modelFilter,
        brand: brandFilter,
        encoding: encodingFilter,
        resolution: resolutionFilter,
        searchTerm: cameraSearchTerm,
        drawingNumber: drawingNumberFilter,
        frameRate: frameRateFilter
    };

    const dynamicLevelOptions = useMemo(() => getAvailableOptions('level', activeFilters), [getAvailableOptions, activeFilters]);
    const dynamicNvrOptions = useMemo(() => getAvailableOptions('nvr', activeFilters), [getAvailableOptions, activeFilters]);
    const dynamicModelOptions = useMemo(() => getAvailableOptions('model', activeFilters), [getAvailableOptions, activeFilters]);
    const dynamicBrandOptions = useMemo(() => getAvailableOptions('brand', activeFilters), [getAvailableOptions, activeFilters]);
    const dynamicResolutionOptions = useMemo(() => getAvailableOptions('resolution', activeFilters), [getAvailableOptions, activeFilters]);
    const dynamicEncodingOptions = useMemo(() => getAvailableOptions('encoding', activeFilters), [getAvailableOptions, activeFilters]);

    const siteHasLevelData = useMemo(() => !!cameras?.some(c => c.level), [cameras]);
    const siteHasNvrData = useMemo(() => !!cameras?.some(c => c.nvr), [cameras]);
    const siteHasBrandData = useMemo(() => !!cameras?.some(c => c.brand), [cameras]);
    const siteHasModelData = useMemo(() => !!cameras?.some(c => c.model), [cameras]);
    const siteHasEncodingData = useMemo(() => !!cameras?.some(c => c.encoding), [cameras]);
    const siteHasResolutionData = useMemo(() => !!cameras?.some(c => c.resolution), [cameras]);

    const filteredAndSortedCameras = useMemo(() => {
        let filtered = cameras || [];
        if (levelFilter) filtered = filtered.filter(camera => camera.level === levelFilter);
        if (nvrFilter) filtered = filtered.filter(camera => camera.nvr === nvrFilter);
        if (modelFilter) filtered = filtered.filter(camera => camera.model === modelFilter);
        if (brandFilter) filtered = filtered.filter(camera => camera.brand === brandFilter);
        if (encodingFilter) filtered = filtered.filter(camera => camera.encoding === encodingFilter);
        if (resolutionFilter) filtered = filtered.filter(camera => camera.resolution === resolutionFilter);
        if (drawingNumberFilter) filtered = filtered.filter(camera => camera.drawingNumber?.toLowerCase().includes(drawingNumberFilter.toLowerCase()));
        if (frameRateFilter) {
            const rate = parseInt(frameRateFilter, 10);
            if (!isNaN(rate)) filtered = filtered.filter(camera => camera.frameRate === rate);
        }
        if (cameraSearchTerm) {
            const lowercasedFilter = cameraSearchTerm.toLowerCase();
            filtered = filtered.filter(camera => Object.values(camera).some(val => String(val).toLowerCase().includes(lowercasedFilter)));
        }

        if (cameraSortConfig !== null) {
            filtered.sort((a, b) => {
                if (cameraSortConfig.key === 'ipAddress') {
                    const aIpParts = (a.ipAddress || '').split('.');
                    const bIpParts = (b.ipAddress || '').split('.');
                    const aLastOctet = parseInt(aIpParts[aIpParts.length - 1] || '0', 10);
                    const bLastOctet = parseInt(bIpParts[bIpParts.length - 1] || '0', 10);
                    if (aLastOctet < bLastOctet) return cameraSortConfig.direction === 'ascending' ? -1 : 1;
                    if (aLastOctet > bLastOctet) return cameraSortConfig.direction === 'ascending' ? 1 : -1;
                    return 0;
                }
                const aValue = a[cameraSortConfig.key] ?? '';
                const bValue = b[cameraSortConfig.key] ?? '';
                if (aValue < bValue) return cameraSortConfig.direction === 'ascending' ? -1 : 1;
                if (aValue > bValue) return cameraSortConfig.direction === 'ascending' ? 1 : -1;
                return 0;
            });
        }
        return filtered;
    }, [cameras, cameraSearchTerm, levelFilter, nvrFilter, modelFilter, brandFilter, encodingFilter, resolutionFilter, drawingNumberFilter, frameRateFilter, cameraSortConfig]);
    
    const sortedNvrs = useMemo(() => {
        let sortableItems = [...(nvrs || [])];
        if (nvrSortConfig !== null) {
            sortableItems.sort((a, b) => {
                if (nvrSortConfig.key === 'ipAddress') {
                    const aIpParts = (a.ipAddress || '').split('.');
                    const bIpParts = (b.ipAddress || '').split('.');
                    const aLastOctet = parseInt(aIpParts[aIpParts.length - 1] || '0', 10);
                    const bLastOctet = parseInt(bIpParts[bIpParts.length - 1] || '0', 10);
                    if (aLastOctet < bLastOctet) return nvrSortConfig.direction === 'ascending' ? -1 : 1;
                    if (aLastOctet > bLastOctet) return nvrSortConfig.direction === 'ascending' ? 1 : -1;
                    return 0;
                }
                const aValue = a[nvrSortConfig.key] ?? '';
                const bValue = b[nvrSortConfig.key] ?? '';
                if (aValue < bValue) return nvrSortConfig.direction === 'ascending' ? -1 : 1;
                if (aValue > bValue) return nvrSortConfig.direction === 'ascending' ? 1 : -1;
                return 0;
            });
        }
        return sortableItems;
    }, [nvrs, nvrSortConfig]);

    const sortedOtherDevices = useMemo(() => {
        let sortableItems = [...(otherDevices || [])];
        if (otherDeviceSortConfig !== null) {
            sortableItems.sort((a, b) => {
                const aValue = a[otherDeviceSortConfig.key] ?? '';
                const bValue = b[otherDeviceSortConfig.key] ?? '';
                if (aValue < bValue) return otherDeviceSortConfig.direction === 'ascending' ? -1 : 1;
                if (aValue > bValue) return otherDeviceSortConfig.direction === 'ascending' ? 1 : -1;
                return 0;
            });
        }
        return sortableItems;
    }, [otherDevices, otherDeviceSortConfig]);

    // Split Other Devices into Network and Misc using both defaults and DB categories
    const networkDevicesData = useMemo(() => {
        if (!sortedOtherDevices) return [];
        return sortedOtherDevices.filter(d => {
            const isDefaultNetwork = defaultNetworkDeviceTypes.includes(d.device);
            const isCustomNetwork = customTypes?.find(t => t.name === d.device)?.category === 'network';
            return isDefaultNetwork || isCustomNetwork;
        });
    }, [sortedOtherDevices, customTypes]);

    const miscOtherDevicesData = useMemo(() => {
        if (!sortedOtherDevices) return [];
        return sortedOtherDevices.filter(d => {
            const isDefaultNetwork = defaultNetworkDeviceTypes.includes(d.device);
            const isCustomNetwork = customTypes?.find(t => t.name === d.device)?.category === 'network';
            return !(isDefaultNetwork || isCustomNetwork);
        });
    }, [sortedOtherDevices, customTypes]);
    
    // Handlers
    const createSortHandler = (setter: Function, currentConfig: any) => (key: any) => {
        let direction: 'ascending' | 'descending' = 'ascending';
        if (currentConfig && currentConfig.key === key && currentConfig.direction === 'ascending') {
          direction = 'descending';
        }
        setter({ key, direction });
    };

    const requestCameraSort = createSortHandler(setCameraSortConfig, cameraSortConfig);
    const requestNvrSort = createSortHandler(setNvrSortConfig, nvrSortConfig);
    const requestOtherDeviceSort = createSortHandler(setOtherDeviceSortConfig, otherDeviceSortConfig);

    const getSortIndicator = (key: any, currentConfig: any) => {
        if (!currentConfig || currentConfig.key !== key) return null;
        return currentConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
    };
    
    const handleBatchDelete = async (ids: string[], collectionRef: any, successMessage: string) => {
        if (!firestore || ids.length === 0 || !collectionRef) return;
        const batch = writeBatch(firestore);
        ids.forEach(id => batch.delete(doc(collectionRef, id)));
        try {
            await batch.commit();
            toast({ title: 'Batch Delete Successful', description: `${ids.length} ${successMessage}(s) have been deleted.` });
            return true;
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Batch Delete Failed', description: error.message });
            return false;
        }
    };

    const isAnyCameraFilterActive = !!cameraSearchTerm || !!levelFilter || !!nvrFilter || !!modelFilter || !!brandFilter || !!encodingFilter || !!resolutionFilter || !!drawingNumberFilter || !!frameRateFilter;

    const handleClearFilters = () => {
        setCameraSearchTerm(''); setLevelFilter(''); setNvrFilter(''); setModelFilter(''); setBrandFilter(''); setEncodingFilter(''); setResolutionFilter(''); setDrawingNumberFilter(''); setFrameRateFilter('');
        setShowLevelFilter(false); setShowNvrFilter(false); setShowModelFilter(false); setShowBrandFilter(false); setShowEncodingFilter(false); setShowResolutionFilter(false); setShowDrawingNumberFilter(false); setShowFrameRateFilter(false);
    };

    const handleCameraColumnVisibilityChange = (key: keyof typeof cameraColumnVisibility, value: boolean) => {
        if (!profile || !firestore) return;
        const newVisibility = { ...cameraColumnVisibility, [key]: value };
        setCameraColumnVisibility(newVisibility);
        const userDocRef = doc(firestore, 'users', profile.uid);
        updateDocumentNonBlocking(userDocRef, { 'dashboardSettings.siteDetailsCameraColumns': newVisibility });
    };

    const handleNvrColumnVisibilityChange = (key: keyof typeof nvrColumnVisibility, value: boolean) => {
        if (!profile || !firestore) return;
        const newVisibility = { ...nvrColumnVisibility, [key]: value };
        setNvrColumnVisibility(newVisibility);
        const userDocRef = doc(firestore, 'users', profile.uid);
        updateDocumentNonBlocking(userDocRef, { 'dashboardSettings.siteDetailsNvrColumns': newVisibility });
    };

    const handleOtherDeviceColumnVisibilityChange = (key: keyof typeof otherDeviceColumnVisibility, value: boolean) => {
        if (!profile || !firestore) return;
        const newVisibility = { ...otherDeviceColumnVisibility, [key]: value };
        setOtherDeviceColumnVisibility(newVisibility);
        const userDocRef = doc(firestore, 'users', profile.uid);
        updateDocumentNonBlocking(userDocRef, { 'dashboardSettings.siteDetailsOtherDeviceColumns': newVisibility });
    };

    const handleDeleteWorkScopes = (workScopeIds: string[]) => {
        const newWorkScopes = (siteDetail.workScopes || []).filter(ws => !workScopeIds.includes(ws.id));
        updateDocumentNonBlocking(siteDetailRef, { workScopes: newWorkScopes });
    };

    // Selection handlers
    const handleCameraSelect = (id: string, checked: boolean) => setSelectedCameraIds((prev: string[]) => checked ? [...prev, id] : prev.filter((item: string) => item !== id));
    const handleNvrSelect = (id: string, checked: boolean) => setSelectedNvrIds((prev: string[]) => checked ? [...prev, id] : prev.filter((item: string) => item !== id));
    const handleOtherDeviceSelect = (id: string, checked: boolean) => setSelectedOtherDeviceIds((prev: string[]) => checked ? [...prev, id] : prev.filter((item: string) => item !== id));

    const handleCameraSelectAll = (checked: boolean | 'indeterminate') => setSelectedCameraIds(checked ? filteredAndSortedCameras.map(item => item.id) : []);
    const handleNvrSelectAll = (checked: boolean | 'indeterminate') => setSelectedNvrIds(checked ? sortedNvrs.map(item => item.id) : []);
    const handleOtherDeviceSelectAll = (checked: boolean | 'indeterminate') => setSelectedOtherDeviceIds(checked ? sortedOtherDevices.map(item => item.id) : []);

    const numSelectedCameras = selectedCameraIds.length;
    const allCamerasSelected = filteredAndSortedCameras.length > 0 && numSelectedCameras === filteredAndSortedCameras.length;
    const areCamerasIndeterminate = numSelectedCameras > 0 && !allCamerasSelected;

    const numSelectedNvrs = selectedNvrIds.length;
    const allNvrsSelected = sortedNvrs.length > 0 && numSelectedNvrs === sortedNvrs.length;
    const areNvrsIndeterminate = numSelectedNvrs > 0 && !allNvrsSelected;

    const numSelectedOtherDevices = selectedOtherDeviceIds.length;
    const allOtherDevicesSelected = sortedOtherDevices.length > 0 && numSelectedOtherDevices === sortedOtherDevices.length;
    const areOtherDevicesIndeterminate = numSelectedOtherDevices > 0 && !allOtherDevicesSelected;

    const isVerified = siteDetail?.verificationStatus === 'Verified';

    if (isSiteDetailLoading) {
        return <Skeleton className="h-screen w-full" />;
    }
    
    if (!siteDetail) {
        return <div>Site Detail not found.</div>;
    }

    return (
        <div>
            <Button variant="ghost" onClick={() => router.back()} className="mb-6">
                <ArrowLeft />
                Back
            </Button>
            <Card className="mb-6">
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div>
                            <div className="flex items-center gap-3">
                                <CardTitle className="font-headline text-2xl">{siteDetail.name}</CardTitle>
                                <Badge variant={siteDetail.verificationStatus === 'Verified' ? 'default' : 'secondary'} className="gap-1.5 h-6">
                                    {siteDetail.verificationStatus === 'Verified' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleAlert className="h-3.5 w-3.5" />}
                                    {siteDetail.verificationStatus || 'Unverified'}
                                </Badge>
                                <Badge variant={siteDetail.operationalStatus === 'Open' ? 'default' : 'destructive'} className="gap-1.5 h-6 uppercase font-black text-[10px]">
                                    {siteDetail.operationalStatus === 'Open' ? <CheckCircle2 className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                                    {siteDetail.operationalStatus || 'Open'}
                                </Badge>
                            </div>
                            <CardDescription className="mt-1">Details for the site with {siteDetail.clientName}.</CardDescription>
                        </div>
                        <div className="flex items-center gap-3">
                            {canManage && (
                                <Button asChild variant="outline">
                                    <Link href={`/site-details/${siteDetail.id}/group-tasks`}>
                                        <PlusCircle className="mr-2 h-4 w-4" /> Log Daily Work
                                    </Link>
                                </Button>
                            )}
                            <Button asChild variant={isVerified ? "outline" : "default"}>
                                <Link href={`/site-details/${siteDetail.id}/edit`}>
                                    {isVerified ? <Lock className="mr-2 h-4 w-4" /> : <Edit className="mr-2 h-4 w-4" />}
                                    {isVerified ? "View Locked Site" : "Edit Site Meta"}
                                </Link>
                            </Button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm pt-4">
                        <div><span className="font-semibold">Client: </span>{siteDetail.clientName}</div>
                        <div><span className="font-semibold">Project: </span>{siteDetail.projectName || 'N/A'}</div>
                        <div><span className="font-semibold">Site Type: </span>{siteDetail.siteType || 'N/A'}</div>
                        {siteDetail.siteType === 'CCTV' && siteDetail.amcType && (<div><span className="font-semibold">CCTV Type: </span>{siteDetail.amcType}</div>)}
                        {siteDetail.siteType === 'CCTV' && (<div><span className="font-semibold">Entity Status: </span><span className="capitalize">{siteDetail.entityStatus || 'N/A'}</span></div>)}
                        <div><span className="font-semibold">Address: </span>{siteDetail.address || 'N/A'}</div>
                        {siteDetail.siteType === 'CCTV' && (<>
                                {siteDetail.amcType === 'ADMCC' && <div><span className="font-semibold">Entity No: </span>{siteDetail.mccId || 'N/A'}</div>}
                                <div><span className="font-semibold">Total Cameras: </span>{siteDetail.totalCameras ?? 'N/A'}</div>
                                <div><span className="font-semibold">Total NVRs: </span>{siteDetail.totalNvrs ?? 'N/A'}</div>
                        </>)}
                        <div><span className="font-semibold">Contact Person: </span>{siteDetail.contactPerson || 'N/A'}</div>
                        <div><span className="font-semibold">Contact Phone: </span>{siteDetail.contactPhone || 'N/A'}</div>
                        {siteDetail.latitude && siteDetail.longitude && (<div>
                                <span className="font-semibold">Location: </span>
                                <a href={`https://www.google.com/maps/search/?api=1&query=${siteDetail.latitude},${siteDetail.longitude}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                                    <MapPin className="h-4 w-4" />View Map
                                </a>
                        </div>)}
                    </div>
                    {siteDetail.notes && <div className="mt-4"><p className="font-semibold">Notes:</p><p className="text-muted-foreground">{siteDetail.notes}</p></div>}
                </CardContent>
            </Card>

            <Card>
                <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <CardHeader>
                        <div className="flex justify-between items-center">
                            <TabsList className="bg-muted p-1">
                                {visibleTabs.map(tab => (
                                    <TabsTrigger key={tab.id} value={tab.id} className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                                        {tab.icon} {tab.label}
                                    </TabsTrigger>
                                ))}
                            </TabsList>
                            {!isVerified && (
                                <div className="flex items-center gap-2">
                                    {activeTab === 'nvrs' && (<Button asChild><Link href={`/site-details/${siteDetailId}/nvrs/new`}><PlusCircle className="mr-2 h-4 w-4" /> Add NVR</Link></Button>)}
                                    {activeTab === 'cameras' && (
                                        <div className="flex items-center gap-2">
                                            <Button asChild variant="outline">
                                                <Link href={`/site-details/${siteDetailId}/cameras/import`}>
                                                    <Upload className="mr-2 h-4 w-4" /> Import
                                                </Link>
                                            </Button>
                                            <Button asChild>
                                                <Link href={`/site-details/${siteDetailId}/cameras/new`}>
                                                    <PlusCircle className="mr-2 h-4 w-4" /> Add Camera
                                                </Link>
                                            </Button>
                                        </div>
                                    )}
                                    {activeTab === 'work-scopes' && (
                                        <Button asChild>
                                            <Link href={`/site-details/${siteDetailId}/work-scopes/new`}>
                                                <PlusCircle className="mr-2 h-4 w-4" /> Add Work Scope
                                            </Link>
                                        </Button>
                                    )}
                                    {activeTab === 'network-devices' && (<Button asChild><Link href={`/site-details/${siteDetailId}/other-devices/new?type=network`}><PlusCircle className="mr-2 h-4 w-4" /> Add Network Device</Link></Button>)}
                                    {activeTab === 'other-devices' && (<Button asChild><Link href={`/site-details/${siteDetailId}/other-devices/new?type=other`}><PlusCircle className="mr-2 h-4 w-4" /> Add Other Device</Link></Button>)}
                                </div>
                            )}
                        </div>
                    </CardHeader>
                    <CardContent>
                        <TabsContent value="nvrs">
                            <div className="flex items-center justify-between mb-2">
                                <div/>
                                <div className="flex items-center gap-2">
                                    {numSelectedNvrs > 0 && !isVerified && (<Button variant="destructive" size="sm" onClick={() => setShowNvrBatchDeleteConfirm(true)}><Trash2 className="mr-2 h-4 w-4" /> Delete ({numSelectedNvrs})</Button>)}
                                    <DropdownMenu>
                                    <DropdownMenuTrigger asChild><Button variant="outline"><Columns className="mr-2 h-4 w-4" /> Columns</Button></DropdownMenuTrigger>
                                    <DropdownMenuContent>
                                        {Object.entries(nvrColumnVisibility).map(([key, value]) => (
                                            <DropdownMenuCheckboxItem key={key} checked={value as boolean} onCheckedChange={(val) => handleNvrColumnVisibilityChange(key as keyof typeof nvrColumnVisibility, !!val)}>
                                                {key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}
                                            </DropdownMenuCheckboxItem>
                                        ))}
                                    </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            {areNvrsLoading ? <Skeleton className="h-48 w-full" /> : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            {!isVerified && <TableHead className="w-[50px] px-4"><Checkbox checked={allNvrsSelected ? true : (areNvrsIndeterminate ? 'indeterminate' : false)} onCheckedChange={handleNvrSelectAll} /></TableHead>}
                                            <TableHead><Button variant="ghost" className="p-0" onClick={() => requestNvrSort('nvrNumber')}>NVR Number {getSortIndicator('nvrNumber', nvrSortConfig)}</Button></TableHead>
                                            {nvrColumnVisibility.totalChannels && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestNvrSort('totalChannels')}>Total Camera Number {getSortIndicator('totalChannels', nvrSortConfig)}</Button></TableHead>}
                                            <TableHead><Button variant="ghost" className="p-0" onClick={() => requestNvrSort('brand')}>Brand {getSortIndicator('brand', nvrSortConfig)}</Button></TableHead>
                                            {nvrColumnVisibility.model && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestNvrSort('model')}>Model {getSortIndicator('model', nvrSortConfig)}</Button></TableHead>}
                                            {nvrColumnVisibility.ipAddress && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestNvrSort('ipAddress')}>IP Address {getSortIndicator('ipAddress', nvrSortConfig)}</Button></TableHead>}
                                            <TableHead>Storage</TableHead>
                                            {nvrColumnVisibility.firmwareVersion && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestNvrSort('firmwareVersion')}>Firmware {getSortIndicator('firmwareVersion', nvrSortConfig)}</Button></TableHead>}
                                            {nvrColumnVisibility.username && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestNvrSort('username')}>Username {getSortIndicator('username', nvrSortConfig)}</Button></TableHead>}
                                            {nvrColumnVisibility.password && <TableHead>Password</TableHead>}
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {sortedNvrs.length > 0 ? (sortedNvrs.map(nvr => (
                                            <TableRow key={nvr.id}>
                                                {!isVerified && <TableCell className="px-4"><Checkbox checked={selectedNvrIds.includes(nvr.id)} onCheckedChange={(checked) => handleNvrSelect(nvr.id, !!checked)} /></TableCell>}
                                                <TableCell className="font-medium">{nvr.nvrNumber}</TableCell>
                                                {nvrColumnVisibility.totalChannels && <TableCell>{nvr.totalChannels ?? '0'}</TableCell>}
                                                <TableCell>{nvr.brand || 'N/A'}</TableCell>
                                                {nvrColumnVisibility.model && <TableCell>{nvr.model || 'N/A'}</TableCell>}
                                                {nvrColumnVisibility.ipAddress && <TableCell>{nvr.ipAddress}</TableCell>}
                                                <TableCell>{nvr.hdds?.map(hdd => `${hdd.count}x${hdd.size}`).join(', ') || 'N/A'}</TableCell>
                                                {nvrColumnVisibility.firmwareVersion && <TableCell>{nvr.firmwareVersion || 'N/A'}</TableCell>}
                                                {nvrColumnVisibility.username && <TableCell>{nvr.username || 'N/A'}</TableCell>}
                                                {nvrColumnVisibility.password && <TableCell>{nvr.password || 'N/A'}</TableCell>}
                                                <TableCell className="text-right">
                                                    <Button variant="ghost" size="icon" asChild>
                                                        <Link href={`/site-details/${siteDetailId}/nvrs/${nvr.id}/edit`}>
                                                            {isVerified ? <Eye className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                                                        </Link>
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))) : (<TableRow><TableCell colSpan={11} className="text-center h-24">No NVRs added to this site yet.</TableCell></TableRow>)}
                                    </TableBody>
                                </Table>
                            )}
                        </TabsContent>
                        <TabsContent value="cameras">
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-2">
                                    <div className="relative w-full max-w-xs">
                                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                        <Input placeholder="Search cameras..." value={cameraSearchTerm} onChange={(e) => setCameraSearchTerm(e.target.value)} className="pl-8" />
                                    </div>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="outline" size="sm">
                                                <PlusCircle className="mr-2 h-4 w-4" /> Add Filter
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent>
                                            <DropdownMenuItem onSelect={() => setShowLevelFilter(true)} disabled={showLevelFilter || !siteHasLevelData}>Level</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowNvrFilter(true)} disabled={showNvrFilter || !siteHasNvrData}>NVR</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowBrandFilter(true)} disabled={showBrandFilter || !siteHasBrandData}>Brand</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowModelFilter(true)} disabled={showModelFilter || !siteHasModelData}>Model</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowEncodingFilter(true)} disabled={showEncodingFilter || !siteHasEncodingData}>Encoding</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowResolutionFilter(true)} disabled={showResolutionFilter || !siteHasResolutionData}>Resolution</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowDrawingNumberFilter(true)} disabled={showDrawingNumberFilter}>Drawing Number</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowFrameRateFilter(true)} disabled={showFrameRateFilter}>Frame Rate</DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                                <div className="flex items-center gap-2">
                                    {numSelectedCameras > 0 && !isVerified && (<Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}><Trash2 className="mr-2 h-4 w-4" /> Delete ({numSelectedCameras})</Button>)}
                                    <DropdownMenu>
                                    <DropdownMenuTrigger asChild><Button variant="outline"><Columns className="mr-2 h-4 w-4" /> Columns</Button></DropdownMenuTrigger>
                                    <DropdownMenuContent>
                                        {Object.entries(cameraColumnVisibility).map(([key, value]) => (
                                            <DropdownMenuCheckboxItem key={key} checked={value as boolean} onCheckedChange={(val) => handleCameraColumnVisibilityChange(key as keyof typeof cameraColumnVisibility, !!val)}>
                                                {key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}
                                            </DropdownMenuCheckboxItem>
                                        ))}
                                    </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap mb-4">
                                {showLevelFilter && (<div className="flex items-center gap-1 p-1 border rounded-md bg-background"><span className="text-sm font-medium text-muted-foreground pl-2">Level:</span><Select value={levelFilter} onValueChange={(value) => setLevelFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent><SelectItem value="all">Any</SelectItem>{dynamicLevelOptions.map(level => <SelectItem key={level} value={level}>{level}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowLevelFilter(false); setLevelFilter(''); }}><X className="h-4 w-4" /></Button></div>)}
                                {showNvrFilter && (<div className="flex items-center gap-1 p-1 border rounded-md bg-background"><span className="text-sm font-medium text-muted-foreground pl-2">NVR:</span><Select value={nvrFilter} onValueChange={(value) => setNvrFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent><SelectItem value="all">Any</SelectItem>{dynamicNvrOptions.map(nvr => <SelectItem key={nvr} value={nvr}>{nvr}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowNvrFilter(false); setNvrFilter(''); }}><X className="h-4 w-4" /></Button></div>)}
                                {showBrandFilter && (<div className="flex items-center gap-1 p-1 border rounded-md bg-background"><span className="text-sm font-medium text-muted-foreground pl-2">Brand:</span><Select value={brandFilter} onValueChange={(value) => setBrandFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent><SelectItem value="all">Any</SelectItem>{dynamicBrandOptions.map(brand => <SelectItem key={brand} value={brand}>{brand}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowBrandFilter(false); setBrandFilter(''); }}><X className="h-4 w-4" /></Button></div>)}
                                {showModelFilter && (<div className="flex items-center gap-1 p-1 border rounded-md bg-background"><span className="text-sm font-medium text-muted-foreground pl-2">Model:</span><Select value={modelFilter} onValueChange={(value) => setModelFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent><SelectItem value="all">Any</SelectItem>{dynamicModelOptions.map(model => <SelectItem key={model} value={model}>{model}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowModelFilter(false); setModelFilter(''); }}><X className="h-4 w-4" /></Button></div>)}
                                {showEncodingFilter && (<div className="flex items-center gap-1 p-1 border rounded-md bg-background"><span className="text-sm font-medium text-muted-foreground pl-2">Encoding:</span><Select value={encodingFilter} onValueChange={(value) => setEncodingFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent><SelectItem value="all">Any</SelectItem>{dynamicEncodingOptions.map(encoding => <SelectItem key={encoding} value={encoding}>{encoding}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowEncodingFilter(false); setEncodingFilter(''); }}><X className="h-4 w-4" /></Button></div>)}
                                {showResolutionFilter && (<div className="flex items-center gap-1 p-1 border rounded-md bg-background"><span className="text-sm font-medium text-muted-foreground pl-2">Resolution:</span><Select value={resolutionFilter} onValueChange={(value) => setResolutionFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-8 py-0"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent><SelectItem value="all">Any</SelectItem>{dynamicResolutionOptions.map(res => <SelectItem key={res} value={res}>{res}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowResolutionFilter(false); setResolutionFilter(''); }}><X className="h-4 w-4" /></Button></div>)}
                                {showDrawingNumberFilter && (<div className="flex items-center gap-1 p-1 border rounded-md bg-background"><span className="text-sm font-medium text-muted-foreground pl-2">Drawing No:</span><Input placeholder="Search..." value={drawingNumberFilter} onChange={(e) => setDrawingNumberFilter(e.target.value)} className="h-8" /><Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowDrawingNumberFilter(false); setDrawingNumberFilter(''); }}><X className="h-4 w-4" /></Button></div>)}
                                {showFrameRateFilter && (<div className="flex items-center gap-1 p-1 border rounded-md bg-background"><span className="text-sm font-medium text-muted-foreground pl-2">Frame Rate:</span><Input type="number" placeholder="e.g. 25" value={frameRateFilter} onChange={(e) => setFrameRateFilter(e.target.value)} className="h-8 w-24" /><Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setShowFrameRateFilter(false); setFrameRateFilter(''); }}><X className="h-4 w-4" /></Button></div>)}
                                {isAnyCameraFilterActive && (<Button variant="ghost" onClick={handleClearFilters}>Clear Filters</Button>)}
                            </div>
                            <CardDescription>Total cameras matching filters: {filteredAndSortedCameras.length}</CardDescription>
                            {areCamerasLoading ? <Skeleton className="h-48 w-full mt-4" /> : (
                                <Table>
                                    <TableHeader><TableRow>
                                        {!isVerified && <TableHead className="w-[50px] px-4"><Checkbox checked={allCamerasSelected ? true : (areCamerasIndeterminate ? 'indeterminate' : false)} onCheckedChange={handleCameraSelectAll} /></TableHead>}
                                        <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('name')}>Name {getSortIndicator('name', cameraSortConfig)}</Button></TableHead>
                                        {cameraColumnVisibility.level && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('level')}>Level {getSortIndicator('level', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.brand && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('brand')}>Brand {getSortIndicator('brand', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.model && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('model')}>Model {getSortIndicator('model', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.drawingNumber && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('drawingNumber')}>Drawing No. {getSortIndicator('drawingNumber', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.ipAddress && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('ipAddress')}>IP Address {getSortIndicator('ipAddress', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.nvr && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('nvr')}>NVR {getSortIndicator('nvr', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.frameRate && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('frameRate')}>Frame Rate {getSortIndicator('frameRate', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.bitrate && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('bitrate')}>Bitrate (kbps) {getSortIndicator('bitrate', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.encoding && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('encoding')}>Encoding {getSortIndicator('encoding', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.resolution && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('resolution')}>Resolution {getSortIndicator('resolution', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.location && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('location')}>Location {getSortIndicator('location', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.username && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestCameraSort('username')}>Username {getSortIndicator('username', cameraSortConfig)}</Button></TableHead>}
                                        {cameraColumnVisibility.password && <TableHead>Password</TableHead>}
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow></TableHeader>
                                    <TableBody>{filteredAndSortedCameras.length > 0 ? (filteredAndSortedCameras.map(camera => (
                                        <TableRow key={camera.id}>
                                            {!isVerified && <TableCell className="px-4"><Checkbox checked={selectedCameraIds.includes(camera.id)} onCheckedChange={(checked) => handleCameraSelect(camera.id, !!checked)} /></TableCell>}
                                            <TableCell className="font-medium">{camera.name}</TableCell>
                                            {cameraColumnVisibility.level && <TableCell>{camera.level || 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.brand && <TableCell>{camera.brand || 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.model && <TableCell>{camera.model || 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.drawingNumber && <TableCell>{camera.drawingNumber || 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.ipAddress && <TableCell>{camera.ipAddress}</TableCell>}
                                            {cameraColumnVisibility.nvr && <TableCell>{camera.nvr || 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.frameRate && <TableCell>{camera.frameRate ?? 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.bitrate && <TableCell>{camera.bitrate ?? 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.encoding && <TableCell>{camera.encoding || 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.resolution && <TableCell>{camera.resolution?.split('(')[0].trim() || 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.location && <TableCell>{camera.location || 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.username && <TableCell>{camera.username || 'N/A'}</TableCell>}
                                            {cameraColumnVisibility.password && <TableCell>{camera.password || 'N/A'}</TableCell>}
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="icon" asChild>
                                                    <Link href={`/site-details/${siteDetailId}/cameras/${camera.id}/edit`}>
                                                        {isVerified ? <Eye className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                                                    </Link>
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))) : (<TableRow><TableCell colSpan={17} className="text-center h-24">{isAnyCameraFilterActive ? "No cameras match your filters." : "No cameras added to this site yet."}</TableCell></TableRow>)}
                                    </TableBody>
                                </Table>
                            )}
                        </TabsContent>
                        <TabsContent value="work-scopes">
                             <SiteWorkScopeList 
                                siteDetail={siteDetail}
                                onDeleteWorkScopes={handleDeleteWorkScopes}
                                canManage={canManage}
                             />
                        </TabsContent>
                        <TabsContent value="network-devices">
                            <div className="flex items-center justify-between mb-2">
                                <div/>
                                <div className="flex items-center gap-2">
                                    {numSelectedOtherDevices > 0 && !isVerified && (<Button variant="destructive" size="sm" onClick={() => setShowOtherDeviceBatchDeleteConfirm(true)}><Trash2 className="mr-2 h-4 w-4" /> Delete ({numSelectedOtherDevices})</Button>)}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild><Button variant="outline"><Columns className="mr-2 h-4 w-4" /> Columns</Button></DropdownMenuTrigger>
                                        <DropdownMenuContent>
                                            {Object.entries(otherDeviceColumnVisibility).map(([key, value]) => (
                                                <DropdownMenuCheckboxItem key={key} checked={value as boolean} onCheckedChange={(val) => handleOtherDeviceColumnVisibilityChange(key as keyof typeof otherDeviceColumnVisibility, !!val)}>
                                                    {key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}
                                                </DropdownMenuCheckboxItem>
                                            ))}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            {areOtherDevicesLoading ? <Skeleton className="h-48 w-full" /> : (
                                <Table>
                                    <TableHeader><TableRow>
                                        {!isVerified && <TableHead className="w-[50px] px-4"><Checkbox checked={allOtherDevicesSelected ? true : (areOtherDevicesIndeterminate ? 'indeterminate' : false)} onCheckedChange={handleOtherDeviceSelectAll}/></TableHead>}
                                        <TableHead><Button variant="ghost" className="p-0" onClick={() => requestOtherDeviceSort('device')}>Device {getSortIndicator('device', otherDeviceSortConfig)}</Button></TableHead>
                                        {otherDeviceColumnVisibility.brand && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestOtherDeviceSort('brand')}>Brand {getSortIndicator('brand', otherDeviceSortConfig)}</Button></TableHead>}
                                        <TableHead><Button variant="ghost" className="p-0" onClick={() => requestOtherDeviceSort('quantity')}>Quantity {getSortIndicator('quantity', otherDeviceSortConfig)}</Button></TableHead>
                                        {otherDeviceColumnVisibility.model && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestOtherDeviceSort('model')}>Model {getSortIndicator('model', otherDeviceSortConfig)}</Button></TableHead>}
                                        {otherDeviceColumnVisibility.firmware && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestOtherDeviceSort('firmware')}>Firmware/Size {getSortIndicator('firmware', otherDeviceSortConfig)}</Button></TableHead>}
                                        {otherDeviceColumnVisibility.username && <TableHead>Username</TableHead>}
                                        {otherDeviceColumnVisibility.password && <TableHead>Password</TableHead>}
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow></TableHeader>
                                    <TableBody>{networkDevicesData.length > 0 ? (networkDevicesData.map(device => (
                                        <TableRow key={device.id}>
                                            {!isVerified && <TableCell className="px-4"><Checkbox checked={selectedOtherDeviceIds.includes(device.id)} onCheckedChange={(checked) => handleOtherDeviceSelect(device.id, !!checked)} /></TableCell>}
                                            <TableCell className="font-medium">{device.device}</TableCell>
                                            {otherDeviceColumnVisibility.brand && <TableCell>{device.brand || 'N/A'}</TableCell>}
                                            <TableCell>{device.quantity ?? 'N/A'}</TableCell>
                                            {otherDeviceColumnVisibility.model && <TableCell>{device.model || 'N/A'}</TableCell>}
                                            {otherDeviceColumnVisibility.firmware && <TableCell>{device.device === 'Rack' && device.firmware ? `${device.firmware}U` : device.device === 'Screen' && device.firmware ? `${device.firmware}"` : device.firmware || 'N/A'}</TableCell>}
                                            {otherDeviceColumnVisibility.username && <TableCell>{device.username || 'N/A'}</TableCell>}
                                            {otherDeviceColumnVisibility.password && <TableCell>{device.password || 'N/A'}</TableCell>}
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="icon" asChild>
                                                    <Link href={`/site-details/${siteDetailId}/other-devices/${device.id}/edit`}>
                                                        {isVerified ? <Eye className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                                                    </Link>
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))) : (<TableRow><TableCell colSpan={9} className="text-center h-24">No network devices found.</TableCell></TableRow>)}</TableBody>
                                </Table>
                            )}
                        </TabsContent>
                        <TabsContent value="other-devices">
                           <div className="flex items-center justify-between mb-2">
                                <div/>
                                <div className="flex items-center gap-2">
                                    {numSelectedOtherDevices > 0 && !isVerified && (<Button variant="destructive" size="sm" onClick={() => setShowOtherDeviceBatchDeleteConfirm(true)}><Trash2 className="mr-2 h-4 w-4" /> Delete ({numSelectedOtherDevices})</Button>)}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild><Button variant="outline"><Columns className="mr-2 h-4 w-4" /> Columns</Button></DropdownMenuTrigger>
                                        <DropdownMenuContent>
                                            {Object.entries(otherDeviceColumnVisibility).map(([key, value]) => (
                                                <DropdownMenuCheckboxItem key={key} checked={value as boolean} onCheckedChange={(val) => handleOtherDeviceColumnVisibilityChange(key as keyof typeof otherDeviceColumnVisibility, !!val)}>
                                                    {key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}
                                                </DropdownMenuCheckboxItem>
                                            ))}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            {areOtherDevicesLoading ? <Skeleton className="h-48 w-full" /> : (
                                <Table>
                                    <TableHeader><TableRow>
                                        {!isVerified && <TableHead className="w-[50px] px-4"><Checkbox checked={allOtherDevicesSelected ? true : (areOtherDevicesIndeterminate ? 'indeterminate' : false)} onCheckedChange={handleOtherDeviceSelectAll}/></TableHead>}
                                        <TableHead><Button variant="ghost" className="p-0" onClick={() => requestOtherDeviceSort('device')}>Device {getSortIndicator('device', otherDeviceSortConfig)}</Button></TableHead>
                                        {otherDeviceColumnVisibility.brand && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestOtherDeviceSort('brand')}>Brand {getSortIndicator('brand', otherDeviceSortConfig)}</Button></TableHead>}
                                        <TableHead><Button variant="ghost" className="p-0" onClick={() => requestOtherDeviceSort('quantity')}>Quantity {getSortIndicator('quantity', otherDeviceSortConfig)}</Button></TableHead>
                                        {otherDeviceColumnVisibility.model && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestOtherDeviceSort('model')}>Model {getSortIndicator('model', otherDeviceSortConfig)}</Button></TableHead>}
                                        {otherDeviceColumnVisibility.firmware && <TableHead><Button variant="ghost" className="p-0" onClick={() => requestOtherDeviceSort('firmware')}>Firmware/Size {getSortIndicator('firmware', otherDeviceSortConfig)}</Button></TableHead>}
                                        {otherDeviceColumnVisibility.username && <TableHead>Username</TableHead>}
                                        {otherDeviceColumnVisibility.password && <TableHead>Password</TableHead>}
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow></TableHeader>
                                    <TableBody>{miscOtherDevicesData.length > 0 ? (miscOtherDevicesData.map(device => (
                                        <TableRow key={device.id}>
                                            {!isVerified && <TableCell className="px-4"><Checkbox checked={selectedOtherDeviceIds.includes(device.id)} onCheckedChange={(checked) => handleOtherDeviceSelect(device.id, !!checked)} /></TableCell>}
                                            <TableCell className="font-medium">{device.device}</TableCell>
                                            {otherDeviceColumnVisibility.brand && <TableCell>{device.brand || 'N/A'}</TableCell>}
                                            <TableCell>{device.quantity ?? 'N/A'}</TableCell>
                                            {otherDeviceColumnVisibility.model && <TableCell>{device.model || 'N/A'}</TableCell>}
                                            {otherDeviceColumnVisibility.firmware && <TableCell>{device.device === 'Rack' && device.firmware ? `${device.firmware}U` : device.device === 'Screen' && device.firmware ? `${device.firmware}"` : device.firmware || 'N/A'}</TableCell>}
                                            {otherDeviceColumnVisibility.username && <TableCell>{device.username || 'N/A'}</TableCell>}
                                            {otherDeviceColumnVisibility.password && <TableCell>{device.password || 'N/A'}</TableCell>}
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="icon" asChild>
                                                    <Link href={`/site-details/${siteDetailId}/other-devices/${device.id}/edit`}>
                                                        {isVerified ? <Eye className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                                                    </Link>
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))) : (<TableRow><TableCell colSpan={9} className="text-center h-24">No miscellaneous devices found.</TableCell></TableRow>)}</TableBody>
                                </Table>
                            )}
                        </TabsContent>
                        <TabsContent value="attachments">
                            <SiteAttachments siteDetail={siteDetail} canManage={canManage} />
                        </TabsContent>
                    </CardContent>
                </Tabs>
            </Card>

            <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete {numSelectedCameras} camera(s). This action cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={async () => {if(await handleBatchDelete(selectedCameraIds, camerasCollectionRef, "camera")) setSelectedCameraIds([])}} className={buttonVariants({ variant: "destructive" })}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
            <AlertDialog open={showNvrBatchDeleteConfirm} onOpenChange={setShowNvrBatchDeleteConfirm}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete {numSelectedNvrs} NVR(s). This action cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={async () => {if(await handleBatchDelete(selectedNvrIds, nvrsCollectionRef, "NVR")) setSelectedNvrIds([])}} className={buttonVariants({ variant: "destructive" })}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
            <AlertDialog open={showOtherDeviceBatchDeleteConfirm} onOpenChange={setShowOtherDeviceBatchDeleteConfirm}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete {numSelectedOtherDevices} device(s). This action cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={async () => {if(await handleBatchDelete(selectedOtherDeviceIds, otherDevicesCollectionRef, "device")) setSelectedOtherDeviceIds([])}} className={buttonVariants({ variant: "destructive" })}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
        </div>
    )
}
