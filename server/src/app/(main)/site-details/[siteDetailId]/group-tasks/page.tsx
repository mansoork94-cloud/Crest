'use client';

import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import type { SiteDetail, Project } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import GroupTaskForm from '@/components/projects/group-task-form';
import { useToast } from '@/hooks/use-toast';
import { useMemo, Suspense } from 'react';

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

  if (isLoading) return <Skeleton className="h-screen w-full" />;
  if (!siteDetail || !adaptedSiteAsProject) return <div>Site not found.</div>;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
        <Button variant="ghost" onClick={() => router.back()} className="mb-2">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to {siteDetail.name}
        </Button>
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