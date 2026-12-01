'use client';
import { useParams, useRouter } from 'next/navigation';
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

export default function AmcDetailsPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const params = useParams<{ amcId: string }>();
    const amcId = params.amcId;
    const [editingVisit, setEditingVisit] = useState<PPMVisit | null>(null);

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
            <div className="space-y-5 p-3 sm:p-5 max-w-7xl mx-auto">
                <Skeleton className="h-8 w-36 rounded-lg" />
                <Card className="rounded-xl border border-gray-100">
                    <CardHeader className="py-4">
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
            <div className="space-y-5 p-3 sm:p-5 max-w-7xl mx-auto">
                <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => router.back()} 
                    className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors mb-2"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to AMCs
                </Button>
                <Card className="rounded-xl border border-gray-100 p-8 text-center bg-white">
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
            {/* Top Navigation Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => router.back()} 
                        className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors shrink-0"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to AMCs
                    </Button>
                </div>

                <Button asChild className="rounded-lg px-4 h-8.5 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all self-start sm:self-auto">
                    <Link href={`/amc/${amc.id}/edit`}>
                        <Edit className="mr-1.5 h-3.5 w-3.5" /> Edit AMC Contract
                    </Link>
                </Button>
            </div>

            {/* Main Header Card */}
            <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4 px-5 sm:px-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-sm shadow-xs shrink-0 mt-0.5">
                                {amc.name ? amc.name.charAt(0).toUpperCase() : 'A'}
                            </div>
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h1 className="text-xl font-bold text-gray-900 tracking-tight">{amc.name}</h1>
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
                                <CardDescription className="text-xs text-gray-500 mt-1 flex items-center gap-1.5">
                                    <Building2 className="h-3.5 w-3.5 text-gray-400" />
                                    <span>Client Organization: <strong className="text-gray-700">{amc.clientName}</strong></span>
                                </CardDescription>
                            </div>
                        </div>

                        {amc.contractValue > 0 && (
                            <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl px-4 py-2.5 text-right shrink-0">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#2e5b3e]">Contract Value</p>
                                <p className="text-lg font-extrabold text-gray-900">{amc.contractValue.toLocaleString()} AED</p>
                            </div>
                        )}
                    </div>
                </CardHeader>

                <CardContent className="p-5 sm:p-6">
                    {/* KPI Quick Info Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
                        <div className="p-3 rounded-xl border border-gray-100 bg-gray-50/50 flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-emerald-50 text-[#52ab76]">
                                <Building2 className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Client Name</p>
                                <p className="text-xs font-bold text-gray-900 truncate">{amc.clientName}</p>
                            </div>
                        </div>

                        <div className="p-3 rounded-xl border border-gray-100 bg-gray-50/50 flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                                <Tag className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Site Type / Scope</p>
                                <p className="text-xs font-bold text-gray-900 truncate">{amc.siteType || amc.amcType || 'N/A'}</p>
                            </div>
                        </div>

                        <div className="p-3 rounded-xl border border-gray-100 bg-gray-50/50 flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-emerald-50 text-[#2e5b3e]">
                                <ShieldCheck className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Entity ID</p>
                                <p className="text-xs font-bold font-mono text-gray-900 truncate">{amc.mccId || 'N/A'}</p>
                            </div>
                        </div>

                        <div className="p-3 rounded-xl border border-gray-100 bg-gray-50/50 flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
                                <Clock className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">PPM Visits</p>
                                <p className="text-xs font-bold text-gray-900 truncate">{completedVisitsCount} / {totalVisitsCount} Completed</p>
                            </div>
                        </div>
                    </div>

                    {/* Detailed Info Grid */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                            <Wrench className="h-4 w-4 text-[#52ab76]" />
                            <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">Contract Specifications</h3>
                        </div>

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
        </div>
    )
}

