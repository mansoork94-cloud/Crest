'use client';
import { apiFetch } from '@/lib/api-client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Mail, Lock, Eye, EyeOff, User, Phone, Loader2, CheckCircle2, ArrowRight } from 'lucide-react';

export default function SignupPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const { toast } = useToast();

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast({
        variant: 'destructive',
        title: 'Passwords do not match',
        description: 'Please re-enter your password to confirm.',
      });
      return;
    }
    
    setIsLoading(true);

    try {
      const res = await apiFetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, firstName, lastName, phoneNumber }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to register account');
      }

      toast({
        title: "Account Created (Inactive)",
        description: "Your account has been created. An administrator must activate your account before you can log in.",
      });
      setIsSuccess(true);
      setIsLoading(false);

    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Signup Failed',
        description: error.message,
      });
      setIsLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <Card className="w-full max-w-md rounded-3xl border border-border/80 bg-card/95 shadow-2xl backdrop-blur-xl p-6 text-center" suppressHydrationWarning>
        <CardHeader suppressHydrationWarning>
          <div className="flex flex-col items-center justify-center space-y-3">
            <div className="p-3 rounded-full bg-emerald-500/10 text-emerald-500">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <CardTitle className="text-2xl font-headline font-bold" suppressHydrationWarning>Account Created</CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-2 leading-relaxed" suppressHydrationWarning>
              Your account has been registered successfully, but is currently <strong>inactive</strong>. An administrator must approve and activate your account before you can log in.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent suppressHydrationWarning className="pt-2">
          <Button className="w-full rounded-xl h-11 font-semibold" asChild>
            <Link href="/login">Back to Login</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md rounded-3xl border border-border/80 bg-card/95 shadow-2xl backdrop-blur-xl overflow-hidden my-8" suppressHydrationWarning>
      <CardHeader className="pb-4 pt-8 text-center" suppressHydrationWarning>
        <div className="flex flex-col items-center justify-center space-y-3" suppressHydrationWarning>
          <div className="relative group" suppressHydrationWarning>
            <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-primary to-emerald-500 blur opacity-40 group-hover:opacity-75 transition-opacity" />
            <div className="relative bg-primary p-3 rounded-2xl shadow-lg flex items-center justify-center text-primary-foreground">
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path>
              </svg>
            </div>
          </div>

          <div className="space-y-1">
            <CardTitle className="text-2xl font-headline font-bold tracking-tight">Create an Account</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Enter your details to register for a Crest workspace account.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-8 py-4" suppressHydrationWarning>
        <form onSubmit={handleSignup} className="space-y-4" suppressHydrationWarning>
          <div className="grid grid-cols-2 gap-3" suppressHydrationWarning>
            <div className="space-y-1.5" suppressHydrationWarning>
              <Label htmlFor="firstName" className="text-xs font-semibold text-foreground/90">First Name <span className="text-destructive">*</span></Label>
              <div className="relative">
                <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="firstName"
                  type="text"
                  placeholder="John"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="pl-9 h-10 rounded-xl text-xs bg-background/50 border-border/70 focus:bg-background"
                />
              </div>
            </div>

            <div className="space-y-1.5" suppressHydrationWarning>
              <Label htmlFor="lastName" className="text-xs font-semibold text-foreground/90">Last Name <span className="text-destructive">*</span></Label>
              <div className="relative">
                <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="lastName"
                  type="text"
                  placeholder="Doe"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="pl-9 h-10 rounded-xl text-xs bg-background/50 border-border/70 focus:bg-background"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5" suppressHydrationWarning>
            <Label htmlFor="email" className="text-xs font-semibold text-foreground/90">Email Address <span className="text-destructive">*</span></Label>
            <div className="relative">
              <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                placeholder="john.doe@example.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9 h-10 rounded-xl text-xs bg-background/50 border-border/70 focus:bg-background"
              />
            </div>
          </div>

          <div className="space-y-1.5" suppressHydrationWarning>
            <Label htmlFor="phoneNumber" className="text-xs font-semibold text-foreground/90">Phone Number <span className="text-muted-foreground font-normal">(Optional)</span></Label>
            <div className="relative">
              <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                id="phoneNumber"
                type="tel"
                placeholder="+971 50 123 4567"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="pl-9 h-10 rounded-xl text-xs bg-background/50 border-border/70 focus:bg-background"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3" suppressHydrationWarning>
            <div className="space-y-1.5" suppressHydrationWarning>
              <Label htmlFor="password" className="text-xs font-semibold text-foreground/90">Password <span className="text-destructive">*</span></Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 pr-8 h-10 rounded-xl text-xs bg-background/50 border-border/70 focus:bg-background"
                />
              </div>
            </div>

            <div className="space-y-1.5" suppressHydrationWarning>
              <Label htmlFor="confirmPassword" className="text-xs font-semibold text-foreground/90">Confirm <span className="text-destructive">*</span></Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pl-9 pr-8 h-10 rounded-xl text-xs bg-background/50 border-border/70 focus:bg-background"
                />
              </div>
            </div>
          </div>

          <Button 
            className="w-full rounded-xl h-11 font-semibold shadow-md shadow-primary/20 transition-all hover:scale-[1.01] active:scale-[0.99] mt-2" 
            type="submit" 
            disabled={isLoading}
          >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isLoading ? 'Registering...' : 'Register Account'}
            {!isLoading && <ArrowRight className="ml-1.5 h-4 w-4" />}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="pb-8 pt-2 text-center" suppressHydrationWarning>
        <p className="w-full text-xs text-muted-foreground">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-bold text-primary hover:underline underline-offset-4 transition-colors"
          >
            Sign in here
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}
