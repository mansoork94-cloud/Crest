'use client';

import { useState, useEffect } from 'react';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { ArrowLeft, Zap, Loader2, Save, RotateCcw, Info } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PointWeights } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';

const DEFAULT_WEIGHTS: Omit<PointWeights, 'id' | 'updatedAt'> = {
    projectWork: 10,
    troubleshooting: 15,
    ppmVisit: 12,
    inspection: 20,
    generalTask: 5
};

export default function PointConfigurationPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const [isSaving, setIsSaving] = useState(false);

    const weightsRef = useMemoFirebase(() => (firestore ? doc(firestore, 'pointWeights', 'main') : null), [firestore]);
    const { data: weights, isLoading } = useDoc<PointWeights>(weightsRef);

    const [formData, setFormData] = useState<Omit<PointWeights, 'id' | 'updatedAt'>>(DEFAULT_WEIGHTS);

    useEffect(() => {
        if (weights) {
            setFormData({
                projectWork: weights.projectWork,
                troubleshooting: weights.troubleshooting,
                ppmVisit: weights.ppmVisit,
                inspection: weights.inspection,
                generalTask: weights.generalTask,
            });
        }
    }, [weights]);

    const handleSave = async () => {
        if (!firestore || !weightsRef) return;
        setIsSaving(true);

        try {
            await new Promise(resolve => setTimeout(resolve, 800));
            await setDoc(weightsRef, {
                ...formData,
                updatedAt: new Date().toISOString(),
            }, { merge: true });

            toast({
                title: 'Configuration Updated',
                description: 'Point weights have been successfully amended.',
            });
            
            // Redirect back to settings after successful save
            router.push('/settings');
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Save Failed',
                description: error.message,
            });
        } finally {
            setIsSaving(false);
        }
    };

    const resetToDefaults = () => {
        setFormData(DEFAULT_WEIGHTS);
        toast({ title: 'Values Reset', description: 'Weights have been reset to factory defaults in form.' });
    };

    if (isLoading) {
        return (
            <div className="max-w-4xl mx-auto space-y-6">
                <Skeleton className="h-10 w-48" />
                <Skeleton className="h-[400px] w-full" />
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

            <Card className="border-primary/20 shadow-md">
                <CardHeader className="bg-primary/5 border-b">
                    <div className="flex justify-between items-start">
                        <div className="flex items-center gap-3">
                            <div className="h-12 w-12 bg-primary rounded-xl flex items-center justify-center text-primary-foreground shadow-lg shadow-primary/20">
                                <Zap className="h-6 w-6" />
                            </div>
                            <div>
                                <CardTitle className="font-headline text-2xl">Point Configuration</CardTitle>
                                <CardDescription>Amend the involvement weighting for the staff point system.</CardDescription>
                            </div>
                        </div>
                        <Button variant="outline" size="sm" onClick={resetToDefaults} className="h-8 text-[10px] font-black uppercase tracking-widest">
                            <RotateCcw className="h-3 w-3 mr-1.5" /> Reset Defaults
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="pt-8 space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Project Work</Label>
                                <Badge variant="outline" className="bg-blue-50 text-blue-700 h-5 text-[9px]">Weighted by Hour</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.projectWork} 
                                    onChange={e => setFormData(prev => ({...prev, projectWork: Number(e.target.value)}))}
                                    className="text-lg font-black text-primary w-24 h-11"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per logged hour</span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Troubleshooting</Label>
                                <Badge variant="outline" className="bg-orange-50 text-orange-700 h-5 text-[9px]">Fixed per Session</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.troubleshooting} 
                                    onChange={e => setFormData(prev => ({...prev, troubleshooting: Number(e.target.value)}))}
                                    className="text-lg font-black text-primary w-24 h-11"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per resolved session</span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">PPM Maintenance</Label>
                                <Badge variant="outline" className="bg-green-50 text-green-700 h-5 text-[9px]">Fixed per Visit</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.ppmVisit} 
                                    onChange={e => setFormData(prev => ({...prev, ppmVisit: Number(e.target.value)}))}
                                    className="text-lg font-black text-primary w-24 h-11"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per completed visit</span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Technical Audits</Label>
                                <Badge variant="outline" className="bg-purple-50 text-purple-700 h-5 text-[9px]">Fixed per Audit</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.inspection} 
                                    onChange={e => setFormData(prev => ({...prev, inspection: Number(e.target.value)}))}
                                    className="text-lg font-black text-primary w-24 h-11"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per inspection report</span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5 md:col-span-2">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">General Service Tasks</Label>
                                <Badge variant="outline" className="bg-indigo-50 text-indigo-700 h-5 text-[9px]">Fixed per Task</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.generalTask} 
                                    onChange={e => setFormData(prev => ({...prev, generalTask: Number(e.target.value)}))}
                                    className="text-lg font-black text-primary w-24 h-11"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per task marked as Done</span>
                            </div>
                        </div>
                    </div>

                    <div className="p-4 bg-primary/5 border border-dashed border-primary/20 rounded-lg flex gap-3">
                        <Info className="h-5 w-5 text-primary shrink-0" />
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            <strong>Calculation Impact:</strong> These weights directly influence the real-time leaderboard in the Operational Matrix and the Monthly Performance scores on staff profiles. High weight items incentivize focus on those specific operational areas.
                        </p>
                    </div>
                </CardContent>
                <CardFooter className="bg-muted/10 border-t py-4 justify-end">
                    <Button onClick={handleSave} disabled={isSaving} className="px-8 font-bold gap-2">
                        {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                        Apply & Save Weights
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}
