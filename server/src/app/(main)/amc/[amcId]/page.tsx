'use client';
import { useParams, useRouter } from 'next/navigation';
import { PageHeroBanner, MatrixKpiCard, MatrixKpiGrid } from '@/components/layout/page-hero-banner';
import { useFirestore, useDoc, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { AMC, PPMVisit } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { 
  ArrowLeft, 
  Edit, 
  Wrench, 
  Building2, 
  Calendar, 
  ShieldCheck, 
  Shield, 
  DollarSign, 
  Tag, 
  Clock
} from 'lucide-react';
import { format } from 'date-fns';
import PpmSchedule from '@/components/amc/ppm-schedule';
import { useState } from 'react';
import EditPpmVisitForm from '@/components/amc/edit-ppm-visit-form';
import { AmcFormDialog } from '@/components/amc/amc-form-dialog';

export default function AmcDetailsPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const params = useParams<{ amcId: string }>();
    const amcId = params.amcId;
    const [editingVisit, setEditingVisit] = useState<PPMVisit | null>(null);
    const [showEditAmcDialog, setShowEditAmcDialog] = useState(false);

    const amcRef = useMemoFirebase(() => {
        if (!firestore || !amcId) return null;
        return doc(firestore, 'amcs', amcId);
    }, [firestore, amcId]);
    const { data: amc, isLoading: isAmcLoading } = useDoc<AMC>(amcRef);

    const handleUpdateVisit = (updatedVisit: PPMVisit) => {
        if (!firestore || !amc) return;
        
        // Find the original visit state to compare
        const originalVisit = amc.ppmVisits?.find(v => v.id === updatedVisit.id);

        // If status changed back to 'Scheduled', clear the reportId to allow creating a new report.
        if (originalVisit && originalVisit.status !== 'Scheduled' && updatedVisit.status === 'Scheduled') {
            delete updatedVisit.reportId;
        }

        const updatedVisits = (amc.ppmVisits || []).map(v => v.id === updatedVisit.id ? updatedVisit : v);
        const amcDocRef = doc(firestore, 'amcs', amc.id);

        const allMemberUids = updatedVisits.flatMap(v => v.members?.map(m => m.uid) || []);
        const memberUids = [...new Set(allMemberUids)];

        updateDocumentNonBlocking(amcDocRef, { ppmVisits: updatedVisits, memberUids });
        setEditingVisit(null);
    }

    if (isAmcLoading) {
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <Skeleton className="h-24 w-full rounded-2xl" />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <Skeleton className="h-20 rounded-xl" />
                    <Skeleton className="h-20 rounded-xl" />
                    <Skeleton className="h-20 rounded-xl" />
                    <Skeleton className="h-20 rounded-xl" />
                </div>
                <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                    <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4">
                        <Skeleton className="h-7 w-48 rounded-md" />
                        <Skeleton className="h-4 w-64 mt-2 rounded-md" />
                    </CardHeader>
                    <CardContent className="space-y-6 pt-6">
                        <Skeleton className="h-10 w-full rounded-lg" />
                        <Skeleton className="h-96 w-full rounded-lg" />
                    </CardContent>
                </Card>
            </div>
        );
    }
    
    if (!amc) {
        return (
            <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
                <PageHeroBanner
                    title="AMC Not Found"
                    subtitle="The requested maintenance contract could not be located."
                    icon={<Wrench className="h-5 w-5" />}
                    actions={
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.back()}
                            className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                        >
                            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                            Back to AMCs
                        </Button>
                    }
                />
                <Card className="rounded-xl border border-gray-100 p-8 text-center bg-white shadow-sm">
                    <Wrench className="h-10 w-10 text-gray-400 mx-auto mb-3" />
                    <h2 className="text-lg font-bold text-gray-900">AMC Not Found</h2>
                    <p className="text-xs text-gray-500 mt-1">The requested maintenance contract could not be located.</p>
                </Card>
            </div>
        );
    }

    const completedVisitsCount = amc.ppmVisits?.filter(v => v.status === 'Completed').length || 0;
    const totalVisitsCount = amc.ppmVisits?.length || 0;

    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title={amc.name}
                subtitle={`Client Organization: ${amc.clientName}`}
                badge={`${amc.amcType || 'NONE'} • ${amc.status === 'active' ? 'Active' : amc.status || 'Inactive'}`}
                icon={<Wrench className="h-5 w-5" />}
                actions={
                    <>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.back()}
                            className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                        >
                            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                            Back to AMCs
                        </Button>
                        <Button
                            type="button"
                            onClick={() => setShowEditAmcDialog(true)}
                            className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all"
                        >
                            <Edit className="mr-1.5 h-3.5 w-3.5" /> Edit AMC Contract
                        </Button>
                    </>
                }
            />

            <MatrixKpiGrid>
                <MatrixKpiCard
                    label="Contract Value"
                    value={amc.contractValue > 0 ? `${amc.contractValue.toLocaleString()} AED` : 'N/A'}
                    icon={<DollarSign className="h-4.5 w-4.5" />}
                    valueClassName="text-[#2e5b3e]"
                />
                <MatrixKpiCard
                    label="Site Type / Scope"
                    value={amc.siteType || amc.amcType || 'N/A'}
                    icon={<Tag className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-indigo-50 text-indigo-600"
                />
                <MatrixKpiCard
                    label="Entity ID"
                    value={amc.mccId || 'N/A'}
                    icon={<ShieldCheck className="h-4.5 w-4.5" />}
                    valueClassName="font-mono"
                />
                <MatrixKpiCard
                    label="PPM Visits"
                    value={`${completedVisitsCount} / ${totalVisitsCount} Completed`}
                    icon={<Clock className="h-4.5 w-4.5" />}
                    iconBgClassName="bg-amber-50 text-amber-600"
                />
            </MatrixKpiGrid>

            {/* Main Contract Specifications Card */}
            <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2">
                            <Wrench className="h-4 w-4 text-[#52ab76]" />
                            <CardTitle className="text-sm font-bold uppercase tracking-wider text-[#2e5b3e]">Contract Specifications</CardTitle>
                        </div>
                        <div className="flex items-center gap-2">
                            <Badge 
                                variant="outline" 
                                className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                                    amc.amcType === 'ADMCC' 
                                        ? 'bg-emerald-50 text-[#2e5b3e] border-emerald-200' 
                                        : amc.amcType === 'SIRA' 
                                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200' 
                                        : 'bg-gray-50 text-gray-700 border-gray-200'
                                }`}
                            >
                                {amc.amcType || 'NONE'}
                            </Badge>
                            <Badge 
                                variant="outline" 
                                className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                    amc.status === 'active'
                                        ? 'bg-emerald-50 text-[#2e5b3e] border-emerald-200/80'
                                        : 'bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                            >
                                <span className={`h-1.5 w-1.5 rounded-full ${amc.status === 'active' ? 'bg-[#52ab76]' : 'bg-rose-500'}`} />
                                {amc.status === 'active' ? 'Active' : amc.status || 'Inactive'}
                            </Badge>
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="p-5 sm:p-6">
                    {/* Detailed Info Grid */}
                    <div className="space-y-4">

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                            <div className="space-y-1">
                                <span className="text-gray-500 font-medium">Contract Type</span>
                                <p className="font-semibold text-gray-900">{amc.amcType}</p>
                            </div>
                            <div className="space-y-1">
                                <span className="text-gray-500 font-medium">Site Type</span>
                                <p className="font-semibold text-gray-900">{amc.siteType || 'N/A'}</p>
                            </div>
                            {amc.amcType === 'ADMCC' && (
                                <div className="space-y-1">
                                    <span className="text-gray-500 font-medium">Entity ID</span>
                                    <p className="font-mono font-semibold text-gray-900">{amc.mccId || 'N/A'}</p>
                                </div>
                            )}
                            {amc.amcType === 'ADMCC' && (
                                <div className="space-y-1">
                                    <span className="text-gray-500 font-medium">Total Registered Cameras</span>
                                    <p className="font-semibold text-gray-900">{amc.totalCamera ?? 'N/A'}</p>
                                </div>
                            )}
                            {amc.amcType === 'ADMCC' && (
                                <div className="space-y-1">
                                    <span className="text-gray-500 font-medium">Total Registered NVRs</span>
                                    <p className="font-semibold text-gray-900">{amc.totalNVR ?? 'N/A'}</p>
                                </div>
                            )}
                            <div className="space-y-1">
                                <span className="text-gray-500 font-medium">Start Date</span>
                                <p className="font-semibold text-gray-900">{amc.startDate ? format(new Date(amc.startDate), 'MMM dd, yyyy') : 'N/A'}</p>
                            </div>
                            <div className="space-y-1">
                                <span className="text-gray-500 font-medium">End Date</span>
                                <p className="font-semibold text-gray-900">{amc.endDate ? format(new Date(amc.endDate), 'MMM dd, yyyy') : 'N/A'}</p>
                            </div>
                            <div className="space-y-1">
                                <span className="text-gray-500 font-medium">Contract Value</span>
                                <p className="font-semibold text-gray-900">{(amc.contractValue || 0).toLocaleString()} AED</p>
                            </div>
                            <div className="space-y-1">
                                <span className="text-gray-500 font-medium">PPM Frequency</span>
                                <p className="font-semibold text-gray-900">{amc.ppmFrequency} visit(s) / year</p>
                            </div>
                            <div className="space-y-1">
                                <span className="text-gray-500 font-medium">Entity Status</span>
                                <p className="font-semibold text-gray-900 capitalize">{amc.entityStatus || 'N/A'}</p>
                            </div>
                        </div>

                        {amc.details && (
                            <div className="mt-4 pt-3 border-t border-gray-100">
                                <span className="text-xs font-semibold text-gray-500 block mb-1">Contract Notes & Scope Details:</span>
                                <p className="text-xs text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-100 whitespace-pre-wrap">{amc.details}</p>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* PPM Schedule Section */}
            <PpmSchedule amc={amc} onEditVisit={setEditingVisit} />

            {/* Edit PPM Visit Modal / Inline Form */}
            {editingVisit && (
                <div className="mt-6">
                    <EditPpmVisitForm
                        amcId={amcId}
                        visit={editingVisit}
                        onSave={handleUpdateVisit}
                        onCancel={() => setEditingVisit(null)}
                    />
                </div>
            )}
            {/* Edit AMC Sub-Window */}
            <AmcFormDialog
                open={showEditAmcDialog}
                onOpenChange={setShowEditAmcDialog}
                editingAmc={amc}
            />
        </div>
    )
}

