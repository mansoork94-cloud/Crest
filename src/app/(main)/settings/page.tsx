'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import type { UserProfile } from '@/lib/types';
import { doc } from 'firebase/firestore';

export default function SettingsPage() {
  const { user } = useUser();
  const firestore = useFirestore();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile } = useDoc<UserProfile>(userProfileRef);

  const isAdmin = userProfile?.role === 'admin';

  return (
    <div>
      <h1 className="text-3xl font-headline font-bold mb-6">Settings</h1>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle>Manage Users</CardTitle>
              <CardDescription>
                  Add, edit, or disable user accounts in the system.
              </CardDescription>
            </CardHeader>
            <CardContent>
                <p className="text-muted-foreground">Only administrators can manage users.</p>
            </CardContent>
            <CardFooter>
                <Button asChild>
                    <Link href="/users">
                        Manage Users <ChevronRight className="ml-2 h-4 w-4" />
                    </Link>
                </Button>
            </CardFooter>
          </Card>
        )}

        <Card>
            <CardHeader>
                <CardTitle>Manage Projects</CardTitle>
                <CardDescription>
                    Create, edit, and delete all projects in the system.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <p className="text-muted-foreground">Only administrators can edit or delete projects.</p>
            </CardContent>
            <CardFooter>
                <Button asChild>
                    <Link href="/settings/projects">
                        Manage Projects <ChevronRight className="ml-2 h-4 w-4" />
                    </Link>
                </Button>
            </CardFooter>
        </Card>
      </div>
    </div>
  );
}
