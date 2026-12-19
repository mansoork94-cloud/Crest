'use client';

import { useState } from 'react';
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
  User,
  Phone,
  Loader2,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  UserCheck,
  BellRing,
  Smartphone,
} from 'lucide-react';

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
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, firstName, lastName, phoneNumber }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to register account');
      }

      toast({
        title: 'Account Created (Pending Approval)',
        description:
          'Your account has been created. An administrator must activate your account before you can log in.',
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
      <div
        className="w-full max-w-md rounded-3xl bg-white shadow-[0_24px_64px_-16px_rgba(29,68,45,0.22)] border border-emerald-900/10 overflow-hidden"
        suppressHydrationWarning
      >
        <div className="bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-6 py-6 text-center text-white">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center mb-3 shadow-md">
            <CheckCircle2 className="h-8 w-8 text-emerald-200" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight">Account Registered</h1>
          <p className="text-xs text-emerald-100/90 mt-1">Pending Administrator Approval</p>
        </div>

        <div className="p-6 sm:p-7 text-center space-y-5">
          <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
            Your account has been created successfully and is currently{' '}
            <strong className="text-gray-900">pending activation</strong>. An administrator has been
            notified and will activate your access shortly.
          </p>

          <Button
            asChild
            className="w-full rounded-xl h-11 text-sm font-bold bg-gradient-to-r from-[#1d442d] via-[#26563a] to-[#34704d] hover:from-[#163623] hover:to-[#28593c] text-white shadow-lg shadow-emerald-950/15"
          >
            <Link href="/login">
              Back to Sign In
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full max-w-[960px] rounded-3xl bg-white shadow-[0_24px_64px_-16px_rgba(29,68,45,0.22)] border border-emerald-900/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12 my-4"
      suppressHydrationWarning
    >
      {/* Left Brand Showcase Panel */}
      <div className="hidden lg:flex lg:col-span-5 relative flex-col justify-between p-8 text-white bg-gradient-to-br from-[#132e1e] via-[#1d442d] to-[#2e6344] overflow-hidden">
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

        {/* Center Onboarding Info */}
        <div className="relative z-10 space-y-6 my-8">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold leading-snug tracking-tight text-white">
              Join the CREST Operations Team
            </h1>
            <p className="text-xs leading-relaxed text-emerald-100/80">
              Create your staff or client account to access live projects, schedules, and mobile field tools.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-white/[0.07] border border-white/10 backdrop-blur-xs">
              <div className="p-2 rounded-xl bg-emerald-400/15 text-emerald-200 shrink-0">
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Admin-Verified Access</p>
                <p className="text-[11px] text-emerald-100/75 leading-snug mt-0.5">
                  New registrations are reviewed and assigned the right role by management.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-2xl bg-white/[0.07] border border-white/10 backdrop-blur-xs">
              <div className="p-2 rounded-xl bg-emerald-400/15 text-emerald-200 shrink-0">
                <BellRing className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Instant Alerts</p>
                <p className="text-[11px] text-emerald-100/75 leading-snug mt-0.5">
                  Stay updated on assigned jobs, daily schedules, and announcements.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-2xl bg-white/[0.07] border border-white/10 backdrop-blur-xs">
              <div className="p-2 rounded-xl bg-emerald-400/15 text-emerald-200 shrink-0">
                <Smartphone className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Web &amp; Mobile Sync</p>
                <p className="text-[11px] text-emerald-100/75 leading-snug mt-0.5">
                  Use the same credentials across desktop browser, Android, and iOS.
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

      {/* Right Registration Form Panel */}
      <div className="lg:col-span-7 p-6 sm:p-9 lg:p-10 flex flex-col justify-center bg-white">
        {/* Mobile Brand Header */}
        <div className="flex lg:hidden items-center gap-3 mb-6">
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

        <div className="space-y-1 mb-6">
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">
            Create an account
          </h2>
          <p className="text-xs sm:text-sm text-gray-500">
            Fill in your details below to register for a CREST workspace account.
          </p>
        </div>

        <form onSubmit={handleSignup} className="space-y-4" suppressHydrationWarning>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5" suppressHydrationWarning>
            <div className="space-y-1.5" suppressHydrationWarning>
              <Label
                htmlFor="firstName"
                className="text-[11px] font-bold uppercase tracking-wider text-gray-500"
              >
                First Name <span className="text-rose-500">*</span>
              </Label>
              <div className="relative">
                <User className="absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
                <Input
                  id="firstName"
                  type="text"
                  autoComplete="given-name"
                  placeholder="John"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="pl-10 h-10 rounded-xl text-sm bg-[#f8fbf9] border-emerald-200/80 focus:bg-white focus-visible:ring-[#1d442d]"
                />
              </div>
            </div>

            <div className="space-y-1.5" suppressHydrationWarning>
              <Label
                htmlFor="lastName"
                className="text-[11px] font-bold uppercase tracking-wider text-gray-500"
              >
                Last Name <span className="text-rose-500">*</span>
              </Label>
              <div className="relative">
                <User className="absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
                <Input
                  id="lastName"
                  type="text"
                  autoComplete="family-name"
                  placeholder="Doe"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="pl-10 h-10 rounded-xl text-sm bg-[#f8fbf9] border-emerald-200/80 focus:bg-white focus-visible:ring-[#1d442d]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5" suppressHydrationWarning>
            <div className="space-y-1.5" suppressHydrationWarning>
              <Label
                htmlFor="email"
                className="text-[11px] font-bold uppercase tracking-wider text-gray-500"
              >
                Email Address <span className="text-rose-500">*</span>
              </Label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@crest-infratech.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 h-10 rounded-xl text-sm bg-[#f8fbf9] border-emerald-200/80 focus:bg-white focus-visible:ring-[#1d442d]"
                />
              </div>
            </div>

            <div className="space-y-1.5" suppressHydrationWarning>
              <Label
                htmlFor="phoneNumber"
                className="text-[11px] font-bold uppercase tracking-wider text-gray-500"
              >
                Phone <span className="text-gray-400 font-normal normal-case">(Optional)</span>
              </Label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
                <Input
                  id="phoneNumber"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+971 50 123 4567"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="pl-10 h-10 rounded-xl text-sm bg-[#f8fbf9] border-emerald-200/80 focus:bg-white focus-visible:ring-[#1d442d]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5" suppressHydrationWarning>
            <div className="space-y-1.5" suppressHydrationWarning>
              <Label
                htmlFor="password"
                className="text-[11px] font-bold uppercase tracking-wider text-gray-500"
              >
                Password <span className="text-rose-500">*</span>
              </Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Create a password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-10 h-10 rounded-xl text-sm bg-[#f8fbf9] border-emerald-200/80 focus:bg-white focus-visible:ring-[#1d442d]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-3 text-gray-400 hover:text-[#1d442d] transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5" suppressHydrationWarning>
              <Label
                htmlFor="confirmPassword"
                className="text-[11px] font-bold uppercase tracking-wider text-gray-500"
              >
                Confirm Password <span className="text-rose-500">*</span>
              </Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
                <Input
                  id="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pl-10 pr-10 h-10 rounded-xl text-sm bg-[#f8fbf9] border-emerald-200/80 focus:bg-white focus-visible:ring-[#1d442d]"
                />
              </div>
            </div>
          </div>

          <Button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-xl h-11 text-sm font-bold bg-gradient-to-r from-[#1d442d] via-[#26563a] to-[#34704d] hover:from-[#163623] hover:to-[#28593c] text-white shadow-lg shadow-emerald-950/15 transition-all hover:scale-[1.005] active:scale-[0.995] mt-1"
          >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isLoading ? 'Creating Account...' : 'Create Account'}
            {!isLoading && <ArrowRight className="ml-2 h-4 w-4" />}
          </Button>
        </form>

        <div className="mt-6 pt-5 border-t border-gray-100 text-center">
          <p className="text-xs text-gray-500">
            Already have an account?{' '}
            <Link
              href="/login"
              className="font-bold text-[#1d442d] hover:text-[#2e6344] hover:underline underline-offset-4 transition-colors"
            >
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
