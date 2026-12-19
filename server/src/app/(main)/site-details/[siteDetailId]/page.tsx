'use client';

import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useCollection, updateDocumentNonBlocking, useAuth, extractPath } from '@/firebase';
import { doc, collection } from 'firebase/firestore';
import { apiDeleteDoc } from '@/lib/api-mutations';
import type { SiteDetail, Camera, NVR, OtherDevice, OtherDeviceType } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Edit, MapPin, Plus, PlusCircle, Search, Trash2, X, Columns, ArrowUp, ArrowDown, Upload, Download, Loader2, CheckCircle2, CircleAlert, HardDrive, Video, Package, Lock, Eye, Paperclip, Wifi, Ban, FolderKanban, Building2, Compass, Layers, ShieldCheck, Filter } from 'lucide-react';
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
import { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuCheckboxItem } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import SiteAttachments from '@/components/site-details/site-attachments';
import { AddNvrDialog } from '@/components/site-details/add-nvr-dialog';
import { AddCameraDialog } from '@/components/site-details/add-camera-dialog';
import { AddOtherDeviceDialog } from '@/components/site-details/add-other-device-dialog';
import { SiteDetailFormDialog } from '@/components/site-details/site-detail-form-dialog';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';

const SITE_DETAILS_LAST_TAB_KEY = 'siteDetailsLastTab';

const defaultNetworkDeviceTypes = ["Core Switch", "Distribution Switch", "Edge Switch", "UPS", "Rack"];

function SiteDetailContent() {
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
    const [showEditSiteDialog, setShowEditSiteDialog] = useState(false);

    // Firestore data fetching
    const siteDetailRef = useMemoFirebase(() => doc(firestore, 'siteDetails', siteDetailId), [firestore, siteDetailId]);
    const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

    const visibleTabs = useMemo(() => {
        if (!siteDetail) return [];
        const tabs = [];
        const isCctv = siteDetail.siteType === 'CCTV' || siteDetail.siteType === 'Both';
        const isNetworking = siteDetail.siteType === 'Networking' || siteDetail.siteType === 'Both';

        if (isCctv) {
            tabs.push({ id: 'nvrs', label: 'NVRs', icon: <HardDrive className="h-3.5 w-3.5" /> });
            tabs.push({ id: 'cameras', label: 'Cameras', icon: <Video className="h-3.5 w-3.5" /> });
        }
        if (isNetworking) {
            tabs.push({ id: 'network-devices', label: 'Network Devices', icon: <Wifi className="h-3.5 w-3.5" /> });
        }

        if (isCctv) {
            tabs.push({ id: 'other-devices', label: 'Other Devices', icon: <Package className="h-3.5 w-3.5" /> });
        }
        tabs.push({ id: 'attachments', label: 'Attachments', icon: <Paperclip className="h-3.5 w-3.5" /> });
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
    const [cameraColumnVisibility, setCameraColumnVisibility] = useState<Record<string, boolean>>(() => ({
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
      password: false,
      ...(profile?.dashboardSettings?.siteDetailsCameraColumns || {})
    }));
    const [nvrSortConfig, setNvrSortConfig] = useState<{ key: keyof NVR; direction: 'ascending' | 'descending' } | null>({ key: 'nvrNumber', direction: 'ascending' });
    const [nvrColumnVisibility, setNvrColumnVisibility] = useState<Record<string, boolean>>(() => ({
      brand: true,
      totalChannels: true,
      model: true,
      firmwareVersion: true,
      username: false,
      password: false,
      ipAddress: true,
      ...(profile?.dashboardSettings?.siteDetailsNvrColumns || {})
    }));
    const [otherDeviceSortConfig, setOtherDeviceSortConfig] = useState<{ key: keyof OtherDevice; direction: 'ascending' | 'descending' } | null>({ key: 'device', direction: 'ascending' });
    const [otherDeviceColumnVisibility, setOtherDeviceColumnVisibility] = useState<{ brand: boolean; model: boolean; firmware: boolean; username: boolean; password: boolean }>(() => ({
      brand: true,
      model: true,
      firmware: true,
      username: false,
      password: false,
      ...(profile?.dashboardSettings?.siteDetailsOtherDeviceColumns || {})
    }));

    const camerasCollectionRef = useMemoFirebase(() => collection(siteDetailRef, 'cameras'), [siteDetailRef]);
    const { data: cameras, isLoading: areCamerasLoading } = useCollection<Camera>(camerasCollectionRef);

    const nvrsCollectionRef = useMemoFirebase(() => collection(siteDetailRef, 'nvrs'), [siteDetailRef]);
    const { data: nvrs, isLoading: areNvrsLoading } = useCollection<NVR>(nvrsCollectionRef);

    const otherDevicesCollectionRef = useMemoFirebase(() => collection(siteDetailRef, 'otherDevices'), [siteDetailRef]);
    const { data: otherDevices, isLoading: areOtherDevicesLoading } = useCollection<OtherDevice>(otherDevicesCollectionRef);

    const typesCollectionRef = useMemoFirebase(() => (firestore ? collection(firestore, 'otherDeviceTypes') : null), [firestore]);
    const { data: customTypes, isLoading: areTypesLoading } = useCollection<OtherDeviceType>(typesCollectionRef);

    const canManage = profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'office-staff' || profile?.role === 'project staff';

    const nvrCameraCounts = useMemo(() => {
        if (!cameras) return {} as Record<string, number>;
        return cameras.reduce((acc, camera) => {
            if (camera.nvr) {
                acc[camera.nvr] = (acc[camera.nvr] || 0) + 1;
            }
            return acc;
        }, {} as Record<string, number>);
    }, [cameras]);

    // Automatic Synchronization of Site Total Cameras
    useEffect(() => {
        if (!canManage || !siteDetail || isSiteDetailLoading || areCamerasLoading || !cameras) return;

        const totalCamerasAtSite = cameras.length;
        if (siteDetail.totalCameras !== totalCamerasAtSite) {
            updateDocumentNonBlocking(siteDetailRef, { 
                totalCameras: totalCamerasAtSite,
            });
        }
    }, [cameras, siteDetail, isSiteDetailLoading, areCamerasLoading, canManage, siteDetailRef]);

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
        return currentConfig.direction === 'ascending' ? <ArrowUp className="ml-1 h-3 w-3 inline" /> : <ArrowDown className="ml-1 h-3 w-3 inline" />;
    };
    
    const handleBatchDelete = async (ids: string[], collectionRef: any, successMessage: string) => {
        if (ids.length === 0 || !collectionRef) return false;
        const colPath = extractPath(collectionRef);
        if (!colPath) return false;
        try {
            await Promise.all(ids.map(id => apiDeleteDoc(`${colPath}/${id}`)));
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
    const [showAddNvrDialog, setShowAddNvrDialog] = useState(false);
    const [editingNvr, setEditingNvr] = useState<NVR | null>(null);
    const [showAddCameraDialog, setShowAddCameraDialog] = useState(false);
    const [editingCamera, setEditingCamera] = useState<Camera | null>(null);
    const [addDeviceMode, setAddDeviceMode] = useState<'network' | 'other' | null>(null);
    const [editingDevice, setEditingDevice] = useState<OtherDevice | null>(null);
    const [importingMode, setImportingMode] = useState<'nvrs' | 'cameras' | null>(null);
    const nvrExcelInputRef = useRef<HTMLInputElement | null>(null);
    const cameraExcelInputRef = useRef<HTMLInputElement | null>(null);

    const handleDirectExcelImport = async (
        mode: 'nvrs' | 'cameras',
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!/\.(xlsx|xls)$/i.test(file.name)) {
            toast({
                variant: 'destructive',
                title: 'Excel File Required',
                description: 'Only Excel files (.xlsx or .xls) are supported. Use Download Template first if needed.',
            });
            e.target.value = '';
            return;
        }

        setImportingMode(mode);
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('mode', mode);

            const parseRes = await fetch('/api/site-details/import', {
                method: 'POST',
                body: fd,
            });
            const parseJson = await parseRes.json().catch(() => ({}));
            if (!parseRes.ok) {
                throw new Error(parseJson?.error || 'Could not parse the selected Excel file.');
            }

            const parsedItems = mode === 'nvrs'
                ? (Array.isArray(parseJson?.nvrs) ? parseJson.nvrs : [])
                : (Array.isArray(parseJson?.cameras) ? parseJson.cameras : []);

            if (parsedItems.length === 0) {
                toast({
                    variant: 'destructive',
                    title: mode === 'nvrs' ? 'No NVRs Found' : 'No Cameras Found',
                    description:
                        mode === 'nvrs'
                            ? 'No NVR rows detected in this Excel file. Please use the NVR Excel template.'
                            : 'No camera rows detected in this Excel file. Please use the Camera Excel template.',
                });
                return;
            }

            const commitRes = await fetch('/api/site-details/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'commit',
                    targetSiteDetailId: siteDetailId,
                    sites: [
                        {
                            name: siteDetail?.name || 'Site',
                            clientName: siteDetail?.clientName || '',
                            nvrs: mode === 'nvrs' ? parsedItems : [],
                            cameras: mode === 'cameras' ? parsedItems : [],
                            otherDevices: [],
                        },
                    ],
                }),
            });
            const commitJson = await commitRes.json().catch(() => ({}));
            if (!commitRes.ok) {
                throw new Error(commitJson?.error || `Failed to import ${mode}.`);
            }

            const importedCount =
                mode === 'nvrs'
                    ? (commitJson?.importedNvrs ?? parsedItems.length)
                    : (commitJson?.importedCameras ?? parsedItems.length);
            const skippedCount = Math.max(0, parsedItems.length - importedCount);

            if (typeof window !== 'undefined') {
                window.dispatchEvent(
                    new CustomEvent('db-mutation', {
                        detail: { path: `siteDetails/${siteDetailId}/${mode}`, action: 'add' },
                    })
                );
                window.dispatchEvent(
                    new CustomEvent('db-mutation', {
                        detail: { path: `siteDetails/${siteDetailId}`, action: 'update' },
                    })
                );
            }

            if (importedCount === 0) {
                toast({
                    variant: 'destructive',
                    title: 'Import Skipped',
                    description: `All ${parsedItems.length} ${mode === 'nvrs' ? 'NVR' : 'camera'}(s) in ${file.name} already exist at this site.`,
                });
            } else {
                const label = mode === 'nvrs' ? 'NVR' : 'camera';
                const skippedNote = skippedCount > 0 ? ` (${skippedCount} duplicate${skippedCount === 1 ? '' : 's'} skipped)` : '';
                toast({
                    title: mode === 'nvrs' ? 'NVRs Imported' : 'Cameras Imported',
                    description: `Imported ${importedCount} ${label}${importedCount === 1 ? '' : 's'} from ${file.name}${skippedNote}.`,
                });
            }
        } catch (err: any) {
            toast({
                variant: 'destructive',
                title: 'Excel Import Failed',
                description: err?.message || 'Could not import Excel file.',
            });
        } finally {
            setImportingMode(null);
            e.target.value = '';
        }
    };

    const handleDownloadExcelTemplate = async (template: 'nvrs-xlsx' | 'cameras-xlsx', filename: string) => {
        try {
            const res = await fetch(`/api/site-details/import?template=${template}`);
            if (!res.ok) throw new Error('Failed to download Excel template');
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        } catch (err: any) {
            toast({
                variant: 'destructive',
                title: 'Template Download Failed',
                description: err?.message || 'Could not download Excel template.',
            });
        }
    };

    if (isSiteDetailLoading) {
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-8 w-32 rounded-lg" />
                <Skeleton className="h-48 w-full rounded-xl" />
                <Skeleton className="h-64 w-full rounded-xl" />
            </div>
        );
    }
    
    if (!siteDetail) {
        return <div className="p-6 text-center text-xs text-gray-500">Site Detail not found.</div>;
    }

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            {/* Hero Header */}
            <PageHeroBanner
                title={siteDetail.name}
                subtitle={`Technical site details & equipment inventory for ${siteDetail.clientName}.`}
                badge={[siteDetail.siteType, siteDetail.verificationStatus || 'Unverified', siteDetail.operationalStatus || 'Open'].filter(Boolean).join(' • ')}
                icon={<Building2 className="h-5 w-5" />}
                actions={
                    <>
                        <Button
                            variant="outline"
                            onClick={() => router.back()}
                            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Back
                        </Button>
                        <Button
                            type="button"
                            onClick={() => setShowEditSiteDialog(true)}
                            className="bg-white text-[#1d442d] hover:bg-emerald-50 rounded-xl h-9 px-4 text-xs font-bold shadow-xs transition-all"
                        >
                            {isVerified ? <Lock className="mr-1.5 h-3.5 w-3.5 text-rose-600" /> : <Edit className="mr-1.5 h-3.5 w-3.5" />}
                            {isVerified ? "View Locked Site" : "Edit Site Meta"}
                        </Button>
                    </>
                }
            />

            {/* KPI Summary Grid */}
            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Total Cameras"
                    value={cameras?.length ?? siteDetail.totalCameras ?? 0}
                    icon={<Video className="h-4.5 w-4.5" />}
                />
                <MatrixKpiCard
                    label="Total NVRs"
                    value={nvrs?.length ?? siteDetail.totalNvrs ?? 0}
                    icon={<HardDrive className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-blue-50 text-blue-600"
                />
                <MatrixKpiCard
                    label="Other Devices"
                    value={otherDevices?.length ?? 0}
                    icon={<Package className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-indigo-50 text-indigo-600"
                    valueClassName="text-indigo-700"
                />
                <MatrixKpiCard
                    label="Verification"
                    value={siteDetail.verificationStatus || 'Unverified'}
                    icon={isVerified ? <ShieldCheck className="h-4.5 w-4.5" /> : <CircleAlert className="h-4.5 w-4.5" />}
                    iconBgClassName={isVerified ? "bg-[#edf6f0] text-[#2e5b3e]" : "bg-amber-50 text-amber-600"}
                    valueClassName={isVerified ? "text-[#2e5b3e]" : "text-amber-700"}
                />
            </MatrixKpiGrid>

            {/* Site Metadata Card */}
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="p-1.5 rounded-lg bg-[#edf6f0] text-[#2e5b3e]">
                                <Layers className="h-4 w-4" />
                            </div>
                            <div>
                                <CardTitle className="text-sm font-bold text-gray-900">Site Metadata &amp; Configuration</CardTitle>
                                <CardDescription className="text-xs text-gray-500">
                                    Client assignment, operational status, and location details
                                </CardDescription>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                                isVerified 
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}>
                                {isVerified ? <CheckCircle2 className="h-3 w-3" /> : <CircleAlert className="h-3 w-3" />}
                                {siteDetail.verificationStatus || 'Unverified'}
                            </span>
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                                siteDetail.operationalStatus === 'Open' 
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}>
                                {siteDetail.operationalStatus === 'Open' ? <CheckCircle2 className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                                {siteDetail.operationalStatus || 'Open'}
                            </span>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-5 sm:p-6">
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 text-xs">
                        <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">Client</span>
                            <span className="font-semibold text-gray-900">{siteDetail.clientName}</span>
                        </div>
                        <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">Project</span>
                            <span className="font-semibold text-gray-900">{siteDetail.projectName || 'N/A'}</span>
                        </div>
                        <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">Site Type</span>
                            <span className="font-semibold text-gray-900">{siteDetail.siteType || 'N/A'}</span>
                        </div>
                        {siteDetail.siteType === 'CCTV' && siteDetail.amcType && (
                            <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">CCTV Type</span>
                                <span className="font-semibold text-gray-900">{siteDetail.amcType}</span>
                            </div>
                        )}
                        {siteDetail.siteType === 'CCTV' && (
                            <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">Entity Status</span>
                                <span className="font-semibold text-gray-900 capitalize">{siteDetail.entityStatus || 'N/A'}</span>
                            </div>
                        )}
                        <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">Address</span>
                            <span className="font-semibold text-gray-900 truncate block">{siteDetail.address || 'N/A'}</span>
                        </div>
                        {siteDetail.siteType === 'CCTV' && (<>
                            {siteDetail.amcType === 'ADMCC' && (
                                <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">Entity No</span>
                                    <span className="font-semibold text-gray-900">{siteDetail.mccId || 'N/A'}</span>
                                </div>
                            )}
                            <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">Total Cameras</span>
                                <span className="font-semibold text-[#52ab76]">{siteDetail.totalCameras ?? 'N/A'}</span>
                            </div>
                            <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">Total NVRs</span>
                                <span className="font-semibold text-[#52ab76]">{siteDetail.totalNvrs ?? 'N/A'}</span>
                            </div>
                        </>)}
                        <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">On-site Contact</span>
                            <span className="font-semibold text-gray-900">{siteDetail.contactPerson || 'N/A'}</span>
                        </div>
                        <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">Contact Phone</span>
                            <span className="font-semibold text-gray-900">{siteDetail.contactPhone || 'N/A'}</span>
                        </div>
                        {siteDetail.latitude && siteDetail.longitude && (
                            <div className="bg-emerald-50/40 p-3 rounded-lg border border-emerald-100/60">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">Map Geolocation</span>
                                <a href={`https://www.google.com/maps/search/?api=1&query=${siteDetail.latitude},${siteDetail.longitude}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#52ab76] hover:underline font-semibold">
                                    <Compass className="h-3.5 w-3.5" />View Map Location
                                </a>
                            </div>
                        )}
                    </div>

                    {siteDetail.notes && (
                        <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-100">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 block mb-1">Site Notes:</span>
                            <p className="text-xs text-gray-700 whitespace-pre-line">{siteDetail.notes}</p>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Equipment Tabs & Management Card */}
            <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                            <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50 w-full sm:w-auto overflow-x-auto justify-start">
                                {visibleTabs.map(tab => (
                                    <TabsTrigger key={tab.id} value={tab.id} className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 gap-1.5 transition-all">
                                        {tab.icon} {tab.label}
                                    </TabsTrigger>
                                ))}
                            </TabsList>
                            {!isVerified && (
                                <div className="flex items-center gap-2 self-end sm:self-auto">
                                    {activeTab === 'nvrs' && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            <input
                                                ref={nvrExcelInputRef}
                                                type="file"
                                                accept=".xlsx,.xls"
                                                onChange={(e) => handleDirectExcelImport('nvrs', e)}
                                                className="hidden"
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() => handleDownloadExcelTemplate('nvrs-xlsx', 'crest-nvrs-template.xlsx')}
                                                className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 hover:text-[#1d442d] rounded-lg"
                                            >
                                                <Download className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" /> Download Template
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={importingMode !== null}
                                                onClick={() => nvrExcelInputRef.current?.click()}
                                                className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 hover:text-[#1d442d] rounded-lg"
                                            >
                                                {importingMode === 'nvrs' ? (
                                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-[#52ab76]" />
                                                ) : (
                                                    <Upload className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" />
                                                )}
                                                {importingMode === 'nvrs' ? 'Importing...' : 'Import Excel'}
                                            </Button>
                                            <Button
                                                type="button"
                                                onClick={() => { setEditingNvr(null); setShowAddNvrDialog(true); }}
                                                className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg h-8 px-3 text-xs font-semibold shadow-xs"
                                            >
                                                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add NVR
                                            </Button>
                                        </div>
                                    )}
                                    {activeTab === 'cameras' && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            <input
                                                ref={cameraExcelInputRef}
                                                type="file"
                                                accept=".xlsx,.xls"
                                                onChange={(e) => handleDirectExcelImport('cameras', e)}
                                                className="hidden"
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() => handleDownloadExcelTemplate('cameras-xlsx', 'crest-cameras-template.xlsx')}
                                                className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 hover:text-[#1d442d] rounded-lg"
                                            >
                                                <Download className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" /> Download Template
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                disabled={importingMode !== null}
                                                onClick={() => cameraExcelInputRef.current?.click()}
                                                className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 hover:text-[#1d442d] rounded-lg"
                                            >
                                                {importingMode === 'cameras' ? (
                                                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-[#52ab76]" />
                                                ) : (
                                                    <Upload className="mr-1.5 h-3.5 w-3.5 text-[#52ab76]" />
                                                )}
                                                {importingMode === 'cameras' ? 'Importing...' : 'Import Excel'}
                                            </Button>
                                            <Button
                                                type="button"
                                                onClick={() => { setEditingCamera(null); setShowAddCameraDialog(true); }}
                                                className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg h-8 px-3 text-xs font-semibold shadow-xs"
                                            >
                                                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Camera
                                            </Button>
                                        </div>
                                    )}
                                    {activeTab === 'network-devices' && (
                                        <Button
                                            type="button"
                                            onClick={() => { setEditingDevice(null); setAddDeviceMode('network'); }}
                                            className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg h-8 px-3 text-xs font-semibold shadow-xs"
                                        >
                                            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Network Device
                                        </Button>
                                    )}
                                    {activeTab === 'other-devices' && (
                                        <Button
                                            type="button"
                                            onClick={() => { setEditingDevice(null); setAddDeviceMode('other'); }}
                                            className="bg-[#52ab76] hover:bg-[#439663] text-white rounded-lg h-8 px-3 text-xs font-semibold shadow-xs"
                                        >
                                            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Other Device
                                        </Button>
                                    )}
                                </div>
                            )}
                        </div>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-5">
                        <TabsContent value="nvrs" className="mt-0">
                            <div className="flex items-center justify-between mb-3">
                                <div/>
                                <div className="flex items-center gap-2">
                                    {numSelectedNvrs > 0 && !isVerified && (
                                        <Button variant="destructive" size="sm" onClick={() => setShowNvrBatchDeleteConfirm(true)} className="h-8 text-xs rounded-lg bg-rose-600 hover:bg-rose-700">
                                            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete ({numSelectedNvrs})
                                        </Button>
                                    )}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="outline" className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 rounded-lg">
                                                <Columns className="mr-1.5 h-3.5 w-3.5 text-gray-500" /> Columns
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="text-xs rounded-xl">
                                            {Object.entries(nvrColumnVisibility).map(([key, value]) => (
                                                <DropdownMenuCheckboxItem key={key} className="text-xs cursor-pointer" checked={value as boolean} onCheckedChange={(val) => handleNvrColumnVisibilityChange(key as keyof typeof nvrColumnVisibility, !!val)}>
                                                    {key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}
                                                </DropdownMenuCheckboxItem>
                                            ))}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            {areNvrsLoading ? <Skeleton className="h-48 w-full rounded-xl" /> : (
                                <div className="rounded-xl border border-gray-100 overflow-hidden">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                {!isVerified && <TableHead className="w-[44px] px-3.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><Checkbox checked={allNvrsSelected ? true : (areNvrsIndeterminate ? 'indeterminate' : false)} onCheckedChange={handleNvrSelectAll} className="data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]" /></TableHead>}
                                                <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestNvrSort('nvrNumber')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">NVR Number {getSortIndicator('nvrNumber', nvrSortConfig)}</button></TableHead>
                                                {nvrColumnVisibility.totalChannels && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestNvrSort('totalChannels')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Total Cameras {getSortIndicator('totalChannels', nvrSortConfig)}</button></TableHead>}
                                                {nvrColumnVisibility.brand && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestNvrSort('brand')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Brand {getSortIndicator('brand', nvrSortConfig)}</button></TableHead>}
                                                {nvrColumnVisibility.model && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestNvrSort('model')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Model {getSortIndicator('model', nvrSortConfig)}</button></TableHead>}
                                                {nvrColumnVisibility.ipAddress && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestNvrSort('ipAddress')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">IP Address {getSortIndicator('ipAddress', nvrSortConfig)}</button></TableHead>}
                                                <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Storage</TableHead>
                                                {nvrColumnVisibility.firmwareVersion && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestNvrSort('firmwareVersion')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Firmware {getSortIndicator('firmwareVersion', nvrSortConfig)}</button></TableHead>}
                                                {nvrColumnVisibility.username && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestNvrSort('username')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Username {getSortIndicator('username', nvrSortConfig)}</button></TableHead>}
                                                {nvrColumnVisibility.password && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Password</TableHead>}
                                                <TableHead className="h-9 text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {sortedNvrs.length > 0 ? (sortedNvrs.map(nvr => (
                                                <TableRow key={nvr.id} className="hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80">
                                                    {!isVerified && <TableCell className="px-3.5 py-3"><Checkbox checked={selectedNvrIds.includes(nvr.id)} onCheckedChange={(checked) => handleNvrSelect(nvr.id, !!checked)} className="data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]" /></TableCell>}
                                                    <TableCell className="py-3 font-semibold text-xs text-gray-900">{nvr.nvrNumber}</TableCell>
                                                    {nvrColumnVisibility.totalChannels && <TableCell className="py-3 text-xs text-gray-700">{nvrCameraCounts[nvr.nvrNumber] ?? nvr.totalChannels ?? '0'}</TableCell>}
                                                    {nvrColumnVisibility.brand && <TableCell className="py-3 text-xs text-gray-700">{nvr.brand || 'N/A'}</TableCell>}
                                                    {nvrColumnVisibility.model && <TableCell className="py-3 text-xs text-gray-600">{nvr.model || 'N/A'}</TableCell>}
                                                    {nvrColumnVisibility.ipAddress && <TableCell className="py-3 text-xs font-mono text-gray-600">{nvr.ipAddress}</TableCell>}
                                                    <TableCell className="py-3 text-xs text-gray-600">{nvr.hdds?.map(hdd => `${hdd.count}x${hdd.size}`).join(', ') || 'N/A'}</TableCell>
                                                    {nvrColumnVisibility.firmwareVersion && <TableCell className="py-3 text-xs text-gray-500">{nvr.firmwareVersion || 'N/A'}</TableCell>}
                                                    {nvrColumnVisibility.username && <TableCell className="py-3 text-xs text-gray-500">{nvr.username || 'N/A'}</TableCell>}
                                                    {nvrColumnVisibility.password && <TableCell className="py-3 text-xs text-gray-500">{nvr.password || 'N/A'}</TableCell>}
                                                    <TableCell className="py-3 text-right">
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => { setEditingNvr(nvr); setShowAddNvrDialog(true); }}
                                                            title={isVerified ? 'View NVR' : 'Edit NVR'}
                                                            className="h-8 w-8 text-gray-500 hover:text-[#52ab76] hover:bg-emerald-50 rounded-lg"
                                                        >
                                                            {isVerified ? <Eye className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))) : (<TableRow><TableCell colSpan={11} className="text-center py-10 text-gray-400 text-xs italic">No NVRs added to this site yet.</TableCell></TableRow>)}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </TabsContent>
                        <TabsContent value="cameras" className="mt-0">
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-3">
                                <div className="flex flex-wrap items-center gap-2 flex-1">
                                    <div className="relative flex-1 max-w-xs">
                                        <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                                        <Input placeholder="Search cameras..." value={cameraSearchTerm} onChange={(e) => setCameraSearchTerm(e.target.value)} className="pl-9 h-8 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                                    </div>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="outline" className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 rounded-lg">
                                                <Filter className="mr-1.5 h-3.5 w-3.5 text-gray-500" /> Add Filter
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="start" className="text-xs rounded-xl">
                                            <DropdownMenuItem onSelect={() => setShowLevelFilter(true)} disabled={showLevelFilter || !siteHasLevelData} className="text-xs cursor-pointer">Level</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowNvrFilter(true)} disabled={showNvrFilter || !siteHasNvrData} className="text-xs cursor-pointer">NVR</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowBrandFilter(true)} disabled={showBrandFilter || !siteHasBrandData} className="text-xs cursor-pointer">Brand</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowModelFilter(true)} disabled={showModelFilter || !siteHasModelData} className="text-xs cursor-pointer">Model</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowEncodingFilter(true)} disabled={showEncodingFilter || !siteHasEncodingData} className="text-xs cursor-pointer">Encoding</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowResolutionFilter(true)} disabled={showResolutionFilter || !siteHasResolutionData} className="text-xs cursor-pointer">Resolution</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowDrawingNumberFilter(true)} disabled={showDrawingNumberFilter} className="text-xs cursor-pointer">Drawing Number</DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => setShowFrameRateFilter(true)} disabled={showFrameRateFilter} className="text-xs cursor-pointer">Frame Rate</DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                                <div className="flex items-center gap-2 self-end sm:self-auto">
                                    {numSelectedCameras > 0 && !isVerified && (
                                        <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)} className="h-8 text-xs rounded-lg bg-rose-600 hover:bg-rose-700">
                                            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete ({numSelectedCameras})
                                        </Button>
                                    )}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="outline" className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 rounded-lg">
                                                <Columns className="mr-1.5 h-3.5 w-3.5 text-gray-500" /> Columns
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="text-xs rounded-xl">
                                            {Object.entries(cameraColumnVisibility).map(([key, value]) => (
                                                <DropdownMenuCheckboxItem key={key} className="text-xs cursor-pointer" checked={value as boolean} onCheckedChange={(val) => handleCameraColumnVisibilityChange(key as keyof typeof cameraColumnVisibility, !!val)}>
                                                    {key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}
                                                </DropdownMenuCheckboxItem>
                                            ))}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap mb-3">
                                {showLevelFilter && (<div className="flex items-center gap-1.5 px-2 py-0.5 border border-emerald-100 rounded-lg bg-emerald-50/50 text-xs"><span className="font-semibold text-[#2e5b3e]">Level:</span><Select value={levelFilter} onValueChange={(value) => setLevelFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-7 py-0 text-xs bg-transparent"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent className="text-xs rounded-xl"><SelectItem value="all">Any</SelectItem>{dynamicLevelOptions.map(level => <SelectItem key={level} value={level}>{level}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-emerald-100 rounded" onClick={() => { setShowLevelFilter(false); setLevelFilter(''); }}><X className="h-3 w-3 text-emerald-800" /></Button></div>)}
                                {showNvrFilter && (<div className="flex items-center gap-1.5 px-2 py-0.5 border border-emerald-100 rounded-lg bg-emerald-50/50 text-xs"><span className="font-semibold text-[#2e5b3e]">NVR:</span><Select value={nvrFilter} onValueChange={(value) => setNvrFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-7 py-0 text-xs bg-transparent"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent className="text-xs rounded-xl"><SelectItem value="all">Any</SelectItem>{dynamicNvrOptions.map(nvr => <SelectItem key={nvr} value={nvr}>{nvr}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-emerald-100 rounded" onClick={() => { setShowNvrFilter(false); setNvrFilter(''); }}><X className="h-3 w-3 text-emerald-800" /></Button></div>)}
                                {showBrandFilter && (<div className="flex items-center gap-1.5 px-2 py-0.5 border border-emerald-100 rounded-lg bg-emerald-50/50 text-xs"><span className="font-semibold text-[#2e5b3e]">Brand:</span><Select value={brandFilter} onValueChange={(value) => setBrandFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-7 py-0 text-xs bg-transparent"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent className="text-xs rounded-xl"><SelectItem value="all">Any</SelectItem>{dynamicBrandOptions.map(brand => <SelectItem key={brand} value={brand}>{brand}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-emerald-100 rounded" onClick={() => { setShowBrandFilter(false); setBrandFilter(''); }}><X className="h-3 w-3 text-emerald-800" /></Button></div>)}
                                {showModelFilter && (<div className="flex items-center gap-1.5 px-2 py-0.5 border border-emerald-100 rounded-lg bg-emerald-50/50 text-xs"><span className="font-semibold text-[#2e5b3e]">Model:</span><Select value={modelFilter} onValueChange={(value) => setModelFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-7 py-0 text-xs bg-transparent"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent className="text-xs rounded-xl"><SelectItem value="all">Any</SelectItem>{dynamicModelOptions.map(model => <SelectItem key={model} value={model}>{model}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-emerald-100 rounded" onClick={() => { setShowModelFilter(false); setModelFilter(''); }}><X className="h-3 w-3 text-emerald-800" /></Button></div>)}
                                {showEncodingFilter && (<div className="flex items-center gap-1.5 px-2 py-0.5 border border-emerald-100 rounded-lg bg-emerald-50/50 text-xs"><span className="font-semibold text-[#2e5b3e]">Encoding:</span><Select value={encodingFilter} onValueChange={(value) => setEncodingFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-7 py-0 text-xs bg-transparent"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent className="text-xs rounded-xl"><SelectItem value="all">Any</SelectItem>{dynamicEncodingOptions.map(encoding => <SelectItem key={encoding} value={encoding}>{encoding}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-emerald-100 rounded" onClick={() => { setShowEncodingFilter(false); setEncodingFilter(''); }}><X className="h-3 w-3 text-emerald-800" /></Button></div>)}
                                {showResolutionFilter && (<div className="flex items-center gap-1.5 px-2 py-0.5 border border-emerald-100 rounded-lg bg-emerald-50/50 text-xs"><span className="font-semibold text-[#2e5b3e]">Resolution:</span><Select value={resolutionFilter} onValueChange={(value) => setResolutionFilter(value === 'all' ? '' : value)}><SelectTrigger className="w-auto border-0 shadow-none focus:ring-0 h-7 py-0 text-xs bg-transparent"><SelectValue placeholder="Any" /></SelectTrigger><SelectContent className="text-xs rounded-xl"><SelectItem value="all">Any</SelectItem>{dynamicResolutionOptions.map(res => <SelectItem key={res} value={res}>{res}</SelectItem>)}</SelectContent></Select><Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-emerald-100 rounded" onClick={() => { setShowResolutionFilter(false); setResolutionFilter(''); }}><X className="h-3 w-3 text-emerald-800" /></Button></div>)}
                                {showDrawingNumberFilter && (<div className="flex items-center gap-1.5 px-2 py-0.5 border border-emerald-100 rounded-lg bg-emerald-50/50 text-xs"><span className="font-semibold text-[#2e5b3e]">Drawing No:</span><Input placeholder="Search..." value={drawingNumberFilter} onChange={(e) => setDrawingNumberFilter(e.target.value)} className="h-7 text-xs rounded border-gray-200" /><Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-emerald-100 rounded" onClick={() => { setShowDrawingNumberFilter(false); setDrawingNumberFilter(''); }}><X className="h-3 w-3 text-emerald-800" /></Button></div>)}
                                {showFrameRateFilter && (<div className="flex items-center gap-1.5 px-2 py-0.5 border border-emerald-100 rounded-lg bg-emerald-50/50 text-xs"><span className="font-semibold text-[#2e5b3e]">Frame Rate:</span><Input type="number" placeholder="e.g. 25" value={frameRateFilter} onChange={(e) => setFrameRateFilter(e.target.value)} className="h-7 w-20 text-xs rounded border-gray-200" /><Button size="icon" variant="ghost" className="h-5 w-5 hover:bg-emerald-100 rounded" onClick={() => { setShowFrameRateFilter(false); setFrameRateFilter(''); }}><X className="h-3 w-3 text-emerald-800" /></Button></div>)}
                                {isAnyCameraFilterActive && (<Button variant="ghost" onClick={handleClearFilters} className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg">Clear Filters</Button>)}
                            </div>
                            <p className="text-[11px] text-gray-500 mb-2">Cameras matching filters: <span className="font-bold text-gray-900">{filteredAndSortedCameras.length}</span></p>
                            {areCamerasLoading ? <Skeleton className="h-48 w-full rounded-xl" /> : (
                                <div className="rounded-xl border border-gray-100 overflow-hidden">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                {!isVerified && <TableHead className="w-[44px] px-3.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><Checkbox checked={allCamerasSelected ? true : (areCamerasIndeterminate ? 'indeterminate' : false)} onCheckedChange={handleCameraSelectAll} className="data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]" /></TableHead>}
                                                <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('name')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Name {getSortIndicator('name', cameraSortConfig)}</button></TableHead>
                                                {cameraColumnVisibility.level && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('level')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Level {getSortIndicator('level', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.brand && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('brand')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Brand {getSortIndicator('brand', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.model && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('model')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Model {getSortIndicator('model', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.drawingNumber && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('drawingNumber')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Drawing No. {getSortIndicator('drawingNumber', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.ipAddress && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('ipAddress')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">IP Address {getSortIndicator('ipAddress', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.nvr && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('nvr')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">NVR {getSortIndicator('nvr', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.frameRate && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('frameRate')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Frame Rate {getSortIndicator('frameRate', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.bitrate && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('bitrate')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Bitrate (kbps) {getSortIndicator('bitrate', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.encoding && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('encoding')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Encoding {getSortIndicator('encoding', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.resolution && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('resolution')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Resolution {getSortIndicator('resolution', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.location && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('location')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Location {getSortIndicator('location', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.username && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestCameraSort('username')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Username {getSortIndicator('username', cameraSortConfig)}</button></TableHead>}
                                                {cameraColumnVisibility.password && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Password</TableHead>}
                                                <TableHead className="h-9 text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredAndSortedCameras.length > 0 ? (filteredAndSortedCameras.map(camera => (
                                                <TableRow key={camera.id} className="hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80">
                                                    {!isVerified && <TableCell className="px-3.5 py-3"><Checkbox checked={selectedCameraIds.includes(camera.id)} onCheckedChange={(checked) => handleCameraSelect(camera.id, !!checked)} className="data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]" /></TableCell>}
                                                    <TableCell className="py-3 font-semibold text-xs text-gray-900">{camera.name}</TableCell>
                                                    {cameraColumnVisibility.level && <TableCell className="py-3 text-xs text-gray-700">{camera.level || 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.brand && <TableCell className="py-3 text-xs text-gray-700">{camera.brand || 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.model && <TableCell className="py-3 text-xs text-gray-600">{camera.model || 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.drawingNumber && <TableCell className="py-3 text-xs text-gray-600">{camera.drawingNumber || 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.ipAddress && <TableCell className="py-3 text-xs font-mono text-gray-600">{camera.ipAddress}</TableCell>}
                                                    {cameraColumnVisibility.nvr && <TableCell className="py-3 text-xs text-gray-600">{camera.nvr || 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.frameRate && <TableCell className="py-3 text-xs text-gray-500">{camera.frameRate ?? 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.bitrate && <TableCell className="py-3 text-xs text-gray-500">{camera.bitrate ?? 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.encoding && <TableCell className="py-3 text-xs text-gray-500">{camera.encoding || 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.resolution && <TableCell className="py-3 text-xs text-gray-500">{camera.resolution?.split('(')[0].trim() || 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.location && <TableCell className="py-3 text-xs text-gray-500">{camera.location || 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.username && <TableCell className="py-3 text-xs text-gray-500">{camera.username || 'N/A'}</TableCell>}
                                                    {cameraColumnVisibility.password && <TableCell className="py-3 text-xs text-gray-500">{camera.password || 'N/A'}</TableCell>}
                                                    <TableCell className="py-3 text-right">
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => { setEditingCamera(camera); setShowAddCameraDialog(true); }}
                                                            title={isVerified ? 'View Camera' : 'Edit Camera'}
                                                            className="h-8 w-8 text-gray-500 hover:text-[#52ab76] hover:bg-emerald-50 rounded-lg"
                                                        >
                                                            {isVerified ? <Eye className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))) : (<TableRow><TableCell colSpan={17} className="text-center py-10 text-gray-400 text-xs italic">{isAnyCameraFilterActive ? "No cameras match your filters." : "No cameras added to this site yet."}</TableCell></TableRow>)}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </TabsContent>
                        <TabsContent value="network-devices" className="mt-0">
                            <div className="flex items-center justify-between mb-3">
                                <div/>
                                <div className="flex items-center gap-2">
                                    {numSelectedOtherDevices > 0 && !isVerified && (
                                        <Button variant="destructive" size="sm" onClick={() => setShowOtherDeviceBatchDeleteConfirm(true)} className="h-8 text-xs rounded-lg bg-rose-600 hover:bg-rose-700">
                                            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete ({numSelectedOtherDevices})
                                        </Button>
                                    )}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="outline" className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 rounded-lg">
                                                <Columns className="mr-1.5 h-3.5 w-3.5 text-gray-500" /> Columns
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="text-xs rounded-xl">
                                            {Object.entries(otherDeviceColumnVisibility).map(([key, value]) => (
                                                <DropdownMenuCheckboxItem key={key} className="text-xs cursor-pointer" checked={value as boolean} onCheckedChange={(val) => handleOtherDeviceColumnVisibilityChange(key as keyof typeof otherDeviceColumnVisibility, !!val)}>
                                                    {key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}
                                                </DropdownMenuCheckboxItem>
                                            ))}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            {areOtherDevicesLoading ? <Skeleton className="h-48 w-full rounded-xl" /> : (
                                <div className="rounded-xl border border-gray-100 overflow-hidden">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                {!isVerified && <TableHead className="w-[44px] px-3.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><Checkbox checked={allOtherDevicesSelected ? true : (areOtherDevicesIndeterminate ? 'indeterminate' : false)} onCheckedChange={handleOtherDeviceSelectAll} className="data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]" /></TableHead>}
                                                <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestOtherDeviceSort('device')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Device {getSortIndicator('device', otherDeviceSortConfig)}</button></TableHead>
                                                {otherDeviceColumnVisibility.brand && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestOtherDeviceSort('brand')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Brand {getSortIndicator('brand', otherDeviceSortConfig)}</button></TableHead>}
                                                <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestOtherDeviceSort('quantity')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Quantity {getSortIndicator('quantity', otherDeviceSortConfig)}</button></TableHead>
                                                {otherDeviceColumnVisibility.model && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestOtherDeviceSort('model')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Model {getSortIndicator('model', otherDeviceSortConfig)}</button></TableHead>}
                                                {otherDeviceColumnVisibility.firmware && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestOtherDeviceSort('firmware')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Firmware/Size {getSortIndicator('firmware', otherDeviceSortConfig)}</button></TableHead>}
                                                {otherDeviceColumnVisibility.username && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Username</TableHead>}
                                                {otherDeviceColumnVisibility.password && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Password</TableHead>}
                                                <TableHead className="h-9 text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {networkDevicesData.length > 0 ? (networkDevicesData.map(device => (
                                                <TableRow key={device.id} className="hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80">
                                                    {!isVerified && <TableCell className="px-3.5 py-3"><Checkbox checked={selectedOtherDeviceIds.includes(device.id)} onCheckedChange={(checked) => handleOtherDeviceSelect(device.id, !!checked)} className="data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]" /></TableCell>}
                                                    <TableCell className="py-3 font-semibold text-xs text-gray-900">{device.device}</TableCell>
                                                    {otherDeviceColumnVisibility.brand && <TableCell className="py-3 text-xs text-gray-700">{device.brand || 'N/A'}</TableCell>}
                                                    <TableCell className="py-3 text-xs text-gray-700">{device.quantity ?? 'N/A'}</TableCell>
                                                    {otherDeviceColumnVisibility.model && <TableCell className="py-3 text-xs text-gray-600">{device.model || 'N/A'}</TableCell>}
                                                    {otherDeviceColumnVisibility.firmware && <TableCell className="py-3 text-xs text-gray-500">{device.device === 'Rack' && device.firmware ? `${device.firmware}U` : device.device === 'Screen' && device.firmware ? `${device.firmware}"` : device.firmware || 'N/A'}</TableCell>}
                                                    {otherDeviceColumnVisibility.username && <TableCell className="py-3 text-xs text-gray-500">{device.username || 'N/A'}</TableCell>}
                                                    {otherDeviceColumnVisibility.password && <TableCell className="py-3 text-xs text-gray-500">{device.password || 'N/A'}</TableCell>}
                                                    <TableCell className="py-3 text-right">
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => { setEditingDevice(device); setAddDeviceMode('network'); }}
                                                            title={isVerified ? 'View Network Device' : 'Edit Network Device'}
                                                            className="h-8 w-8 text-gray-500 hover:text-[#52ab76] hover:bg-emerald-50 rounded-lg"
                                                        >
                                                            {isVerified ? <Eye className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))) : (<TableRow><TableCell colSpan={9} className="text-center py-10 text-gray-400 text-xs italic">No network devices found.</TableCell></TableRow>)}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </TabsContent>
                        <TabsContent value="other-devices" className="mt-0">
                           <div className="flex items-center justify-between mb-3">
                                <div/>
                                <div className="flex items-center gap-2">
                                    {numSelectedOtherDevices > 0 && !isVerified && (
                                        <Button variant="destructive" size="sm" onClick={() => setShowOtherDeviceBatchDeleteConfirm(true)} className="h-8 text-xs rounded-lg bg-rose-600 hover:bg-rose-700">
                                            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete ({numSelectedOtherDevices})
                                        </Button>
                                    )}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="outline" className="h-8 text-xs font-semibold border-gray-200 hover:bg-emerald-50 rounded-lg">
                                                <Columns className="mr-1.5 h-3.5 w-3.5 text-gray-500" /> Columns
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="text-xs rounded-xl">
                                            {Object.entries(otherDeviceColumnVisibility).map(([key, value]) => (
                                                <DropdownMenuCheckboxItem key={key} className="text-xs cursor-pointer" checked={value as boolean} onCheckedChange={(val) => handleOtherDeviceColumnVisibilityChange(key as keyof typeof otherDeviceColumnVisibility, !!val)}>
                                                    {key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}
                                                </DropdownMenuCheckboxItem>
                                            ))}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            {areOtherDevicesLoading ? <Skeleton className="h-48 w-full rounded-xl" /> : (
                                <div className="rounded-xl border border-gray-100 overflow-hidden">
                                    <Table>
                                        <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                                            <TableRow className="hover:bg-transparent border-none">
                                                {!isVerified && <TableHead className="w-[44px] px-3.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><Checkbox checked={allOtherDevicesSelected ? true : (areOtherDevicesIndeterminate ? 'indeterminate' : false)} onCheckedChange={handleOtherDeviceSelectAll} className="data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]" /></TableHead>}
                                                <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestOtherDeviceSort('device')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Device {getSortIndicator('device', otherDeviceSortConfig)}</button></TableHead>
                                                {otherDeviceColumnVisibility.brand && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestOtherDeviceSort('brand')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Brand {getSortIndicator('brand', otherDeviceSortConfig)}</button></TableHead>}
                                                <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestOtherDeviceSort('quantity')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Quantity {getSortIndicator('quantity', otherDeviceSortConfig)}</button></TableHead>
                                                {otherDeviceColumnVisibility.model && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestOtherDeviceSort('model')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Model {getSortIndicator('model', otherDeviceSortConfig)}</button></TableHead>}
                                                {otherDeviceColumnVisibility.firmware && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider"><button onClick={() => requestOtherDeviceSort('firmware')} className="flex items-center text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Firmware/Size {getSortIndicator('firmware', otherDeviceSortConfig)}</button></TableHead>}
                                                {otherDeviceColumnVisibility.username && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Username</TableHead>}
                                                {otherDeviceColumnVisibility.password && <TableHead className="h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Password</TableHead>}
                                                <TableHead className="h-9 text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {miscOtherDevicesData.length > 0 ? (miscOtherDevicesData.map(device => (
                                                <TableRow key={device.id} className="hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80">
                                                    {!isVerified && <TableCell className="px-3.5 py-3"><Checkbox checked={selectedOtherDeviceIds.includes(device.id)} onCheckedChange={(checked) => handleOtherDeviceSelect(device.id, !!checked)} className="data-[state=checked]:bg-[#52ab76] data-[state=checked]:border-[#52ab76]" /></TableCell>}
                                                    <TableCell className="py-3 font-semibold text-xs text-gray-900">{device.device}</TableCell>
                                                    {otherDeviceColumnVisibility.brand && <TableCell className="py-3 text-xs text-gray-700">{device.brand || 'N/A'}</TableCell>}
                                                    <TableCell className="py-3 text-xs text-gray-700">{device.quantity ?? 'N/A'}</TableCell>
                                                    {otherDeviceColumnVisibility.model && <TableCell className="py-3 text-xs text-gray-600">{device.model || 'N/A'}</TableCell>}
                                                    {otherDeviceColumnVisibility.firmware && <TableCell className="py-3 text-xs text-gray-500">{device.device === 'Rack' && device.firmware ? `${device.firmware}U` : device.device === 'Screen' && device.firmware ? `${device.firmware}"` : device.firmware || 'N/A'}</TableCell>}
                                                    {otherDeviceColumnVisibility.username && <TableCell className="py-3 text-xs text-gray-500">{device.username || 'N/A'}</TableCell>}
                                                    {otherDeviceColumnVisibility.password && <TableCell className="py-3 text-xs text-gray-500">{device.password || 'N/A'}</TableCell>}
                                                    <TableCell className="py-3 text-right">
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => { setEditingDevice(device); setAddDeviceMode('other'); }}
                                                            title={isVerified ? 'View Device' : 'Edit Device'}
                                                            className="h-8 w-8 text-gray-500 hover:text-[#52ab76] hover:bg-emerald-50 rounded-lg"
                                                        >
                                                            {isVerified ? <Eye className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))) : (<TableRow><TableCell colSpan={9} className="text-center py-10 text-gray-400 text-xs italic">No miscellaneous devices found.</TableCell></TableRow>)}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </TabsContent>
                        <TabsContent value="attachments" className="mt-0">
                            <SiteAttachments siteDetail={siteDetail} canManage={canManage} />
                        </TabsContent>
                    </CardContent>
                </Tabs>
            </Card>

            <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
                <AlertDialogContent className="rounded-xl max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-base font-bold text-gray-900">Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-gray-500">This will permanently delete {numSelectedCameras} camera(s). This action cannot be undone.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="h-8 text-xs font-semibold rounded-lg">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={async () => {if(await handleBatchDelete(selectedCameraIds, camerasCollectionRef, "camera")) setSelectedCameraIds([])}} className={buttonVariants({ variant: "destructive", className: "h-8 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700" })}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            <AlertDialog open={showNvrBatchDeleteConfirm} onOpenChange={setShowNvrBatchDeleteConfirm}>
                <AlertDialogContent className="rounded-xl max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-base font-bold text-gray-900">Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-gray-500">This will permanently delete {numSelectedNvrs} NVR(s). This action cannot be undone.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="h-8 text-xs font-semibold rounded-lg">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={async () => {if(await handleBatchDelete(selectedNvrIds, nvrsCollectionRef, "NVR")) setSelectedNvrIds([])}} className={buttonVariants({ variant: "destructive", className: "h-8 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700" })}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            <AlertDialog open={showOtherDeviceBatchDeleteConfirm} onOpenChange={setShowOtherDeviceBatchDeleteConfirm}>
                <AlertDialogContent className="rounded-xl max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-base font-bold text-gray-900">Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-gray-500">This will permanently delete {numSelectedOtherDevices} device(s). This action cannot be undone.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="h-8 text-xs font-semibold rounded-lg">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={async () => {if(await handleBatchDelete(selectedOtherDeviceIds, otherDevicesCollectionRef, "device")) setSelectedOtherDeviceIds([])}} className={buttonVariants({ variant: "destructive", className: "h-8 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700" })}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AddNvrDialog
                open={showAddNvrDialog}
                onOpenChange={(open) => {
                    setShowAddNvrDialog(open);
                    if (!open) setEditingNvr(null);
                }}
                siteDetailId={siteDetailId}
                editingNvr={editingNvr}
                readOnly={isVerified}
            />

            <AddCameraDialog
                open={showAddCameraDialog}
                onOpenChange={(open) => {
                    setShowAddCameraDialog(open);
                    if (!open) setEditingCamera(null);
                }}
                siteDetailId={siteDetailId}
                editingCamera={editingCamera}
                readOnly={isVerified}
            />

            <AddOtherDeviceDialog
                open={addDeviceMode !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setAddDeviceMode(null);
                        setEditingDevice(null);
                    }
                }}
                siteDetailId={siteDetailId}
                mode={addDeviceMode || 'other'}
                editingDevice={editingDevice}
                readOnly={isVerified}
            />

            <SiteDetailFormDialog
                open={showEditSiteDialog}
                onOpenChange={setShowEditSiteDialog}
                editingSiteDetail={siteDetail}
            />
        </div>
    );
}

export default function SiteDetailPage() {
    return (
        <Suspense fallback={<Skeleton className="h-screen w-full" />}>
            <SiteDetailContent />
        </Suspense>
    );
}
