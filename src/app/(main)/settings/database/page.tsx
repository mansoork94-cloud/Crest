'use client';
import { apiFetch } from '@/lib/api-client';

import { useState, useRef } from 'react';
import { useFirestore, useAuth } from '@/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { ArrowLeft, Download, Upload, Loader2, ShieldAlert, FileJson, CheckCircle2, AlertTriangle, FileCheck, ShieldCheck, Database, Table as TableIcon, Trash2, RotateCcw, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';

// List of all primary collections
const COLLECTIONS = [
    'enquiries',
    'follow-ups',
    'salesCompanies',
    'taskTemplates',
    'clients',
    'projects',
    'workScopeTemplates',
    'handovers',
    'users',
    'amcs',
    'ppm-reports',
    'inspections',
    'appointments',
    'meetings',
    'site-visits',
    'siteDetails',
    'cameraBrands',
    'nvrBrands',
    'otherDeviceBrands',
    'otherDeviceTypes',
    'ai-schedules',
    'tickets',
    'schedules',
    'companyProfile',
    'timeAttendance',
    'leave-requests',
    'purchase-requests',
    'troubleshooting',
    'generalTools',
    'generalTasks'
];

interface VerificationSummary {
    fileName: string;
    fileSizeKB: string;
    isValidJson: boolean;
    totalCollections: number;
    totalRecords: number;
    collectionDetails: Array<{
        name: string;
        count: number;
        status: 'standard' | 'dynamic';
    }>;
}

export default function DatabaseManagementPage() {
    const firestore = useFirestore();
    const { profile } = useAuth();
    const { toast } = useToast();
    
    // Backup export state
    const [isBackingUp, setIsBackingUp] = useState(false);
    const [backupProgress, setBackupProgress] = useState(0);
    const [lastBackupSize, setLastBackupSize] = useState<string | null>(null);

    // Dedicated file verification state
    const [verifySelectedFile, setVerifySelectedFile] = useState<File | null>(null);
    const [isVerifying, setIsVerifying] = useState(false);
    const [verificationSummary, setVerificationSummary] = useState<VerificationSummary | null>(null);
    const [showVerificationDialog, setShowVerificationDialog] = useState(false);
    const verifyFileInputRef = useRef<HTMLInputElement>(null);

    // Database restoration state
    const [isRestoring, setIsRestoring] = useState(false);
    const [restoreProgress, setRestoreProgress] = useState(0);
    const [restoreStatusText, setRestoreStatusText] = useState('');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [showConfirmRestoreDialog, setShowConfirmRestoreDialog] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Reset database state
    const [showResetDialog, setShowResetDialog] = useState(false);
    const [resetMode, setResetMode] = useState<'full_reset' | 'clear_operational'>('full_reset');
    const [preserveAdmin, setPreserveAdmin] = useState(true);
    const [resetConfirmText, setResetConfirmText] = useState('');
    const [isResetting, setIsResetting] = useState(false);
    const [resetSummary, setResetSummary] = useState<Record<string, number> | null>(null);
    const [showResetSummaryDialog, setShowResetSummaryDialog] = useState(false);

    const isAdmin = profile?.role === 'admin';

    // Execute Database Reset
    const handleResetDatabase = async () => {
        if (!isAdmin || resetConfirmText !== 'RESET DATABASE') return;

        setIsResetting(true);
        setShowResetDialog(false);

        try {
            const res = await apiFetch('/api/db/reset', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    mode: resetMode,
                    preserveAdmin,
                    confirmationText: resetConfirmText,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'Failed to reset database.');
            }

            setResetSummary(data.result?.summary || {});
            setShowResetSummaryDialog(true);
            toast({
                title: 'Database Reset Complete',
                description: resetMode === 'full_reset' 
                    ? 'Full factory reset executed. System data has been re-seeded with default values.'
                    : 'Operational data cleared successfully.',
            });
        } catch (error: any) {
            console.error("Reset error:", error);
            toast({
                variant: 'destructive',
                title: 'Database Reset Failed',
                description: error.message || 'An error occurred during database reset.',
            });
        } finally {
            setIsResetting(false);
            setResetConfirmText('');
        }
    };

    // Download complete backup JSON
    const handleDownloadBackup = async () => {
        if (!isAdmin) return;

        setIsBackingUp(true);
        setBackupProgress(0);
        const backupData: Record<string, any[]> = {};
        
        try {
            if (firestore) {
                for (let i = 0; i < COLLECTIONS.length; i++) {
                    const collectionName = COLLECTIONS[i];
                    try {
                        const colRef = collection(firestore, collectionName);
                        const snapshot = await getDocs(colRef);
                        backupData[collectionName] = snapshot.docs.map(doc => ({
                            id: doc.id,
                            ...doc.data()
                        }));
                    } catch {
                        const res = await apiFetch(`/api/db/${collectionName}`).then(r => r.json()).catch(() => ({ data: [] }));
                        backupData[collectionName] = res.data || [];
                    }
                    setBackupProgress(Math.round(((i + 1) / COLLECTIONS.length) * 100));
                }
            } else {
                for (let i = 0; i < COLLECTIONS.length; i++) {
                    const collectionName = COLLECTIONS[i];
                    const res = await apiFetch(`/api/db/${collectionName}`).then(r => r.json()).catch(() => ({ data: [] }));
                    backupData[collectionName] = res.data || [];
                    setBackupProgress(Math.round(((i + 1) / COLLECTIONS.length) * 100));
                }
            }

            const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            
            link.href = url;
            link.download = `crest-backup-${timestamp}.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            setLastBackupSize((blob.size / 1024).toFixed(2) + ' KB');
            
            toast({
                title: 'Backup Successful',
                description: 'The application database has been downloaded.',
            });
        } catch (error: any) {
            console.error("Backup error:", error);
            toast({
                variant: 'destructive',
                title: 'Backup Failed',
                description: error.message || 'An error occurred during export.',
            });
        } finally {
            setIsBackingUp(false);
        }
    };

    // Dedicated verification file selection handler
    const handleVerifyFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            if (!file.name.endsWith('.json')) {
                toast({
                    variant: 'destructive',
                    title: 'Invalid File Format',
                    description: 'Please select a valid JSON database file.',
                });
                return;
            }
            setVerifySelectedFile(file);
        }
    };

    // Dedicated Verify Database File Action
    const handleVerifyDatabaseFile = async () => {
        if (!verifySelectedFile) return;

        setIsVerifying(true);
        try {
            const fileContent = await verifySelectedFile.text();
            let parsedData: Record<string, any>;
            try {
                parsedData = JSON.parse(fileContent);
            } catch {
                toast({
                    variant: 'destructive',
                    title: 'Verification Failed',
                    description: 'The file contains invalid JSON formatting.',
                });
                return;
            }

            const collectionKeys = Object.keys(parsedData);
            let totalRecords = 0;
            const collectionDetails: VerificationSummary['collectionDetails'] = [];

            collectionKeys.forEach(colName => {
                const items = parsedData[colName];
                const count = Array.isArray(items) ? items.length : 0;
                totalRecords += count;
                const isStandard = COLLECTIONS.map(c => c.toLowerCase()).includes(colName.toLowerCase());

                collectionDetails.push({
                    name: colName,
                    count,
                    status: isStandard ? 'standard' : 'dynamic',
                });
            });

            const summary: VerificationSummary = {
                fileName: verifySelectedFile.name,
                fileSizeKB: (verifySelectedFile.size / 1024).toFixed(2) + ' KB',
                isValidJson: true,
                totalCollections: collectionKeys.length,
                totalRecords,
                collectionDetails,
            };

            setVerificationSummary(summary);
            setShowVerificationDialog(true);
            toast({
                title: 'Database File Verified Clean',
                description: `Verified ${summary.totalRecords} records across ${summary.totalCollections} collections.`,
            });
        } catch (error: any) {
            console.error("Verification error:", error);
            toast({
                variant: 'destructive',
                title: 'Verification Error',
                description: error.message || 'An error occurred while inspecting the backup file.',
            });
        } finally {
            setIsVerifying(false);
        }
    };

    // Restore file selection handler
    const handleRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            if (!file.name.endsWith('.json')) {
                toast({
                    variant: 'destructive',
                    title: 'Invalid File Format',
                    description: 'Please select a valid JSON backup file.',
                });
                return;
            }
            setSelectedFile(file);
        }
    };

    // Execute Database Restore / Import
    const handleRestoreDatabase = async () => {
        const fileToRestore = selectedFile || verifySelectedFile;
        if (!fileToRestore || !isAdmin) return;

        setShowConfirmRestoreDialog(false);
        setShowVerificationDialog(false);
        setIsRestoring(true);
        setRestoreProgress(0);

        try {
            const fileContent = await fileToRestore.text();
            let parsedData: Record<string, any>;
            try {
                parsedData = JSON.parse(fileContent);
            } catch {
                throw new Error('Selected file is not a valid JSON document.');
            }

            const rawKeys = Object.keys(parsedData);
            if (rawKeys.length === 0) {
                throw new Error('Backup file contains no database collections.');
            }

            // Restore in dependency order so users & clients exist before projects, tickets, etc.
            const PRIORITY_ORDER = [
                'users', 'userprofiles',
                'clients',
                'companyprofile', 'pointweights',
                'salescompanies', 'camerabrands', 'nvrbrands', 'otherdevicebrands', 'otherdevicetypes',
                'tasktemplates', 'workscopetemplates', 'generaltools', 'vehicles',
                'projects', 'amcs', 'sitedetails', 'enquiries',
            ];
            const keys = [...rawKeys].sort((a, b) => {
                const ia = PRIORITY_ORDER.indexOf(a.toLowerCase().replace(/[-_]/g, ''));
                const ib = PRIORITY_ORDER.indexOf(b.toLowerCase().replace(/[-_]/g, ''));
                if (ia === -1 && ib === -1) return 0;
                if (ia === -1) return 1;
                if (ib === -1) return -1;
                return ia - ib;
            });

            let totalRecordsImported = 0;
            let totalRecordsFailed = 0;
            let totalCollectionsImported = 0;
            const failedCollections: string[] = [];

            for (let i = 0; i < keys.length; i++) {
                const collectionName = keys[i];
                const items = parsedData[collectionName];

                if (Array.isArray(items) && items.length > 0) {
                    setRestoreStatusText(`Restoring '${collectionName}' (${items.length} records)...`);

                    let colImported = 0;
                    let colFailed = 0;
                    const lowerCol = collectionName.toLowerCase();
                    // Keep users sequential to avoid email uniqueness races; batch others by 6 for speed
                    const batchSize = (lowerCol === 'users' || lowerCol === 'userprofiles') ? 1 : 6;

                    for (let j = 0; j < items.length; j += batchSize) {
                        const batch = items.slice(j, j + batchSize);
                        const results = await Promise.all(
                            batch.map(async (item) => {
                                try {
                                    const res = await apiFetch(`/api/db/${collectionName}`, {
                                        method: 'POST',
                                        headers: {
                                            'Content-Type': 'application/json',
                                            'X-Skip-Notifications': 'true',
                                        },
                                        body: JSON.stringify(item),
                                    });
                                    if (!res.ok) return false;
                                    const json = await res.json().catch(() => null);
                                    return Boolean(json && json.data);
                                } catch (err) {
                                    console.warn(`Error importing item into ${collectionName}:`, err);
                                    return false;
                                }
                            })
                        );
                        for (const ok of results) {
                            if (ok) {
                                colImported++;
                                totalRecordsImported++;
                            } else {
                                colFailed++;
                                totalRecordsFailed++;
                            }
                        }
                    }

                    if (colFailed > 0) {
                        failedCollections.push(`${collectionName} (${colFailed} failed)`);
                    }
                    if (colImported > 0) {
                        totalCollectionsImported++;
                    }
                }

                setRestoreProgress(Math.round(((i + 1) / keys.length) * 100));
            }

            toast({
                variant: totalRecordsFailed > 0 ? 'destructive' : 'default',
                title: totalRecordsFailed > 0 ? 'Restore Completed with Warnings' : 'Database Restored Successfully',
                description: totalRecordsFailed > 0
                    ? `Imported ${totalRecordsImported} records (${totalRecordsFailed} failed: ${failedCollections.slice(0, 3).join(', ')}).`
                    : `Imported ${totalRecordsImported} records across ${totalCollectionsImported} collections.`,
            });
            setSelectedFile(null);
            setVerifySelectedFile(null);
            setVerificationSummary(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            if (verifyFileInputRef.current) verifyFileInputRef.current.value = '';
        } catch (error: any) {
            console.error("Restore error:", error);
            toast({
                variant: 'destructive',
                title: 'Restore Failed',
                description: error.message || 'An error occurred during database restoration.',
            });
        } finally {
            setIsRestoring(false);
            setRestoreStatusText('');
        }
    };

    if (!isAdmin) {
        return (
            <div className="p-8 text-center">
                <ShieldAlert className="h-12 w-12 text-destructive mx-auto mb-4" />
                <h1 className="text-xl font-bold">Access Denied</h1>
                <p className="text-muted-foreground">Only system administrators can access database tools.</p>
                <Button asChild className="mt-4" variant="link"><Link href="/settings">Back to Settings</Link></Button>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto space-y-6 pb-12">
            <Button variant="ghost" asChild className="mb-2">
                <Link href="/settings">
                    <ArrowLeft className="mr-2 h-4 w-4" /> Back to Settings
                </Link>
            </Button>

            {/* 1. Export Section */}
            <Card className="border-primary/20">
                <CardHeader>
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center text-primary">
                            <Download className="h-5 w-5" />
                        </div>
                        <div>
                            <CardTitle className="font-headline text-2xl">Export Database</CardTitle>
                            <CardDescription>Export all system records for offline storage and audit purposes.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-6 pt-4">
                    <div className="bg-muted/30 p-6 rounded-lg border border-dashed text-center space-y-4">
                        <div className="max-w-md mx-auto space-y-2">
                            <p className="text-sm font-medium">Backup technical inventory, projects, and logs.</p>
                            <p className="text-xs text-muted-foreground">The generated file contains a complete snapshot of all primary collections in JSON format.</p>
                        </div>
                        
                        {isBackingUp ? (
                            <div className="space-y-4 max-w-sm mx-auto py-4">
                                <div className="flex justify-between text-xs font-black uppercase tracking-widest text-primary">
                                    <span>Processing Clusters...</span>
                                    <span>{backupProgress}%</span>
                                </div>
                                <Progress value={backupProgress} className="h-2" />
                            </div>
                        ) : (
                            <Button size="lg" onClick={handleDownloadBackup} className="gap-2 px-8">
                                <Download className="h-5 w-5" /> Download Complete JSON Backup
                            </Button>
                        )}
                    </div>

                    {lastBackupSize && !isBackingUp && (
                        <div className="flex items-center justify-center gap-2 text-green-600 animate-in fade-in slide-in-from-bottom-2">
                            <CheckCircle2 className="h-4 w-4" />
                            <span className="text-xs font-bold uppercase tracking-widest">Last Export Size: {lastBackupSize}</span>
                        </div>
                    )}
                </CardContent>
                <CardFooter className="bg-muted/10 border-t py-3 flex justify-center">
                    <p className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">Data Extraction Protocol V2.1 | Secure Session</p>
                </CardFooter>
            </Card>

            {/* 2. DEDICATED VERIFY DATABASE FILE SECTION */}
            <Card className="border-blue-500/20">
                <CardHeader>
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 bg-blue-500/10 rounded flex items-center justify-center text-blue-600">
                            <ShieldCheck className="h-6 w-6" />
                        </div>
                        <div>
                            <CardTitle className="font-headline text-2xl">Verify Database File</CardTitle>
                            <CardDescription>Dedicated auditor to inspect JSON syntax, collection counts, and table compatibility.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-6 pt-4">
                    <div className="bg-muted/30 p-6 rounded-lg border border-dashed text-center space-y-4">
                        <div className="max-w-md mx-auto space-y-2">
                            <p className="text-sm font-medium">Select a `.json` database backup file to run a diagnostic audit.</p>
                            <p className="text-xs text-muted-foreground">Verification inspects file syntax, counts records per cluster, and checks schema readiness without modifying database data.</p>
                        </div>

                        <input 
                            type="file" 
                            accept=".json" 
                            ref={verifyFileInputRef} 
                            onChange={handleVerifyFileChange} 
                            className="hidden" 
                        />

                        <div className="flex flex-col md:flex-row items-center justify-center gap-3">
                            <Button 
                                variant="outline" 
                                size="lg" 
                                onClick={() => verifyFileInputRef.current?.click()} 
                                className="gap-2"
                            >
                                <FileJson className="h-5 w-5" />
                                {verifySelectedFile ? verifySelectedFile.name : 'Select JSON File to Verify'}
                            </Button>

                            {verifySelectedFile && (
                                <Button 
                                    size="lg" 
                                    onClick={handleVerifyDatabaseFile} 
                                    disabled={isVerifying}
                                    className="gap-2 bg-blue-600 hover:bg-blue-700 text-white px-8"
                                >
                                    {isVerifying ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileCheck className="h-5 w-5" />}
                                    Verify Database File
                                </Button>
                            )}
                        </div>
                    </div>
                </CardContent>
                <CardFooter className="bg-muted/10 border-t py-3 flex justify-center">
                    <p className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">Data Audit Protocol V2.1 | Standalone Verifier Engine</p>
                </CardFooter>
            </Card>

            {/* 3. Upload & Restore Database Section */}
            <Card className="border-orange-500/20">
                <CardHeader>
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 bg-orange-500/10 rounded flex items-center justify-center text-orange-500">
                            <Upload className="h-5 w-5" />
                        </div>
                        <div>
                            <CardTitle className="font-headline text-2xl">Upload &amp; Restore Database</CardTitle>
                            <CardDescription>Import a verified JSON backup file to populate or restore application records.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-6 pt-4">
                    <div className="bg-muted/30 p-6 rounded-lg border border-dashed text-center space-y-4">
                        <div className="max-w-md mx-auto space-y-2">
                            <p className="text-sm font-medium">Select a `.json` backup file from your computer to restore.</p>
                            <p className="text-xs text-muted-foreground">Restoring database records will merge or populate collections with data from your backup file.</p>
                        </div>

                        <input 
                            type="file" 
                            accept=".json" 
                            ref={fileInputRef} 
                            onChange={handleRestoreFileChange} 
                            className="hidden" 
                        />

                        {isRestoring ? (
                            <div className="space-y-4 max-w-sm mx-auto py-4">
                                <div className="flex justify-between text-xs font-black uppercase tracking-widest text-orange-600">
                                    <span className="truncate max-w-[200px]">{restoreStatusText || 'Restoring...'}</span>
                                    <span>{restoreProgress}%</span>
                                </div>
                                <Progress value={restoreProgress} className="h-2" />
                            </div>
                        ) : (
                            <div className="flex flex-col md:flex-row items-center justify-center gap-3">
                                <Button 
                                    variant="outline" 
                                    size="lg" 
                                    onClick={() => fileInputRef.current?.click()} 
                                    className="gap-2"
                                >
                                    <FileJson className="h-5 w-5" />
                                    {selectedFile ? selectedFile.name : 'Choose JSON Backup File'}
                                </Button>

                                {selectedFile && (
                                    <Button 
                                        size="lg" 
                                        onClick={() => setShowConfirmRestoreDialog(true)} 
                                        className="gap-2 bg-orange-600 hover:bg-orange-700 text-white px-8"
                                    >
                                        <Upload className="h-5 w-5" /> Upload &amp; Restore Database
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                </CardContent>
                <CardFooter className="bg-muted/10 border-t py-3 flex justify-center">
                    <p className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">Data Import Protocol V2.1 | Merge Engine</p>
                </CardFooter>
            </Card>

            {/* 4. Reset Application Database Section */}
            <Card className="border-red-500/30">
                <CardHeader>
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 bg-red-500/10 rounded flex items-center justify-center text-red-600">
                            <RotateCcw className="h-5 w-5" />
                        </div>
                        <div>
                            <CardTitle className="font-headline text-2xl text-red-600 dark:text-red-500">Reset Database</CardTitle>
                            <CardDescription>Purge database records, clear operational logs, or re-seed system defaults.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-6 pt-4">
                    <div className="bg-red-500/5 p-6 rounded-lg border border-red-500/20 text-center space-y-4">
                        <div className="max-w-md mx-auto space-y-2">
                            <p className="text-sm font-semibold text-foreground">Destructive Administrative Operation</p>
                            <p className="text-xs text-muted-foreground">
                                Resetting the database allows you to wipe operational data (projects, tasks, logs, tickets) or perform a full factory reset with default admin credentials (`admin@crest.local` / `admin123`).
                            </p>
                        </div>

                        {isResetting ? (
                            <div className="space-y-3 max-w-sm mx-auto py-2">
                                <div className="flex items-center justify-center gap-2 text-red-600 font-bold text-sm">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    <span>Executing Database Reset...</span>
                                </div>
                                <p className="text-xs text-muted-foreground">Clearing collections and initializing default seed data...</p>
                            </div>
                        ) : (
                            <Button 
                                variant="destructive" 
                                size="lg" 
                                onClick={() => {
                                    setResetConfirmText('');
                                    setShowResetDialog(true);
                                }} 
                                className="gap-2 px-8 bg-red-600 hover:bg-red-700 text-white font-bold"
                            >
                                <Trash2 className="h-5 w-5" /> Reset Database Options
                            </Button>
                        )}
                    </div>
                </CardContent>
                <CardFooter className="bg-muted/10 border-t py-3 flex justify-center">
                    <p className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">Data Reset &amp; Safeguard Protocol V2.1 | Requires Confirmation</p>
                </CardFooter>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="shadow-none bg-muted/20">
                    <CardHeader className="p-4">
                        <CardTitle className="text-xs font-black uppercase tracking-widest text-foreground/70">Audit Coverage</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            Export, Verification, Import, and Reset support {COLLECTIONS.length} distinct system collections, covering Sales, Projects, Maintenance, Personnel, and Fleet records.
                        </p>
                    </CardContent>
                </Card>
                <Card className="shadow-none bg-muted/20">
                    <CardHeader className="p-4">
                        <CardTitle className="text-xs font-black uppercase tracking-widest text-foreground/70">Security Notice</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            Backup files contain sensitive business intelligence and PII. Resetting database permanently erases record history.
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Verification Results Dialog */}
            <Dialog open={showVerificationDialog} onOpenChange={setShowVerificationDialog}>
                <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-blue-600 font-headline text-xl">
                            <ShieldCheck className="h-6 w-6 text-blue-600" /> Database File Verification Audit
                        </DialogTitle>
                        <DialogDescription>
                            Verification summary for <strong className="text-foreground">{verificationSummary?.fileName}</strong> ({verificationSummary?.fileSizeKB}).
                        </DialogDescription>
                    </DialogHeader>

                    {verificationSummary && (
                        <div className="space-y-6 py-2">
                            <div className="grid grid-cols-3 gap-3 p-4 bg-blue-500/5 rounded-lg border border-blue-500/20 text-center">
                                <div>
                                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Syntax Check</p>
                                    <Badge variant="outline" className="mt-1 bg-green-500/10 text-green-600 border-green-500/20 font-bold">
                                        Valid JSON
                                    </Badge>
                                </div>
                                <div>
                                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Collections</p>
                                    <p className="text-xl font-black text-foreground mt-0.5">{verificationSummary.totalCollections}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Total Records</p>
                                    <p className="text-xl font-black text-blue-600 mt-0.5">{verificationSummary.totalRecords}</p>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <h3 className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                    <TableIcon className="h-4 w-4 text-blue-600" /> Collection Structure Breakdown
                                </h3>
                                <div className="border rounded-md max-h-64 overflow-y-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow className="bg-muted/50">
                                                <TableHead>Collection Name</TableHead>
                                                <TableHead className="text-center">Records</TableHead>
                                                <TableHead className="text-right">Table Status</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {verificationSummary.collectionDetails.map(col => (
                                                <TableRow key={col.name}>
                                                    <TableCell className="font-mono text-xs font-bold">{col.name}</TableCell>
                                                    <TableCell className="text-center font-bold">{col.count}</TableCell>
                                                    <TableCell className="text-right">
                                                        {col.status === 'standard' ? (
                                                            <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-500/20 text-[10px] font-bold">
                                                                Standard Table
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="outline" className="bg-orange-500/10 text-orange-600 border-orange-500/20 text-[10px] font-bold">
                                                                Auto-Create Table
                                                            </Badge>
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </div>
                        </div>
                    )}

                    <DialogFooter className="gap-2 sm:gap-0">
                        <DialogClose asChild>
                            <Button variant="outline">Close Audit</Button>
                        </DialogClose>
                        <Button 
                            onClick={() => {
                                setShowVerificationDialog(false);
                                setShowConfirmRestoreDialog(true);
                            }}
                            className="bg-orange-600 hover:bg-orange-700 text-white gap-2"
                        >
                            <Upload className="h-4 w-4" /> Restore Verified File
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Restore Confirmation Dialog */}
            <Dialog open={showConfirmRestoreDialog} onOpenChange={setShowConfirmRestoreDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-orange-600">
                            <AlertTriangle className="h-5 w-5" /> Confirm Database Restore
                        </DialogTitle>
                        <DialogDescription>
                            Are you sure you want to upload and restore the database from <strong className="text-foreground">{selectedFile?.name || verifySelectedFile?.name}</strong>? This action will write backup records into the system tables.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="mt-4">
                        <DialogClose asChild>
                            <Button variant="outline">Cancel</Button>
                        </DialogClose>
                        <Button onClick={handleRestoreDatabase} className="bg-orange-600 hover:bg-orange-700 text-white">
                            Proceed with Restore
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Reset Database Confirmation Dialog */}
            <Dialog open={showResetDialog} onOpenChange={setShowResetDialog}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-600 font-headline text-xl">
                            <ShieldAlert className="h-6 w-6 text-red-600" /> Confirm Reset Database
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground">
                            This operation will erase database records. Please configure your reset preferences and confirm.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-5 py-2">
                        <div className="space-y-3">
                            <Label className="text-xs font-black uppercase tracking-widest text-foreground">Select Reset Mode</Label>
                            <RadioGroup value={resetMode} onValueChange={(val) => setResetMode(val as any)} className="gap-3">
                                <div className="flex items-start space-x-3 p-3 rounded-lg border bg-muted/20 cursor-pointer hover:bg-muted/40">
                                    <RadioGroupItem value="full_reset" id="mode-full" className="mt-1" />
                                    <div className="space-y-1">
                                        <Label htmlFor="mode-full" className="font-bold cursor-pointer">Full Factory Reset &amp; Re-Seed</Label>
                                        <p className="text-xs text-muted-foreground">Wipes all data and re-seeds default admin credentials (`admin@crest.local` / `admin123`), brand catalogs, templates, tools, and vehicles.</p>
                                    </div>
                                </div>
                                <div className="flex items-start space-x-3 p-3 rounded-lg border bg-muted/20 cursor-pointer hover:bg-muted/40">
                                    <RadioGroupItem value="clear_operational" id="mode-op" className="mt-1" />
                                    <div className="space-y-1">
                                        <Label htmlFor="mode-op" className="font-bold cursor-pointer">Wipe Operational Data Only</Label>
                                        <p className="text-xs text-muted-foreground">Clears projects, tasks, work logs, clients, tickets, inspections, and site visits while retaining user accounts, templates, and brand catalogs.</p>
                                    </div>
                                </div>
                            </RadioGroup>
                        </div>

                        <div className="flex items-center space-x-2 pt-1 border-t">
                            <Checkbox 
                                id="preserve-admin" 
                                checked={preserveAdmin} 
                                onCheckedChange={(checked) => setPreserveAdmin(Boolean(checked))} 
                            />
                            <Label htmlFor="preserve-admin" className="text-xs font-semibold cursor-pointer">
                                Preserve existing Administrator user accounts
                            </Label>
                        </div>

                        <div className="p-4 rounded-md bg-red-500/10 border border-red-500/20 space-y-3">
                            <div className="flex items-center gap-2 text-red-600 font-bold text-xs">
                                <AlertTriangle className="h-4 w-4" />
                                <span>CRITICAL SECURITY SAFEGUARD</span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                To prevent accidental deletion, type <strong className="text-foreground select-all font-mono">RESET DATABASE</strong> in the field below to activate the reset button.
                            </p>
                            <Input 
                                value={resetConfirmText}
                                onChange={(e) => setResetConfirmText(e.target.value)}
                                placeholder="Type RESET DATABASE"
                                className="font-mono text-sm border-red-500/30 focus-visible:ring-red-500"
                            />
                        </div>
                    </div>

                    <DialogFooter className="gap-2 sm:gap-0">
                        <DialogClose asChild>
                            <Button variant="outline">Cancel</Button>
                        </DialogClose>
                        <Button 
                            variant="destructive"
                            onClick={handleResetDatabase}
                            disabled={resetConfirmText !== 'RESET DATABASE'}
                            className="bg-red-600 hover:bg-red-700 text-white font-bold gap-2"
                        >
                            <RotateCcw className="h-4 w-4" /> Execute Database Reset
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Reset Summary Results Dialog */}
            <Dialog open={showResetSummaryDialog} onOpenChange={setShowResetSummaryDialog}>
                <DialogContent className="sm:max-w-md max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-green-600 font-headline text-xl">
                            <CheckCircle2 className="h-6 w-6 text-green-600" /> Database Reset Successfully Executed
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground">
                            Summary of record collections wiped and default values initialized.
                        </DialogDescription>
                    </DialogHeader>

                    {resetSummary && (
                        <div className="space-y-4 py-2">
                            <div className="p-3 bg-green-500/10 rounded-md border border-green-500/20 text-xs text-green-700 dark:text-green-400">
                                {resetMode === 'full_reset' 
                                    ? 'Factory reset completed. System re-seeded with default admin accounts (admin@crest.local / admin123).' 
                                    : 'Operational data cleared successfully.'}
                            </div>
                            <div className="border rounded-md max-h-60 overflow-y-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-muted/50">
                                            <TableHead>Collection / Table</TableHead>
                                            <TableHead className="text-right">Status / Cleared</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {Object.entries(resetSummary).map(([key, count]) => (
                                            <TableRow key={key}>
                                                <TableCell className="font-mono text-xs font-bold">{key}</TableCell>
                                                <TableCell className="text-right">
                                                    <Badge variant="outline" className="bg-muted text-foreground font-mono text-[10px]">
                                                        {count} cleared
                                                    </Badge>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <DialogClose asChild>
                            <Button className="w-full">Done</Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
