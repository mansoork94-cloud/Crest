'use client';

import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import type { SiteDetail, Project } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import GroupTaskForm from '@/components/projects/group-task-form';
import { useToast } from '@/hooks/use-toast';
import { useMemo, Suspense } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

function SiteDailyTasksContent() {
  const params = useParams<{ siteDetailId: string }>();
  const searchParams = useSearchParams();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  
  const siteDetailId = params.siteDetailId;
  const initialDate = searchParams.get('date');

  const siteDetailRef = useMemoFirebase(() => (firestore ? doc(firestore, 'siteDetails', siteDetailId) : null), [firestore, siteDetailId]);
  const { data: siteDetail, isLoading } = useDoc<SiteDetail>(siteDetailRef);

  const adaptedSiteAsProject = useMemo(() => {
    if (!siteDetail) return null;
    return {
      id: siteDetail.id,
      name: siteDetail.name,
      clientName: siteDetail.clientName,
      clientId: siteDetail.clientId,
      workScopes: siteDetail.workScopes || [],
      groupWorkLogs: siteDetail.groupWorkLogs || [],
      description: siteDetail.notes || '',
      category: 'Site Work',
      members: [],
      memberUids: [],
      createdAt: siteDetail.createdAt,
      updatedAt: siteDetail.createdAt,
    } as Project;
  }, [siteDetail]);

  const handleUpdateSite = async (updatedSiteAsProject: Project) => {
    if (!siteDetailRef) return;
    
    await updateDoc(siteDetailRef, {
        workScopes: updatedSiteAsProject.workScopes,
        groupWorkLogs: updatedSiteAsProject.groupWorkLogs,
    });
    
    toast({ title: 'Daily Log Saved' });
    router.push(`/site-details/${siteDetailId}?tab=work-scopes`);
  };

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }
  if (!siteDetail || !adaptedSiteAsProject) {
    return <div className="p-6 text-center text-xs text-gray-500">Site not found.</div>;
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title={`${siteDetail.name} — Daily Group Tasks`}
        subtitle={`Log and manage daily site work logs for ${siteDetail.clientName}.`}
        badge={initialDate || 'Daily Log'}
        icon={<ClipboardList className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            onClick={() => router.back()}
            className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl h-9 px-3.5 text-xs font-bold gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {siteDetail.name}
          </Button>
        }
      />
      <GroupTaskForm 
          project={adaptedSiteAsProject} 
          initialDate={initialDate || undefined}
          isEmbedded={true}
          onSave={handleUpdateSite}
      />
    </div>
  );
}

export default function SiteDailyTasksPage() {
  return (
    <Suspense fallback={<Skeleton className="h-screen w-full" />}>
      <SiteDailyTasksContent />
    </Suspense>
  );
}