'use client';

import { useState, useEffect } from 'react';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { ArrowLeft, Zap, Loader2, Save, RotateCcw, Info, Calendar, Power, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PointWeights } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

const DEFAULT_WEIGHTS: Omit<PointWeights, 'id' | 'updatedAt'> = {
    isEnabled: true,
    calculationStartDate: '',
    projectWork: 10,
    troubleshooting: 15,
    ppmVisit: 12,
    inspection: 20,
    generalTask: 5,
    siteVisit: 10,
    appUpdate: 2,
    projectLead: 5,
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
                isEnabled: weights.isEnabled ?? DEFAULT_WEIGHTS.isEnabled,
                calculationStartDate: weights.calculationStartDate || '',
                projectWork: weights.projectWork ?? DEFAULT_WEIGHTS.projectWork,
                troubleshooting: weights.troubleshooting ?? DEFAULT_WEIGHTS.troubleshooting,
                ppmVisit: weights.ppmVisit ?? DEFAULT_WEIGHTS.ppmVisit,
                inspection: weights.inspection ?? DEFAULT_WEIGHTS.inspection,
                generalTask: weights.generalTask ?? DEFAULT_WEIGHTS.generalTask,
                siteVisit: weights.siteVisit ?? DEFAULT_WEIGHTS.siteVisit,
                appUpdate: weights.appUpdate ?? DEFAULT_WEIGHTS.appUpdate,
                projectLead: weights.projectLead ?? DEFAULT_WEIGHTS.projectLead,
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
                description: 'Point weights and calculation range have been amended.',
            });
            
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
                                <CardDescription>Amend the involvement weighting and calculation period for the staff point system.</CardDescription>
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="flex flex-col items-end gap-1 px-3 py-1 border rounded-lg bg-background shadow-sm">
                                <Label className="text-[9px] font-black uppercase text-muted-foreground leading-none">System Active</Label>
                                <Switch 
                                    checked={formData.isEnabled} 
                                    onCheckedChange={(checked) => setFormData(prev => ({...prev, isEnabled: checked}))}
                                />
                            </div>
                            <Button variant="outline" size="sm" onClick={resetToDefaults} className="h-8 text-[10px] font-black uppercase tracking-widest">
                                <RotateCcw className="h-3 w-3 mr-1.5" /> Reset Defaults
                            </Button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className={cn("pt-8 space-y-8 transition-opacity duration-300", !formData.isEnabled && "opacity-40 grayscale pointer-events-none")}>
                    
                    <div className="p-4 border rounded-lg bg-primary/5 border-primary/20 space-y-4">
                        <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-primary" />
                            <Label htmlFor="startDate" className="text-sm font-black uppercase tracking-widest">Overall Calculation Start Date</Label>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-4 items-end">
                            <div className="grid gap-2 flex-1">
                                <Input 
                                    id="startDate"
                                    type="date" 
                                    value={formData.calculationStartDate || ''} 
                                    onChange={e => setFormData(prev => ({...prev, calculationStartDate: e.target.value}))}
                                    className="h-10 bg-background"
                                />
                                <p className="text-[10px] text-muted-foreground italic">If set, "Overall Points" will only include activities performed on or after this date. Leave blank for lifetime totals.</p>
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => setFormData(prev => ({...prev, calculationStartDate: ''}))} className="text-destructive h-10 px-3">
                                <Trash2 className="h-4 w-4 mr-2" /> Clear Start Date
                            </Button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Project Work</Label>
                                <Badge variant="outline" className="bg-blue-50 text-blue-700 h-5 text-[9px]">Daily Reward</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.projectWork} 
                                    onChange={e => setFormData(prev => ({...prev, projectWork: Number(e.target.value)}))}
                                    className="text-lg font-black text-primary w-24 h-11"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per project day of involvement</span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg border-indigo-400/20 bg-indigo-50/10">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-indigo-700">Project Lead Bonus</Label>
                                <Badge variant="default" className="bg-indigo-600 h-5 text-[9px] font-black uppercase">Leadership Reward</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.projectLead} 
                                    onChange={e => setFormData(prev => ({...prev, projectLead: Number(e.target.value)}))}
                                    className="text-lg font-black text-indigo-700 w-24 h-11 border-indigo-200"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Extra daily points for designated Project Leads</span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Troubleshooting</Label>
                                <Badge variant="outline" className="bg-orange-50 text-orange-700 h-5 text-[9px]">Resolved Session</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.troubleshooting} 
                                    onChange={e => setFormData(prev => ({...prev, troubleshooting: Number(e.target.value)}))}
                                    className="text-lg font-black text-primary w-24 h-11"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per resolved repair session</span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">PPM Maintenance</Label>
                                <Badge variant="outline" className="bg-green-50 text-green-700 h-5 text-[9px]">Completed Visit</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.ppmVisit} 
                                    onChange={e => setFormData(prev => ({...prev, ppmVisit: Number(e.target.value)}))}
                                    className="text-lg font-black text-primary w-24 h-11"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per completed maintenance visit</span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Technical Audits</Label>
                                <Badge variant="outline" className="bg-purple-50 text-purple-700 h-5 text-[9px]">Inspection Report</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.inspection} 
                                    onChange={e => setFormData(prev => ({...prev, inspection: Number(e.target.value)}))}
                                    className="text-lg font-black text-primary w-24 h-11"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per inspection report submitted</span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-teal-700">Site Visits</Label>
                                <Badge variant="outline" className="bg-teal-50 text-teal-700 h-5 text-[9px]">Visit Complete</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.siteVisit} 
                                    onChange={e => setFormData(prev => ({...prev, siteVisit: Number(e.target.value)}))}
                                    className="text-lg font-black text-teal-700 w-24 h-11 border-teal-200"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per site visit marked as Completed</span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg bg-muted/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">General Service Tasks</Label>
                                <Badge variant="outline" className="bg-indigo-50 text-indigo-700 h-5 text-[9px]">Task Complete</Badge>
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

                        <div className="space-y-4 p-4 border rounded-lg border-primary/40 bg-primary/5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-black uppercase tracking-widest text-primary">Application Update</Label>
                                <Badge variant="default" className="h-5 text-[9px] font-black uppercase">Operation Reward</Badge>
                            </div>
                            <div className="flex items-center gap-4">
                                <Input 
                                    type="number" 
                                    value={formData.appUpdate} 
                                    onChange={e => setFormData(prev => ({...prev, appUpdate: Number(e.target.value)}))}
                                    className="text-lg font-black text-primary w-24 h-11 border-primary/30"
                                />
                                <span className="text-sm font-bold text-muted-foreground">Points per app update (Data Entry Operator)</span>
                            </div>
                        </div>
                    </div>

                    <div className="p-4 bg-primary/5 border border-dashed border-primary/20 rounded-lg flex gap-3">
                        <Info className="h-5 w-5 text-primary shrink-0" />
                        <div className="space-y-2">
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                <strong>System Logic:</strong> Points are automatically recalculated across the leaderboard and reports based on these weights and the start date.
                            </p>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                <strong>System Toggle:</strong> Disabling the system will hide point-related data for all users, including the leaderboard.
                            </p>
                        </div>
                    </div>
                </CardContent>
                <CardFooter className="bg-muted/10 border-t py-4 justify-end">
                    <Button onClick={handleSave} disabled={isSaving} className="px-8 font-bold gap-2">
                        {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                        Apply & Save Configuration
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}