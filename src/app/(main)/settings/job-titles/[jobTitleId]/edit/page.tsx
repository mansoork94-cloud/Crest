'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { JobTitleDoc } from '@/lib/types';
import { useParams, useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function EditJobTitlePage() {
  const [name, setName] = useState('');
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ jobTitleId: string }>();
  const jobTitleId = params.jobTitleId;
  const { toast } = useToast();

  const jobTitleRef = useMemoFirebase(() => {
    if (!firestore || !jobTitleId) return null;
    return doc(firestore, 'jobTitles', jobTitleId);
  }, [firestore, jobTitleId]);
  const { data: jobTitle, isLoading } = useDoc<JobTitleDoc>(jobTitleRef);

  useEffect(() => {
    if (jobTitle) {
      setName(jobTitle.name);
    }
  }, [jobTitle]);

  const handleSaveChanges = () => {
    if (!firestore || !name || !jobTitle) return;

    const docRef = doc(firestore, 'jobTitles', jobTitle.id);
    updateDocumentNonBlocking(docRef, { name });

    toast({
      title: 'Job Title Updated',
      description: 'The job title has been saved.',
    });
    router.push('/settings/job-titles');
    window.location.reload();
  };

  if (isLoading) {
    return <Skeleton className="h-full w-full" />;
  }

  if (!jobTitle) {
    return <div>Job title not found.</div>;
  }

  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/settings/job-titles">
                <ArrowLeft />
                Back to Job Titles
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle>Edit Job Title</CardTitle>
                <CardDescription>
                    Update the name for this job title.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4 py-4">
                    <div className="grid gap-2">
                        <Label htmlFor="job-title-name">Job Title Name</Label>
                        <Input 
                            id="job-title-name" 
                            value={name} 
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Lead Designer"
                        />
                    </div>
                    <div className="flex justify-end">
                        <Button onClick={handleSaveChanges} disabled={!name}>Save Changes</Button>
                    </div>
                </div>
            </CardContent>
        </Card>
    </div>
  );
}
