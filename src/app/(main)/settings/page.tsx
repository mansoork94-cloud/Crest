'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export default function SettingsPage() {
  const { profile, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
      router.push('/dashboard');
    }
  }, [profile, isAuthLoading, router]);

  const isAllowed = profile?.role === 'admin' || profile?.role === 'manager';

  if (isAuthLoading || !isAllowed) {
      return (
          <div>
              <h1 className="text-3xl font-headline font-bold mb-6">Settings</h1>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  <Skeleton className="h-64 w-full" />
              </div>
          </div>
      )
  }

  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Settings</h1>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card>
            <CardHeader>
                <CardTitle>Manage Projects</CardTitle>
                <CardDescription>
                    Create, edit, and delete all projects in the system.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <p className="text-muted-foreground">Manage all system projects.</p>
            </CardContent>
            <CardFooter>
                <Button asChild>
                    <Link href="/settings/projects">
                        Manage Projects <ChevronRight className="ml-2 h-4 w-4" />
                    </Link>
                </Button>
            </CardFooter>
        </Card>
        <Card>
            <CardHeader>
                <CardTitle>Company Profile</CardTitle>
                <CardDescription>
                    Manage your company's profile information.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <p className="text-muted-foreground">Update your company logo, address, and contact details.</p>
            </CardContent>
            <CardFooter>
                <Button asChild>
                    <Link href="/settings/company-profile">
                        Manage Profile <ChevronRight className="ml-2 h-4 w-4" />
                    </Link>
                </Button>
            </CardFooter>
        </Card>
      </div>
    </div>
  );
}
