'use client';

import { useState } from 'react';
import { useFirestore, useAuth } from '@/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { ArrowLeft, Download, Loader2, ShieldAlert, FileJson, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Progress } from '@/components/ui/progress';

// List of all primary collections to back up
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

export default function DatabaseManagementPage() {
    const firestore = useFirestore();
    const { profile } = useAuth();
    const { toast } = useToast();
    const [isBackingUp, setIsBackingUp] = useState(false);
    const [progress, setProgress] = useState(0);
    const [lastBackupSize, setLastBackupSize] = useState<string | null>(null);

    const isAdmin = profile?.role === 'admin';

    const handleDownloadBackup = async () => {
        if (!firestore || !isAdmin) return;

        setIsBackingUp(true);
        setProgress(0);
        const backupData: Record<string, any[]> = {};
        
        try {
            for (let i = 0; i < COLLECTIONS.length; i++) {
                const collectionName = COLLECTIONS[i];
                const colRef = collection(firestore, collectionName);
                const snapshot = await getDocs(colRef);
                
                backupData[collectionName] = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                }));

                // Update progress
                setProgress(Math.round(((i + 1) / COLLECTIONS.length) * 100));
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
                description: error.message,
            });
        } finally {
            setIsBackingUp(false);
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
        <div className="max-w-4xl mx-auto space-y-6">
            <Button variant="ghost" asChild className="mb-2">
                <Link href="/settings">
                    <ArrowLeft className="mr-2 h-4 w-4" /> Back to Settings
                </Link>
            </Button>

            <Card className="border-primary/20">
                <CardHeader>
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 bg-primary/10 rounded flex items-center justify-center text-primary">
                            <FileJson className="h-6 w-6" />
                        </div>
                        <div>
                            <CardTitle className="font-headline text-2xl">Application Database</CardTitle>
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
                                    <span>{progress}%</span>
                                </div>
                                <Progress value={progress} className="h-2" />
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="shadow-none bg-muted/20">
                    <CardHeader className="p-4">
                        <CardTitle className="text-xs font-black uppercase tracking-widest text-foreground/70">Audit Coverage</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            Backup includes {COLLECTIONS.length} distinct system collections, covering Sales, Projects, Maintenance, Personnel, and Fleet records.
                        </p>
                    </CardContent>
                </Card>
                <Card className="shadow-none bg-muted/20">
                    <CardHeader className="p-4">
                        <CardTitle className="text-xs font-black uppercase tracking-widest text-foreground/70">Security Notice</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            Export contains sensitive business intelligence and PII. Store the downloaded files in encrypted environments.
                        </p>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
