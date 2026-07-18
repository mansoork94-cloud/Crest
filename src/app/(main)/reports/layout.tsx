
'use client';

import { useAuth } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  const { profile, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // Allow admin, manager, sales, and office-staff roles to access the reports section
    const allowedRoles = ['admin', 'manager', 'sales', 'office-staff'];
    if (!isLoading && profile && !allowedRoles.includes(profile.role)) {
      router.push('/dashboard');
    }
  }, [profile, isLoading, router]);

  if (isLoading || !profile) {
    return (
        <div>
            <Skeleton className="h-8 w-36 mb-6" />
            <Card>
                <CardHeader>
                    <Skeleton className="h-7 w-48" />
                    <Skeleton className="h-4 w-64 mt-2" />
                </CardHeader>
                <CardContent className="space-y-4 pt-6">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </CardContent>
            </Card>
        </div>
    );
  }

  return <>{children}</>;
}
