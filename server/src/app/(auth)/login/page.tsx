'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  ArrowRight,
  ShieldCheck,
  FolderKanban,
  Building2,
  Clock,
} from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { setUser } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (res.ok && data.user) {
        setUser(data.user);
        toast({
          title: 'Login Successful',
          description: `Welcome back, ${data.user.displayName || data.user.email}!`,
        });
        router.push('/dashboard');
        router.refresh();
      } else {
        toast({
          variant: 'destructive',
          title: 'Login Failed',
          description: data.error || 'Invalid credentials',
        });
        setIsLoading(false);
      }
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description: error.message || 'Server error',
      });
      setIsLoading(false);
    }
  };

  return (
    <div
      className="w-full max-w-[920px] rounded-3xl bg-white shadow-[0_24px_64px_-16px_rgba(29,68,45,0.22)] border border-emerald-900/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12"
      suppressHydrationWarning
    >
      {/* Left Brand Showcase Panel */}
      <div className="hidden lg:flex lg:col-span-5 relative flex-col justify-between p-8 text-white bg-gradient-to-br from-[#132e1e] via-[#1d442d] to-[#2e6344] overflow-hidden">
        {/* Decorative light rings */}
        <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-white/5 border border-white/10 pointer-events-none" />
        <div className="absolute -bottom-28 -left-20 w-72 h-72 rounded-full bg-emerald-400/10 blur-2xl pointer-events-none" />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-white/15 border border-white/20 backdrop-blur-md flex items-center justify-center shadow-lg">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-white"
            >
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight leading-none flex items-center gap-1.5">
              CREST
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-300" />
            </div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/80 mt-1">
              Infratech Solutions
            </p>
          </div>
        </div>

        {/* Center Pitch & Features */}
        <div className="relative z-10 space-y-6 my-8">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold leading-snug tracking-tight text-white">
              ELV, Security &amp; Field Operations Hub
            </h1>
            <p className="text-xs leading-relaxed text-emerald-100/80">
              Unified workspace for project execution, AMC compliance, site surveys, and team attendance.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-white/[0.07] border border-white/10 backdrop-blur-xs">
              <div className="p-2 rounded-xl bg-emerald-400/15 text-emerald-200 shrink-0">
                <FolderKanban className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Projects &amp; Work Scopes</p>
                <p className="text-[11px] text-emerald-100/75 leading-snug mt-0.5">
                  Track deliverables, daily logs, and multi-site progress live.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-2xl bg-white/[0.07] border border-white/10 backdrop-blur-xs">
              <div className="p-2 rounded-xl bg-emerald-400/15 text-emerald-200 shrink-0">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">AMC &amp; Site Inventory</p>
                <p className="text-[11px] text-emerald-100/75 leading-snug mt-0.5">
                  ADMCC/SIRA contracts, PPM schedules, NVRs &amp; cameras.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-2xl bg-white/[0.07] border border-white/10 backdrop-blur-xs">
              <div className="p-2 rounded-xl bg-emerald-400/15 text-emerald-200 shrink-0">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Attendance &amp; HR</p>
                <p className="text-[11px] text-emerald-100/75 leading-snug mt-0.5">
                  Biometric ZKTeco sync, mobile check-in &amp; staff requests.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Security Badge */}
        <div className="relative z-10 flex items-center gap-2 text-[11px] text-emerald-200/80 pt-4 border-t border-white/10">
          <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" />
          <span>Protected Enterprise Workspace</span>
        </div>
      </div>

      {/* Right Sign-In Form Panel */}
      <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-center bg-white">
        {/* Mobile Brand Header */}
        <div className="flex lg:hidden items-center gap-3 mb-7">
          <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-[#1d442d] to-[#3f825a] flex items-center justify-center text-white shadow-md">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
            </svg>
          </div>
          <div>
            <div className="text-base font-extrabold text-[#1d442d] leading-none">CREST</div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400 mt-0.5">
              Infratech Solutions
            </p>
          </div>
        </div>

        <div className="space-y-1.5 mb-7">
          <h2 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-gray-900">
            Welcome back
          </h2>
          <p className="text-xs sm:text-sm text-gray-500">
            Enter your email and password to sign in to your workspace.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5" suppressHydrationWarning>
          <div className="space-y-1.5" suppressHydrationWarning>
            <Label
              htmlFor="email"
              className="text-[11px] font-bold uppercase tracking-wider text-gray-500"
            >
              Email Address
            </Label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-gray-400" />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="name@crest-infratech.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10 h-11 rounded-xl text-sm bg-[#f8fbf9] border-emerald-200/80 focus:bg-white focus-visible:ring-[#1d442d] transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5" suppressHydrationWarning>
            <Label
              htmlFor="password"
              className="text-[11px] font-bold uppercase tracking-wider text-gray-500"
            >
              Password
            </Label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-gray-400" />
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-10 pr-10 h-11 rounded-xl text-sm bg-[#f8fbf9] border-emerald-200/80 focus:bg-white focus-visible:ring-[#1d442d] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3.5 top-3.5 text-gray-400 hover:text-[#1d442d] transition-colors"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-xl h-11 text-sm font-bold bg-gradient-to-r from-[#1d442d] via-[#26563a] to-[#34704d] hover:from-[#163623] hover:to-[#28593c] text-white shadow-lg shadow-emerald-950/15 transition-all hover:scale-[1.005] active:scale-[0.995]"
          >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isLoading ? 'Signing in...' : 'Sign In'}
            {!isLoading && <ArrowRight className="ml-2 h-4 w-4" />}
          </Button>
        </form>

        <div className="mt-7 pt-6 border-t border-gray-100 text-center">
          <p className="text-xs text-gray-500">
            Don&apos;t have an account?{' '}
            <Link
              href="/signup"
              className="font-bold text-[#1d442d] hover:text-[#2e6344] hover:underline underline-offset-4 transition-colors"
            >
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
