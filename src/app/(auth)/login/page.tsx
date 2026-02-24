
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import type { UserProfile } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const auth = getAuth();
    
    if (!firestore) {
        toast({
            variant: 'destructive',
            title: 'Login Failed',
            description: 'Could not connect to the database.',
        });
        setIsLoading(false);
        return;
    }

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      // Check user profile status in Firestore
      const userDocRef = doc(firestore, 'users', user.uid);
      const userDocSnap = await getDoc(userDocRef);

      if (userDocSnap.exists()) {
        const userProfile = userDocSnap.data() as UserProfile;
        if (userProfile.status === 'active') {
          // Record login time and history
          const now = new Date().toISOString();
          await updateDoc(userDocRef, {
            lastLoginAt: now,
            loginHistory: arrayUnion(now)
          });
          
          router.push('/dashboard');
        } else {
          await signOut(auth);
          toast({
            variant: 'destructive',
            title: 'Login Denied',
            description: 'Your account is pending approval or has been disabled.',
            duration: 5000,
          });
          setIsLoading(false);
        }
      } else {
        // This case should ideally not happen if signup is robust
        await signOut(auth);
        toast({
          variant: 'destructive',
          title: 'Login Failed',
          description: 'Your user profile could not be found. Please contact an admin.',
        });
        setIsLoading(false);
      }
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description: error.message,
      });
      setIsLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-sm">
        <CardHeader>
            <div className="flex flex-col items-center text-center">
                 <div className="bg-primary p-3 rounded-lg flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
                </div>
                <CardTitle className="text-2xl font-headline font-bold">Crest</CardTitle>
                <CardDescription className="text-balance text-muted-foreground">
                    Enter your credentials to access your account
                </CardDescription>
            </div>
        </CardHeader>
        <CardContent>
            <form onSubmit={handleLogin} className="grid gap-4">
                <div className="grid gap-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                    id="email"
                    type="email"
                    placeholder="m@example.com"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="password">Password</Label>
                    <Input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    />
                </div>
                <Button className="w-full" type="submit" disabled={isLoading}>
                    {isLoading ? 'Logging in...' : 'Login'}
                </Button>
            </form>
        </CardContent>
        <CardFooter>
            <p className="w-full text-center text-sm text-muted-foreground">
                Don&apos;t have an account?{' '}
                <Link
                href="/signup"
                className="font-semibold text-primary underline-offset-4 hover:underline"
                >
                Sign up
                </Link>
            </p>
        </CardFooter>
    </Card>
  );
}
