'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useAuth, initiateAnonymousSignIn } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Sun } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

export default function AuthPage() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isUserLoading && user) {
      router.push('/projects');
    }
  }, [user, isUserLoading, router]);
  
  const handleAnonymousSignIn = () => {
    initiateAnonymousSignIn(auth);
  };

  if (isUserLoading || user) {
     return (
      <div className="flex h-screen w-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-[250px]" />
            <Skeleton className="h-4 w-[200px]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
            <div className="flex items-center justify-center gap-3 mb-4">
                <div className="bg-primary p-3 rounded-lg flex items-center justify-center">
                    <Sun className="text-primary-foreground size-8" />
                </div>
                <span className="font-headline text-4xl font-bold">Daylight</span>
            </div>
          <CardTitle className="font-headline">Welcome</CardTitle>
          <CardDescription>Sign in to continue to your projects</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
            <Button onClick={handleAnonymousSignIn}>
                Sign In Anonymously
            </Button>
            <p className="text-xs text-center text-muted-foreground">
                More sign-in options coming soon.
            </p>
        </CardContent>
      </Card>
    </div>
  );
}
